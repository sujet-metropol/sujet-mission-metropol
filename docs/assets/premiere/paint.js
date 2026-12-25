// Shared drawing routines for the SUJET opening and artist portraits.
const tau = Math.PI*2, sin=Math.sin, cos=Math.cos
const clamp = (x,l=0,h=1)=>Math.min(h,Math.max(l,x))
const mix=(x,y,n)=>x+(y-x)*n
function smooth(x) { x=clamp(x);return x*x*(3-2*x) }
function ramp(a,b,t){return smooth((t-a)/(b-a))}
// Align the two prints before the live portrait starts to move.
const pictureAt=3.90
const seed = i => {const y=sin(i*427.78+53.343)*4879.161;return y-Math.floor(y)}

function surface(width,height) {
  if(typeof document==='undefined')return new OffscreenCanvas(width,height)
  const c=document.createElement('canvas')
  c.width=width;c.height=height
  return c
}

// One set of coordinates for the painted seal and its sound control.
function openingRadius(w,h){
  return Math.min(Math.max(1.088*w,1.05*h)*.15,Math.min(w,h)*.29)
}
function openingSeal(w,h,g,s){
  const mark=openingRadius(w,h)
  const dock=g?ramp(2.80,3.67,s):0
  if(!dock)return {x:w/2,y:h/2,r:mark,mark,dock}
  return {x:mix(w/2,g.logoX,dock),y:mix(h/2,g.logoY,dock),
    r:mix(mark,g.logoR,1-Math.pow(1-dock,1.42)),mark,dock}
}

