// Run against the static preview with a local Chromium and puppeteer-core.
const assert = require('node:assert/strict')
const puppeteer = require('puppeteer-core')
const url = process.argv[2] || 'http://127.0.0.1:4173/'
const phone = { width: 390, height: 844, deviceScaleFactor: 3, isMobile: true, hasTouch: true }
const vulkan = process.env.SUJET_GPU === 'vulkan'

// A 780 ms flip straddles partial display intervals. Report both the
// original window count and the spacing of the actual delivered frames.
function cadence(name, times) {
  const gaps = times.slice(1).map((t,i) => t-times[i]).sort((a,b) => a-b)
  const rate = 1000 * gaps.length / (times.at(-1) - times[0])
  const p95 = gaps[Math.ceil(.95 * gaps.length)-1]
  const longest = gaps.at(-1)
  console.log(name, 'interval fps', rate.toFixed(2), 'p95 / max gap (ms)',
    p95.toFixed(1), longest.toFixed(1), 'gaps over 25 ms', gaps.filter(g => g > 25).length)
  return longest
}

// Measure compositor frames separately from the portraits' canvas updates.
// The crest and paper move even while no canvas is submitting frames.
async function checkCompositor(page, scene) {
  await page.tracing.start({ categories: ['blink.user_timing', 'disabled-by-default-devtools.timeline.frame'] })
  const stops = await page.evaluate(async scene => {
    const next = () => new Promise(resolve => requestAnimationFrame(resolve))
    async function measure(name, duration, draw) {
      const start = await next()
      performance.mark(name + '-start')
      let t = 0
      do {
        draw(t / duration)
        t = (await next()) - start
      } while (t < duration)
      performance.mark(name + '-end')
    }
    if (scene === 'landing') {
      // Include the first frames *after* the canvas goes away. Counting
      // WebGL submissions alone misses a stall while the page takes over.
      while (live && elapsed < 3.5) await next()
      performance.mark('landing-start')
      while (live && elapsed < 4.38) await next()
      const hand = document.querySelector('.gesture').getAnimations()[0]
      const moving = live && hand?.playState === 'running' && hand.currentTime > 0
      while (live) await next()
      const arrived = await next()
      while ((await next()) - arrived < 350) {}
      performance.mark('landing-end')
      return moving && hand === document.querySelector('.gesture').getAnimations()[0]
    }
    if (scene === 'seal') {
      await measure('spin', 3750, () => {})
      const range = document.querySelector('#premiere').offsetHeight - document.querySelector('.masthead').offsetHeight
      await measure('dock', 2200, t => scrollTo(0, range * (.5 - .5 * Math.cos(2 * Math.PI * t))))
      scrollTo(0, 0)
      return
    }
    const top = document.querySelector('.artist-run').getBoundingClientRect().top + scrollY
    const go = n => scrollTo(0, top + n * innerHeight)
    await measure('cat', 1400, () => {})
    await measure('fold', 1300, t => go(.695 * t))
    await measure('flip', 780, () => go(1.14))
    const seen = [index]
    // Let each automatic turn settle just before scrolling to the next act.
    await measure('turns', 7 * 750, t => {
      go(1.14 + (1 + Math.floor(7 * t)) * .7)
      if (!flight && seen.at(-1) !== index) seen.push(index)
    })
    go(1.14)
    return seen
  }, scene)
  const data = await page.tracing.stop()
  const { traceEvents } = JSON.parse(Buffer.from(data).toString())
  if (scene === 'deck') assert.deepEqual(stops, [0,1,2,3,4,5,6,7])
  if (scene === 'landing') assert(stops, 'The same hand motion must run across the handoff')
  const mark = name => traceEvents.find(event => event.name === name).ts
  const phases = { landing: ['landing'], seal: ['spin','dock'], deck: ['cat','fold','flip','turns'] }
  for (const name of phases[scene]) {
    const start = mark(name + '-start'), end = mark(name + '-end')
    const frames = traceEvents.filter(e => e.ts >= start && e.ts < end && e.name === 'DrawFrame')
    const rate = frames.length * 1e6 / (end - start)
    console.log(name, 'compositor fps', rate.toFixed(1))
    assert(rate >= 52, 'Check for sustained frame drops during ' + name)
    if (name === 'landing' || name === 'flip') {
      const times = frames.map(e => e.ts / 1000).sort((a,b) => a-b)
      const longest = cadence(name, times)
      assert(longest < 60, 'Check for a visible pause during ' + name)
    }
  }
  if (scene === 'deck') await page.waitForFunction('!flight && index === 0 && reveal === 1')
}

