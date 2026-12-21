// Serve the town root, then node tests/test-town-mini-cabinet.mjs http://127.0.0.1:8044/
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {chromium, webkit} = createRequire(import.meta.url)('playwright');
const base = new URL(process.argv[2]);
const browser = process.env.WEBKIT_PATH ? await webkit.launch({executablePath:process.env.WEBKIT_PATH})
    : await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
try {
    const page = await browser.newPage({viewport:{width:390,height:730}, deviceScaleFactor:3,
        isMobile:true, hasTouch:true, reducedMotion:'reduce'});
    const errors = [];
    page.on('pageerror', e=>errors.push(e.message));
    page.setDefaultTimeout(10000);
    await page.route('**/*', r=>new URL(r.request().url()).origin===base.origin ? r.continue() : r.abort());
    // Test the town's player handoff without running the embedded game.
    await page.route('**/works/by-the-way/index.html*', r=>r.fulfill({contentType:'text/html', body:'<!doctype html><main>By the Way.</main><script>window.townWindowAdapter={state:()=>"title"}</script>'}));
    await page.goto(new URL('?lang=ja', base).href);
    await page.waitForFunction(()=>window.YUMANIWA_ARRIVAL_READY && document.body.dataset.art && !document.querySelector('#town-opening'));
    if(await page.evaluate(()=>isMessageOpen))await page.locator('#message-window').tap();
    await page.waitForFunction(()=>canControlTownPlayer());
    await page.evaluate(()=>document.getElementById('artwork').contentWindow.prepareDistrict('leisure_center_map'));

    // Walk right from the central aisle and down towards the shelf. Use the
    // same directional inputs both before and after unlocking the cabinet.
    async function approach(x=193, y=304, moves=[['right',53],['down',30]]) {
        return page.evaluate(({x,y,moves})=>{
            Object.assign(player,{x:x-8,y:y-16,dir:'down',isMoving:false});
            if(checkCollision(player.x,player.y))throw Error('invalid starting position');
            draw();
            for (const [dir,count] of moves) {
                dpad[dir]=true;
                for(let i=0;i<count;i++)update();
                dpad[dir]=false;
            }
            update();
            draw();
            return {x:player.x+8,y:player.y+16,trigger:getNearbyTrigger()?.id,
                blocked:checkCollision(player.x,player.y)};
        },{x,y,moves});
    }
    async function expectGame() {
        await page.waitForFunction(()=>isWorkPlayerOpen && currentWorkId==='by-the-way' && displayedWork===currentWorkId);
        assert.match(await page.locator('#work-player-frame').getAttribute('src'), /\/works\/by-the-way\/index\.html/);
        await page.evaluate(()=>closeWorkPlayer());
        await page.waitForFunction(()=>canControlTownPlayer());
    }
    await page.evaluate(()=>changeScene('leisure_center_map'));
    const hidden=await approach();
    assert.equal(hidden.x,299);
    assert.equal(hidden.y,328,'no invisible cabinet on a first visit');
    assert.notEqual(hidden.trigger,'mini_by-the-way');
    // Open the game from a menu in the same room. Collision must follow the
    // new history without requiring a scene change.
    await page.evaluate(()=>launchWork(getWorkById('by-the-way')));
    await expectGame();
    assert(await page.evaluate(()=>!checkCollision(player.x,player.y) && player.y+16<=306),
        'first appearance must not trap the player inside the cabinet');
    const shown=await approach();
    assert.equal(shown.x,299);
    assert.equal(shown.trigger,'mini_by-the-way');
    assert.equal(shown.blocked,false);
    assert(shown.y<=306,'the cabinet must not cover the traveller (feet at '+shown.y+')');
    await page.locator('#interaction-hint.visible').tap();
    await expectGame();

    await page.evaluate(()=>{changeScene('station_plaza');changeScene('leisure_center_map')});
    for(const [x,dir] of [[282,'right'],[316,'left']]) {
        const side=await approach(x,320,[[dir,12]]);
        assert.equal(side.trigger,'mini_by-the-way');
        assert.equal(side.blocked,false);
        assert(dir==='right'?side.x<=286:side.x>=312,'cannot pass through the visible cabinet');
    }

    // A direct tap must still work from outside the proximity trigger.
    const [x,y]=await page.evaluate(()=>{
        Object.assign(player,{x:245-8,y:294-16,isMoving:false});
        draw();
        if(checkCollision(player.x,player.y) || getNearbyTrigger()?.id==='mini_by-the-way')throw Error('invalid tap start');
        const r=canvas.getBoundingClientRect(),c=getCamera();
        return [r.left+(299-c.cameraX)*r.width/c.viewW,r.top+(317-c.cameraY)*r.height/c.viewH];
    });
    await page.touchscreen.tap(x,y);
    await expectGame();
    assert.deepEqual(errors,[]);
    console.log('PASS cabinet history, shelf approach, nearby action and direct tap');
} finally { await browser.close(); }
