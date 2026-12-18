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
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.setDefaultTimeout(12000);
    const visit = path => page.goto(new URL(path,base).href, {waitUntil:'domcontentloaded'});
    const preview = page.locator('#work-player[data-window="oden"].tw-preview');
    const line = page.locator('#tw-line');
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
    async function checkReturn(label, width) {
        const direct = await page.locator('#work-player').getAttribute('data-yunowa') === 'direct';
        await page.touchscreen.tap(195,4);
        const button = page.locator('#work-player.tw-visible #tw-close');
        await button.waitFor();
        assert.equal(await line.isVisible(), direct);
        assert.equal(await page.evaluate(imprintVisible), false);
        assert.deepEqual(await button.evaluate(el => {
            const seal = getComputedStyle(el,'::before');
            return [el.innerText, el.ariaLabel, el.offsetWidth, el.offsetHeight,
                seal.content !== 'none', seal.width, seal.height];
        }), [label,label,width,48,true,'16px','16px']);
        await button.tap();
        await closed();
    }

    // The preview timer still belongs to the work. The 1px rim has its
    // own lifetime, is visible on all four sides and never takes focus.
    async function checkLine(rgb) {
        // Sample colour and geometry in a single frame, before withdrawal.
        const result = await page.waitForFunction(rgb => {
            const el = document.getElementById('tw-line');
            if (el.hidden) return false;
            const g = el.getContext('2d'), w = el.width, h = el.height;
            if (!g.getImageData(195,5,1,1).data.slice(0,3).every((c,i) => c===rgb[i])) return false;
            const ink = g.getImageData(0,0,w,h).data;
            let pixels = 0;
            for (let i=3; i<ink.length; i+=4) if (ink[i]) pixels++;
            return [w,h,pixels,getComputedStyle(el).pointerEvents];
        },rgb);
        assert.deepEqual(await result.jsonValue(),[390,844,2*(380+834)-4,'none']);
        await line.waitFor({state:'hidden'});
        assert.equal(await page.evaluate(imprintVisible), false);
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
    await visit('?work=oden&lang=ja');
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
        await page.touchscreen.tap(195,422);
        await page.touchscreen.tap(4,422);
        await page.keyboard.press('ArrowLeft');
        await page.mouse.wheel(0,32);
        await checkStill();
    } finally { release(); }
    await checkPreview('direct');
    assert.equal(await still.evaluate(el => el === document.getElementById('tw-imprint')),true);
    await preview.waitFor({state:'detached'});
    await checkLine([23,63,57]);
    assert.equal(await page.evaluate(() => YumaniwaMemory.hasFlag('yunowaWorkOpeningSeen')),true);
    await checkReturn('町へ戻る',108);
    await page.waitForFunction(() => canControlTownPlayer());
    assert.equal(await page.evaluate(() => getNearbyTrigger()?.workId), 'oden');

    // Walking in writes the same URL. A replay of that history entry is still a walk-in.
    await page.evaluate(() => launchWork(getWorkById('oden')));
    await checkPreview('town');
    await checkReturn('町へ戻る',108);
    await page.evaluate(() => history.forward());
    await checkPreview('town');
    await page.evaluate(() => history.back());
    await closed();

    // Even with a failed decorative request the work is usable and the
    // shorter second arrival still leaves the pale line on dark paper.
    await page.route('**/assets/yunowa-08-*.webp', r => r.abort(), {times:1});
    await visit('?work=midnight-cola&lighting=night');
    await page.locator('#work-player.tw-preview').waitFor();
    assert.equal(await page.locator('#work-player-frame').getAttribute('aria-busy'), 'false');
    await checkLine([255,247,229]);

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
    console.log('PASS direct sign and 1px rim, fallback, walk-in, history, return button, reduced motion and first tap');
} finally { await browser.close(); }
