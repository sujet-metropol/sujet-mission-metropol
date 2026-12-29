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
    isVerticalSwipesEnabled: true,
    disableVerticalSwipes() { this.isVerticalSwipesEnabled = false },
    enableVerticalSwipes() { this.isVerticalSwipesEnabled = true },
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
  const selection = { ...layer(), scrollIntoView() { this.scrolled = true } }
  const listing = { ...layer(), querySelectorAll: () => [] }
  const dialog = { open: false, showModal() { this.open = true }, close() { this.open = false } }
  const standalone = {
    href: 'https://ticketcode.ru/embed/cmy7fdb9t0388mi0q6ia8x2s3',
    querySelector: () => ({}),
    addEventListener(name, fn) { this[name] = fn }
  }
  const siteLink = (href, textContent, className) => ({
    ...standalone, href, textContent, setAttribute() {}, classList: { contains: name => name === className }
  })
  const invite = siteLink('https://sujet.live/#guests', 'К приглашению')
  const tour = siteLink('https://sujet.live/tour/', 'Виртуальный тур')
  const program = siteLink('https://sujet.live/tickets/program/', 'Программа вечера', 'program-link')
  const exit = { addEventListener(name, fn) { this[name] = fn } }
  const site = {
    open: false, frame: null,
    setAttribute(name, value) { this[name] = value },
    prepend(node) { this.frame = node },
    showModal() { this.open = true },
    close() { this.open = false; this.closed() },
    addEventListener(name, fn) { if (name === 'close') this.closed = fn },
    querySelector(selector) { return selector === 'button' ? exit : this.frame }
  }
  const elements = { listing, 'vip-view': vip, ticket: { hidden: false }, standalone,
    selection, 'site-view': site,
    checkout: dialog, choose: { click: () => dialog.showModal() } }
  let script
  const observers = new Set()
  const document = {
    head: { append(node) { script = node } },
    createElement: tag => tag === 'iframe' ? { remove() { site.frame = null } } : {},
    documentElement: { dataset: {} },
    getElementById: id => elements[id],
    querySelector: selector => selector === 'dialog[open]' ? [dialog, site].find(d => d.open) : null,
    querySelectorAll: selector => selector === 'footer a, .program-link' ? [invite, tour, program] : selector === '.program-link' ? [program] : [dialog, site, vip],
    addEventListener: on
  }
  class MutationObserver {
    constructor(callback) { this.callback = callback }
    observe() { observers.add(this.callback) }
  }
  const window = { addEventListener: on, scrollTo() {} }
  const context = { window, location, document, URLSearchParams, MutationObserver }
  runInNewContext(load('telegram.js'), context)
  runInNewContext(load('invitations.js'), context)
  return {
    events, links, location, script, vip, listing, dialog, back, standalone, selection,
    site, exit, app, tour, invite, program,
    connect() { window.Telegram = { WebApp: app }; script.onload() },
    refresh() { listeners.hashchange(); for (const refresh of observers) refresh() }
  }
}

test('ordinary web visits, including VIP, do not request the Telegram SDK', () => {
  for (const hash of ['', '#vip', '#tickets']) {
    const page = launch({ hash, search: '' })
    assert.equal(page.script, undefined)
    assert.equal(typeof page.program.click, 'function')
    assert.equal(page.tour.click, undefined)
    assert.equal(page.vip.hidden, hash !== '#vip')
    assert.ok(!page.selection.hidden)
  }
})

test('Telegram opens SUJET inside the app and native Back returns directly to tickets', () => {
  for (const search of ['?telegram=1', '']) {
    const page = launch({ search })
    assert.ok(!page.listing.hidden && !page.selection.hidden && page.vip.hidden)
    page.connect()
    assert.ok(!page.back.visible)
    assert.equal(page.site.frame, null)
    let prevented = false
    page.invite.click({ button: 0, preventDefault() { prevented = true } })
    page.refresh()
    assert.ok(prevented && page.site.open && page.back.visible)
    assert.equal(page.site.frame.src, 'https://sujet.live/#guests')
    assert.equal(page.app.isVerticalSwipesEnabled, false)
    page.back.press()
    page.refresh()
    assert.equal(page.location.hash, '#tickets')
    assert.ok(!page.site.open && !page.selection.hidden && !page.listing.hidden)
    assert.equal(page.site.frame, null)
    assert.ok(page.app.isVerticalSwipesEnabled)
    assert.deepEqual(page.links, [])
  }
})

