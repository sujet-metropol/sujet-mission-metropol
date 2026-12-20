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
document.addEventListener('visibilitychange',()=>{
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
const revealSteps=[3.78,3.85,3.94,4.01,4.08]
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
  if(key==='shot')portrait.classList.add('ready')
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
    if(!live&&!c.el.hidden)invalidateDeal()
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

// Cross a midpoint to deal one card to completion. The outer handoff from
// the poster and the closing tableau still track the scroll continuously.
function createDealer(count){
  let from=0,target=0,value=0,start=0,span=0
  return function deal(raw,now){
    const next=clamp(Math.round(raw),0,count-1)
    // A flick can finish a little beyond the first or last index. Finish
    // the deal there before handing the stage to the poster or ensemble.
    if(raw<-.24||raw>count-1+.28){
      target=value=next
      span=0
      return raw
    }
    if(next!==target&&Math.abs(raw-target)>.515){
      from=value
      target=next
      start=now
      // Long jumps go straight to the requested area. Never queue unseen acts.
      if(Math.abs(from-target)>1.65){value=target;span=0}
      else span=680*clamp(Math.abs(target-from),.25,1)
    }
    if(span){
      const u=clamp((now-start)/span)
      // The peel already eases along the arc. Spend more of the deal mid-turn.
      const distance=u+.075*sin(tau*u)
      value=mix(from,target,distance)
      if(u<1)invalidateDeal()
      else {span=0;value=target}
    }
    return raw<0&&value===0||raw>count-1&&value===count-1?raw:value
  }
}

// Native scrolling selects the next card. The portrait player owns its motion.
const reel=q('#reel'), stage=q('.stage'), cast=q('#cast'), hand=q('.ace')
const deck=q('.deck'), backs=[...deck.children], glints=q('.glints')
const company=q('.company'), group=q('.group'), glow=q('.glow'), ending=q('.goodnight')
const bows=q('.bows')
for(const sign of [-1,1])for(let n=0;n<6;n++){
  const feather=document.createElement('img')
  feather.alt=''
  feather.src=stills[1].src
  feather.style.setProperty('--tilt',sign*(23+11*n)+'deg')
  feather.style.setProperty('--size',(1-n*.042))
  feather.style.setProperty('--side',sign)
  bows.append(feather)
}
const cards=[...cast.querySelectorAll('.act')].map((el,i)=>{
  const one=sel=>el.querySelector(sel)
  el.style.zIndex=10-i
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
  // The finale was hidden while the opening played. Warm its image before
  // the last card lifts so that the cast appears on cue on slower networks.
  const finale=new Image()
  finale.fetchPriority='low'
  finale.src='assets/premiere/ensemble.webp'
  await finale.decode().catch(()=>{})
}
const onward=q('.onward'),anchor=q('#artists')
let playing=false, prepared=false, layout, tick=0
const portraits=createPortraitPlayer(cards)
const dealPosition=createDealer(cards.length)
function visible(el,on){
  if(el.hidden===!on)return
  el.hidden=!on
}
function px(x){return x.toFixed(2)+'px'}
function opacity(el,f){el.style.opacity=clamp(f).toFixed(3)}
function syncDeal(){
  cancelAnimationFrame(tick); tick=0
  if(!playing||!layout)return
  const {W,H,step,start,cw,x,y,cardW,cardH}=layout
  const offset=live?0:Math.max(0,scrollY-layout.top)
  layout.offset=offset
  const opening=clamp(offset/start)
  const pos=dealPosition((offset-start)/step,performance.now())
  const lastIndex=cards.length-1
  const end=clamp(pos-lastIndex)
  const lift=ramp(.17,.55,opening)
  const turn=ramp(.36,.79,opening)
  const dim=ramp(.14,.433,opening)
  const heat=ramp(.38,.72,opening)*(1-ramp(.12,.49,end))
  visible(edition,opening<.63)
  if(opening<.63){
    opacity(edition,1-dim)
    edition.style.transform='translateY('+px(-H*.044*ramp(.07,.53,opening))+')'
    // Small points of light travel across the black mask.
    opacity(glints,Math.pow(sin(Math.PI*clamp(opening/.35)),2))
    glints.style.transform='translate('+px(cardW*(1.9*opening/.35))+','+px(-cardW*.32*opening/.35)+')'
  }
  visible(cast,opening>0&&end<.99)
  visible(company,end>.16)
  if(end>.16){
    const come=ramp(.29,.83,end)
    opacity(company,come)
    bows.style.setProperty('--open',ramp(.22,.96,end))
    group.style.transform='scale('+(1.28-.28*come)+')'
    opacity(glow,Math.pow(sin(Math.PI*ramp(.42,.98,end)),3)*.65)
    const written=ramp(.51,.97,end)
    opacity(ending,written)
    ending.style.transform='translateY('+px((1-written)*H*.08)+') rotate(-5deg)'
  }
  if(opening<=0||end>=.99){
    portraits.update([],cw)
    return
  }
  cast.style.setProperty('--heat',heat)
  // The sleeve and the hero crop are in the same local coordinate system.
  visible(hand,turn<.5)
  if(turn<.5){
    const grow=ramp(.006,.505,opening)
    const dx=mix(x-W/2,0,lift),dy=mix(y-H/2,0,lift)
    const sx=mix(cardW/cw,1.08,grow),sy=mix(cardH/(cw*1.5),1.08,grow)
    opacity(hand,ramp(.004,.09,opening))
    hand.style.setProperty('--detail',ramp(.12,.39,opening))
    hand.style.transform='translate('+px(dx)+','+px(dy)+') perspective('+px(cw*3)+') rotateZ('+(-7*(1-lift)-9*lift)+'deg) rotateY('+(180*turn)+'deg) skewX('+(-20*(1-lift))+'deg) scale('+sx+','+sy+')'
  }
  const spread=ramp(.45,.9,opening)*(1-ramp(.11,.48,end))
  opacity(deck,ramp(0,.57,spread))
  deck.style.transform='rotate('+(.86*sin(pos*Math.PI))+'deg)'
  if(spread>0)backs.forEach((card,j)=>{
    const dir=j%2===0?-1:1, near=j>=2
    const fan=(near?6.6:13.6)*spread
    card.style.transform='translate('+px(dir*cw*(near?.061:.148)*spread)+','+px(cw*(near?.018:.059))+') rotate('+(dir*fan)+'deg) scale('+(near?.971:.937)+')'
  })
  const onScreen=[]
  cards.forEach((c,i)=>{
    const t=pos-i
    const isFirst=i===0,isLast=i===lastIndex
    const active=(isFirst?turn>=.5:t>-.91)&&t<.98
    visible(c.el,active)
    if(!active)return
    const enter=isFirst?ramp(.57,.91,opening):ramp(-.83,-.27,t)
    const out=ramp(.275,.785,t)
    const sign=i%2?-1:1
    const arrive=1-enter
    const wash=enter*(1-ramp(.22,.65,t))
    c.el.style.setProperty('--wash',wash)
    opacity(c.el,isFirst?1-ramp(.74,.97,t):ramp(-.91,-.65,t)*(1-ramp(.69,.97,t)))
    // The top card peels away in an arc while the next one settles underneath.
    const flip=isFirst?180*(turn-1):sign*arrive*11
    const tilt=(isFirst?-9:sign*-11)*arrive+sign*(out*30)
    const z=isFirst?1+arrive*.06:1-arrive*.094
    const sx=isFirst?0:sign*-cw*.17*arrive
    const tx=sx+sign*Math.min(cw*1.23,W*.56)*Math.pow(out,1.5)
    const ty=(isFirst?0:arrive*H*.068)-H*1.21*Math.pow(out,isLast?1.12:1.46)
    c.face.style.transform='translate('+px(tx)+','+px(ty)+') perspective('+px(3*cw)+') rotateZ('+tilt+'deg) rotateY('+(flip+sign*21*out)+'deg) scale('+(z+sin(Math.PI*out)*.061)+')'
    const ink=isFirst?ramp(.56,.89,opening):ramp(-.77,-.014,t)
    c.title.style.transform='translate('+((1-ink)*sign*31-out*sign*8)+'%,'+((1-ink)*-23+out*8)+'%) rotate(-5deg)'
    if(t>-.80 && t<.69)onScreen.push(c)
    for(let k=0;k<2;k++){
      const direction=k===0?-1:1
      c.wings[k].style.transform='translate('+(direction*(6+26*(1-ink)+out*12))+'%,'+((k?-45:-5)+direction*24*(1-ink))+'%) rotate(-7deg)'
    }
    const autograph=isFirst?ramp(.715,.96,opening):ramp(-.45,-.08,t)
    c.signature.style.clipPath=autograph>=1?'none':'inset(-50% '+(100-100*autograph)+'% -50% -10%)'
    c.shine.style.left=(-8+autograph*93)+'%'
    opacity(c.shine,sin(Math.PI*autograph))
    const shineTime=out>0?out:ink
    c.foil.style.transform='translateX('+(-89+shineTime*178)+'%)'
    opacity(c.foil,.42*sin(Math.PI*shineTime))
  })
  portraits.update(onScreen,cw)
}
function invalidateDeal(){
  if(!tick&&playing)tick=requestAnimationFrame(syncDeal)
}
function measureDeal(){
  if(!playing)return
  // Use offsets unaffected by the scroll transforms, even half way through a turn.
  const W=stage.clientWidth,H=stage.clientHeight
  const ratio=shot.naturalWidth/shot.naturalHeight||1.5
  const width=Math.max(portrait.offsetWidth,portrait.offsetHeight*ratio)
  const height=width/ratio
  const edge=portrait.offsetLeft+(portrait.offsetWidth-width)*parseFloat(getComputedStyle(portrait).backgroundPositionX)/100
  const top=portrait.offsetTop+(portrait.offsetHeight-height)*.5
  const start=anchor.offsetTop
  const x=edge+width*985/1536,y=top+height*317/1024,cardW=width*116/1536,cardH=height*190/1024
  const cw=parseFloat(getComputedStyle(backs[0]).width)
  const previous=layout
  const step=(reel.offsetHeight-H-1.08*start)/cards.length
  layout={W,H,x,y,start,cw,cardW,cardH,step,top:reel.offsetTop}
  // On rotation the sticky reel changes length. Preserve the active card
  // and its fractional progress instead of clamping to the end of the page.
  if(!live && previous?.offset>0 && previous.W!==W){
    const position=(previous.offset-previous.start)/previous.step
    if(position<=cards.length){
      const offset=position<0?start*previous.offset/previous.start:start+step*position
      scrollTo(0,layout.top+offset)
    }
  }
  Object.assign(glints.style,{width:px(cardW*.85),height:px(cardW*.85),left:px(x+cardW*.4),top:px(y-cardH*.06)})
  syncDeal()
}
function adapt(){
  playing=!reduced.matches&&innerHeight>=315&&CSS.supports('height: 1svh')
  page.classList.toggle('moving',playing)
  if(playing){
    measureDeal()
    if(!prepared){prepared=true;prep()}
  }
  else{
    layout=null
    bows.style.setProperty('--open',1)
    for(const node of stage.querySelectorAll('[hidden]'))node.hidden=false
    portraits.update([],0)
    for(const node of stage.querySelectorAll('[style]')){
      if(node.matches('.act')){node.style.removeProperty('--wash');node.style.removeProperty('opacity');continue}
      if(node.matches('.trick i,.bows,.bows img,.back'))continue
      node.removeAttribute('style')
    }
  }
}
addEventListener('scroll',invalidateDeal,{passive:true})
addEventListener('resize',adapt)
reduced.addEventListener('change',adapt)
onward.addEventListener('click',event=>{
  if(!playing||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return
  event.preventDefault()
  history.pushState(null,'','#artists')
  anchor.focus({preventScroll:true})
  anchor.scrollIntoView({behavior:'smooth'})
})
adapt()
if('ResizeObserver' in window)new ResizeObserver(measureDeal).observe(stage)
addEventListener('pageshow',measureDeal)
