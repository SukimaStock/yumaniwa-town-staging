import assert from 'node:assert/strict';
import {setTimeout as delay} from 'node:timers/promises';
import {
  collect, cutBrowser, disk, enterPreview, fill, fillDialog, resume, snapshot, start
} from './v69-cut-browser.mjs';
import {career} from './v69-staff-fixture.mjs';

const engine = process.env.AMBER_PRODUCTION_CLOCK_ENGINE ?? 'chromium';
const monthMs = 6000;
const stepMs = 100;
const saveKey = 'sukimastock.local-ambertime.main.v69';

function pausedRecord(career, elapsed) {
  return JSON.stringify({...JSON.parse(career.record()), elapsed});
}

async function waitForClock(page, label, read) {
  const end = Date.now() + 10000;
  let result;
  do {
    result = await read();
    if (result) return result;
    await delay(20);
  } while (Date.now() < end);
  const diagnostics = await page.evaluate(() => ({
    ...amberPlacement.diagnostics(),
    month: amberPlacement.snapshot()?.core.month,
    elapsed: window.readClockLedger?.().elapsed
  }));
  assert.fail(`${label}: ${JSON.stringify(diagnostics)}`);
}

async function freezeClock(page) {
  const start = new Date('2026-12-10T08:00:00Z');
  await page.clock.install({time:start});
  await page.clock.pauseAt(new Date(+start + 1000));
}

async function startClock(page) {
  const button = page.locator('#toggle-time');
  await button.waitFor({state:'visible'});
  assert.equal(await button.isEnabled(), true);
  await button.evaluate(node => node.click());
  await waitForClock(page, 'scheduler did not start', () =>
    page.evaluate(() => amberPlacement.diagnostics().clockPending));
}

function ledgerProbe(source) {
  const transition = 'function advanceRecentLedger(before2, after, ledger) {';
  const commit = 'await versionedStorage.commit(expected, store => writer(store, SAVE_KEY, expected, text2));';
  const debug = 'if (debugEnabled) window.amberPlacement =';
  for (const anchor of [transition, commit, debug]) assert.equal(source.split(anchor).length, 2, anchor);
  return source.replace(transition, `${transition}
    if (window.clockTransitions && before2.core.month !== after.core.month) {
      window.clockTransitions.push(structuredClone({
        beforeMonth: before2.core.month, afterMonth: after.core.month,
        beforeOperations: before2.operations, afterOperations: after.operations, ledger
      }));
    }`).replace(commit, `
    if (window.clockCommitGate && next.core.month !== committedSession.game.core.month) {
      await window.clockCommitGate({ expected, candidate: text2 });
    }
    ${commit}
  `).replace(debug, `
    if (debugEnabled) window.readClockLedger = () => structuredClone({
      recentLedger, caskSlots, lastSavedText, elapsed,
      committedMonth: committedSession?.game.core.month,
      committedLedger: committedSession?.recentLedger
    });
    ${debug}
  `);
}

async function watchCommittedWrites(page) {
  await page.evaluate(saveKey => {
    const put = IDBObjectStore.prototype.put;
    const writes = new WeakMap();
    window.clockWrites = [];
    IDBObjectStore.prototype.put = function(value, key) {
      const request = put.call(this, value, key);
      const tx = this.transaction;
      if (this.name !== 'records' || tx.mode !== 'readwrite' ||
          tx.db.name !== 'sukimastock.ambertime:' + location.pathname ||
          (key !== saveKey && key !== '@revision')) return request;
      if (!writes.has(tx)) {
        const entry = {};
        writes.set(tx, entry);
        tx.addEventListener('complete', () => window.clockWrites.push(entry));
      }
      writes.get(tx)[key === saveKey ? 'raw' : 'revision'] = value;
      return request;
    };
  }, saveKey);
}

const readLedger = page => page.evaluate(() => readClockLedger());

