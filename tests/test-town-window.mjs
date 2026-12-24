// node tests/test-town-window.mjs http://127.0.0.1:8000/yumaniwa-town-staging/
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright');
const base=new URL(process.argv[2]);
assert(['localhost','127.0.0.1','[::1]'].includes(base.hostname));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
const ctx=await browser.newContext({viewport:{width:390,height:844},locale:'ja-JP',hasTouch:true,isMobile:true});
await ctx.route('**/*',r=>new URL(r.request().url()).origin===base.origin?r.continue():r.abort());
const page=await ctx.newPage();
await page.addInitScript(()=>{
    if(window!==top)return;
    new MutationObserver(()=>{
        const visible=document.querySelector('#work-player.tw-preview');
        if(visible)window.openedAt??=performance.now();
        else if(window.openedAt)window.openDuration??=performance.now()-window.openedAt;
    }).observe(document,{subtree:true,attributes:true,attributeFilter:['class','hidden']});
});
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
page.setDefaultTimeout(15000);
const visit=async id=>{
    await page.goto(new URL('?work='+id,base).href,{waitUntil:'domcontentloaded'});
    await page.locator('#work-player[data-window="'+id+'"].tw-ready').waitFor();
    await page.waitForTimeout(360);
};
const child=page.frameLocator('#work-player-frame');
const closed=()=>page.waitForFunction(()=>!window.isWorkPlayerOpen);
const menu=async()=>{
    await page.touchscreen.tap(195,4);

    await page.locator('#tw-close').waitFor();
};
const singleRim=async()=>{
    assert.equal(await page.locator('#town-window').count(),1);
    assert.equal(await page.locator('#tw-close').count(),1);
    assert.equal(await page.locator('.tw-head,.tw-tools,#tw-pull,#tw-share,#tw-open,#tw-copy').count(),0);
    assert.equal(await page.locator('#work-player-controls:visible,#work-player-peek-tab:visible').count(),0);
    assert.equal(await page.locator('#work-player-frame').evaluate(el=>getComputedStyle(el).transform),'none');
};
const frame=page.locator('#work-player-frame');
try {
    // Inspect the sign while the map scripts are still in flight.
    for (const [query,expected] of [
        ['?lang=ja','まもなく湯間庭町です'],['?lang=en','Arriving at Yumaniwa Town'],
        ['?place=leisure_center_map',null],['?work=oden',null],['?spot=ambertime',null]
    ]) {
        let release;
        const gate=new Promise(resolve=>{release=resolve});
        await page.route('**/data/world-objects.js*',async route=>{
            await gate;
            await route.continue();
        },{times:1});
        const navigation=page.goto(new URL(query,base).href,{waitUntil:'domcontentloaded'});
        try {
            await page.waitForURL(new URL(query,base).href,{waitUntil:'commit'});
            await page.locator('script[src*="world-objects.js"]').waitFor({state:'attached'});
            const label=page.locator('#town-loading-label');
            assert.equal(await label.isVisible(),!!expected,query);
            if (expected) assert.equal(await label.textContent(),expected);
        } finally { release(); }
        await navigation;
        await page.locator('#town-loading-layer.visible').waitFor({state:'detached'});
    }
    // The guide stays dismissible through a slow first load, retries a
    // broken image, and reuses the decoded map on subsequent visits.
    await page.goto(new URL('?lang=ja',base).href,{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.YUMANIWA_ARRIVAL_READY);
    await page.waitForFunction(()=>!document.querySelector('#town-opening, #speech[data-typing]'));
    if(await page.evaluate(()=>isMessageOpen))await page.locator('#message-window').tap();
    await page.waitForFunction(()=>canControlTownPlayer());
    // Stand at the board, then reopen by tapping its face. Both use one fade.
    await page.evaluate(()=>{player.x=224;player.y=176;player.dir='up';updateInteractionHint();draw();});
    const mapLayer=page.locator('#station-guide-map-layer.visible');
    const checkFade=async()=>{
        await mapLayer.waitFor();
        assert.equal(await mapLayer.evaluate(el=>getComputedStyle(el).transitionDuration.split(',')[0]),'0.48s');
        await page.locator('.map-ready .station-guide-map-close').tap();
        await page.locator('#station-guide-map-layer').waitFor({state:'hidden'});
    };
    await checkFade();
    const board=await page.evaluate(()=>{
        const cam=getCamera(),r=document.getElementById('game-canvas').getBoundingClientRect();
        return {x:(232-cam.cameraX)*r.width/cam.viewW,y:(150-cam.cameraY)*r.height/cam.viewH};
    });
    await page.locator('#game-canvas').tap({position:board});
    await checkFade();
    // Exercise the fallback image independently of the in-memory pixel chart.
    await page.reload({waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.YUMANIWA_ARRIVAL_READY);
    await page.waitForFunction(()=>!document.querySelector('#town-opening, #speech[data-typing]'));
    if(await page.evaluate(()=>isMessageOpen))await page.locator('#message-window').tap();
    await page.evaluate(()=>{window.STATION_GUIDE_MAP_IMAGE="assets/station-guide-map.jpg?fixture=slow"});
    let releaseMap,requests=0;
    const mapGate=new Promise(resolve=>{releaseMap=resolve});
    await page.route('**/assets/station-guide-map.jpg*',async route=>{
        if (++requests===1) {
            await mapGate;
            return route.abort();
        }
        return route.continue();
    });
    const openGuide=()=>page.evaluate(()=>openStationGuideMap());
    const guideSign=page.locator('#station-guide-map-loading');
    const guideClose=page.locator('.station-guide-map-loading-close');
    await openGuide();
    try {
        await guideSign.waitFor();
        assert.match(await guideSign.innerText(),/駅前案内図\s*読み込み中/);
        assert.equal(await page.locator('.station-guide-map-window').evaluate(el=>el.inert),true);
        await guideClose.tap();
        assert(await page.evaluate(()=>!isStationGuideMapOpen));
        await openGuide();
    } finally { releaseMap(); }
    await page.locator('.map-error #station-guide-map-loading-label').waitFor();
    await guideClose.tap();
    await openGuide();
    await page.locator('.map-ready .station-guide-map-close').waitFor();
    assert(await guideSign.isHidden());
    await page.locator('.station-guide-map-close').tap();
    await openGuide();
    assert.equal(requests,2);
    assert(await guideSign.isHidden());
    await page.locator('[data-hotspot-id="tomogushi"]').tap();
    await page.locator('.station-guide-map-confirm [data-action="confirm"]').tap();
    await page.waitForFunction(()=>currentScene==='tomogushi_alley_map' && canControlTownPlayer());
    console.log('PASS map loading, close, retry, reuse and travel');
    await page.goto(base.href,{waitUntil:'domcontentloaded'});
    const ids=await page.evaluate(()=>WORKS.filter(w=>w.status==='open' && TownRoutes.destination(w.id)).map(w=>w.id));
    assert.ok(ids.length>=13);
    assert.equal(await page.evaluate(()=>TownRoutes.links('by-the-way').share),
        new URL('w/by-the-way/?open=1',base).href);
    for(const id of ids){
        await visit(id);
        assert.equal(await page.locator("#work-player.is-loading, #town-loading-layer.visible").count(),0);
        assert.equal(await page.locator('#work-player-peek-tab').isVisible(),false);
        assert.equal(await page.locator('#work-player-controls').isVisible(),false);
        await singleRim();
        await page.locator('#tw-close').waitFor({state:'hidden'});
        assert.equal(await page.locator('#work-player-controls').isVisible(),false);
        assert.equal(await page.locator('#work-player-peek-tab').isVisible(),false);
        assert.equal(await page.locator('#work-player[data-mobile-frame]').count(),0);
        await page.locator('.tw-preview').waitFor({state:'detached'});
        await page.waitForTimeout(380);
        const before=await frame.boundingBox();
        await menu();
        // A rapid repeat is ignored, including across different edges.
        await page.touchscreen.tap(12,420);
        assert(await page.locator('#work-player.tw-visible:not(.tw-leaving)').count());
        await page.waitForTimeout(360);
        // The paper slides at full size. Ignoring the second tap must not
        // freeze the sheet halfway through its original movement.
        const lifted=await frame.boundingBox();
        assert.deepEqual({...lifted,y:before.y},before);
        assert(lifted.y>before.height*.45 && lifted.y<before.height*.55,id+' '+lifted.y);
        assert.equal(await page.locator('#tw-close').innerText(),'町へ戻る');
        await singleRim();
        assert.equal(await page.locator('#tw-close').evaluate(e=>e.offsetWidth),108);
        assert(await page.evaluate(async()=> (await document.fonts.load('16px TownMisaki','町へ戻る')).length>0));
        for (const [x,paperX] of [[12,195],[382,345]]){
            await page.touchscreen.tap(paperX,690);
            await page.locator('#tw-close').waitFor({state:'hidden'});
            await page.touchscreen.tap(x,420);
            await page.locator('#tw-close').waitFor();
        }
        await page.touchscreen.tap(45,690);
        await page.locator('#tw-close').waitFor({state:'hidden'});
        const duration=await page.evaluate(()=>window.openDuration);
        console.log(id,Math.round(duration),'ms');
        assert(duration>=900 && duration<1500,id+' '+duration);
        await page.locator('.tw-peeling').waitFor({state:'detached'});
        assert.deepEqual(await frame.boundingBox(),before);
        await frame.evaluate(el=>el.contentWindow.focus());
        await page.locator('#tw-menu').focus(); await page.keyboard.press('Enter');
        await page.waitForFunction(()=>document.activeElement?.id==='tw-close');
        for(const [width,height] of [[320,568],[375,667],[430,932],[844,390],[820,1180],[390,844]]){
            await page.setViewportSize({width,height});
            await page.waitForTimeout(340);
            assert(await page.locator('#tw-close').isVisible());
            await singleRim();
            const f=await frame.boundingBox(),button=await page.locator('#tw-close').boundingBox();
            assert(f.x>=0 && f.x+f.width<=width+1 && f.y>=0 && f.y+f.height<=height+1,id+' '+width);
            assert(button.y>=0 && button.y+button.height<=height && button.height>=44);
            assert.deepEqual(f,{x:0,y:0,width,height},id+' must fill the available viewport');
            assert.equal(await page.locator('#work-player-content').evaluate(el=>getComputedStyle(el).clipPath),'none');
        }
        await page.locator('#tw-close').tap();
        await closed();
        assert.equal(await page.locator('#town-window').isVisible(),false);
        console.log('PASS',id);
    }
    // Hold a real first-screen asset during initial navigation. A shared link keeps
    // one centered sign until the calendar can paint its current month.
    let releaseFrame;
    const gate = new Promise(resolve=>{ releaseFrame=resolve; });
    await page.route('**/diorama-calendar/assets/frame.png*',async route=>{
        await gate;
        await route.continue();
    },{times:1});
    const sign=page.locator('#work-player .work-player-loading-card');
    await page.goto(new URL('?work=diorama-calendar&lang=ja',base).href,{waitUntil:'domcontentloaded'});
    try {
        await sign.waitFor();
        assert.equal(await sign.count(),1);
        assert.match(await sign.innerText(),/DioramaCalendar\s*読み込み中/);
        const box=await sign.boundingBox();
        assert(Math.abs(box.x+box.width/2-195)<2 && Math.abs(box.y+box.height/2-422)<2);
        assert.equal(await frame.getAttribute('aria-busy'),'true');
        assert.equal(await page.locator('.work-player-loading-mark').isVisible(),false);
    } finally { releaseFrame(); }
    await sign.waitFor({state:'hidden'});
    assert.equal(await frame.getAttribute('aria-busy'),'false');
    // A shared calendar URL must show the exhibit, not the hall entrance,
    // before the first edge tap and throughout the fold back into town.
    await visit('diorama-calendar');
    await page.locator('.tw-preview').waitFor({state:'detached'});
    await page.waitForFunction(()=>townClock.frame===null);
    const townView=()=>page.evaluate(()=>{
        const c=getCamera();
        return [currentScene,player.x,player.y,player.dir,c.cameraX,c.cameraY,getNearbyTrigger()?.workId];
    });
    const view=await townView();
    assert.equal(view.at(-1),'diorama-calendar');
    await menu();
    await page.waitForFunction(()=>townClock.frame!==null &&
        document.getElementById('artwork').contentWindow.showingDistrict(currentScene));
    assert.deepEqual(await townView(),view);
    await page.touchscreen.tap(195,690);
    await page.waitForFunction(()=>townClock.frame===null);
    assert.deepEqual(await townView(),view);
    await menu();
    await page.waitForTimeout(650);
    await page.touchscreen.tap(195,4);
    await page.locator('#work-player.tw-leaving').waitFor();
    assert.deepEqual(await townView(),view);
    await closed();
    await page.waitForTimeout(400);
    assert.deepEqual(await townView(),view);

    // Approach from a different point on the same exhibit. This visit and
    // its history entry must keep that point rather than use the shared URL.
    await page.evaluate(()=>{player.x-=8;updateInteractionHint();draw();});
    const walked=await townView();
    assert.equal(walked.at(-1),'diorama-calendar');
    const hint=page.locator('#interaction-hint');
    const sameCenter=async before=>{
        const after=await sign.boundingBox();
        assert(Math.abs(before.x+before.width/2-after.x-after.width/2)<2);
        assert(Math.abs(before.y+before.height/2-after.y-after.height/2)<2);
    };
    await page.locator('#interaction-hint.peek').waitFor();
    const expanded=await hint.boundingBox();
    let releaseEntry;
    const entryGate=new Promise(resolve=>{releaseEntry=resolve});
    await page.route('**/diorama-calendar/index.html*',async route=>{
        await entryGate;
        await route.continue();
    },{times:1});
    await hint.tap();
    try {
        await sign.waitFor();
        await sameCenter(expanded);
    } finally { releaseEntry(); }
    await page.locator('#work-player.tw-ready').waitFor();
    await menu();
    assert.deepEqual(await townView(),walked);
    await page.locator('#tw-close').tap();
    await closed();
    assert.deepEqual(await townView(),walked);
    await page.goForward();
    await page.locator('#work-player.tw-ready').waitFor();
    assert.deepEqual(await townView(),walked);
    await page.goBack();
    await closed();
    assert.deepEqual(await townView(),walked);
    console.log('PASS calendar camera from rim through return, walk-in and history');

    await page.setViewportSize({width:844,height:390});
    await visit('dotweather');
    await page.locator('.tw-preview').waitFor({state:'detached'});
    const weather=await frame.boundingBox();
    for (const [x,y] of [[300,43],[60,43],[340,24]]) {
        // The canvas now fills the window. The forecast controls still live
        // in the centred 360 × 640 scene, including on a wide screen.
        const scale=Math.min(weather.width/360,weather.height/640);
        await page.touchscreen.tap(weather.x+weather.width/2+(x-180)*scale,
            weather.y+weather.height/2+(y-320)*scale);
        await page.waitForTimeout(500);
        assert(await page.locator('#tw-close').isHidden());
    }
    assert.equal(await frame.evaluate(f=>f.contentWindow.townWindowAdapter.state()),'menu');
    await page.touchscreen.tap(12,190);
    await page.locator('#tw-close').tap();
    await closed();
    await page.setViewportSize({width:390,height:844});
    await visit('coffee-factory');
    await page.locator('#tw-close').waitFor({state:'hidden'});
    await page.waitForTimeout(350);
    const touch=await ctx.newCDPSession(page);
    const pull=(type,y)=>touch.send('Input.dispatchTouchEvent',{
        type,touchPoints:y?[{x:195,y}]:[]
    });
    await page.locator('.tw-preview').waitFor({state:'detached'});
    await pull('touchStart',21);
    for(const y of [56,88,115,142])await pull('touchMove',y);
    await pull('touchEnd');
    assert(await page.locator('#tw-close').isHidden());
    await page.locator('#work-player.tw-peeling').waitFor();
    await page.touchscreen.tap(195,600);
    await page.locator('.tw-peeling').waitFor({state:'detached'});
    await menu();
    await pull('touchStart',21);
    await pull('touchMove',145);
    await pull('touchEnd');
    await page.waitForTimeout(380);
    assert(await page.evaluate(()=>window.isWorkPlayerOpen));
    await page.locator('#tw-close').tap();
    await closed();
    console.log('PASS touch exit before brewing');
    await visit('steamclock');
    await page.locator('#tw-close').waitFor({state:'hidden'});
    await frame.evaluate(el=>el.contentWindow.focus());
    await page.locator('#tw-menu').focus(); await page.keyboard.press('Enter');
    await page.waitForFunction(()=>document.activeElement?.id==='tw-close');
    await page.waitForTimeout(5400);
    assert(await page.locator('#tw-close').isVisible());
    await page.keyboard.press('Enter');
    await closed();
    // Switch from touch to keyboard without losing the focused return sign.
    await visit('steamclock');
    await menu();
    await page.locator('#tw-backdrop').focus();
    await page.keyboard.press('Tab');
    await page.waitForFunction(()=>document.activeElement?.id==='tw-close');
    await page.waitForTimeout(5400);
    assert(await page.locator('#tw-close').isVisible());
    await page.keyboard.press('Enter');
    await closed();
    await visit('oden');
    await child.locator('#startGame').tap();
    await page.locator('#tw-close').waitFor({state:'hidden'});
    await page.waitForTimeout(1600);
    await child.locator('#pause').tap();
    await page.waitForTimeout(250);
    assert(await page.locator('#tw-close').isHidden());
    await menu();
    await page.waitForTimeout(650);
    await page.touchscreen.tap(195,4);
    await page.locator('#tw-dialog[open]').waitFor();
    assert(await page.locator('#tw-close').isHidden());
    await page.locator('#tw-cancel').tap();
    await child.locator('#resume').tap();
    await page.locator('#tw-close').waitFor({state:'hidden'});
    await child.locator('#pause').tap();
    await page.waitForTimeout(250);
    assert(await page.locator('#tw-close').isHidden());
    await menu();
    await page.locator('#tw-close').tap();
    await page.locator('#tw-ok').tap();
    await closed();
    // A late save module must still install the exit guard after iframe load.
    await page.route('**/works/ambertime/v69/formal-storage.mjs*',async route=>{
        await new Promise(resolve=>setTimeout(resolve,900));
        await route.continue();
    });
    await page.evaluate(()=>launchWork(getWorkById('ambertime')));
    await page.locator('#work-player.tw-ready[data-window=ambertime]').waitFor();
    await menu();
    await frame.evaluate(el=>{
        const a=el.contentWindow.townWindowAdapter;
        a.beforeClose=()=>new Promise(resolve=>{window.completeCheck=resolve});
    });
    await page.evaluate(()=>history.back());
    await page.waitForFunction(()=>window.completeCheck!==undefined);
    await page.evaluate(()=>history.forward());
    await page.waitForFunction(()=>TownRoutes.requested()==='ambertime');
    await page.evaluate(()=>window.completeCheck(true));
    await page.waitForFunction(()=>!document.querySelector('#work-player-frame').inert);
    await frame.evaluate(el=>{el.contentWindow.townWindowAdapter.beforeClose=async()=>false});
    await page.locator('#tw-close').tap();
    await page.waitForFunction(()=>document.querySelector('#tw-status').textContent.includes('できません'));
    assert(await frame.isVisible());
    await frame.evaluate(el=>{el.contentWindow.townWindowAdapter.beforeClose=async()=>true});
    await page.locator('#tw-close').tap();
    await closed();
    // The tourist office is a street facility, so the WORKS loop cannot cover it.
    await page.goto(new URL('?place=yumado_street_map&lang=ja',base).href,{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.YUMANIWA_ARRIVAL_READY && currentScene==='yumado_street_map');
    await page.locator('#town-loading-layer.visible').waitFor({state:'detached'});
    await page.waitForFunction(()=>!document.querySelector('#town-opening, #speech[data-typing]'));
    if(await page.evaluate(()=>isMessageOpen))await page.locator('#message-window').tap();
    await page.waitForFunction(()=>canControlTownPlayer());
    const door=await page.evaluate(()=>{
        const cam=getCamera(),r=document.getElementById('game-canvas').getBoundingClientRect();
        return {x:(104-cam.cameraX)*r.width/cam.viewW,y:(101-cam.cameraY)*r.height/cam.viewH};
    });
    let releaseOffice;
    const officeGate=new Promise(resolve=>{releaseOffice=resolve});
    await page.route('**/yumaniwa-tourist-desk/index.html*',async route=>{
        await officeGate;
        await route.continue();
    },{times:1});
    await page.locator('#game-canvas').tap({position:door});
    try {
        await sign.waitFor();
        assert.match(await sign.innerText(),/観光協会\s*読み込み中/);
        await sameCenter(await hint.boundingBox());
        const exit=page.locator('#work-player.tw-pending[data-yunowa="town"] #tw-close');
        await exit.waitFor();
        assert.equal(await exit.evaluate(el=>getComputedStyle(el,'::before').width),'16px');
        await singleRim();
    } finally { releaseOffice(); }
    await sign.waitFor({state:'hidden'});
    await page.locator('#work-player[data-window="yumaniwa-tourist-desk"].visible').waitFor();
    const position=()=>page.evaluate(()=>[currentScene,player.x,player.y,player.dir,getNearbyTrigger()?.id]);
    const origin=await position();
    assert.equal(origin.at(-1),'yumado_desk');
    await page.waitForFunction(()=>window.displayedWork==='yumaniwa-tourist-desk' && window.openDuration>0);
    assert.equal(await child.locator('#visitor-exit').count(),0);
    assert.equal(await page.locator('#work-player[data-mobile-frame]').count(),0);
    await singleRim();
    const room=await frame.boundingBox();
    // A short drag can stay open, then return to the same desk.
    await pull('touchStart',4);
    for(const y of [65,126,212])await pull('touchMove',y);
    await pull('touchEnd');
    await page.locator('#work-player.tw-hand.tw-peeling').waitFor();
    await page.waitForTimeout(450);
    assert.equal(await page.locator('#tw-close').isVisible(),false);
    assert(await page.locator('#tw-line').isVisible());
    assert.deepEqual(await position(),origin);
    await page.touchscreen.tap(195,690);
    await page.locator('.tw-peeling').waitFor({state:'detached'});
    assert.deepEqual(await frame.boundingBox(),room);
    await page.touchscreen.tap(12,420);
    await page.locator('#tw-close').waitFor();
    await singleRim();
    await page.waitForFunction(()=>document.getElementById('work-player-frame').getBoundingClientRect().x>150);
    const turned=await frame.boundingBox();
    assert.deepEqual({...turned,x:room.x},room);
    await page.waitForTimeout(4100);
    assert(await page.locator('#tw-close').isVisible());
    await page.locator('#town-window.tw-fading').waitFor({state:'attached',timeout:2000});
    assert.equal(await page.evaluate(()=>document.elementFromPoint(195,798).id),'town-window');
    await page.locator('#town-window.tw-fading').waitFor({state:'detached'});
    await page.locator('.tw-peeling').waitFor({state:'detached'});
    assert(await page.evaluate(()=>isWorkPlayerOpen));
    assert.deepEqual(await frame.boundingBox(),room);
    await menu();
    await page.touchscreen.tap(195,690);
    await page.locator('#tw-close').waitFor({state:'hidden'});
    await page.locator('.tw-peeling').waitFor({state:'detached'});
    await menu();
    // The first gap is too short. A burst lasting over 500 ms must
    // still not exit until there is a quiet interval between taps.
    for (let i=0;i<4;i++){
        await page.waitForTimeout(155);
        await page.touchscreen.tap(195,4);
    }
    assert(await page.locator('#work-player.tw-visible:not(.tw-leaving)').count());
    await page.waitForTimeout(650);
    await page.touchscreen.tap(195,4);
    await closed();
    await page.waitForTimeout(2000);
    assert.deepEqual(await position(),origin);
    assert.equal(await page.locator('#interaction-hint.peek').count(),0);
    assert.equal(await page.locator('#work-player[data-window]').count(),0);
    // The entrance rug uses the host exit, preserving the street position.
    await page.locator('#game-canvas').tap({position:door});
    await page.locator('#work-player[data-window="yumaniwa-tourist-desk"].tw-preview').waitFor();
    await page.locator('#work-player.tw-preview').waitFor({state:'detached'});
    const roomCanvas=child.locator('#room');
    const mat=await roomCanvas.evaluate(el=>{
        const api=el.ownerDocument.defaultView.YumaniwaRoom;
        const {camera:c,viewport:v}=api.inspect(),r=api.bounds('rug-1');
        const x=r.x+r.w/2,y=r.y+r.h/2;
        if(api.hit(x,y)!=='rug-1')throw Error('Mat is obstructed');
        return {x:el.clientWidth*((x-c.x)*c.zoom/v.w+.5),y:el.clientHeight*((y-c.y)*c.zoom/v.h+.5)};
    });
    await roomCanvas.tap({position:mat});
    await closed();
    await page.waitForFunction(()=>canControlTownPlayer());
    assert.deepEqual(await position(),origin);
    await page.waitForTimeout(2000);
    // Re-enter through the same street door and peel all the way out.
    await page.locator('#game-canvas').tap({position:door});
    await page.locator('#work-player[data-window="yumaniwa-tourist-desk"].tw-preview').waitFor();
    await pull('touchStart',4);
    for(const y of [96,305,535,738])await pull('touchMove',y);
    await pull('touchEnd');
    await closed();
    await page.waitForFunction(()=>canControlTownPlayer());
    assert.deepEqual(await position(),origin);
    await page.goto(new URL('works/yumaniwa-tourist-desk/index.html',base).href,{waitUntil:'domcontentloaded'});
    await page.locator('#visitor-exit:visible').waitFor();
    console.log('PASS tourist office street visit, return and standalone exit');
    assert.deepEqual(errors,[]);
    console.log('PASS single rim, resume, close confirmation, history reversal and save gate');
} finally {await browser.close()}
