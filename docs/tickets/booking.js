(() => {
  const { draft, rehearsal, live } = window.sujetEvent || {}
  const testEvent = rehearsal || (location.hostname === '127.0.0.1' && draft)
  if (testEvent && live) return
  const preview = Boolean(testEvent)
  const event = testEvent || live
  if (!/^[a-z0-9]{20,40}$/.test(event || '')) return
  const destination = 'https://ticketcode.ru/embed/' + event

  for (const link of document.querySelectorAll('.ticket-link')) {
    link.hidden = false
  }
  const box = document.getElementById('box-office')
  if (!box) return
  const ticket = document.getElementById('ticket')
  const open = document.getElementById('choose')
  const checkout = document.getElementById('checkout')
  const entry = document.getElementById('order-form')
  const fallback = document.getElementById('standalone')
  const earlyEnd = Date.parse('2027-01-05T00:00:00+03:00')

  if (preview) {
    document.getElementById('heading').textContent = 'Тестовые билеты'
    document.getElementById('checkout-title').textContent = 'Тестовая оплата'
    document.getElementById('test-warning').hidden = false
  }

  function updatePrices() {
    const early = Date.now() < earlyEnd
    const format = price => price.toLocaleString('ru-RU') + '\u00a0₽'
    for (const item of ticket.querySelectorAll('[data-price]')) {
      const rate = early && item.dataset.early || item.dataset.price
      item.querySelector('strong').textContent = format(preview ? 10 : Number(rate))
    }
    ticket.querySelector('.early-notice').hidden = preview || !early
    ticket.querySelector('.rehearsal').hidden = !preview
    // Keep the pair in rehearsal. Its only confirmed selling price is Early Birds.
    ticket.querySelector('.pair').hidden = !preview && !early
    ticket.querySelector('.early').hidden = !preview && !early
  }
  updatePrices()
  window.addEventListener('pageshow', updatePrices)
  document.addEventListener('visibilitychange', updatePrices)
  const untilChange = earlyEnd - Date.now()
  if (untilChange > 0 && untilChange < 2147483647) setTimeout(updatePrices, untilChange)
  open.href = fallback.href = destination
  document.getElementById('closed').hidden = true
  ticket.hidden = false
  if (typeof checkout.showModal !== 'function') return
  open.setAttribute('aria-haspopup', 'dialog')
  open.addEventListener('click', e => {
    if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || e.button !== 0) return
    e.preventDefault()
    if (!entry.hasAttribute('src')) entry.src = destination
    checkout.showModal()
  })
  // Keep the frame mounted between opens so guests can recheck their choice.
  checkout.querySelector('button').addEventListener('click', () => checkout.close())
})()
