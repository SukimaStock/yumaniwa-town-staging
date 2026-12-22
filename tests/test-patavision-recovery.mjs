// node tests/test-patavision-recovery.mjs http://127.0.0.1:8000/
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {chromium} = createRequire(import.meta.url)('playwright');
const base = new URL(process.argv[2]);
assert(['localhost','127.0.0.1','[::1]'].includes(base.hostname));
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH});

async function run(lang) {
    const page = await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,
        locale:lang,serviceWorkers:'block',reducedMotion:lang==='en'?'reduce':'no-preference'});
    page.setDefaultTimeout(12000);
    const cabinet = 'assets/patavision-20/index.html';
    const game = 'works/oden/index.html';
    const errors = [];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('dialog',d=>d.accept());
    let fault, release, launches = 0;
    const hold = path => {
        const pending = new Promise(resolve=>{release=resolve;});
        fault = {path,pending};
    };
    await page.route('**/*',async route=>{
        const url = new URL(route.request().url());
        if (url.origin==='https://itch.io') {
            if (url.pathname.endsWith('/21369048')) return route.abort('internetdisconnected');
            return route.fulfill({status:404,contentType:'text/html',body:'<h1>404</h1>'});
        }
        if (url.origin!==base.origin) return route.abort();
        if (url.pathname.endsWith('/'+game)) launches++;
        if (fault && url.pathname.endsWith('/'+fault.path)) {
            const current = fault;
            fault = null;
            if (!current.pending) return route.fulfill({status:404,contentType:'text/html',body:'<h1>404</h1>'});
            await current.pending;
        }
        return route.continue();
    });
    const hall = () => page.waitForFunction(()=>window.YUMANIWA_ARRIVAL_READY && document.body.dataset.art &&
        currentScene==='leisure_center_map' && canControlTownPlayer());
    const open = async()=>{
        const point = await page.evaluate(()=>{
            const box=canvas.getBoundingClientRect(), cam=getCamera();
            const t=activeTownSceneDef.props.find(o=>o.id==='leisure_catalog_terminal');
            return [box.left+((t.x+t.w/2)*TILE_SIZE-cam.cameraX)*box.width/cam.viewW,
                box.top+((t.y+t.h/2)*TILE_SIZE-cam.cameraY)*box.height/cam.viewH];
        });
        await page.touchscreen.tap(...point);
    };
    try {
        await page.goto(new URL('?place=leisure_center_map&lang='+lang,base).href);
        await hall();
        await page.evaluate(()=>{
            window.starts=[];
            const orig=TownVisits;
            window.TownVisits={...orig,loaded(id){starts.push(id);orig.loaded(id);}};
        });
        hold(cabinet);
        await open();
        const back = page.locator('[data-pv-return]');
        await back.waitFor();
        assert.equal(await back.textContent(),lang==='en'?'Back to Leisure Center':'館内に戻る');
        await back.tap();
        await hall();
        release();
        if (lang==='ja') hold(cabinet);
        else fault={path:cabinet};
        await open();
        if (lang==='ja') await page.locator('[data-pv-guide]').tap();
        await page.locator('[data-guide-action="all"]').waitFor({timeout:4500});
        release();
        await page.locator('[data-guide-action="exit"]').tap();
        await hall();
        await open();
        const screen = page.locator('dialog[data-patavision] iframe:visible');
        await screen.waitFor();
        const f = await (await screen.elementHandle()).contentFrame();
        const card = n=>f.waitForFunction(n=>!playing&&!opening&&location.hash==='#terminal'&&
            parseInt(document.querySelector('#selected').textContent)===n&&!document.querySelector('#go').disabled,n);
        const go = ()=>f.locator('#go').tap();
        const peel = async n=>{
            await f.locator('[data-edge=top]').tap();
            await f.waitForFunction(()=>fold?.armed&&performance.now()>fold.armed);
            await page.touchscreen.tap(195,110);
            await card(n);
        };
        await card(1);
        assert.equal(await page.locator('[data-pv-wait]').count(),0);
        hold(game);
        const rect = await f.locator('#go').boundingBox();
        await go();
        const cancel = f.locator('#cancelStart');
        await cancel.waitFor();
        assert.equal(await cancel.textContent(),lang==='en'?'Back to card':'カードに戻る');
        await f.waitForFunction(()=>!!waitingArt);
        assert(await cancel.evaluate(button=>{
            const box=button.getBoundingClientRect(),ctx=waitingArt.getContext('2d');
            const ink=(x,y,w,h)=>ctx.getImageData(x,y,w,h).data.some((v,i)=>i%4===3&&v);
            return document.activeElement===button&&box.height>=44&&
                getComputedStyle(button).color==='rgba(0, 0, 0, 0)'&&
                ink(20,79,392,50)&&ink(60,205,312,48)&&
                document.elementFromPoint(box.x+box.width/2,box.y+box.height/2)===button;
        }));
        for(let i=0;i<3;i++)await page.touchscreen.tap(rect.x+rect.width/2,rect.y+rect.height/2);
        assert.equal(launches,1);
        await cancel.tap();
        await card(1);
        assert.deepEqual(await page.evaluate(()=>starts),[]);
        await go();
        await f.locator('#player.live').waitFor();
        release();
        assert.equal(await f.locator('#slot iframe').count(),1);
        assert.equal(await f.locator('#returnHint,[data-caption]').count(),0);
        await peel(1);
        assert.equal(launches,2);
        for (const n of [15,14]) {
            await f.locator('#dial').press('ArrowLeft');
            await card(n);
            await go();
            await f.locator('#player.live').waitFor();
            assert.equal(await f.locator('#returnHint,[data-caption]').count(),0);
            assert.equal(await f.locator('[data-edge]:visible').count(),3);
            await peel(n);
        }
        assert.deepEqual(await page.evaluate(()=>starts),['oden']);
        assert.deepEqual(errors,[]);
        console.log('PASS',lang,'hall, fallback, late response, same-card retry, external return and visit count');
    } finally {
        release?.();
        await page.close();
    }
}
try {
    for (const lang of ['ja','en']) await run(lang);
} finally { await browser.close(); }
