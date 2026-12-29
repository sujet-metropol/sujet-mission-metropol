(() => {
  if (document.getElementById('ticket').hidden) return
  const listing = document.getElementById('listing')
  const selection = document.getElementById('selection')
  const vip = document.getElementById('vip-view')
  const vipLink = listing.querySelector('a[href="#vip"]')
  const back = vip.querySelector('.all-tickets')
  // Telegram supplies the launch destination in the query and its own data
  // in the fragment. Explicit navigation always overrides the launch view.
  const start = new URLSearchParams(location.search).get('tgWebAppStartParam')

  function showInvitation(event) {
    const hash = location.hash.slice(1)
    // Old menu and checkout links also land on SUJET. Only a guest's click
    // on a purchase button may load TicketCode.
    const view = ['menu', 'selection', 'tickets', 'vip'].includes(hash) ? hash : start
    const isVip = view === 'vip'
    const fromVip = !vip.hidden
    vip.hidden = !isVip
    listing.hidden = isVip
    if (event) {
      const target = isVip ? back : fromVip && hash !== 'selection' ? vipLink : selection.querySelector('button')
      target.focus({ preventScroll: true })
    }
    if (hash === 'selection') selection.scrollIntoView()
    else window.scrollTo(0, 0)
  }
  showInvitation()
  window.addEventListener('hashchange', showInvitation)
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || document.querySelector('dialog[open]')) return
    if (!vip.hidden) location.hash = '#tickets'
  })

  for (const button of listing.querySelectorAll('button[aria-controls]')) {
    const details = document.getElementById(button.getAttribute('aria-controls'))
    button.addEventListener('click', () => details.showModal())
    details.querySelector('button').addEventListener('click', () => details.close())
  }
})()
