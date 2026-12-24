// Run with the local docs server. Pass "hero" to exercise only the opening.
const assert = require('node:assert/strict')
const puppeteer = require('puppeteer-core')
const { pathToFileURL } = require('node:url')
const url = process.env.SUJET_URL || 'http://127.0.0.1:4173/'
const wait = ms => new Promise(resolve => setTimeout(resolve, ms))

async function hero(page) {
  await page.goto(url + '#premiere')
  await page.evaluate(() => document.fonts.ready)
  const copy = await page.$eval('#premiere', e => e.textContent.trim().replace(/\s+/g,' '))
  assert.equal(copy, 'Светская роскошь')
  for (const [width, height] of [[390,844],[320,568],[844,390],[1440,900],[768,1024]]) {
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
        poses.push({logo:bounds('#brand'), copy:bounds('h1'), top:bounds('.masthead').top})
      }
      return poses
    })
    const [first,mid,last,back] = poses
    assert(first.logo.width > 1.65*last.logo.width && first.logo.width>mid.logo.width && mid.logo.width>last.logo.width)
    assert(first.logo.left>0 && first.logo.x+first.logo.width/2 < .46*width)
    assert(first.copy.left>=0 && first.copy.right<=width && first.copy.bottom<height)
    assert(first.copy.top>first.logo.bottom-5)
    assert(Math.abs(last.top)<1 && Math.abs(last.logo.left-Math.max(22,.068*width))<2)
    assert(Math.abs(last.logo.width-(height<=600?Math.max(43,.11*height):Math.max(66,Math.min(117,.108*height))))<1)
    assert(Math.abs(back.logo.width-first.logo.width)<1)
  }
  console.log('Brand handoff and reverse scroll passed in five sizes')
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
      return !flight && index===i && face && document.querySelectorAll('.act:not([hidden])').length===1 &&
        face.getBoundingClientRect().top>=0 && face.getBoundingClientRect().bottom<=innerHeight &&
        getComputedStyle(document.querySelector('.playbill')).visibility==='hidden'
    },{timeout:4000},i)
    assert.equal(await page.$eval('.number b',el=>el.textContent),String(i+1).padStart(2,'0'))
  }
  const cover = async () => {
    await page.waitForFunction(()=>getComputedStyle(document.querySelector('.playbill')).visibility==='visible' &&
      getComputedStyle(document.querySelector('.playbill')).opacity==='1')
    const bounds=await page.$eval('.playbill',el=>el.getBoundingClientRect().toJSON())
    assert(bounds.top>=-1 && bounds.bottom<=phone.height+1 && bounds.left>=-1 && bounds.right<=phone.width+1)
    return bounds.width
  }
  const full=await cover()
  const backPrint=await page.$$eval('.deck .back, .playbill',els=>els.map(el=>
    [getComputedStyle(el,'::before').backgroundImage,getComputedStyle(el,'::after').backgroundImage]))
  assert.equal(backPrint.length,5)
  for(const [print,logo] of backPrint)assert(print.includes('metropol-cat.jpg')&&logo.includes('crest.webp'))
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
  await page.$eval('.deal-controls',e=>e.scrollIntoView({block:'center'}))
  await page.click('[data-deal="1"]')
  assert.equal(await page.evaluate(()=>index),1)
  console.log('Poster, all eight stops, reversal, keys, swipe, rotation, footer and file fallback passed')
}

async function main(){
  const browser=await puppeteer.launch({executablePath:process.env.CHROME_BIN || '/usr/bin/chromium'})
  try{
    const page=await browser.newPage()
    const errors=[]
    page.on('pageerror', e=>errors.push(e.message))
    page.on('response', r=>{if(r.status()>=400)errors.push(r.url())})
    await hero(page)
    if(process.argv[2]!=='hero')await checkDeck(page)
    assert.deepEqual(errors,[])
  }finally{await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1})
