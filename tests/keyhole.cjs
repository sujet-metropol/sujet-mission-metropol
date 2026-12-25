// Run with the local docs server. Pass "hero" to exercise only the opening.
const assert = require('node:assert/strict')
const puppeteer = require('puppeteer-core')
const { pathToFileURL } = require('node:url')
const url = process.env.SUJET_URL || 'http://127.0.0.1:4173/'
const wait = ms => new Promise(resolve => setTimeout(resolve, ms))

// The GPU can expose a pixel of cream paper when the portrait moves
// between pixels. Sample the join after the title docks.
async function checkSilk(page){
  await page.setViewport({width:1440,height:900})
  const clip=await page.evaluate(async()=>{
    scrollTo(0,innerHeight*.52)
    const root=document.querySelector('#premiere')
    for(const a of root.getAnimations({subtree:true})){
      a.pause()
      a.currentTime=4830
    }
    await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))
    const left=root.querySelector('.mask').getBoundingClientRect().left
    return {x:Math.floor(left)-6,y:scrollY+660,width:13,height:145}
  })
  const sample=async (clip,horizontal=false)=>page.evaluate(async (src,horizontal)=>{
    const img=new Image()
    img.src='data:image/png;base64,'+src
    await img.decode()
    const canvas=document.createElement('canvas')
    canvas.width=img.width
    canvas.height=img.height
    const ctx=canvas.getContext('2d')
    ctx.drawImage(img,0,0)
    const {width,height,data}=ctx.getImageData(0,0,img.width,img.height)
    const red=new Float64Array(horizontal?height:width)
    for(let i=0;i<width*height;i++){
      if(horizontal)red[Math.floor(i/width)]+=data[4*i]/width
      else red[i%width]+=data[4*i]/height
    }
    return Array.from(red)
  },await page.screenshot({clip,encoding:'base64'}),horizontal)
  const columns=await sample(clip)
  const spike=Math.max(...columns.slice(1,-1).map((v,i)=>v-(columns[i]+columns[i+2])/2))
  assert(spike<4,'Bright vertical seam across the silk, red channel spike '+spike.toFixed(1))

  // At maximum zoom the moving print extends below its sticky window.
  // Compare whole periods of the four-pixel grain on either side of the join.
  const edge=await page.evaluate(async()=>{
    scrollTo(0,innerHeight*.94)
    for(const a of document.querySelector('#premiere').getAnimations({subtree:true}))a.currentTime=5500
    await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))
    return Math.round(document.querySelector('#sujet').getBoundingClientRect().top+scrollY)
  })
  const rows=await sample({x:1250,y:edge-4,width:165,height:8},true)
  const mean=values=>values.reduce((a,b)=>a+b)/values.length
  const step=Math.abs(mean(rows.slice(0,4))-mean(rows.slice(4)))
  assert(step<3,'Portrait cut off above the story, red channel step '+step.toFixed(1))
}

