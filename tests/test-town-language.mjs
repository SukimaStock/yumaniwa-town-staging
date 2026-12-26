// Serve the staging root locally, then node tests/test-town-language.mjs http://127.0.0.1:8000/
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
const base = new URL(process.argv[2]);
const errors = [];
const HOME_TITLE = '湯間庭町｜小さなブラウザゲームと触れる作品｜SukimaStock';
const checkHomeTitle = async page => assert.equal(await page.title(), HOME_TITLE);

async function visit(locale, query, width, height, denyStorage = false) {
    const page = await browser.newPage({
        locale, viewport: {width, height}, isMobile: width < 900, hasTouch: width < 900, reducedMotion: 'reduce'
    });
    page.setDefaultTimeout(8000);
    page.on('pageerror', e => errors.push(e.message));
    await page.route('**/*', route => {
        const url = new URL(route.request().url());
        return url.origin === base.origin ? route.continue() : route.abort();
    });
    if (denyStorage) await page.addInitScript(() => {
        Object.defineProperty(window, 'localStorage', {get() { throw new Error('Storage blocked'); }});
    });
    await page.addInitScript(() => {
        window.addEventListener('yumaniwa:arrival-ready', () => {
            window.setTimeout(() => { window.guideReadyOnArrival = isMessageOpen; }, 100);
        }, {once:true});
    });
    await page.goto(new URL(query, base).href);
    await page.waitForFunction(() => typeof window.guideReadyOnArrival === 'boolean');
    assert.equal(await page.evaluate(() => window.guideReadyOnArrival), true);
    await page.waitForFunction(() => window.YUMANIWA_ARRIVAL_READY && isMessageOpen);
    await checkHomeTitle(page);
    return page;
}
const lang = page => page.locator('html').getAttribute('lang');
const position = page => page.evaluate(() => [currentScene, player.x, player.y, player.dir, performance.timeOrigin]);
const checkMissing = async page => assert.deepEqual(await page.evaluate(() => TownLanguage.missing()), []);

async function switchTown(page) {
    const before = await lang(page);
    const picker = page.locator('#town-language');
    await picker.locator('.active').click();
    assert.equal(await lang(page), before);
    await picker.locator('button:not(.active)').click();
    assert.equal(await picker.locator('.active').getAttribute('aria-expanded'), 'false');
    await checkHomeTitle(page);
}

