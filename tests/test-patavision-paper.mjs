// Real local works plus isolated cross-origin frames for the two itch.io boundaries.
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
const {chromium}=createRequire(import.meta.url)('playwright')
const root=new URL(process.argv[2])
assert(['localhost','127.0.0.1'].includes(root.hostname))
const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH})
try{
 for(const [width,height,lang] of [[390,844,'ja'],[844,390,'en']]){
  const page=await b.newPage({viewport:{width,height},isMobile:true,hasTouch:true,locale:lang,reducedMotion:'reduce',serviceWorkers:'block'})
  page.setDefaultTimeout(30000)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('dialog',d=>d.accept())
  await page.route('**/*',r=>{
   const url=new URL(r.request().url())
   if(url.origin===root.origin)return r.continue()
   if(url.hostname==='itch.io')return r.fulfill({contentType:'text/html',body:'<body style="margin:0"><canvas></canvas>'})
   return r.abort()
  })
  await page.goto(new URL('?place=leisure_catalog&lang='+lang,root).href)
  const f=await (await page.locator('dialog[data-patavision] iframe:visible').elementHandle()).contentFrame()
  const card=n=>f.waitForFunction(n=>!playing&&!opening&&!fold&&location.hash==='#terminal'&&parseInt(document.querySelector('#selected').textContent)===n&&!document.querySelector('#go').disabled,n)
  for(let n=1;n<=15;n++){
   if(n>1)await f.locator('#dial').press('ArrowRight')
   await card(n)
   await f.locator('#go').tap()
   await f.locator('#player.live').waitFor()
   const game=await (await f.locator('#slot iframe').elementHandle()).contentFrame()
   const areas=await f.evaluate(()=>{
    const a={}
    for(const el of document.querySelectorAll('[data-edge]')){
     const {x,y,width:w,height:h}=el.getBoundingClientRect()
     a[el.dataset.edge]=[x+w/2,y+h/2]
    }
    return a
   })
   assert.deepEqual(Object.keys(areas),['top','left','right'])
   const probes=[[width/2,areas.top[1]*2+14],[areas.left[0]*2+14,height/2],[width-2*(width-areas.right[0])-14,height/2]]
   assert(await f.evaluate(ps=>ps.every(([x,y])=>document.elementFromPoint(x,y)===playing.frame)&&slot.clientHeight===innerHeight&&!document.querySelector('#returnHint,[data-caption]'),probes))
   await game.evaluate(()=>{
    window.probeHits=0
    window.addEventListener('pointerdown',()=>window.probeHits++,true)
   })
   for(const pt of probes)await page.touchscreen.tap(...pt)
   assert.equal(await game.evaluate(()=>window.probeHits),3,'game contacts '+n)
   for(const [edge,pt] of Object.entries(areas)){
    await page.touchscreen.tap(...pt)
    await f.waitForFunction(edge=>fold?.edge===edge&&fold.armed&&fold.p>.6,edge)
    if(edge==='right'){
     await page.touchscreen.tap(...pt)
     await card(n)
    }else{
     await f.locator('body').press('Escape')
     await f.waitForFunction(()=>!fold&&playing?.shown)
    }
   }
   console.log('PASS',width,n,'three edges, game contacts, resume and same card')
  }
  assert.deepEqual(errors,[])
  await page.close()
 }
}finally{await b.close()}
