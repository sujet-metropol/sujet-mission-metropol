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
  await page.goto(url)
  await until('live && elapsed > 1.8')
  assert.equal(await read('navigator.userActivation.hasBeenActive'), false)
  if (tapEye) {
    await page.touchscreen.tap(195, 422)
    await until('document.querySelector("#eye-sound").getAttribute("aria-pressed") === "true"')
    assert(await read('live'), 'The eye must not skip the intro')
  }
  await until('!live')
  for (const id of ['sujet', 'stories', 'music', 'dream', 'now']) {
    const top = 'document.getElementById("' + id + '").getBoundingClientRect().top'
    await page.mouse.wheel({ deltaY: Math.round(await read(top)) })
    await until('Math.abs(' + top + ') < 2')
    assert(await read(silent), 'Film started early at ' + id)
    await wait(520)
  }
  assert.equal(await read('navigator.userActivation.hasBeenActive'), tapEye)
  await until('!navigator.userActivation.isActive')
  await page.mouse.wheel({ deltaY: 350 })
  await until(film + '.currentTime > .85')
  assert.equal(await read(film + '.muted'), !tapEye)
  assert(await read(film + '.volume > 0 && !' + film + '.paused'))
  if (tapEye) {
    assert(await read(film + '.webkitAudioDecodedByteCount > 0'), 'Missing soundtrack')
    await until('Math.abs(document.querySelector("#clef").getBoundingClientRect().top) < 70', 38000)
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
