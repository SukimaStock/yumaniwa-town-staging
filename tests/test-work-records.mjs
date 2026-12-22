// node tests/test-work-records.mjs http://127.0.0.1:8826/yumaniwa-town-staging/
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)('playwright');
const base=new URL(process.argv[2]);
assert(['localhost','127.0.0.1'].includes(base.hostname));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
try {
 const page=await browser.newPage({isMobile:true,hasTouch:true,viewport:{width:390,height:844},reducedMotion:'reduce'});
 page.setDefaultTimeout(25000);
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',r=>new URL(r.request().url()).origin===base.origin?r.continue():r.abort());
 await page.addInitScript(()=>{
    window.returned=[];
    window.addEventListener('yumaniwa:played-return',e=>returned.push(e.detail));
 });
 const ready=()=>page.waitForFunction(()=>window.displayedWork==='oden');
 const closed=()=>page.waitForFunction(()=>!window.isWorkPlayerOpen);
 const open=async()=>{
    await page.waitForFunction(()=>canControlTownPlayer());
    await page.evaluate(()=>launchWork(getWorkById('oden')));
    await ready();
 };
 const state=()=>page.evaluate(()=>[TownRecords.hasPlayed('oden'),returned.map(e=>e.source)]);
 const leave=()=>page.evaluate(()=>closeWorkPlayer());
 const start=async()=>{
    await page.frameLocator('#work-player-frame').locator('#startGame').tap();
    await page.waitForFunction(()=>TownRecords.hasPlayed('oden'));
 };
 await page.goto(new URL('?work=oden',base).href);
 await ready();
 assert.deepEqual(await state(),[false,[]]);
 await leave();await closed();
 assert.deepEqual(await state(),[false,[]]);
 await open();await start();
 assert.deepEqual(await state(),[true,[]]);
 await leave();
 const confirm=page.locator('dialog[open]').filter({has:page.locator('#tw-note')});
 await confirm.locator('button').last().tap();
 await closed();
 assert.deepEqual(await state(),[true,['town']]);
 await open();await leave();await closed();
 assert.deepEqual(await state(),[true,['town']]);
 console.log('PASS fresh title, shop play, title-only repeat');
 await page.goto(new URL('?work=oden',base).href);
 await ready();assert.deepEqual(await state(),[true,[]]);
 await start();await leave();
 await confirm.locator('button').first().tap();
 assert.deepEqual(await state(),[true,[]]);
 await leave();await confirm.locator('button').last().tap();await closed();
 assert.deepEqual(await state(),[true,['direct']]);
 assert.deepEqual(errors,[]);
 console.log('PASS reload, canceled exit and confirmed direct return');
} finally {await browser.close()}
