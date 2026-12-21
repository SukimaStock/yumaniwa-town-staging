// Run against a locally served staging root. Emulate its path for the desk's _top link.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright');
const base=new URL(process.argv[2]);
assert(['localhost','127.0.0.1','[::1]'].includes(base.hostname));
const staging='https://sukimastock.github.io/yumaniwa-town-staging/';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});

async function visitStation(page,lang,x,y) {
    await page.goto(staging+'?place=yumado_street_map&lang='+lang);
    await page.waitForFunction(()=>window.YUMANIWA_ARRIVAL_READY && document.body.dataset.art && canControlTownPlayer());
    const point=await page.evaluate(()=>{
        const c=getCamera(),r=document.getElementById('game-canvas').getBoundingClientRect();
        return [r.left+(104-c.cameraX)*r.width/c.viewW,r.top+(101-c.cameraY)*r.height/c.viewH];
    });
    await page.touchscreen.tap(...point);
    await page.waitForFunction(()=>window.displayedWork==='yumaniwa-tourist-desk' &&
        document.getElementById('work-player-frame').contentWindow.YumaniwaRoom);
    await page.locator('#work-player.tw-preview').waitFor({state:'detached'});
    const desk=page.frames().find(f=>f.url().includes('works/yumaniwa-tourist-desk/'));
    const room=desk.locator('#room');
    const position=await room.evaluate(el=>{
        const {camera:c,viewport:v}=YumaniwaRoom.inspect(),r=YumaniwaRoom.bounds('map-1');
        return {x:el.clientWidth*((r.x+r.w/2-c.x)*c.zoom/v.w+.5),
                y:el.clientHeight*((r.y+r.h/2-c.y)*c.zoom/v.h+.5)};
    });
    await room.tap({position});
    await desk.waitForFunction(()=>YumaniwaRoom.inspect().viewMotion?.phase==='open');
    const travel=desk.locator('#town-travel');
    // A station polygon overlaps the rectangular keyboard target for Recreation Road.
    for(const input of ['mouse','keyboard','touch']) {
        if(input==='touch')await page.touchscreen.tap(x,y);
        if(input==='mouse')await page.mouse.click(x,y);
        if(input==='keyboard')await desk.locator('[data-place="0"]').press('Enter');
        await travel.waitFor();
        assert.equal(await travel.getAttribute('aria-label'),lang==='en'?'Go to Station Square':'駅前広場へ行く',input);
        const url=new URL(await travel.getAttribute('href'));
        assert.equal(url.searchParams.get('place'),'station_plaza');
        assert.equal(url.searchParams.get('lang'),lang);
        if(input!=='touch'){
            await desk.locator('#town-close').press('Home');
            await desk.waitForFunction(()=>YumaniwaRoom.inspect().town.camera.zoom===1);
        }
    }
    await travel.tap();
    await page.waitForFunction(()=>window.YUMANIWA_ARRIVAL_READY && currentScene==='station_plaza' &&
        (isMessageOpen || canControlTownPlayer()));
    assert.equal(await page.locator('html').getAttribute('lang'),lang);
    if(await page.evaluate(()=>isMessageOpen))await page.locator('#speech').tap();
    await page.waitForFunction(()=>canControlTownPlayer());
}

async function checkStationMap(page) {
    await page.evaluate(()=>openStationGuideMap());
    await page.locator('#station-guide-map-layer.visible.map-ready').waitFor();
    const cdp=await page.context().newCDPSession(page);
    for(const [width,height] of [[568,244],[667,280],[844,286],[844,320]]) {
        const insets=width===844?{left:47,right:47,bottom:21}:{};
        await cdp.send('Emulation.setSafeAreaInsetsOverride',{insets});
        await page.setViewportSize({width,height});
        await page.evaluate(async()=>{
            await document.fonts.ready;
            await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
        });
        const labels=page.locator('.station-guide-map-label');
        assert.equal(await labels.count(),6);
        const misses=await labels.evaluateAll(nodes=>nodes.flatMap(label=>{
            const id=label.dataset.mapLabel,range=document.createRange(),text=label.firstElementChild.firstChild;
            const wrong=[];
            for(let k=0;k<text.length;k++) {
                if(text.data[k]===' ')continue;
                range.setStart(text,k);
                range.setEnd(text,k+1);
                const r=range.getBoundingClientRect();
                const target=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
                if(target?.dataset.hotspotId!==id)wrong.push([id,text.data[k],target?.dataset.hotspotId]);
            }
            return wrong;
        }));
        assert.deepEqual(misses,[],width+'x'+height);
        await page.locator('[data-hotspot-id="shinpo"]').tap();
        const panel=page.locator('.station-guide-map-confirm.visible');
        await panel.waitFor();
        assert(await panel.locator('.station-guide-map-confirm-body').evaluate(el=>
            el.clientHeight>0 && el.scrollHeight<=el.clientHeight+1));
        await panel.locator('[data-action="cancel"]').tap();
        await panel.waitFor({state:'hidden'});
    }
    await page.locator('.station-guide-map-close').tap();
    await page.waitForFunction(()=>canControlTownPlayer());
}

try {
    for(const [lang,width,height,x,y] of [['ja',375,667,195,329],['en',390,844,203,418]]) {
        const page=await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:true,
            locale:'ja-JP',reducedMotion:'reduce',serviceWorkers:'block'});
        const errors=[];
        page.on('pageerror',e=>errors.push(e.message));
        await page.route('**/*',async route=>{
            const url=route.request().url();
            if(!url.startsWith(staging))return route.abort();
            const local=new URL(url.slice(staging.length),base);
            assert.equal(local.origin,base.origin);
            await route.fulfill({response:await page.request.get(local.href,{maxRedirects:0})});
        });
        await visitStation(page,lang,x,y);
        await checkStationMap(page);
        await page.close();
        assert.deepEqual(errors,[]);
        console.log(lang,'desk input, station travel and short landscape labels passed');
    }
} finally {
    await browser.close();
}
