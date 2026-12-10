import assert from 'node:assert/strict';
import {setTimeout as delay} from 'node:timers/promises';
import {
  checkRecovery, cutBrowser, disk, fill, fillDialog, resume, snapshot
} from './v69-cut-browser.mjs';
import {career} from './v69-staff-fixture.mjs';

const engine = process.env.AMBER_SAVE_ENGINE ?? 'chromium';
const distillationStepMs = 100;
const monthMs = 6000;
const phases = ['progress', 'stop', 'fill'];

async function stockedCollection() {
  const c = await career();
  const {D,step} = c;
  const filled = c.fill();
  step(D.bottleBranded, filled, {name:'AmberTime'});
  step(D.tickDistillery);
  step(D.startRangeDistillation);
  step(D.beginCollection);
  for (let stepNumber = 0; stepNumber < 12; stepNumber++) step(D.distillStep);
  assert.equal(c.game.core.casks.length, 0);
  assert.ok(c.game.core.products.some(product => product.stock > 0));
  // This is a generated test session. Match the clock to its paused cut.
  const session = JSON.parse(c.record());
  session.elapsed = c.game.still.distillation.progress * distillationStepMs;
  return JSON.stringify(session);
}

const liveClock = page => page.locator('body').evaluate((body, duration) =>
  Math.round(Number(body.style.getPropertyValue('--month-progress')) * duration), monthMs
);

async function activate(page, selector) {
  // The progress scenario pauses Playwright's clock. A stable animation frame
  // is not required to click a control that is already exposed and enabled.
  const control = page.locator(selector);
  await control.waitFor({state:'visible'});
  assert.equal(await control.isEnabled(), true);
  await control.evaluate(button => button.click());
}

async function nextCommit(page, previous) {
  const end = Date.now() + 10000;
  do {
    const stored = await disk(page);
    if (stored.revision !== previous.revision) {
      assert.equal(stored.revision, previous.revision + 1);
      return stored;
    }
    await delay(20);
  } while (Date.now() < end);
  assert.fail('IndexedDB did not publish the next revision');
}

async function watchAttempt(page, failure) {
  await page.evaluate(failure => {
    const store = IDBObjectStore.prototype;
    const get = store.get;
    const put = store.put;
    const main = 'sukimastock.local-ambertime.main.v69';
    const formal = objectStore => objectStore.name === 'records' &&
      objectStore.transaction.mode === 'readwrite' &&
      objectStore.transaction.db.name === 'sukimastock.ambertime:' + location.pathname;
    window.amberWriteEvents = [];
    store.get = function(key) {
      const request = get.call(this, key);
      if (key === '@revision' && formal(this)) {
        const tx = this.transaction;
        request.addEventListener('success', () => window.amberWriteEvents.push(['revision', request.result]));
        tx.addEventListener('abort', () => window.amberWriteEvents.push(['abort']));
        tx.addEventListener('complete', () => window.amberWriteEvents.push(['complete']));
      }
      return request;
    };
    store.put = function(value, key) {
      if (key === main && formal(this)) {
        window.amberWriteEvents.push(['main-put']);
        if (failure === 'quota') {
          window.amberWriteEvents.push(['quota']);
          throw new DOMException('Injected at the formal main-record put', 'QuotaExceededError');
        }
      }
      return put.call(this, value, key);
    };
    window.restoreAmberWriteProbe = () => {
      store.get = get;
      store.put = put;
      return window.amberWriteEvents;
    };
  }, failure);
}

async function state(page) {
  return {stored:await disk(page), game:await snapshot(page), elapsed:await liveClock(page)};
}

async function runThreeSteps(page) {
  // The initial fixture is three real scheduler ticks short of the next
  // durable progress checkpoint at step 15.
  for (let step = 0; step < 3; step++) await page.clock.runFor(distillationStepMs);
}

async function pausePageClock(page) {
  const start = new Date('2026-12-10T08:00:00Z');
  await page.clock.install({time:start});
  await page.clock.pauseAt(new Date(+start + 1000));
}

async function setup(page, stage) {
  if (stage === 'fill') {
    await page.locator('#distill-glass').tap();
    await fillDialog(page);
  } else if (stage === 'progress') {
    await pausePageClock(page);
    const beforeResume = await disk(page);
    await activate(page, '#toggle-time');
    const running = await nextCommit(page, beforeResume);
    assert.equal(JSON.parse(running.raw).userPaused, false);
  }
}

async function perform(page, stage) {
  if (stage === 'progress') await runThreeSteps(page);
  else if (stage === 'stop') await page.locator('#distill-glass').tap();
  else await fill(page);
}

