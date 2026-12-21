// Serve staging locally. Run node tests/test-shinpo-life.mjs http://127.0.0.1:8000/
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const base = new URL(process.argv[2]);
assert(['localhost', '127.0.0.1', '[::1]'].includes(base.hostname));
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });

async function exercise(reduced) {
    const page = await browser.newPage({
        isMobile: true, hasTouch: true, viewport: { width: 390, height: 844 },
        reducedMotion: reduced ? 'reduce' : 'no-preference'
    });
    page.setDefaultTimeout(10000);
    const setHour = async (hour, minute=0) => {
        await page.clock.setFixedTime(new Date(2026,11,20,hour,minute));
        await page.evaluate(() => document.querySelector('iframe[data-articles]')?.contentDocument.dispatchEvent(new Event('visibilitychange')));
    };
    // Model the portrait home indicator even on headless Chromium.
    const device = await page.context().newCDPSession(page);
    const insets = (top,bottom) => device.send('Emulation.setSafeAreaInsetsOverride',{insets:{top,bottom}});
    if (!reduced) await insets(47,34);
    await setHour(12);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/*', r => new URL(r.request().url()).origin === base.origin ? r.continue() : r.abort());
    const lang = reduced ? 'en' : 'ja';
    // A slow iframe must not spend the town fade on the empty wrapper.
    let pendingFade, pendingLabel;
    await page.route('**/shinpo/board.html*', async route => {
        await page.waitForTimeout(420);
        pendingFade = await page.locator('#scene-container').evaluate(node =>
            [Number(getComputedStyle(node).opacity), node.getAnimations()[0]?.playState || 'none']);
        pendingLabel = await page.locator('#board-loading').textContent({timeout:1500}).catch(() => null);
        await route.continue();
    }, { times:1 });
    await page.goto(new URL('?place=shinpo_board&lang=' + lang, base).href);
    await page.waitForFunction(() => window.YUMANIWA_ARRIVAL_READY);
    const board = page.frameLocator('#scene-container iframe[data-articles]');
    const plaza = board.locator('#plaza');
    const cat = board.locator('button#cat');
    const bird = board.locator('button#bird0');
    const pose = name => board.locator('#cat[data-pose="' + name + '"]').waitFor();
    const wildlife = board.locator('canvas#wildlife');
    const geometry = () => plaza.evaluate(node => {
        const r = node.querySelector('#street').getBoundingClientRect();
        return [node.scrollTop, r.width, r.height, r.top];
    });
    const paperCorner = board.locator('#paperCorner');
    const binderCorner = board.locator('#binderCorner');
    const background = () => plaza.evaluate(node =>
        [...node.querySelectorAll('#vista > canvas')].map(c => c.toDataURL()));
    await wildlife.waitFor();
    assert.deepEqual(pendingFade, reduced ? [1,"none"] : [0,"paused"]);
    await page.waitForFunction(() => {
        const node = document.getElementById('scene-container');
        return !node.inert && getComputedStyle(node).opacity === '1';
    });
    assert.equal(pendingLabel, reduced ? 'Loading' : '読み込み中');
    assert.equal(await page.locator('#board-loading').count(), 0);
    await board.locator('button#bird1').waitFor();
    await pose('idle');
    assert.equal(await board.locator('#rack .note').count(), 4);
    if (!reduced) {
        const street = await board.locator('#street').boundingBox();
        assert.equal(street.y,47);
        assert.ok(street.y+street.height>=844, 'paving must reach the screen edge');
        const binRect = await board.locator('#bin').boundingBox();
        assert.ok(binRect.y+binRect.height<=810, 'keep the crate above the gesture area');
    }

    if (reduced) {
        const pixels = () => wildlife.evaluate(c => c.toDataURL());
        const initial = await pixels();
        // A real idle interval verifies that breathing and wing cycles stay off.
        await page.waitForTimeout(1400);
        assert.ok(initial === await pixels(), 'reduced motion should leave idle animals still');
        await cat.tap();
        await pose('listen');
        await bird.tap();
        await board.locator('#bird0[data-perch="wire"]').waitFor();
    } else {
        await cat.tap();
        await pose('listen');
        await cat.tap();
        await pose('smile');
        await pose('idle');
        await bird.tap();
        await pose('look');
        await board.locator('#bird0[data-perch="wire"]').waitFor();
        await bird.tap();
        await board.locator('#bird0[data-perch="away"]').waitFor();
        await board.locator('#bird0[data-perch="roof"]').waitFor();
    }

    // Only in-town notices are buttons. Never navigate to a random external note.
    await board.locator('#rack button.note').first().tap();
    await board.locator('#scroll h1').first().waitFor();
    assert.ok(await plaza.evaluate(node => node.inert), 'paper must isolate the animals');
    const paused = await background();
    await page.waitForTimeout(1300);
    assert.ok((await background()).every((layer,i) => layer===paused[i]), 'sky and animals pause while reading');
    await paperCorner.tap();
    await board.locator('#plaza:not([inert])').waitFor();

    if (!reduced) await insets(0,21);
    await page.setViewportSize({ width: 844, height: 390 });
    await cat.scrollIntoViewIfNeeded();
    const bin = board.locator('#bin');
    await bin.scrollIntoViewIfNeeded();
    const position = await geometry();
    assert.ok(position[0] > 0, 'landscape should scroll to the foot of the board');
    await bin.tap();
    await board.locator('#files').waitFor();
    assert.equal(await board.locator('#sheets > *').count(), await page.evaluate(()=>getSortedNoteArticlesForRack().length));
    assert.ok(await plaza.evaluate(node => node.inert), 'catalogue must isolate the animals');
    const frozen = await background();
    await page.touchscreen.tap(4, 80);
    await page.waitForTimeout(550);
    const gutter = await board.locator('#sheets').evaluate(list => {
        const edge = list.getBoundingClientRect().right;
        return Math.min(...Array.from(list.querySelectorAll('canvas'), icon=>edge-icon.getBoundingClientRect().right));
    });
    assert.ok(Number.isFinite(gutter) && gutter>=12, 'icons leave room for the overlay scrollbar');
    await board.locator('#sheets button').first().tap();
    await board.locator('#scroll h1').first().waitFor();
    await paperCorner.tap();
    await board.locator('#book.closed').waitFor({state:'attached'});
    assert.ok(await board.locator('#files').isVisible(), 'one tap closes only the article');
    assert.ok((await background()).every((layer,i) => layer===frozen[i]), 'one still frame for both layers');
    await board.locator('#binder').evaluate(el => {
        window.sawCrease = false;
        const observer = new MutationObserver(() => {
            if (el.querySelector('.face').style.clipPath) window.sawCrease = true;
        });
        observer.observe(el.querySelector('.face'), {attributes:true, attributeFilter:['style']});
    });
    await binderCorner.tap();
    await board.locator('#plaza:not([inert])').waitFor();
    if (!reduced) assert.ok(await plaza.evaluate(() => window.sawCrease), 'catalogue turns before returning');
    assert.deepEqual(await geometry(), position, 'opening the catalogue must not move the plaza');
    await cat.tap({ trial: true });
    if (!reduced) await insets(47,34);
    await page.setViewportSize({ width: 390, height: 844 });
    await bird.tap({ trial: true });
    await setHour(16,59);
    await cat.waitFor();
    await bin.tap();
    await board.locator('#files').waitFor();
    const afternoon = await background();
    await setHour(17);
    await page.waitForTimeout(450);
    assert.ok((await background()).every((layer,i) => layer===afternoon[i]), 'clock change waits for the reader');
    await page.keyboard.press('Escape');
    await board.locator('#plaza:not([inert])').waitFor();
    await cat.waitFor({state:'hidden'});
    await bird.tap({trial:true});
    await setHour(4,59);
    assert.equal(await cat.isVisible(),false);
    await setHour(5);
    await cat.waitFor();
    await cat.tap({trial:true});
    await board.locator('#way').tap();
    await page.locator('#scene-container').waitFor({ state: 'hidden' });
    await page.waitForFunction(() => currentScene === 'station_plaza' && canControlTownPlayer());
    await page.evaluate(()=>changeScene('tomogushi_alley_map','default'));
    await page.waitForFunction(()=>document.getElementById('artwork').contentWindow.showingDistrict?.('tomogushi_alley_map'));
    for (const [h,m,present] of [[16,59,false],[17,0,true],[23,0,true],[4,59,true],[5,0,false]]) {
        await setHour(h,m);
        await page.waitForFunction(v=>townPixel.stallCat===v,present);
        const state=await page.evaluate(()=>{
            const art=document.getElementById('artwork').contentWindow;
            return [townPixel.touchesDetail(308,250,3,3),art.inspectPainting(312,247)?.kind==='detail'];
        });
        assert.deepEqual(state,[present,present]);
    }
    await page.evaluate(()=>Object.assign(player,{x:303,y:240}));
    await setHour(17);
    await page.waitForTimeout(250);
    assert.equal(await page.evaluate(()=>townPixel.stallCat),false);
    await page.evaluate(()=>player.x=275);
    await page.waitForFunction(()=>townPixel.stallCat);
    if(!reduced){
        await page.waitForFunction(()=>townStillness.age("cat")>0);
        await setHour(5);
        await page.waitForFunction(()=>!townPixel.stallCat&&!townStillness.age("cat"));
    }
    assert.deepEqual(errors, []);
    await page.close();
    console.log('PASS Shinpo animals, reader isolation and rotation', lang);
}