test('invitation and tour share an in-app return button with or without the SDK', () => {
  for (const connected of [false, true]) {
    const page = launch()
    if (connected) page.connect()
    for (const link of [page.invite, page.tour]) {
      link.click({ button: 0, preventDefault() {} })
      assert.equal(page.site.frame.src, link.href)
      page.exit.click()
      page.refresh()
      assert.ok(!page.site.open && !page.site.frame)
      assert.equal(page.location.hash, '#tickets')
      assert.deepEqual(page.links, [])
    }
  }
})

test('the Mini App links to the January evening program before and during checkout', () => {
  const html = load('index.html')
  const link = /class="program-link" href="program\/".*?Программа вечера/s
  assert.doesNotMatch(html, /class="destinations"|id="visit"/)
  const poster = html.match(/<header class="poster">.*?<\/header>/s)[0]
  assert.match(poster, link)
  assert.match(poster, /Программа вечера\s*<\/a>\s*<a class="reservation" href="tel:\+79859998009">/)
  assert.match(html.match(/<dialog id="checkout".*?<\/dialog>/s)[0], link)
  const program = load('program/index.html')
  assert.match(program, /<h1>Программа вечера<\/h1>/)
  assert.deepEqual([...program.matchAll(/<li><time datetime="([^"]+)">/g)].map(match => match[1]), [
    '2027-01-16T19:00:00+03:00', '2027-01-16T20:00:00+03:00', '2027-01-17T03:00:00+03:00'
  ])
})

test('the normal website keeps an open checkout behind the evening program', () => {
  const page = launch({ search: '', hash: '' })
  page.dialog.open = true
  page.program.click({ button: 0, preventDefault() {} })
  assert.ok(page.site.open)
  assert.equal(page.site.frame.src, page.program.href)
  page.exit.click()
  assert.ok(page.dialog.open && !page.site.open)
  assert.equal(page.location.hash, '')
})

test('the program returns to the same ticket list or open checkout, including VIP', () => {
  for (const hash of ['#tickets', '#vip']) {
    for (const connected of [false, true]) {
      const page = launch({ hash })
      if (connected) page.connect()
      page.dialog.open = hash === '#vip'
      page.program.click({ button: 0, preventDefault() {} })
      page.refresh()
      assert.equal(page.site.frame.src, page.program.href)
      assert.equal(page.site['aria-label'], 'Программа вечера')
      if (connected) {
        assert.ok(!page.app.isVerticalSwipesEnabled)
        page.back.press()
      } else page.exit.click()
      page.refresh()
      assert.ok(!page.site.open && !page.site.frame && page.app.isVerticalSwipesEnabled)
      assert.equal(page.location.hash, hash)
      assert.equal(page.dialog.open, hash === '#vip')
      assert.deepEqual(page.links, [])
    }
  }
})

test('Open, Меню, БИЛЕТЫ and old checkout links start on SUJET with no automatic order or chooser', () => {
  for (const param of ['', 'tickets', 'checkout', 'menu']) {
    const page = launch({ search: '?telegram=1&tgWebAppStartParam=' + param })
    page.connect()
    assert.ok(!page.listing.hidden && !page.selection.hidden && page.vip.hidden)
    assert.ok(!page.back.visible && !page.dialog.open && !page.site.open)
    page.location.hash = '#menu'
    page.refresh()
    assert.ok(!page.listing.hidden && !page.dialog.open && !page.back.visible)
  }
  assert.doesNotMatch(load('index.html'), /id="launch"|Открыть сайт/)
})

test('the ticket navigation link goes to the SUJET selection even from VIP', () => {
  const page = launch({ search: '?telegram=1&tgWebAppStartParam=vip' })
  page.connect()
  page.location.hash = '#selection'
  page.refresh()
  assert.ok(page.vip.hidden && !page.listing.hidden && page.selection.scrolled)
  assert.ok(!page.dialog.open && !page.back.visible)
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
  assert.ok(!page.listing.hidden && !page.selection.hidden && !page.back.visible)
  assert.equal(page.location.hash, '#tickets')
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

test('ordinary visits, reduced motion, data saver, closed sales and direct ticket links bypass the opening', () => {
  for (const skip of ['web', 'reduced', 'saver', 'closed', 'checkout', 'tickets']) {
    const document = {
      documentElement: { dataset: { miniApp: skip === 'web' ? undefined : 'true' } },
      getElementById(id) {
        assert.equal(id, 'ticket')
        return { hidden: skip === 'closed' }
      }
    }
    runInNewContext(load('opening.js'), {
      document, URLSearchParams, location: { search: '?tgWebAppStartParam=' + skip },
      matchMedia: () => ({ matches: skip === 'reduced' }),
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
