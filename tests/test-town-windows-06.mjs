// Run against local staging. The share target is mocked, never sent externally.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const { chromium }=createRequire(import.meta.url)('playwright');
const base=new URL(process.argv[2]);
assert(['127.0.0.1','localhost'].includes(base.hostname));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
try {
 for (const lang of ['ja','en']) {
    const p=await browser.newPage({viewport:{width:390,height:780},hasTouch:true,isMobile:true,reducedMotion:'reduce',locale:lang});
    p.setDefaultTimeout(6000);
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    await p.route('**/*',r=>new URL(r.request().url()).origin===base.origin?r.continue():r.abort());
    await p.goto(new URL('?lang='+lang,base).href);
    await p.waitForFunction(()=>window.YUMANIWA_ARRIVAL_READY && isMessageOpen);
    await p.locator('#town-loading-layer.yunowa').waitFor({state:'detached'});
    const css=(s,k)=>p.locator(s).evaluate((el,k)=>getComputedStyle(el)[k],k);
    assert.equal(await css('#area-title-main','fontSize'),'24px');
    await p.evaluate(()=>{closeMessage();showMessage(YUMANIWA_GHOST_NPC.prepareActivation({}).text,true)});
    assert.match(await css('#message-window','fontFamily'),/Misaki/);
    const town=await p.locator('#town-screen').boundingBox();
    const speech=await p.locator('#message-window').boundingBox();
    assert.ok(Math.abs(speech.y-town.y-town.height*.6)<2);
    await p.locator('#message-window').tap();
    for (const id of ['town_update_history','town_feedback_box','leisure_catalog']) {
        await p.evaluate(id=>changeScene(id),id);
        const exit=p.locator('#scene-container > .town-exit');
        await exit.waitFor();
        assert.equal(await exit.innerText(),lang==='ja'?'町へ戻る':'Back to town');
        const frame=await p.locator('#scene-container .rpg-window').boundingBox(),btn=await exit.boundingBox();
        assert.ok(frame.y+frame.height<=btn.y && btn.height===48);
        if(id==='town_update_history'){
            await p.locator('.town-decide').tap();
            await p.locator('.town-update-nav-arrow').last().tap();
            assert.equal(await p.locator('.town-page-dots i:nth-child(2).current').count(),1);
        }
        await exit.tap();
        await p.waitForFunction(()=>canControlTownPlayer());
    }
    await p.route('**/qa-work.html*',r=>r.fulfill({contentType:'text/html',body:'<main>Test</main>'}));
    await p.evaluate(()=>openWorkPlayer({...getWorkById('oden'),entry:'./qa-work.html'}));
    await p.waitForFunction(()=>displayedWork==='oden');
    await p.locator('#work-player.visible').waitFor();
    await p.evaluate(()=>{
        const w=document.querySelector('#work-player-frame').contentWindow;
        let paused=true;
        w.townWindowAdapter={state:()=>paused?'pause':'play',canPause:()=>!paused,pause:()=>paused=true,resume:()=>paused=false};
        TownWindow.attach('oden');
    });
    await p.locator('#tw-close').waitFor();
    await p.locator('#tw-resume').tap();
    await p.locator('#tw-rest').waitFor({state:'hidden'});
    await p.evaluate(()=>{
        const c=document.createElement('canvas');
        window.postMessage({type:'yumaniwa:share-result',workId:'oden',dataUrl:c.toDataURL()},location.origin);
    });
    await p.locator('#yumaniwa-share-panel').waitFor();
    assert.notEqual(await css('.yumaniwa-share-card','borderImageSource'),'none');
    const download=p.waitForEvent('download');
    await p.locator('#yumaniwa-share-save').tap();
    assert.ok((await (await download).path()));
    await p.locator('#yumaniwa-share-close').tap();
    await p.locator('#yumaniwa-share-panel').waitFor({state:'hidden'});
    await p.evaluate(()=>{
        Object.defineProperty(navigator,'userAgent',{value:'iPhone'});
        navigator.canShare=()=>true;
        navigator.share=async data=>{window.testMime=data.files[0].type};
        const c=document.createElement('canvas');
        window.postMessage({type:'yumaniwa:share-result',workId:'oden',dataUrl:c.toDataURL()},location.origin);
    });
    await p.locator('#yumaniwa-share-save').tap();
    assert.match(await p.locator('#yumaniwa-share-message').innerText(),lang==='ja'?/長押し/:/hold/);
    await p.locator('#yumaniwa-share-native').tap();
    await p.locator('#yumaniwa-share-panel').waitFor({state:'hidden'});
    assert.equal(await p.evaluate(()=>window.testMime),'image/png');
    assert.deepEqual(errors,[]);
    console.log('PASS',lang,'windows / exit / pause / share');
    await p.close();
 }
} finally {await browser.close()}