export function registerClockPublication(name) {
  cutBrowser(name, async open => {
    const c = await career();
    const caskId = c.fill();
    const {D,step} = c;
    // Six months and a partial bottling leave a single bottle's volume.
    // The next natural aging step both ends the cask and releases its slot.
    for (let i = 0; i < 6; i++) step(D.tickDistillery, c.game.core.month);
    const quote = D.quote(c.game, caskId);
    step(D.bottleBranded, caskId, {name:'AmberTime'}, quote.count - 1);
    assert.equal(D.quote(c.game, caskId).count, 1);
    const page = await open(pausedRecord(c, monthMs-stepMs), {bundle:ledgerProbe});
    await freezeClock(page);
    await startClock(page);
    const before = await disk(page);
    const previous = JSON.parse(before.raw);
    const beforeGame = await snapshot(page);
    assert.equal(previous.elapsed, monthMs-stepMs);
    assert.equal(previous.recentLedger.active[0].caskId, caskId);

    await page.evaluate(() => {
      window.clockTransitions = [];
      window.clockCommitGate = async write => {
        window.clockHeldWrite = write;
        await new Promise(resolve => { window.releaseClockCommit = resolve; });
      };
    });
    await page.clock.runFor(stepMs);
    const held = await waitForClock(page, 'monthly save did not reach the commit gate', () =>
      page.evaluate(() => window.clockHeldWrite));
    const candidate = JSON.parse(held.candidate);
    try {
      assert.equal(held.expected, before.raw);
      assert.deepEqual(await disk(page), before);
      assert.deepEqual(await readLedger(page), {
        elapsed:0, lastSavedText:before.raw, recentLedger:previous.recentLedger,
        caskSlots:previous.caskSlots, committedMonth:beforeGame.core.month,
        committedLedger:previous.recentLedger
      });
      const afterGame = await snapshot(page);
      assert.equal(afterGame.core.month, beforeGame.core.month + 1);
      assert.deepEqual(await page.evaluate(() => window.clockTransitions), [{
        beforeMonth:beforeGame.core.month, afterMonth:afterGame.core.month,
        beforeOperations:beforeGame.operations, afterOperations:afterGame.operations, ledger:previous.recentLedger
      }]);
      assert.equal(candidate.recentLedger.month, afterGame.core.month);
      assert.deepEqual(afterGame.core.casks, []);
      assert.deepEqual(candidate.recentLedger.active, []);
      const ended = candidate.recentLedger.ended.find(entry => entry.caskId === caskId);
      assert.equal(ended.status, 'ended');
      assert.equal(ended.endedMonth, afterGame.core.month);
      assert.equal(ended.age, beforeGame.core.casks[0].age + 1);
      assert.ok(ended.litres < beforeGame.core.casks[0].litres);
      assert.deepEqual(previous.caskSlots, [caskId,null,null,null]);
      assert.deepEqual(candidate.caskSlots, [null,null,null,null]);
    } finally {
      await page.evaluate(() => {
        window.clockCommitGate = null;
        window.releaseClockCommit();
      });
    }
    const published = await waitForClock(page, 'candidate ledger was not published', async () => {
      const live = await readLedger(page);
      return live.lastSavedText === held.candidate && live;
    });
    assert.deepEqual(await disk(page), {raw:held.candidate, revision:before.revision + 1});
    assert.deepEqual(published.recentLedger, candidate.recentLedger);
    assert.deepEqual(published.caskSlots, candidate.caskSlots);
    assert.deepEqual(published.committedLedger, candidate.recentLedger);
    assert.equal(published.committedMonth, candidate.recentLedger.month);
  }, {engine});
}

