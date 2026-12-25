// Run with the preview server and puppeteer-core, like tests/keyhole.cjs.
const assert = require('node:assert/strict')
const puppeteer = require('puppeteer-core')
const { pathToFileURL } = require('node:url')
const { resolve } = require('node:path')
const home = process.env.SUJET_URL || 'http://127.0.0.1:4173/'
const phone = {width:390,height:844,deviceScaleFactor:1,isMobile:true,hasTouch:true}
const wait = ms => new Promise(resolve => setTimeout(resolve,ms))

async function main() {
  const browser = await puppeteer.launch({
    executablePath:process.env.CHROME_BIN || '/usr/bin/chromium',
    args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']
  })
  try {
    const page = await browser.newPage()
    const requests = [], errors = []
    page.on('request', request => { if (!request.url().startsWith('data:')) requests.push(request.url()) })
    page.on('pageerror', e => errors.push(e.message))
    page.on('response', r => {if (r.status()>=400) errors.push(r.url().slice(0,200))})
    const activate = async selector => {
      await Promise.all([page.waitForNavigation(), page.click(selector)])
    }
    const position = () => page.$eval('#position',item => item.valueAsNumber)
    const stop = n => page.waitForFunction(n => document.querySelector('#position').valueAsNumber===n &&
      !document.body.classList.contains('walking') && !document.querySelector('[aria-busy=true]'), {timeout:26000},n)
    const seek = async n => {
      await page.$eval('#position',(item,n) => {
        item.value=n
        item.dispatchEvent(new Event('input'))
      },n)
      await stop(n)
    }
    const start = () => page.waitForSelector('#step',{visible:true})
    const movies = () => requests.filter(url => url.includes('/tour/') && url.endsWith('.mp4'))
    // Measure the panorama's field of view independently of any CSS fade.
    const framing = () => page.$eval('canvas',canvas=>{
      const gl=canvas.getContext('webgl2'), program=gl.getParameter(gl.CURRENT_PROGRAM)
      const read=name=>gl.getUniform(program,gl.getUniformLocation(program,name))
      const [x,y]=read('center'), [w,h]=read('halfView'), [sx,sy]=read('span')
      const radius=Math.atan(w)/sx
      return {left:x-radius,right:x+radius,top:y-h/sy}
    })

    await page.setViewport(phone)
    await page.goto(home + '#guests')
    await page.waitForSelector('.visit',{visible:true})
    assert(!requests.some(url => url.includes('/tour/')))
    await activate('.visit')
    await start()
    assert(await page.$('canvas:not([hidden])'),'Expected a WebGL mesh')
    assert.equal(movies().length,0)
    await page.evaluate(() => {
      window.historyOfFrames=[]
      const slider=document.querySelector('#position')
      new MutationObserver(() => window.historyOfFrames.push(slider.valueAsNumber))
        .observe(slider,{attributes:true,attributeFilter:['style']})
    })
    await page.tap('#step')
    await stop(1106)
    const frames = await page.evaluate(() => historyOfFrames)
    assert(frames.length>45 && frames.every((n,i) => !i || n>=frames[i-1]),'One forward pass')
    assert.equal(movies().length,1)
    assert(await page.$('canvas:not([hidden])'))
    assert(await page.$('[aria-current][data-name=lounge]'))
    console.log('Five stops without cuts in a single playback, ending at frame 1106')
    await page.tap('#panorama')
    await page.waitForSelector('.exploring')
    await wait(340)
    assert((await framing()).top>102/1630, 'Stay below the stepped ceiling in the lounge')
    const screenshot=() => page.screenshot({clip:{x:50,y:200,width:240,height:200}})
    const before=await screenshot()
    await page.touchscreen.touchStart(295,325)
    await page.touchscreen.touchMove(70,325)
    await wait(200)
    await page.touchscreen.touchEnd()
    assert(!Buffer.from(before).equals(Buffer.from(await screenshot())), 'Dragging must change the view')
    await page.tap('#plus')
    await page.waitForSelector('#minus:enabled',{timeout:3000})
    await page.tap('#reset')
    await page.waitForSelector('#minus:disabled',{timeout:3000})
    await page.tap('[data-name=booth]')
    await stop(948)
    assert.equal(movies().length,2)
    assert(await page.$('[aria-current][data-name=booth]'))
    await seek(426)
    for (const [width,height] of [[540,320],[480,300],[600,750],[640,751],[390,844]]) {
      await page.setViewport({...phone,width,height})
      const gap=await page.evaluate(() => {
        const label=document.querySelector('#destination').getBoundingClientRect()
        const pano=document.querySelector('#panorama').getBoundingClientRect()
        return Math.max(pano.top-label.bottom, label.top-pano.bottom)
      })
      assert(gap>=8, 'Panorama covers the play label at '+width+'×'+height)
    }
    await page.tap('#panorama')
    await page.waitForSelector('.exploring')
    await wait(380)
    assert((await framing()).right<1020/2930, 'Start on the piano side')
    await page.touchscreen.touchStart(295,325)
    await page.touchscreen.touchMove(70,325)
    await wait(200)
    await page.touchscreen.touchEnd()
    await wait(480)
    assert((await framing()).left>1450/2930, 'Reach the booth side of the hall')
    await page.tap('#reset')
    await wait(480)
    assert((await framing()).right<1020/2930, 'Return to the piano side after reset')
    await page.tap('#panorama')
    await page.waitForSelector('.exploring',{hidden:true})
    console.log('Panorama label clearance, hall pan and reset passed')
    await page.keyboard.press('ArrowLeft')
    await stop(288)
    assert(await page.$('[aria-current][data-name=piano]'))
    await page.click('#play')
    await page.waitForFunction(() => document.querySelector('#position').valueAsNumber>315)
    await page.click('#play')
    const frozen=await position()
    await wait(320)
    assert.equal(await position(),frozen)
    assert(frozen<540)
    for (const [width,height] of [[320,568],[844,390],[1440,900]]) {
      await page.setViewport({...phone,width,height})
      assert(await page.$$eval('nav a,.tools button,.close,#step,#play,#position', items => items.every(item => {
        const r=item.getBoundingClientRect()
        return r.left>=0 && r.right<=innerWidth && r.top>=0 && r.bottom<=innerHeight
      })))
    }
    await page.evaluate(() => document.querySelector('canvas').getContext('webgl2').getExtension('WEBGL_lose_context').loseContext())
    await page.waitForSelector('video.visible')
    await seek(948)
    await activate('.close')
    assert(page.url().endsWith('#guests'))
    console.log('Touch panorama, zoom, reverse, seek, keyboard, pause, resize and context loss passed')

    await page.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'reduce'}])
    requests.length=0
    await page.goto(pathToFileURL(resolve('docs/tour/index.html')).href)
    await start()
    await page.click('[data-name=piano]')
    await stop(288)
    assert(await page.$('#photo:not([hidden])'))
    assert.equal(movies().length,0)
    assert.deepEqual(errors,[])
    console.log('Reduced motion and local file fallback passed')
  } finally { await browser.close() }
}
main().catch(e=>{ console.error(e);process.exitCode=1 })
