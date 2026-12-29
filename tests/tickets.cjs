// Exercise the actual page prices and config without contacting the payment provider.
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { join } = require('node:path')
const { test } = require('node:test')
const { runInNewContext } = require('node:vm')
const root = join(__dirname, '..')
const load = name => readFileSync(join(root, 'docs', 'tickets', name), 'utf8')
const script = load('booking.js')
const ticketPage = load('index.html')
const sampleId = 'c1234567890abcdefghijklmn'
const change = Date.parse('2027-01-04T21:00:00Z')
const expectedNames = ['Early Birds', 'Early Birds — 2 персоны', 'VIP билет — 1 персона']

test('the website offers tickets first, then the same program as the Mini App', () => {
  const homepage = load('../index.html')
  const actions = homepage.match(/<nav class="admission-links".*?<\/nav>/s)[0]
  const links = [...actions.matchAll(/<a class="ticket-link[^"]*" href="([^"]+)" hidden>(.*?)<\/a>/gs)]
  assert.deepEqual(links.map(([, href, html]) => [href, html.replace(/<[^>]+>/g, '').trim()]), [
    ['tickets/', 'Билеты'], ['tickets/program/', 'Программа вечера']
  ])
  assert.ok(ticketPage.includes('class="program-link" href="program/"'))
})

test('the SUJET invitation and VIP page have the program’s table reservation number', () => {
  const phone = load('program/index.html').match(/href="(tel:[+0-9]+)"/)[1]
  assert.equal(phone, 'tel:+79859998009')
  for (const view of ['listing', 'vip-view']) {
    const html = ticketPage.split('id="' + view + '"')[1].split('\n      </section>')[0]
    const link = html.match(/<a class="reservation" href="([^"]+)">(.*?)<\/a>/s)
    assert.equal(link[1], phone)
    assert.match(link[2], /Бронь столов/)
    assert.match(link[2], /\+7 985 999-80-09/)
  }
})

function render(config, now = change - 1, hostname = '127.0.0.1') {
  const links = [{ hidden: true }, { hidden: true }]
  const elements = new Map()
  function element(id) {
    if (!elements.has(id)) elements.set(id, {
      hidden: true,
      dataset: {},
      setAttribute(name, value) { this[name] = value },
      hasAttribute(name) { return name in this },
      addEventListener(name, fn) { this[name] = fn },
      closest() { return null },
      showModal() { this.open = true },
      close() { this.open = false },
      querySelector: element
    })
    return elements.get(id)
  }
  const prices = [...ticketPage.matchAll(/id="([\w-]+)" data-price="(\d+)"(?: data-early="(\d+)")?/g)]
    .map(([, id, price, early]) => ({
      id,
      dataset: { price, early },
      querySelector(selector) {
        assert.equal(selector, 'strong')
        return this
      }
    }))
  const ticket = element('ticket')
  ticket.querySelector = element
  const names = [...ticketPage.matchAll(/<h3\b([^>]*)>(.*?)<\/h3>/g)].map(([, attrs, html]) => {
    assert.doesNotMatch(attrs + html, /\bhidden\b/)
    return html.replace(/<[^>]+>/g, '').trim()
  })
  ticket.querySelectorAll = selector => {
    if (selector === '[data-checkout]') {
      return [...ticketPage.matchAll(/id="([\w-]+)" data-checkout="([^"]*)"/g)].map(([, id, label]) => {
        const link = element(id)
        link.dataset.checkout = label
        return link
      })
    }
    assert.equal(selector, '[data-price]')
    return prices
  }
  const document = {
    querySelectorAll: () => links, getElementById: element, addEventListener() {}
  }
  const handlers = {}
  const window = { sujetEvent: config, addEventListener(name, fn) { handlers[name] = fn } }
  let timeout, refresh
  runInNewContext(script, {
    document, window, location: { hostname },
    Date: { parse: Date.parse, now: () => now },
    setTimeout(fn, delay) { timeout = delay; refresh = fn }
  })
  return {
    get prices() { return prices.map(p => p.textContent?.replace(/\D/g, '')) },
    advanceToCutoff() { now = change; refresh() },
    message(event) { handlers.message(event) },
    links, element, timeout, names
  }
}

test('both deployed sites use the original event, with no public test checkout', () => {
  const window = {}
  runInNewContext(load('event.js'), { window })
  const config = window.sujetEvent
  assert.deepEqual(Object.keys(config), ['live'])
  assert.equal(config.live, 'cmy7fdb9t0388mi0q6ia8x2s3')
  for (const host of ['sujet.live', 'sujet-metropol.github.io']) {
    for (const now of [change - 1, change]) {
      const r = render(config, now, host)
      assert.ok(r.links.every(link => !link.hidden))
      assert.deepEqual(r.prices, now < change ? ['5000','9500','10000'] : ['7000','14000','10000'])
      assert.equal(r.element('choose').href, 'https://ticketcode.ru/embed/' + config.live)
      assert.equal(r.element('standalone').href, r.element('choose').href)
      assert.ok(r.element('.rehearsal').hidden && r.element('test-warning').hidden)
      assert.deepEqual(r.names, expectedNames)
    }
  }
})

