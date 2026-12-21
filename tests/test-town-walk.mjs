// node tests/test-town-walk.mjs http://127.0.0.1:8044/
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { chromium, webkit } = createRequire(import.meta.url)('playwright');
const browser = process.env.WEBKIT_PATH ? await webkit.launch({executablePath:process.env.WEBKIT_PATH})
    : await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
try {
    const page = await browser.newPage({viewport:{width:390,height:635},deviceScaleFactor:3,
        isMobile:true,hasTouch:true,reducedMotion:'reduce'});
    page.setDefaultTimeout(8000);
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    const fallback = process.env.PATAVISION_FALLBACK === '1';
    const base = new URL(process.argv[2]);
    await page.route('**/*', r => new URL(r.request().url()).origin === base.origin ? r.continue() : r.abort());
    if (fallback) await page.route('**/patavision-20/part6.png*', r => r.abort());
    await page.goto(base.href);
    await page.waitForFunction(()=>window.YUMANIWA_ARRIVAL_READY && isMessageOpen && !document.querySelector('#town-opening'));
    await page.locator('#message-window').tap();
    async function enter(id) {
        await page.evaluate(async id=>{
            await document.getElementById('artwork').contentWindow.prepareDistrict(id);
            changeScene(id,id==='leisure_center_map'?'fromRecreation':'default');
            draw();
        },id);
        await page.waitForFunction(id=>currentScene===id && canControlTownPlayer(),id);
    }
    await enter('tomogushi_alley_map');
    await page.evaluate(()=>{player.x=368;player.y=171;draw();});
    await page.locator('#btn-right').tap();
    await page.waitForFunction(()=>currentScene==='station_plaza' && canControlTownPlayer());
    console.log('PASS right at limit');
    for(const [id, samples] of [
        ['tomogushi_alley_map',[[19,217,227],[59,141,153]]],
        ['leisure_center_map',[[45,312,327]]]
    ]){
        await enter(id);
        for(const [x,y,base] of samples){
            const pixels=await page.evaluate(([x,y,base])=>{
                const art=document.getElementById('artwork').contentWindow;
                function sample(cx,foot) {
                    Object.assign(player,{x:cx-8,y:foot-16,dir:'down',isMoving:false});
                    const c=art.picture(currentScene,player,720,performance.now());
                    return Array.from(c.getContext('2d').getImageData(x-3,y,6,3).data);
                }
                return [sample(190,160),sample(x,y+4),sample(x,base+5)];
            },[x,y,base]);
            assert.deepEqual(pixels[0],pixels[1],id+' rear '+x);
            assert.notDeepEqual(pixels[0],pixels[2],id+' front '+x);
        }
    }
    console.log('PASS front and rear pixels');
    await enter('leisure_center_map');
    const point=await page.evaluate(()=>{
        const r=canvas.getBoundingClientRect(),cam=getCamera();
        const terminal=activeTownSceneDef.props.find(p=>p.id==='leisure_catalog_terminal');
        const x=(terminal.x+terminal.w/2)*TILE_SIZE,y=(terminal.y+terminal.h/2)*TILE_SIZE;
        return [r.left+(x-cam.cameraX)*r.width/cam.viewW,r.top+(y-cam.cameraY)*r.height/cam.viewH];
    });
    await page.touchscreen.tap(...point);
    if (fallback) {
        await page.locator('[data-guide-action="featured"]').waitFor();
        await page.locator('[data-guide-action="exit"]').tap();
    } else {
        const cabinet = page.frameLocator('dialog[data-patavision][open] iframe');
        await cabinet.locator('#selected').filter({hasText:/^001/}).waitFor({state:'attached'});
        await cabinet.locator('#go:not(:disabled)').waitFor();
        await page.keyboard.press('Escape');
    }
    await page.waitForFunction(()=>currentScene==='leisure_center_map' && canControlTownPlayer());
    assert.deepEqual(errors,[]);
    console.log('PASS first tap opens', fallback ? 'fallback guide' : 'Patavision');
} finally { await browser.close(); }