// Exercise the work's own locale, including the extra iframe used by Patavision.
async function bilingualWorks() {
    const page = await browser.newPage({ locale: 'ja-JP' });
    await page.goto(new URL('?lang=ja', base).href, {waitUntil:'domcontentloaded'});
    await page.waitForFunction(() => window.TownLanguage?.current() === 'ja');
    const works = {
        orbit: 'window.OrbitText?.locale',
        'coffee-factory': 'window.SSE?.i18n.language',
        'rojiura-masala': 'window.SSE?.i18n.language',
        'junkissa-dive': 'typeof JD !== "undefined" && JD.lang',
        'midnight-cola': 'typeof gameState !== "undefined" && gameState?.language'
    };
    for (const expected of ['en', 'ja']) {
        await switchTown(page);
        for (const nested of [false, true]) {
            for (const [id, expression] of Object.entries(works)) {
                const outer = await page.evaluateHandle(({nested, id}) => {
                    const host = document.body.appendChild(document.createElement('iframe'));
                    const frame = nested ? host.contentDocument.body.appendChild(document.createElement('iframe')) : host;
                    frame.src = './works/' + id + '/index.html';
                    return host;
                }, {nested, id});
                const host = await outer.asElement().contentFrame();
                const work = nested ? host.childFrames()[0] : host;
                await work.waitForURL('**/works/' + id + '/index.html', {waitUntil:'domcontentloaded'});
                // The sketch can initialize on the first animation frame.
                await work.waitForFunction('(' + expression + ') === "' + expected + '"' +
                    (expected === 'ja' ? ' || (' + expression + ') === "jp"' : ''), null, {timeout:8000});
                await outer.evaluate(el => el.remove());
                await outer.dispose();
            }
        }
    }
    await page.close();
    console.log('PASS town language in all five bilingual works, direct and nested');
}
async function languages() {
    const page = await visit('ja-JP', '?lang=en&test=1#walk', 390, 844);
    const toggle = page.locator('#town-language');
    async function checkSwitch(selected) {
        const hit = await toggle.boundingBox();
        assert.ok(hit.width >= 44 && hit.height >= 44);
        for (const code of ['ja', 'en']) {
            const mark = toggle.locator('[data-lang="' + code + '"] rect');
            assert.equal(await mark.evaluate(el => getComputedStyle(el).fill !== 'none'), code === selected);
        }
    }
    const speech = page.locator('#speech');
    const initial = await position(page);
    assert.equal(await lang(page), 'en');
    assert.equal(await speech.innerText(), 'A little time before my next train.\nI wonder what this town is like.');
    assert.equal(await page.evaluate(() => TownLanguage.text('湯間庭新報のバックナンバー')),
        'Yumaniwa Shinpo archives (in Japanese)');
    await checkSwitch('en');
    await switchTown(page);
    await checkSwitch('ja');
    assert.equal(await speech.innerText(), '次の電車まで、少し時間がある。\nどんな町なんだろう。');
    assert.equal(await lang(page), 'ja');
    assert.deepEqual(await position(page), initial);
    assert.match(page.url(), /lang=ja&test=1#walk/);
    await toggle.locator('.active').focus();
    await page.keyboard.press('Enter');
    await toggle.locator('button[data-key="en"]').focus();
    await page.keyboard.press('Enter');
    await checkSwitch('en');
    assert.equal(await lang(page), 'en');
    assert.equal(await page.evaluate(() => isMessageOpen), true);
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('Space');
    assert.equal(await page.evaluate(() => isMessageOpen), false);
    await page.goto(base.href);
    await page.waitForFunction(() => typeof window.guideReadyOnArrival === 'boolean');
    assert.equal(await page.evaluate(() => window.guideReadyOnArrival), false);
    assert.equal(await lang(page), 'en');
    await page.goto(new URL('?lang=ja', base).href);
    assert.equal(await lang(page), 'ja');
    await page.goto(base.href);
    assert.equal(await lang(page), 'en', 'a shared link should not overwrite a saved preference');
    await checkHomeTitle(page);
    await page.close();

    const blocked = await visit('ja', '?lang=invalid', 1280, 800, true);
    assert.equal(await lang(blocked), 'ja');
    await switchTown(blocked);
    assert.equal(await lang(blocked), 'en');
    await blocked.keyboard.press('Enter');
    assert.equal(await blocked.evaluate(() => isMessageOpen), false);
    await blocked.close();
    console.log('PASS preference, direct links, first visit, keyboard, blocked storage');
}

async function checkStationCard(page, language) {
    const map = page.locator('#station-guide-map-layer');
    const hint = map.locator('.station-guide-map-hint');
    const body = map.locator('.station-guide-map-confirm-body');
    const go = map.locator('[data-action="confirm"]');
    assert.ok(await hint.isVisible());
    assert.equal(await hint.innerText(), language === 'en' ? 'Tap a destination' : '行き先をタップ');
    assert.ok(await body.isVisible());
    assert.equal(await body.innerText(), language === 'en' ? 'A small local station' : 'ローカル線の小さな駅');
    assert.equal(await go.count(), 1);
    assert.ok(await go.isHidden());
    assert.equal(await page.locator('#station-guide-map-layer.confirming').count(), 0);
}

async function map(page) {
    await page.evaluate(() => openStationGuideMap());
    await page.locator('#station-guide-map-layer.map-ready').waitFor();
    const badLabels = await page.evaluate(() => {
        const buttons = [...document.querySelectorAll('.station-guide-map-hotspot')];
        return [...document.querySelectorAll('.station-guide-map-label')].filter(node => {
            const box = node.getBoundingClientRect();
            const button = buttons.find(b => b.ariaLabel === node.firstElementChild.textContent);
            return !button || node.scrollWidth > node.clientWidth + 1 ||
                [box.top + 2, box.bottom - 2].some(y =>
                    [box.left + 2, box.x + box.width / 2, box.right - 2].some(x =>
                        document.elementFromPoint(x, y) !== button));
        }).map(node => node.innerText);
    });
    assert.deepEqual(badLabels, []);
    for (const spot of await page.locator('.station-guide-map-hotspot').all()) {
        await spot.click();
        const id = await spot.getAttribute('data-hotspot-id');
        if (id === 'station') {
            await checkStationCard(page, 'en');
            continue;
        }
        if (id === 'current') {
            await page.locator('#station-guide-map-layer.visible').waitFor({state:'hidden'});
            assert.equal(await page.evaluate(() => isStationGuideMapOpen), false);
            await page.evaluate(() => openStationGuideMap());
            await page.locator('#station-guide-map-layer.map-ready').waitFor();
            continue;
        }
        assert.equal(await page.locator('.station-guide-map-confirm-title').innerText(), await spot.getAttribute('aria-label'));
        await page.getByRole('button', {name:'Back to map', exact:true}).click();
    }
    assert.equal(await page.locator('.station-guide-map-close').innerText(), '← Station');
    await page.locator('.station-guide-map-close').click();
    await checkMissing(page);
}

async function walk() {
    const page = await visit('en-US', '', 320, 568);
    assert.equal(await lang(page), 'en');
    // While the town crest is visible a tap reveals the guide instead of closing it.
    await page.locator('#town-loading-layer.yunowa').waitFor({state:'detached'});
    await page.locator('#message-window').tap();
    await page.locator('#message-window').waitFor({state:'hidden'});
    for (const id of await page.evaluate(() => Object.keys(TOWN_SCENE_MAPS))) {
        await page.evaluate(async id => {
            await document.getElementById('artwork').contentWindow.prepareDistrict(id);
            changeScene(id);
            draw();
        }, id);
        await page.waitForFunction(id => currentScene === id && canControlTownPlayer(), id);
        const before = await position(page);
        const title = page.locator('#area-title-main');
        const name = await title.textContent();
        assert.match(name, /^[A-Za-z \n]+$/);
        await switchTown(page);
        assert.match(await title.textContent(), /[ぁ-ヿ一-龯]/u);
        await switchTown(page);
        assert.equal(await title.textContent(), name);
        assert.deepEqual(await position(page), before);
    }
    await checkMissing(page);
    await page.evaluate(() => changeScene('station_plaza'));
    await page.waitForFunction(() => canControlTownPlayer());
    for (const [width,height] of [[320,568],[568,320],[390,844],[1280,800]]) {
        await page.setViewportSize({width,height});
        await map(page);
    }
    await page.setViewportSize({width:320,height:568});
    await switchTown(page);
    await page.evaluate(() => openStationGuideMap());
    await page.locator('#station-guide-map-layer.map-ready').waitFor();
    assert.equal(await page.locator('.station-guide-map-close').innerText(), '← 駅前へ');
    await page.locator('[data-hotspot-id="station"]').tap();
    await checkStationCard(page, 'ja');
    await page.locator('.station-guide-map-close').click();
    await page.evaluate(() => showMessage(YUMANIWA_GHOST_NPC.prepareActivation({}).text));
    const original = await page.locator('#speech').innerText();
    const memory = await page.evaluate(() => JSON.stringify(localStorage));
    await switchTown(page);
    assert.notEqual(await page.locator('#speech').innerText(), original);
    await switchTown(page);
    assert.equal(await page.locator('#speech').innerText(), original);
    assert.equal(await page.evaluate(() => JSON.stringify(localStorage)), memory);
    await switchTown(page);
    await page.locator('#message-window').tap();
    await page.evaluate(() => {
        const scan = value => {
            if (typeof value === 'string') TownLanguage.text(value);
            else if (value && typeof value === 'object') Object.values(value).forEach(scan);
        };
        scan([GHOST_DIALOGUE, TOWN_UPDATES, WORK_GUIDE_META, WORK_GUIDE_MOODS, TOWN_MEMORY_SEEDS]);
        for (const scene of Object.values(TOWN_SCENE_MAPS)) {
            for (const t of scene.triggers) scan([t.label, t.actionLabel, t.text]);
        }
        for (const work of WORKS) scan([work.title,work.frameTitle,work.menuTitle,work.menuCategory,work.menuDescription,work.returnLabel]);
        for (const dest of Object.values(DESTINATIONS)) {
            scan([dest.title, dest.description, dest.flavor, dest.menuTitle]);
            if (dest.id === 'shinpo_board') continue;
            for (const item of dest.items) scan([item.label.replace(/<time>.*?<\/time>/,''),item.text]);
        }
    });
    await checkMissing(page);
    await page.evaluate(() => changeScene('town_update_history'));
    await page.getByRole('button', {name:'Continue'}).click();
    await page.locator('.town-update-nav-arrow').last().click();
    await page.locator('.town-update-entries button').first().click();
    await page.getByRole('button', {name:'Back to menu'}).click();
    assert.match(await page.locator('.town-update-nav-page').innerText(), /^2 /);
    await page.evaluate(() => openTownPlaceFromRoute('leisure_catalog'));
    const cabinet = page.frameLocator('dialog[data-patavision][open] iframe');
    await cabinet.locator('#selected').filter({hasText:/^001/}).waitFor({state:'attached'});
    assert.equal(await cabinet.locator('#go:not(:disabled)').getAttribute('aria-label'), 'Play');
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => currentScene === 'leisure_center_map' && canControlTownPlayer());
    // The text catalogue remains available when the cabinet cannot load its artwork.
    await page.route('**/patavision-20/part6.png*', r => r.abort());
    await page.evaluate(() => openTownPlaceFromRoute('leisure_catalog'));
    await page.locator('[data-guide-action=all]').click();
    const count = await page.evaluate(() => WORKS.filter(w => w.status === 'open').length);
    for (let i=0; i<count; i++) {
        const card = page.locator('.work-guide-copy');
        assert.doesNotMatch(await card.innerText(), /[ぁ-ん一-龯]/u);
        assert.ok(await card.evaluate(e => e.scrollWidth <= e.clientWidth + 1));
        await page.locator('[data-guide-action=next]').click();
    }
    await page.evaluate(() => openWorkPlayer({...getWorkById('rojiura-masala'), launch:'embedded', entry:'about:blank'}));
    const closeWork = page.locator('#tw-close');
    await closeWork.waitFor();
    assert.equal(await closeWork.getAttribute('aria-label'), 'Back to town');
    assert.equal(await closeWork.innerText(), 'Back to town');
    assert.equal(await page.locator('.tw-head,.tw-tools,#tw-title,#tw-place').count(),0);
    assert.ok(await closeWork.evaluate(e => e.scrollWidth <= e.clientWidth + 1));
    assert.equal(await page.locator('#work-player-controls').isVisible(), false);
    assert.equal(await page.locator('#town-language').isVisible(), false);
    await closeWork.tap();
    await page.locator('#work-player.visible').waitFor({state:'hidden'});
    await page.evaluate(() => changeScene('shinpo_board'));
    const board = page.frameLocator('#scene-container iframe[data-articles]');
    await board.locator('#rack .note').first().waitFor();
    assert.match(await board.locator('#rack').getAttribute('aria-label'), /in Japanese/);
    assert.equal(await page.locator('#town-language').isVisible(), false);
    await checkMissing(page);
    assert.equal(await page.evaluate(() => TownLanguage.text('未訳のテスト')), '未訳のテスト');
    assert.deepEqual(await page.evaluate(() => TownLanguage.missing()), ['未訳のテスト']);
    await page.close();
    console.log('PASS districts, map targets, town copy, guide, work return, articles, missing translations');
}

try {
    await languages();
    await bilingualWorks();
    await walk();
    assert.deepEqual(errors, []);
} finally {
    await browser.close();
}
