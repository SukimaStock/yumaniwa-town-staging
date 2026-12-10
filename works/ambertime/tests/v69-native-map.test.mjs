import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import {isDeepStrictEqual} from 'node:util';
import {setTimeout as delay} from 'node:timers/promises';
import {cutBrowser, disk, resume, snapshot} from './v69-cut-browser.mjs';

const engine = process.env.AMBER_MAP_ENGINE ?? 'chromium';
const fixture = 'overseas-27-3-60';
const stages = ['蒸留所', '近所', '町', '地方', '日本', '世界'];
const overseas = 'overseas-import-desk';
const nativeDesk = 'Lira Trade';
const product = 18;
const unitPrice = 22.38;
const drawer = page => page.locator('#m0-observation');
const control = (page, action) => drawer(page).locator(`[data-m0="${action}"]`);
const pin = (page, id) => drawer(page).locator(`.m0-pin[data-m0-shop="${id}"]`);
const stageLabel = page => drawer(page).locator('.m0-stage-name');

async function career(name = fixture) {
  // Use replayable careers already shipped for staged viewing and pause the
  // presentation clock before the normal import.
  const source = await readFile(new URL('../v69/preview-cases-a.js', import.meta.url), 'utf8');
  const cases = vm.runInNewContext(source + ';amberTimePreviewCasesA');
  const record = JSON.parse(cases[name]);
  return JSON.stringify({...record, userPaused:true});
}

async function waitForActiveCareer(page) {
  // This fixture loads through the compatibility path before the editable
  // session is ready. Start the read-only checkpoint after migration commits.
  await page.waitForFunction(() => window.amberPlacement?.diagnostics().canSave &&
    document.querySelector('#game').hidden === false &&
    document.querySelector('#recovery').hidden &&
    document.querySelector('#save-status').textContent === '保存済み' &&
    document.documentElement.dataset.fontState === 'ready' &&
    amberPlacement.snapshot().department?.immediateVersion, null, {polling:120});
  const dialog = page.locator('#action-dialog[open]');
  for (let i=0; i<6 && await dialog.count(); i++) {
    await dialog.locator('[data-action="map-continue"]:visible,#close-dialog:visible').first().tap();
  }
  await dialog.waitFor({state:'hidden'});
  await page.locator('#open-world-map[data-scene-visible="true"]').waitFor();
}

async function openMap(page, stage) {
  await page.locator('#open-world-map').tap();
  await page.locator('#m0-observation[data-mode="half"]').waitFor();
  await stageLabel(page).getByText(stage, {exact:true}).waitFor();
}

async function nextStage(page, stage) {
  await control(page, 'stage-next').tap();
  await stageLabel(page).getByText(stage, {exact:true}).waitFor();
}

async function closeMap(page) {
  await control(page, 'close').tap();
  await drawer(page).waitFor({state:'hidden'});
  assert.equal(await drawer(page).locator('.map-scenery-butterflies').getAttribute('data-active'), 'false');
}

async function selectPin(page, id) {
  await pin(page, id).tap();
  await drawer(page).locator(`.m0-pin[data-m0-shop="${id}"][aria-pressed="true"]`).waitFor();
  assert.deepEqual(await drawer(page).locator('.m0-pin[aria-pressed="true"]').evaluateAll(nodes =>
    nodes.map(node => node.dataset.m0Shop)), [id]);
  assert.deepEqual(await drawer(page).locator('.m0-corners:visible').evaluateAll(nodes =>
    nodes.map(node => node.dataset.m0Corners)), [id]);
}

async function selectStore(page, id, name) {
  await selectPin(page, id);
  const heading = drawer(page).locator('.m0-report strong');
  await heading.getByText(name, {exact:true}).waitFor();
}

async function expectNoSelection(page) {
  assert.equal(await drawer(page).locator('.m0-pin[aria-pressed="true"],.m0-corners:visible').count(), 0);
  assert.equal(await drawer(page).locator('.m0-report').isVisible(), false);
}

const terrain = page => drawer(page).locator('.m0-map-layer > canvas').evaluate(canvas => canvas.toDataURL());

