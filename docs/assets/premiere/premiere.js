const q=s=>document.querySelector(s)

// SUJET • Lashes. One locked camera, a continuous fan of individually hinged feathers.
const canvas = q('#screen'), ctx = canvas.getContext('2d',{alpha:true})
const stills = [q('#look'),q('#plume')]
const logo = q('#gold'), entry = q('#intro')
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
const fine = matchMedia('(hover:hover) and (pointer:fine)')
const tau = Math.PI*2, sin=Math.sin, cos=Math.cos
const clamp = (x,l=0,h=1)=>Math.min(h,Math.max(l,x))
const mix=(x,y,n)=>x+(y-x)*n
function smooth(x) { x=clamp(x);return x*x*(3-2*x) }
function ramp(a,b,t){return smooth((t-a)/(b-a))}
const seed = i => {const y=sin(i*427.78+53.343)*4879.161;return y-Math.floor(y)}
let w,h,d,unit,diagonal,drawn=false
let elapsed=0,last=0,raf=0,transition=false,ready=false
let aimX=0,aimY=0,mx=0,my=0,poster,mark,pupil
let featherTexture, lightStamp, layers=[]
const duration=12, pulseAngle=t=>tau*t/duration
function surface(width,height) {
  const c=document.createElement('canvas')
  c.width=width;c.height=height
  return c
}
function size() {
  layers=[];w=innerWidth;h=innerHeight;unit=Math.min(w,h);diagonal=Math.hypot(w,h)
  d=Math.min(devicePixelRatio,2.1,Math.sqrt(2350000/(w*h)))
  canvas.width=Math.round(w*d);canvas.height=Math.round(h*d)
  ctx.setTransform(d,0,0,d,0,0)
  poster=Math.max(1.088*w,1.05*h)
  pupil=poster*208/1254
  mark=Math.min(poster*.15,unit*.29)
  drawn=false
}
function disk(x,y,r,fill) {
  ctx.fillStyle=fill;ctx.beginPath();ctx.arc(x,y,r,0,tau);ctx.fill()
}
function ring(x,y,r,color,width=1) {
  ctx.beginPath();ctx.arc(x,y,r,0,tau);ctx.lineWidth=width;ctx.strokeStyle=color;ctx.stroke()
}
function halo(x,y,r,stops) {
  const c=ctx.createRadialGradient(x,y,0,x,y,r)
  for(const [p,col] of stops)c.addColorStop(p,col)
  ctx.fillStyle=c;ctx.fillRect(x-r,y-r,2*r,2*r)
}
function makeTextures() {
  const plume=stills[1]
  featherTexture=surface(360,1080)
  const p=featherTexture.getContext('2d')
  p.imageSmoothingQuality='high'
  p.drawImage(plume,0,0,360,1080)
  p.globalCompositeOperation='source-atop'
  const grad=p.createLinearGradient(0,0,0,1080)
  grad.addColorStop(0,'#1d010400')
  grad.addColorStop(.45,'#2d00082a')
  grad.addColorStop(1,'#0e0105e9')
  p.fillStyle=grad;p.fillRect(0,0,360,1080)
  lightStamp=surface(160,160)
  const f=lightStamp.getContext('2d'),g=f.createRadialGradient(80,80,0,80,80,80)
  for(const [a,b] of [[0,'#fffef2'],[.07,'#ffecb3da'],[.21,'#ffa95670'],[.53,'#f3522126'],[1,'#eb411900']])g.addColorStop(a,b)
  f.fillStyle=g;f.fillRect(0,0,160,160)
  f.fillStyle='#fffbdb'
  f.translate(80,80)
  f.beginPath()
  for(let i=0;i<4;i++){f.moveTo(0,-78);f.quadraticCurveTo(2,-3,8,1);f.lineTo(-8,1);f.quadraticCurveTo(-2,-3,0,-78);f.rotate(tau/4)}
  f.fill()
}
function spark(x,y,r,a=1,angle=0) {
  if(a<.018 || r<.3)return
  ctx.save();ctx.translate(x,y);ctx.rotate(angle);ctx.globalAlpha=clamp(a)
  ctx.globalCompositeOperation='lighter'
  ctx.drawImage(lightStamp,-r,-r,r*2,r*2)
  ctx.restore()
}
function seal(x,y,r,t) {
  ctx.save()
  ctx.translate(x,y)
  ctx.drawImage(logo,-r,-r,r*2,r*2)
  const k=.5+.5*cos(t*4-2.7)
  const a=-tau*.24 + t*1.0
  spark(r*.006,-r*.668,r*(.09+.46*k**4),.76+.22*k)
  spark(.941*r*cos(a),.941*r*sin(a),r*(.09+.18*(.5+.5*sin(t*3))),.98,.11)
  spark(-r*.34,r*.164,r*(.08+.22*(1-k)**5),.64,-.08)
  ctx.restore()
}