test('each invitation reflects the list price and opens the same live checkout on demand', () => {
  const page = render({ live: sampleId })
  const get = page.element
  const frame = get('order-form')
  assert.equal(frame.src, undefined)
  for (const [id, label] of [
    ['single-choose', 'Выберите «Early Birds — 1 персона»'],
    ['pair-choose', 'Выберите «Early Birds — 2 персоны»'],
    ['vip-choose', 'Выберите «VIP билет»'],
    ['choose', 'Выбор билетов']
  ]) {
    const action = get(id)
    assert.equal(action.href, 'https://ticketcode.ru/embed/' + sampleId)
    action.click({ button: 0, preventDefault() {} })
    assert.equal(frame.src, action.href)
    assert.ok(get('checkout').open)
    assert.equal(get('checkout-title').textContent, label)
    get('button').click()
    assert.ok(!get('checkout').open)
  }
  const details = () => ['single','pair','vip-pass'].map(id => get(id + '-price').textContent.replace(/\D/g,''))
  assert.deepEqual(details(), page.prices)
  page.advanceToCutoff()
  assert.deepEqual(details(), ['7000','14000','10000'])
})

test('only the active TicketCode frame switches to buyer layout, which survives reopening', () => {
  const origin = 'https://ticketcode.ru'
  const data = { type: 'TC_GOAL', goal: 'begin_checkout' }
  const source = {}
  const page = render({ live: sampleId })
  const frame = page.element('order-form')
  const title = page.element('checkout-title')
  const click = { button: 0, preventDefault() {} }
  page.element('single-choose').click(click)
  frame.contentWindow = source
  for (const other of [
    { origin: 'https://example.com' }, { source: {} }, { data: null },
    { data: { type: 'TC_GOAL', goal: 'view_item' } },
    { data: { type: 'other', goal: 'begin_checkout' } }
  ]) {
    page.message({ origin, source, data, ...other })
    assert.equal(frame.dataset.step, undefined)
    assert.equal(title.textContent, 'Выберите «Early Birds — 1 персона»')
  }
  page.message({ origin, source, data })
  assert.equal(frame.dataset.step, 'buyer')
  assert.equal(title.textContent, 'Укажите ФИО, телефон и email')
  page.element('button').click()
  page.element('choose').click(click)
  assert.equal(frame.dataset.step, 'buyer')
  assert.equal(title.textContent, 'Укажите ФИО, телефон и email')
  assert.equal(frame.src, origin + '/embed/' + sampleId)
})

test('incomplete, conflicting and local-only settings keep public checkout closed', () => {
  for (const bad of [undefined, {}, { live: 'invalid' }, { draft: sampleId }, { draft: sampleId, live: sampleId }, { rehearsal: sampleId }, { rehearsal: sampleId, live: sampleId }]) {
    const r = render(bad, change, 'sujet.live')
    assert.ok(r.links.every(link => link.hidden))
    assert.ok(r.element('ticket').hidden)
    for (const action of ['choose', 'vip-choose', 'single-choose', 'pair-choose', 'standalone']) {
      assert.equal(r.element(action).href, undefined)
    }
  }
})

test('rehearsal stays at 10 ₽ per item before and after the January change', () => {
  for (const now of [change - 1, change, change + 86400000]) {
    const r = render({ draft: sampleId }, now)
    assert.deepEqual(r.prices, ['10','10','10'])
    assert.equal(r.element('vip-pass-price').textContent, '10 ₽')
    assert.ok(!r.element('.rehearsal').hidden)
    assert.ok(r.links.every(link => !link.hidden))
    assert.equal(r.element('choose').href, 'https://ticketcode.ru/embed/' + sampleId)
    assert.equal(r.element('standalone').href, r.element('choose').href)
  }
})

test('Early Birds names persist when an open page changes prices at midnight in Moscow', () => {
  const page = render({ live: sampleId }, change - 1, 'sujet.live')
  assert.deepEqual(page.prices, ['5000','9500','10000'])
  assert.equal(page.timeout, 1)
  assert.ok(!page.element('.early-notice').hidden)
  assert.deepEqual(page.names, expectedNames)
  page.advanceToCutoff()
  assert.deepEqual(page.prices, ['7000','14000','10000'])
  assert.deepEqual(page.names, expectedNames)
  assert.ok(page.element('.early-notice').hidden && page.element('.rehearsal').hidden)
})
