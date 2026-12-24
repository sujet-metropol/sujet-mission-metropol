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
  assert.equal(copy, 'Светская Роскош')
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

async function main(){
  const browser=await puppeteer.launch({executablePath:process.env.CHROME_BIN || '/usr/bin/chromium'})
  try{
    const page=await browser.newPage()
    const errors=[]
    page.on('pageerror', e=>errors.push(e.message))
    page.on('response', r=>{if(r.status()>=400)errors.push(r.url())})
    await hero(page)
    assert.deepEqual(errors,[])
  }finally{await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1})