function makeIntro(canvas,images,gpu=null){
  const ctx=gpu?null:canvas.getContext('2d')
  let w,h,d,unit,diagonal,poster,mark,pupil,geometry
  let featherTexture, lightStamp, layers=[],rings=[]
  function size(width,height,ratio) {
    layers=[];rings=[];w=width;h=height;unit=Math.min(w,h);diagonal=Math.hypot(w,h)
    d=Math.min(ratio,2.1,Math.sqrt(2350000/(w*h)))
    canvas.width=Math.round(w*d);canvas.height=Math.round(h*d)
    poster=Math.max(1.088*w,1.05*h)
    pupil=poster*208/1254
    mark=openingRadius(w,h)
  }
  function disk(x,y,r,fill) {
    if(gpu)return gpu.circle(x,y,r,fill)
    ctx.fillStyle=fill;ctx.beginPath();ctx.arc(x,y,r,0,tau);ctx.fill()
  }
  function ring(x,y,r,color,width=1,opacity=1) {
    if(gpu)return gpu.circle(x,y,r,color,width,opacity)
    ctx.globalAlpha=opacity
    ctx.beginPath();ctx.arc(x,y,r,0,tau);ctx.lineWidth=width;ctx.strokeStyle=color;ctx.stroke()
  }
  function halo(x,y,r,stops) {
    const c=ctx.createRadialGradient(x,y,0,x,y,r)
    for(const [p,col] of stops)c.addColorStop(p,col)
    ctx.fillStyle=c;ctx.fillRect(x-r,y-r,2*r,2*r)
  }
  function makeTextures() {
    const plume=images.plume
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
    if(gpu)return gpu.spark(x,y,r,clamp(a),angle)
    ctx.save();ctx.translate(x,y);ctx.rotate(angle);ctx.globalAlpha=clamp(a)
    ctx.globalCompositeOperation='lighter'
    ctx.drawImage(lightStamp,-r,-r,r*2,r*2)
    ctx.restore()
  }
  function seal(x,y,r,t) {
    if(gpu){
      x-=w/2;y-=h/2
      gpu.rect(2,x-r,y-r,r*2,r*2)
    }else{
      ctx.save()
      ctx.translate(x,y)
      ctx.drawImage(images.logo,-r,-r,r*2,r*2)
      x=y=0
    }
    const k=.5+.5*cos(t*4-2.7)
    const a=-tau*.24 + t*1.0
    spark(x+r*.006,y-r*.668,r*(.09+.46*k**4),.76+.22*k)
    spark(x+.941*r*cos(a),y+.941*r*sin(a),r*(.09+.18*(.5+.5*sin(t*3))),.98,.11)
    spark(x-r*.34,y+r*.164,r*(.08+.22*(1-k)**5),.64,-.08)
    if(!gpu)ctx.restore()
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
    t=mix(t,3.20,settle)
    const beat=sin(t*3+4*a)
    const opening=primary?full:front?ramp(3.34,4.94,k):ramp(2.13,3.69,k)
    if(!primary && !opening)return
    const drawIn=front?ramp(3.42,5.02,k):fall
    // Transport the roots along the curve into a circular arrangement.
    const drift=[.26,-.33,.39][bank]
    const station=front?(i-Math.floor(i/4))*tau/24:i*tau/strokes.length
    const angle=(drawIn===1?station:a+turn(a,station)*drawIn)+drawIn*([.15,-.13,.14][bank]+(cache?0:drift*(spin-3.2)))
    const base=mark*[.88,.75,.66][bank]
    const radius=mix(scale*f.radius,base,drawIn)
    const x=sin(angle)*radius,y=-cos(angle)*radius
    const lastTilt=angle+[.22,-.38,.43][bank]+[.09,-.13,.2][bank]*sin(t*3+sin(a*4+t))
    const body=(.98+.028*beat+.024*sin(t*4-2*a))
    const reach=front?Math.max(unit*.426,mark*1.64):
              primary?Math.max(unit*.665,mark*2.15):diagonal*.565
    // While the fan is fully open (including a long network hold), all
    // the lash interpolations have weight zero. Retain the full live sway.
    let pitch=lastTilt,length=reach*body
    if(drawIn<1){
      const sway=beat*.03+.02*sin(5*t+i*.38)
      const extended=a+turn(a,f.heading)*.38+.10+beat*.035
      const initial=f.heading+(sway+.09*sin(t*4+a*3))*ramp(.44,1.53,k)
      const direction=initial+turn(initial,extended)*full
      pitch=direction+turn(direction,lastTilt)*drawIn
      const halfOpen=primary?poster*(.241+.05*v):front?unit*.29:diagonal*.435
      const growth=primary?ramp(.95,3.14,k):opening
      length=mix(mix(f.len*scale*(1+.045*cos(t*4+a*5)),halfOpen*body,growth),length,drawIn)
    }
    const bend=mix(f.bend*scale,0,full)
    if(!gpu){
      p.save()
      p.translate(x,y)
      p.rotate(pitch)
    }
    const unfurl=primary&&full<1
    if(unfurl){
      if(gpu)gpu.quill(x,y,pitch,length,bend,grow,full,t,i,scale)
      else quill(length,bend,grow,full,t,i)
    }
    if(opening>.001){
      // A fan pivots from edge-on to face-on. The inner row swings back against the outer rows.
      const roll=opening*(1.39+.155*cos(2*t+a*4))
      const breadth=length*(front?.416:.369)*sin(roll)
      if(gpu&&cache){
        rings[bank].push({x,y,pitch,width:primary?-breadth:breadth,length})
        return
      }
      if(gpu)gpu.feather(x,y,pitch,primary?-breadth:breadth,length)
      else{
        if(primary)p.scale(-1,1)
        p.drawImage(featherTexture,-.45*breadth,-length,breadth,length)
      }
      if(unfurl){
        const light=sin(Math.PI*full),dist=length*(.86-full*.74)
        if(gpu){
          gpu.shaft(x,y,pitch,length,Math.max(.46,scale*.76),light*.91)
          spark(x+sin(pitch)*dist,y-cos(pitch)*dist,length*.10,light*.74,pitch-t*.3)
        }else{
          p.strokeStyle='#ffae52';p.lineWidth=Math.max(.46,scale*.76)
          p.globalAlpha=light*.91
          p.beginPath();p.moveTo(0,-length*.05);p.lineTo(0,-length*.85);p.stroke()
          p.globalAlpha=1
          spark(0,-dist,length*.10,light*.74,t*.3)
        }
      }
    }
    if(!gpu)p.restore()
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
    // At full extension the two outer rows are rigid. Cache only the
    // geometry so WebGL still samples the original full-resolution plumes.
    if(gpu && bank!==2 && clock>5.98){
      if(!rings[bank]){
        rings[bank]=[]
        for(let i=0;i<strokes.length;i++)plume(strokes[i],bank,i,3.20,7,null,true)
      }
      const angle=(bank===0?.26:-.33)*(t-3.20),c=cos(angle),s=sin(angle)
      for(const f of rings[bank]){
        gpu.feather(f.x*c-f.y*s,f.x*s+f.y*c,f.pitch+angle,f.width,f.length)
      }
      return
    }
    if(!gpu && bank!==2 && clock>5.98){
      makeRow(bank)
      const extent=diagonal*1.025
      ctx.save()
      ctx.rotate([.26,-.33][bank]*(t-3.2))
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
    if(!strength)return
    if(!gpu)ctx.save()
    ring(0,0,rim,'#d79353',r*.012,strength)
    ring(0,0,rim*1.025,'#ffdea6',r*.004,strength)
    if(gpu)gpu.shade(8,mark,strength)
    else{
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
    if(gpu)return gpu.liner(shape,poster,.45*ramp(3.76,5.25,clock))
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
    if(gpu){
      if(close<1)gpu.rect(3,-615*scale,-635*scale,poster,poster)
      if(close>0){
        if(close<1)gpu.rect(4,-w/2,-h/2,w,h,close,0,0,0,0x160608)
        if(clock<=5.9)liner(scale,clock)
      }
      return
    }
    if(close<1)ctx.drawImage(images.eye,-615*scale,-635*scale,poster,poster)
    if(close===0)return
    ctx.globalAlpha=close
    ctx.fillStyle='#160608';ctx.fillRect(-w/2,-h/2,w,h)
    ctx.globalAlpha=1
    if(clock>5.9)return
    ctx.save()
    liner(scale,clock)
    ctx.clip()
    ctx.drawImage(images.eye,-615*scale,-635*scale,poster,poster)
    ctx.fillStyle='#370008'
    ctx.globalAlpha=.45*ramp(3.76,5.25,clock)
    ctx.fillRect(-w/2,-h/2,w,h)
    ctx.restore()
  }
  function drawLashes(t,clock) {
    // The opening never runs backwards. Drop the two large fan textures
    // as soon as the individual feathers take over.
    if(clock<=5.98 && layers.length){
      for(const layer of layers)layer.width=0
      layers=[]
    }
    const wave=ramp(3.92,5.41,clock)
    const fan=ramp(3.91,5.93,clock)
    const scale=poster/1254
    if(!gpu){ctx.save();ctx.translate(w/2,h/2)}
    paper(scale,clock)
    for(let bank=0;bank<3;bank++){
      if((bank===2 && clock<3.32)||(bank===0 && clock<=2.13))continue
      row(bank,t,clock)
      const shade=bank===2?fan:bank===1?ramp(4.45,5.81,clock):ramp(4.36,5.51,clock)
      if(shade>.01){
        const size=[unit*.94,Math.max(unit*.596,mark*2.08),mark*1.44][bank]
        if(gpu){gpu.shade(9,size,shade*.9);continue}
        ctx.globalAlpha=shade*.9
        halo(0,0,size,[[0,'#140007f8'],[.56,'#1c0005ea'],[.79,'#3703078d'],[1,'#1c000700']])
        ctx.globalAlpha=1
      }
    }
    if(gpu&&wave>0)gpu.shade(7,.54*diagonal,wave*.9)
    else if(wave>0){
      ctx.save();ctx.globalAlpha=wave*.90;ctx.globalCompositeOperation='multiply'
      halo(0,0,.54*diagonal,[[0,'#ffdde4'],[.53,'#fa858b'],[1,'#290310']])
      ctx.restore()
    }
    regalia(t,fan)
    if(!gpu)ctx.restore()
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
    const land=ramp(3.43,pictureAt,s)
    const peek=ramp(2.94,3.52,s)
    const from=pupil*4.54*(1+.085*peek)
    const W=mix(from,g.W,land), H=W*images.shot.height/images.shot.width
    const left=mix(w*.5-from*.692,g.x,land)
    const top=mix(h*.5-from*.242,g.y,land)
    // Let the actual CSS masks and paper grain come through the pupil.
    const ink=1-ramp(pictureAt,4.05,s)
    if(gpu){
      gpu.picture(radius,left,top,W,H,ink)
      if(flight<.95)ring(0,0,radius,'#ffc274',Math.max(1,pupil*.011),(1-ramp(3.49,3.85,s))*.83)
      return
    }
    ctx.save()
    ctx.beginPath();ctx.arc(w/2,h/2,radius,0,tau);ctx.clip()
    ctx.clearRect(0,0,w,h)
    if(ink>0){
      ctx.globalAlpha=ink
      ctx.drawImage(images.shot,left,top,W,H)
      // Soften the exposed edges of the sheet as the pupil grows past it.
      ctx.globalAlpha=1
      ctx.globalCompositeOperation='destination-out'
      for(const shade of [ctx.createLinearGradient(left,0,left+W*.39,0),
                         ctx.createLinearGradient(0,top+H*.98,0,top+H*.59)]){
        shade.addColorStop(0,'black')
        shade.addColorStop(1,'transparent')
        ctx.fillStyle=shade
        ctx.fillRect(0,0,w,h)
      }
    }
    ctx.restore()
    if(flight<.95){
      ctx.save()
      ring(w/2,h/2,radius,'#ffc274',Math.max(1,pupil*.011),(1-ramp(3.49,3.85,s))*.83)
      ctx.restore()
    }
  }

  return function render({width,height,ratio,s,t,clock,scene}){
    if(w!==width||h!==height)size(width,height,ratio)
    if(!featherTexture)makeTextures()
    if(gpu)gpu.begin(w,h,d,featherTexture,lightStamp,images,clock>=4.52)
    else ctx.setTransform(d,0,0,d,0,0)
    if(!scene){
      drawLashes(t,clock)
      seal(w*.5,h*.5,mark,t)
      gpu?.finish()
      return
    }
    geometry=scene
    const before=1-ramp(2.60,2.81,s)
    const after=ramp(2.82,3.095,s)
    const lid=before+after
    const flight=ramp(3.38,4.20,s)
    const zoom=Math.pow(diagonal*.556/pupil,flight)
    if(!gpu)ctx.clearRect(0,0,w,h)
    if(s<4.24 && pupil*.957*zoom<diagonal*.5+2){
      if(gpu)gpu.transform(zoom)
      else{
        ctx.save()
        if(lid<1)eyelids(lid)
        ctx.save()
        ctx.translate(w/2,h/2);ctx.scale(zoom,zoom);ctx.translate(-w/2,-h/2)
      }
      drawLashes(t,clock)
      if(gpu)gpu.transform(1)
      else ctx.restore()
      if(s>2.82)enterPicture(s,zoom,flight)
      if(gpu){
        if(lid<1)gpu.eyelids(lid)
      }else ctx.restore()
    }
    // Keep the emblem fixed until the blink, then land it on the printed seal.
    const g=geometry
    const {x,y:slide,r,dock}=openingSeal(w,h,g,s)
    const cx=gpu?x-w*.5:x,cy=gpu?slide-h*.5:slide
    if(dock>0)disk(cx,cy,r*mix(1.02,g.base/g.logoR,dock),'#100a0c')
    seal(x,slide,r,t)
    if(dock>.96)spark(cx,cy-r*.66,r*.82,Math.pow(sin(Math.PI*clamp((s-3.66)/.85)),3))
    gpu?.finish()
  }
}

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

function makePortrait(canvas,id,pic){
  const colors=tones[id].map(color=>impression(pic,color,id==='ziad',id==='lilia'||id==='risk'))
  const rim=['risk','lilia','maxim'].includes(id)?impression(pic,'#ffe495',true):null
  return function render({width,u},gpu){
    const frame=gpu?.frame||canvas
    const g=gpu||canvas.getContext('2d')
    if(frame.width!==width){frame.width=width;frame.height=width*1.5}
    if(gpu)gpu.begin(id)
    else{g.setTransform(width/720,0,0,width/720,0,0);g.clearRect(0,0,720,1080)}
    const [fx,fy]=focus[id],h=720*pic.height/pic.width
    function draw(source,x,y,z,alpha=1,angle=0,mirror=false){
      if(alpha<.005)return
      if(gpu){
        const sx=mirror?-z:z
        gpu.draw(source,x,y,720*sx,h*z,fx*sx,fy*z,angle*pi/180,alpha)
        return
      }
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
  }
}

// Directional lamp, foil reflections and lens glints in card coordinates.
function lamp(g,x,y,w,h,color,amount,angle=0){
  if(amount<.005)return
  if(g.lamp)return g.lamp(x,y,w,h,color,amount,angle)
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
  if(g.flash)return g.flash(x,y,r,level,angle)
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
      if(g.crop)g.crop(419,base+53,193*s,-49/301)
      else{
        g.save()
        g.beginPath();g.moveTo(419,base+53)
        g.lineTo(720,base+4);g.lineTo(720,base+4+193*s)
        g.lineTo(419,base+53+193*s);g.closePath();g.clip()
        g.fillStyle='#071824';g.fillRect(410,base,316,262)
      }
      draw(colors[k%2],558,base+122+(1-s)*136+42*(u-.5),.72,1)
      if(g.crop)g.crop()
      else g.restore()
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
    if(g.crop)g.crop(0,970*t-100,138)
    else{
      g.save()
      g.beginPath();g.rect(0,970*t-100,720,138);g.clip()
    }
    draw(rim,x,y,z*1.017,.88*gate(u,.21,.33,.68,.8))
    if(g.crop)g.crop()
    else g.restore()
    flash(g,x-210*z,y+19*z,85,bell(u,.52,.082),-.18)
  },
  maxim({g,x,y,z,u}){
    flash(g,x-185*z,y+236*z,81,bell(u,.24,.055),.02)
    flash(g,x+149*z,y+397*z,108,bell(u,.641,.079),-.13)
  }
}

// Keep drawing independent of DOM layout. The same renderer runs on the page
// when workers or offscreen canvases are unavailable.
function createPainter(canvas,id,images){
  return id==='intro'?makeIntro(canvas,images):makePortrait(canvas,id,images.pic)
}

if(typeof document==='undefined'){
  const scenes=new Map()
  // The portraits share one scratch surface. Each transfer hands that frame
  // to the page and leaves the surface clear for the next portrait.
  const portraitFrame=surface(2,3)
  let gpu
  function prepareDeck(){
    if(typeof WebGL2RenderingContext==='undefined')return null
    try{
      importScripts('portraits.js')
      return createPortraitGPU()
    }catch{return null}
  }
  // The full-size opaque prints can go straight from a worker canvas to
  // a GPU-backed bitmap. Preserve every pixel and the original dimensions.
  async function prepareTexture(id,file){
    let bitmap
    try{
      bitmap=await createImageBitmap(file,{premultiplyAlpha:'premultiply'})
      const c=new OffscreenCanvas(bitmap.width,bitmap.height)
      const ctx=c.getContext('2d')
      ctx.drawImage(bitmap,0,0)
      const texture=c.transferToImageBitmap()
      bitmap.close()
      bitmap=texture
    }catch{}
    self.postMessage({id,bitmap},bitmap?[bitmap]:[])
  }
  self.onmessage=({data:{id,images,frame,release,version,file}})=>{
    if(file)return prepareTexture(id,file)
    if(release){
      scenes.delete(id)
      return
    }
    let scene=scenes.get(id)
    if(!scene){
      scene={canvas:id==='intro'?surface(2,3):portraitFrame,images:{}}
      scenes.set(id,scene)
    }
    if(images){
      Object.assign(scene.images,images)
      // Prepare each set of prints as its photo arrives, before the first turn.
      // Avoid delaying a 2D opening with shader setup or background drawing.
      if(id!=='intro'){
        if(gpu===undefined)gpu=scenes.has('intro')?null:prepareDeck()
        if(gpu)scene.draw=createPainter(scene.canvas,id,scene.images)
      }
      return
    }
    scene.draw??=createPainter(scene.canvas,id,scene.images)
    let bitmap
    if(id!=='intro'&&gpu){
      try{
        scene.draw(frame,gpu)
        bitmap=gpu.frame.transferToImageBitmap()
      }catch{
        // A reclaimed context leaves the originals and tinted prints intact.
        gpu=null
      }
    }
    if(!bitmap){
      scene.draw(frame)
      bitmap=scene.canvas.transferToImageBitmap()
    }
    self.postMessage({id,bitmap,version,accelerated:id!=='intro'&&!!gpu},[bitmap])
  }
}
