import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import {checkRecovery, disk, snapshot} from './v69-cut-browser.mjs';

const regional = 'trial-region-desk';

async function career(name) {
  const code = await readFile(new URL('../v69/preview-cases-a.js', import.meta.url), 'utf8');
  const record = vm.runInNewContext(code + ';amberTimePreviewCasesA')[name];
  assert.equal(typeof record, 'string', name);
  return record;
}

async function blockedCareer(kind) {
  const source = await readFile(new URL('../v69/game.js', import.meta.url), 'utf8');
  const marker = 'var caskSlots = [null, null, null, null];';
  assert.equal(source.split(marker).length, 2);
  const record = kind === 'fill' ? await career('overseas-27-3-60') : null;
  const context = vm.createContext({caseKind:kind, sourceRecord:record, structuredClone, Event, console, setTimeout, clearTimeout,
    document:{documentElement:{dataset:{}}, dispatchEvent(){}}});
  vm.runInContext('globalThis.window = globalThis', context);
  // Forge nothing in the save: build current snapshots from formal operations,
  // preserving the v69 reader, history, recall and exact operation replay.
  vm.runInContext(source.replace(marker, `{
    shopName = id => SHOPS4.find(s => s.id === id)?.name ?? id;
    const options = {enabled:true, serialize:D.serializeDistillery, restore:D.restoreDistillery,
      monthMs:PARALLEL_PARAMETERS2.monthMs, stepMs:PARALLEL_PARAMETERS2.distillStepMs};
    const session = sourceRecord ? readSession(sourceRecord, options) :
      createFreshSession(D, 42, seed => enableImmediateDepartment(enableRealityAging(newBottlingAssignmentDistillery(seed))));
    let {game, caskSlots, recentLedger, historyRecord} = session;
    pendingRecall = session.recallRecord;
    function step(action, ...args) {
      const next = action(game, ...args);
      caskSlots = reconcileCaskSlots(next, caskSlots);
      recentLedger = advanceRecentLedger(game, next, recentLedger);
      historyRecord = advanceHistoryRecord(game, next, historyRecord);
      game = next;
    }
    function prepareSmallBatch() {
      step(D.startRangeDistillation);
      step(D.beginCollection);
      for (let i = 0; i < 12; i++) step(D.distillStep);
      step(D.stopDistillation);
    }
    if (caseKind === "fill") {
      prepareSmallBatch();
    } else {
      for (let i = 0; i < 4; i++) {
        prepareSmallBatch();
        step(D.fillBarrel, "refill");
        if (i < 3) step(D.tickDistillery, game.core.month, {legacyFunds:true});
      }
      // v69 still reads the historical monthly funds-decision operation.
      for (let i = 0; i < 24 && !game.decisions.length; i++) {
        step(D.tickDistillery, game.core.month, {legacyFunds:true});
      }
      if (game.decisions[0]?.eventId !== "funds") throw Error("missing funds decision");
      if (caseKind === "tasting") step(D.sampleDistillery, game.decisions[0].caskId);
    }
    globalThis.fixture = serializeSession(game, {caskSlots, recentLedger, historyRecord,
      recallRecord:pendingRecall, userPaused:true, elapsed:0}, options);
    return;
  }
  ${marker}`), context);
  assert.equal(typeof context.fixture, 'string');
  if (kind === 'tasting') {
    const {game} = JSON.parse(context.fixture);
    assert.equal(game.tastingId, game.decisions[0].caskId);
  }
  return context.fixture;
}

function observeAcknowledgement(source) {
  const commit = '    await versionedStorage.commit(expected, store => writer(store, SAVE_KEY, expected, text2));';
  const entry = '\nboot();\n';
  assert.equal(source.split(commit).length, 2);
  assert.equal(source.split(entry).length, 2);
  return source.replace(commit,
    '    const gate = window.noticeHarness.hold(dialogueBefore, next, text2);\n' +
    '    if (gate) await gate;\n' + commit
  ).replace(entry, `
window.noticeView = {
  queue: queueNoticeAcknowledgement,
  pending: () => noticeAcknowledgementTimer !== null,
  map: () => ({announced: mapAnnounced, pending: mapPending, browsing: m0.isOpen}),
  render: render2,
};
boot();
`);
}