// From twelve o'clock, clockwise. The root, bend and tip of a stroke in the printed eye.
const strokes=[
 [624,407,678,289,679,119], [691,407,819,232,808,62],
 [770,412,886,297,945,178], [827,429,985,282,997,44],
 [886,454,1015,346,1048,222], [951,480,1084,373,1135,107],
 [990,515,1180,435,1266,245], [1052,539,1196,505,1279,413],
 [1076,662,1146,647,1191,715], [1036,714,1110,693,1182,776],
 [985,757,1070,791,1089,875], [920,805,1018,826,1046,947],
 [840,836,935,862,950,1013], [772,852,816,900,818,1016],
 [712,868,765,933,727,1072], [613,870,628,956,588,1058],
 [546,869,563,928,522,1031], [467,853,421,918,405,990],
 [403,840,352,855,302,939], [337,818,301,828,260,868],
 [281,795,230,808,190,863], [211,771,167,758,119,810],
 [112,743,87,737,30,751], [48,696,8,684,-20,685],
 [122,601,79,576,31,562], [195,543,145,542,86,515],
 [268,498,219,445,201,363], [353,459,340,395,297,314],
 [422,436,421,309,386,224], [471,423,452,359,433,295],
 [527,410,558,284,542,178], [564,404,589,316,581,167]
].map(([x,y,u,v,s,t],i)=>{
  const X=x-615,Y=y-635
  const heading=Math.atan2(s-x,y-t)
  const base=Math.atan2(X,-Y)
  const radius=Math.hypot(X,Y)
  const bend=(u-x)*cos(heading)+(v-y)*sin(heading)
  const delay=.77*(1-cos(base-.06))*.5+seed(i)*.21
  return {heading,base,radius,bend,len:Math.hypot(s-x,t-y),delay}
})
function turn(from,to){return Math.atan2(sin(to-from),cos(to-from))}
const fibres=['#130709','#44070b','#77060b','#ae0c10','#e32418','#ff7640']
// The shaft extends along the printed stroke. Paired barbs open along its length, tip first.
function quill(len,bend,life,bloom,phase,id) {
  const scale=poster/1254
  const rootWidth=scale*mix(6.6,2.4,bloom)
  const ink=fibres[Math.floor(life*1.98)]
  ctx.beginPath();ctx.moveTo(-rootWidth,0)
  ctx.quadraticCurveTo(bend-rootWidth*.4,-.54*len,0,-len)
  ctx.quadraticCurveTo(bend+rootWidth*.4,-.54*len,rootWidth,0)
  ctx.fillStyle=ink
  ctx.fill()
  if(life<=.02 || bloom>=1)return
  const projected=sin(life*1.57)
  const amount=projected*(1-ramp(.62,1,bloom))
  const n=52
  ctx.lineCap='round'
  for(let i=0;i<4;i++){
    ctx.beginPath()
    for(let k=i;k<n;k+=4) {
      const t=.14+.84*k/n
      const x=2*bend*(1-t)*t,y=-len*t*(1.08-.08*t)
      const open=ramp(.34-.33*t,.76-.34*t,life)
      if(open<.002)continue
      const margin=sin(Math.PI*Math.pow(t,1.48))**.61
      const wide=len*.098*margin*open*(.95+.12*sin(phase*5+k*.19))
      for(const side of [-1,1]){
        const v=wide*side*(.81+.24*seed(k+id))
        const lift=len*(.217+.04*cos(k*8))*open*(1-.63*t)
        ctx.moveTo(x,y)
        ctx.bezierCurveTo(x+v*.57,y-lift*.7,x+v*.77,y-lift*.96,x+v,y-lift)
      }
    }
    ctx.lineWidth=scale*(i<2?1.38:.76)
    ctx.globalAlpha=clamp(amount*.81)
    ctx.strokeStyle=fibres[Math.min(5,i+Math.round(life*2))]
    ctx.stroke()
  }
  ctx.globalAlpha=1
}
function plume(f,bank,i,t,clock,p=ctx,cache=false) {
  const scale=poster/1254
  const a=f.base, v=seed(19+i)
  // The head start on the upper lid lets the lower lashes answer it.
  const k=clock-f.delay
  const grow=ramp(.87,2.52,k)
  const full=ramp(1.21,2.82,k)
  const fall=ramp(3.02,4.96,k)
  const splay=ramp(3.52,4.93,k)
  const primary=bank===1,front=bank===2
  const spin=t
  const settle=front?0:splay
  const tiltY=cache?0:my*(1-settle)
  t=mix(t,3.20,settle)
  const beat=sin(t*3+4*a)
  const opening=primary?full:front?ramp(3.34,4.94,k):ramp(2.13,3.69,k)
  if(!primary && !opening)return
  const drawIn=front?ramp(3.42,5.02,k):fall
  // Transport the roots along the curve into a circular arrangement.
  const drift=[.26,-.33,.39][bank]
  const station=front?(i-Math.floor(i/4))*tau/24:i*tau/strokes.length
  const angle=a+turn(a,station)*drawIn+drawIn*([.15,-.13,.14][bank]+(cache?0:drift*(spin-3.2)+.052*mx))
  const base=mark*[.88,.75,.66][bank]
  const radius=mix(scale*f.radius,base,drawIn)
  const x=sin(angle)*radius,y=-cos(angle)*radius
  const sway=beat*.03+.012*my+.02*sin(5*t+i*.38)
  const extended=a+turn(a,f.heading)*.38+.10+beat*.035
  const lastTilt=angle+[.22,-.38,.43][bank]+[.09,-.13,.2][bank]*sin(t*3+sin(a*4+t))+.042*tiltY
  const initial=f.heading+(sway+.09*sin(t*4+a*3))*ramp(.44,1.53,k)
  const direction=initial+turn(initial,extended)*full
  const pitch=direction+turn(direction,lastTilt)*drawIn
  const body=(.98+.028*beat+.024*sin(t*4-2*a))
  const reach=front?Math.max(unit*.426,mark*1.64):
            primary?Math.max(unit*.665,mark*2.15):diagonal*.565
  const halfOpen=primary?poster*(.241+.05*v):front?unit*.29:diagonal*.435
  const growth=primary?ramp(.95,3.14,k):opening
  const length=mix(mix(f.len*scale*(1+.045*cos(t*4+a*5)),halfOpen*body,growth),reach*body,drawIn)
  const bend=mix(f.bend*scale,0,full)
  p.save()
  p.translate(x,y)
  p.rotate(pitch)
  if(primary&&full<1)quill(length,bend,grow,full,t,i)
  if(opening>.001){
    // A fan pivots from edge-on to face-on. The inner row swings back against the outer rows.
    const roll=opening*(1.39+.155*cos(2*t+a*4))
    const breadth=length*(front?.416:.369)*sin(roll)
    if(primary)p.scale(-1,1)
    p.drawImage(featherTexture,-.45*breadth,-length,breadth,length)
    if(primary&&full<1){
      p.strokeStyle='#ffae52';p.lineWidth=Math.max(.46,scale*.76)
      p.globalAlpha=sin(Math.PI*full)*.91
      p.beginPath();p.moveTo(0,-length*.05);p.lineTo(0,-length*.85);p.stroke()
      p.globalAlpha=1
      spark(0,-length*(.86-full*.74),length*.10,sin(full*Math.PI)*.74,t*.3)
    }
  }
  p.restore()
}

