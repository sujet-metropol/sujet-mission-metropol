const q=s=>document.querySelector(s)
let canvas=q('#screen')
const stills=[q('#look'),q('#plume')]
const logo=q('#gold'),entry=q('#intro'),eyeSound=q('#eye-sound')
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
// Scroll and resize can read .matches before the queued media event.
// In Chromium that read can consume a pending change on the same list.
const motionChanges=matchMedia(reduced.media)
let elapsed=0,last=0,raf=0,ready=false
const pulseAngle=t=>tau*t/12

// Let input and the deal keep running while the painter composites the next
// frame. Keep at most one in flight per canvas and only the newest pending pose.
let worker
const pendingPrints=new Map()
const players=new Map()
function useMainThread(){
  worker?.terminate()
  worker=null
  for(const resolve of pendingPrints.values())resolve(null)
  pendingPrints.clear()
  for(const player of players.values())player.fallback()
}
if(window.Worker && window.createImageBitmap && window.OffscreenCanvas &&
   OffscreenCanvas.prototype.transferToImageBitmap){
  try{
    worker=new Worker('assets/premiere/paint.js?v=8')
    worker.onmessage=({data:{id,bitmap,version,accelerated}})=>{
      if(pendingPrints.has(id)){
        pendingPrints.get(id)(bitmap)
        pendingPrints.delete(id)
      }else players.get(id).present(bitmap,version,accelerated)
    }
    worker.onerror=worker.onmessageerror=useMainThread
  }catch{useMainThread()}
}
function createPlayer(id,target,onPaint){
  const images={}
  let drawLocal,current,queued,loading=false,version=0,renderer='canvas'
  let display
  // A canvas cannot switch from bitmaprenderer to 2D. Keep the last frame
  // visible until we actually need to paint locally after a worker failure.
  function useCanvas(){
    if(display){
      const local=target.cloneNode(false)
      target.replaceWith(local)
      target=local
    }
    display=null
  }
  async function load(sources){
    Object.assign(images,sources)
    if(!worker)return
    const requestVersion=version
    try{
      const names=Object.keys(sources)
      const copies=await Promise.all(names.map(k=>createImageBitmap(sources[k])))
      if(!worker||version!==requestVersion){
        for(const copy of copies)copy.close()
        return
      }
      const textures=Object.fromEntries(names.map((k,i)=>[k,copies[i]]))
      worker.postMessage({id,images:textures},copies)
    }catch{useMainThread()}
  }
  function draw(frame){
    if(loading||current){queued=frame;return}
    if(!worker){
      useCanvas()
      renderer='canvas'
      drawLocal??=createPainter(target,id,images)
      drawLocal(frame)
      onPaint(frame)
      return
    }
    current=frame
    worker.postMessage({id,frame,version})
  }
  function flush(){
    current=null
    if(queued&&!loading){
      const next=queued
      queued=null
      draw(next)
    }
  }
  function present(bitmap,sequence,accelerated){
    if(sequence!==version){bitmap.close();return}
    if(current){
      renderer=accelerated?'webgl':'canvas'
      if(target.width!==bitmap.width||target.height!==bitmap.height){
        target.width=bitmap.width
        target.height=bitmap.height
      }
      // Hand over the finished portrait without copying a full image back
      // through the CPU. Two such images can be visible during a turn.
      if(id!=='intro'&&display===undefined){
        try{display=target.getContext('bitmaprenderer')}catch{display=null}
      }
      if(display){
        try{display.transferFromImageBitmap(bitmap)}catch{useCanvas()}
      }
      if(!display){
        const g=target.getContext('2d')
        g.globalCompositeOperation='copy'
        g.drawImage(bitmap,0,0)
        g.globalCompositeOperation='source-over'
      }
      onPaint(current)
    }
    bitmap.close()
    flush()
  }
  function fallback(){
    queued??=current
    flush()
  }
  function release(){
    version++
    worker?.postMessage({id,release:true})
    current=queued=drawLocal=null
    target.width=target.height=0
  }
  async function reload(parts=images){
    loading=true
    await load(parts)
    loading=false
    flush()
  }
  const player={
    draw,load,present,fallback,release,reload,
    get busy(){return !!current||loading},
    get renderer(){return renderer},
    get frame(){return target}
  }
  players.set(id,player)
  return player
}
// Draw straight into the visible surface on accelerated browsers. The worker
// stays available for the deck and can take over at any point in the opening.
function openingPlayer(onPaint){
  const images={}
  let gpu,paint,backup
  function fallback(){
    if(backup)return
    const replacement=canvas.cloneNode(false)
    canvas.replaceWith(replacement)
    canvas=replacement
    gpu=paint=null
    backup=createPlayer('intro',canvas,onPaint)
    backup.reload(images)
  }
  try{
    if(!reduced.matches && typeof createFanRenderer==='function')gpu=createFanRenderer(canvas)
  }catch{fallback()}
  if(!gpu)return backup||createPlayer('intro',canvas,onPaint)
  canvas.addEventListener('webglcontextlost',fallback,{once:true})
  return {
    get busy(){return !!backup?.busy},
    get renderer(){return gpu?'webgl':'canvas'},
    load(parts){
      Object.assign(images,parts)
      return backup?.load(parts)
    },
    draw(frame){
      if(gpu){
        try{
          paint??=makeIntro(canvas,images,gpu)
          paint(frame)
          onPaint(frame)
          return
        }catch{fallback()}
      }
      backup.draw(frame)
    },
    release(){
      if(backup)backup.release()
      else{gpu.release();paint=null}
    },
    reload(){return backup?.reload()}
  }
}
let soundRadius=0
function positionSound({width,height,scene,s}){
  const {x,y,r,mark}=openingSeal(width,height,scene,s)
  if(mark!==soundRadius){
    eyeSound.style.width=2*mark+'px'
    soundRadius=mark
  }
  eyeSound.style.transform='translate3d('+(x-mark)+'px,'+(y-mark)+'px,0) scale('+r/mark+')'
  eyeSound.classList.toggle('departing',s>=4.24)
}
const introPaint=openingPlayer(frame=>{
  if(!live)return
  positionSound(frame)
  if(!page.classList.contains('exposed'))page.classList.add('exposed')
  if(frame.scene&&frame.s>=revealSteps[0])captions(frame.s)
})

