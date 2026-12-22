import addressFixture from './test-short-addresses.cjs';
// Local staging only. Exercise the actual cabinet, a real ODEN session,
// and each print layout independently of game-specific progression.
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
const {chromium}=createRequire(import.meta.url)('playwright')
const root=new URL(process.argv[2])
assert(['127.0.0.1','localhost'].includes(root.hostname))
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH})
try {
 const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'})
 page.setDefaultTimeout(35000)
 const errors=[]
 page.on('pageerror',err=>errors.push(err.message))
 page.on('dialog',dialog=>dialog.accept())
 await page.route('**/*',r=>new URL(r.request().url()).origin===root.origin?r.continue():r.abort())
 await page.goto(new URL('?place=leisure_catalog',root).href)
 const f=await (await page.locator('dialog[data-patavision] iframe:visible').elementHandle()).contentFrame()
 const waitCard=()=>f.waitForFunction(()=>!playing&&!opening&&!fold&&location.hash==='#terminal'&&!$('go').disabled)
 async function launch(){
  await waitCard()
  await f.locator('#go').tap()
  await f.waitForFunction(()=>playing?.shown)
  assert(await f.evaluate(()=>$('veil').hidden&&!$('mouth').contains($('press'))))
  return (await f.locator('#slot iframe').elementHandle()).contentFrame()
 }
 const game=await launch()
 await game.locator('#startGame').tap()
 await f.waitForFunction(()=>playing.played)
 await f.evaluate(()=>turnBack())
 await waitCard()
 await f.locator('#mouth #press.invite').waitFor()
 await launch() // Leave the first ticket hanging, then return from title only.
 await f.evaluate(()=>turnBack())
 await waitCard()
 assert(await f.evaluate(()=>$('veil').hidden&&!$('mouth').contains($('press'))))
 console.log('PASS ODEN play, re-entry without collection and title-only return')
 const layouts=await f.evaluate(slugs=>{
  const results=[]
  for(let i=0;i<15;i++){
   printer.issue(i)
   const code=String(i+1).padStart(3,'0')
   const face=$('face'),address=$('reverse')
   const text=[...$('press').querySelectorAll('text')]
   const outlet=$('mouth').getBoundingClientRect(),ticket=$('press').getBoundingClientRect()
   results.push({
    i,match:face.textContent.includes('No. '+code)&&address.textContent.includes('No.'+code),
    link:address.textContent.includes('yumaniwa.town/'+ slugs[i]),
    fits:text.every(el=>{const b=el.getBBox();return b.x>=0&&b.x+b.width<=268}),
    attached:ticket.left>=outlet.left&&ticket.right<=outlet.right&&ticket.top>=outlet.top&&ticket.top<=outlet.bottom&&ticket.bottom<=innerHeight
   })
  }
  return results
 },Object.values(addressFixture.expectedSlugs))
 for(const result of layouts)assert(Object.values(result).slice(1).every(Boolean),JSON.stringify(result))
 await f.locator('#mouth #press.invite').waitFor()
 await f.locator('#body').tap()
 await f.waitForFunction(()=>printer.open)
 const before=await f.evaluate(()=>model.tick(time).q)
 await page.keyboard.press('ArrowRight')
 assert.equal(await f.evaluate(()=>model.tick(time).q),before)
 await f.locator('#body').tap()
 await f.waitForFunction(()=>$('press').classList.contains('address'))
 await f.evaluate(()=>turnBack())
 assert(await f.evaluate(()=>inside&&!$('stage').inert&&$('veil').hidden))
 assert.deepEqual(errors,[])
 console.log('PASS 15 ticket layouts and addresses, tear, modal isolation, flip and cancel')
} finally {await browser.close()}