async function check(browser) {
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror', err => errors.push(err.message))
  page.on('response', r => { if (r.status() >= 400) errors.push(r.url()) })
  await page.setViewport(phone)
  const cdp = await page.createCDPSession()
  await cdp.send('Network.enable')
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true })
  await cdp.send('Network.emulateNetworkConditions', {
    offline: false, latency: 80, downloadThroughput: 500000, uploadThroughput: 180000
  })
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 3 })

  // Measure submissions to the visible canvases, including the end of each
  // WebGL batch. An animation callback alone need not produce a new frame.
  await page.evaluateOnNewDocument(() => {
    window.framesPainted = new Map()
    window.openingFrames = []
    function record(canvas) {
      if (!canvas.isConnected) return
      const now = performance.now()
      if (canvas.id === 'screen') {
        openingFrames.push({ now, scene: elapsed })
        return
      }
      const times = framesPainted.get(canvas) || []
      times.push(now)
      framesPainted.set(canvas, times)
    }
    const original = CanvasRenderingContext2D.prototype.drawImage
    CanvasRenderingContext2D.prototype.drawImage = function (source, ...args) {
      const result = original.call(this, source, ...args)
      if (source instanceof ImageBitmap ||
          (source instanceof HTMLImageElement && this.canvas.classList.contains('solo'))) record(this.canvas)
      return result
    }
    if (window.ImageBitmapRenderingContext) {
      const transfer = ImageBitmapRenderingContext.prototype.transferFromImageBitmap
      ImageBitmapRenderingContext.prototype.transferFromImageBitmap = function (bitmap) {
        transfer.call(this, bitmap)
        record(this.canvas)
      }
    }
    if (window.WebGL2RenderingContext) {
      const flush = WebGL2RenderingContext.prototype.flush
      WebGL2RenderingContext.prototype.flush = function () {
        flush.call(this)
        if (this.canvas.id === 'screen') record(this.canvas)
      }
    }
  })
  await page.goto(url, { waitUntil: 'domcontentloaded' })
  if (vulkan) {
    await page.waitForFunction('ready && live && elapsed >= 2.4')
    await checkCompositor(page, 'landing')
  }
  await page.waitForFunction('ready && !live && cards[0].film && cards[1].film')
  const { opening, renderer } = await page.evaluate(() => ({
    opening: openingFrames, renderer: introPaint.renderer || 'canvas'
  }))
  assert(opening.length > 2, 'The opening must paint multiple frames')
  assert(await page.evaluate(() => performance.getEntriesByType('resource')
    .filter(r => r.name.endsWith('metropol-cat.jpg'))
    .every(r => r.startTime >= openingFrames.at(-1).now)), 'The cat should wait for the intro')
  const fps = times => Math.round(1000 * (times.length - 1) / (times.at(-1) - times[0]))
  const rate = (from, to) => fps(opening.filter(f => f.scene >= from && f.scene < to).map(f => f.now))
  const fan = rate(0, .66), feathers = rate(.66, 1.58), whole = rate(0, 5)
  console.log(renderer, 'First frame (ms)', Math.round(opening[0].now),
    'Fan / feathers / opening (fps)', fan, feathers, whole)
  if (vulkan) {
    assert.equal(renderer, 'webgl')
    assert(Math.min(fan, feathers, whole) >= 52, 'Check for sustained GPU frame drops')
    const gap = cadence('opening', opening.map(f => f.now))
    assert(gap < 60, 'Check full-resolution texture uploads and stage layout during the fan')
    assert(await page.evaluate(() => ['look.webp','paper-mask.webp'].every(file =>
      performance.getEntriesByType('resource').filter(e => e.name.endsWith('/'+file)).length === 1
    ) && document.querySelector('#eye-print').hasAttribute('href')), 'Reuse both prints in the page')
  }

  // Compare rendered positions while touch and scroll input are idle.
  async function checkIdle(moving, fixed) {
    const [before, after] = await page.evaluate(async (moving, fixed) => {
      function sample() {
        const bounds = selector => document.querySelector(selector).getBoundingClientRect().toJSON()
        return { art: moving.map(bounds), text: bounds(fixed), scrollY }
      }
      const start = sample()
      await new Promise(resolve => setTimeout(resolve, 320))
      return [start, sample()]
    }, moving, fixed)
    assert.equal(before.scrollY, after.scrollY)
    assert.deepEqual(before.text, after.text, fixed + ' must stay readable')
    moving.forEach((selector, i) => assert.notDeepEqual(before.art[i], after.art[i], selector + ' stopped'))
  }
  const idleAnimations = () => page.evaluate(() =>
    [...document.querySelectorAll('#premiere,.story,.manifesto,.screening,#cast,.company')].flatMap(el =>
      el.getAnimations({ subtree: true }).filter(a => a instanceof CSSAnimation).map(a => a.animationName)))
  assert.equal(await page.$$eval('.stage a[href^="#"]:not([href="#intro"])', els => els.length), 0)
  async function showPoster(selector) {
    await page.$eval(selector, el => el.scrollIntoView({ block: ['premiere','now'].includes(el.id) ? 'start' : 'center' }))
    await page.waitForFunction(selector => {
      const el = document.querySelector(selector)
      const box = el.getBoundingClientRect()
      return box.bottom > 0 && box.top < innerHeight && !el.classList.contains('resting')
    }, {}, selector)
  }
  async function checkCopy(selector) {
    const readable = await page.$eval(selector, el => {
      const box = el.getBoundingClientRect()
      return !el.closest('[inert],[hidden]') && getComputedStyle(el).opacity === '1' &&
        box.top >= 0 && box.bottom <= innerHeight && box.left >= 0 && box.right <= innerWidth
    })
    assert(readable, selector + ' must fit on the phone')
  }
  await showPoster('#premiere')
  await checkIdle(['.gesture', '.seal-rim', '.seal-disc'], '.synopsis')
  if (vulkan) await checkCompositor(page, 'seal')
  await showPoster('#sujet')
  await checkCopy('.prologue')
  await checkCopy('.causes')
  await checkIdle(['.spokes'], '.overture')
  await showPoster('#stories')
  await checkCopy('#stories-title')
  await checkCopy('#stories p')
  await checkIdle(['.quill'], '#stories-title')
  await showPoster('#music')
  await checkCopy('.story-copy')
  await checkIdle(['.voice'], '.story-copy')
  await showPoster('#dream')
  await checkCopy('.fantasy')
  await checkIdle(['.magnifier'], '.fantasy')
  // Check the whole headline before the section reaches its sticky position.
  await page.$eval('#now', el => scrollBy(0,el.getBoundingClientRect().top - innerHeight*.06))
  await checkCopy('#now-title')
  assert(await page.$eval('#sujet', el => el.getAnimations({subtree:true})
    .every(a => a.playState === 'paused')), 'Offscreen film reel must pause')
  assert(await page.$eval('#metropol', v => v.paused && !v.muted && v.playsInline))
  await showPoster('#now')
  await page.waitForFunction(() => document.querySelector('#metropol').currentTime > .85)
  if (await page.$eval('#metropol', v => v.muted)) {
    assert(await page.$('.film-sound.sound-hint'))
    await page.tap('.film-play')
    await page.waitForFunction(() => !document.querySelector('#metropol').muted)
    assert(await page.$eval('#metropol', v => !v.paused && v.currentTime > .85))
  }
  assert(await page.$eval('#metropol', v => !v.muted && v.volume > 0))
  await page.tap('.film-sound')
  await page.waitForFunction(() => document.querySelector('#metropol').muted)
  await page.tap('.film-sound')
  await page.waitForFunction(() => !document.querySelector('#metropol').muted)
  await checkCopy('.film-frame')
  await showPoster('#now + .toast-print')
  await page.waitForFunction(() => document.querySelector('#metropol').paused)
  await checkIdle(['.swing', '.bow-key i', '.toast'], '.titles')
  for (const word of ['b:first-child', 'em', 'b:last-child']) await checkCopy('.titles ' + word)
  await page.$eval('#artists', el=>el.scrollIntoView())
  await page.waitForFunction('inView && cw > 0 && !reveal')
  await checkIdle(['.cat-head'], '.playbill')
  await page.waitForFunction('cards.every(c=>c.film)')
  await page.waitForSelector('.cat-scene.loaded')
  if (vulkan) await checkCompositor(page, 'deck')
  else await page.evaluate(()=>scrollBy(0,innerHeight * 1.14))
  await page.waitForFunction('reveal === 1 && !flight')
  assert.equal(await page.evaluate(() => [...document.querySelectorAll('.resting')]
    .some(el => el.getAnimations({ subtree: true }).some(a => a.playState === 'running'))), false)
  const rates = []
  for (let i = 0; i < 8; i++) {
    if (i) await page.tap('button[data-deal="1"]')
    await page.waitForFunction(i => {
      const card = cards[i]
      return index === i && !flight && !card.el.hidden && card.el.classList.contains('in-film') &&
        document.querySelectorAll('.act:not([hidden])').length === 1
    }, {}, i)
    await page.evaluate(i => framesPainted.delete(cards[i].film.frame), i)
    await page.waitForFunction((i, count) => framesPainted.get(cards[i].film.frame)?.length >= count,
      {}, i, vulkan ? 60 : 32)
    // Discard the first delivery, which may have been queued during the turn.
    const frames = await page.evaluate(i => framesPainted.get(cards[i].film.frame).slice(1), i)
    rates.push(fps(frames))
    if (vulkan) assert.equal(await page.evaluate(i => cards[i].film.paint.renderer, i), 'webgl')
    if (i === 5) {
      for (const viewport of [{ ...phone, width: 844, height: 390, isLandscape: true }, phone]) {
        await page.setViewport(viewport)
        await page.waitForFunction(w => innerWidth === w, {}, viewport.width)
        await page.waitForFunction('inView && reveal === 1')
        assert.equal(await page.evaluate(() => index), i)
      }
    }
  }
  console.log('Portraits (fps)', rates.join(', '))
  if (vulkan) {
    assert(Math.min(...rates) >= 52, 'Check every accelerated portrait for frame drops')
    // Reclaim the worker's context at the next draw. The same act must keep
    // delivering frames with the 2D painter and its existing set of prints.
    const painter = page.workers().find(w => w.url().includes('/paint.js'))
    await painter.evaluate(() => {
      const prototype = WebGL2RenderingContext.prototype
      const draw = prototype.drawArrays
      prototype.drawArrays = function (...args) {
        prototype.drawArrays = draw
        draw.apply(this, args)
        this.getExtension('WEBGL_lose_context').loseContext()
      }
    })
    await page.waitForFunction('worker && cards[7].film.paint.renderer === "canvas"')
    await page.evaluate(() => framesPainted.delete(cards[7].film.frame))
    await page.waitForFunction('framesPainted.get(cards[7].film.frame)?.length >= 5')
  }
  assert(rates.slice().sort((a, b) => a - b)[3] >= 24, 'Check for sustained portrait frame drops')
  await showPoster('#guests')
  await checkCopy('.attire')
  await checkIdle(['.bows img'], '.goodnight')
  const links = await page.$$eval('.company a:not([hidden])', els => els.map(el => {
    const r = el.getBoundingClientRect()
    const reachable = r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight &&
      el.contains(document.elementFromPoint(r.x+r.width/2, r.y+r.height/2))
    return reachable ? el.getAttribute('href') : null
  }))
  assert.deepEqual(links, [
    '#intro', 'tour/index.html', 'tickets/', 'https://yandex.ru/maps/-/CHeteWL4', 'assets/sujet.ics?v=2',
    'https://www.instagram.com/sujet_official?jplx=b2k3OHJnbTYyYm52', 'https://t.me/SUJET_official',
  ], 'All invitation links must be reachable')
  // The final lid must obscure the entire logo before the glint can appear.
  await page.waitForFunction(() => {
    const lid = document.querySelector('.opening.ink-move')
    const pupil = document.querySelector('.reel-pupil circle')
    const area = pupil.getBoundingClientRect()
    const { x, y } = new DOMPoint(area.x + area.width / 2, area.bottom)
      .matrixTransform(document.querySelector('.etching').getScreenCTM().inverse())
    return !lid.isPointInFill(new DOMPoint(x, y))
  })
  await page.waitForFunction(() => Number(getComputedStyle(document.querySelector('.reel-glint')).opacity) > .8)
  await page.tap('.endseal')
  await page.waitForFunction('live && elapsed > 0.1 && page.classList.contains("exposed")')
  if (vulkan) {
    // A mobile browser can reclaim the context at any point in the intro.
    const before = await page.evaluate(() => {
      canvas.getContext('webgl2').getExtension('WEBGL_lose_context').loseContext()
      return openingFrames.length
    })
    await page.waitForFunction(n => live && introPaint.renderer === 'canvas' &&
      openingFrames.length >= n + 3 && canvas.getContext('2d'), {}, before)
  }
  // The centre now opts into film sound. Tapping the outer fan skips.
  await page.touchscreen.tap(25, 30)
  await page.waitForFunction('!live && scrollY === 0')
  await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }])
  await page.waitForFunction('!playing && !live')
  assert.deepEqual(await idleAnimations(), [], 'Reduced motion must keep every scene still')
  await page.$eval('.deal-controls', el=>el.scrollIntoView({block:'center'}))
  await page.waitForFunction('inView')
  const before = await page.evaluate(() => index)
  await page.tap('button[data-deal="1"]')
  assert.equal(await page.evaluate(() => index), (before + 1) % 8)
  assert.equal(await page.$$eval('.act:not([hidden])', els => els.length), 1)
  await page.setViewport({ ...phone, width: phone.height, height: phone.width })
  await page.waitForFunction(() => innerWidth > innerHeight)
  await showPoster('#guests')
  await checkCopy('.goodnight')
  await checkCopy('.socials')
  assert.deepEqual(errors, [])
}

async function main() {
  // Disabling the Vulkan surface can silently force software compositing,
  // including a GPU readback for every frame of both portraits in a turn.
  const args = vulkan ? ['--enable-gpu', '--ignore-gpu-blocklist', '--use-gl=angle',
    '--use-angle=vulkan', '--enable-gpu-compositing', '--ozone-platform=headless'] : []
  const browser = await puppeteer.launch({ executablePath: process.env.CHROME_BIN || '/usr/bin/chromium', args })
  try {
    if (vulkan) {
      const session = await browser.target().createCDPSession()
      const {gpu} = await session.send('SystemInfo.getInfo')
      console.log(gpu.devices[0].deviceString, 'Compositing', gpu.featureStatus.gpu_compositing)
      assert.equal(gpu.featureStatus.gpu_compositing, 'enabled', 'Hardware compositing required for the GPU benchmark')
    }
    await check(browser)
  } finally { await browser.close() }
}
main().catch(error => { console.error(error); process.exitCode = 1 })
