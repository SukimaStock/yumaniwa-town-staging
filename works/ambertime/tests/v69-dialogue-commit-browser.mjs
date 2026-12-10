import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import {marketFixture} from '../v69/debug-fixtures.mjs';
import {checkRecovery, cutBrowser, disk, resume, snapshot} from './v69-cut-browser.mjs';

const month = 23;
const dialogueId = 'shop-dialogue-v2:42:23';
const dialogueText = 'うちのお客さん、ハイボール好きが多いんですよ。';

async function establishedShopRecord() {
  const source = await readFile(new URL('../v69/game.js', import.meta.url), 'utf8');
  const boundary = 'var caskSlots = [null, null, null, null];';
  assert.equal(source.split(boundary).length, 2);
  const context = vm.createContext({raw:marketFixture.raw, stopMonth:month - 1, structuredClone, Event, console,
    setTimeout, clearTimeout, document:{documentElement:{dataset:{}}, dispatchEvent(){}}});
  vm.runInContext('globalThis.window = globalThis', context);
  // The shipped placement fixture reached an actual town-liquor contract.
  // Prepare its legal history ahead of the known seed-42 shop conversation.
  await vm.runInContext(source.replace(boundary, `
    shopName = id => SHOPS4.find(row => row.id === id)?.name ?? id;
    let state = D.enableShopDialogue(D.enableAlleyBar(D.enableMarketRules(D.enableStoreMarket(enableStage4(restoreDistillery4(raw))))));
    state = enableImmediateDepartment(enableRealityAging(state));
    state = D.setMarketRetail(state, {productId:state.result.productId, count:3});
    while (state.core.month < stopMonth) {
      const previous = state.core.month;
      state = D.tickDistillery(state, previous);
      if (state.shop.offer) state = D.declineShop(state, state.shop.offer.shopId, state.shop.offer.id);
      if (state.core.month !== previous + 1) throw Error("Fixture month did not advance");
    }
    const first = state.operations.findIndex(op => !op.key.startsWith("enable-") && op.key !== "adopt-placement");
    const replayContext = emptyReplayContext();
    let replay = newDistillery5(state.seed), observedHistory, observedRecall;
    for (const [index, operation] of state.operations.entries()) {
      const before = replay;
      replay = apply4(replay, operation, replayContext, index);
      if (index === first - 1) {
        observedHistory = initializeHistoryRecord(replay);
        observedRecall = initializeRecall(replay);
      } else if (index >= first) {
        observedHistory = advanceHistoryRecord(before, replay, observedHistory);
        observedRecall = advanceRecall(before, replay, observedRecall);
      }
    }
    globalThis.record = serializeSession(state, {
      userPaused:true, elapsed:5900, caskSlots:initializeCaskSlots(state),
      recentLedger:migrateRecentLedger(state,{replay:observe=>D.replayDistilleryOperations(state,observe)}),
      historyRecord:observedHistory, recallRecord:observedRecall,
    }, {enabled:true, serialize:D.serializeDistillery, restore:D.restoreDistillery,
      monthMs:PARALLEL_PARAMETERS2.monthMs, stepMs:PARALLEL_PARAMETERS2.distillStepMs});
    return;
    ${boundary}
  `), context);
  assert.ok(context.record);
  return context.record;
}

function observeDialogue(source) {
  const boundary = '}, commit(before2, next, entry) {';
  assert.equal(source.split(boundary).length, 2);
  return source.replace(boundary, `${boundary}
    if (entry) window.dialogueBoundaryTrace.events.push({
      kind:"dialogue", before:before2.core.month, month:next.core.month,
      id:entry.id, text:entry.text
    });
  `);
}

async function preparePage(page) {
  await page.addInitScript(() => {
    const key = 'sukimastock.local-ambertime.main.v69';
    const trace = window.dialogueBoundaryTrace = {events:[], reject:false};
    const transaction = IDBDatabase.prototype.transaction;
    const writes = new WeakMap();
    IDBDatabase.prototype.transaction = function(...args) {
      const tx = transaction.apply(this, args);
      if (this.name === 'sukimastock.ambertime:' + location.pathname && tx.mode === 'readwrite') {
        tx.addEventListener('complete', () => {
          if (writes.has(tx)) trace.events.push({kind:'write', raw:writes.get(tx)});
        });
      }
      return tx;
    };
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function(value, name) {
      if (name !== key || this.name !== 'records' ||
          this.transaction.db.name !== 'sukimastock.ambertime:' + location.pathname) {
        return put.call(this, value, name);
      }
      if (trace.reject) {
        trace.reject = false;
        trace.events.push({kind:'rejected', candidate:value});
        throw new DOMException('Test dialogue quota', 'QuotaExceededError');
      }
      writes.set(this.transaction, value);
      return put.call(this, value, name);
    };
  });
}

