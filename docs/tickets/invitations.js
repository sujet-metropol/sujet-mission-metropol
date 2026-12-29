(() => {
  if (document.getElementById('ticket').hidden) return
  const listing = document.getElementById('listing')
  const launch = document.getElementById('launch')
  const selection = document.getElementById('selection')
  const vip = document.getElementById('vip-view')
  const vipLink = listing.querySelector('a[href="#vip"]')
  const back = vip.querySelector('.all-tickets')
  // Telegram supplies the launch destination in the query and its own data
  // in the fragment. Explicit navigation always overrides the launch view.
  const miniApp = document.documentElement.dataset.miniApp === 'true'
  const start = new URLSearchParams(location.search).get('tgWebAppStartParam')

  function showInvitation(event) {
    const hash = location.hash.slice(1)
    const view = ['menu', 'tickets', 'vip'].includes(hash) ? hash : start
    const isVip = view === 'vip'
    const isMenu = miniApp && !isVip && view !== 'tickets' && view !== 'checkout'
    const fromVip = !vip.hidden
    vip.hidden = !isVip
    listing.hidden = isVip
    launch.hidden = !isMenu
    selection.hidden = isMenu
    if (event) {
      const target = isVip ? back : isMenu ? launch.querySelector('a') :
        fromVip ? vipLink : selection.querySelector('button')
      target.focus({ preventScroll: true })
    }
    window.scrollTo(0, 0)
    return view
  }
  // Only the initial bot launch opens the order form. Back returns to the list.
  const initialView = showInvitation()
  if (miniApp && initialView === 'checkout' && document.getElementById('checkout').showModal) {
    document.getElementById('choose').click()
  }
  window.addEventListener('hashchange', showInvitation)
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || document.querySelector('dialog[open]')) return
    if (!vip.hidden) location.hash = '#tickets'
    else if (miniApp && launch.hidden) location.hash = '#menu'
  })

  for (const button of listing.querySelectorAll('button[aria-controls]')) {
    const details = document.getElementById(button.getAttribute('aria-controls'))
    button.addEventListener('click', () => details.showModal())
    details.querySelector('button').addEventListener('click', () => details.close())
  }
})()
