// Test fresh visits under Chrome's strict autoplay policy. A normal
// page.evaluate call can itself grant activation, so inspect without it.
const assert = require('node:assert/strict')
const puppeteer = require('puppeteer-core')
const url = process.env.SUJET_URL || 'http://127.0.0.1:4173/'
const wait = ms => new Promise(resolve => setTimeout(resolve, ms))

async function visit(browser, tapEye) {
  const context = await browser.createBrowserContext()
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 })
  const session = await page.createCDPSession()
  const read = async expression => {
    const { result, exceptionDetails } = await session.send('Runtime.evaluate',
      { expression, userGesture: false, returnByValue: true })
    assert(!exceptionDetails, result.description)
    return result.value
  }
  async function until(expression, timeout = 10000) {
    const end = Date.now() + timeout
    while (!await read(expression)) {
      assert(Date.now() < end, 'Timed out waiting for ' + expression)
      await wait(70)
    }
  }
  const film = 'document.querySelector("#metropol")'
  const silent = film + '.paused && ' + film + '.currentTime === 0'
  await page.evaluateOnNewDocument(() => {
    document.addEventListener('DOMContentLoaded', () => {
      const video = document.querySelector('#metropol')
      const section = document.querySelector('#now')
      const timing = window.startup = {}
      video.addEventListener('ended', () => requestAnimationFrame(() => {
        const frame = getComputedStyle(video.closest('.film-frame'))
        timing.black = frame.visibility === 'visible' && frame.backgroundColor === 'rgb(0, 0, 0)'
        timing.hold = document.querySelector('#clef').getBoundingClientRect().top - innerHeight
      }))
      new MutationObserver(() => {
        if (timing.cue || !section.classList.contains('show-film')) return
        timing.cue = performance.now()
        video.requestVideoFrameCallback(function onFrame(now, frame) {
          if (frame.mediaTime > 0) timing.firstFrame = now - timing.cue
          else video.requestVideoFrameCallback(onFrame)
        })
      }).observe(section, { attributes: true, attributeFilter: ['class'] })
      video.addEventListener('playing', () => {
        if (timing.cue) timing.playing ??= performance.now() - timing.cue
      })
    })
  })
  await page.goto(url)
  await until('live && elapsed > 1.8')
  assert.equal(await read('navigator.userActivation.hasBeenActive'), false)
  if (tapEye) {
    await page.touchscreen.tap(195, 422)
    await until('document.querySelector("#eye-sound").getAttribute("aria-pressed") === "true"')
    assert(await read('live'), 'The eye must not skip the intro')
  }
  await until('!live')
  for (const id of ['sujet', 'stories', 'music', 'dream']) {
    const top = 'document.getElementById("' + id + '").getBoundingClientRect().top'
    await page.mouse.wheel({ deltaY: Math.round(await read(top)) })
    await until('Math.abs(' + top + ') < 2')
    assert(await read(silent), 'Film started early at ' + id)
    await wait(520)
    if (id === 'sujet') assert(await read(film + '.preload === "auto"'), 'Buffer during the story')
  }
  assert.equal(await read('navigator.userActivation.hasBeenActive'), tapEye)
  await until('!navigator.userActivation.isActive')
  const distance = await read('document.querySelector("#now").getBoundingClientRect().top')
  await page.mouse.wheel({ deltaY: Math.round(distance) })
  await until(film + '.currentTime > .85')
  const { playing, firstFrame } = await read('startup')
  console.log('From headline to playback / first moving frame (ms)', Math.round(playing), Math.round(firstFrame))
  assert(playing < 400 && firstFrame < 650, 'A buffered film should start during the lettering, without another swipe')
  assert.equal(await read(film + '.muted'), !tapEye)
  assert(await read(film + '.volume > 0 && !' + film + '.paused'))
  if (tapEye) {
    assert(await read(film + '.webkitAudioDecodedByteCount > 0'), 'Missing soundtrack')
    await until('Math.abs(document.querySelector("#clef").getBoundingClientRect().top) < 70', 38000)
    assert(await read('startup.black && startup.hold < 2'), 'The film should exit on black without an empty scroll interval')
    assert(await read(film + '.paused'))
    console.log('Eye tap, silent story, audible film and automatic key handoff passed')
  } else {
    await page.touchscreen.tap(195, 422)
    await until('!' + film + '.muted && ' + film + '.currentTime > 1')
    console.log('Scroll-only autoplay and tap to unmute passed')
  }
  assert.deepEqual(errors, [])
  await context.close()
}

async function main() {
  const browser = await puppeteer.launch({
    executablePath: process.env.CHROME_BIN || '/usr/bin/chromium',
    args: ['--autoplay-policy=document-user-activation-required']
  })
  try {
    await visit(browser, true)
    await visit(browser, false)
  } finally { await browser.close() }
}
main().catch(error => { console.error(error); process.exitCode = 1 })
