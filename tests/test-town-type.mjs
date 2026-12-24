// Run against a locally served Staging root.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright');
const base=new URL(process.argv[2]);
assert(['localhost','127.0.0.1','[::1]'].includes(base.hostname));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
try {
    const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,locale:'ja-JP'});
    await page.route('**/*',r=>new URL(r.request().url()).origin===base.origin?r.continue():r.abort());
    async function type(selector,size,sign=false) {
        const item=page.locator(selector).first();
        await item.waitFor();
        const actual=await item.evaluate(el=>{
            const css=getComputedStyle(el);
            return [css.fontSize,css.fontFamily.includes('TownMisaki')];
        });
        assert.deepEqual(actual,[size+'px',sign],selector);
    }
    await page.goto(new URL('?lang=ja',base).href,{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.YUMANIWA_ARRIVAL_READY && isMessageOpen);
    await type('#speech',16,true);
    await page.waitForFunction(()=>!document.querySelector('#town-opening, #speech[data-typing]'));
    await page.locator('#message-window').tap();
    await page.waitForFunction(()=>canControlTownPlayer());
    await page.evaluate(()=>openStationGuideMap());
    await type('.map-ready .station-guide-map-label-main',14);
    await type('.station-guide-map-close',16,true);
    await page.locator('[data-hotspot-id=tomogushi]').tap();
    await type('.station-guide-map-confirm-body',14);
    await page.locator('.station-guide-map-confirm [data-action=confirm]').tap();
    await page.waitForFunction(()=>currentScene==='tomogushi_alley_map' && canControlTownPlayer());
    await page.evaluate(()=>{
        Object.assign(player,{x:272,y:240,dir:'up'});
        updateInteractionHint();
        draw();
    });
    await type('#interaction-label',16,true);
    await type('#peek-note',14);
    await page.evaluate(()=>document.fonts.ready);
    for (const [width,height] of [[320,568],[568,320],[844,390],[390,844]]) {
        await page.setViewportSize({width,height});
        await type('#interaction-label',16,true);
        await type('#interaction-action',16,true);
        await type('#peek-note',14);
        const fits=await page.evaluate(()=>{
            const box=id=>document.getElementById(id).getBoundingClientRect();
            const town=box('town-screen'), hint=box('interaction-hint');
            const label=box('interaction-label'), action=box('interaction-action');
            return hint.left>=town.left && hint.right<=town.right && hint.top>=town.top &&
                hint.bottom<=town.bottom && label.width>0 && label.right<=action.left &&
                box('peek-note').bottom<=hint.bottom;
        });
        assert(fits,'shop preview '+width+'x'+height);
    }
    await page.locator('#interaction-hint').tap();
    await page.locator('#work-player.tw-ready').waitFor();
    await page.frameLocator('#work-player-frame').locator('#startGame').tap();
    await page.frameLocator('#work-player-frame').locator('#titleScreen[hidden]').waitFor({state:'attached'});
    await page.touchscreen.tap(195,4);
    await page.locator('#tw-close').tap();
    await type('#tw-note',16);
    await type('#tw-ok',16,true);
    await page.locator('#tw-ok').tap();
    await page.waitForFunction(()=>!isWorkPlayerOpen);
    console.log('PASS town typography, portrait and landscape prompts, exit confirmation');
} finally {await browser.close();}
