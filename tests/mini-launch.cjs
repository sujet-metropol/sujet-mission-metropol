// Exercise the Telegram-only launch page without a live Telegram session.
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { join } = require('node:path')
const { test } = require('node:test')
const { runInNewContext } = require('node:vm')

const html = readFileSync(join(__dirname, '../docs/mini/index.html'), 'utf8')
const script = html.match(/<script>([\s\S]*?)<\/script>/)[1]
const destinations = {
  site: '/',
  program: '/tickets/program/',
  tickets: '/tickets/?telegram=1&tgWebAppStartParam=tickets'
}

function launch(view, hash = '#tgWebAppVersion=8.0&tgWebAppPlatform=android') {
  const timers = [], scripts = [], visits = [], events = {}
  const location = { search: '?view=' + encodeURIComponent(view), hash,
    replace(url) { visits.push(url) } }
  const document = {
    createElement(tag) { return { tag } },
    head: { append(node) { if (node.tag === 'script') scripts.push(node) } }
  }
  const window = { addEventListener(type, handler) { events[type] = handler } }
  runInNewContext(script, { document, window, location, URLSearchParams,
    setTimeout(callback, ms) { timers.push({ callback, ms }) } })
  events.load?.()
  return { timers, scripts, visits, window }
}

test('all three routes continue automatically without waiting for the Telegram SDK', () => {
  for (const [view, route] of Object.entries(destinations)) {
    const fragment = '#tgWebAppData=test%26value&tgWebAppVersion=8.0&tgWebAppPlatform=android'
    const { timers, visits } = launch(view, fragment)
    assert.equal(timers.length, 1)
    assert.ok(timers[0].ms > 0 && timers[0].ms < 1000)
    timers[0].callback()
    assert.deepEqual(visits, [route + fragment])
  }
})

test('the launch screen can only forward to known SUJET paths', () => {
  for (const view of ['https://example.com', '//example.com', '__proto__', 'constructor', '']) {
    const { timers, visits, scripts } = launch(view, '')
    for (const timer of timers) timer.callback()
    assert.deepEqual(visits, ['/'])
    assert.equal(scripts.length, 0)
  }
})

test('the green Mini App frame uses supported methods and signals readiness', () => {
  for (const version of [6, 8]) {
    const { window, scripts } = launch('program')
    const colors = []
    let ready = false
    const paint = value => colors.push(value)
    window.Telegram = { WebApp: { isVersionAtLeast: min => version >= Number(min),
      setHeaderColor: paint, setBottomBarColor: paint, setBackgroundColor: paint,
      ready() { ready = true } } }
    scripts[0].onload()
    assert.equal(ready, true)
    assert.deepEqual(colors, version === 8 ? Array(3).fill('#0b3027') : [])
  }
})
