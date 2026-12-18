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
        await page.touchscreen.tap(195,4);
        const button = page.locator('#work-player.tw-visible #tw-close');
        await button.waitFor();
        assert.equal(await page.evaluate(imprintVisible), false);
        assert.deepEqual(await button.evaluate(el => {
            const seal = getComputedStyle(el,'::before');
            return [el.innerText, el.ariaLabel, el.offsetWidth, el.offsetHeight,
                seal.content !== 'none', seal.width, seal.height];
        }), [label,label,width,48,true,'16px','16px']);
        await button.tap();
        await closed();
    }

    // The imprint follows the one-second preview, not the lifetime of the work.
    await visit('?work=oden&lang=ja');
    await checkPreview('direct');
    await preview.waitFor({state:'detached'});
    assert.equal(await page.evaluate(imprintVisible), false);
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

    // The first tap belongs to the iframe, including on a shared English link.
    await page.emulateMedia({reducedMotion:'reduce'});
    await visit('en/w/oden/?open=1');
    await checkPreview('direct');
    assert.equal(await page.locator('#tw-imprint').evaluate(el => el.getAnimations({subtree:true})
        .some(a => a.effect.getTiming().duration > 0)), false);
    const oden = page.frameLocator('#work-player-frame');
    await oden.locator('#titleHowTo').tap();
    await oden.locator('#helpModal').waitFor();
    assert.equal(await page.evaluate(imprintVisible), false);
    assert.equal(await preview.count(), 1, 'input dismisses only the imprint');
    await oden.locator('#closeHelp').tap();
    await checkReturn('Back to town',144);
    assert.deepEqual(errors, []);
    console.log('PASS work imprint, walk-in, history, return button, reduced motion and first tap');
} finally { await browser.close(); }