async function recovery(fault, action, lang) {
    const page = await browser.newPage({
        viewport: {width:lang === 'ja' ? 390 : 320, height:lang === 'ja' ? 844 : 568},
        isMobile:true, hasTouch:true, serviceWorkers:'block',
        reducedMotion:lang === 'ja' ? 'no-preference' : 'reduce'
    });
    page.setDefaultTimeout(16000);
    let release, requests = 0;
    const gate = new Promise(resolve => { release = resolve; });
    const target = new URL(fault === 'script' ? 'shinpo/board.js' : 'shinpo/board.html', base);
    await page.route('**/*', async route => {
        const url = new URL(route.request().url());
        if (url.origin !== base.origin) return route.abort();
        if (url.pathname === target.pathname && ++requests === 1) {
            if (fault === 'html') return route.fulfill({status:404, contentType:'text/html', body:'Not found'});
            if (fault === 'script') return route.abort();
            await gate;
        }
        await route.continue();
    });
    const frame = page.frameLocator('iframe[data-articles]');
    const sign = page.locator('#board-loading');
    try {
        await page.goto(new URL('?place=shinpo_board&lang='+lang,base).href, {waitUntil:'commit'});
        const exit = sign.getByRole('button', {name:lang==='ja'?'駅前へ':'Station Square'});
        await exit.waitFor();
        assert.equal(await sign.locator('button').count(), 2);
        assert.equal(await page.locator('#scene-container').evaluate(n=>n.inert), true);
        assert.equal(await sign.getByRole('status').innerText(), fault === 'slow'
            ? (lang==='ja'?'掲示板の読み込みに時間がかかっています':'Still loading the bulletin board…')
            : (lang==='ja'?'掲示板を開けませんでした':'Could not open the bulletin board.'));
        const historyLength = await page.evaluate(()=>history.length);
        if (action === 'exit') {
            await exit.tap();
        } else {
            if (action === 'retry') {
                await sign.getByRole('button', {name:lang==='ja'?'もう一度':'Try again'}).tap();
            } else release();
            await page.waitForFunction(()=>!document.querySelector('#scene-container').inert);
            await frame.locator('#rack .note').first().waitFor();
            assert.equal(await page.locator('iframe[data-articles]').count(), 1);
            assert.equal(await page.evaluate(()=>history.length), historyLength);
            assert.equal(await sign.count(), 0);
            await frame.locator('#way').tap();
        }
        await page.waitForFunction(()=>currentScene==='station_plaza' && canControlTownPlayer());
        release();
        await page.waitForTimeout(400);
        assert.equal(await page.locator('#board-loading, iframe[data-articles]').count(), 0);
        assert.equal(requests, action === 'retry' ? 2 : 1);
        const start = await page.evaluate(()=>player.y);
        const pad = await page.locator('#btn-down').boundingBox();
        const input = await page.context().newCDPSession(page);
        await input.send('Input.dispatchTouchEvent', {type:'touchStart',
            touchPoints:[{x:pad.x+pad.width/2,y:pad.y+pad.height/2}]});
        try { await page.waitForFunction(y=>player.y>y, start); }
        finally { await input.send('Input.dispatchTouchEvent', {type:'touchEnd', touchPoints:[]}); }
        assert.equal(await page.evaluate(()=>currentScene), 'station_plaza');
        console.log('PASS board recovery',fault,action,lang);
    } finally {
        release();
        await page.close();
    }
}

try {
    for (const fault of ['html','script','slow']) {
        await Promise.all([recovery(fault,'exit','ja'), recovery(fault,'retry','en')]);
    }
    await recovery('slow','wait','ja');
    await exercise(false);
    await exercise(true);
} finally { await browser.close(); }
