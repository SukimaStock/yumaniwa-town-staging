// node tests/test-alley-return.mjs http://127.0.0.1:8000/
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {chromium} = createRequire(import.meta.url)('playwright');
const base = new URL(process.argv[2]);
assert(['localhost','127.0.0.1','[::1]'].includes(base.hostname));
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
const page = await browser.newPage({viewport:{width:390,height:844},hasTouch:true,
    isMobile:true,locale:'ja-JP',serviceWorkers:'block'});
page.setDefaultTimeout(15000);
await page.route('**/*',r=>new URL(r.request().url()).origin===base.origin?r.continue():r.abort());
const shops = ['midnight-cola','junkissa-dive','rojiura-masala'];
const ready = () => page.waitForFunction(()=>canControlTownPlayer() && !isWorkPlayerOpen);
async function enter(scene) {
    await page.goto(new URL('?place='+scene,base).href);
    await page.waitForFunction(()=>window.YUMANIWA_ARRIVAL_READY && document.body.dataset.art);
    await page.waitForFunction(()=>!document.querySelector('#town-opening, #speech[data-typing]'));
    if (await page.evaluate(()=>isMessageOpen)) await page.locator('#speech').tap();
    await ready();
}
async function closeByButton() {
    await page.touchscreen.tap(195,4);
    await page.locator('#tw-close').tap();
    await ready();
}
try {
    await enter('tomogushi_alley_map');
    // Exercise the real touch route, idle hint, history and work frame.
    for (const id of shops) {
        const point = await page.evaluate(id=>{
            const a=triggers.find(t=>t.workId===id).area;
            Object.assign(player,{x:(a.x+a.w)*16,y:176,dir:'left'});
            const r=canvas.getBoundingClientRect(),c=getCamera();
            return [r.left+((a.x+a.w/2)*16-c.cameraX)*r.width/c.viewW,
                r.top+(96-c.cameraY)*r.height/c.viewH];
        },id);
        await page.touchscreen.tap(...point);
        const work = page.locator('#work-player.tw-ready[data-window="'+id+'"]:not(.tw-preview)');
        await work.waitFor();
        await page.goBack({waitUntil:'commit'});
        await ready();
        await page.waitForTimeout(1600);
        assert.equal(await page.evaluate(()=>getNearbyTrigger()?.workId),id);
        await page.locator('#interaction-hint').tap();
        await work.waitFor();
        await closeByButton();
        assert.equal(await page.evaluate(()=>getNearbyTrigger()?.workId),id);
        console.log('PASS',id,'same shop after Back and touch return');
    }
    // Isolate destination selection for adjacent, diagonal, front and boundary starts.
    await page.evaluate(ids=>{
        const flow=YUMANIWA_TOWN_INTERACTION, launch=window.launchWork;
        const calls=[];
        window.launchWork=w=>calls.push(w.id);
        try {
            for (const id of ids) {
                const t=triggers.find(t=>t.workId===id), a=t.area;
                const left=a.x*16, right=(a.x+a.w)*16;
                for (const [x,y] of [[Math.max(8,left-8),136],[left+8,184],[right+8,136],[right-1,136],[left+24,136]]) {
                    Object.assign(player,{x:x-8,y:y-13,dir:'right'});
                    calls.length=0;
                    flow.requestTrigger(t.id);
                    for(let i=0;i<600&&flow.getRequest();i++)flow.update();
                    if(calls.length!==1||calls[0]!==id||getNearbyTrigger()?.workId!==id)
                        throw Error('Wrong arrival '+JSON.stringify({id,x,y,calls}));
                    player.y+=16;
                    if(getNearbyTrigger()?.workId===id)throw Error('Stale shop '+id);
                }
                Object.assign(player,{x:left+16,y:180});
                calls.length=0;
                flow.requestTrigger(t.id);
                flow.update();
                flow.cancel();
                flow.update();
                if(calls.length||flow.getRequest())throw Error('Cancellation failed '+id);
            }
        } finally {window.launchWork=launch;}
    },shops);
    await enter('station_plaza');
    for (const fallback of [false,true]) {
        await page.evaluate(fallback=>{
            const flow=YUMANIWA_TOWN_INTERACTION;
            if(fallback)townPixel.failed=()=>true;
            if(usesPixelMap()===fallback)throw Error('Unexpected map mode');
            const tap=(x,y,u,v)=>{
                if(fallback)flow.requestTap(x,y);
                else townPixel.touchTown({x,y,worldX:u,worldY:v});
                const arrival=flow.getRequest()?.arrival;
                flow.cancel();
                return arrival;
            };
            for(let y=0;y<2;y++)for(let x=9;x<=14;x++){
                // The post artwork extends into (10,1). Use its clear upper edge.
                const a=tap(x,y,x*16+8,y*16+1);
                if(a?.type!=='edgeWarp'||a.side!=='up')throw Error('North exit '+[fallback,x,y]);
            }
            const post=tap(10,2,172,40);
            if(post?.triggerId!=='town_feedback_box_trigger')throw Error('Mailbox '+fallback);
        },fallback);
        console.log('PASS',fallback?'fallback':'pixel','all 12 north exit cells and mailbox');
    }
} finally {await browser.close();}