// Only the wait immediately before the real IndexedDB transaction is held.
// Aborting a write uses the original backing store and recovery path.
function prepareNotice(key) {
  return page => page.addInitScript(key => {
    let release;
    let target = key;
    const originalPut = IDBObjectStore.prototype.put;
    const originalHidden = Object.getOwnPropertyDescriptor(Document.prototype, 'hidden');
    const harness = window.noticeHarness = {
      held: [],
      attempts: [],
      hidden: false,
      fail: false,
      hold(before, after, raw) {
        if (after.operations.length !== (before?.operations.length ?? 0) + 1 ||
            after.operations.at(-1)?.key !== target) return;
        this.held.push({raw, map:window.noticeView.map()});
        return new Promise(resolve => { release = resolve; });
      },
      release({fail = false, retain = false} = {}) {
        if (!retain) target = null;
        this.fail = fail;
        release();
      }
    };
    Object.defineProperty(document, 'hidden', {configurable:true,
      get: () => harness.hidden || originalHidden.get.call(document)});
    IDBObjectStore.prototype.put = function(raw, key) {
      const sessionKey = 'sukimastock.local-ambertime.main.v69';
      if (this.name === 'records' && key === sessionKey &&
          this.transaction.db.name === 'sukimastock.ambertime:' + location.pathname) {
        const tested = harness.held.at(-1)?.raw === raw;
        const result = {tested, aborted:false, committed:false};
        harness.attempts.push(result);
        this.transaction.addEventListener('abort', () => { result.aborted = true; }, {once:true});
        this.transaction.addEventListener('complete', () => { result.committed = true; }, {once:true});
        if (tested && harness.fail) {
          harness.fail = false;
          throw new DOMException('Injected quota at acknowledgement put', 'QuotaExceededError');
        }
      }
      return originalPut.apply(this, arguments);
    };
  }, key);
}

const dialog = (page, kind) => page.locator(`#action-dialog[open][data-kind="${kind}"]`);
const hidden = (page, state) => page.evaluate(state => { window.noticeHarness.hidden = state; }, state);
const queue = page => page.evaluate(() => window.noticeView.queue());
const trace = page => page.evaluate(() => ({
  held:window.noticeHarness.held, attempts:window.noticeHarness.attempts,
  map:window.noticeView.map(), pending:window.noticeView.pending()
}));
const release = (page, options) => page.evaluate(options => window.noticeHarness.release(options), options);

async function settled(page) {
  await page.waitForFunction(() => window.amberPlacement.diagnostics().canSave &&
    document.documentElement.dataset.fontState === 'ready' &&
    document.querySelector('#game')?.hidden === false);
  const intro = page.locator('#action-dialog[open] [data-action=map-continue]');
  if (await intro.isVisible()) await intro.tap();
}

async function enterRoom(page, room) {
  await page.locator(`#room-nav [data-room="${room}"][data-scene-visible="true"]`).tap();
  await page.waitForFunction(room => document.body.dataset.room === room &&
    document.querySelector('#scene-root').dataset.room === room, room);
}

async function openRegionalOffer(page) {
  await page.locator('#shop-offer[data-pending-direct]').tap();
  await dialog(page, 'stockists').locator(`[data-action="regional-open"][data-id="${regional}"]`).tap();
  const view = dialog(page, 'shop-offer');
  await view.waitFor();
  return view;
}

async function candidateAtBoundary(page, key, baseline, operationCount) {
  await page.waitForFunction(() => window.noticeHarness.held.length === 1);
  const evidence = await trace(page);
  assert.equal(evidence.attempts.length, operationCount);
  await unchangedDisk(page, baseline);
  const candidate = JSON.parse(evidence.held[0].raw);
  const original = JSON.parse(baseline.raw);
  const operation = candidate.game.operations.at(-1);
  assert.equal(operation.key, key);
  assert.deepEqual(candidate.game.operations.slice(0, -1), original.game.operations);
  for (const field of ['core', 'trade', 'tastingId', 'decisions', 'records', 'releases']) {
    assert.deepEqual(candidate.game[field], original.game[field], field);
  }
  return {candidate, operation, map:evidence.held[0].map};
}