// Outer feathers settle into two concentric rows. Cache their final shapes once,
// then turn each row as a single piece. The front feathers keep moving independently.
function makeRow(bank) {
  if(layers[bank])return
  const extent=diagonal*1.025
  const res=Math.min(2080,Math.ceil(d*extent))
  const sheet=surface(res,res), p=sheet.getContext('2d')
  p.translate(res/2,res/2)
  p.scale(res/extent,res/extent)
  for(let i=0;i<strokes.length;i++)plume(strokes[i],bank,i,3.20,7,p,true)
  layers[bank]=sheet
}
function row(bank,t,clock) {
  if(bank!==2 && clock>5.98){
    makeRow(bank)
    const extent=diagonal*1.025
    ctx.save()
    ctx.rotate([.26,-.33][bank]*(t-3.2)+.052*mx)
    ctx.drawImage(layers[bank],-extent*.5,-extent*.5,extent,extent)
    ctx.restore()
    return
  }
  for(let i=0;i<strokes.length;i++){
    if(bank===2 && i%4===3)continue
    plume(strokes[i],bank,i,t,clock)
  }
}
function regalia(t,strength) {
  const rim=mix(pupil,mark*1.027,strength)
  const r=mark
  disk(0,0,rim,'#060306')
  if(strength>0) {
    ctx.save()
    ctx.globalAlpha=strength
    ring(0,0,rim,'#d79353',r*.012)
    ring(0,0,rim*1.025,'#ffdea6',r*.004)
    halo(0,0,mark,[[0,'#40150f9a'],[1,'#15020300']])
    ctx.restore()
  }
  for(let row=0;row<3;row++){
    const n=[64,38,19][row]
    for(let i=0;i<n;i++){
      const a=i*tau/n+[.42,-.50,.65][row]*sin(t-.22*row)
      const glint=(.5+.5*cos(i*2.78+t*6))**4
      const rad=rim*(1+strength*([.079,.248,.42][row]+.066*row*cos(a*5+t*4)))
      const x=rad*cos(a),y=rad*sin(a)
      const width=r*(.017-.005*row)*strength
      if(width>.1){
        disk(x,y,width*(1.15+glint*.7),'#741c0d')
        disk(x,y,width*(.77+glint*.7),row===0?'#fedc90':'#e7aa56')
        spark(x,y,r*(.053+glint*.15),glint*strength,.2)
      }
    }
  }
}
// Follow the inner tips of the shafts, so that the liner follows the same gesture as the fan.
function liner(scale,clock) {
  const shape=strokes.map(f=>{
    const close=ramp(2.94,4.87,clock-f.delay)
    const r=mix(f.radius*scale*.976,mark*.67,close)
    return [sin(f.base)*r,-cos(f.base)*r]
  })
  ctx.beginPath()
  const n=shape.length
  ctx.moveTo((shape[n-1][0]+shape[0][0])*.5,(shape[n-1][1]+shape[0][1])*.5)
  for(let i=0;i<n;i++){
    const [x,y]=shape[i], [u,v]=shape[(i+1)%n]
    ctx.quadraticCurveTo(x,y,(x+u)*.5,(y+v)*.5)
  }
  ctx.closePath()
}
function paper(scale,clock) {
  const close=ramp(3.21,4.52,clock)
  if(close<1)ctx.drawImage(stills[0],-615*scale,-635*scale,poster,poster)
  if(close===0)return
  ctx.globalAlpha=close
  ctx.fillStyle='#160608';ctx.fillRect(-w/2,-h/2,w,h)
  ctx.globalAlpha=1
  if(clock>5.9)return
  ctx.save()
  liner(scale,clock)
  ctx.clip()
  ctx.drawImage(stills[0],-615*scale,-635*scale,poster,poster)
  ctx.fillStyle='#370008'
  ctx.globalAlpha=.45*ramp(3.76,5.25,clock)
  ctx.fillRect(-w/2,-h/2,w,h)
  ctx.restore()
}
function drawLashes(t,clock) {
  const wave=ramp(3.92,5.41,clock)
  const fan=ramp(3.91,5.93,clock)
  const scale=poster/1254
  ctx.save()
  ctx.translate(w/2,h/2)
  paper(scale,clock)
  for(let bank=0;bank<3;bank++){
    if(bank===2 && clock<3.32)continue
    row(bank,t,clock)
    const shade=bank===2?fan:bank===1?ramp(4.45,5.81,clock):ramp(4.36,5.51,clock)
    if(shade>.01){
      const size=[unit*.94,Math.max(unit*.596,mark*2.08),mark*1.44][bank]
      ctx.globalAlpha=shade*.9
      halo(0,0,size,[[0,'#140007f8'],[.56,'#1c0005ea'],[.79,'#3703078d'],[1,'#1c000700']])
      ctx.globalAlpha=1
    }
  }
  if(wave>0){
    ctx.save();ctx.globalAlpha=wave*.90;ctx.globalCompositeOperation='multiply'
    halo(0,0,.54*diagonal,[[0,'#ffdde4'],[.53,'#fa858b'],[1,'#290310']])
    ctx.restore()
  }
  regalia(t,fan)
  ctx.restore()
  drawn=true
}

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
function drawOpening(){
  if(ready){render();return}
  const {t,clock}=selectFrame(elapsed)
  drawLashes(t,clock)
  seal(w*.5,h*.5,mark,t)
}
function run(now){
  raf=0
  if(!live||!fanReady||document.hidden)return
  const dt=last?Math.min(.125,(now-last)/1000):0
  last=now
  // Only fold the fan when the eye is decoded. Hold the feathered eye until
  // the incoming scene has a decoded poster and final font metrics.
  const limit=ready?finishAt:eyeReady?1.49:.54
  const advance=clamp(limit-elapsed,0,dt)
  elapsed+=advance
  hold+=dt-advance
  if(elapsed>=finishAt){finishOpening();return}
  drawOpening()
  raf=requestAnimationFrame(run)
}
function resume(){
  last=0
  if(!live||!fanReady||document.hidden||raf)return
  raf=requestAnimationFrame(run)
}
function mountFan(){
  size()
  drawOpening()
  page.classList.add('exposed')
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
  makeTextures()
  fanReady=true
  if(live)mountFan()
}).catch(failOpen)