// Advance the opening as the eye, poster and type finish loading.
const finishAt=4.65
let live=page.classList.contains('opening-film'),fanReady=false,eyeReady=false,failed=false,hold=0
let finishOpening=()=>{
  live=false
  page.classList.remove('opening-film','exposed')
  entry.removeAttribute('aria-busy')
  cancelAnimationFrame(raf)
  raf=0
}
function failOpen(){
  failed=true
  if(live)finishOpening()
}
function skipOpening(){
  finishOpening(document.activeElement===entry)
}
function selectFrame(s){
  // Let the stage keep moving during a long fetch, without rewinding the film.
  return {t:pulseAngle(5.5+s*1.66)+.47*sin(hold*1.85),clock:clamp(7.85-s*2.85,0,7.85)}
}
let viewport
function sizeOpening(){
  viewport={width:page.clientWidth,height:innerHeight,ratio:devicePixelRatio}
}
function render(){
  introPaint.draw({...viewport,
    s:elapsed,...selectFrame(elapsed),scene:ready?geometry:null})
}
function run(now){
  raf=0
  if(!live||!fanReady||document.hidden)return
  if(introPaint.busy){
    // A worker can stop replying without firing an error, even after the
    // prints are ready. Resume at this pose with the same full-size images.
    if(now-last>1500){
      if(!worker){failOpen();return}
      useMainThread()
      last=now
    }
    raf=requestAnimationFrame(run)
    return
  }
  // Use the display timestamp so the motion stays evenly spaced even
  // when input or image work delays a callback within its frame.
  const dt=clamp((now-last)/1000,0,.125)
  last=Math.max(last,now)
  // Only fold the fan when the eye is decoded. Hold the feathered eye until
  // the incoming scene has a decoded poster and final font metrics.
  const limit=ready?finishAt:eyeReady?1.49:.54
  const advance=clamp(limit-elapsed,0,dt)
  elapsed+=advance
  hold+=dt-advance
  if(elapsed>=finishAt){finishOpening();return}
  render()
  raf=requestAnimationFrame(run)
}
function resume(){
  if(!live||!fanReady||document.hidden||raf)return
  last=performance.now()
  raf=requestAnimationFrame(run)
}
function mountFan(){
  sizeOpening()
  render()
  resume()
}
entry.addEventListener('click',e=>{
  if(e.ctrlKey||e.altKey||e.metaKey||e.shiftKey)return
  e.preventDefault();skipOpening()
})
// Only the two fixed opening controls intercept scrolling. Leave zoom
// gestures available and the page's ordinary wheel listeners passive.
for(const surface of [entry,eyeSound]){
  surface.addEventListener('wheel',e=>{if(live&&!e.ctrlKey)e.preventDefault()},{passive:false})
}
addEventListener('keydown',e=>{
  if(!live||e.ctrlKey||e.metaKey||e.altKey)return
  if(['PageUp','PageDown','Home','End','ArrowUp','ArrowDown'].includes(e.key))e.preventDefault()
  if(e.repeat)return
  if(e.target===eyeSound&&e.key!=='Escape')return
  if(e.key==='Escape'||e.key==='Enter'||e.key===' '){e.preventDefault();skipOpening()}
})
function pauseIdleMotion(){
  page.style.setProperty('--idle-state',document.hidden?'paused':'running')
}
pauseIdleMotion()
document.addEventListener('visibilitychange',()=>{
  pauseIdleMotion()
  if(document.hidden){cancelAnimationFrame(raf);raf=0}
  else resume()
})
addEventListener('resize',()=>{
  if(live&&fanReady&&!ready)mountFan()
})
motionChanges.addEventListener('change',()=>{if(reduced.matches&&live)finishOpening()})
if(live){
  entry.setAttribute('aria-busy','true')
  if(location.hash)history.replaceState(null,'',location.pathname+location.search)
}
const fanLoaded=Promise.all([logo.decode(),stills[1].decode()]).then(()=>{
  return introPaint.load({logo,plume:stills[1]})
}).then(()=>{
  fanReady=true
  if(live)mountFan()
}).catch(failOpen)