async function waitForCommit(page, baseline, candidate) {
  await page.waitForFunction(() => window.noticeHarness.attempts.some(x => x.tested && x.committed));
  const saved = await disk(page);
  assert.equal(saved.revision, baseline.revision + 1);
  assert.ok(saved.raw === JSON.stringify(candidate), 'committed record differs from inspected candidate');
  assert.deepEqual((await snapshot(page)).operations, candidate.game.operations);
  return saved;
}

async function unchangedDisk(page, original) {
  const saved = await disk(page);
  assert.equal(saved.revision, original.revision, 'unconfirmed acknowledgement changed the formal revision');
  assert.ok(saved.raw === original.raw, 'unconfirmed acknowledgement changed the formal record bytes');
}

function browserOptions() {
  return {engine:process.env.AMBER_NOTICE_ENGINE ?? 'chromium', timeout:120000};
}

async function assertFailure(page, baseline, initial, map) {
  await release(page, {fail:true});
  await checkRecovery(page, DOMException.QUOTA_EXCEEDED_ERR);
  await page.waitForFunction(() => window.noticeHarness.attempts.some(x => x.tested && x.aborted));
  const result = await trace(page);
  assert.equal(result.attempts.filter(x => x.tested && x.aborted).length, 1);
  assert.equal(result.attempts.filter(x => x.tested && x.committed).length, 0);
  await unchangedDisk(page, baseline);
  assert.deepEqual(await snapshot(page), initial);
  assert.deepEqual(result.map, map);
  assert.equal(await page.locator('#action-dialog[open],#m0-observation:visible').count(), 0);
  assert.equal(await page.locator('#retry-save').isEnabled(), true);

  // A delayed decision-acknowledgement task and renderer must both
  // respect the real save-denied recovery state, even with pending offers.
  await page.evaluate(() => {
    window.noticeView.queue();
    window.noticeView.render();
  });
  assert.equal((await trace(page)).pending, false);
  assert.equal((await trace(page)).attempts.length, result.attempts.length);
  await unchangedDisk(page, baseline);
}

export {browserOptions};