function operationCount(game, key) {
  return game.operations.filter(operation => operation.key === key).length;
}

function assertDistilled(before, after) {
  assert.equal(after.still.phase, 'filling');
  assert.ok(after.core.spirit?.litres > 0);
  assert.equal(after.core.cash, before.core.cash);
  assert.deepEqual(after.core.casks, before.core.casks);
  assert.deepEqual(after.core.products, before.core.products);
  assert.equal(operationCount(after, 'stop'), operationCount(before, 'stop') + 1);
  assert.equal(after.operations.length, before.operations.length + 1);
  assert.deepEqual(after.operations.slice(0, -1), before.operations);
}

function assertFilled(before, after, rawBefore, rawAfter) {
  const filled = after.core.casks.at(-1);
  assert.equal(after.still.phase, 'ready');
  assert.equal(after.core.spirit, null);
  assert.equal(before.core.cash - after.core.cash, 100);
  assert.equal(after.core.casks.length, before.core.casks.length + 1);
  assert.deepEqual(after.core.casks.slice(0, -1), before.core.casks);
  assert.equal(filled.batchId, before.core.spirit.id);
  assert.equal(filled.litres, before.core.spirit.litres);
  assert.deepEqual(after.core.products, before.core.products);
  const oldSession = JSON.parse(rawBefore);
  const newSession = JSON.parse(rawAfter);
  const oldSlots = oldSession.caskSlots;
  const newSlots = newSession.caskSlots;
  assert.equal(oldSlots.filter(Boolean).length + 1, newSlots.filter(Boolean).length);
  assert.ok(newSlots.includes(filled.id));
  assert.equal(newSession.recentLedger.manuals.length, oldSession.recentLedger.manuals.length + 1);
  const matching = newSession.recentLedger.manuals.filter(entry => entry.source.caskId === filled.id);
  assert.equal(matching.length, 1);
  assert.equal(matching[0].source.batchId, before.core.spirit.id);
  assert.equal(newSession.recallRecord.facts['fill:'+filled.id].ids.batchId, before.core.spirit.id);
  assert.equal(operationCount(after, 'fill'), operationCount(before, 'fill') + 1);
  assert.equal(operationCount(after, 'stop'), operationCount(before, 'stop'));
  assert.deepEqual(after.operations.slice(0, -1), before.operations);
}

async function assertReload(page, expected) {
  await resume(page);
  assert.deepEqual(await state(page), expected);
}

