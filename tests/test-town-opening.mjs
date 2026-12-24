// Serve staging locally, then node tests/test-town-opening.mjs http://127.0.0.1:8000/
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {chromium} = createRequire(import.meta.url)('playwright');
const base = new URL(process.argv[2]);
assert(['localhost','127.0.0.1','[::1]'].includes(base.hostname));
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
try {
    const page = await browser.newPage({viewport:{width:390,height:844}, deviceScaleFactor:3,
        hasTouch:true, isMobile:true, locale:'ja-JP', reducedMotion:'no-preference'});
    page.setDefaultTimeout(15000);
    await page.context().route('**/*', r => new URL(r.request().url()).origin === base.origin ? r.continue() : r.abort());
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.addInitScript(() => {
        if (window !== top) return;
        // Catch flashes even if the route has been normalized by the time goto resolves.
        const log = window.openingTest = {shown:0, split:false, edge:false};
        new MutationObserver(records => {
            for (const record of records) {
                for (const node of record.addedNodes) if (node.id === 'town-opening') log.shown++;
                for (const node of record.removedNodes) if (node.id === 'town-opening') log.end = performance.now();
            }
        }).observe(document, {subtree:true,childList:true});
        window.addEventListener('yumaniwa:arrival-ready', () => {
            log.ready = performance.now();
            log.released = !document.querySelector('#town-loading-layer.visible');
            const c = document.getElementById('town-opening');
            if (!c) return;
            // A horizontal slice below the name must reveal real space in
            // the middle and two moving, single CSS-pixel edges on the paper.
            const night = new URLSearchParams(location.search).get('lighting') === 'night';
            const rgb = night ? [255,173,109] : [178,64,41];
            let gap;
            function sample() {
                if (!c.isConnected || !c.width) return;
                const w = c.width, m = w>>1;
                const row = c.getContext('2d').getImageData(0,Math.floor(.66*c.height),w,1).data;
                if (!row[4*m+3] && row[3]===255 && row[4*w-1]===255) {
                    log.split = true;
                    const lit = [];
                    for (let x=0;x<w;x++) {
                        if (row[x*4+3]===255 && rgb.every((a,i)=>row[4*x+i]===a)) lit.push(x);
                    }
                    const r = devicePixelRatio;
                    if (lit.length===2*r && lit[r-1]-lit[0]===r-1 && lit.at(-1)-lit[r]===r-1 &&
                        lit[r-1]<m && lit[r]>m) {
                        const width = lit[r]-lit[r-1];
                        if (width > gap) log.edge = true;
                        gap = width;
                    }
                }
                if (!log.edge) requestAnimationFrame(sample);
            }
            requestAnimationFrame(sample);
        });
    });
    const visit = query => page.goto(new URL(query, base).href, {waitUntil:'domcontentloaded'});
    const ready = () => page.waitForFunction(() => window.YUMANIWA_ARRIVAL_READY);
    const seen = () => page.evaluate(() => YumaniwaMemory.hasFlag('yunowaOpeningSeen'));
    const opening = page.locator('#town-loading-layer canvas#town-opening');

    // Other destinations must not play or record a station opening.
    for (const query of ['?work=oden','?spot=oden','?place=leisure_center_map',
        '?dest=tomogushi_alley_map','?destination=recreation_road_map']) {
        await visit(query);
        await ready();
        if (query.startsWith('?work=')) {
            await page.locator('#work-player.tw-ready').waitFor();
            await page.evaluate(() => closeWorkPlayer());
            await page.waitForFunction(() => !isWorkPlayerOpen);
        }
        assert.equal(await page.evaluate(() => openingTest.shown), 0, query);
        assert.equal(await seen(), false, query);
    }

    async function checkTempo(query, duration, overlap, label, heat) {
        // Keep the first map request in flight while checking the sign and its spoken equivalent.
        let release;
        const gate = new Promise(resolve => { release = resolve; });
        await page.route('**/data/world-objects.js*', async route => {
            await gate;
            await route.continue();
        }, {times:1});
        const navigation = visit(query);
        try {
            await page.waitForURL(new URL(query,base).href, {waitUntil:'commit'});
            await page.locator('script[src*="world-objects.js"]').waitFor({state:'attached'});
            await opening.waitFor();
            assert.equal(await opening.getAttribute('aria-hidden'), 'true');
            assert.equal(await page.getByRole('status').filter({hasText:label}).count(), 1);
            const painted = await opening.evaluate((c, [r,g,b]) => {
                const pixels = c.getContext('2d').getImageData(0,0,c.width,c.height).data;
                for (let i=0; i<pixels.length; i+=4) {
                    if (pixels[i]===r && pixels[i+1]===g && pixels[i+2]===b && pixels[i+3]===255) return true;
                }
                return false;
            }, heat);
            assert.ok(painted, query);
        } finally { release(); }
        await navigation;
        await ready();
        await page.waitForFunction(() => window.openingTest.end !== undefined);
        const log = await page.evaluate(() => openingTest);
        assert.equal(log.shown, 1);
        assert.equal(log.split, duration !== 360, query+' paper opening');
        assert.equal(log.edge, duration !== 360, query+' one pixel per edge');
        assert.equal(await page.evaluate(() => document.querySelector('#game-container')
            .style.getPropertyValue('--arrival-controls')), '');
        assert.equal(log.released, true);
        assert.equal(await seen(), true);
        const elapsed = log.end - log.ready;
        // Loading may absorb the initial still. Allow for frame scheduling on busy hosts.
        assert(elapsed >= duration-overlap-75 && elapsed < duration+350, query+' '+elapsed+' ms');
        assert.equal(await opening.count(), 0);
    }
    const ja = 'まもなく湯間庭町です', red = [178,64,41];
    await checkTempo('?lighting=noon&lang=ja', 1040, 200, ja, red);
    assert.equal(await page.evaluate(() => isMessageOpen), true, 'first station guide');
    await checkTempo('?lighting=night&lang=en', 1040, 200, 'Arriving at Yumaniwa Town', [255,173,109]);
    assert.equal(await page.evaluate(() => isMessageOpen), false);
    await page.emulateMedia({reducedMotion:'reduce'});
    await checkTempo('?lighting=noon&lang=ja', 360, 100, ja, red);

    // The first input must reach the town even while the opening is visible.
    await page.emulateMedia({reducedMotion:'no-preference'});
    await visit('?lang=ja');
    await ready();
    assert.equal(await opening.count(), 1);
    const start = await page.evaluate(() => player.x);
    await page.keyboard.down('ArrowLeft');
    try {
        await page.waitForFunction(x => player.x < x, start);
        assert.equal(await opening.count(), 0);
    } finally { await page.keyboard.up('ArrowLeft'); }

    // A tap on the paper may land on the first guide beneath it. Keep
    // that guide until a second tap, including during the static dissolve.
    for (const [reducedMotion, id] of [['no-preference','speech'], ['reduce','message-backdrop']]) {
        const fresh = await browser.newPage({viewport:page.viewportSize(), isMobile:true, hasTouch:true, reducedMotion});
        await fresh.route('**/*', r => new URL(r.request().url()).origin === base.origin ? r.continue() : r.abort());
        await fresh.goto(new URL('?lang=ja',base).href, {waitUntil:'domcontentloaded'});
        await fresh.waitForFunction(() => window.YUMANIWA_ARRIVAL_READY && isMessageOpen);
        const point = await fresh.evaluate(id => {
            const box = document.getElementById(id).getBoundingClientRect();
            return [box.x + box.width/2, box.y + box.height/2];
        }, id);
        assert.equal(await fresh.locator('#town-opening').count(), 1);
        await fresh.touchscreen.tap(...point);
        assert.equal(await fresh.locator('#town-opening').count(), 0);
        assert.equal(await fresh.evaluate(() => isMessageOpen), true, id);
        assert.equal(await fresh.locator('#speech').innerText(), '次の電車まで、少し時間がある。\nどんな町なんだろう。');
        assert.equal(await fresh.locator('#message-window.town-dialogue').count(), 1);
        if (reducedMotion === 'no-preference') {
            assert.equal(await fresh.locator('#speech[data-typing]').count(), 1);
            await fresh.locator('#message-window').tap();
            assert.equal(await fresh.evaluate(() => isMessageOpen), true, 'skip reveals both lines');
        }
        assert.equal(await fresh.locator('#speech[data-typing]').count(), 0);
        assert.equal(await fresh.locator('#next-page').isVisible(), true);
        await fresh.locator('#speech').tap();
        assert.equal(await fresh.evaluate(() => isMessageOpen), false, id);
        await fresh.close();
    }

    // The document must offer recovery even if main.js never executes.
    for (const lang of ['ja', 'en']) {
        const entry = await browser.newPage({viewport:page.viewportSize(), isMobile:true, hasTouch:true,
            locale:lang === 'ja' ? 'en-US' : 'ja-JP', serviceWorkers:'block'});
        await entry.route('**/*', r => new URL(r.request().url()).origin === base.origin ? r.continue() : r.abort());
        const retry = entry.locator('#town-boot-retry');
        const layer = entry.locator('#town-loading-layer');
        const main = '**/main.js*';
        const station = new URL('?lang='+lang, base).href;
        await entry.route(main, r => r.abort('failed'), {times:1});
        await entry.goto(station, {waitUntil:'domcontentloaded'});
        await retry.waitFor({timeout:4000});
        assert.equal(await retry.innerText(), lang === 'en' ? 'Reload' : '再読込');
        assert.equal(await layer.evaluate(el => el.classList.contains('failed')), true);
        await entry.context().setOffline(true);
        await entry.context().setOffline(false);
        await retry.tap();
        await entry.waitForFunction(() => window.YUMANIWA_ARRIVAL_READY && isMessageOpen);
        await entry.locator('#town-opening').waitFor({state:'detached'});
        assert.equal(await retry.count(), 0);
        assert.equal(await entry.evaluate(() => currentScene), 'station_plaza');
        await entry.waitForFunction(() => !document.querySelector('#speech[data-typing]'));
        await entry.locator('#speech').tap();
        await entry.waitForFunction(() => canControlTownPlayer());
        const before = await entry.evaluate(() => player.x);
        await entry.keyboard.down('ArrowLeft');
        try { await entry.waitForFunction(x => player.x < x, before); }
        finally { await entry.keyboard.up('ArrowLeft'); }

        // Let a genuinely slow request complete. Do not navigate or replay the first guide.
        let release;
        const gate = new Promise(resolve => { release = resolve; });
        await entry.route(main, async r => { await gate; await r.continue(); }, {times:1});
        await entry.goto(station, {waitUntil:'commit'});
        try {
            await retry.waitFor({timeout:22000});
            assert.equal(await layer.evaluate(el => el.classList.contains('failed')), false);
            assert.match(await entry.locator('#town-loading-label').innerText(),
                lang === 'en' ? /Still loading/ : /時間がかかっています/);
        } finally { release(); }
        await entry.waitForFunction(() => window.YUMANIWA_ARRIVAL_READY && canControlTownPlayer());
        assert.equal(await retry.count(), 0);
        assert.equal(await entry.evaluate(() => isMessageOpen), false);

        // A retry of a direct link must still go straight to the work.
        await entry.route(main, r => r.abort('failed'), {times:1});
        await entry.goto(new URL('?work=oden&lang='+lang,base).href, {waitUntil:'domcontentloaded'});
        await retry.tap();
        await entry.locator('#work-player.tw-ready[data-window="oden"]').waitFor();
        assert.equal(await entry.evaluate(() => document.documentElement.lang), lang);
        assert.equal(await entry.locator('#town-opening, #town-boot-retry').count(), 0);
        assert.equal(await entry.evaluate(() => isMessageOpen), false);
        await entry.close();
    }

    // Exercise the error path with an invalid scene before window.onload validates the registry.
    await page.addInitScript(() => {
        if (window === top) document.addEventListener('DOMContentLoaded', () => {
            window.TOWN_SCENE_MAPS.station_plaza.spawnPoints.default.dir = 'invalid';
        });
    });
    await visit('?lang=ja');
    await page.locator('#town-loading-layer.failed #town-loading-label').waitFor();
    assert.equal(await page.locator('#town-loading-label').textContent(), '町のデータを読み込めませんでした');
    assert.equal(await opening.isVisible(), false);
    assert.equal(await page.evaluate(() => window.YUMANIWA_ARRIVAL_READY), false);
    assert.deepEqual(errors, []);
    console.log('PASS station paper, 1px edges, timing, direct routes, guide, input, delayed loading and boot recovery');
} finally { await browser.close(); }
