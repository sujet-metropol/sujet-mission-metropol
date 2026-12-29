// The ticket page works independently of Telegram and its SDK. Only load
// the bridge for a Mini App launch, including a reload after in-app navigation.
(() => {
  const miniApp = new URLSearchParams(location.search).get('telegram') === '1'
  if (!miniApp && !new URLSearchParams(location.hash.slice(1)).has('tgWebAppVersion')) return
  document.documentElement.dataset.miniApp = 'true'

  // Keep the Telegram session and checkout in this document. The invitation,
  // tour and program share a full-screen view with an always visible way back.
  const site = document.getElementById('site-view')
  if (site.showModal) {
    const visit = document.getElementById('visit')
    for (const link of [visit, ...document.querySelectorAll('footer a, .program-link')]) {
      link.setAttribute('aria-haspopup', 'dialog')
      link.addEventListener('click', event => {
        if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
        event.preventDefault()
        const frame = document.createElement('iframe')
        frame.id = 'sujet-site'
        frame.title = link === visit ? 'Миссия Метрополь' : link.textContent.trim()
        frame.allow = 'autoplay; fullscreen'
        frame.referrerPolicy = 'no-referrer'
        frame.src = link.href
        site.prepend(frame)
        site.setAttribute('aria-label', frame.title)
        site.addEventListener('close', () => {
          frame.remove()
          // The program can also sit over a live order, including one from VIP.
          if (!link.classList.contains('program-link')) location.hash = '#tickets'
        }, { once: true })
        site.showModal()
      })
    }
    site.querySelector('button').addEventListener('click', () => site.close())
  }

  const sdk = document.createElement('script')
  sdk.src = 'https://telegram.org/js/telegram-web-app.js?65'
  sdk.onload = () => {
    const app = window.Telegram?.WebApp
    if (!app || app.platform === 'unknown') return

    document.documentElement.dataset.telegram = 'true'
    app.ready()
    app.expand()
    const supports = version => app.isVersionAtLeast(version)
    if (!supports('6.1')) return
    const green = '#0b3027'
    app.setBackgroundColor(green)
    if (supports('6.9')) app.setHeaderColor(green)
    if (supports('7.10')) app.setBottomBarColor(green)

    const vip = document.getElementById('vip-view')
    const ticket = document.getElementById('ticket')
    const launch = document.getElementById('launch')
    const belowMenu = () => !ticket.hidden && launch.hidden
    const openDialog = () => site.open ? site : document.querySelector('dialog[open]')
    function syncBack() {
      if (openDialog() || belowMenu()) app.BackButton.show()
      else app.BackButton.hide()
    }
    // Let visitors scroll the long invitation without minimizing Telegram.
    if (supports('7.7') && app.isVerticalSwipesEnabled) {
      const syncSwipes = () => {
        if (site.open) app.disableVerticalSwipes()
        else app.enableVerticalSwipes()
      }
      new MutationObserver(syncSwipes).observe(site, { attributeFilter: ['open'] })
      if (site.open) syncSwipes()
    }
    app.BackButton.onClick(() => {
      const dialog = openDialog()
      if (dialog) dialog.close()
      else if (belowMenu()) location.hash = vip.hidden ? '#menu' : '#tickets'
    })
    const observer = new MutationObserver(syncBack)
    for (const layer of document.querySelectorAll('dialog, #vip-view, #launch')) {
      observer.observe(layer, { attributeFilter: ['open', 'hidden'] })
    }
    syncBack()

    // Keep checkout embedded. Offer a separate way out if a bank cannot
    // open its payment link from Telegram's webview.
    const fallback = document.getElementById('standalone')
    fallback.querySelector('span').textContent = 'Открыть TicketCode в браузере'
    fallback.addEventListener('click', event => {
      if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
      app.openLink(fallback.href)
      event.preventDefault()
    })
  }
  document.head.append(sdk)
})()
