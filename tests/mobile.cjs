// Run against the static preview with a local Chromium and puppeteer-core.
const assert = require('node:assert/strict')
const puppeteer = require('puppeteer-core')
const url = process.argv[2] || 'http://127.0.0.1:4173/'
const phone = { width: 390, height: 844, deviceScaleFactor: 3, isMobile: true, hasTouch: true }
const vulkan = process.env.SUJET_GPU === 'vulkan'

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
      if (source instanceof ImageBitmap) record(this.canvas)
      return result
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
  await page.waitForFunction('ready && !live && cards.every(c=>c.film)')
  const { opening, renderer } = await page.evaluate(() => ({
    opening: openingFrames, renderer: introPaint.renderer || 'canvas'
  }))
  assert(opening.length > 2, 'The opening must paint multiple frames')
  const fps = times => Math.round(1000 * (times.length - 1) / (times.at(-1) - times[0]))
  const rate = (from, to) => fps(opening.filter(f => f.scene >= from && f.scene < to).map(f => f.now))
  const fan = rate(0, .66), feathers = rate(.66, 1.58), whole = rate(0, 5)
  console.log(renderer, 'First frame (ms)', Math.round(opening[0].now),
    'Fan / feathers / opening (fps)', fan, feathers, whole)
  if (vulkan) {
    assert.equal(renderer, 'webgl')
    assert(Math.min(fan, feathers, whole) >= 52, 'Check for sustained GPU frame drops')
  }

  await page.tap('.onward')
  await page.waitForFunction('Math.abs(scrollY-layout.start)<2')
  const rates = []
  for (let i = 0; i < 8; i++) {
    await page.evaluate(i => scrollTo(0, layout.start + layout.step * i), i)
    await page.waitForFunction(i => {
      const card = cards[i]
      return !card.el.hidden && card.el.classList.contains('in-film') &&
        document.querySelectorAll('.act:not([hidden])').length === 1
    }, {}, i)
    await page.touchscreen.tap(195, 422)
    await page.evaluate(i => framesPainted.delete(cards[i].film.frame), i)
    await page.waitForFunction(i => framesPainted.get(cards[i].film.frame)?.length >= 16, {}, i)
    const frames = await page.evaluate(i => framesPainted.get(cards[i].film.frame), i)
    rates.push(fps(frames))
    if (i === 5) {
      for (const viewport of [{ ...phone, width: 844, height: 390, isLandscape: true }, phone]) {
        await page.setViewport(viewport)
        await page.waitForFunction(w => layout.W === w, {}, viewport.width)
        assert.equal(await page.evaluate(() => Math.round((scrollY-layout.start)/layout.step)), i)
      }
    }
  }
  console.log('Portraits (fps)', rates.join(', '))
  assert(rates.slice().sort((a, b) => a - b)[3] >= 24, 'Check for sustained portrait frame drops')
  await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight))
  await page.waitForFunction('!document.querySelector(".company").hidden')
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
  await page.tap('#intro')
  await page.waitForFunction('!live && scrollY === 0')
  await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }])
  await page.waitForFunction('!playing && !live')
  assert.equal(await page.$$eval('.act:not([hidden])', els => els.length), 8)
  assert.deepEqual(errors, [])
}

async function main() {
  const args = vulkan ? ['--enable-gpu', '--ignore-gpu-blocklist', '--use-gl=angle',
    '--use-angle=vulkan', '--enable-features=Vulkan', '--disable-vulkan-surface', '--ozone-platform=headless'] : []
  const browser = await puppeteer.launch({ executablePath: process.env.CHROME_BIN || '/usr/bin/chromium', args })
  try { await check(browser) } finally { await browser.close() }
}
main().catch(error => { console.error(error); process.exitCode = 1 })