async function sameRecord(page, record) {
  const actual = await disk(page);
  assert.equal(actual.revision, record.revision, 'formal revision stays unchanged');
  assert.ok(actual.raw === record.raw, 'formal save bytes stay unchanged');
}

async function sameCareer(page, state) {
  const actual = await snapshot(page);
  assert.ok(isDeepStrictEqual(actual,state),
    `live game differs from checkpoint (month ${actual.core.month}, cash ${actual.core.cash}, operations ${actual.operations.length})`);
}

async function verifyLocalScenery(open) {
  // This existing career has a delivery in the previous month, in summer.
  const page = await open(await career('pair-origin'));
  await waitForActiveCareer(page);
  const before = await snapshot(page), saved = await disk(page);
  await openMap(page, stages[0]);
  for (const stage of stages.slice(1, 4)) await nextStage(page, stage);
  const butterfly = drawer(page).locator('.map-scenery-butterfly[data-scenery-partner="trial-region-desk"]');
  await butterfly.waitFor({state:'attached'});
  assert.equal(await butterfly.isVisible(), false);
  await page.emulateMedia({reducedMotion:'no-preference'});
  await butterfly.waitFor();
  const anchor = await butterfly.getAttribute('style');
  const pixels = await terrain(page);
  assert.equal(await butterfly.evaluate(node => getComputedStyle(node.parentElement).pointerEvents), 'none');
  await selectStore(page, 'trial-region-desk', '河岸酒販');
  assert.equal(await butterfly.getAttribute('style'), anchor);
  assert.equal(await terrain(page), pixels);
  await page.emulateMedia({reducedMotion:'reduce'});
  await butterfly.waitFor({state:'hidden'});

  // The atlas already has wider rumor levels, but neither farther desk
  // has a contract. Viewing those levels does not open a sales channel.
  assert.deepEqual(before.regionalPartners.contracts.map(contract => contract.partnerId), ['trial-region-desk']);
  for (const stage of stages.slice(4)) {
    await nextStage(page, stage);
    await expectNoSelection(page);
    assert.equal(await drawer(page).locator('.m0-pin').count(), 0);
  }
  await closeMap(page);
  await sameCareer(page, before);
  await sameRecord(page, saved);
}

cutBrowser('v69 formal map keeps one real touch cursor and leaves the career intact across six stages', async open => {
  const page = await open(await career());
  await waitForActiveCareer(page);
  const before = await snapshot(page), saved = await disk(page);
  assert.ok(saved.raw, 'continue persisted a formal career in IndexedDB');
  await openMap(page, stages[0]);
  assert.equal(await control(page, 'stage-prev').isDisabled(), true);
  assert.deepEqual(await drawer(page).locator('.m0-pin').evaluateAll(pins => pins.map(pin => pin.dataset.m0Shop)), ['retail']);
  await expectNoSelection(page);

  await nextStage(page, stages[1]);
  const frame = drawer(page).locator('.m0-map-window');
  const originalFrame = await frame.boundingBox(), localTerrain = await terrain(page);
  assert.ok(originalFrame.width > 0 && originalFrame.width === originalFrame.height);
  await selectStore(page, 'town-liquor', '井上酒店');
  await selectStore(page, 'supermarket', 'ふたばマート');
  assert.deepEqual(await frame.boundingBox(), originalFrame);
  assert.equal(await terrain(page), localTerrain, 'switching pins does not alter the atlas terrain');

  await control(page, 'inspect').tap();
  const detail = page.locator('#action-dialog[open][data-kind="stockist"]');
  await detail.waitFor();
  assert.match(await detail.locator('#dialog-title').innerText(), /ふたばマート/);
  await page.keyboard.press('Escape');
  await detail.waitFor({state:'hidden'});
  await drawer(page).waitFor();
  assert.equal(await pin(page, 'supermarket').getAttribute('aria-pressed'), 'true');

  const paintedStages = new Set([localTerrain]);
  for (const stage of stages.slice(2)) {
    await nextStage(page, stage);
    await expectNoSelection(page);
    paintedStages.add(await terrain(page));
  }
  assert.equal(paintedStages.size, 5, 'each reached atlas level paints distinct terrain');
  assert.equal(await control(page, 'stage-next').isDisabled(), true);
  await selectPin(page, 'w-port');
  const pending = drawer(page).locator('.m0-rows [data-m0-shop="w-port"]');
  assert.equal(await pending.locator('.market-shop-title').innerText(), 'North Pier');
  assert.equal(await pending.locator('[data-m0="inspect"]').innerText(), '申し出を見る');
  assert.equal(await drawer(page).locator('[data-m0="trade"]:visible').count(), 0);
  await selectStore(page, overseas, nativeDesk);
  await selectStore(page, 'w-sea', 'Maris Wine');
  await control(page, 'advance').tap();
  await page.locator('#m0-observation[data-mode="full"]').waitFor();
  assert.equal(await pin(page, 'w-sea').getAttribute('aria-pressed'), 'true');
  assert.ok((await frame.boundingBox()).width > originalFrame.width);

  await closeMap(page);
  assert.equal(await page.locator('#open-world-map').isEnabled(), true);
  await sameCareer(page, before);
  await sameRecord(page, saved);
  await resume(page);
  await waitForActiveCareer(page);
  assert.equal(await drawer(page).isVisible(), false);
  await openMap(page, stages[5]); // The same tab retains its UI-only camera bookmark.
  await expectNoSelection(page);
  await sameCareer(page, before);
  await sameRecord(page, saved);
  await closeMap(page);
  await page.close();
  await verifyLocalScenery(open);
}, {engine});