for (const stage of phases) {
  cutBrowser(`formal distillation ${stage}: quota restores the checkpoint and permits one successful operation`, async open => {
    const page = await open(await stockedCollection());
    await setup(page, stage);
    const before = await state(page);
    assert.equal(before.game.still.phase, stage === 'fill' ? 'filling' : 'distilling');
    assert.equal(before.elapsed, JSON.parse(before.stored.raw).elapsed);
    await watchAttempt(page, 'quota');
    await perform(page, stage);
    await checkRecovery(page);
    assert.deepEqual(await state(page), before);
    const events = await page.evaluate(() => window.restoreAmberWriteProbe());
    assert.deepEqual(events, [['revision', before.stored.revision], ['main-put'], ['quota'], ['abort']]);
    if (stage === 'fill') {
      // A second quota fault during the user's explicit recovery attempt must
      // leave the original spirit and revision just as recoverable.
      await watchAttempt(page, 'quota');
      await page.locator('#retry-save').tap();
      await page.waitForFunction(() => window.amberWriteEvents.some(event => event[0] === 'abort'));
      await checkRecovery(page);
      assert.deepEqual(await state(page), before);
      assert.deepEqual(await page.evaluate(() => window.restoreAmberWriteProbe()), events);
    }
    await activate(page, '#retry-save');
    const restored = await nextCommit(page, before.stored);
    await page.locator('#recovery').waitFor({state:'hidden'});
    assert.equal(restored.raw, before.stored.raw);
    if (stage === 'fill') await assertReload(page, {...before, stored:restored});
    await perform(page, stage);
    const next = await nextCommit(page, restored);
    const after = await state(page);
    assert.deepEqual(after.stored, next);
    if (stage === 'progress') {
      assert.equal(after.game.still.phase, 'distilling');
      assert.equal(after.game.still.distillation.progress, before.game.still.distillation.progress + 3);
      assert.ok(after.game.still.distillation.litres > before.game.still.distillation.litres);
      assert.equal(after.game.core.cash, before.game.core.cash);
      assert.deepEqual(after.game.operations, before.game.operations);
      assert.deepEqual(after.game.core.products, before.game.core.products);
      assert.equal(JSON.parse(next.raw).elapsed, before.elapsed + 3 * distillationStepMs);
      await activate(page, '#toggle-time');
      await nextCommit(page, next);
      const paused = await state(page);
      assert.deepEqual(paused.game, after.game);
      assert.equal(paused.elapsed, after.elapsed);
      assert.equal(JSON.parse(paused.stored.raw).userPaused, true);
      await page.clock.resume();
      await assertReload(page, paused);
    } else {
      if (stage === 'stop') assertDistilled(before.game, after.game);
      else assertFilled(before.game, after.game, before.stored.raw, next.raw);
      await assertReload(page, after);
    }
  }, {engine});

  cutBrowser(`formal distillation ${stage}: stale tab aborts against the winning tab revision`, async (open, {newContext}) => {
    const context = await newContext();
    // A lost notification models a real stale tab. Both pages still use the
    // shipped createFormalStorage and share exactly the same IndexedDB.
    await context.addInitScript(() => {window.BroadcastChannel = undefined;});
    const fixture = await stockedCollection();
    const stale = await open(fixture, {context});
    await setup(stale, stage);
    if (stage === 'progress') {
      // The actual ledger suspends the old tab's running clock while the
      // winner enters. Playwright's clock is shared by both pages.
      await activate(stale, '#open-ledger');
      await stale.locator('#action-dialog[open][data-kind=ledger]').waitFor();
      await stale.clock.resume();
    }
    const before = await state(stale);
    let winningPage;
    const winner = await open(fixture, {context, preparePage:page => {winningPage = page;}}).catch(async error => {
      const entry = await winningPage?.evaluate(() => ({
        ...window.amberPlacement?.diagnostics(),
        hidden:document.hidden,
        entry:document.body.dataset.entry,
        status:document.getElementById('entry-status')?.textContent,
        detail:document.getElementById('entry-diagnostic-text')?.textContent
      })).catch(() => null);
      throw new Error('Winning tab did not enter: ' + JSON.stringify(entry), {cause:error});
    });
    assert.equal(stale.context(), winner.context());
    assert.equal(new URL(stale.url()).origin, new URL(winner.url()).origin);
    assert.deepEqual(await state(winner), before);
    assert.deepEqual(await state(stale), before);

    if (stage === 'fill') await fill(winner);
    else await winner.locator('#distill-glass').tap();
    const published = await nextCommit(winner, before.stored);
    const won = await state(winner);
    assert.deepEqual(won.stored, published);
    assert.notEqual(published.raw, before.stored.raw);
    if (stage === 'fill') assertFilled(before.game, won.game, before.stored.raw, published.raw);
    else assertDistilled(before.game, won.game);

    assert.deepEqual(await disk(stale), published);
    assert.deepEqual(await snapshot(stale), before.game);
    await watchAttempt(stale, 'observe');
    if (stage === 'progress') await stale.locator('#action-dialog[open] [data-action=cancel]').tap();
    else await perform(stale, stage);
    await stale.waitForFunction(() => window.amberWriteEvents.some(([event]) =>
      event === 'abort' || event === 'complete'
    ));
    assert.deepEqual(await stale.evaluate(() => window.restoreAmberWriteProbe()),
      [['revision', published.revision], ['abort']]);
    await checkRecovery(stale, 'conflict');
    assert.deepEqual(await state(stale), {...before, stored:published});
    assert.deepEqual(await disk(winner), published);

    await stale.locator('#retry-save').tap();
    await stale.locator('#entry-continue:enabled').tap();
    await stale.locator('#open-ledger').waitFor();
    assert.deepEqual(await state(stale), won);
    if (stage === 'fill') {
      // The winner's fill already happened. Verify normal play by committing
      // the resumed clock, while keeping assets and formal operations intact.
      await pausePageClock(stale);
      await activate(stale, '#toggle-time');
      const running = await nextCommit(stale, published);
      const resumed = JSON.parse(running.raw);
      assert.deepEqual(resumed, {...JSON.parse(published.raw), userPaused:false});
      assert.deepEqual(await snapshot(stale), won.game);
      await activate(stale, '#toggle-time');
      const paused = await nextCommit(stale, running);
      assert.equal(paused.raw, published.raw);
      await stale.clock.resume();
      await assertReload(stale, {...won, stored:paused});
    } else {
      await fillDialog(stale);
      await fill(stale);
      const resumed = await nextCommit(stale, published);
      assertFilled(won.game, await snapshot(stale), won.stored.raw, resumed.raw);
      const filled = await state(stale);
      await assertReload(stale, filled);
    }
    await context.close();
  }, {engine});
}
