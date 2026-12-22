import addressFixture from './test-short-addresses.cjs';
const {expectedSlugs}=addressFixture;
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)('playwright');
const base=new URL(process.argv[2]);
assert(['localhost','127.0.0.1'].includes(base.hostname));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
try {
 const page=await browser.newPage({viewport:{width:390,height:748},isMobile:true,hasTouch:true,locale:'ja-JP'});
 page.setDefaultTimeout(30000);
 const errors=[];
 page.on('pageerror',e=>{errors.push(e.message);console.log(e.message)});
 await page.route('**/*',r=>new URL(r.request().url()).origin===base.origin?r.continue():r.abort());
 await page.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async url=>window.copied=url}}));
 const closed=()=>page.waitForFunction(()=>!isWorkPlayerOpen&&canControlTownPlayer());
 const ready=()=>page.waitForFunction(()=>window.displayedWork==='oden');
 const open=async()=>{await page.evaluate(()=>launchWork(getWorkById('oden')));await ready()};
 const play=async()=>{
   await page.frameLocator('#work-player-frame').locator('#startGame').tap();
   await page.frameLocator('#work-player-frame').locator('#titleScreen[hidden]').waitFor({state:'attached'});
   await page.evaluate(()=>closeWorkPlayer());
   await page.locator('dialog[open]').filter({has:page.locator('#tw-note')}).locator('button').last().tap();
   await closed();
 };
 const take=page.locator('#shop-paper .sl-take');
 const none=async()=>assert.equal(await take.count(),0);
 const snap=async n=>{if(process.env.SHOP_SHOTS)await page.screenshot({path:process.env.SHOP_SHOTS+'/'+n+'.png'})};
 await page.goto(new URL('?work=oden',base).href);
 await ready();await play();await none();
 await take.waitFor({timeout:9000});await page.waitForTimeout(600);await snap('offer');
 await take.tap();await page.waitForTimeout(400);await snap('hand');
 await page.locator('.sl-turn').first().tap();await page.waitForTimeout(520);await snap('rear');
 await page.locator('.sl-copy').tap();
 assert.equal(await page.evaluate(()=>window.copied),'https://yumaniwa.town/oden');
 await page.touchscreen.tap(185,72);await none();
 console.log('PASS direct ODEN, delayed offer, front, back, copy and dismiss');
 await open();await page.evaluate(()=>closeWorkPlayer());await closed();await page.waitForTimeout(2200);await none();
 console.log('PASS title only after previous play');
 await open();await play();await take.waitFor({timeout:9000});
 await page.keyboard.down('ArrowLeft');await page.waitForTimeout(300);await page.keyboard.up('ArrowLeft');await none();
 await page.waitForTimeout(1900);await none();
 console.log('PASS town play and walk away');
 await page.goto(new URL("?work=oden",base).href);await ready();await play();
 await page.evaluate(()=>launchWork(getWorkById("dotweather")));
 await page.waitForFunction(()=>window.displayedWork==="dotweather");await none();
 await page.evaluate(()=>closeWorkPlayer());await closed();await page.waitForTimeout(2200);await none();
 console.log("PASS new work before offer");
 // Tapping from the outer activation tile does not require a facing hint.
 await page.setViewportSize({width:390,height:675});
 await page.goto(new URL('?place=tomogushi_alley_map',base).href);
 await page.waitForFunction(()=>window.YUMANIWA_ARRIVAL_READY&&canControlTownPlayer());
 assert(await page.evaluate(()=>{
   player.x=16*TILE_SIZE;player.y=9*TILE_SIZE-5;
   return !checkCollision(player.x,player.y)&&!getNearbyTrigger()&&
     YUMANIWA_TOWN_INTERACTION.requestTrigger('yakitori_wars_booth');
 }));
 await page.waitForFunction(()=>window.displayedWork==='yakitori-wars');
 await page.waitForTimeout(2200);
 await page.touchscreen.tap(195,455);
 const game=await (await page.locator('#work-player-frame').elementHandle()).contentFrame();
 await game.waitForFunction(()=>window.townWindowAdapter?.canPause());
 await page.touchscreen.tap(3,310);await page.waitForTimeout(700);await page.touchscreen.tap(3,310);
 const prompt=page.locator('#tw-dialog[open]');
 await prompt.waitFor();
 assert((await prompt.boundingBox()).height<=160);
 for(const button of await prompt.locator('button').all()){
   const h=(await button.boundingBox()).height;
   assert(h>=44&&h<=60);
 }
 await prompt.locator('#tw-ok').tap();await closed();await none();
 await take.waitFor({timeout:12000});
 assert.equal(await page.locator('#shop-paper').getAttribute('data-work'),'yakitori-wars');
 await take.tap();await page.locator('.sl-turn').first().tap();
 await page.locator('.sl-copy').tap();
 assert.equal(await page.evaluate(()=>window.copied),'https://yumaniwa.town/yumado');
 await page.keyboard.press('Escape');await take.waitFor({state:'detached',timeout:2000});await none();
 await page.setViewportSize({width:390,height:748});
 console.log('PASS Yakitori outer tile, left peel, compact confirmation and matching address');
// Exercise the same event that 08-16 emits, without modifying game saves.
 const p=page;
 await p.emulateMedia({reducedMotion:'reduce'});
 await p.goto(new URL('?place=tomogushi_alley_map&lang=en',base).href);
 await p.waitForFunction(()=>window.YUMANIWA_ARRIVAL_READY&&canControlTownPlayer());
 let ids=await p.evaluate(()=>WORKS.filter(w=>w.status==='open').map(w=>w.id).sort((a,b)=>TownRoutes.destination(a).localeCompare(TownRoutes.destination(b))))
for(let id of ids){
 await p.evaluate(id=>{let dest=TownRoutes.destination(id);if(currentScene!==dest)changeScene(dest)},id)
 await p.waitForFunction(()=>canControlTownPlayer()&&pixelDistrictReady(currentScene))
 const ok=await p.evaluate(id=>{
  // The three hidden miniatures only appear after an actual open. Recreate that precondition.
  YumaniwaMemory.recordWorkOpen(id);townStillness.returnFromWork(id)
  if(!TownRoutes.arrival(id))return getNearbyTrigger()?.id||'arrival failed'
  updateInteractionHint();draw()
  localStorage.setItem('yumaniwa.played.v1.'+id,'1')
  townStillness.reset();townStillness.suppressReturnPreview(id)
  window.dispatchEvent(new CustomEvent('yumaniwa:played-return',{detail:{...TownRecords.record(id),source:'town'}}))
  for(let j=0;j<12;j++)townStillness.step(performance.now()+j*200)
  return true
 },id)
 assert.equal(ok,true,id)
 const a=p.locator('.sl-take')
 await a.waitFor({timeout:8000})
 await p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))))
 const blocked=await p.evaluate(()=>{let a=document.querySelector('.sl-take').getBoundingClientRect(),r=document.querySelector('#interaction-hint').getBoundingClientRect();return a.right>r.left&&a.left<r.right&&a.bottom>r.top&&a.top<r.bottom})
 assert.equal(blocked,false,id)
 await a.tap()
 await p.locator('.sl-turn').first().tap()
 await p.locator('.sl-copy').tap()
 assert.equal(await p.evaluate(()=>window.copied),'https://yumaniwa.town/'+expectedSlugs[id])
 await p.keyboard.press('Escape');await a.waitFor({state:'detached'})
 console.log('PASS fixture',id)
}
 assert.deepEqual(errors,[]);
} finally {await browser.close()}
