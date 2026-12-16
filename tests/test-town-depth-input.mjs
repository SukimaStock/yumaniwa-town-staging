// Serve the town root, then node tests/test-town-depth-input.mjs http://127.0.0.1:8044/
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { chromium, webkit } = createRequire(import.meta.url)('playwright');
const browser = process.env.WEBKIT_PATH ? await webkit.launch({executablePath: process.env.WEBKIT_PATH})
    : await chromium.launch({executablePath: process.env.CHROMIUM_PATH});
const base = new URL(process.argv[2]);
const errors = [];
const station = 'station_plaza', street = 'yumado_street_map', alley = 'tomogushi_alley_map';
const road = 'recreation_road_map', slope = 'onsen_slope_map', hall = 'leisure_center_map';

async function visit(lang='ja') {
    const page = await browser.newPage({viewport:{width:390,height:675}, deviceScaleFactor:3,
        isMobile:true, hasTouch:true, reducedMotion:'reduce'});
    page.setDefaultTimeout(15000);
    await page.route('**/*', route=>new URL(route.request().url()).origin===base.origin ? route.continue() : route.abort());
    page.on('pageerror', e=>{errors.push(e.message);console.error(e.message)});
    await page.goto(new URL('?lang='+lang,base).href,{waitUntil:'load'});
    await page.waitForFunction(()=>window.YUMANIWA_ARRIVAL_READY && isMessageOpen && document.body.dataset.art);
    await page.locator('#message-window').tap();
    await page.waitForFunction(()=>canControlTownPlayer() && !document.querySelector('#town-loading-layer.visible'));
    return page;
}
async function enter(page, id) {
    await page.evaluate(async id=>{
        const art=document.getElementById('artwork').contentWindow;
        await art.prepareDistrict(id);
        changeScene(id);
        draw();
    },id);
    await page.waitForFunction(id=>currentScene===id && canControlTownPlayer(),id);
}
try {
    const page=await visit();
    // Map coordinates are the centre of the traveller's soles. Compare the
    // same pixel under both lighting states, with scenery alone, behind and
    // in front. The front pose at a boundary tests rendering in isolation.
    for (const [id,samples] of [
        [alley,[[78,293,308,78,290],[311,293,308,311,290],[286,320,344,286,318],[152,320,null,152,314]]],
        [street,[[104,272,294,104,269],[104,290,298,104,284],[210,84,104,210,80],
            [74,276,294,74,270],[74,306,324,74,300],[292,118,134,292,112],
            [210,272,294,210,268],[318,274,294,318,268]]],
        [road,[[284,206,222,284,204]]],
        [slope,[[154,263,280,155,257],[230,263,280,228,257]]]
    ]) {
        await enter(page,id);
        const failures=await page.evaluate(samples=>{
            const art=document.getElementById('artwork').contentWindow, now=performance.now();
            const failures=[];
            for (const time of [720,1170]) for(const [x,back,front,u,v] of samples) {
                function pixel(y) {
                    Object.assign(player,{x:x-8,y:y-16,dir:'down',isMoving:false});
                    return art.picture(currentScene,player,time,now).getContext('2d').getImageData(u,v,1,1).data.join();
                }
                const empty=pixel(-64);
                if (pixel(back)!==empty || (front!==null && pixel(front)===empty)) failures.push({x,back,front,u,v,time});
            }
            return failures;
        },samples);
        assert.deepEqual(failures,[],id+' foreground pixels '+JSON.stringify(failures));
    }
    console.log('PASS hanging objects, flower beds, bridge rail and stone lanterns by day and night');

    // Hiding behind the buildings is intentional. No outline or forced visibility.
    await enter(page,street);
    for(const x of [104,312]) {
        assert.equal(await page.evaluate(x=>{
            const art=document.getElementById('artwork').contentWindow,now=performance.now();
            function pixels(y) {
                Object.assign(player,{x:x-8,y:y-16,dir:'down',isMoving:false});
                return art.picture(currentScene,player,720,now).getContext('2d').getImageData(x-9,60,18,32).data;
            }
            const base=pixels(-64), behind=pixels(92);
            return !checkCollision(player.x,player.y) && behind.every((v,i)=>v===base[i]);
        },x),true,'natural concealment at '+x);
    }
    console.log('PASS both buildings still hide the traveller');

    // Replay every previously trapped directional stop using actual movement
    // updates. The route must finish without stepping into a collision.
    for (const [id,columns,rows,goal] of [
        [alley,[288,290,292,294,296,298],[320],[14,15]],
        [alley,[70,78,88,90,102,108],[304,312,320],[14,15]],
        [street,[80,192,288].flatMap(x=>Array.from({length:24},(_,i)=>x+2*i)),[54,56,58],[10,10]],
        [hall,[60,62,282,284,286,346,348,350],[324,326,328],[7,12]]
    ]) {
        await enter(page,id);
        const result=await page.evaluate(({columns,rows,goal})=>{
            const flow=YUMANIWA_TOWN_INTERACTION;
            for(const x of columns) for(const y of rows) {
                Object.assign(player,{x:x-8,y:y-16});
                if(checkCollision(player.x,player.y)||!flow.requestGroundMove(...goal))return ['start',x,y];
                for (let n=0;n<500&&flow.getRequest();n++) {
                    flow.update();
                    if(checkCollision(player.x,player.y))return ['collision',x,y];
                }
                if(flow.getRequest() || getPlayerTile().x!==goal[0] || getPlayerTile().y!==goal[1])return ['end',x,y];
            }
            return 'ok';
        },{columns,rows,goal});
        assert.equal(result,'ok',id+' '+JSON.stringify(result));
    }
    console.log('PASS all 264 starts reach open ground');
    await enter(page,alley);
    assert.equal(await page.evaluate(()=>[13,14,15].every(x=>[16,17,18].every(y=>isWalkableTile(x,y)))),true);
    // The old boxes must not leave an invisible wall. Keep the stop at
    // the edge of the lane, just before the first row of tiles (y=323).
    const clearance=await page.evaluate(()=>{
        const free=(x,y)=>!checkCollision(x-8,y-16);
        Object.assign(player,{x:90-8,y:266-16,dir:'down',isMoving:false});
        dpad.down=true;
        for(let step=0;step<40;step++)update();
        dpad.down=false;
        update();
        return [player.y+16,free(291,313),free(78,295),free(90,322)];
    });
    assert.deepEqual(clearance,[320,true,false,false],'alley eaves and relocated planters');
    await enter(page,slope);
    for(const x of [8,15]) {
        const path=await page.evaluate(x=>{
            const start=getPlayerTile();
            return findPath(start.x,start.y,x,16);
        },x);
        assert(path?.length && path.every(tile=>tile.y<23),'slope route must not use the plaza exit');
    }
    await page.close();
    console.log('PASS clear alley ground and both slope approaches');

    // The guide is clear on entry. The calendar and sign also work through pad gaps.
    for (const [id,x,y,u,v,trigger,lang] of [
        [hall,300,154,300,257,'leisure_work_diorama_calendar','ja'],
        [hall,200,64,192,132,'leisure_catalog','en'],
        [station,130,118,130,252,'town_update_history_sign','ja']
    ]) {
        const touch=await visit(lang);
        const originalPad=await touch.locator('#dpad').boundingBox();
        await enter(touch,id);
        assert.deepEqual(await touch.locator('#dpad').boundingBox(),originalPad);
        if(id===hall && lang==='ja') {
            // Away from a display, resting a thumb in the centre must do nothing.
            const pad=await touch.locator('#dpad').boundingBox();
            await touch.touchscreen.tap(pad.x+pad.width/2,pad.y+pad.height/2);
            assert.equal(await touch.evaluate(()=>YUMANIWA_TOWN_INTERACTION.getRequest()),null);
        }
        const [sx,sy,target]=await touch.evaluate(([x,y,u,v])=>{
            Object.assign(player,{x:x-8,y:y-16});
            draw();
            const r=canvas.getBoundingClientRect(),c=getCamera();
            const sx=r.left+(u-c.cameraX)*r.width/c.viewW,sy=r.top+(v-c.cameraY)*r.height/c.viewH;
            return [sx,sy,document.elementFromPoint(sx,sy).id];
        },[x,y,u,v]);
        assert.equal(target,trigger==='leisure_catalog'?'game-canvas':'dpad');
        if(id===station) {
            // Here the up arrow itself is on the sign. It must still move the
            // traveller rather than starting a second approach to the sign.
            await touch.evaluate(()=>{player.y=130-16;draw()});
            const arrow=await touch.locator('#btn-up').boundingBox();
            await touch.mouse.move(arrow.x+arrow.width/2,arrow.y+arrow.height/2);
            await touch.mouse.down();
            await touch.waitForFunction(()=>dpad.up && player.y+16<130);
            await touch.mouse.up();
            assert.equal(await touch.evaluate(()=>YUMANIWA_TOWN_INTERACTION.getRequest()),null);
            await touch.evaluate(()=>{player.y=118-16;draw()});
        }
        await touch.touchscreen.tap(sx,sy);
        await touch.waitForFunction(t=>YUMANIWA_TOWN_INTERACTION.getRequest()?.arrival.triggerId===t,trigger);
        await touch.waitForFunction(t=>t==='leisure_work_diorama_calendar'?isWorkPlayerOpen:
            currentDestinationId===(t==='leisure_catalog'?'leisure_catalog':'town_update_history'),trigger);
        await touch.close();
    }
    assert.deepEqual(errors,[]);
    console.log('PASS guide clear on entry and transparent thumb rest permits calendar and sign activation');
} finally { await browser.close(); }