export function registerPreviewClock(name) {
  cutBrowser(name, async open => {
    const c = await career();
    c.fill();
    const page = await open(c.record(), {bundle:ledgerProbe});
    const formal = await disk(page);
    await enterPreview(page);
    await start(page);
    await collect(page);
    const glass = page.locator('#distill-glass');
    await page.waitForFunction(() => !document.querySelector('#distill-glass').disabled);
    await glass.tap();
    await fillDialog(page);
    await fill(page);
    await page.locator('body[data-room=warehouse]').waitFor();
    // Pause the real clock before replacing it so its pending timer cannot
    // belong to the previous clock implementation.
    if (await page.evaluate(() => amberPlacement.diagnostics().clockPending)) {
      await page.locator('#toggle-time').tap();
      await waitForClock(page, 'preview clock did not pause', () =>
        page.evaluate(() => !amberPlacement.diagnostics().clockPending));
    }
    await freezeClock(page);
    const beforeGame = await snapshot(page);
    const previous = await readLedger(page);
    assert.equal(previous.recentLedger.active[0].caskId, beforeGame.core.casks[0].id);
    await page.evaluate(() => { window.clockTransitions = []; });
    await startClock(page);
    // The callback schedules the next tick after its async work. Advance one
    // step at a time and stop at the first observed monthly ledger transition.
    const steps = (monthMs - previous.elapsed) / stepMs;
    for (let i = 0; i <= steps; i++) {
      await page.clock.runFor(stepMs);
      if (await page.evaluate(() => window.clockTransitions.length)) break;
    }
    const published = await waitForClock(page, 'preview did not publish the next month', async () => {
      const live = await readLedger(page);
      return live.recentLedger.month === beforeGame.core.month + 1 && live;
    });
    const afterGame = await snapshot(page);
    assert.deepEqual(await page.evaluate(() => window.clockTransitions), [{
      beforeMonth:beforeGame.core.month, afterMonth:afterGame.core.month,
      beforeOperations:beforeGame.operations, afterOperations:afterGame.operations, ledger:previous.recentLedger
    }]);
    assert.equal(afterGame.core.month, beforeGame.core.month + 1);
    assert.equal(published.recentLedger.operationCount, afterGame.operations.length);
    assert.deepEqual(published.committedLedger, published.recentLedger);
    assert.equal(published.committedMonth, afterGame.core.month);
    assert.deepEqual(await page.evaluate(() => window.previewAccess), []);
    await page.clock.resume();
    await resume(page);
    assert.deepEqual(await disk(page), formal);
  }, {engine});
}

async function legacyCompletionFixture(boundary) {
  const c = await career();
  const {D,step} = c;
  step(D.startDistillation);
  let elapsed = boundary ? 2100 : 0;
  for (let progress = 0; progress < 98; progress++) {
    if (progress === 40) step(D.beginCollection);
    step(D.distillStep);
    elapsed += stepMs;
    if (elapsed === monthMs) {
      step(D.tickDistillery, c.game.core.month);
      elapsed = 0;
    }
  }
  assert.equal(c.game.still.distillation.progress, 98);
  assert.equal(elapsed, boundary ? 5900 : 3800);
  const raw = pausedRecord(c, elapsed);
  const initialMonth = c.game.core.month;
  step(D.distillStep);
  step(D.stopDistillation);
  assert.equal(c.game.still.phase, 'filling');
  const completion = JSON.parse(c.record());
  if (boundary) step(D.tickDistillery, initialMonth);
  return {raw, initialMonth, completion, final:structuredClone(c.game), end:JSON.parse(c.record())};
}

export function registerTimedCompletion(name, {boundary}) {
  cutBrowser(name, async open => {
    const fixture = await legacyCompletionFixture(boundary);
    const page = await open(fixture.raw);
    await freezeClock(page);
    await startClock(page);
    const before = await disk(page);
    assert.equal((await snapshot(page)).still.distillation.progress, 98);
    await watchCommittedWrites(page);

    await page.clock.runFor(stepMs);
    const quantity = boundary ? 2 : 1;
    const writes = await waitForClock(page, 'completion was not durably saved', async () => {
      const recorded = await page.evaluate(() => window.clockWrites);
      return recorded.length >= quantity && recorded;
    });
    assert.equal(writes.length, quantity);
    const saved = JSON.parse(writes[0].raw);
    assert.equal(writes[0].revision, before.revision + 1);
    assert.equal(saved.elapsed, boundary ? 5900 : 3900);
    assert.equal(saved.recentLedger.month, fixture.initialMonth);
    assert.equal(saved.userPaused, false);
    assert.deepEqual(saved.game, fixture.completion.game);
    assert.deepEqual(saved.recentLedger, fixture.completion.recentLedger);
    assert.deepEqual(saved.historyRecord, fixture.completion.historyRecord);
    if (boundary) {
      const next = JSON.parse(writes[1].raw);
      assert.equal(writes[1].revision, before.revision + 2);
      assert.equal(next.elapsed, 0);
      assert.equal(next.recentLedger.month, fixture.initialMonth + 1);
      assert.deepEqual(next.game, fixture.end.game);
    }
    await page.locator('body[data-phase=filling]').waitFor();
    assert.deepEqual(await snapshot(page), fixture.final);
    assert.deepEqual(await disk(page), writes.at(-1));
    assert.deepEqual(await page.evaluate(() => window.clockWrites), writes);

    await page.clock.resume();
    await resume(page);
    assert.deepEqual(await snapshot(page), fixture.final);
    assert.deepEqual(await disk(page), writes.at(-1));
  }, {engine});
}
