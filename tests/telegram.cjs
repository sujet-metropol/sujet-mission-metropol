// Simulate the Mini App host without sending user data or opening an order.
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { join } = require('node:path')
const { test } = require('node:test')
const { runInNewContext } = require('node:vm')
const load = name => readFileSync(join(__dirname, '..', 'docs', 'tickets', name), 'utf8')

function launch({ search = '?telegram=1', hash = '#tgWebAppVersion=8.0', version = 8 } = {}) {
  const events = []
  const links = []
  const listeners = {}
  const location = { hash, search }
  const on = (name, fn) => { listeners[name] = fn }
  const back = {
    show() { this.visible = true },
    hide() { this.visible = false },
    onClick(fn) { this.press = fn }
  }
  const app = {
    platform: 'android',
    isVersionAtLeast: min => String(version).localeCompare(min, 'en', { numeric: true }) >= 0,
    ready: () => events.push('ready'),
    expand: () => events.push('expand'),
    setHeaderColor: color => events.push('header ' + color),
    setBackgroundColor: color => events.push('background ' + color),
    setBottomBarColor: color => events.push('bottom ' + color),
    openLink: url => links.push(url),
    BackButton: back
  }
  const layer = (hidden = false) => ({ hidden, querySelector: () => ({ focus() {} }) })
  const vip = layer(true)
  const menu = layer(true)
  const selection = layer()
  const listing = { ...layer(), querySelectorAll: () => [] }
  const dialog = { open: false, close() { this.open = false } }
  const standalone = {
    href: 'https://ticketcode.ru/embed/cmy7fdb9t0388mi0q6ia8x2s3',
    querySelector: () => ({}),
    addEventListener(name, fn) { this[name] = fn }
  }
  const visit = { ...standalone, href: 'https://sujet.live/#premiere' }
  const elements = { listing, 'vip-view': vip, ticket: { hidden: false }, standalone, visit, launch: menu, selection }
  let script, refresh
  const document = {
    head: { append(node) { script = node } },
    createElement: () => ({}),
    documentElement: { dataset: {} },
    getElementById: id => elements[id],
    querySelector: selector => selector === 'dialog[open]' && dialog.open ? dialog : null,
    querySelectorAll: selector => selector.includes('dialog') ? [dialog, vip] : [],
    addEventListener: on
  }
  class MutationObserver {
    constructor(callback) { refresh = callback }
    observe() {}
  }
  const window = { addEventListener: on, scrollTo() {} }
  const context = { window, location, document, URLSearchParams, MutationObserver }
  runInNewContext(load('telegram.js'), context)
  runInNewContext(load('invitations.js'), context)
  return {
    events, links, location, script, vip, listing, dialog, back, standalone, visit, menu, selection,
    connect() { window.Telegram = { WebApp: app }; script.onload() },
    refresh() { listeners.hashchange(); refresh() }
  }
}

test('ordinary web visits, including VIP, do not request the Telegram SDK', () => {
  for (const hash of ['', '#vip', '#tickets']) {
    const page = launch({ hash, search: '' })
    assert.equal(page.script, undefined)
    assert.equal(page.vip.hidden, hash !== '#vip')
    assert.ok(page.menu.hidden && !page.selection.hidden)
  }
})

test('Telegram starts at the entrance and opens the full site only on a user click', () => {
  for (const search of ['?telegram=1', '']) {
    const page = launch({ search })
    assert.ok(!page.menu.hidden && page.selection.hidden && page.vip.hidden)
    page.connect()
    assert.ok(!page.back.visible)
    assert.deepEqual(page.links, [])
    page.visit.click({ button: 0, preventDefault() {} })
    assert.deepEqual(page.links, ['https://sujet.live/#premiere'])
    assert.ok(!page.menu.hidden)
  }
  assert.match(load('index.html'), /id="visit" href="\.\.\/#premiere"/)
})

test('menu choice and direct ticket links both show the list with Back to the menu', () => {
  const entrance = launch()
  entrance.location.hash = '#tickets'
  for (const page of [entrance, launch({ search: '?telegram=1&tgWebAppStartParam=tickets' })]) {
    page.connect()
    page.refresh()
    assert.ok(page.menu.hidden && !page.selection.hidden && !page.listing.hidden)
    assert.ok(page.back.visible)
    page.back.press()
    page.refresh()
    assert.ok(!page.menu.hidden && page.selection.hidden && !page.back.visible)
  }
})

test('only the VIP start parameter opens VIP, even if the SDK is unavailable', () => {
  for (const param of ['vip', 'tickets', 'https://example.org/', '']) {
    const page = launch({ search: '?tgWebAppStartParam=' + encodeURIComponent(param) })
    assert.match(page.script.src, /^https:\/\/telegram\.org\/js\/telegram-web-app\.js/)
    assert.equal(page.vip.hidden, param !== 'vip')
    assert.equal(page.listing.hidden, param === 'vip')
    assert.deepEqual(page.links, [])
  }
})

test('native Back closes checkout, then returns from VIP to all tickets', () => {
  const page = launch({ search: '?telegram=1&tgWebAppStartParam=vip' })
  page.connect()
  assert.ok(page.events.includes('ready') && page.events.includes('expand'))
  assert.ok(page.events.includes('header #0b3027') && page.events.includes('bottom #0b3027'))
  assert.ok(page.back.visible)
  page.dialog.open = true
  page.back.press()
  assert.ok(!page.dialog.open && !page.vip.hidden)
  page.back.press()
  page.refresh()
  assert.ok(!page.listing.hidden && !page.selection.hidden && page.back.visible)
  page.back.press()
  page.refresh()
  assert.ok(!page.menu.hidden && !page.back.visible)
})

test('the fallback opens only the original event, after a click', () => {
  const page = launch({ hash: '#tickets' })
  page.connect()
  assert.deepEqual(page.links, [])
  page.standalone.click({ button: 0, preventDefault() {} })
  assert.deepEqual(page.links, [page.standalone.href])
})

test('older Telegram clients can open the page without newer controls', () => {
  const page = launch({ version: 6 })
  page.connect()
  assert.deepEqual(page.events.sort(), ['expand', 'ready'])
  assert.equal(page.standalone.click, undefined)
})

test('a ticket details dialog enables Back only while open', () => {
  const page = launch({ version: '7.9' })
  page.connect()
  assert.ok(!page.back.visible && !page.events.includes('bottom #0b3027'))
  page.dialog.open = true
  page.refresh()
  assert.ok(page.back.visible)
  page.back.press()
  page.refresh()
  assert.ok(!page.dialog.open && !page.back.visible)
})

test('ordinary visits, reduced motion, data saver and closed sales bypass the opening', () => {
  for (const skip of ['web', 'reduced', 'saver', 'closed']) {
    const document = {
      documentElement: { dataset: { miniApp: skip === 'web' ? undefined : 'true' } },
      getElementById(id) {
        assert.equal(id, 'ticket')
        return { hidden: skip === 'closed' }
      }
    }
    runInNewContext(load('opening.js'), {
      document, matchMedia: () => ({ matches: skip === 'reduced' }),
      navigator: { connection: { saveData: skip === 'saver' } }
    })
  }
})

test('Mini App uses the same opening scripts as the main website', () => {
  for (const script of ['paint', 'fan']) {
    const version = load('../index.html').match(new RegExp(script + '[.]js[?]v=[0-9]+'))[0]
    assert.ok(load('opening.js').includes(version))
  }
})