async function showSales(page) {
  const intro = page.locator('[data-action="map-continue"]');
  if (await intro.isVisible()) await intro.tap();
  await page.locator('#room-nav [data-room="sales"]').tap();
  await page.locator('[data-market-place="retail"]').waitFor();
}

const trace = page => page.evaluate(() => dialogueBoundaryTrace.events);

export function registerDialogueCommit(name) {
  cutBrowser(name, async open => {
    const page = await open(await establishedShopRecord(), {bundle:observeDialogue, preparePage});
    await showSales(page);
    const time = new Date('2026-12-10T08:00:00Z');
    await page.clock.install({time});
    await page.clock.pauseAt(new Date(+time + 1000));
    await page.locator('#toggle-time').evaluate(button => button.click());
    await page.waitForFunction(() => amberPlacement.diagnostics().clockPending, null, {polling:25});
    const beforeGame = await snapshot(page);
    const before = await disk(page);
    assert.equal(beforeGame.core.month, month - 1);
    assert.equal(JSON.parse(before.raw).elapsed, 5900);
    assert.equal(beforeGame.shop.relations.some(relation => relation.shopId === 'town-liquor'), true);
    const notice = page.locator('#shop-dialogue-notice');
    assert.equal(await notice.isVisible(), false);
    await page.evaluate(() => {
      dialogueBoundaryTrace.events = [];
      dialogueBoundaryTrace.reject = true;
    });
    await page.clock.runFor(100);
    await checkRecovery(page);
    const rejected = await trace(page);
    assert.deepEqual(rejected.map(event => event.kind), ['rejected']);
    assert.deepEqual(await disk(page), before);
    assert.deepEqual(await snapshot(page), beforeGame);
    assert.equal(await notice.isVisible(), false);

    // The normal retry verifies the old checkpoint. The scheduler then retries
    // the same boundary, rather than treating the rejected month as committed.
    await page.locator('#retry-save').evaluate(button => button.click());
    await page.waitForFunction(() => document.getElementById('recovery').hidden &&
      amberPlacement.diagnostics().clockPending, null, {polling:25});
    await page.clock.runFor(100);
    await page.waitForFunction(expected => dialogueBoundaryTrace.events.some(event =>
      event.kind === 'dialogue' && event.id === expected), dialogueId, {polling:25});
    const published = await trace(page);
    const dialogue = {kind:'dialogue', before:month - 1, month, id:dialogueId, text:dialogueText};
    assert.deepEqual(published.filter(event => event.kind === 'dialogue'), [dialogue]);
    assert.equal(published.at(-1).kind, 'dialogue');
    assert.equal(published.at(-2).kind, 'write');
    const committed = await disk(page);
    assert.equal(committed.raw, published.at(-2).raw);
    assert.equal(committed.raw, rejected[0].candidate);
    assert.equal((await snapshot(page)).core.month, month);
    assert.equal(committed.revision, before.revision + published.filter(event => event.kind === 'write').length);

    for (let step = 0; step < 15 && !await notice.isVisible(); step++) {
      await page.clock.runFor(100);
    }
    assert.equal(await notice.isVisible(), true);
    assert.equal((await notice.locator('p').innerText()).replace(/\s/g, ''), dialogueText);
    await page.locator('#toggle-time').evaluate(button => button.click());
    await page.waitForFunction(() => !amberPlacement.diagnostics().clockPending, null, {polling:25});
    await page.clock.resume();
    const stableGame = await snapshot(page);
    await resume(page);
    assert.deepEqual(await snapshot(page), stableGame);
    assert.equal(await notice.isVisible(), false);
    assert.deepEqual((await trace(page)).filter(event => event.kind === 'dialogue'), []);
  }, {engine:process.env.AMBER_ECONOMY_ENGINE ?? 'chromium'});
}
