// Serve the repository, then run: node tests/test-town-mobile-overlays.mjs http://127.0.0.1:8000/
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const base = new URL(process.argv[2]);
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });

async function town(page, place, enableDeveloper = false) {
    const url = new URL(base);
    if (place) url.searchParams.set('place', place);
    if (enableDeveloper) {
        url.searchParams.set('dev', '1');
    }
    await page.goto(url.href, { waitUntil: 'load' });
    await page.waitForFunction(() => {
        const layer = document.getElementById('town-loading-layer');
        return layer && !layer.classList.contains('visible');
    });
}

async function overlayPage(width, height, test) {
    const mobile = width < 1000;
    const page = await browser.newPage({ viewport: { width, height }, isMobile: mobile, hasTouch: mobile });
    try {
        await page.route('**/*', r => new URL(r.request().url()).origin === base.origin ? r.continue() : r.abort());
        await test(page);
    } finally {
        await page.close();
    }
}

async function checkMap(width, height) {
    await overlayPage(width, height, async page => {
        await town(page);
        await page.evaluate(() => openStationGuideMap());
        await page.locator('#station-guide-map-layer.map-ready').waitFor();
        const hotspots = page.locator('.station-guide-map-hotspot');
        assert.equal(await hotspots.count(), 7);
        const targets = await hotspots.evaluateAll(elements => {
            const rect = e => e.getBoundingClientRect();
            const image = rect(document.querySelector('.station-guide-map-image'));
            const panel = rect(document.querySelector('.station-guide-map-window'));
            return elements.map(spot => {
                const box = rect(spot);
                const template = STATION_GUIDE_MAP_HOTSPOTS.find(item => item.id === spot.dataset.hotspotId).rect;
                const x = box.x + box.width / 2;
                const y = box.y + box.height / 2;
                return {
                    id: spot.dataset.hotspotId,
                    visible: box.left >= Math.max(0, panel.left) && box.right <= Math.min(innerWidth, panel.right) + 1 &&
                        box.top >= Math.max(0, panel.top) && box.bottom <= Math.min(innerHeight, panel.bottom) + 1,
                    hit: spot.contains(document.elementFromPoint(x, y)),
                    imageError: Math.max(
                        Math.abs(box.x - image.x - image.width * template.left / 100),
                        Math.abs(box.y - image.y - image.height * template.top / 100),
                        Math.abs(box.width - image.width * template.width / 100),
                        Math.abs(box.height - image.height * template.height / 100))
                };
            });
        });
        for (const target of targets) {
            assert.ok(target.visible && target.hit && target.imageError < 1, JSON.stringify({ width, height, target }));
        }
        const close = page.locator('.station-guide-map-close');
        assert.equal(await page.locator('.station-guide-map-toolbar button').count(), 0);
        const image = await page.locator('.station-guide-map-image').boundingBox();
        const exit = await close.boundingBox();
        assert.ok(exit.y >= image.y + image.height && exit.height >= 44 && exit.y + exit.height <= height);
        const assertCloseReachable = async () => assert.ok(await close.evaluate(button => {
            const r = button.getBoundingClientRect();
            return button.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
        }));
        await assertCloseReachable();
        const select = width < 1000 ? 'tap' : 'click';
        const english = await page.locator('html').getAttribute('lang') === 'en';
        let previousMapFrame;
        for (const target of targets) {
            const spot = page.locator('[data-hotspot-id="' + target.id + '"]');
            await spot[select]();
            const id = await spot.getAttribute('data-hotspot-id');
            if (id === 'station') {
                const hint = page.locator('.station-guide-map-hint');
                const body = page.locator('.station-guide-map-confirm-body');
                const go = page.locator('#station-guide-map-layer [data-action="confirm"]');
                assert.ok(await hint.isVisible());
                assert.equal(await hint.innerText(), english ? 'Tap a destination' : '行き先をタップ');
                assert.ok(await body.isVisible());
                assert.equal(await body.innerText(), english ? 'A small local station' : 'ローカル線の小さな駅');
                assert.equal(await go.count(), 1);
                assert.ok(await go.isHidden());
                assert.equal(await page.locator('#station-guide-map-layer.confirming').count(), 0);
                continue;
            }
            if (id === 'current') {
                await page.locator('#station-guide-map-layer.visible').waitFor({state:'hidden'});
                assert.equal(await page.evaluate(() => isStationGuideMapOpen), false);
                await page.evaluate(() => openStationGuideMap());
                await page.locator('#station-guide-map-layer.map-ready').waitFor();
                continue;
            }
            assert.equal(await page.locator('.station-guide-map-confirm-title').textContent(), await spot.getAttribute('aria-label'));
            const cancel = page.locator('.station-guide-map-confirm-card [data-action="cancel"]');
            assert.equal(await cancel.getAttribute('aria-label'), english ? 'Back to map' : '地図に戻る');
            const frame = [await page.locator('.station-guide-map-confirm-card').boundingBox(), await cancel.boundingBox()];
            if (previousMapFrame) assert.deepEqual(frame, previousMapFrame, 'map frame and return target must stay still');
            previousMapFrame = frame;
            await cancel[select]();
        }
        await assertCloseReachable();
        await close[select]();
        await page.locator('#station-guide-map-layer.visible').waitFor({ state: 'hidden' });
        console.log('PASS all seven map targets and close', width, height);
    });
}