// From the last red feather to the first card. All timings below are in seconds.
const main=q('main'), brand=q('#brand'), edition=q('#premiere')
// The fixed opening covers the stage. Keep it out of the accessibility
// tree and lock its controls without restyling every painted descendant.
const stageControls=main.querySelectorAll('a,button,video')
function lockStage(locked){
  if(locked){
    if(main.contains(document.activeElement))entry.focus({preventScroll:true})
    main.setAttribute('aria-hidden','true')
  }else main.removeAttribute('aria-hidden')
  for(const control of stageControls)control.inert=locked
}
const portrait=q('.mask'), shot=new Image(), artText=[...document.querySelectorAll('.synopsis>*')]
const revealSteps=[3.78]
const masthead=q('.masthead'),dockTarget=q('.brand-dock'),synopsis=q('.synopsis')
const rotors=[q('.seal-rim'),q('.seal-disc')]
// Only the hollow bezel needs facets. Each one costs a composited layer.
for(let arc=0;arc<360;arc+=18){
  const side=document.createElement('i')
  side.style.setProperty('--arc',arc+'deg')
  rotors[0].append(side)
}
let corrections=null
function alignSeal(dock){
  // Both sides are engraved. Settle each piece to the nearest face-on
  // position around Y, retracing the motion on a partial reverse scroll.
  if(dock===0||dock===1){
    if(corrections){
      for(const rotor of rotors)rotor.style.removeProperty('rotate')
      brand.classList.remove('docking')
    }
    brand.classList.toggle('docked',dock===1)
    corrections=null
    return
  }
  if(!corrections){
    // Sample the free spin once, before changing styles. The small seal
    // is already face-on when returning from the story.
    corrections=brand.classList.contains('docked')?[0,0]:rotors.map(rotor=>{
      const transform=getComputedStyle(rotor).transform
      if(transform==='none')return 0
      const matrix=new DOMMatrixReadOnly(transform)
      const yaw=Math.atan2(matrix.m31,matrix.m11)
      return Math.round(yaw/Math.PI)*Math.PI-yaw
    })
    brand.classList.remove('docked')
    brand.classList.add('docking')
  }
  // Finish the turn slightly ahead of the travel to the corner.
  const settle=1-(1-dock)**2
  rotors.forEach((rotor,i)=>{
    if(corrections[i])rotor.style.rotate='y '+corrections[i]*settle+'rad'
  })
}
let dockRange=0,previousDock=-1,dockX=0,dockY=0,dockScale=1
function positionSeal(){
  if(live&&scrollY)scrollTo(0,0)
  const dock=live||!dockRange?0:ramp(0,dockRange,scrollY)
  if(dock===previousDock)return
  previousDock=dock
  alignSeal(dock)
  brand.style.transform='translate3d('+dockX*dock+'px,'+dockY*dock+'px,0) scale('+mix(1,dockScale,dock)+')'
  synopsis.style.transform='translate3d(-50%,'+(-8*dock)+'svh,0) rotate(-5deg)'
  synopsis.style.opacity=clamp(1.15-1.6*dock)
}
function measureDock(){
  // Measure both endpoints once, including the safe area. Keep the seal
  // painted at its full size throughout the trip to the corner.
  const start=getComputedStyle(brand),end=getComputedStyle(dockTarget)
  dockX=parseFloat(end.left)-parseFloat(start.left)
  dockY=parseFloat(end.top)-parseFloat(start.top)
  dockScale=parseFloat(end.width)/parseFloat(start.width)
  dockRange=Math.max(0,edition.offsetHeight-masthead.offsetHeight)
  previousDock=-1
  positionSeal()
}
addEventListener('scroll',positionSeal,{passive:true})
addEventListener('resize',measureDock)
let watchdog=0,geometry

// Converting a decoded DOM image to a bitmap can decode it again on
// the main thread. Share the downloaded file with the worker instead.
function preparePrint(id,file){
  if(!worker)return createImageBitmap(file,{premultiplyAlpha:'premultiply'})
  // The download is complete. A stalled texture conversion can safely
  // fall back to decoding that same file as an ordinary image.
  const timeout=setTimeout(useMainThread,2000)
  return new Promise(resolve=>{
    pendingPrints.set(id,resolve)
    worker.postMessage({id,file})
  }).finally(()=>clearTimeout(timeout))
}
async function loadPrint(key,image,url){
  let bitmap
  if(live && introPaint.renderer==='webgl' && window.createImageBitmap){
    try{
      const response=await fetch(url,{priority:key==='eye'?'high':'auto'})
      if(!response.ok)throw Error('Missing artwork')
      const file=await response.blob()
      url=URL.createObjectURL(file)
      bitmap=await preparePrint(key,file)
    }catch{pendingPrints.delete(key)}
  }
  if(key==='eye'&&!eyePrint.hasAttribute('href'))eyePrint.setAttribute('href',url)
  if(key==='shot'||!bitmap){
    image.src=url
    await image.decode()
  }
  if(key==='shot'){
    portrait.style.setProperty('--mask','url("'+image.src+'")')
    for(const ink of portrait.querySelectorAll('.paper-grain'))ink.setAttribute('href',image.src)
    portrait.classList.add('ready')
  }
  await introPaint.load({[key]:bitmap||image})
}
// Reuse the opening eye for the closing lid. Deep links and reduced
// motion can show the footer before the fan is decoded.
const eyePrint=q('#eye-print')
if(!live)eyePrint.setAttribute('href',stills[0].dataset.src)
const printsLoaded=fanLoaded.then(()=>{
  const eye=loadPrint('eye',stills[0],stills[0].dataset.src).then(()=>{eyeReady=true})
  const loadPortrait=()=>loadPrint('shot',shot,portrait.dataset.src)
  // The feathers need the eye first. Keep the two large downloads from
  // sharing a slow connection at that cue, but never block the portrait
  // indefinitely on a missing eye. Deep links need both immediately.
  const cue=live?Promise.race([eye,new Promise(resolve=>setTimeout(resolve,1500))]):Promise.resolve()
  return Promise.all([eye,cue.then(loadPortrait,loadPortrait)])
})

function measure(){
  sizeOpening()
  const b=brand.getBoundingClientRect(),sealBox=q('.seal').getBoundingClientRect()
  const rect=portrait.getBoundingClientRect()
  const imageRatio=shot.naturalWidth/shot.naturalHeight
  const W=Math.max(rect.width,rect.height*imageRatio), H=W/imageRatio
  const focalX=parseFloat(getComputedStyle(portrait).backgroundPositionX)/100
  geometry={
    logoX:sealBox.x+sealBox.width*.5,logoY:sealBox.y+sealBox.height*.5,
    logoR:sealBox.width*.5,base:b.width*.5,
    x:rect.x+(rect.width-W)*focalX,y:rect.y+(rect.height-H)*.5,
    W
  }
}

function captions(s){
  // Start the moving print as soon as the pupil reveals it. The canvas
  // carries only the gilded glint for the last part of the opening.
  edition.classList.toggle('waiting',s<pictureAt)
  entry.style.opacity=1-ramp(4.21,4.59,s)
  for(let i=0;i<artText.length;i++){
    const p=ramp(revealSteps[i],revealSteps[i]+.5,s)
    const el=artText[i]
    el.style.opacity=p
    el.style.transform='translateY('+(1-p)*(i===1?32:17)+'px)'
  }
}

