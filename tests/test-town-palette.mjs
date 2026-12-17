// Run against the local Staging root with CHROMIUM_PATH set if needed.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright');
const base=new URL(process.argv[2]);
assert(['localhost','127.0.0.1','[::1]'].includes(base.hostname));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
const ink='rgb(255, 249, 231)', muted='rgb(198, 209, 200)';
const action='rgb(245, 223, 163)', emphasis='rgb(255, 210, 132)';
try {
    for (const [lang,width,height] of [['ja',390,844],['en',844,390]]) {
        const page=await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:true});
        page.setDefaultTimeout(15000);
        await page.route('**/*',route=>new URL(route.request().url()).origin===base.origin?route.continue():route.abort());
        async function check(selector,color,alpha) {
            const el=page.locator(selector).first();
            await el.waitFor();
            const [fg,bg]=await el.evaluate(node=>{
                const style=getComputedStyle(node);
                return [style.color,style.backgroundColor];
            });
            assert.equal(fg,color,selector);
            if (alpha) assert.equal(bg,'rgba(20, 37, 38, '+alpha+')',selector);
        }
        await page.goto(new URL('?lang='+lang,base).href,{waitUntil:'domcontentloaded'});
        await page.waitForFunction(()=>window.YUMANIWA_ARRIVAL_READY && isMessageOpen);
        await check('#message-window',ink,.9);
        await check('#town-language span:'+(lang==='ja'?'first':'last')+'-child',action);
        await page.locator('#message-window').tap();
        await page.waitForFunction(()=>canControlTownPlayer());
        await page.evaluate(()=>openStationGuideMap());
        await check('.station-guide-map-label',ink,.93);
        await check('.station-guide-map-close',action);
        await page.locator('[data-hotspot-id=tomogushi]').tap();
        await check('.station-guide-map-confirm-card',ink,.9);
        await check('.station-guide-map-confirm [data-action=confirm]',action);
        await check('.station-guide-map-confirm [data-action=cancel]',ink);
        await page.locator('.station-guide-map-confirm [data-action=confirm]').tap();
        await page.waitForFunction(()=>currentScene==='tomogushi_alley_map' && canControlTownPlayer());
        await page.evaluate(()=>{
            Object.assign(player,{x:272,y:240,dir:'up'});
            updateInteractionHint();
            draw();
        });
        await check('#interaction-hint',ink,.87);
        await check('#interaction-action',action);
        await check('#interaction-hint.peek',ink,.97);
        await check('#interaction-action',action);
        await check('#peek-note',muted);
        let release;
        const gate=new Promise(resolve=>{release=resolve});
        await page.route('**/works/oden/index.html*',async route=>{
            await gate;
            await route.continue();
        },{times:1});
        await page.locator('#interaction-hint').tap();
        try {
            await check('#tw-work-name',emphasis);
            await check('#work-player-loading-label',ink);
        } finally { release(); }
        await page.locator('#work-player.tw-ready').waitFor();
        await page.touchscreen.tap(width/2,4);
        await check('#tw-close',action);
        await page.locator('#tw-close').tap();
        await page.waitForFunction(()=>!isWorkPlayerOpen);
        await page.close();
        console.log('PASS town palette',lang,width,height);
    }
} finally { await browser.close(); }