async function hero(page) {
  await page.goto(url + '#premiere')
  await page.evaluate(() => document.fonts.ready)
  const copy = await page.$eval('#premiere', e => e.textContent.trim().replace(/\s+/g,' '))
  assert.equal(copy, 'Светская роскошь')
  const sharedSeal = await page.evaluate(()=>{
    const crest = document.querySelector('#gold').src
    const footer = document.querySelector('.reel-pupil image').getAttribute('href')
    return crest.endsWith('/absinthe-crest.webp') && new URL(footer,document.baseURI).href===crest &&
      ['::before','::after'].every(side=>getComputedStyle(document.querySelector('.seal-disc'),side).backgroundImage.includes(crest))
  })
  assert(sharedSeal, 'Both faces and both eyes must share the Absinthe crest')
  const spin = await page.evaluate(() => {
    const parts = [...document.querySelectorAll('.seal > span')]
    const turns = parts.map(el=>el.getAnimations()[0])
    const running = turns.every(a=>a.playState==='running')
    const period = turns[0].effect.getTiming().duration
    const sample = t=>{
      for (const a of turns) a.currentTime=t*period
      return parts.map(el=>{
        const style=getComputedStyle(el)
        const m=new DOMMatrixReadOnly(style.transform)
        return {pivot:style.transformOrigin, sin:m.m31, cos:m.m11, up:m.m22}
      })
    }
    return {running,turn:sample(.2),edge:sample(.5),back:sample(1)}
  })
  const [rim,disc] = spin.turn
  assert(spin.running && rim.sin>0 && disc.sin<0, 'Rim and full disc should counter-rotate around Y')
  assert.equal(rim.pivot,disc.pivot)
  assert.equal(rim.up,1)
  assert.equal(disc.up,1)
  assert(Math.abs(spin.edge[1].cos)<.01 && spin.edge[0].cos<-.99, 'The ring stays open when the disc turns edge-on')
  assert(spin.back[0].cos>.99 && spin.back[1].cos<-.99)
  for (const [width, height] of [[390,844],[320,568],[574,582],[844,390],[1440,900],[768,1024]]) {
    await page.setViewport({width,height})
    const poses = await page.evaluate(async () => {
      const area = document.querySelector('#premiere')
      const frame = area.querySelector('.masthead')
      const span = area.offsetHeight - frame.offsetHeight
      const poses = []
      for (const t of [0,.5,1,0]) {
        scrollTo(0,span*t)
        await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))
        const bounds = sel => document.querySelector(sel).getBoundingClientRect().toJSON()
        poses.push({logo:bounds('#brand'), copy:bounds('h1'), top:bounds('.masthead').top,
          docked:document.querySelector('#brand').classList.contains('docked')})
      }
      return poses
    })
    const [first,mid,last,back] = poses
    assert(!first.docked && !mid.docked && last.docked && !back.docked)
    assert(first.logo.width > 1.65*last.logo.width && first.logo.width>mid.logo.width && mid.logo.width>last.logo.width)
    assert(first.logo.left>0 && first.logo.x+first.logo.width/2 < .46*width)
    assert(first.copy.left>=0 && first.copy.right<=width && first.copy.bottom<height)
    assert(first.copy.top>first.logo.bottom-5)
    assert(Math.abs(last.top)<1 && Math.abs(last.logo.left-Math.max(22,.068*width))<2)
    assert(Math.abs(last.logo.width-(height<=600?Math.max(43,.11*height):Math.max(66,Math.min(117,.108*height))))<1)
    assert(Math.abs(back.logo.width-first.logo.width)<1)
    const print = await page.evaluate(() => {
      const art = document.querySelector('#premiere .mask')
      const title = document.querySelector('#ending b')
      const text = getComputedStyle(title)
      const box = title.getBoundingClientRect()
      return {
        mask: getComputedStyle(art).maskImage,
        tracking: parseFloat(text.letterSpacing) || 0,
        clearance: parseFloat(text.marginTop) / parseFloat(text.fontSize),
        fits: box.left >= 0 && box.right <= innerWidth
      }
    })
    assert.equal(print.mask,'none','WebKit must not mask the hand separately from the face')
    assert(print.fits && print.tracking >= 0 && print.clearance >= .08,
      'Keep Е and Т separate and the script clear of МЕТРОПОЛЕ at '+width+'×'+height)
  }
  await checkSilk(page)
  console.log('Brand handoff, reverse scroll, portrait edges, story blend and invitation typography passed')
}

// Hang a story font for the whole visit, then stop returning worker frames
// after the blink. Neither should strand the guest behind the opening.
async function checkLoading(browser){
  const page=await browser.newPage()
  const errors=[]
  page.on('pageerror',err=>errors.push(err.message))
  await page.setViewport({width:390,height:844,isMobile:true,hasTouch:true})
  await page.setCacheEnabled(false)
  await page.setRequestInterception(true)
  let font
  page.on('request',req=>{
    if(req.url().endsWith('/brygada-latin.woff2'))font=req
    else req.continue()
  })
  await page.evaluateOnNewDocument(()=>{
    const get=HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext=function(kind,...args){
      if(this.id==='screen'&&kind==='webgl2')return null
      return get.call(this,kind,...args)
    }
    const post=Worker.prototype.postMessage
    Worker.prototype.postMessage=function(data,...args){
      if(data.id==='intro'&&data.frame?.s>3.1){window.stalled=true;return}
      post.call(this,data,...args)
    }
  })
  await page.goto(url,{waitUntil:'domcontentloaded'})
  await page.waitForFunction('ready && live && elapsed > 0',{timeout:8000})
  assert(font,'The story font should still be pending')
  const swipe=async()=>{
    await page.touchscreen.touchStart(65,690)
    for(let i=1;i<=8;i++)await page.touchscreen.touchMove(65,690-i*17)
    await page.touchscreen.touchEnd()
  }
  await swipe()
  await page.mouse.wheel({deltaY:180})
  await page.keyboard.press('PageDown')
  await page.waitForFunction('window.stalled',{timeout:8000})
  assert(await page.evaluate(()=>live&&scrollY===0),'Keep the poster aligned during the opening')
  await page.waitForFunction('!live',{timeout:8000})
  assert(await page.evaluate(()=>!worker&&!failed&&elapsed>=finishAt&&!brand.inert&&
    !main.hasAttribute('aria-hidden')&&document.fonts.status==='loading'))
  await font.continue()
  await swipe()
  await page.waitForFunction('scrollY > 50')
  assert.deepEqual(errors,[])
  await page.close()
  console.log('Delayed story font, stalled renderer, input lock and scroll recovery passed')
}

