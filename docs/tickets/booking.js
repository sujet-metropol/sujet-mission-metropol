(() => {
  const { draft, rehearsal, live } = window.sujetEvent || {}
  if (rehearsal || (draft && (live || location.hostname !== '127.0.0.1'))) return
  const preview = Boolean(draft)
  const event = draft || live
  if (!/^[a-z0-9]{20,40}$/.test(event || '')) return
  const provider = 'https://ticketcode.ru'
  const destination = provider + '/embed/' + event

  // The Mini App has a persistent ticket button outside the invitation.
  if (window.frameElement?.id === 'sujet-site') return
  for (const link of document.querySelectorAll('.ticket-link')) {
    link.hidden = false
  }
  const box = document.getElementById('box-office')
  if (!box) return
  const ticket = document.getElementById('ticket')
  const checkout = document.getElementById('checkout')
  const title = document.getElementById('checkout-title')
  const entry = document.getElementById('order-form')
  const fallback = document.getElementById('standalone')
  const earlyEnd = Date.parse('2027-01-05T00:00:00+03:00')

  if (preview) {
    document.getElementById('heading').textContent = 'Тестовые билеты'
    title.textContent = 'Тестовая оплата'
    document.getElementById('test-warning').hidden = false
  }

  function updatePrices() {
    const early = Date.now() < earlyEnd
    const format = price => price.toLocaleString('ru-RU') + '\u00a0₽'
    for (const item of ticket.querySelectorAll('[data-price]')) {
      const rate = early && item.dataset.early || item.dataset.price
      const price = format(preview ? 10 : Number(rate))
      item.querySelector('strong').textContent = price
      document.getElementById(item.id + '-price').textContent = price
    }
    ticket.querySelector('.early-notice').hidden = preview || !early
    ticket.querySelector('.rehearsal').hidden = !preview
  }
  updatePrices()
  window.addEventListener('pageshow', updatePrices)
  document.addEventListener('visibilitychange', updatePrices)
  const untilChange = earlyEnd - Date.now()
  if (untilChange > 0 && untilChange < 2147483647) setTimeout(updatePrices, untilChange)
  fallback.href = destination
  document.getElementById('closed').hidden = true
  ticket.hidden = false
  // The ticket list needs extra height on phones. Once TicketCode opens the
  // buyer fields, let the widget alone scroll so it can bring them into view.
  window.addEventListener('message', e => {
    if (e.origin !== provider || !entry.contentWindow || e.source !== entry.contentWindow) return
    if (e.data?.type !== 'TC_GOAL' || e.data.goal !== 'begin_checkout') return
    entry.dataset.step = 'buyer'
    if (!preview) title.textContent = 'Укажите ФИО, телефон и email'
  })
  for (const link of ticket.querySelectorAll('[data-checkout]')) {
    link.href = destination
    if (typeof checkout.showModal !== 'function') continue
    link.setAttribute('aria-haspopup', 'dialog')
    link.addEventListener('click', e => {
      if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || e.button !== 0) return
      e.preventDefault()
      link.closest('dialog')?.close()
      // TicketCode handles the final category and quantity inside the same event.
      const label = link.dataset.checkout
      if (!preview && entry.dataset.step !== 'buyer') {
        title.textContent = label ? 'Выберите «' + label + '»' : 'Выбор билетов'
      }
      if (!entry.hasAttribute('src')) entry.src = destination
      checkout.showModal()
    })
  }
  // Keep the frame mounted between opens so guests can recheck their choice.
  checkout.querySelector('button').addEventListener('click', () => checkout.close())
})()
