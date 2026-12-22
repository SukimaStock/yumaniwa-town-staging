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
  const tap=(x,y=3)=>p.touchscreen.tap(x,y)
  const open=async()=>{
   await card()
   await f.locator('#go').tap()
   await f.locator('#player.live').waitFor()
   assert(await f.evaluate(()=>slot.getBoundingClientRect().top===0&&
    !document.querySelector('#returnHint,[data-caption]')&&
    getComputedStyle(handle,'::before').content==='none'&&
    [8,innerWidth-8].every(x=>document.elementFromPoint(x,3)===playing.frame)))
  }
  for(const [x,y] of [[width/2,3],[5,height/2],[width-5,height/2]]){
   await open()
   await tap(x,y);await tap(x,y)
   await card()
  }
  await open()
  // A game veto must keep its live frame and allow retry.
  await f.evaluate(()=>{playing.frame.contentWindow.townWindowAdapter={beforeClose:async()=>false}})
  p.once('dialog',d=>d.accept())
  await tap(width/2);await f.waitForFunction(()=>fold?.armed)
  await tap(width/2,84)
  await f.waitForFunction(()=>!!playing?.shown&&!playing.busy&&!fold&&!playing.frame.inert)
  await f.evaluate(()=>{playing.frame.contentWindow.townWindowAdapter={beforeClose:async()=>true}})
  const drag=async(dx,dy)=>{
   await p.mouse.move(width/2,3);await p.mouse.down()
   await p.mouse.move(width/2+dx,3+dy,{steps:4});await p.mouse.up()
  }
  await drag(76,3);await f.waitForFunction(()=>!fold&&playing?.shown)
  await drag(0,45);await f.waitForFunction(()=>fold?.armed)
  await f.locator('body').press('Escape')
  await f.waitForFunction(()=>!fold&&playing?.shown)
  await drag(0,150);await card()
  for(const [x,sign] of [[5,1],[width-5,-1]]){
   await open()
   const side=async(dx,dy)=>{
    await p.mouse.move(x,height/2);await p.mouse.down()
    await p.mouse.move(x+sign*dx,height/2+dy,{steps:5});await p.mouse.up()
   }
   await side(2,80);await f.waitForFunction(()=>!fold&&playing?.shown)
   await side(150,0);await card()
  }
  assert.deepEqual(errors,[])
  console.log('PASS',lang,width,'three edges, quick repeat, save veto, horizontal, short pull, Escape, full pull, original card')
  await p.close()
 }
}finally{await b.close()}