function arrive(target='#premiere',focus=false){
  live=false
  entry.removeAttribute('aria-busy')
  main.removeAttribute('aria-busy')
  cancelAnimationFrame(raf);raf=0;last=0
  clearTimeout(watchdog)
  page.classList.remove('opening-film','exposed')
  lockStage(false)
  edition.classList.remove('waiting')
  entry.style.removeProperty('opacity')
  for(const el of [...artText]){
    el.style.removeProperty('opacity')
    el.style.removeProperty('transform')
  }
  if(location.hash!==target)history.replaceState(null,'',target)
  const dest=document.getElementById(target.slice(1))||edition
  if(target==='#premiere')scrollTo(0,0)
  else dest.scrollIntoView()
  if(focus)dest.focus({preventScroll:true})
  // Show the moving poster first. Releasing the GPU surface and beginning
  // the deck's decodes in that same frame can cost an entire refresh.
  requestAnimationFrame(()=>{
    if(live)return
    introPaint.release()
    syncDeal()
    requestAnimationFrame(()=>{
      if(live)return
      loadCat()
      preparePortraits()
    })
  })
}
finishOpening=(focus=document.activeElement===entry||document.activeElement===eyeSound)=>arrive('#premiere',focus)
function start(force=false){
  if(reduced.matches&&!force){arrive();return}
  if(failed){arrive();return}
  if(canvas.width===0)introPaint.reload()
  // A rotation during replay must not restore the previously pinned card.
  position=-1
  live=true;elapsed=0;hold=0
  if(!ready)watchLoading()
  entry.setAttribute('aria-busy','true')
  if(location.hash)history.replaceState(null,'',location.pathname+location.search)
  page.classList.add('opening-film')
  lockStage(true)
  main.setAttribute('aria-busy','true')
  scrollTo(0,0)
  positionSeal()
  syncDeal()
  captions(0)
  // Replay must meet the incoming print at its original pose.
  for(const a of edition.getAnimations({subtree:true})){
    if(a.animationName)a.currentTime=0
  }
  if(ready){
    measure();render()
    resume()
  }else if(fanReady)mountFan()
}
function reframe(){
  if(live&&ready){measure();captions(elapsed);render()}
}
for(const a of document.querySelectorAll('a[href="#intro"]')){
  a.addEventListener('click',e=>{
    if(e.ctrlKey||e.altKey||e.metaKey||e.shiftKey)return
    e.preventDefault()
    start(true)
    if(!e.detail)entry.focus({preventScroll:true})
  })
}
addEventListener('keydown',e=>{
  if(e.ctrlKey||e.altKey||e.metaKey||e.shiftKey||e.repeat)return
  if(e.key.toLowerCase()==='r'&&ready){e.preventDefault();start(true)}
})
addEventListener('hashchange',()=>{
  if(location.hash==='#intro'||location.hash==='#top'){start();return}
  if(live)arrive(location.hash||'#premiere')
  else if(location.hash==='#premiere')scrollTo(0,0)
  requestAnimationFrame(syncDeal)
})

addEventListener('resize',reframe)
if(live){
  lockStage(true)
  portrait.classList.add('ready')
  main.setAttribute('aria-busy','true')
  scrollTo(0,0)
  captions(0)
}


// Wait for what the reveal actually uses. Ancillary sections can load normally.
function watchLoading(){
  clearTimeout(watchdog)
  // A late download should still be available for a deliberate replay.
  watchdog=setTimeout(()=>{if(live&&!ready)finishOpening()},12000)
}
clearTimeout(openingStartup)
if(live)watchLoading()
const fontsLoaded=Promise.all([
  document.fonts.load('700 52px Cut','РОСКОШЬ'),
  document.fonts.load('400 28px Sign','Светская')
])
Promise.all([printsLoaded,fontsLoaded]).then(()=>{
  clearTimeout(watchdog)
  if(failed)return
  ready=true
  if(live){
    measure()
    resume()
  }
  // Space the story and key image requests over separate frames after
  // the portrait is registered. Skipping the opening bypasses both gates.
  requestAnimationFrame(()=>{
    page.classList.add('prints-ready')
    requestAnimationFrame(()=>page.classList.add('key-ready'))
  })
}).catch(failOpen)

const screenActs=(()=>{
  async function prepare(c){
    const id=c.el.classList[1]
    if(c.film)return
    const url='assets/premiere/'+id+'.webp'
    // Decode the original WebP asynchronously. Copying a decoded HTML image
    // into a bitmap can otherwise block input for the duration of a full decode.
    let pic
    if(worker){
      try{
        const response=await fetch(url,{priority:inView?'auto':'low'})
        if(response.ok)pic=await createImageBitmap(await response.blob())
      }catch{/* Fall back to the browser's image loader. */}
    }
    if(!pic){
      pic=new Image()
      if(!inView)pic.fetchPriority='low'
      pic.src=url
      await pic.decode()
    }
    const frame=surface(2,3)
    frame.className='solo'
    frame.setAttribute('aria-hidden','true')
    c.person.after(frame)
    const paint=createPlayer(id,frame,({u})=>{
      if(!c.el.classList.contains('in-film'))c.el.classList.add('in-film')
      if(c.magic.length)trick(c,u)
    })
    await paint.load({pic})
    c.film={id,paint,get frame(){return paint.frame},last:-1}
    if(!live&&!c.el.hidden)syncDeal()
  }
  function render(c,u,cw){
    if(!c.film)return
    const f=c.film
    const width=2*Math.ceil(clamp(cw*devicePixelRatio,430,846)/2)
    if(f.last===u&&f.width===width)return
    f.width=width
    f.last=u
    f.paint.draw({width,u:clamp(u)})
  }
  // Project the little pasteboards over a quadratic arc, with perspective
  // as each turns over in front of the picture plane.
  function trick(c,u){
    const {x,y,z}=magician(u)
    c.magic.forEach((card,j)=>{
      const dir=j%2?1:-1
      // Wrap each flight independently so a card can cross the loop seam.
      const offset=[.072,.243,.399,.586,.792][j]
      const t=clamp(((u-offset+1)%1)/[.48,.46,.43,.45,.46][j])
      const s=1-t
      const sx=x+(dir<0?-181:145)*z,sy=y+(dir<0?237:393)*z
      const tx=s*s*sx+2*s*t*(dir<0?-20:768)+t*t*(369+dir*(64+j*33))
      const ty=s*s*sy+2*s*t*296-t*t*176
      const spin=dir*(t*324+(dir<0?-55:26))
      opacity(card,gate(t,0,.115,.88,1))
      card.style.transform='translate('+((tx-360)/7.2)+'cqw,'+((ty-540)/7.2)+'cqw) perspective(65cqw) rotateZ('+(dir*(-32+185*t))+'deg) rotateY('+spin+'deg) rotateX('+(22*sin(tau*t))+'deg) scale('+(.49+t*(.81+(j%3)*.52))+')'
    })
  }
  return {prepare,render,trick}
})()