async function checkKey(page){
  await page.setViewport({width:390,height:844,isMobile:true,hasTouch:true})
  await page.goto(url+'#clef')
  await page.waitForSelector('.swing:enabled')
  await page.waitForFunction('ready && !live')
  await page.$eval('#clef',e=>e.scrollIntoView({block:'center'}))
  const key='.night-key .swing'
  const pressed=()=>page.$eval(key,e=>e.getAttribute('aria-pressed'))
  const tilt=()=>page.$eval(key,e=>{
    const transform=getComputedStyle(e).transform
    return transform==='none'?0:new DOMMatrixReadOnly(transform).b
  })
  const {x,y}=await page.$eval('.night-key',e=>{
    const r=e.getBoundingClientRect()
    return {x:Math.round(r.left+r.width*.43),y:Math.round(r.top+r.height*.6)}
  })
  const touch=page.touchscreen
  await touch.tap(x,y)
  assert.equal(await pressed(),'true')
  await page.waitForFunction(()=>new DOMMatrixReadOnly(getComputedStyle(document.querySelector('.brass')).transform).m11 < -.99)
  const pivots=await page.$$eval('.brass,.fob.reverse',els=>els.map(el=>getComputedStyle(el).transformOrigin))
  assert.equal(pivots[0],pivots[1],'The tag must stay attached to the ring on both sides')
  const top=await page.evaluate(()=>scrollY)
  await touch.touchStart(x,y)
  for(let dx=10;dx<=90;dx+=10)await touch.touchMove(x+dx,y-4)
  assert(await tilt()<-.25,'Tag should follow the finger')
  await touch.touchEnd()
  assert.equal(await pressed(),'true','A drag must not flip the plate')
  await page.waitForFunction(()=>new DOMMatrixReadOnly(getComputedStyle(document.querySelector('.swing')).transform).b>.04)
  assert.equal(await page.evaluate(()=>scrollY),top)
  await page.mouse.move(x,y)
  await page.mouse.down()
  await page.mouse.move(x-100,y,{steps:6})
  assert(await tilt()>.25,'Re-grab while swinging')
  await page.mouse.up()
  assert.equal(await pressed(),'true')
  await page.focus(key)
  await page.keyboard.press('Space')
  assert.equal(await pressed(),'false')
  await touch.touchStart(x,y)
  for(let dy=10;dy<=110;dy+=10)await touch.touchMove(x,y-dy)
  await touch.touchEnd()
  await page.waitForFunction(top=>scrollY>top+40,{},top)
  assert.equal(await pressed(),'false','Vertical touch must scroll past the key')
  await page.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'reduce'}])
  await page.waitForFunction('!playing')
  await page.$eval('#clef',e=>e.scrollIntoView({block:'center'}))
  await page.click(key)
  assert.equal(await pressed(),'true')
  assert.equal(await page.$eval('.reverse',e=>getComputedStyle(e).visibility),'visible')
  assert.equal(await tilt(),0)
  await page.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'no-preference'}])
  // The next hash jump reuses this document. Let the motion preference
  // change reach the deck before checking its opening state.
  await page.waitForFunction('playing')
  console.log('Tag flip, pendulum release, re-grab, vertical scroll, keyboard and reduced motion passed')
}

