const q=s=>document.querySelector(s)
let canvas=q('#screen')
const stills=[q('#look'),q('#plume')]
const logo=q('#gold'),entry=q('#intro')
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
let elapsed=0,last=0,raf=0,ready=false
const pulseAngle=t=>tau*t/12

// Let input and the deal keep running while the painter composites the next
// frame. Keep at most one in flight per canvas and only the newest pending pose.
let worker
const players=new Map()
function useMainThread(){
  worker?.terminate()
  worker=null
  for(const player of players.values())player.fallback()
}
if(window.Worker && window.createImageBitmap && window.OffscreenCanvas &&
   OffscreenCanvas.prototype.transferToImageBitmap){
  try{
    worker=new Worker('assets/premiere/paint.js?v=4')
    worker.onmessage=({data:{id,bitmap,version,accelerated}})=>players.get(id).present(bitmap,version,accelerated)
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
const introPaint=openingPlayer(frame=>{
  if(!live)return
  if(!page.classList.contains('exposed'))page.classList.add('exposed')
  if(frame.scene&&frame.s>=revealSteps[0])captions(frame.s)
})

// Advance the opening as the eye, poster and type finish loading.
const finishAt=4.65
let live=shouldPlay,fanReady=false,eyeReady=false,failed=false,hold=0
let skipRequested=false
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
  if(ready||failed)finishOpening(document.activeElement===entry)
  else skipRequested=true
}
function selectFrame(s){
  // Let the stage keep moving during a long fetch, without rewinding the film.
  return {t:pulseAngle(5.5+s*1.66)+.47*sin(hold*1.85),clock:clamp(7.85-s*2.85,0,7.85)}
}
function render(){
  introPaint.draw({width:innerWidth,height:innerHeight,ratio:devicePixelRatio,
    s:elapsed,...selectFrame(elapsed),scene:ready?geometry:null})
}
function run(){
  raf=0
  if(!live||!fanReady||document.hidden)return
  if(introPaint.busy){raf=requestAnimationFrame(run);return}
  const now=performance.now()
  const dt=last?Math.min(.125,(now-last)/1000):0
  last=now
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
  render()
  resume()
}
entry.addEventListener('click',e=>{
  if(e.ctrlKey||e.altKey||e.metaKey||e.shiftKey)return
  e.preventDefault();skipOpening()
})
addEventListener('keydown',e=>{
  if(!live||e.ctrlKey||e.metaKey||e.altKey||e.repeat)return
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
reduced.addEventListener('change',()=>{if(reduced.matches&&live)finishOpening()})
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
const portrait=q('.mask'), shot=new Image(), artText=[...document.querySelectorAll('.synopsis>*')]
const revealSteps=[3.78]
const masthead=q('.masthead')
let dockRange=0,previousDock=-1
function positionSeal(){
  const dock=live||!dockRange?0:ramp(0,dockRange,scrollY)
  if(dock===previousDock)return
  previousDock=dock
  masthead.style.setProperty('--dock',dock)
}
function measureDock(){
  dockRange=Math.max(0,edition.offsetHeight-masthead.offsetHeight)
  positionSeal()
}
addEventListener('scroll',positionSeal,{passive:true})
addEventListener('resize',measureDock)
let watchdog=0,geometry

// Let the fan and crest finish before the two full-size prints compete for bandwidth.
async function loadPrint(key,image,url){
  // Decode from the original response outside the animation callback. A DOM
  // image can otherwise be decoded again on the UI thread during texImage2D.
  let bitmap
  if(live && introPaint.renderer==='webgl' && window.createImageBitmap){
    try{
      const response=await fetch(url)
      if(!response.ok)throw Error('Missing artwork')
      const file=await response.blob()
      bitmap=await createImageBitmap(file,{premultiplyAlpha:'premultiply'})
      if(key==='shot'){
        // Use the very same bytes for the CSS poster at the end of the zoom.
        const local=URL.createObjectURL(file)
        portrait.style.setProperty('--mask','url("'+local+'")')
        image.src=local
        await image.decode()
      }
    }catch{bitmap=null}
  }
  if(!bitmap){
    image.src=url
    await image.decode()
  }
  if(key==='shot'){
    for(const ink of portrait.querySelectorAll('.paper-grain'))ink.setAttribute('href',image.src)
    portrait.classList.add('ready')
  }
  await introPaint.load({[key]:bitmap||image})
}
const printsLoaded=fanLoaded.then(()=>Promise.all([
  loadPrint('eye',stills[0],stills[0].dataset.src).then(()=>{eyeReady=true}),
  loadPrint('shot',shot,portrait.dataset.src)
]))

// Check the scrollbar before animation starts. Inserting a temporary element
// while the eye texture uploads can force an extra layout in that frame.
function measureGutter(){
  const gauge=document.createElement('div')
  gauge.style.cssText='position:fixed;visibility:hidden;width:100px;height:100px;overflow:scroll;pointer-events:none'
  document.body.append(gauge)
  page.style.setProperty('--scrollbar',(gauge.offsetWidth-gauge.clientWidth)+'px')
  gauge.remove()
}
measureGutter()
function measure(){
  const b=brand.getBoundingClientRect(),sealBox=q('.seal').getBoundingClientRect()
  const rect=portrait.getBoundingClientRect()
  const imageRatio=shot.naturalWidth/shot.naturalHeight
  const W=Math.max(rect.width,rect.height*imageRatio), H=W/imageRatio
  const focalX=parseFloat(getComputedStyle(portrait).backgroundPositionX)/100
  geometry={
    logoX:sealBox.x+sealBox.width*.5,logoY:sealBox.y+sealBox.height*.5,
    logoR:sealBox.width*.5,base:b.width*.5,
    x:rect.x+(rect.width-W)*focalX,y:rect.y+(rect.height-H)*.5,
    W,H,wide:rect.width<edition.clientWidth*.94,bounds:{x:rect.x,y:rect.y,right:rect.right,bottom:rect.bottom},tall:getComputedStyle(portrait).maskImage.includes('32%')
  }
}

function captions(s){
  portrait.style.visibility=s>=4.045?'visible':'hidden'
  for(let i=0;i<artText.length;i++){
    const p=ramp(revealSteps[i],revealSteps[i]+.5,s)
    const el=artText[i]
    el.style.opacity=p
    el.style.transform='translateY('+(1-p)*(i===1?32:17)+'px)'
  }
}

function arrive(target='#premiere',focus=false){
  live=false
  introPaint.release()
  const icon=q('link[rel=icon]')
  if(icon.href!==logo.src)icon.href=logo.src
  entry.removeAttribute('aria-busy')
  main.removeAttribute('aria-busy')
  cancelAnimationFrame(raf);raf=0;last=0
  clearTimeout(watchdog)
  page.classList.remove('opening-film','exposed')
  main.inert=false
  portrait.style.removeProperty('visibility')
  for(const el of [...artText]){
    el.style.removeProperty('opacity')
    el.style.removeProperty('transform')
  }
  if(location.hash!==target)history.replaceState(null,'',target)
  const dest=document.getElementById(target.slice(1))||edition
  if(target==='#premiere')scrollTo(0,0)
  else dest.scrollIntoView()
  if(focus)dest.focus({preventScroll:true})
  requestAnimationFrame(syncDeal)
}
finishOpening=(focus=document.activeElement===entry)=>arrive('#premiere',focus)
function start(force=false){
  if(reduced.matches&&!force){arrive();return}
  if(failed){arrive();return}
  if(canvas.width===0)introPaint.reload()
  live=true;elapsed=0;hold=0;skipRequested=false
  entry.setAttribute('aria-busy','true')
  if(location.hash)history.replaceState(null,'',location.pathname+location.search)
  page.classList.add('opening-film')
  main.inert=true
  main.setAttribute('aria-busy','true')
  scrollTo(0,0)
  positionSeal()
  syncDeal()
  captions(0)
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

addEventListener('resize',()=>{if(live){measureGutter();reframe()}})
if(live){
  main.inert=true
  main.setAttribute('aria-busy','true')
  scrollTo(0,0)
  captions(0)
}


// Wait for what the reveal actually uses. Ancillary sections can load normally.
watchdog=setTimeout(()=>{if(live&&!ready)failOpen()},12000)
const fontsLoaded=Promise.all([
  document.fonts.load('700 52px Cut','Миссия Метрополь'),
  document.fonts.load('italic 400 20px Pen','Сбор гостей'),
  document.fonts.load('400 28px Sign','Миссия'),
  document.fonts.load('500 16px Body','Москва'),
  document.fonts.load('500 16px Body','19:00')
]).then(()=>document.fonts.ready)
Promise.all([printsLoaded,fontsLoaded]).then(()=>{
  clearTimeout(watchdog)
  if(failed)return
  ready=true
  page.classList.add('prints-ready')
  if(live){
    if(skipRequested){finishOpening();return}
    measure()
    resume()
  }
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
        const response=await fetch(url)
        if(response.ok)pic=await createImageBitmap(await response.blob())
      }catch{/* Fall back to the browser's image loader. */}
    }
    if(!pic){
      pic=new Image()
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
  document.addEventListener('visibilitychange',()=>document.hidden?stop():resume())
  return {update}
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
   wings:[...el.querySelectorAll('.sideword')],
   magic:[...el.querySelectorAll('.trick i')]}
})
// Retain the live type and 3D deal, but rasterise the engraving and duotone
// plates once. Compositing dozens of masks on every scroll is costly on phones.
async function prepareEngraving(){
  const stamp=new Image()
  const xml='<svg xmlns="http://www.w3.org/2000/svg" width="600" height="900">'+q('#reverse').parentElement.outerHTML+'<use href="#reverse" width="600" height="900"/></svg>'
  stamp.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(xml)
  await stamp.decode()
  const print=surface(600,900)
  print.getContext('2d').drawImage(stamp,0,0)
  const blob=await new Promise(resolve=>print.toBlob(resolve,'image/webp',.94))
  if(!blob)return
  const texture=URL.createObjectURL(blob)
  for(const back of backs){
    back.style.backgroundImage='url("'+texture+'")'
    back.replaceChildren()
  }
}
async function prep(){
  if(live)await printsLoaded.catch(()=>{})
  for(const card of cards){
    await screenActs.prepare(card).catch(()=>{})
    await new Promise(resolve=>requestAnimationFrame(resolve))
    // Let the eye upload finish before rasterising the ornate card back.
    if(card===cards[0])prepareEngraving().catch(()=>{})
  }
}
/* One hand of cards, independent of the vertical document. Positive turns
   peel left to reveal the next artist. A drag can change its mind mid-turn. */
const packet=q('.packet'),count=q('.number b'),announce=q('.current')
const portraits=createPortraitPlayer(cards)
let playing=!reduced.matches,prepared=false,inView=false
let index=0,turn=0,cw=0,fan=11,flight=null,pointer=null
const wrap=i=>(i+cards.length)%cards.length
const opacity=(el,value)=>el.style.opacity=clamp(value).toFixed(3)
function syncDeal(){
  const direction=Math.sign(turn)
  const under=wrap(index+direction),f=Math.abs(turn)
  const lift=ramp(0,1,f),arc=sin(pi*lift)
  const visible=[]
  for(const [i,c] of cards.entries()){
    const top=i===index
    const show=top||i===under
    if(c.el.hidden===show)c.el.hidden=!show
    if(!show)continue
    visible.push(c)
    c.el.setAttribute('aria-hidden',String(!top))
    c.face.style.zIndex=top?'2':'1'
    const wash=top?1-lift:lift
    c.el.style.setProperty('--wash',wash)
    opacity(c.el.querySelector('.wings'),wash)
    if(top){
      const x=-direction*cw*(f+f*f*.38)
      const y=-cw*(.13*f+.078*arc)
      c.face.style.transform='translate3d('+x+'px,'+y+'px,0) perspective('+(cw*3)+'px) rotateZ('+(-direction*f*24)+'deg) rotateY('+(direction*arc*12)+'deg)'
      opacity(c.face,1-ramp(.62,1,f))
      opacity(c.foil,.3*arc)
      c.foil.style.transform='translateX('+(-direction*(lift*170-85))+'%)'
    }else{
      const spring=1-lift-.43*sin(pi*lift)
      c.face.style.transform='translate3d('+(direction*cw*.078*spring)+'px,'+(cw*.045*spring)+'px,0) rotate('+(direction*5.5*spring)+'deg) scale('+(1-.067*spring+.024*arc)+')'
      opacity(c.face,ramp(0,.085,f))
      c.foil.style.opacity=0
    }
  }
  for(const [i,back] of backs.entries()){
    const side=i%2?1:-1,near=i>=2
    const roll=side*(near?.052:.094)*(fan/12)
    const lean=side*(near?.49:1)*fan
    back.style.transform='translate('+(roll*cw)+'px,'+(cw*(near?.034:.064))+'px) rotate('+(lean-direction*arc*(near?1:2.6))+'deg) scale('+(near?.982:.947)+')'
  }
  portraits.update(playing&&inView&&!live?visible:[],cw)
}
function selectCard(i){
  index=wrap(i)
  turn=0
  count.textContent=String(index+1).padStart(2,'0')
  const c=cards[index]
  announce.textContent=(index+1)+' из '+cards.length+'. '+c.signature.innerText.trim()
  cast.style.setProperty('--tone',c.el.style.getPropertyValue('--ink'))
  syncDeal()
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
  const duration=step?clamp(470*(1.07-Math.abs(turn))-.064*Math.abs(velocity),170,490):230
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
  if(pointer||live)return
  if(flight)endDeal()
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
  settle(cancel||!accept?0:Math.sign(-p.dx),v)
}
packet.addEventListener('pointerdown',e=>{
  if(!e.isPrimary||e.button!==0||pointer||live)return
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
  if(e.altKey||e.ctrlKey||e.metaKey||e.repeat||live||!inView)return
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
  if(e.ctrlKey||Math.abs(e.deltaX)<=Math.abs(e.deltaY)*1.5)return
  if(e.cancelable)e.preventDefault()
  const now=performance.now()
  if(now-wheelTime>155){horizontal=0;consumed=false}
  wheelTime=now;horizontal+=e.deltaX*(e.deltaMode===1?16:1)
  if(!consumed&&Math.abs(horizontal)>44){
    consumed=true;deal(Math.sign(horizontal))
  }
},{passive:false})

function measureCards(){
  if(live)return
  const width=parseFloat(getComputedStyle(backs[0]).width)
  if(!width)return
  cw=width
  fan=parseFloat(getComputedStyle(cast).getPropertyValue('--fan'))
  syncDeal()
}
function adapt(){
  playing=!reduced.matches
  if(playing&&!prepared){prepared=true;prep()}
  releasePointer(true)
  endDeal()
  measureCards()
}
page.classList.add('has-deck')
measureDock()
reduced.addEventListener('change',measureDock)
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
  const watcher=new IntersectionObserver(entries=>{
    for(const entry of entries){
      const on=entry.isIntersecting
      if(entry.target!==cast)entry.target.classList.toggle('resting',!on)
      if(entry.target===cast){
        inView=on
        if(!on){releasePointer(true);endDeal()}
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
    [q('#message'),'.table'],
    [cast,'.ostrich'],
    [q('#guests'),'.bows img']
  ]){
    plates.set(panel,new Set())
    extended.observe(panel)
    for(const element of panel.querySelectorAll(extras))extended.observe(element)
  }
}else inView=true
if('ResizeObserver' in window)new ResizeObserver(measureCards).observe(packet)
else addEventListener('resize',measureCards)
document.addEventListener('visibilitychange',()=>{
  if(document.hidden){releasePointer(true);endDeal()}
})
reduced.addEventListener('change',adapt)
adapt()