// The deck follows the gesture. Each portrait keeps time separately, so a
// visitor can linger on an act or reverse a deal without rewinding the film.
function createPortraitPlayer(cards){
  const periods={risk:4880,eka:4480,ziad:3780,muniqa:5360,lilia:5020,liona:4610,ray:4330,maxim:5140}
  const phases=new Map(cards.map(c=>[c,.218]))
  const interval=1000/60
  let visibleCards=[],animation=0,lastPaint=null,nextPaint=0,width=0
  function paint(c,delta){
    if(!c.film)return
    const u=(phases.get(c)+delta/periods[c.film.id])%1
    phases.set(c,u)
    screenActs.render(c,u,width)
  }
  function stop(){
    cancelAnimationFrame(animation)
    animation=0;lastPaint=null
  }
  function run(now){
    animation=0
    if(document.hidden||!visibleCards.length||!playing||live)return stop()
    // Keep the 60 Hz deadline separate from each act's elapsed time. Carry
    // fractional frames over on 90/120 Hz screens without replaying a backlog.
    const delta=lastPaint==null?0:now-lastPaint
    if(lastPaint==null||now>=nextPaint-1){
      for(const c of visibleCards)paint(c,clamp(delta,0,95))
      nextPaint=(lastPaint==null||now-nextPaint>=interval?now:nextPaint)+interval
      lastPaint=now
    }
    animation=requestAnimationFrame(run)
  }
  function resume(){
    if(!document.hidden&&visibleCards.length&&!animation)
      animation=requestAnimationFrame(run)
  }
  function update(next,cw){
    if(!next.length){visibleCards=[];stop();return}
    const resized=cw!==width
    width=cw
    for(const c of next){
      if(resized||!visibleCards.includes(c)||!c.el.classList.contains('in-film'))paint(c,0)
    }
    visibleCards=next
    resume()
  }
  // Prepare the incoming print's first frame before the turn. This also
  // primes its GPU texture and bitmaprenderer without starting another loop.
  function prime(card){
    if(!worker||!playing||live||document.hidden||!cw||!card.film||card.film.last!==-1)return
    screenActs.render(card,phases.get(card),cw)
  }
  document.addEventListener('visibilitychange',()=>document.hidden?stop():resume())
  return {update,prime}
}


const cast=q('#cast'), deck=q('.deck'), backs=[...deck.children]
// A second, lower fan spreads out of the eye towards both edges of the velvet.
const bows=q('.bows')
for(const sign of [-1,1])for(const [n,tilt] of [15,31,47,62,76,92,111].entries()){
  const feather=document.createElement('img')
  feather.alt=''
  feather.src=stills[1].src
  feather.style.setProperty('--tilt',sign*tilt+'deg')
  feather.style.setProperty('--length',[.78,.91,1.05,1.21,1.29,1.18,1.01][n])
  feather.style.setProperty('--lag',(-.57*n+(sign>0?-.64:0))+'s')
  feather.style.setProperty('--side',sign)
  bows.append(feather)
}
const cards=[...cast.querySelectorAll('.act')].map((el,i)=>{
  const one=sel=>el.querySelector(sel)
  return {el,face:one('.card'),title:one('.inktype'),person:one('.player'),
   signature:one('.caption'),foil:one('.foil'),shine:one('.shine'),
   wings:one('.wings'),
   magic:[...el.querySelectorAll('.trick i')]}
})
// The same physical back can face the viewer during any artist's turn.
for(const card of cards){
  const reverse=backs[0].cloneNode(true)
  reverse.setAttribute('aria-hidden','true')
  card.face.append(reverse)
}
// Keep the first two faces ready for a quick swipe. Give the film the
// connection for its opening frames before requesting the other six.
function waitForDeck(){
  const film=q('#metropol')
  const buffered=()=>film.buffered.length&&film.buffered.end(0)-film.currentTime>=4
  if(inView||buffered()||!('IntersectionObserver' in window))return
  return new Promise(resolve=>{
    function release(){
      zone.disconnect()
      film.removeEventListener('progress',check)
      resolve()
    }
    function check(){if(buffered())release()}
    const zone=new IntersectionObserver(entries=>{
      if(entries.some(entry=>entry.isIntersecting))release()
    })
    zone.observe(q('#clef'))
    zone.observe(runway)
    film.addEventListener('progress',check)
  })
}
async function preparePortraits(){
  // The fallback opening uses the same worker as the portraits. Leave it
  // free until the eye has released its surface, even on a slow phone.
  if(live||!playing||prepared)return
  prepared=true
  for(const card of cards){
    if(card===cards[2])await waitForDeck()
    await screenActs.prepare(card).catch(()=>{})
    if(!flight && (card===cards[reveal===1?wrap(index+1):0] ||
        (inView && !reveal && card===cards[1])))portraits.prime(card)
    await new Promise(resolve=>requestAnimationFrame(resolve))
  }
}
const packet=q('.packet'),count=q('.number b'),announce=q('.current')
const portraits=createPortraitPlayer(cards)
let playing=!reduced.matches,prepared=false,inView=false
let index=0,turn=0,cw=0,fan=11,flight=null,pointer=null
const wrap=i=>(i+cards.length)%cards.length
const opacity=(el,value)=>el.style.opacity=clamp(value).toFixed(3)
/* A guest can stop anywhere. Scroll distance chooses a destination, while a
   short turn always finishes on a readable face. The live portrait clocks
   keep running independently of the vertical and horizontal gestures. */