async function checkDeck(page){
  const phone={width:390,height:844,deviceScaleFactor:1,isMobile:true,hasTouch:true}
  await page.setViewport(phone)
  await page.goto(url+'#artists')
  assert(await page.$('.playbill'),'The cat must introduce the cast')
  await page.waitForFunction('ready && !live && inView')
  const go = n=>page.evaluate(n=>{
    const start=document.querySelector('.artist-run').getBoundingClientRect().top+scrollY
    scrollTo(0,start+innerHeight*n)
  },n)
  const see = async i=>{
    await page.waitForFunction(i=>{
      const face=document.querySelector('.act:not([hidden]) .card')
      return reveal===1 && !flight && index===i && face && document.querySelectorAll('.act:not([hidden])').length===1 &&
        face.getBoundingClientRect().top>=0 && face.getBoundingClientRect().bottom<=innerHeight &&
        getComputedStyle(document.querySelector('.playbill')).visibility==='hidden'
    },{timeout:4000},i)
    assert.equal(await page.$eval('.number b',el=>el.textContent),String(i+1).padStart(2,'0'))
    assert(await page.$eval('#cast-title',el=>{
      const box=el.getBoundingClientRect()
      return getComputedStyle(el).opacity==='1' && box.top>=0 && box.left>=0 && box.right<=innerWidth &&
        box.bottom<document.querySelector('.act:not([hidden]) .card').getBoundingClientRect().top
    }),'Line Up must sit above the portrait')
  }
  const cover = async () => {
    await page.waitForFunction(()=>getComputedStyle(document.querySelector('.playbill')).visibility==='visible' &&
      getComputedStyle(document.querySelector('.playbill')).opacity==='1')
    const bounds=await page.$eval('.playbill',el=>el.getBoundingClientRect().toJSON())
    assert(bounds.top>=-1 && bounds.bottom<=phone.height+1 && bounds.left>=-1 && bounds.right<=phone.width+1)
    return bounds.width
  }
  const full=await cover()
  await page.waitForSelector('.cat-scene.loaded')
  // Sample the travel between keyframes. A bad SVG pivot can look correct
  // at full closure while the lids cross the forehead on the way there.
  const blink=await page.$eval('.cat-head',head=>{
    const lids=head.querySelector('.cat-blink')
    const wink=lids.getAnimations()[0]
    const time=wink.currentTime
    const samples=[]
    wink.pause()
    for(const t of [18.6,19,19.1,20,21,65,67,69]){
      wink.currentTime=wink.effect.getTiming().duration*t/100
      const line=lids.lastElementChild
      const box=line.getBBox()
      const toPrint=head.getScreenCTM().inverse().multiply(line.getScreenCTM())
      const point=new DOMPoint(box.x+box.width/2,box.y+box.height/2).matrixTransform(toPrint)
      samples.push(point.y)
    }
    wink.currentTime=time
    wink.play()
    return samples
  })
  assert(blink.every(y=>y>438 && y<469),'Blink must stay at eye level in the original print')
  assert(Math.max(...blink)-Math.min(...blink)>2,'The eyelids should close and reopen')
  assert.equal(await page.$eval('#cast-title [lang=en]',el=>el.textContent),'Line Up')
  assert.equal(await page.$eval('#cast-title',el=>getComputedStyle(el).opacity),'0')
  // The cover, four deck sheets and every cloned reverse share the corrected credit.
  const backPrint=await page.$$eval('.artist-run .back, .playbill',els=>els.map(el=>
    [getComputedStyle(el,'::before').backgroundImage,getComputedStyle(el,'::after').backgroundImage]))
  assert.equal(backPrint.length,1+4+8)
  const [print,logo]=backPrint[0]
  assert(print.includes('metropol-cat.jpg')&&logo.includes('absinthe-crest.webp'))
  assert.equal(await page.$eval('.act.liona .caption h3',el=>el.textContent),'Лиона Филь')
  assert(decodeURIComponent(print).includes('<title>ЛИОНА</title>'),'The print must include the corrected first name')
  for(const pair of backPrint)assert.deepEqual(pair,[print,logo])
  const motion=()=>page.$$eval('.cat-head,.red-trace',els=>els.map(el=>{
    const css=getComputedStyle(el)
    return [css.transform,css.strokeDashoffset]
  }))
  const initial=await motion()
  await wait(340)
  const moved=await motion()
  assert(initial.length>=2)
  initial.forEach((v,i)=>assert.notDeepEqual(v,moved[i]))
  await go(.65)
  await wait(130)
  assert((await cover())<full*.85,'Print shrinks into the stack')
  await go(1.14)
  await page.waitForFunction(()=>reveal>.32 && reveal<.78)
  assert(await page.evaluate(()=>{
    // A mobile toolbar can change the viewport without resizing the deck.
    dispatchEvent(new Event('resize'))
    const heading=document.querySelector('#cast-title')
    const alpha=Number(getComputedStyle(heading).opacity)
    return alpha>0 && alpha<1 && new DOMMatrixReadOnly(getComputedStyle(heading).transform).m42>0
  }),'The first flip and the rising title should survive a toolbar resize')
  await go(.65)
  await page.waitForFunction(()=>reveal===0 && getComputedStyle(document.querySelector('#cast-title')).opacity==='0')
  for(let i=0;i<8;i++){await go(1.14+i*.7);await see(i)}
  await go(1.14+4*.7)
  await see(4)
  await go(1.14+3*.7)
  await wait(120)
  await go(1.14+4*.7)
  await see(4)
  await page.keyboard.press('ArrowRight')
  await see(5)
  const cdp=await page.createCDPSession()
  for(let i=0;i<=6;i++){
    await cdp.send('Input.dispatchTouchEvent',{type:i?'touchMove':'touchStart',touchPoints:[{x:100+i*30,y:410}]})
    await wait(22)
  }
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
  await see(4)
  await page.setViewport({...phone,width:844,height:390,isLandscape:true})
  await wait(350)
  await see(4)
  await page.setViewport(phone)
  await wait(350)
  await see(4)
  // A replay discards the old deck position, even across a rotation.
  await page.keyboard.press('r')
  await page.waitForFunction('live')
  await page.setViewport({...phone,width:844,height:390,isLandscape:true})
  await page.keyboard.press('Escape')
  await page.waitForFunction('!live')
  await wait(280)
  assert.equal(await page.evaluate(()=>scrollY),0,'Replay must finish on the opening')
  assert(await page.$eval('#brand',e=>e.getBoundingClientRect().width>160))
  await page.setViewport(phone)
  await go(0)
  await wait(850)
  await cover()
  await go(1.14+6*.7)
  await see(6)
  await page.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'reduce'}])
  await page.waitForFunction('!playing')
  await wait(200)
  assert(await page.$eval('.act:not([hidden]) .card',el=>{
    const r=el.getBoundingClientRect()
    return r.top>=0 && r.bottom<=innerHeight
  }), 'Changing motion preference should leave the performer in view')
  assert.equal(await page.evaluate(()=>index),6)
  await page.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'no-preference'}])
  await page.waitForFunction('playing')
  await wait(200)
  await see(6)
  await page.$eval('#guests',el=>el.scrollIntoView())
  await wait(160)
  assert(await page.$eval('.goodnight',el=>el.getBoundingClientRect().bottom<=innerHeight+1))
  await page.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'reduce'}])
  await page.goto(pathToFileURL(require('node:path').resolve('docs/index.html')).href+'#artists')
  await page.waitForFunction('!playing && !live')
  assert(await page.$eval('.artist-run',el=>el.offsetHeight<innerHeight*2.2))
  assert.equal(await page.$$eval('.playbill *',els=>els.flatMap(e=>e.getAnimations()).length),0)
  assert(await page.$eval('#cast-title',el=>getComputedStyle(el).opacity==='1' && !el.getAnimations().length))
  await page.$eval('.deal-controls',e=>e.scrollIntoView({block:'center'}))
  await page.click('[data-deal="1"]')
  assert.equal(await page.evaluate(()=>index),1)
  console.log('Poster, all eight stops, reversal, keys, swipe, rotation, footer and file fallback passed')
}

async function main(){
  // Use the same hardware compositor as tests/mobile.cjs on Linux.
  const args=process.env.SUJET_GPU==='vulkan' ? ['--enable-gpu','--ignore-gpu-blocklist',
    '--use-gl=angle','--use-angle=vulkan','--enable-gpu-compositing','--ozone-platform=headless'] : []
  const browser=await puppeteer.launch({executablePath:process.env.CHROME_BIN || '/usr/bin/chromium',args})
  try{
    const page=await browser.newPage()
    const errors=[]
    page.on('pageerror', e=>errors.push(e.message))
    page.on('response', r=>{if(r.status()>=400)errors.push(r.url())})
    await hero(page)
    if(process.argv[2]!=='hero'){
      await checkKey(page)
      await checkDeck(page)
      await checkLoading(browser)
    }
    assert.deepEqual(errors,[])
  }finally{await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1})
