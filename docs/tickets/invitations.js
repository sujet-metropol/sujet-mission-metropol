(() => {
  if (document.getElementById('ticket').hidden) return
  const listing = document.getElementById('listing')
  const vip = document.getElementById('vip-view')
  const vipLink = listing.querySelector('a[href="#vip"]')
  const back = vip.querySelector('.all-tickets')
  // Telegram supplies the launch destination in the query and its own data
  // in the fragment. Explicit navigation always overrides the launch view.
  const startVip = new URLSearchParams(location.search).get('tgWebAppStartParam') === 'vip'

  function showInvitation(event) {
    const isVip = location.hash === '#vip' || (startVip && location.hash !== '#tickets')
    vip.hidden = !isVip
    listing.hidden = isVip
    if (event) (isVip ? back : vipLink).focus({ preventScroll: true })
    window.scrollTo(0, 0)
  }
  showInvitation()
  window.addEventListener('hashchange', showInvitation)
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !vip.hidden && !document.querySelector('dialog[open]')) {
      location.hash = '#tickets'
    }
  })

  for (const button of listing.querySelectorAll('button[aria-controls]')) {
    const details = document.getElementById(button.getAttribute('aria-controls'))
    button.addEventListener('click', () => details.showModal())
    details.querySelector('button').addEventListener('click', () => details.close())
  }
})()
