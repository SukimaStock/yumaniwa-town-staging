// node tests/test-turn-audio.mjs http://127.0.0.1:8000/
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
const {chromium} = createRequire(import.meta.url)('playwright');
const base = new URL(process.argv[2]);
assert(['localhost','127.0.0.1','[::1]'].includes(base.hostname));
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH});

async function grill(page,f) {
    const cdp = await page.context().newCDPSession(page);
    const rect = await f.locator('#game').boundingBox();
    const [pvp,meat,stick,lane,cancel] = await f.evaluate(rect=>
        [getTitleLayout().btnPvp,getButtonBounds(0),getButtonBounds(1),getLaneBounds(0),getCancelButtonBounds()].map(b=>({
            x:rect.x+(b.x+b.w/2)*rect.width/LAYOUT.CANVAS_WIDTH,
            y:rect.y+(b.y+b.h/2)*rect.height/LAYOUT.CANVAS_HEIGHT
        })),rect);
    const start = (...points)=>cdp.send('Input.dispatchTouchEvent',{type:'touchStart',
        touchPoints:points.map((p,i)=>({...p,id:i+1}))});
    const release = ()=>cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    const ready = ()=>f.waitForFunction(()=>state.gameMode==='pvp'&&!isInputLocked());
    const board = ()=>f.evaluate(()=>[state.currentPlayer,state.buildMode,...state.players.map(p=>p.resources)]);
    await page.touchscreen.tap(pvp.x,pvp.y);
    await ready();
    // Give both players a piece of meat with normal, alternating taps.
    for(let i=0;i<2;i++){
        await page.touchscreen.tap(meat.x,meat.y);
        await ready();
    }
    assert.deepEqual((await board()).slice(2),[1,1]);
    // Keep the left finger down across the turn and add the right finger.
    await start(meat);
    await ready();
    const before = await board();
    await start(meat,stick);
    await ready();
    assert.deepEqual(await board(),[before[0],'sapling',...before.slice(2)]);
    await release();
    await page.touchscreen.tap(cancel.x,cancel.y);
    await ready();
    assert.deepEqual(await board(),before);
    // Hold the right button, select a lane and wait for the next turn.
    await start(stick);
    await ready();
    await start(stick,lane);
    await ready();
    const next = await board();
    // A new contact on empty space must not repeat the old action.
    const blank = {x:rect.x+15,y:rect.y+130};
    await start(stick,lane,blank);
    await page.waitForTimeout(330);
    assert.deepEqual(await board(),next);
    await start(stick,lane,blank,meat);
    await release();
    await ready();
    const expected = next.slice(2);
    expected[next[0]-1]++;
    assert.deepEqual((await board()).slice(2),expected);
}

async function audio(page,f,id) {
    const masala = id==='rojiura-masala';
    const label = ()=>f.evaluate(()=>[document.documentElement.lang,document.querySelector('canvas').ariaLabel]);
    assert.equal((await label())[0],'ja');
    await page.touchscreen.tap(masala?359:69,98);
    await f.waitForFunction(()=>document.documentElement.lang==='en');
    assert.match((await label())[1],masala?/Masala/:/Junkissa/);
    await page.touchscreen.tap(195,masala?428:723);
    if(masala) {
        await page.waitForTimeout(2800);
        await page.touchscreen.tap(195,400);
    }
    await f.waitForFunction(()=>townWindowAdapter.canPause());
    await f.waitForFunction(()=>window.SSE ? RojiuraSound.getBgmSource()==='file' :
        Object.keys(jdInitSoundFileState().loopSources).length===2);
    await f.evaluate(()=>{
        window.graph=window.SSE ? SSE.audio.ctx : JD.audioContext;
        window.flip=hide=>{
            Object.defineProperty(document,'hidden',{value:hide,configurable:true});
            document.dispatchEvent(new Event('visibilitychange'));
        };
    });
    const check = state=>f.waitForFunction(state=>graph.state===state,state);
    await check('running');
    for(let i=0;i<2;i++){
        await f.evaluate(()=>flip(true));
        await check('suspended');
        await f.evaluate(()=>{dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true}));flip(false);});
        await page.waitForTimeout(100);
        assert.equal(await f.evaluate(()=>graph.state),'suspended');
        await f.evaluate(()=>dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true})));
        await check('running');
    }
    await f.evaluate(()=>flip(true));
    await check('suspended');
    await f.evaluate(()=>{flip(false);flip(true);});
    await page.waitForTimeout(150);
    assert.equal(await f.evaluate(()=>graph.state),'suspended');
    await f.evaluate(()=>flip(false));
    await check('running');
    await f.evaluate(()=>{townWindowAdapter.pause();flip(true);});
    await check('suspended');
    await f.evaluate(()=>flip(false));
    await page.waitForTimeout(200);
    assert.deepEqual(await f.evaluate(()=>[townWindowAdapter.state(),graph.state]),['pause','suspended']);
    await f.evaluate(()=>townWindowAdapter.resume());
    await check('running');
    if(masala) {
        await f.evaluate(()=>{RojiuraSound.setLevel(0);flip(true);});
        await check('suspended');
        await f.evaluate(()=>flip(false));
        await check('running');
        assert.equal(await f.evaluate(()=>SSE.audio.masterGain.gain.value),0);
    }
}

try {
    for(const id of ['yakitori-wars','rojiura-masala','junkissa-dive']){
        const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true,
            locale:'ja-JP',serviceWorkers:'block',reducedMotion:'reduce'});
        page.setDefaultTimeout(20000);
        await page.route('**/*',route=>new URL(route.request().url()).origin===base.origin?route.continue():route.abort());
        if(id==='junkissa-dive') await page.addInitScript(()=>{
            if(location.pathname.includes('/works/junkissa-dive/'))
                Object.defineProperty(document,'hidden',{configurable:true,value:true});
        });
        await page.goto(new URL('?work='+id+'&lang=ja',base).href);
        await page.locator('#work-player.tw-ready:not(.tw-preview)').waitFor();
        const f=await (await page.locator('#work-player-frame').elementHandle()).contentFrame();
        await page.waitForTimeout(850);
        if(id==='junkissa-dive') {
            await f.waitForFunction(()=>jdInitSoundFileState().deferredSounds.has('open'));
            assert.equal(await f.evaluate(()=>!!jdInitSoundFileState().failed.open),false);
            await f.evaluate(()=>{
                delete document.hidden;
                document.dispatchEvent(new Event('visibilitychange'));
            });
            await f.waitForFunction(()=>!!jdInitSoundFileState().buffers.open);
        }
        if(id==='yakitori-wars') await grill(page,f);
        else await audio(page,f,id);
        console.log('PASS',id);
        await page.close();
    }
} finally { await browser.close(); }