async function checkUpdates(page) {
    await town(page, 'town_update_history');
    const list = page.locator('.town-update-entries');
    const frame = () => page.locator('#scene-container .town-records').boundingBox();
    const fixed = await frame();
    const back = await page.locator('#scene-container .rpg-back').boundingBox();
    const nav = await page.locator('.town-update-nav-row').boundingBox();
    const position = () => list.evaluate(el => el.scrollTop);
    const number = page.locator('.town-update-nav-page');
    const items = list.locator('button');
    assert.equal(await items.count(), 3);
    const firstRecord = await items.first().textContent();
    const changePage = async arrow => {
        await list.evaluate(el => { el.scrollTop = el.scrollHeight; });
        assert.ok(await position() > 0);
        await page.locator('.town-update-nav-arrow').filter({ hasText: arrow }).tap();
        assert.equal(await position(), 0, 'pagination must show the new page from its top');
        assert.deepEqual(await frame(), fixed);
        assert.deepEqual(await page.locator('.town-update-nav-row').boundingBox(), nav);
        assert.deepEqual(await page.locator('#scene-container .rpg-back').boundingBox(), back);
    };
    await changePage('▶');
    const secondPage = await number.textContent();
    assert.match(secondPage, /^2\s*\//);
    assert.notEqual(await items.first().textContent(), firstRecord);
    const record = items.last();
    await list.evaluate(el => { el.scrollTop = el.scrollHeight; });
    const before = await position();
    assert.ok(before > 0);
    await record.tap();
    assert.deepEqual(await frame(), fixed);
    assert.deepEqual(await page.locator('#scene-container .rpg-back').boundingBox(), back);
    const label = await page.locator('html').getAttribute('lang') === 'en' ? 'Back to menu' : '選択肢へ戻る';
    await page.locator('#scene-container').getByRole('button', { name: label }).tap();
    assert.equal(await number.textContent(), secondPage);
    assert.equal(await position(), before, 'detail return must restore the selected list position');
    await changePage('◀');
    assert.equal(await items.first().textContent(), firstRecord);
    console.log('PASS pagination in both directions and detail return');
}

const boardExit = page => page.frameLocator('#scene-container iframe[data-articles]').locator('#way');
async function checkReturnTargets(page) {
    await town(page, 'shinpo_board');
    const rackBack = boardExit(page);
    assert.ok((await rackBack.boundingBox()).height >= 44, 'newspaper rack return height');
    await page.evaluate(() => openNoteReader({ title: 'Reader fixture', embedUrl: 'about:blank' }));
    const reader = page.locator('#work-player.visible[data-frame-mode="reader"]');
    await reader.waitFor();
    const back = reader.locator('#btn-close-work');
    assert.ok((await back.boundingBox()).height >= 44, 'reader return height');
    await back.focus();
    await page.keyboard.press('Enter');
    await reader.waitFor({ state: 'hidden' });
    await rackBack.tap();
    await page.locator('#scene-container').waitFor({ state: 'hidden' });
    console.log('PASS reader and newspaper targets and keyboard activation');
}

async function checkRackWithDeveloper(page) {
    const developer = page.locator('#btn-debug-toggle');
    const back = boardExit(page);
    await town(page, null, true);
    await developer.waitFor({ state: 'visible' });
    await town(page, 'shinpo_board', true);
    for (const [width, height] of [[320, 568], [568, 320]]) {
        await page.setViewportSize({ width, height });
        await developer.waitFor({ state: 'hidden' });
        await back.tap({trial:true});
        assert.ok(await back.evaluate(button => {
            const r = button.getBoundingClientRect();
            return r.height >= 44 && button.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
        }), 'newspaper return is obscured at ' + width + 'x' + height);
    }
    await back.tap();
    await page.locator('#scene-container').waitFor({ state: 'hidden' });
    await developer.waitFor({ state: 'visible' });
    await developer.tap();
    await page.locator('#editor-panel').waitFor({ state: 'visible' });
    console.log('PASS newspaper return after rotation and developer access after exit');
}

async function checkNoTapThrough(page) {
    await town(page, 'tomogushi_game_board');
    const card = page.locator('#scene-container .rpg-work-shelf-item').filter({ hasText: 'ODEN' });
    for (const mode of ['ready', 'cached', 'pending']) {
        await card.evaluate(button => {
            const list = button.closest('.rpg-window');
            list.scrollTop += button.getBoundingClientRect().top - 18;
        });
        const cardBox = await card.boundingBox();
        assert.ok(cardBox.y < 28 && cardBox.y + cardBox.height > 28, 'a shelf button must sit under the upper rim');
        // Simulate an old cached child without the town adapter and delay its response.
        let release;
        const response = new Promise(resolve => { release = resolve; });
        if (mode !== 'ready') await page.route('**/works/oden/index.html*', async route => {
            await response;
            if (mode === 'pending') return route.abort();
            await route.fulfill({contentType:'text/html',body:'<title>ODEN</title><main>ODEN</main>'});
        }, {times:1});
        await card.tap();
        await page.locator('#work-player.visible').waitFor();
        const singleWindow = async () => {
            assert.equal(await page.locator('#work-player-controls').isVisible(),false);
            assert.equal(await page.locator('#work-player-peek-tab').isVisible(),false);
            assert.equal(await page.locator('.tw-head,.tw-tools,#tw-pull').count(),0);
            assert.equal(await page.locator('#work-player-frame').evaluate(el=>getComputedStyle(el).transform),'none');
            const button=page.locator('#tw-close');
            if(await page.locator('#work-player.tw-pending').count()){
                const status=page.locator('#work-player-loading [role="status"]');
                const english=await page.locator('html').getAttribute('lang')==='en';
                assert.equal((await status.innerText()).trim(),english?'ODEN\nLoading':'ODEN\n読み込み中');
                assert.equal(await page.locator('#work-player-frame').getAttribute('aria-busy'),'true');
                assert.equal(await page.locator('#work-player-loading-label').evaluate(el=>getComputedStyle(el,'::after').width),'4px');
                for(const selector of ['#work-player-content','#work-player-loading']){
                    assert.equal(await page.locator(selector).evaluate(el=>getComputedStyle(el).backgroundColor),'rgba(0, 0, 0, 0)');
                }
                assert.notEqual(await page.locator('.work-player-loading-card').evaluate(el=>getComputedStyle(el).borderImageSource),'none');
            } else {
                await button.waitFor({state:'hidden'});
                await page.touchscreen.tap(Math.floor(page.viewportSize().width/2),4);
            }
            await button.waitFor();
            assert.equal(await button.textContent(),await page.locator('html').getAttribute('lang')==='en'?'Back to town':'町へ戻る');
            assert.equal(await button.evaluate(el=>el.offsetHeight),48);
        };
        if (mode !== 'ready') {
            await page.locator('#work-player-loading').waitFor();
            await singleWindow();
            if (mode === 'cached') {
                release();
                // An HTML response alone no longer reveals the work. A delayed
                // adapter must open the existing window, not replace the frame.
                await page.waitForFunction(() => {
                    const doc = document.getElementById('work-player-frame').contentDocument;
                    return doc?.title === 'ODEN' && doc.readyState === 'complete';
                });
                assert.equal(await page.locator('#work-player.tw-pending').count(), 1);
                assert.equal(await page.evaluate(() => displayedWork), null);
                await page.evaluate(() => {
                    document.getElementById('work-player-frame').contentWindow.townWindowAdapter={state:()=> 'title'};
                });
            }
        }
        if (mode !== 'pending') {
            await page.waitForFunction(() => !document.getElementById('work-player-loading').classList.contains('visible'));
            await singleWindow();
        }
        if(mode==='cached') {
            // Replacing the adapter must not replace the shell, resize the
            // work, dismiss an open sign, or restart the intro.
            // Let the user-initiated corner settle before checking that
            // installing the adapter neither restarts nor shifts the paper.
            await page.waitForTimeout(440);
            const before=await page.locator('#work-player-frame').boundingBox();
            await page.evaluate(()=>{
                document.getElementById('work-player-frame').contentWindow.townWindowAdapter={state:()=> 'play'};
                TownWindow.attach('oden');
            });
            await page.locator('.tw-ready.tw-visible').waitFor();
            assert.equal(await page.locator('.tw-preview').count(),0);
            assert.deepEqual(await page.locator('#work-player-frame').boundingBox(),before);
        }
        // The current bottom return button sits directly over the shelf's own exit.
        const shelfExit = await page.locator('#scene-container .town-exit').boundingBox();
        const close = page.locator('#tw-close');
        const box = await close.boundingBox();
        const x = box.x + box.width/2, y = box.y + box.height/2;
        assert.ok(x > shelfExit.x && x < shelfExit.x+shelfExit.width &&
            y > shelfExit.y && y < shelfExit.y+shelfExit.height, 'shelf exit must be behind Return');
        await close.tap();
        // A compatibility click is delivered after pointerup on some touch browsers.
        await page.locator('#work-player.visible').waitFor({state:'hidden'});
        if (mode === 'pending') {
            await card.waitFor({state:'visible'});
            release();
        }
        await page.waitForTimeout(400);
        assert.equal(await page.locator('#work-player.visible').count(), 0, 'one return tap must not reopen a work');
        assert.equal(await page.evaluate(() => currentDestinationId), 'tomogushi_game_board');
    }
    console.log('PASS shelf return with one window during load and cached fallback');
}

try {
    await Promise.all([[568, 320], [844, 390], [320, 568], [1280, 800]].map(([w, h]) => checkMap(w, h)));
    await overlayPage(568, 320, checkUpdates);
    await overlayPage(320, 568, checkReturnTargets);
    await overlayPage(320, 568, checkRackWithDeveloper);
    await overlayPage(320, 568, checkNoTapThrough);
} finally {
    await browser.close();
}