async function enterOverseasShelf(page, startingStage = stages[0]) {
  await openMap(page, startingStage);
  if (startingStage === stages[0]) for (const stage of stages.slice(1)) await nextStage(page, stage);
  await selectStore(page, overseas, nativeDesk);
  assert.equal(await drawer(page).locator('.map-dispatch').count(), 0, 'no truck for an old delivery');
  await control(page, 'trade').tap();
  await drawer(page).waitFor({state:'hidden'});
  await page.locator('#market-board:visible').waitFor();
  assert.equal(await page.locator('body').getAttribute('data-room'), 'sales');
  assert.equal(await page.locator('.market-stage-label').innerText(), stages[5]);
  assert.deepEqual(await page.locator('.market-shop.market-map-selected').evaluateAll(rows =>
    rows.map(row => row.dataset.marketShop)), [overseas]);
  assert.equal(await page.locator(`[data-market-shop="${overseas}"] .market-shop-name`).getAttribute('aria-current'), 'true');
  assert.equal(await page.locator('[data-market-place="trial-region-desk"],[data-market-place="town-liquor"]').count(), 0);
  return page.locator(`[data-market-place="${overseas}"]`);
}

async function quoteOne(page, desk) {
  await page.locator(`[data-market-release="${product}"]`).tap();
  await page.locator('[data-market-portion="1"]').tap();
  await desk.tap();
  const panel = page.locator('.market-return');
  await panel.waitFor();
  assert.match(await panel.innerText(), /Lira Trade[\s\S]*1本[\s\S]*合計 £22\.38/);
  return page.locator('[data-market-confirm="deliver"]');
}

async function expectCommittedDelivery(page, priorSerial) {
  const deadline = Date.now() + 10000;
  do {
    const committed = await disk(page);
    const game = await snapshot(page);
    if (game.regionalDeliveries.deliverySerial === priorSerial + 1 &&
        JSON.parse(committed.raw).game.operations.length === game.operations.length) {
      return {committed, game};
    }
    await delay(50);
  } while (Date.now() < deadline);
  assert.fail('the selected desk never published one durable delivery');
}

