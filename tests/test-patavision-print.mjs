// node tests/test-patavision-print.mjs http://127.0.0.1:8000/
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
const {chromium}=createRequire(import.meta.url)('playwright')
const root=new URL(process.argv[2])
assert(['localhost','127.0.0.1','[::1]'].includes(root.hostname))
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH})
async function check(lang,width){
 const page=await browser.newPage({viewport:{width,height:690},isMobile:true,hasTouch:true,
  serviceWorkers:'block',locale:lang,reducedMotion:'reduce'})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 await page.route('**/*',r=>new URL(r.request().url()).origin===root.origin?r.continue():r.abort())
 await page.goto(new URL('?place=leisure_catalog&lang='+lang,root).href,{waitUntil:'domcontentloaded'})
 const f=await (await page.locator('dialog[data-patavision] iframe:visible').elementHandle()).contentFrame()
 await f.waitForFunction(()=>!opening&&!$('go').disabled)
 assert.equal(await f.evaluate(()=>english),lang==='en')
 const failures=await f.evaluate(()=>{
  const results=[]
  for(let i=0;i<15;i++){
   printer.issue(i)
   const id=String(i+1).padStart(3,'0')
   const fail=why=>results.push(id+' '+why)
   for(const side of ['stub','face','reverse']){
    const svg=$(side).querySelector('svg')
    const lines=svg.querySelectorAll('g[data-print]')
    if(lines.length<3||svg.querySelector('text,[data-missing]'))fail(side+' missing glyphs or system type')
    if(side!=='stub'&&!svg.textContent.includes(data.names[i]))fail(side+' title')
    const boxes=[]
    for(const line of lines){
     const label=line.querySelector('title')?.textContent
     const ink=line.querySelector('path')
     if(!label||!ink){fail(side+' empty line');continue}
     const b=ink.getBBox(),m=svg.getCTM().inverse().multiply(ink.getCTM())
     const corners=[b.x,b.x+b.width].flatMap(x=>[b.y,b.y+b.height].map(y=>new DOMPoint(x,y).matrixTransform(m)))
     const l=Math.min(...corners.map(p=>p.x)),r=Math.max(...corners.map(p=>p.x))
     const t=Math.min(...corners.map(p=>p.y)),bottom=Math.max(...corners.map(p=>p.y))
     if(l<8||r>260||t<0||bottom>svg.viewBox.baseVal.height||r<=l||bottom<=t)fail(side+' bounds '+label)
     for(const box of boxes)if(l<box.r&&box.l<r&&t<box.bottom&&box.t<bottom)fail(side+' overlap '+label)
     boxes.push({l,r,t,bottom})
    }
   }
   if(!$('reverse').textContent.includes(i<13?'yumaniwa.town/?work='+data.dest[i].split('/').at(-2):
      i===13?'sukimastock.itch.io/dreamstravaganza':'sukimastock.itch.io/a-giants-amusement'))fail('address')
  }
  return results
 })
 assert.deepEqual(failures,[])
 await f.locator('#mouth #press.invite').waitFor()
 await f.locator('#body').tap()
 await f.waitForFunction(()=>printer.open)
 await f.locator('#body').tap()
 await f.waitForFunction(()=>$('press').classList.contains('address'))
 await f.evaluate(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async url=>{window.lastCopy=url}}}))
 await f.locator('#body').tap()
 await f.waitForFunction(()=>$('seal').getAttribute('opacity')==='1')
 assert.equal(await f.evaluate(()=>window.lastCopy),'https://sukimastock.itch.io/a-giants-amusement')
 assert.deepEqual(errors,[])
 console.log('PASS',lang,width,'15 dot tickets, stubs, addresses, copy and seal')
 await page.close()
}
try{await check('ja',390);await check('en',320)}finally{await browser.close()}