const runway=q('.artist-run'), bill=q('.playbill'), controls=q('.deal-controls')
const lineup=q('.lineup')
const blackout=q('.blackout'),train=q('.train'),rim=bill.querySelector('.rim'),ripple=bill.querySelector('.ripple')
// An SVG image fetches even inside display:none. Wait for the opening to
// finish, then show the moving cutout only when its print is available.
const catInk=q('.cat-head image')
catInk.addEventListener('load',()=>q('.cat-scene').classList.add('loaded'),{once:true})
function loadCat(){
  if(!catInk.hasAttribute('href'))catInk.setAttribute('href',catInk.dataset.src)
}
if(!live)loadCat()
const firstStop=1.14, spacing=.7, revealAt=.8
const stopFor=i=>firstStop+i*spacing
const travel=stopFor(cards.length-1)+.36
runway.style.setProperty('--travel',travel*100+'svh')
let reveal=0,unfold=null,fold=-1,stageHeight=0,stageWidth=0,posterScale=1,narrow=false
let position=-1,scrollFrame=0,manualView=false

function renderCover(){
  // Lift the lettering off the same paper as it turns. Reversing the
  // cover or jumping straight to an artist needs no second timer.
  const rise=ramp(.22,1,reveal)
  opacity(lineup,ramp(.28,.83,reveal))
  lineup.style.transform='translate3d(0,'+((1-rise)*.78)+'em,0) rotate('+mix(3,-5,rise)+'deg)'
  const showBill=reveal<.5
  const hidden=String(playing&&!showBill)
  if(bill.getAttribute('aria-hidden')!==hidden)bill.setAttribute('aria-hidden',hidden)
  bill.style.rotate=playing?'y '+(-180*reveal)+'deg':''
  bill.style.translate=playing?'-50% '+(-50-4*sin(pi*reveal))+'%':''
  const locked=playing&&reveal<1
  if(controls.hidden!==locked)controls.hidden=locked
  if(packet.inert!==locked)packet.inert=locked
  syncDeal()
  if(inView&&reveal===1)portraits.prime(cards[wrap(index+1)])
}
function turnCover(to,animate){
  if(unfold?.to===to&&animate)return
  if(unfold)cancelAnimationFrame(unfold.id)
  unfold=null
  if(!animate||reveal===to){
    reveal=to
    renderCover()
    return
  }
  const from=reveal, start=performance.now()
  function frame(now){
    const t=clamp((now-start)/(640*Math.abs(to-from)))
    reveal=mix(from,to,ramp(0,1,t))
    renderCover()
    if(t<1)unfold.id=requestAnimationFrame(frame)
    else unfold=null
  }
  unfold={to,id:requestAnimationFrame(frame)}
}
function sizeBill(amount){
  if(amount===fold)return
  fold=amount
  // An inherited progress variable on #cast restyles every card, including
  // the hidden ones. Only these layers move while the print is folding.
  blackout.style.opacity=ripple.style.opacity=1-fold
  deck.style.opacity=train.style.opacity=rim.style.opacity=fold
  bill.style.transform=playing?'translateY(calc('+(1-fold)+' * var(--raise))) scale('+mix(posterScale,1,fold)+')':''
  for(const [i,back] of backs.entries()){
    const side=i%2?1:-1,near=i>=2
    const roll=side*(near?.052:.094)*(fan/12)
    const lean=side*(near?.49:1)*fan
    back.style.transform='translate('+roll*cw*fold+'px,'+cw*(near?.034:.064)*fold+'px) rotate('+lean*fold+'deg) scale('+mix(1,near?.982:.947,fold)+')'
  }
}
function goToStop(i){
  if(!playing||!stageHeight)return
  const top=scrollY+runway.getBoundingClientRect().top+stopFor(i)*stageHeight
  scrollTo({top,behavior:'instant'})
}
function readDeal(){
  scrollFrame=0
  if(live||!playing||reduced.matches||!stageHeight)return
  const next=clamp(-runway.getBoundingClientRect().top/stageHeight,0,travel)
  if(next===position)return
  const was=position
  position=next
  const animate=was>=0&&inView&&Math.abs(next-was)<1.02&&!document.hidden
  const open=next>=revealAt
  sizeBill(ramp(.025,.69,next))
  const wanted=clamp(Math.round((next-firstStop)/spacing),0,cards.length-1)
  if(pointer)releasePointer(true)
  if(!open || reveal<1 || unfold){
    if(flight)endDeal()
    if(open&&index!==wanted)selectCard(wanted)
    if(was<0||unfold||reveal!==Number(open))turnCover(open?1:0,animate)
    return
  }
  if(flight&&wrap(index+flight.step)===wanted)return
  if(flight)endDeal()
  if(index===wanted)return
  if(animate&&Math.abs(wanted-index)===1)settle(wanted-index)
  else selectCard(wanted)
}
function requestDeal(){
  if(live||playing===reduced.matches||!inView)return
  if(!playing){
    const r=packet.getBoundingClientRect()
    manualView=r.top<innerHeight*.8&&r.bottom>innerHeight*.2
    return
  }
  if(!scrollFrame)scrollFrame=requestAnimationFrame(readDeal)
}
addEventListener('scroll',requestDeal,{passive:true})

