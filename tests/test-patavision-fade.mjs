// Run with the local staging root. Inspect the first modal layout and the
// actual animation samples independently of network and runner speed.
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
const {chromium}=createRequire(import.meta.url)('playwright')
const base=new URL(process.argv[2])
assert(['localhost','127.0.0.1','[::1]'].includes(base.hostname))
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH})
async function check(lang){
 const reduced=lang==='en'
 const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,
  serviceWorkers:'block',locale:lang,reducedMotion:reduced?'reduce':'no-preference'})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 let release
 const held=new Promise(resolve=>{release=resolve})
 await page.route('**/*',async route=>{
  const url=new URL(route.request().url())
  if(url.origin!==base.origin)return route.abort()
  if(url.pathname.endsWith('/patavision-20/index.html'))await held
  return route.continue()
 })
 try{
  await page.goto(new URL('?place=leisure_center_map&lang='+lang,base).href,{waitUntil:'domcontentloaded'})
  await page.waitForFunction(()=>window.YUMANIWA_ARRIVAL_READY&&document.body.dataset.art&&currentScene==='leisure_center_map'&&canControlTownPlayer())
  const point=await page.evaluate(()=>{
   const obs=new MutationObserver(()=>{
    const panel=document.querySelector('dialog[data-patavision][open]')
    if(!panel)return
    const sign=panel.querySelector('[data-pv-wait] [role=status]')
    const frame=panel.querySelector('iframe')
    if(!window.initial){
     window.initial={message:sign.textContent,shown:!!sign.getClientRects().length,
      actions:panel.querySelectorAll('button:not([hidden])').length,
      blocked:frame.inert&&getComputedStyle(frame).visibility==='hidden'}
    }
    if(sign||frame.inert)return
    obs.disconnect()
    const fade=frame.getAnimations().find(a=>a.animationName==='pv-cabinet-enter')
    window.entry={opacity:getComputedStyle(frame).opacity,animated:!!fade}
    if(fade){
     fade.pause()
     window.entry.duration=fade.effect.getTiming().duration
     window.entry.samples=[0,180,360].map(t=>{
      fade.currentTime=t
      return Number(getComputedStyle(frame).opacity)
     })
     fade.finish()
    }
   })
   obs.observe(document.body,{childList:true,attributes:true,subtree:true})
   const box=canvas.getBoundingClientRect(),cam=getCamera()
   const t=activeTownSceneDef.props.find(o=>o.id==='leisure_catalog_terminal')
   return [box.left+((t.x+t.w/2)*TILE_SIZE-cam.cameraX)*box.width/cam.viewW,
    box.top+((t.y+t.h/2)*TILE_SIZE-cam.cameraY)*box.height/cam.viewH]
  })
  await page.touchscreen.tap(...point)
  await page.waitForFunction(()=>window.initial)
  const first=await page.evaluate(()=>window.initial)
  assert(first.shown&&first.blocked)
  assert.equal(first.actions,0)
  assert.match(first.message,reduced?/Loading Patavision/:/パタビジョンを読み込み中/)
  if(reduced)await page.locator('[data-pv-return]').waitFor()
  release()
  await page.waitForFunction(()=>window.entry)
  const entry=await page.evaluate(()=>window.entry)
  if(reduced)assert.deepEqual(entry,{animated:false,opacity:'1'})
  else{
   assert.equal(entry.duration,360)
   const [a,b,c]=entry.samples
   assert(a===0&&b>0&&b<1&&c===1)
  }
  assert.equal(await page.locator('[data-pv-wait]').count(),0)
  assert.deepEqual(errors,[])
  console.log('PASS immediate sign and reveal',lang,entry)
 }finally{release();await page.close()}
}
try{await check('ja');await check('en')}finally{await browser.close()}
