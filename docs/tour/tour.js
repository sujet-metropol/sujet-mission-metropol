;(() => {
  const $ = selector => document.querySelector(selector)
  const room=$('.room'), step=$('#step'), play=$('#play'), range=$('#position')
  const panorama=$('#panorama'), hint=$('#hint')
  const buttons=[...document.querySelectorAll('nav a')]
  const films=[...document.querySelectorAll('video')]
  const still=matchMedia('(prefers-reduced-motion: reduce)')
  const {stops}=route, last=stops.at(-1), fps=60
  const labels=[
    'Сквозь красные кулисы виден чёрный рояль',
    'Рояль на мраморном полу перед барной стойкой',
    'Зал с витражами между роялем и диджейским пультом',
    'Медведь за диджейским пультом',
    'Кресла у камина и вид на барную стойку'
  ]
  const pointers=new Map()
  const asset = name => 'media/'+name
  const poster = i => load(buttons[i].href)
  const near = n => stops.reduce((best,p,i) => Math.abs(n-p)<Math.abs(n-stops[best]) ? i : best,0)
  let view, source, frame=0, playing=false, wide=false, retry, token=0
  let returning=false
  let active=-1, cancelFrame
  const wait = ms => new Promise(resolve => setTimeout(resolve,ms))
  async function load(url) {
    const img=new Image()
    img.src=url
    await img.decode()
    return img
  }

  function clock(n) {
    const sec=Math.floor(n/fps)
    return Math.floor(sec/60)+':'+String(sec%60).padStart(2,'0')
  }
  function position(n) {
    frame=Math.max(0,Math.min(last,n))
    range.value=frame
    range.style.setProperty('--at',frame/last*100+'%')
    $('#time').textContent=clock(frame)
    // The booth stays in view during the approach, well before its close-up.
    const i=frame<126 ? 0 : frame<399 ? 1 : frame<514 ? 2 : frame<1047 ? 3 : 4
    const text=buttons[i].textContent+' · '+clock(frame)
    if (range.getAttribute('aria-valuetext')!==text) range.setAttribute('aria-valuetext',text)
    if (active!==i) {
      active=i
      buttons.forEach((b,k) => {
        if (k===i) b.setAttribute('aria-current','step')
        else b.removeAttribute('aria-current')
      })
      room.setAttribute('aria-label',labels[i])
      $('#status').textContent=(i+1)+' из 5. '+labels[i]
    }
  }
  function controls() {
    document.body.classList.toggle('walking',playing)
    document.body.classList.toggle('exploring',wide)
    const text=frame===last ? 'Пройти обратно' : frame ? 'Продолжить' : 'Начать тур'
    $('#destination').textContent=text
    play.setAttribute('aria-label',playing ? 'Пауза' : text)
    panorama.hidden=playing || ![2,4].includes(active)
    panorama.setAttribute('aria-pressed',String(wide))
    panorama.querySelector('span').textContent=wide ? 'К маршруту' : 'Панорама'
    hint.hidden=!panorama.hidden || playing || frame>0
    updateZoom()
  }
  function updateZoom() {
    $('#minus').disabled=view.zoom<=1
    $('#plus').disabled=view.zoom>=2.4
  }
  function cancel() {
    token++
    cancelFrame?.()
    cancelFrame=null
    for (const v of films) v.pause()
    playing=false
    room.removeAttribute('aria-busy')
    room.classList.remove('changing')
    $('#error').hidden=true
    return token
  }
  function failed(next) {
    cancel()
    retry=next
    $('#error').hidden=false
    controls()
  }
  function pause() {
    cancel()
    controls()
  }
  // Fade only between different projections, or when jumping straight to
  // a still with reduced motion. Ordinary travel never replaces a playing view.
  async function switchView(id, image, n, projection=null) {
    if (id!==token) return
    if (!still.matches && source) {
      room.classList.add('changing')
      await wait(210)
      if (id!==token) return
    }
    wide=!!projection
    if (!projection) source=image
    position(n)
    view.present(image,n,projection)
    view.reset(true)
    room.classList.remove('changing')
    controls()
  }
  async function inspect() {
    const id=cancel()
    if (wide) return switchView(id,source,frame)
    const name=buttons[active].dataset.name
    try {
      const [image,depth]=await Promise.all([load(asset(name+'-wide.webp')),load(asset(name+'-depth.webp'))])
      // The hall has a motion-blurred stitch between the two columns.
      // The lounge has a stepped join at the top of the arch.
      const framing=active===2
        ? {x:.21, gap:[1020/image.width,1450/image.width]}
        : {x:.25, top:125/image.height}
      await switchView(id,image,frame,{depth,...framing})
    } catch { if (id===token) failed(inspect) }
  }
  const cached = new Map()
  function localMovie(url) {
    if (!cached.has(url)) {
      cached.set(url, fetch(url).then(response => {
        if (!response.ok) throw Error('Video unavailable')
        return response.blob()
      }).then(blob => URL.createObjectURL(blob)).catch(error => {
        cached.delete(url)
        throw error
      }))
    }
    return cached.get(url)
  }
  async function mediaReady(v, time, id) {
    // The local Python preview server has no byte ranges. A blob keeps
    // random access reliable there. Other hosts can stream from the URL.
    const url=asset(v.dataset.file+'.mp4')
    if (!v.src || v.error) {
      const local=['127.0.0.1','localhost','[::1]'].includes(location.hostname)
      const src=local ? await localMovie(url) : url
      if (id!==token) return
      v.preload='auto'
      v.src=src
    }
    const start=performance.now()
    while (id===token) {
      if (v.error || performance.now()-start>30000) throw Error('Video unavailable')
      if (v.readyState>=2 && (time<1/fps ||
          (v.seekable.length && v.seekable.end(v.seekable.length-1)>=time))) return
      if (v.readyState>=2 && !v.src.startsWith('blob:') && location.protocol.startsWith('http') &&
          performance.now()-start>1200) {
        const src=await localMovie(url)
        if (id===token) v.src=src
      }
      await wait(32)
    }
  }
  function seek(v, time) {
    if (v.readyState>=2 && !v.seeking && Math.abs(v.currentTime-time)<.5/fps) return Promise.resolve()
    return new Promise((resolve,reject) => {
      v.onerror=reject
      v.onseeked=resolve
      v.currentTime=time
    })
  }
  // Each direction is one continuous encode of the same captured path.
  // Switching directions keeps the last rendered mesh in place until the
  // corresponding frame has decoded.
  async function travel(destination, mode='tour') {
    const id=cancel()
    const to=clampFrame(destination)
    const jump=mode==='seek', direct=mode==='stop'
    const backwards=!jump && to<frame
    const v=films[backwards ? 1 : 0]
    const mapFrame=n => backwards ? last-n : n
    const from=frame
    const again=() => travel(to,mode)
    try {
      if (wide) {
        await switchView(id,source,frame)
        if (id!==token) return
      }
      if (direct && (still.matches || navigator.connection?.saveData)) {
        await switchView(id,await poster(near(to)),to)
        return
      }
      if (to===frame && !jump) {
        view.reset()
        controls()
        return
      }
      hint.classList.add('seen')
      room.setAttribute('aria-busy','true')
      const time=(mapFrame(jump ? to : from)+.25)/fps
      await mediaReady(v,time,id)
      if (id!==token) return
      await seek(v,time)
      if (id!==token) return
      room.removeAttribute('aria-busy')
      const present=n => {
        source=v
        position(n)
        view.present(v,frame)
      }
      if (jump) {
        returning=false
        present(to)
        controls()
        return
      }
      returning=backwards && !direct
      playing=true
      controls()
      function speed(n) {
        if (!direct) return 1
        const ramp=Math.min(1,Math.min(Math.abs(n-from),Math.abs(to-n))/48)
        return .65+Math.min(1.05,Math.abs(to-from)/440)*ramp*ramp*(3-2*ramp)
      }
      function schedule() {
        if (v.requestVideoFrameCallback) {
          const handle=v.requestVideoFrameCallback((now,data) => draw(data.mediaTime))
          cancelFrame=() => v.cancelVideoFrameCallback(handle)
        } else {
          const handle=requestAnimationFrame(() => draw(v.currentTime))
          cancelFrame=() => cancelAnimationFrame(handle)
        }
      }
      function finish() {
        if (id!==token) return
        pause()
        present(to)
        controls()
      }
      function draw(seconds) {
        if (id!==token) return
        const n=mapFrame(Math.round(seconds*fps))
        if (backwards ? n<=to : n>=to) { finish(); return }
        present(n)
        const rate=speed(n)
        if (Math.abs(rate-v.playbackRate)>.04) v.playbackRate=rate
        schedule()
      }
      v.onended=finish
      v.onerror=() => { if (id===token) failed(again) }
      v.playbackRate=speed(from)
      schedule()
      await v.play()
    } catch {
      if (id===token) failed(again)
    }
  }
  function clampFrame(n) { return Math.min(last,Math.max(0,Math.round(n))) }
  function toggle() {
    if (playing || room.hasAttribute('aria-busy')) pause()
    else travel(frame===last || (returning && frame>0) ? 0 : last)
  }
  function zoom(ratio) {
    hint.classList.add('seen')
    view.magnify(ratio)
    updateZoom()
  }
  function reset() {
    view.reset()
    updateZoom()
  }
  buttons.forEach((button,i) => button.addEventListener('click',event => {
    if (!view || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    travel(stops[i],'stop')
  }))
  range.max=last
  range.oninput=() => travel(Number(range.value),'seek')
  play.onclick=step.onclick=toggle
  panorama.onclick=inspect
  $('#error button').onclick=() => retry()
  $('#plus').onclick=() => zoom(1.25)
  $('#minus').onclick=() => zoom(.8)
  $('#reset').onclick=reset
  document.addEventListener('visibilitychange',() => {
    if (document.hidden && view) pause()
  })

  function touch() {
    const [a,b=a]=pointers.values()
    return {x:(a.clientX+b.clientX)/2,y:(a.clientY+b.clientY)/2,
      distance:Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY)}
  }
  room.addEventListener('pointerdown',event => {
    if (!view || event.button!==0 || pointers.size>=2) return
    room.setPointerCapture(event.pointerId)
    pointers.set(event.pointerId,event)
  })
  room.addEventListener('pointermove',event => {
    if (!view) return
    if (!pointers.has(event.pointerId)) {
      if (event.pointerType==='mouse') view.lean(2*event.clientX/innerWidth-1,2*event.clientY/innerHeight-1)
      return
    }
    hint.classList.add('seen')
    const before=touch()
    pointers.set(event.pointerId,event)
    const after=touch()
    if (before.distance && after.distance) zoom(after.distance/before.distance)
    view.pan(after.x-before.x,after.y-before.y)
  })
  for (const type of ['pointerup','pointercancel','lostpointercapture']) {
    room.addEventListener(type,e => pointers.delete(e.pointerId))
  }
  room.addEventListener('wheel',event => {
    if (!view || event.ctrlKey || event.metaKey) return
    event.preventDefault()
    zoom(Math.exp(-event.deltaY*(event.deltaMode ? .035 : .0016)))
  },{passive:false})
  document.addEventListener('keydown',event => {
    if (!view || event.ctrlKey || event.altKey || event.metaKey) return
    if (event.target===range && event.code.startsWith('Arrow')) return
    if (event.code==='Space' && event.target.closest('button')) return
    const actions={
      Escape: () => wide ? inspect() : playing ? pause() : $('.close').click(),
      ArrowRight: () => travel(stops.find(n => n>frame) ?? last,'stop'),
      ArrowLeft: () => travel(stops.findLast(n => n<frame) ?? 0,'stop'),
      ArrowUp:toggle, Space:toggle,
      KeyA:() => view.pan(44,0), KeyD:() => view.pan(-44,0),
      KeyW:() => view.pan(0,44), KeyS:() => view.pan(0,-44),
      Equal:() => zoom(1.2), Minus:() => zoom(1/1.2), Digit0:reset
    }
    const action=actions[event.code]
    if (!action) return
    event.preventDefault()
    if (event.repeat && !event.code.startsWith('Key')) return
    action()
  })
  async function start() {
    $('#error').hidden=true
    try {
      const [img,atlas]=await Promise.all([poster(0),load(asset('geometry.webp')).catch(() => null)])
      view=createVenueView($('.frame'),atlas)
      source=img
      position(0)
      view.present(source,frame)
      step.hidden=$('.tools').hidden=$('.transport').hidden=false
      controls()
    } catch { retry=start; $('#error').hidden=false }
  }
  start()
})()