function syncDeal(){
  const direction=Math.sign(turn)
  const under=wrap(index+direction),f=Math.abs(turn)
  const lift=ramp(0,1,f),arc=sin(pi*lift)
  const flip=direction*180*ramp(.05,narrow?.42:.69,f)
  const visible=[]
  for(const [i,c] of cards.entries()){
    const top=i===index
    const show=(!playing||reveal>=.5)&&(top||i===under)
    if(c.el.hidden===show)c.el.hidden=!show
    if(!show)continue
    // Keep the outgoing portrait moving up to the edge. Once the cat is
    // facing us its opaque back completely covers the canvas.
    if(!top||Math.abs(flip)<=90)visible.push(c)
    if(c.el.getAttribute('aria-hidden')!==String(!top))c.el.setAttribute('aria-hidden',String(!top))
    c.face.style.zIndex=top?(f>.63?'0':'2'):'1'
    const wash=(top?1-lift:lift)*ramp(.5,1,reveal)
    opacity(c.wings,wash)
    if(top&&reveal<1){
      c.face.style.transformOrigin='center'
      c.face.style.transform='translateY('+(-4*sin(pi*reveal))+'%) rotateY('+(180*(1-reveal))+'deg)'
      c.foil.style.opacity=.55*sin(pi*reveal)
      c.foil.style.transform='translateX('+(reveal*240-183)+'%)'
    }else if(top){
      c.face.style.transformOrigin=''
      // Turn the outgoing card over at the edge, then slide it under the
      // incoming portrait. At the depth change the two silhouettes are apart.
      const liftOut=narrow?.2*ramp(0,.3,f)+.8*ramp(.26,.65,f):ramp(0,.64,f)
      const peel=liftOut*(1-ramp(.66,1,f))
      const x=-direction*cw*1.12*peel
      const y=-cw*.075*peel
      c.face.style.transform='translate3d('+x+'px,'+y+'px,0) perspective('+(cw*3.4)+'px) rotateZ('+(-direction*peel*12)+'deg) rotateY('+flip+'deg)'
      opacity(c.foil,.38*arc)
      c.foil.style.transform='translateX('+(-direction*(lift*170-85))+'%)'
    }else{
      const spring=1-lift-.43*sin(pi*lift)
      c.face.style.transform='translate3d('+(direction*cw*.078*spring)+'px,'+(cw*.045*spring)+'px,0) rotate('+(direction*5.5*spring)+'deg) scale('+(1-.067*spring+.024*arc)+')'
      c.foil.style.opacity=0
    }
  }
  portraits.update(playing&&inView&&!live?visible:[],cw)
}
function selectCard(i){
  index=wrap(i)
  turn=0
  count.textContent=String(index+1).padStart(2,'0')
  const c=cards[index]
  announce.textContent=(index+1)+' из '+cards.length+'. '+[...c.signature.children].map(el=>el.textContent.trim()).join('. ')
  cast.style.setProperty('--tone',c.el.style.getPropertyValue('--ink'))
  syncDeal()
  if(inView&&reveal===1)portraits.prime(cards[wrap(index+1)])
}
function endDeal(){
  if(!flight)return
  cancelAnimationFrame(flight.id)
  const {step}=flight
  flight=null
  selectCard(index+step)
}
function settle(step,velocity=0){
  if(flight)endDeal()
  if(!playing||!inView||live||document.hidden){selectCard(index+step);return}
  if(!turn&&!step)return
  const from=turn
  const duration=step?clamp(610*(1.07-Math.abs(turn))-.064*Math.abs(velocity),190,630):230
  const start=performance.now()
  function frame(now){
    const t=clamp((now-start)/duration)
    if(t>=1){endDeal();return}
    const ease=step?(from===0?ramp(0,1,t):1-(1-t)**2):1-(1-t)**3
    turn=mix(from,step,ease)
    syncDeal()
    flight.id=requestAnimationFrame(frame)
  }
  flight={step,id:requestAnimationFrame(frame)}
}
function deal(step){
  if(pointer||live||reveal<1)return
  if(flight)endDeal()
  goToStop(wrap(index+step))
  settle(step)
}
function releasePointer(cancel=false){
  if(!pointer)return
  const p=pointer
  pointer=null
  packet.classList.remove('dragging')
  if(packet.hasPointerCapture(p.id))packet.releasePointerCapture(p.id)
  if(!p.drag){
    if(!cancel&&p.edge)deal(p.edge)
    return
  }
  const v=performance.now()-p.time>115?0:p.v
  const fling=Math.abs(v)>420&&Math.abs(p.dx)>12
  const accept=Math.abs(p.dx)>cw*.21||fling
  const step=cancel||!accept?0:Math.sign(-p.dx)
  if(step)goToStop(wrap(index+step))
  settle(step,v)
}
packet.addEventListener('pointerdown',e=>{
  if(!e.isPrimary||e.button!==0||pointer||live||reveal<1)return
  if(flight)endDeal()
  const box=cards[index].face.getBoundingClientRect()
  const edge=e.clientX<box.left?-1:e.clientX>box.right?1:0
  pointer={id:e.pointerId,x:e.clientX,y:e.clientY,dx:0,time:performance.now(),drag:false,v:0,edge}
  packet.setPointerCapture(e.pointerId)
})
function follow(e){
  const p=pointer
  if(!p||p.id!==e.pointerId)return
  const dx=e.clientX-p.x,dy=e.clientY-p.y
  if(!p.drag){
    if(Math.max(Math.abs(dx),Math.abs(dy))<7)return
    if(Math.abs(dy)>Math.abs(dx)){releasePointer(true);return}
    p.drag=true
    packet.classList.add('dragging')
  }
  if(dx===p.dx)return
  const now=performance.now()
  p.v=(dx-p.dx)*1000/Math.max(8,now-p.time)
  p.dx=dx;p.time=now
  if(playing){
    turn=clamp(-dx/cw,-.92,.92)
    syncDeal()
  }
}
packet.addEventListener('pointermove',follow)
packet.addEventListener('pointerup',e=>{
  if(e.pointerId!==pointer?.id)return
  follow(e)
  releasePointer()
})
for(const type of ['pointercancel','lostpointercapture'])packet.addEventListener(type,e=>{
  if(e.pointerId===pointer?.id)releasePointer(true)
})
packet.addEventListener('dragstart',e=>e.preventDefault())
for(const button of cast.querySelectorAll('button')){
  button.addEventListener('click',()=>deal(Number(button.dataset.deal)))
}
document.addEventListener('keydown',e=>{
  if(e.altKey||e.ctrlKey||e.metaKey||e.repeat||live||!inView||reveal<1)return
  if(!['ArrowLeft','ArrowRight'].includes(e.key))return
  const r=packet.getBoundingClientRect()
  if(!cast.contains(document.activeElement)&&(r.bottom<innerHeight*.32||r.top>innerHeight*.68))return
  e.preventDefault()
  deal(e.key==='ArrowRight'?1:-1)
})
// Horizontal trackpad gestures get a single deal. A vertical wheel scroll
// is never cancelled, including when the pointer is over a card.
let horizontal=0,wheelTime=0,consumed=false
packet.addEventListener('wheel',e=>{
  if(reveal<1||e.ctrlKey||Math.abs(e.deltaX)<=Math.abs(e.deltaY)*1.5)return
  if(e.cancelable)e.preventDefault()
  const now=performance.now()
  if(now-wheelTime>155){horizontal=0;consumed=false}
  wheelTime=now;horizontal+=e.deltaX*(e.deltaMode===1?16:1)
  if(!consumed&&Math.abs(horizontal)>44){
    consumed=true;deal(Math.sign(horizontal))
  }
},{passive:false})

