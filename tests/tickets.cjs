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

function render(config, now = change - 1, hostname = '127.0.0.1') {
  const links = [{ hidden: true }, { hidden: true }]
  const elements = new Map()
  function element(id) {
    if (!elements.has(id)) elements.set(id, { hidden: true })
    return elements.get(id)
  }
  const prices = [...ticketPage.matchAll(/data-price="(\d+)"(?: data-early="(\d+)")?/g)]
    .map(([, price, early]) => ({
      dataset: { price, early },
      querySelector() { return this }
    }))
  const ticket = element('ticket')
  ticket.querySelector = element
  const badges = [...ticketPage.matchAll(/class="early"/g)].map(() => ({ hidden: false }))
  ticket.querySelectorAll = selector => selector === '.early' ? badges : prices
  const document = {
    querySelectorAll: () => links, getElementById: element, addEventListener() {}
  }
  const window = { sujetEvent: config, addEventListener() {} }
  let timeout
  runInNewContext(script, {
    document, window, location: { hostname },
    Date: { parse: Date.parse, now: () => now },
    setTimeout(fn, delay) { timeout = delay }
  })
  return {
    prices: prices.map(p => p.textContent?.replace(/\D/g, '')),
    links, element, timeout, badges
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
      assert.equal(r.badges.length, 2)
      assert.ok(r.badges.every(b => b.hidden === (now >= change)))
    }
  }
})

test('incomplete, conflicting and local-only settings keep public checkout closed', () => {
  for (const bad of [undefined, {}, { live: 'invalid' }, { draft: sampleId }, { draft: sampleId, live: sampleId }, { rehearsal: sampleId }, { rehearsal: sampleId, live: sampleId }]) {
    const r = render(bad, change, 'sujet.live')
    assert.ok(r.links.every(link => link.hidden))
    assert.ok(r.element('ticket').hidden)
    assert.equal(r.element('choose').href, undefined)
  }
})

test('rehearsal stays at 10 ₽ per item before and after the January change', () => {
  for (const now of [change - 1, change, change + 86400000]) {
    const r = render({ draft: sampleId }, now)
    assert.deepEqual(r.prices, ['10','10','10'])
    assert.ok(!r.element('.rehearsal').hidden)
    assert.ok(r.links.every(link => !link.hidden))
    assert.equal(r.element('choose').href, 'https://ticketcode.ru/embed/' + sampleId)
    assert.equal(r.element('standalone').href, r.element('choose').href)
  }
})

test('early prices expire at midnight on 5 January in Moscow', () => {
  const before = render({ live: sampleId }, change - 1, 'sujet.live')
  assert.deepEqual(before.prices, ['5000','9500','10000'])
  assert.equal(before.timeout, 1)
  assert.ok(!before.element('.early-notice').hidden)
  const after = render({ live: sampleId }, change, 'sujet.live')
  assert.deepEqual(after.prices, ['7000','14000','10000'])
  assert.ok(after.badges.every(b => b.hidden))
  assert.ok(after.element('.early-notice').hidden && after.element('.rehearsal').hidden)
})
