// node tests/test-town-keyboard.mjs http://127.0.0.1:8000/
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {chromium} = createRequire(import.meta.url)('playwright');
const base = new URL(process.argv[2]);
assert(['localhost','127.0.0.1','[::1]'].includes(base.hostname));
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH});

async function check(reducedMotion) {
    const page = await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true,
        locale:'ja-JP',serviceWorkers:'block',reducedMotion});
    page.setDefaultTimeout(15000);
    await page.route('**/*',r=>new URL(r.request().url()).origin===base.origin?r.continue():r.abort());
    const errors = [];
    page.on('pageerror',e=>errors.push(e.message));
    const key = value=>page.keyboard.press(value);
    const wait = selector=>page.locator(selector).waitFor();
    const go = suffix=>page.goto(new URL('?lang=ja'+suffix,base).href,{waitUntil:'domcontentloaded'});
    const walk = ()=>page.waitForFunction(()=>window.YUMANIWA_ARRIVAL_READY && canControlTownPlayer());
    const position = (x,y,dir)=>page.evaluate(({x,y,dir})=>{
        Object.assign(player,{x,y,dir,isMoving:false});
        updateInteractionHint();
        draw();
    },{x,y,dir});
    const hint = page.locator('#interaction-hint.visible');
    const returned = async()=>{
        await walk();
        await wait('#interaction-hint.visible:focus');
    };
    try {
        await go('');
        await wait('#speech');
        await page.waitForFunction(()=>!document.querySelector('#town-opening, #speech[data-typing]'));
        await key('Enter');
        await walk();
        for (const [direction,axis,sign] of [['up','y',-1],['left','x',-1],['right','x',1],['down','y',1]]) {
            const btn = page.locator('#btn-'+direction);
            await btn.focus();
            for (const action of ['Enter','Space']) {
                const before = await page.evaluate(axis=>player[axis],axis);
                await key(action);
                await page.waitForFunction(({before,axis,sign})=>canControlTownPlayer() &&
                    (player[axis]-before)*sign>0,{before,axis,sign});
            }
        }
        await position(160,235,'left');
        await page.locator('#btn-up').press('Enter');
        await page.waitForFunction(()=>player.y<235 && canControlTownPlayer());

        await position(224,176,'up');
        await wait('#station-guide-map-layer.visible.map-ready');
        await key('Escape');
        await returned();
        // Reopen via the street shortcut. Its default click must not close the newly focused map.
        await hint.evaluate(button=>button.blur());
        await key('Enter');
        await wait('.station-guide-map-close:focus');
        for (const k of ['Tab','Shift+Tab']) {
            for (let i=0;i<9;i++) {
                await key(k);
                assert(await page.evaluate(()=>!!document.activeElement.closest('#station-guide-map-layer')));
            }
        }
        await page.locator('[data-hotspot-id="leisure_center"]').press('Enter');
        await wait('[data-action="confirm"]:focus');
        await key('Shift+Tab');
        await wait('[data-action="cancel"]:focus');
        await key('Space');
        await wait('[data-hotspot-id="leisure_center"]:focus');
        await key('Escape');
        await returned();

        for (const [x,y,dir,id] of [[160,235,'left','town_update_history'],[192,76,'left','town_feedback_box'],
            [64,139,'up','shinpo_board']]) {
            await position(x,y,dir);
            await page.waitForTimeout(400); // Observe the hint’s 350 ms double-tap guard.
            await hint.press('Enter');
            await page.waitForFunction(id=>currentScene===id,id);
            if (id==='shinpo_board') {
                await wait("#scene-container:not([inert]) iframe[data-articles]");
                await page.frameLocator('iframe[data-articles]').locator('#bin').focus();
            } else {
                await key('ArrowDown');
                await wait('.rpg-menu-selected:focus');
            }
            await key('Escape');
            await returned();
        }
        await go('&work=oden');
        await wait('#work-player.tw-ready:not(.tw-preview)');
        await page.locator('#tw-menu').press('Enter');
        await wait('#tw-close:focus');
        await key('Enter');
        await returned();

        await go('&place=leisure_center_map');
        await walk();
        await position(184,160,'up');
        await hint.press('Enter');
        const cabinet = page.frameLocator('dialog[data-patavision] iframe');
        await wait('dialog[data-patavision] iframe:not([inert])');
        await cabinet.locator('#exit').focus();
        await cabinet.locator('#exit:focus-visible').waitFor();
        assert((await cabinet.locator('#exit').boundingBox()).height>=44);
        await key('Enter');
        await returned();

        await go('&work=rojiura-masala');
        await wait('#work-player.tw-ready:not(.tw-preview)');
        await page.locator('#work-player-frame').evaluate(frame=>{
            frame.contentWindow.focus();
        });
        // Exercise the actual frame boundary without requiring a completed cooking session.
        await page.frameLocator('#work-player-frame').locator('body').evaluate(()=>{
            window.parent.postMessage({type:'yumaniwa:share-result',workId:'rojiura-masala',
                dataUrl:document.createElement('canvas').toDataURL()},location.origin);
        });
        await wait('#yumaniwa-share-dismiss:focus');
        await key('Shift+Tab');
        await wait('#yumaniwa-share-close:focus');
        await key('Tab');
        await wait('#yumaniwa-share-dismiss:focus');
        await key('Escape');
        await page.locator('#yumaniwa-share-panel').waitFor({state:'hidden'});
        await page.waitForFunction(()=>isWorkPlayerOpen && document.activeElement===document.getElementById('work-player-frame'));
        assert.deepEqual(errors,[]);
        console.log('PASS',reducedMotion,'direction buttons, map, original controls, cabinet and share Escape');
    } finally { await page.close(); }
}
try {
    for(const mode of ['no-preference','reduce']) await check(mode);
} finally { await browser.close(); }