function measureCards(){
  // CSS can resize the film and deck before the motion preference change
  // reaches adapt(). Keep the current artist until it saves their position.
  if(live||playing===reduced.matches)return
  const width=parseFloat(getComputedStyle(backs[0]).width)
  if(!width)return
  const height=cast.offsetHeight
  const rotated=stageHeight&&stageHeight!==height
  const pinned=position>0&&position<travel
  cw=width
  fan=parseFloat(getComputedStyle(cast).getPropertyValue('--fan'))
  stageHeight=height
  stageWidth=cast.clientWidth
  narrow=cw>stageWidth*.44
  posterScale=Math.max(1,Math.min(.985*stageWidth,.619*height)/cw)
  fold=-1
  if(!playing){
    position=-1
    sizeBill(1)
    turnCover(1,false)
    return
  }
  if(rotated&&pinned){
    const target=position<revealAt?position:stopFor(wrap(index+(flight?.step||0)))
    scrollTo({top:scrollY+runway.getBoundingClientRect().top+target*height,behavior:'instant'})
  }
  position=-1
  readDeal()
  syncDeal()
  if(!reveal){
    portraits.prime(cards[0])
    if(inView)portraits.prime(cards[1])
  }
}
function adapt(){
  const nextPlaying=!reduced.matches
  const retain=playing!==nextPlaying&&!live&&(playing?position>=revealAt&&position<travel:manualView)
  playing=nextPlaying
  preparePortraits()
  releasePointer(true)
  endDeal()
  const held=index
  measureCards()
  if(retain){
    // The static layout collapses several viewport heights. Preserve the
    // guest's place by card number instead of the old document offset.
    if(playing){
      goToStop(held)
      position=-1
      readDeal()
    }else{
      packet.scrollIntoView({block:'center',behavior:'instant'})
      manualView=true
    }
  }
}
page.classList.add('has-deck')
measureDock()
motionChanges.addEventListener('change',measureDock)
cast.setAttribute('aria-roledescription','Карусель')
selectCard(0)
// Reuse each printed curve as its own motion path. Only the speck of
// light moves, so the browser can keep the thread and lettering still.
if(window.CSS?.supports('offset-path','path("M0 0L1 1")')){
  for(const path of document.querySelectorAll('.filament path')){
    const fleck=document.createElementNS(path.namespaceURI,'circle')
    fleck.setAttribute('class',path.getAttribute('class'))
    fleck.setAttribute('r','20')
    fleck.style.offsetPath='path("'+path.getAttribute('d')+'")'
    path.after(fleck)
  }
}
if('IntersectionObserver' in window){
  const warmup=new IntersectionObserver(entries=>{
    for(const entry of entries)entry.target.classList.toggle('distant',!entry.isIntersecting)
  },{rootMargin:'1400px 0px'})
  for(const panel of document.querySelectorAll('.manifesto,.story,#cast,#guests'))warmup.observe(panel)
  const watcher=new IntersectionObserver(entries=>{
    for(const entry of entries){
      const on=entry.isIntersecting
      if(entry.target!==cast)entry.target.classList.toggle('resting',!on)
      if(entry.target===cast){
        inView=on
        if(!on){manualView=false;releasePointer(true);endDeal()}
        measureCards()
        if(!on)portraits.update([],cw)
      }
    }
  })
  for(const panel of [edition,cast,...document.querySelectorAll('.manifesto')])watcher.observe(panel)
  // These plates extend above or below their parents. Observe both the
  // printed area and its overflow, while leaving vertical flow untouched.
  const plates=new Map()
  const extended=new IntersectionObserver(entries=>{
    for(const entry of entries){
      const panel=entry.target.closest('section,footer')
      const visible=plates.get(panel)
      if(entry.isIntersecting)visible.add(entry.target)
      else visible.delete(entry.target)
    }
    for(const [panel,visible] of plates)panel.classList.toggle('resting',!visible.size)
  })
  for(const [panel,extras] of [
    [q('.toast-print'),'.track'],
    [q('#music'),'.drape, .lead'],
    [cast,'.ostrich'],
    [q('#guests'),'.bows img']
  ]){
    plates.set(panel,new Set())
    extended.observe(panel)
    for(const element of panel.querySelectorAll(extras))extended.observe(element)
  }
}else inView=true
// Rotation can fire a scroll before ResizeObserver. Preserve the current
// act immediately, but ignore toolbar resizes that leave the stage intact.
if('ResizeObserver' in window)new ResizeObserver(measureCards).observe(packet)
addEventListener('resize',()=>{
  if(!live&&(stageWidth!==cast.clientWidth||stageHeight!==cast.offsetHeight))measureCards()
})
document.addEventListener('visibilitychange',()=>{
  if(document.hidden){releasePointer(true);endDeal()}
})
motionChanges.addEventListener('change',adapt)
adapt()
