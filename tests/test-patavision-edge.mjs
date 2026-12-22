// Pass the local town root. No requests leave the test server.
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
const {chromium}=createRequire(import.meta.url)('playwright')
const root=new URL(process.argv[2])
assert(['localhost','127.0.0.1'].includes(root.hostname))
const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH})
try{
 for(const [lang,width,height] of [['ja',390,844],['en',844,390]]){
  const p=await b.newPage({viewport:{width,height},isMobile:true,hasTouch:true,locale:lang,reducedMotion:lang==='en'?'reduce':'no-preference'})
  p.setDefaultTimeout(35000)
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  await p.route('**/*',r=>new URL(r.request().url()).origin===root.origin?r.continue():r.abort())
  await p.goto(new URL('?place=leisure_catalog&lang='+lang,root).href)
  const terminal=p.locator('dialog[data-patavision] iframe:visible')
  const f=await (await terminal.elementHandle()).contentFrame()
  const card=()=>f.waitForFunction(()=>!playing&&!opening&&!fold&&location.hash==='#terminal'&&parseInt(document.querySelector('#selected').textContent)===1&&!document.querySelector('#go').disabled)
  const tap=(x,y=10)=>p.touchscreen.tap(x,y)
  const open=async()=>{
   await card()
   await f.locator('#go').tap()
   await f.locator('#player.live').waitFor()
   assert.match(await f.locator('[data-edge=top]').getAttribute('data-caption'),lang==='en'?/top edge twice/:/上端を2回/)
   assert(await f.evaluate(()=>{
    const box=handle.getBoundingClientRect()
    return box.width===innerWidth&&box.height>=22&&box.bottom===slot.getBoundingClientRect().top&&
     [8,innerWidth/2,innerWidth-8].every(x=>document.elementFromPoint(x,box.bottom-2)===handle&&document.elementFromPoint(x,box.bottom+2)===playing.frame)
   }))
  }
  await open()
  await tap(12)
  await tap(width-12)
  await card()
  await open()
  // A game veto must keep its live frame and allow retry.
  await f.evaluate(()=>{playing.frame.contentWindow.townWindowAdapter={beforeClose:async()=>false}})
  p.once('dialog',d=>d.accept())
  await tap(width/2);await f.waitForFunction(()=>fold?.armed)
  await tap(width/2,84)
  await f.waitForFunction(()=>!!playing?.shown&&!playing.busy&&!fold&&!playing.frame.inert)
  await f.evaluate(()=>{playing.frame.contentWindow.townWindowAdapter={beforeClose:async()=>true}})
  const drag=async(dx,dy)=>{
   await p.mouse.move(width/2,9);await p.mouse.down()
   await p.mouse.move(width/2+dx,9+dy,{steps:4});await p.mouse.up()
  }
  await drag(76,3);await f.waitForFunction(()=>!fold&&playing?.shown)
  await drag(0,45);await f.waitForFunction(()=>fold?.armed)
  await f.locator('body').press('Escape')
  await f.waitForFunction(()=>!fold&&playing?.shown)
  await drag(0,150);await card()
  assert.deepEqual(errors,[])
  console.log('PASS',lang,width,'full edge, quick repeat, save veto, horizontal, short pull, Escape, full pull, original card')
  await p.close()
 }
}finally{await b.close()}