const eyeLoaded=stills[0].decode().then(()=>{eyeReady=true}).catch(failOpen)

// From the last red feather to the first card. All timings below are in seconds.
const main=q('main'), brand=q('#brand'), edition=q('#premiere')
const portrait=q('.mask'), shot=new Image(), artText=[...document.querySelectorAll('.synopsis>*')]
const revealSteps=[3.78,3.85,3.94,4.01,4.08]
let watchdog=0,geometry

shot.src=getComputedStyle(portrait).backgroundImage.slice(5,-2)

function measure(){
  // Classic scrollbars take horizontal space. Overlay scrollbars measure zero.
  const gauge=document.createElement('div')
  gauge.style.cssText='position:fixed;visibility:hidden;width:100px;height:100px;overflow:scroll;pointer-events:none'
  document.body.append(gauge)
  page.style.setProperty('--scrollbar',(gauge.offsetWidth-gauge.clientWidth)+'px')
  gauge.remove()
  if(w!==innerWidth||h!==innerHeight)size()
  const b=brand.getBoundingClientRect(),sealBox=q('.seal').getBoundingClientRect()
  const rect=portrait.getBoundingClientRect()
  const imageRatio=shot.naturalWidth/shot.naturalHeight
  const W=Math.max(rect.width,rect.height*imageRatio), H=W/imageRatio
  const focalX=parseFloat(getComputedStyle(portrait).backgroundPositionX)/100
  geometry={
    logoX:sealBox.x+sealBox.width*.5,logoY:sealBox.y+sealBox.height*.5,
    logoR:sealBox.width*.5,base:b.width*.5,
    x:rect.x+(rect.width-W)*focalX,y:rect.y+(rect.height-H)*.5,
    W,H,wide:rect.width<edition.clientWidth*.94,bounds:rect,tall:getComputedStyle(portrait).maskImage.includes('32%')
  }
}