cutBrowser('v69 map desk handoff commits one actual overseas delivery and restores the new scenery and receipt', async open => {
  const page = await open(await career());
  await waitForActiveCareer(page);
  const desk = await enterOverseasShelf(page);
  const before = await snapshot(page), saved = await disk(page);
  const serial = before.regionalDeliveries.deliverySerial;
  const priorStock = before.core.products.find(item => item.id === product).stock;
  const priorReceipts = before.regionalDeliveries.recentReceipts;
  const contract = before.regionalPartners.contracts.find(entry => entry.partnerId === overseas);
  assert.ok(contract && priorStock > 1);
  assert.ok(before.core.month - priorReceipts.at(-1).month >= 3, 'the existing delivery is outside the scenery window');

  const button = await quoteOne(page, desk);
  await page.locator('[data-market-cancel="delivery"]').tap();
  await sameRecord(page, saved);
  await sameCareer(page, before);

  await quoteOne(page, desk);
  await page.evaluate(() => {
    const key = 'sukimastock.local-ambertime.main.v69';
    const put = IDBObjectStore.prototype.put;
    window.failedMapDelivery = 0;
    IDBObjectStore.prototype.put = function(value, id) {
      if (id === key && JSON.parse(value).game.operations.at(-1).key === 'regional-deliver') {
        window.failedMapDelivery++;
        throw new DOMException('Test quota for map delivery', 'QuotaExceededError');
      }
      return put.call(this, value, id);
    };
  });
  await button.tap();
  await page.locator('#retry-save').waitFor();
  assert.equal(await page.evaluate(() => window.failedMapDelivery), 1);
  assert.equal(await page.locator('.market-truck-lane').count(), 0);
  await sameRecord(page, saved);
  await sameCareer(page, before);

  await resume(page);
  await waitForActiveCareer(page);
  await sameRecord(page, saved);
  const restoredDesk = await enterOverseasShelf(page, stages[5]);
  const confirm = await quoteOne(page, restoredDesk);
  await confirm.tap();
  const {committed, game} = await expectCommittedDelivery(page, serial);
  assert.equal(committed.revision, saved.revision + 1);
  assert.equal(game.core.products.find(item => item.id === product).stock, priorStock - 1);
  assert.equal(game.core.cash, Math.round((before.core.cash + unitPrice) * 100) / 100);
  const receipts = game.regionalDeliveries.recentReceipts;
  assert.deepEqual(receipts.slice(0,-1), priorReceipts);
  const receipt = receipts.at(-1);
  assert.deepEqual(
    [receipt.partnerId, receipt.contractId, receipt.productId, receipt.count, receipt.unitPrice,
      receipt.revenue, receipt.customerSales],
    [overseas, contract.id, product, 1, unitPrice, unitPrice, null]
  );
  assert.deepEqual(game.regionalPartners.contracts, before.regionalPartners.contracts);
  assert.deepEqual(game.localDistribution.offers, before.localDistribution.offers);
  assert.deepEqual(game.core.products.filter(item => item.id !== product),
    before.core.products.filter(item => item.id !== product));
  assert.equal(game.labConnection.town.shipments.filter(shipment => shipment.id === receipt.id).length, 1);
  assert.deepEqual(game.operations.slice(0,before.operations.length), before.operations);
  assert.equal(game.operations.slice(before.operations.length).filter(op => op.key === 'regional-deliver').length, 1);

  await openMap(page, stages[5]);
  await selectStore(page, overseas, nativeDesk);
  assert.match(await drawer(page).locator('.m0-report').innerText(), /海外の流通圏へ出荷中/);
  const scenery = drawer(page).locator('.map-dispatch');
  await scenery.waitFor({state:'attached'});
  assert.equal(await scenery.locator('..').getAttribute('data-shipment'), receipt.id);
  assert.equal(await scenery.evaluate(node => getComputedStyle(node).pointerEvents), 'none');
  assert.equal(await scenery.isVisible(), false, 'reduced motion suppresses the dispatch animation');
  await page.emulateMedia({reducedMotion:'no-preference'});
  await scenery.waitFor();
  const truck = scenery.locator('.map-truck');
  assert.equal(await truck.evaluate(node => getComputedStyle(node).animationPlayState), 'running');
  await selectStore(page, 'w-sea', 'Maris Wine');
  assert.equal(await scenery.locator('..').getAttribute('data-shipment'), receipt.id);
  assert.equal(await drawer(page).locator('.map-scenery-butterfly').count(), 0, 'literal butterflies stay local in v69');
  await page.emulateMedia({reducedMotion:'reduce'});
  await closeMap(page);
  await resume(page);
  await waitForActiveCareer(page);
  await sameRecord(page, committed);
  await sameCareer(page, game);
  await openMap(page, stages[5]);
  await expectNoSelection(page);
  await scenery.waitFor({state:'attached'});
  assert.equal(await scenery.locator('..').getAttribute('data-shipment'), receipt.id);
  await closeMap(page);
}, {engine});