export async function checkNoticePriority(open) {
  const page = await open(await career('overseas-27-3-60'), {
    preparePage:prepareNotice('regional-notice'), bundle:observeAcknowledgement
  });
  await settled(page);
  await enterRoom(page, 'warehouse');
  const staff = page.locator('#open-staff-panel[data-pending-opportunity]');
  const shop = page.locator('#shop-offer[data-pending-direct]');
  await staff.waitFor();
  assert.equal(await page.locator('#action-dialog[open]').count(), 0);
  await enterRoom(page, 'sales');
  await shop.waitFor();
  assert.equal(await page.locator('#action-dialog[open]').count(), 0);
  const baseline = await disk(page);
  const attempts = (await trace(page)).attempts.length;
  const initial = await snapshot(page);
  assert.ok(initial.regionalPartners.offers.some(x => x.partnerId === regional && !x.notified));

  // Staff and shop opportunities are now passive. Selecting one may
  // display it, but a durable acknowledgement cannot become visible in
  // the formal model ahead of its IndexedDB commit.
  await hidden(page, true);
  await openRegionalOffer(page);
  assert.equal((await trace(page)).pending, false);
  assert.equal((await trace(page)).held.length, 0);
  assert.equal((await trace(page)).attempts.length, attempts);
  await unchangedDisk(page, baseline);
  await hidden(page, false);
  await queue(page);
  const {candidate, operation, map} = await candidateAtBoundary(page, 'regional-notice', baseline, attempts);
  assert.equal(operation.value.partnerId, regional);
  assert.deepEqual(await snapshot(page), initial);
  assert.equal(await dialog(page, 'world-map').count(), 0);
  await release(page);
  await waitForCommit(page, baseline, candidate);
  assert.deepEqual((await trace(page)).map, map);
  assert.ok((await snapshot(page)).regionalPartners.offers.some(x => x.partnerId === regional && x.notified));
  await page.close();

  const generation = await open(await career('national-handover'), {
    preparePage:prepareNotice('generation-notice'), bundle:observeAcknowledgement
  });
  const review = dialog(generation, 'generation-review');
  await review.waitFor();
  await generation.waitForFunction(() => window.noticeHarness.held.length === 1);
  const generationBase = await disk(generation);
  const count = (await trace(generation)).attempts.length;
  const pending = await candidateAtBoundary(generation, 'generation-notice', generationBase, count);
  assert.equal(await review.locator('[data-action="generation-recall"]').isDisabled(), true);
  assert.equal(await review.locator('[data-action="generation-history"]').isDisabled(), true);
  assert.equal(await dialog(generation, 'world-map').count(), 0);
  await release(generation);
  await waitForCommit(generation, generationBase, pending.candidate);
  await generation.waitForFunction(() => !document.querySelector('[data-action="generation-recall"]')?.disabled);
  await review.locator('[data-action="generation-history"]').tap();
  await dialog(generation, 'history').waitFor();
  await generation.close();

  for (const [kind, front] of [['tasting','inspect'], ['decision','decision'], ['fill','fill']]) {
    const blocked = await open(await blockedCareer(kind));
    await dialog(blocked, front).waitFor().catch(async error => {
      const details = await blocked.evaluate(() => {
        const model = window.amberPlacement.snapshot();
        return {kind:document.querySelector('#action-dialog[open]')?.dataset.kind,
          tasting:model.tastingId, phase:model.still.phase, pending:model.decisions.map(x => x.eventId),
          operations:model.operations.slice(-5).map(x => x.key),
          recovery:window.amberPlacement.diagnostics().lastSaveError};
      });
      throw new Error(`${kind} did not show ${front}: ${JSON.stringify(details)}`, {cause:error});
    });
    const state = await snapshot(blocked);
    if (kind === 'fill') {
      assert.equal(state.still.phase, 'filling');
      assert.ok(state.core.spirit);
      assert.ok(state.regionalPartners.offers.some(offer => !offer.notified));
    } else {
      assert.equal(state.decisions[0].eventId, 'funds');
      assert.equal(state.tastingId, kind === 'tasting' ? state.decisions[0].caskId : null);
    }
    assert.equal(await blocked.locator('#m0-observation').isVisible(), false);
    assert.equal(await blocked.locator('#shop-offer').isDisabled(), true);
    await blocked.close();
  }
}

export async function checkNoticeRecovery(open) {
  for (const entry of [
    {fixture:'pair-peat', key:'staff-opportunity-notice', kind:'staff-opportunity', job:'bottling'},
    {fixture:'overseas-27-3-60', key:'regional-notice', kind:'shop-offer'},
    {fixture:'national-handover', key:'generation-notice', kind:'generation-review'}
  ]) {
    const page = await open(await career(entry.fixture), {
      preparePage:prepareNotice(entry.key), bundle:observeAcknowledgement
    });
    if (entry.kind === 'generation-review') await page.waitForFunction(() => window.noticeHarness.held.length === 1);
    else await settled(page);
    if (entry.job) await enterRoom(page, 'warehouse');
    else if (entry.kind === 'shop-offer') await enterRoom(page, 'sales');
    const baseline = await disk(page);
    const initial = await snapshot(page);
    const count = (await trace(page)).attempts.length;
    if (entry.kind !== 'generation-review') {
      await hidden(page, true);
      if (entry.job) {
        await page.locator('#open-staff-panel[data-pending-opportunity]').tap();
      } else await openRegionalOffer(page);
      await dialog(page, entry.kind).waitFor();
      const background = await trace(page);
      assert.equal(background.pending, false);
      assert.equal(background.held.length, 0);
      assert.equal(background.attempts.length, count);
      await unchangedDisk(page, baseline);
      await hidden(page, false);
      await queue(page);
    }
    const pending = await candidateAtBoundary(page, entry.key, baseline, count);
    if (entry.job) assert.equal(pending.operation.value.kind, entry.job);
    await assertFailure(page, baseline, initial, pending.map);
    await page.close();
  }
}
