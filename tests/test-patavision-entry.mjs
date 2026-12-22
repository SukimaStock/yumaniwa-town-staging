// node tests/test-patavision-entry.mjs http://127.0.0.1:8000/
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
const {chromium}=createRequire(import.meta.url)('playwright')
const root=new URL(process.argv[2])
assert(['localhost','127.0.0.1','[::1]'].includes(root.hostname))
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH})
async function check(part,lang,delay){
 const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,
  serviceWorkers:'block',locale:lang,reducedMotion:lang==='en'?'reduce':'no-preference'})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 let release,requests=0
 const pending=new Promise(resolve=>{release=resolve})
 await page.route('**/*',async r=>{
  const url=new URL(r.request().url())
  if(url.origin!==root.origin)return r.abort()
  if(url.pathname.endsWith('/'+part)){
   requests++
   await pending
  }
  return r.continue()
 })
 await page.addInitScript(()=>{
  if(window===top){
   window.events=[]
   window.addEventListener('message',e=>{
    if(e.origin!==location.origin||e.data!=='pv20:ready')return
    const doc=e.source.document
    events.push({card:doc.querySelector('#selected').textContent,tube:doc.querySelector('#tubeText').textContent,
     enabled:!doc.querySelector('#go').disabled&&!doc.querySelector('#stage').inert,
     painted:e.source.painted})
   })
  }else if(location.pathname.includes('/patavision-20/')){
   const draw=CanvasRenderingContext2D.prototype.drawImage
   CanvasRenderingContext2D.prototype.drawImage=function(...args){
    const result=draw.apply(this,args)
    if(this.canvas.isConnected&&this.canvas.id!=='paper')window.painted=true
    return result
   }
  }
 })
 try{
  await page.goto(new URL('?place=leisure_center_map&lang='+lang,root).href,{waitUntil:'domcontentloaded'})
  await page.waitForFunction(()=>window.YUMANIWA_ARRIVAL_READY&&document.body.dataset.art&&currentScene==='leisure_center_map'&&canControlTownPlayer())
  if(delay)await page.waitForTimeout(delay)
  const point=await page.evaluate(()=>{
   const box=canvas.getBoundingClientRect(),cam=getCamera()
   const t=activeTownSceneDef.props.find(o=>o.id==='leisure_catalog_terminal')
   return [box.left+((t.x+t.w/2)*TILE_SIZE-cam.cameraX)*box.width/cam.viewW,
    box.top+((t.y+t.h/2)*TILE_SIZE-cam.cameraY)*box.height/cam.viewH]
  })
  await page.touchscreen.tap(...point)
  const frame=page.locator('dialog[data-patavision] iframe')
  await page.locator('[data-pv-wait]').waitFor()
  await page.waitForFunction(()=>document.querySelector('dialog[data-patavision] iframe')?.contentDocument?.getElementById('machine'))
  assert(await frame.evaluate(el=>el.inert&&getComputedStyle(el).visibility==='hidden'))
  assert.deepEqual(await page.evaluate(()=>events),[])
  if(part==='part6.png')assert.equal(requests,1,'one shared in-flight image')
  release()
  await frame.waitFor()
  await page.waitForFunction(()=>events.length)
  const events=await page.evaluate(()=>window.events)
  assert.equal(events.length,1)
  const first=events[0]
  assert(first.enabled&&first.painted)
  assert.match(first.card,/^\d{3}\s+\S/)
  assert(first.tube.startsWith(first.card.slice(0,3)))
  assert.deepEqual(errors,[])
  console.log('PASS',lang,part,first.card,'draw before ready')
 }finally{release();await page.close()}
}
try{
 await check('part6.png','ja',0)
 await check('part3.png','en',0)
 await check('part1.webp','ja',3500)
}finally{await browser.close()}
