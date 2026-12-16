// Serve the town root and run node tests/test-town-reaction-overlap.mjs http://127.0.0.1:8044/
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {chromium, webkit} = createRequire(import.meta.url)('playwright');
const base = new URL(process.argv[2]);
const browser = process.env.WEBKIT_PATH ? await webkit.launch({executablePath:process.env.WEBKIT_PATH})
    : await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
try {
    const page = await browser.newPage({viewport:{width:390,height:730}, isMobile:true,
        hasTouch:true, deviceScaleFactor:3, reducedMotion:'no-preference'});
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.route('**/*', r => new URL(r.request().url()).origin === base.origin ? r.continue() : r.abort());
    await page.goto(new URL('?lang=ja',base).href);
    await page.waitForFunction(() => window.YUMANIWA_ARRIVAL_READY && document.body.dataset.art);
    if (await page.evaluate(() => isMessageOpen)) await page.locator('#message-window').tap();
    await page.waitForFunction(() => canControlTownPlayer() && playerSprites.stand.right.naturalWidth &&
        ['up','down','left','right'].every(dir=>townMotionCells(dir,0)));
    const results=await page.evaluate(async()=>{
        const art=document.getElementById('artwork').contentWindow;
        const plaza='station_plaza', road='recreation_road_map', street='yumado_street_map';
        const alley='tomogushi_alley_map', slope='onsen_slope_map', hall='leisure_center_map';
        await Promise.all([plaza,road,street,alley,slope,hall].map(id=>art.prepareDistrict(id)));
        const stop=townStillness, original=window.paintActor;
        let now=performance.now(), pose;
        const show=snackArt.show, watch=snackArt.watch;
        snackArt.show=function(...args){
            const drawn=show(...args);
            if(drawn)pose.action='taste';
            return drawn;
        };
        snackArt.watch=function(...args){
            const drawn=watch(...args);
            if(drawn)pose.action=args[1];
            return drawn;
        };
        window.paintActor=function(d,station,rest,fish,moment){
            pose={seated:!!rest?.seated,kind:moment?.kind};
            return original(...arguments);
        };
        function sample(scene,x,y,dir){
            changeScene(scene);
            Object.assign(player,{x:x-8,y:y-16,isMoving:false,dir});
            draw();
            stop.reset();
            stop.step(now+=50);
            const row={id:getNearbyTrigger()?.id};
            for(let i=1;i<=80;i++){
                stop.step(now+=100);
                if(![1,40,61,80].includes(i))continue;
                pose=null;
                art.picture(scene,player,720,now);
                row[i]={...pose,flock:stop.age('flock'),cat:stop.age('cat'),hello:!!stop.greeting,
                    preview:document.getElementById('interaction-hint').classList.contains('peek'),
                    notice:!document.getElementById('field-note').hidden};
            }
            return row;
        }
        const before=sample(road,232,82,'right');
        YumaniwaMemory.recordWorkOpen('orbit');
        YumaniwaMemory.recordWorkOpen('by-the-way');
        return [before,sample(plaza,108,210,'down'),sample(plaza,188,168,'right'),sample(plaza,306,156,'right'),
            sample(road,232,82,'right'),sample(street,98,128,'up'),sample(street,306,128,'up'),
            sample(slope,216,118,'up'),sample(alley,282,254,'up'),sample(hall,299,327,'up')];
    });
    const [bank,sign,map,bench,globe,desk,still,slope,cart,hall]=results;
    assert.deepEqual(results.map(r=>r.id),[undefined,'town_update_history_sign','tourist_map',
        'station_ghost_npc_trigger','mini_orbit','yumado_desk','yumado_still','onsen_notice',
        'alley_oden_work','mini_by-the-way']);
    for(const r of [sign,globe,desk,still,cart,hall])assert(r[40].preview,r.id);
    assert(sign[40].flock>3 && map[40].flock>3);
    assert(bench[40].hello && !bench[40].seated && bench[61].seated);
    assert.equal(bank[40].action,'fish');
    assert.equal(globe[40].action,'fish');
    for(const r of [desk,still])assert.equal(r[40].kind,'flower');
    assert(slope[40].notice && slope[40].kind==='mist');
    assert(cart[40].cat>3 && cart[40].action==='taste');
    assert.equal(cart[80].action,'cat');
    assert.deepEqual(errors,[]);
    console.log('PASS guides, local reactions and player poses across six districts');
} finally {await browser.close()}
