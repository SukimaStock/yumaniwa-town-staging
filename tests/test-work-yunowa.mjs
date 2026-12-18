// node tests/test-work-yunowa.mjs http://127.0.0.1:8000/yumaniwa-town-staging/
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {chromium} = createRequire(import.meta.url)('playwright');
const base = new URL(process.argv[2]);
assert(['localhost','127.0.0.1','[::1]'].includes(base.hostname));
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
try {
    const page = await browser.newPage({viewport:{width:390,height:844}, hasTouch:true,
        isMobile:true, locale:'ja-JP', reducedMotion:'no-preference'});
    await page.context().route('**/*', r => new URL(r.request().url()).origin === base.origin ? r.continue() : r.abort());
    const errors = [], stationRequests = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('request', req => {
        if (req.url().includes('/assets/yunowa-08-')) stationRequests.push(req.url());
    });
    page.setDefaultTimeout(12000);
    // Time the actual handoff on both direct visits, excluding network waits.
    await page.addInitScript(() => {
        if (window !== top) return;
        const times = window.directTempo = {};
        const observer = new MutationObserver(() => {
            const player = document.getElementById('work-player');
            if (player?.dataset.yunowa !== 'direct') return;
            const now = performance.now();
            if (player.classList.contains('tw-entering')) {
                times.start ??= now;
                if (!document.getElementById('tw-imprint')) times.street ??= now;
                if (!document.getElementById('tw-line').hidden) times.unfold ??= now;
            } else if (times.start !== undefined) {
                times.end = now;
                observer.disconnect();
            }
        });
        observer.observe(document, {subtree:true,childList:true,attributeFilter:['class','hidden']});
    });
    async function checkDirectTempo() {
        const {start, street, unfold, end} = await page.evaluate(() => directTempo);
        // Up to 200ms of the 1040ms sign can overlap loading. Allow for frame scheduling.
        assert(street-start >= 1040-200-75 && street-start < 1040+350, 'sign '+(street-start));
        assert(unfold-street > 0 && unfold-start >= 1260-200-75, 'doorstep '+(unfold-street));
        assert(end-start >= 1770-200-75 && end-start < 1770+350, 'entrance '+(end-start));
    }
    const visit = path => page.goto(new URL(path,base).href, {waitUntil:'domcontentloaded'});
    const preview = page.locator('#work-player[data-window="oden"].tw-preview');
    const line = page.locator('#tw-line');
    const content = page.locator('#work-player-content');
    const closed = () => page.waitForFunction(() => !window.isWorkPlayerOpen);
    const imprintVisible = () => {
        const mark = document.getElementById('tw-imprint');
        return !!mark?.checkVisibility({checkOpacity:true, checkVisibilityCSS:true});
    };
    async function checkPreview(kind) {
        await preview.waitFor();
        assert.equal(await preview.getAttribute('data-yunowa'), kind);
        assert.equal(await page.locator('#town-opening').count(), 0);
        if (kind === 'town') {
            assert.equal(await page.evaluate(imprintVisible), false);
            return;
        }
        await page.waitForFunction(imprintVisible);
        const mark = page.locator('#tw-imprint');
        assert.equal(await mark.getAttribute('aria-hidden'), 'true');
        assert.equal(await mark.evaluate(el => getComputedStyle(el).pointerEvents), 'none');
        assert.equal(await page.evaluate(() => YumaniwaMemory.hasFlag('yunowaOpeningSeen')), false);
    }
    async function checkMark(button, label, width) {
        assert.deepEqual(await button.evaluate(el => {
            const seal = getComputedStyle(el,'::before');
            return [el.innerText, el.ariaLabel, el.offsetWidth, el.offsetHeight,
                seal.content !== 'none', seal.width, seal.height];
        }), [label,label,width,48,true,'16px','16px']);
    }
    async function checkReturn(label, width) {
        await page.touchscreen.tap(195,4);
        const button = page.locator('#work-player.tw-visible #tw-close');
        await button.waitFor();
        assert.equal(await page.evaluate(imprintVisible), false);
        await checkMark(button,label,width);
        await button.tap();
        await closed();
    }

    // A vertical slice crosses two moving paper edges, not a frame around
    // the viewport. Sample both in one paint, while the iframe is full size.
    const day = [175,59,36], night = [255,223,173];
    async function checkFold(id,rgb) {
        const result = await page.waitForFunction(rgb => {
            const el = document.getElementById('tw-line');
            if (el.hidden) return false;
            const g = el.getContext('2d'), w = el.width, h = el.height;
            if (!w || !h) return false;
            const ink = g.getImageData(w>>1,0,1,h).data, hits = [];
            for (let i=0; i<ink.length; i+=4) {
                if (ink[i+3]===255 && rgb.every((c,k)=>c===ink[i+k])) hits.push(i/4);
            }
            if (hits.length!==2 || hits[0]<10 || hits[1]>h-10 || hits[1]-hits[0]<30) return false;
            const frame = document.getElementById('work-player-frame').getBoundingClientRect();
            const street = document.getElementById('tw-street');
            // The input canvas is transparent. Require the actual pixel district,
            // opaque art and the exact projected rectangle behind the door.
            const map = document.querySelector('#outskirts:not([hidden]) canvas');
            const cover = document.getElementById('tw-street-base');
            const sameTown = !!map && !cover.hidden && street.width===map.width && street.height===map.height &&
                getComputedStyle(cover).clipPath!=='none' &&
                ['x','y','width','height'].every(k=>Math.abs(street.getBoundingClientRect()[k]-map.getBoundingClientRect()[k])<1) &&
                street.getContext('2d').getImageData(street.width>>1,street.height>>1,1,1).data[3]===255;
            return [w,h,getComputedStyle(el).pointerEvents,sameTown,
                frame.x,frame.y,frame.width,frame.height,getNearbyTrigger()?.workId];
        },rgb);
        assert.deepEqual(await result.jsonValue(),[390,844,'none',true,0,0,390,844,id]);
        await line.waitFor({state:'hidden'});
        assert.equal(await page.locator('#tw-street').isVisible(),false);
        assert.equal(await content.evaluate(el=>getComputedStyle(el).clipPath),'none');
        assert.equal(await page.evaluate(imprintVisible), false);
        // The old perimeter sweep would still be drawing over the title.
        await page.waitForTimeout(220);
        assert.equal(await line.isVisible(),false);
    }
    const touch = await page.context().newCDPSession(page);
    async function drag(from,to) {
        const send = (type,x) => touch.send('Input.dispatchTouchEvent',{
            type,touchPoints:x===undefined?[]:[{x,y:422}]
        });
        await send('touchStart',from);
        await send('touchMove',Math.round((from+to)/2));
        await send('touchMove',to);
        await send('touchEnd');
    }
    async function holdCorner(rgb) {
        await drag(4,125);
        await page.locator('#work-player.tw-peeling').waitFor();
        await page.waitForTimeout(450);
        assert.equal(await page.evaluate(()=>isWorkPlayerOpen),true);
        assert.notEqual(await content.evaluate(el=>getComputedStyle(el).clipPath),'none');
        const lip = await line.evaluate((el,rgb)=>{
            const data = el.getContext('2d').getImageData(0,422,el.width,1).data;
            for(let i=0;i<data.length;i+=4){
                if(data[i+3]===255 && rgb.every((c,k)=>c===data[i+k]))return i/4;
            }
        },rgb);
        assert(lip>60 && lip<210,'expected a partial left peel, got '+lip);
        return lip;
    }
    // Hold a real direct load beyond the former 800ms swap. The initial
    // mark must never give way to the street or its walk-in loading card.
    let release;
    const gate = new Promise(resolve => { release = resolve; });
    await page.route('**/works/oden/index.html*', async route => {
        await gate;
        await route.continue();
    }, {times:1});
    const pending = page.locator('#work-player.tw-pending');
    await visit('?work=oden&lang=ja&lighting=noon');
    await pending.waitFor();
    const still = await page.locator('#tw-imprint').elementHandle();
    async function checkStill() {
        assert.equal(await page.evaluate(imprintVisible),true);
        assert.equal(await still.evaluate(el => el.isConnected),true);
        assert.equal(await pending.locator('#work-player-frame').getAttribute('aria-busy'),'true');
        const status = pending.locator('#work-player-loading[aria-hidden=false] [role=status]');
        assert.match(await status.innerText(),/ODEN\s*読み込み中/);
        assert.equal(await status.evaluate(el => getComputedStyle(el).opacity),'0');
        assert.equal(await line.isVisible(),false);
    }
    try {
        await checkStill();
        await page.waitForTimeout(1100);
        await checkStill();
        assert.equal(await pending.locator('#tw-close').isVisible(),true);
        await checkMark(pending.locator('#tw-close'),'町へ戻る',108);
        await page.touchscreen.tap(195,422);
        await page.touchscreen.tap(4,422);
        await page.keyboard.press('ArrowLeft');
        await page.mouse.wheel(0,32);
        await checkStill();
    } finally { release(); }
    await checkPreview('direct');
    assert.equal(await still.evaluate(el => el === document.getElementById('tw-imprint')),true);
    await checkFold('oden',day);
    await checkDirectTempo();
    assert.equal(await page.evaluate(() => YumaniwaMemory.hasFlag('yunowaWorkOpeningSeen')),true);
    const odenTitle = await page.frameLocator('#work-player-frame').locator('#titleHowTo').elementHandle();
    await drag(await holdCorner(day),4);
    await line.waitFor({state:'hidden'});
    assert.equal(await content.evaluate(el=>getComputedStyle(el).clipPath),'none');
    assert(await odenTitle.evaluate(el=>el.isConnected),'restoring paper keeps the same work document');
    await checkReturn('町へ戻る',108);
    await page.waitForFunction(() => canControlTownPlayer());
    assert.equal(await page.evaluate(() => getNearbyTrigger()?.workId), 'oden');

    // Walking in writes the same URL. A replay of that history entry is still a walk-in.
    await page.evaluate(() => launchWork(getWorkById('oden')));
    await checkPreview('town');
    await checkFold('oden',day);
    await checkReturn('町へ戻る',108);
    await page.evaluate(() => history.forward());
    await checkPreview('town');
    await page.evaluate(() => history.back());
    await closed();

    // Revisit a different doorstep at night. Complete the peel from its
    // actual resting point and verify that it returns to the same shop.
    await visit('?work=midnight-cola&lighting=night');
    await page.locator('#work-player.tw-preview').waitFor();
    assert.equal(await page.locator('#work-player-frame').getAttribute('aria-busy'), 'false');
    await checkFold('midnight-cola',night);
    await checkDirectTempo();
    await drag(await holdCorner(night),355);
    await closed();
    await page.waitForFunction(() => canControlTownPlayer());
    assert.equal(await page.evaluate(() => getNearbyTrigger()?.workId),'midnight-cola');
    assert.deepEqual(stationRequests,[]);

    // The first tap belongs to the iframe, including on a shared English link.
    await page.emulateMedia({reducedMotion:'reduce'});
    await visit('en/w/oden/?open=1');
    await checkPreview('direct');
    assert.equal(await page.locator('#tw-imprint').evaluate(el => el.getAnimations({subtree:true})
        .some(a => a.effect.getTiming().duration > 0)), false);
    assert.equal(await line.isVisible(),false);
    const oden = page.frameLocator('#work-player-frame');
    await oden.locator('#titleHowTo').tap();
    await oden.locator('#helpModal').waitFor();
    assert.equal(await page.evaluate(imprintVisible), false);
    assert.equal(await preview.count(), 1, 'input dismisses only the imprint');
    await oden.locator('#closeHelp').tap();
    await checkReturn('Back to town',144);
    assert.deepEqual(errors, []);
    console.log('PASS direct sign, fold and 1px seams, live peel, walk-in, history, return button, reduced motion and first tap');
} finally { await browser.close(); }