// A blink drawn with two ink arcs. The gold reel stays over the eyelids.
function eyelids(openness){
  const u=w*.85, depth=h*.85*openness
  ctx.fillStyle='#080507'
  ctx.fillRect(0,0,w,h)
  ctx.beginPath()
  ctx.moveTo(w/2-u,h/2)
  ctx.bezierCurveTo(w/2-u*.52,h/2-depth*1.52,w/2+u*.36,h/2-depth*1.21,w/2+u,h/2)
  ctx.bezierCurveTo(w/2+u*.36,h/2+depth*1.33,w/2-u*.56,h/2+depth*1.46,w/2-u,h/2)
  ctx.closePath()
  ctx.clip()
}

// Paint the card and the masked eye inside the pupil, then enlarge the pupil
// until it runs past every corner. Its last crop matches the actual CSS poster.
function enterPicture(s,opening,flight){
  const g=geometry
  const radius=pupil*.957*opening
  const land=ramp(3.43,4.045,s)
  const peek=ramp(2.94,3.52,s)
  const from=pupil*4.54*(1+.085*peek)
  const W=mix(from,g.W,land), H=W*shot.naturalHeight/shot.naturalWidth
  const left=mix(w*.5-from*.692,g.x,land)
  const top=mix(h*.5-from*.242,g.y,land)
  ctx.save()
  ctx.beginPath();ctx.arc(w/2,h/2,radius,0,tau);ctx.clip()
  ctx.clearRect(0,0,w,h)
  if(land<1){
    // Use just one copy of the print. Match the live poster's position and
    // gradient exactly before handing it to the browser. No crossfade of faces.
    ctx.drawImage(shot,left,top,W,H)
    const soften=ramp(3.60,4.04,s)
    if(soften>0) {
      const b=g.bounds
      const shade=g.wide?
        ctx.createLinearGradient(b.x,0,b.right,0):
        ctx.createLinearGradient(0,b.y,0,b.bottom)
      const stops=g.wide?[[0,1],[.18,.6667],[.41,0]]:g.tall?
        [[.32,0],[.53,.4667],[.94,1]]:[[.35,0],[.57,.2667],[.94,1]]
      for(const [offset,alpha] of stops)shade.addColorStop(offset,'rgba(0,0,0,'+alpha*soften+')')
      ctx.globalCompositeOperation='destination-out'
      ctx.fillStyle=shade
      ctx.fillRect(0,0,w,h)
    }
  }
  ctx.restore()
  if(flight<.95){
    ctx.save()
    ctx.globalAlpha=(1-ramp(3.49,3.85,s))*.83
    ring(w/2,h/2,radius,'#ffc274',Math.max(1,pupil*.011))
    ctx.restore()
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

function render(){
  const s=elapsed
  const {t,clock}=selectFrame(s)
  const before=1-ramp(2.60,2.81,s)
  const after=ramp(2.82,3.095,s)
  const lid=before+after
  const flight=ramp(3.38,4.20,s)
  const zoom=Math.pow(diagonal*.556/pupil,flight)
  ctx.clearRect(0,0,w,h)
  if(s<4.24){
    ctx.save()
    if(lid<1)eyelids(lid)
    ctx.save()
    ctx.translate(w/2,h/2);ctx.scale(zoom,zoom);ctx.translate(-w/2,-h/2)
    drawLashes(t,clock)
    ctx.restore()
    if(s>2.82)enterPicture(s,zoom,flight)
    ctx.restore()
  }
  captions(s)
  // Keep the emblem fixed until the blink, then land it on the printed seal.
  const dock=ramp(2.80,3.67,s)
  const g=geometry
  const slide=mix(h/2,g.logoY,dock),x=mix(w/2,g.logoX,dock)
  const r=mix(mark,g.logoR,1-Math.pow(1-dock,1.42))
  if(dock>0)disk(x,slide,r*mix(1.02,g.base/g.logoR,dock),'#100a0c')
  seal(x,slide,r,t)
  if(dock>.96) spark(x,slide-r*.66,r*.82,Math.pow(sin(Math.PI*clamp((s-3.66)/.85)),3))
}

function arrive(target='#premiere',focus=false){
  live=false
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
    measure();captions(0);render()
    page.classList.add('exposed')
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

addEventListener('resize',()=>{reframe()})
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
Promise.all([fanLoaded,eyeLoaded,shot.decode(),fontsLoaded]).then(()=>{
  clearTimeout(watchdog)
  if(failed)return
  ready=true
  if(live){
    if(skipRequested){finishOpening();return}
    reframe()
    resume()
  }
}).catch(failOpen)

// Each shot uses a 720 × 1080 stage inside the gilded border. Positions in
// the source photos are eye lines from the teaser, so a change of lens keeps
// the subject in frame. Each shot has its own continuous cycle, independent of the deal.
const screenActs=(()=>{
  const focus={
    risk:[373,325],eka:[350,296],ziad:[307,497],muniqa:[396,332],
    lilia:[463,492],liona:[357,365],ray:[362,390],maxim:[349,156]
  }
  const pi=Math.PI
  const gate=(u,a,b,c,d)=>ramp(a,b,u)*(1-ramp(c,d,u))
  const bell=(u,c,r)=>Math.exp(-((u-c)**2)/(r*r))
  const tones={
    risk:['#ffd588','#2a140f'],eka:['#ff033d','#3d38fa'],ziad:['#2cffff','#ff2146'],
    muniqa:['#ff0071','#3d0827'],lilia:['#ffb73a','#70211d'],
    liona:['#13c998','#4881ff'],ray:['#ff1937','#9e41fd'],maxim:['#ff3047','#ffbb48']
  }
  // Prepare the small print and neon passes once, independent of scrolling.
  function impression(photo,ink,outline,solid){
    const w=384,h=Math.round(w*photo.height/photo.width)
    const sheet=surface(w,h),g=sheet.getContext('2d')
    const stamp=(x,y)=>g.drawImage(photo,x,y,w,h)
    if(outline){
      for(let j=0;j<12;j++)stamp(3.1*cos(tau*j/12),3.1*sin(tau*j/12))
      g.globalCompositeOperation='destination-out'
      stamp(0,0)
      g.globalCompositeOperation='source-in'
      g.fillStyle=ink;g.fillRect(0,0,w,h)
      const glow=surface(w,h),b=glow.getContext('2d')
      b.shadowColor=ink;b.shadowBlur=10
      b.drawImage(sheet,0,0);b.drawImage(sheet,0,0)
      b.shadowBlur=0;b.globalCompositeOperation='lighter'
      b.globalAlpha=.76;b.drawImage(sheet,0,0)
      return glow
    }
    g.fillStyle=ink;g.fillRect(0,0,w,h)
    if(!solid){
      g.globalCompositeOperation='luminosity'
      stamp(0,0)
      g.globalCompositeOperation='multiply'
      g.globalAlpha=.73
      g.fillRect(0,0,w,h)
      g.globalAlpha=1
    }
    g.globalCompositeOperation='destination-in'
    stamp(0,0)
    return sheet
  }
  async function prepare(c){
    const id=c.el.classList[1]
    if(c.film)return
    const pic=new Image()
    pic.src='assets/premiere/'+id+'.webp'
    await pic.decode()
    const colors=tones[id].map(color=>impression(pic,color,id==='ziad',id==='lilia'||id==='risk'))
    const rim=['risk','lilia','maxim'].includes(id)?impression(pic,'#ffe495',true):null
    const frame=surface(2,3)
    frame.className='solo'
    frame.setAttribute('aria-hidden','true')
    c.person.after(frame)
    c.film={id,pic,colors,rim,frame,g:frame.getContext('2d'),last:-1}
    if(!live&&!c.el.hidden)invalidateDeal()
  }
  // Directional lamp, foil reflections and lens glints in card coordinates.
  function lamp(g,x,y,w,h,color,amount,angle=0){
    if(amount<.005)return
    g.save()
    g.translate(x,y);g.rotate(angle);g.scale(w,h)
    const grad=g.createRadialGradient(0,0,.03,0,0,1)
    grad.addColorStop(0,color);grad.addColorStop(1,color+'00')
    g.globalAlpha=clamp(amount);g.globalCompositeOperation='lighter'
    g.fillStyle=grad;g.fillRect(-1,-1,2,2)
    g.restore()
  }
  function flash(g,x,y,r,level,angle=0){
    if(level<.005)return
    lamp(g,x,y,r,r,'#ffb44c',.68*level)
    g.save();g.translate(x,y);g.rotate(angle)
    g.globalAlpha=clamp(level);g.fillStyle='#fffee6'
    for(let i=0;i<2;i++){
      const n=r*(i?.7:1.55)
      g.beginPath();g.moveTo(-n,0)
      g.quadraticCurveTo(0,-2,n,0)
      g.quadraticCurveTo(0,3,-n,0)
      g.fill();g.rotate(pi/2)
    }
    g.restore()
  }
  // The hero portrait remains photographic. Any colour separations move on
  // their own planes behind it. Translation is in pixels, rotation in degrees.
  function render(c,u,cw){
    if(!c.film)return
    const f=c.film,{frame,g,id,pic,colors,rim}=f
    const width=2*Math.ceil(clamp(cw*devicePixelRatio,430,846)/2)
    if(frame.width!==width){frame.width=width;frame.height=width*1.5;f.last=-1}
    u=clamp(u)
    if(f.last===u)return
    f.last=u
    g.setTransform(width/720,0,0,width/720,0,0);g.clearRect(0,0,720,1080)
    const [fx,fy]=focus[id],h=720*pic.height/pic.width
    function draw(source,x,y,z,alpha=1,angle=0,mirror=false){
      if(alpha<.005)return
      g.save();g.globalAlpha=clamp(alpha)
      g.translate(x,y);g.rotate(angle*pi/180);g.scale(mirror?-z:z,z)
      g.drawImage(source,-fx,-fy,720,h)
      g.restore()
    }
    // Slow camera movement continues through the faster print and light cues.
    const open=gate(u,.035,.43,.57,.97)
    const orbit=tau*u
    const {x,y,z,roll=0}=shots[id]({g,u,orbit,open,colors,rim,pic,draw})
    draw(pic,x,y,z,1,roll)
    accents[id]?.({g,u,x,y,z,open,draw,rim})
    c.el.classList.add('in-film')
  }
  function magician(u){
    const t=tau*u
    return {x:360+20*sin(t),y:280+18*cos(t+.45),z:1.10+.064*cos(t-.65)}
  }
  const shots={
    // Two faces under a single travelling diagonal beam. Rack out from the
    // glasses to reveal the partner, then pass the focus across to him.
    risk({g,u,orbit,open,draw,colors,rim}){
      const pan=sin(orbit+.08)
      const x=356+65*pan, y=347+19*cos(orbit+.67)
      const z=1.145+.255*pan*pan
      draw(colors[1],x+57*cos(orbit),y-23,z*1.03,.59)
      lamp(g,-285+1290*u,359,182,710,'#ffae46',.8*gate(u,0,.16,.84,1),-.38)
      draw(rim,x,y,z,.32+.64*(1-open))
      return {x,y,z}
    },
    // The four echoes cascade upwards in alternating blue and red.
    eka({u,orbit,open,draw,colors}){
      const x=366-132*open+15*sin(orbit)
      const y=347+18*cos(orbit-.58)
      const z=1.42-.15*open+.035*sin(orbit-.28)
      for(let k=4;k>0;k--){
        const lift=gate(u,.14+.048*k,.265+.052*k,.575+.03*(4-k),.765+.031*(4-k))
        draw(colors[k%2],x+108*k*lift,y-43*k*lift,z-.122*k*lift,lift*.94,-2*lift*k)
      }
      return {x,y,z,roll:-2.3*sin(orbit+.65)}
    },
    // The outline is extracted from the artist's actual curls and glove.
    ziad({g,u,orbit,open,draw,colors}){
      const x=306+113*open+22*sin(orbit+.75)
      const y=440+55*open+13*sin(orbit-.54)
      const z=1.22+.16*cos(orbit-.4)
      for(let k=5;k>=1;k--){
        const long=gate(u,.07+.044*k,.245+.049*k,.59+.019*(5-k),.76+.03*(5-k))
        draw(colors[(k+1)%2],x-k*(47+5*cos(orbit*2-k*.64))*long,y-k*(24+5*sin(orbit*2-k*.45))*long,z+.011*k*long,clamp(long*1.14))
      }
      lamp(g,x-167,y-200,230,177,'#17befe',.35*open)
      return {x,y,z}
    },
    // Two opposite tracks. A single oversize reflection fills the left wall.
    muniqa({u,open,orbit,draw,colors}){
      const x=308+158*open+25*sin(orbit)
      const y=341+18*sin(orbit+.34)
      const z=1.405+.135*cos(orbit-1.07)
      const vs=gate(u,.08,.36,.665,.945)
      draw(colors[0],x-62-262*vs-33*sin(orbit),298+51*sin(orbit+2.7),2.35+.3*sin(orbit),.84*vs,1,true)
      return {x,y,z,roll:2*(1-vs)}
    },
    // Amber silhouette swings on a low pivot while the lens finds her earring.
    lilia({g,u,orbit,open,draw,colors,rim}){
      const x=460-58*open+16*sin(orbit)
      const y=459+17*cos(orbit+.94)
      const z=1.19+.108*cos(orbit-.62)
      const yaw=-3.8*sin(orbit)
      draw(colors[1],x+42,y-22,z*1.024,.67,yaw)
      draw(colors[0],x+123*open,y-12-47*open,z*.99,.88*open,10*open)
      lamp(g,x+60,421-311*cos(orbit),249,284,'#ffaf1a',.74)
      draw(rim,x,y,z,.22+.76*bell(u,.62,.18)*gate(u,0,.12,.87,1),yaw)
      return {x,y,z,roll:yaw}
    },
    // Three individual diagonal exposures slide through a contact sheet.
    liona({g,u,open,orbit,draw,colors}){
      const x=364-124*open+16*sin(orbit-.9)
      const y=351+17*sin(orbit+.34)
      const z=1.32+.087*cos(orbit-.34)
      for(let k=0;k<3;k++){
        const s=gate(u,.09+k*.069,.27+k*.094,.59+k*.047,.75+k*.058)
        if(s<.008)continue
        const base=112+203*k
        g.save()
        g.beginPath();g.moveTo(419,base+53)
        g.lineTo(720,base+4);g.lineTo(720,base+4+193*s)
        g.lineTo(419,base+53+193*s);g.closePath();g.clip()
        g.fillStyle='#071824';g.fillRect(410,base,316,262)
        draw(colors[k%2],558,base+122+(1-s)*136+42*(u-.5),.72,1)
        g.restore()
      }
      return {x,y,z}
    },
    // Step down a diagonal staircase of shrinking violet and red prints.
    ray({u,orbit,open,draw,colors}){
      const x=329+138*open-51*sin(orbit)
      const y=351-34*cos(orbit-.17)
      const z=1.095-.14*cos(orbit-.75)
      for(let k=3;k>0;k--){
        const s=gate(u,.06+.064*k,.26+.068*k,.55+.048*(3-k),.705+.052*(3-k))
        draw(colors[(k-1)%2],x-114*k*s,y-59*k*s,z-.133*k*s,.95*s)
      }
      return {x,y,z}
    },
    // The illusionist's shadows fan out from his waist as the pack lifts.
    maxim({u,open,draw,colors,rim}){
      const {x,y,z}=magician(u)
      for(const side of [-1,1]){
        const turn=side*open*(.25+.045*sin(tau*u))
        draw(colors[side===1?1:0],x+481*sin(turn),y+481*(1-cos(turn)),z*.96,.82*open,turn*180/pi)
      }
      draw(rim,x,y,z,.68)
      return {x,y,z}
    }
  }
  const accents={
    risk({g,x,y,z,u}){
      flash(g,x-96*z,y-10*z,71,bell(u,.375,.047),-.05)
      flash(g,x+86*z,y+11*z,36,bell(u,.61,.039),-.06)
    },
    ziad({g,x,y,z,u}){
      flash(g,x+49*z,y+104*z,46,bell(u,.54,.07),-.36)
    },
    lilia({g,x,y,z,u,draw,rim}){
      const t=ramp(.22,.80,u)
      g.save()
      g.beginPath();g.rect(0,970*t-100,720,138);g.clip()
      draw(rim,x,y,z*1.017,.88*gate(u,.21,.33,.68,.8))
      g.restore()
      flash(g,x-210*z,y+19*z,85,bell(u,.52,.082),-.18)
    },
    maxim({g,x,y,z,u}){
      flash(g,x-185*z,y+236*z,81,bell(u,.24,.055),.02)
      flash(g,x+149*z,y+397*z,108,bell(u,.641,.079),-.13)
    }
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
  let visibleCards=[],animation=0,lastPaint=null,width=0
  function paint(c,delta){
    if(!c.film)return
    const u=(phases.get(c)+delta/periods[c.film.id])%1
    phases.set(c,u)
    screenActs.render(c,u,width)
    if(c.magic.length)screenActs.trick(c,u)
  }
  function stop(){
    cancelAnimationFrame(animation)
    animation=0;lastPaint=null
  }
  function run(now){
    animation=0
    if(document.hidden||!visibleCards.length||!playing||live)return stop()
    // Limit portrait work to film cadence. Card transforms use the display clock.
    const delta=lastPaint==null?0:now-lastPaint
    if(lastPaint==null||delta>=1000/30-1){
      for(const c of visibleCards)paint(c,clamp(delta,0,95))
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
  const texture=print.toDataURL('image/webp',.94)
  for(const back of backs){
    back.style.backgroundImage='url("'+texture+'")'
    back.replaceChildren()
  }
}
async function prep(){
  if(!playing)return
  await prepareEngraving().catch(()=>{})
  for(const card of cards){
    await screenActs.prepare(card).catch(()=>{})
    await new Promise(resolve=>requestAnimationFrame(resolve))
  }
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
  const offset=live?0:Math.max(0,scrollY-reel.offsetTop)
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
  layout={W,H,x,y,start,cw,cardW,cardH,step:(reel.offsetHeight-H-1.08*start)/cards.length}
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
