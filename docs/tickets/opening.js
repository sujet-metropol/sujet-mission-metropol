// Play the site's feather and eye sequence once per Telegram launch.
// The ordinary ticket page never loads the renderer or these images.
(() => {
  const page = document.documentElement
  if (!page.dataset.miniApp || document.getElementById('ticket').hidden ||
      matchMedia('(prefers-reduced-motion: reduce)').matches || navigator.connection?.saveData) return

  // Direct chat buttons, including older links, should respond immediately.
  const start = new URLSearchParams(location.search).get('tgWebAppStartParam')
  if (start === 'tickets' || start === 'checkout') return
  const opening = document.getElementById('opening')
  if (!opening.showModal) return
  const canvas = opening.querySelector('canvas')
  const vip = !document.getElementById('vip-view').hidden
  const poster = document.querySelector(vip ? '.vip-art' : '.poster')
  const base = '../assets/premiere/'
  let gpu, frame, timeout

  function finish() {
    if (opening.open) opening.close()
  }
  opening.addEventListener('close', () => {
    cancelAnimationFrame(frame)
    clearTimeout(timeout)
    gpu?.release()
    canvas.width = canvas.height = 0
  }, { once: true })
  opening.querySelector('button').addEventListener('click', finish)
  opening.showModal()
  timeout = setTimeout(finish, 2300)

  function loadScript(file) {
    return new Promise((resolve, reject) => {
      const script = document.createElement('script')
      script.src = base + file
      script.onload = resolve
      script.onerror = reject
      document.head.append(script)
    })
  }
  async function print(file) {
    const image = new Image()
    image.src = base + file
    await image.decode()
    return image
  }

  async function play() {
    const [logo, plume, eye] = await Promise.all([
      print('absinthe-crest.webp'), print('fan.webp'), print('look.webp'),
      loadScript('paint.js?v=8'), loadScript('fan.js?v=3')
    ])
    if (!opening.open) return
    gpu = createFanRenderer(canvas)
    // A transparent print lets the pupil open directly onto live ticket controls.
    const draw = makeIntro(canvas, { logo, plume, eye, shot: surface(1, 1) }, gpu)
    const start = performance.now()
    clearTimeout(timeout)
    timeout = setTimeout(finish, 3900)
    function tick(now) {
      const s = Math.max(0, now - start) / 650
      if (!opening.open || s >= 4.65) return finish()
      try {
        const width = opening.clientWidth
        const height = opening.clientHeight
        const { x, y, width: w } = poster.getBoundingClientRect()
        // Land on the printed SUJET seal or the top spade of the VIP pass.
        const r = w * (vip ? .037 : .151)
        const scene = { x, y, W: w, base: r, logoR: r,
          logoX: x + w * (vip ? .17 : .205), logoY: y + w * (vip ? .23 : .184) }
        draw({ width, height, ratio: Math.min(devicePixelRatio, gpu ? 2 : 1.25),
          s, scene, clock: Math.max(0, 7.85 - s * 2.85), t: Math.PI * (5.5 + s * 1.66) / 6 })
        opening.classList.add('playing')
        opening.style.opacity = 1 - ramp(4.21, 4.59, s)
        frame = requestAnimationFrame(tick)
      } catch {
        finish()
      }
    }
    frame = requestAnimationFrame(tick)
  }
  play().catch(finish)
})()
