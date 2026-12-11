import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {setTimeout as delay} from 'node:timers/promises';
import vm from 'node:vm';
import {cutBrowser, disk, fill, fillDialog, resume} from './v69-cut-browser.mjs';
import {armEconomyFault, assertEconomyFault} from './v69-economy-boundary-browser.mjs';
import {enterDistill, fillingRecord, waitForRoom} from './v69-preparation-browser.mjs';

const engine = process.env.AMBER_ECONOMY_ENGINE ?? 'chromium';
const finalStep = 100;
const beforeBoundary = 5900;
const faults = ['quota', 'conflict', 'refuse', 'encode'];

async function monthlyRecord(storeMarket) {
  const source = await readFile(new URL('../v69/game.js', import.meta.url), 'utf8');
  const boundary = 'var caskSlots = [null, null, null, null];';
  assert.equal(source.split(boundary).length, 2);
  const ctx = vm.createContext({
    storeMarket, structuredClone, Event, console, setTimeout, clearTimeout,
    document: {documentElement:{dataset:{}}, dispatchEvent(){}}
  });
  vm.runInContext('globalThis.window = globalThis', ctx);
  await vm.runInContext(source.replace(boundary, `{
    shopName = id => SHOPS4.find(s => s.id === id)?.name ?? id;
    const options = {
      enabled:true, serialize:D.serializeDistillery, restore:D.restoreDistillery,
      monthMs:PARALLEL_PARAMETERS2.monthMs, stepMs:PARALLEL_PARAMETERS2.distillStepMs
    };
    // Both modes are lawful sessions with a retained cask and ten bottles.
    // In the next month the cask reaches 36 months and retail makes a sale.
    const base = createFreshSession(D, 27, seed => enableImmediateDepartment(enableRealityAging(
      storeMarket ? newBottlingAssignmentDistillery(seed) : newPlacementDistillery(seed)
    )));
    let {game, recentLedger, historyRecord} = base;
    pendingRecall = base.recallRecord;
    function step(action, ...args) {
      const next = action(game, ...args);
      recentLedger = advanceRecentLedger(game, next, recentLedger);
      historyRecord = advanceHistoryRecord(game, next, historyRecord);
      game = next;
    }
    function record(userPaused, elapsed) {
      return serializeSession(game, {
        userPaused, elapsed, recentLedger, historyRecord, recallRecord:pendingRecall,
        caskSlots:initializeCaskSlots(game)
      }, options);
    }
    step(D.startRangeDistillation);
    step(D.beginCollection);
    for (let i = 0; i < 12; i++) step(D.distillStep);
    step(D.stopDistillation);
    step(D.fillBarrel, 'refill');
    for (let i = 0; i < 35; i++) step(D.tickDistillery, game.core.month);
    step(D.bottleBranded, game.core.casks[0].id, {name:'AmberTime'}, 10);
    const {id:releaseId, productId, brandId} = game.releases.at(-1);
    step(D.setSalePrice, 'low', productId);
    step(D.allocateProduct, {productId, releaseId, brandId, retail:10, shopCount:0});
    const before = record(true, options.monthMs - options.stepMs);
    step(D.tickDistillery, game.core.month);
    globalThis.fixture = {before, after:record(false, 0), productId};
    return;
  }\n${boundary}`), ctx);
  return ctx.fixture;
}

function withMonthProbe(source) {
  const debug = 'if (debugEnabled) window.amberPlacement =';
  const commit = 'await versionedStorage.commit(expected, store => writer(store, SAVE_KEY, expected, text2));';
  const publish = 'automaticNews.push(visibleMessages);';
  for (const anchor of [debug, commit, publish]) assert.equal(source.split(anchor).length, 2, anchor);
  return source.replace(debug, `
    if (debugEnabled) window.readEconomyMonth = () => ({
      record: lastSavedText,
      compact: structuredClone({
        game: compactVerifiedGame(game), userPaused, elapsed, caskSlots,
        recentLedger, historyRecord, recallRecord
      }),
      storeMarket: D.storeMarketMode(game), halted: runtimeHalted,
      paused: document.body.dataset.time === "paused",
      rendered: Object.fromEntries(["calendar","cash","monthly-cost","month-progress"].map(id => {
        const node = document.getElementById(id);
        return [id, id === "month-progress" ? node.getAttribute("aria-valuenow") : node.textContent];
      }))
    });
    ${debug}
  `).replace(commit, `
    const monthly = window.monthTrace?.target === next.core.month && next.core.month !== committedSession.game.core.month;
    if (monthly) window.monthTrace.events.push({kind:"candidate", raw:text2, expected});
    ${commit}
    if (monthly) window.monthTrace.events.push({kind:"persisted", raw:versionedStorage.getItem(SAVE_KEY)});
  `).replace(publish, `
    if (window.monthTrace?.target === game.core.month) {
      window.monthTrace.events.push({
        kind:"notices", raw:lastSavedText, ids:visibleMessages.map(e => e.id)
      });
    }
    ${publish}
  `);
}

const state = page => page.evaluate(() => readEconomyMonth());
const trace = page => page.evaluate(() => window.monthTrace.events);
const diagnostics = page => page.evaluate(() => amberPlacement.diagnostics());

async function waitForState(page, label, read) {
  const end = Date.now() + 12000;
  do {
    const result = await read();
    if (result) return result;
    await delay(20);
  } while (Date.now() < end);
  assert.fail(`${label}: ${JSON.stringify(await diagnostics(page))}`);
}

async function click(page, selector) {
  const control = page.locator(selector);
  await control.waitFor({state:'visible'});
  assert.ok(await control.isEnabled(), selector);
  // The virtual clock may be paused, so activate the exposed control without
  // waiting for an animation frame. The normal browser click handler runs.
  await control.evaluate(button => button.click());
}

async function clearMapIntroduction(page) {
  const map = page.locator('[data-action="map-continue"]:visible');
  if (await map.count()) await map.tap();
  await page.locator('#action-dialog').waitFor({state:'hidden'});
}

async function freeze(page) {
  const start = new Date('2026-12-10T08:00:00Z');
  const checkpoint = new Date(+start + 1000);
  await page.clock.install({time:start});
  // Hold the wall clock at the checkpoint while the runner issues pauseAt.
  // After pausing, unfix Date so runFor advances both the timers and Date.
  await page.clock.setFixedTime(checkpoint);
  await page.clock.pauseAt(checkpoint);
  await page.clock.setSystemTime(checkpoint);
}

function assertMatchesRaw(live, raw) {
  const record = JSON.parse(raw);
  assert.equal(record.version, 9);
  delete record.version;
  assert.deepEqual(live.compact, record);
  assert.equal(live.record, raw);
}

async function verifySettlement(page, fixture, checkpoint) {
  const saved = await waitForState(page, 'month did not render and publish its notices', async () => {
    const live = await state(page);
    return live.rendered['month-progress'] === '0' &&
      (await trace(page)).some(event => event.kind === 'notices') && live;
  });
  const final = await disk(page);
  assert.equal(final.revision, checkpoint.revision + 1);
  assertMatchesRaw(saved, final.raw);
  assert.equal(final.raw, fixture.after);
  const before = JSON.parse(checkpoint.raw).game;
  const after = saved.compact.game;
  assert.equal(after.core.month, before.core.month + 1);
  assert.equal(saved.compact.elapsed, 0);
  assert.deepEqual(after.operations.slice(0, before.operations.length), before.operations);
  assert.deepEqual(after.operations.slice(before.operations.length).map(op => op.key), ['month']);
  assert.equal(after.core.casks[0].age, before.core.casks[0].age + 1);
  assert.ok(after.core.casks[0].litres < before.core.casks[0].litres);
  const sold = saved.storeMarket ? 5 : 10;
  const revenue = sold * 16;
  assert.equal(after.core.lastMonth.bottles, sold);
  assert.equal(after.core.lastMonth.revenue, revenue);
  assert.equal(after.core.products.find(p => p.id === fixture.productId).stock, 10 - sold);
  assert.equal(after.placement.retailByProduct[fixture.productId], 10 - sold);
  const upkeep = 12;
  assert.equal(after.core.lastMonth.upkeep, upkeep);
  assert.equal(after.core.totals.upkeep - before.core.totals.upkeep, upkeep);
  assert.equal(after.core.cash, before.core.cash + revenue - upkeep);
  assert.equal(after.core.totals.revenue - before.core.totals.revenue, revenue);
  assert.equal(after.core.journal[0].month, after.core.month);
  const [proposal, persisted, notices, ...extra] = await trace(page);
  assert.deepEqual(proposal, {kind:'candidate', raw:final.raw, expected:checkpoint.raw});
  assert.deepEqual(persisted, {kind:'persisted', raw:final.raw});
  assert.equal(notices.kind, 'notices');
  assert.equal(notices.raw, final.raw);
  assert.equal(notices.ids.filter(id => id === 'first-three-years').length, 1);
  assert.equal(notices.ids.includes(`sold-out:${fixture.productId}`), !saved.storeMarket);
  assert.deepEqual(extra, []);
  return final;
}

async function runMonthlyCase(open, newContext, storeMarket, mode, fixture) {
  const context = await newContext();
  try {
    const page = await open(fixture.before, {context, bundle:withMonthProbe});
    await clearMapIntroduction(page);
    const initial = await disk(page);
    assert.equal(initial.raw, fixture.before);
    const contender = mode === 'conflict' ? await open(fixture.before, {context}) : null;
    if (contender) {
      assert.deepEqual(await disk(contender), initial);
      await page.bringToFront();
    }
    await freeze(page);
    await click(page, '#toggle-time');
    await waitForState(page, 'resume save and scheduler did not finish',
      async () => (await diagnostics(page)).clockPending);
    const checkpoint = await disk(page);
    assert.equal(checkpoint.revision, initial.revision + 1);
    const before = await state(page);
    assertMatchesRaw(before, checkpoint.raw);
    assert.equal(before.storeMarket, storeMarket);
    assert.equal(before.compact.userPaused, false);
    assert.equal(before.compact.elapsed, beforeBoundary);
    assert.equal(before.compact.game.core.month, 35);
    assert.equal(before.compact.game.core.casks[0].age, 35);
    assert.equal(before.rendered['month-progress'], '98');
    const target = before.compact.game.core.month + 1;
    await page.evaluate(target => { window.monthTrace = {target, events:[]}; }, target);
    if (mode !== 'ok') await armEconomyFault(page, mode, {operation:'month', nextMonth:target});
    if (contender) {
      assert.deepEqual(await disk(contender, checkpoint.raw), checkpoint);
      await contender.close();
      assert.deepEqual(await disk(page), {...checkpoint,revision:checkpoint.revision + 1});
    }
    await page.clock.runFor(finalStep);

    let retryCheckpoint = checkpoint;
    if (mode !== 'ok') {
      const injected = await assertEconomyFault(page, mode);
      const durable = await disk(page);
      assert.deepEqual(durable, {...checkpoint, revision:checkpoint.revision + Number(mode === 'conflict')});
      const halted = await state(page);
      assertMatchesRaw(halted, checkpoint.raw);
      assert.deepEqual(halted.rendered, before.rendered);
      assert.equal(halted.halted, true);
      assert.equal(halted.paused, true);
      if (mode === 'conflict') assert.equal(injected.revision, durable.revision);
      else {
        assert.equal(injected.month, target);
        assert.equal(injected.operation.key, 'month');
      }
      const rejected = await trace(page);
      assert.deepEqual(rejected, mode === 'encode' ? [] :
        [{kind:'candidate', raw:fixture.after, expected:checkpoint.raw}]);
      await page.evaluate(() => { window.monthTrace.events = []; });

      await click(page, '#retry-save');
      if (mode === 'conflict') {
        await click(page, '#entry-continue');
        // The title flow yields to paint twice. Allow those tasks to run
        // while advancing less than a single game-clock step.
        await page.clock.runFor(finalStep / 2);
      }
      await page.locator('#recovery').waitFor({state:'hidden'});
      await waitForState(page, 'retry did not restore the committed clock', async () => {
        const status = await diagnostics(page);
        return status.canSave && status.clockPending;
      });
      retryCheckpoint = await disk(page);
      assert.deepEqual(retryCheckpoint, {...checkpoint,revision:durable.revision + Number(mode !== 'conflict')});
      assertMatchesRaw(await state(page), checkpoint.raw);
      assert.deepEqual(await trace(page), []);
      await page.clock.runFor(finalStep);
    }

    const final = await verifySettlement(page, fixture, retryCheckpoint);
    const committedView = await state(page);
    // Persist a pause before the cold reload so real time cannot run another
    // month while title controls are being exercised.
    await click(page, '#toggle-time');
    await waitForState(page, 'clock did not save its pause', async () => {
      const live = await state(page);
      const status = await diagnostics(page);
      return live.compact.userPaused && !status.clockPending && live.paused;
    });
    const paused = await disk(page);
    assert.equal(paused.revision, final.revision + 1);
    assert.deepEqual(JSON.parse(paused.raw), {...JSON.parse(final.raw),userPaused:true});
    await page.clock.resume();
    await resume(page);
    const restored = await state(page);
    assertMatchesRaw(restored, paused.raw);
    assert.deepEqual(restored.rendered, committedView.rendered);
    assert.deepEqual(await disk(page), paused);
  } catch (error) {
    throw Error(`storeMarket=${storeMarket}, monthly ${mode}: ${error.message}`, {cause:error});
  } finally {
    await context.close();
  }
}

export async function checkMonthlyRollback(open, {newContext}) {
  await runMonthlyCase(open, newContext, true, 'quota', await monthlyRecord(true));
}

export function registerMonthlyEconomy(name) {
  cutBrowser(name, async (open, {newContext}) => {
    for (const storeMarket of [false, true]) {
      const fixture = await monthlyRecord(storeMarket);
      for (const mode of ['ok', ...faults]) await runMonthlyCase(open, newContext, storeMarket, mode, fixture);
    }
  }, {engine, timeout:240000});
}

async function openFillingDialog(page) {
  if (await page.locator('#action-dialog[open][data-kind=fill]').isVisible()) return;
  // The interrupted result has already been shown. Entering the distillery
  // again opens the pending spirit through the ordinary room transition.
  if (await page.locator('body').getAttribute('data-room') === 'distill') {
    await page.locator('#room-nav [data-room=warehouse]').tap();
    await waitForRoom(page, 'warehouse');
  }
  await enterDistill(page);
  await fillDialog(page);
}

export async function checkFillRollback(open, {newContext}) {
  const record = await fillingRecord({hasCask:true});
  for (const mode of faults) {
    const context = await newContext();
    try {
      const page = await open(record, {context, bundle:withMonthProbe});
      await clearMapIntroduction(page);
      await openFillingDialog(page);
      const before = await state(page);
      const original = await disk(page);
      assertMatchesRaw(before, original.raw);
      assert.ok(before.compact.game.core.spirit.litres > 0);
      assert.equal(before.compact.game.core.casks.length, 1);
      const contender = mode === 'conflict' ? await open(record, {context}) : null;
      if (contender) {
        assert.deepEqual(await disk(contender), original);
        await disk(contender, original.raw);
        await contender.close();
        await page.bringToFront();
      }
      await armEconomyFault(page, mode, {operation:'fill'});
      await fill(page);
      const injected = await assertEconomyFault(page, mode);
      const durable = await disk(page);
      assert.deepEqual(durable, {...original,revision:original.revision + Number(mode === 'conflict')});
      assertMatchesRaw(await state(page), original.raw);
      if (mode === 'conflict') assert.equal(injected.revision, durable.revision);
      else {
        assert.equal(injected.operation.key, 'fill');
        assert.equal(injected.operation.value, 'refill');
      }

      await click(page, '#retry-save');
      if (mode === 'conflict') await click(page, '#entry-continue');
      await page.locator('#recovery').waitFor({state:'hidden'});
      assertMatchesRaw(await state(page), original.raw);
      const recovered = await disk(page);
      assert.deepEqual(recovered, {...original, revision:durable.revision + Number(mode !== 'conflict')});
      await openFillingDialog(page);
      const ready = await disk(page);
      assert.equal(ready.raw, original.raw);
      await fill(page);
      const saved = await waitForState(page, 'fill did not save', async () => {
        const live = await state(page);
        return live.compact.game.core.spirit === null && live;
      });
      const final = await disk(page);
      assert.equal(final.revision, ready.revision + 1);
      assertMatchesRaw(saved, final.raw);
      const prior = before.compact.game, after = saved.compact.game;
      assert.deepEqual(after.operations.slice(0, prior.operations.length), prior.operations);
      assert.deepEqual(after.operations.slice(prior.operations.length).map(op => [op.key,op.value]), [['fill','refill']]);
      assert.equal(after.core.cash, prior.core.cash - 100);
      assert.deepEqual(after.core.products, prior.core.products);
      assert.equal(after.core.casks.length, prior.core.casks.length + 1);
      assert.equal(after.core.casks.at(-1).batchId, prior.core.spirit.id);
      assert.deepEqual(saved.compact.caskSlots, [prior.core.casks[0].id, after.core.casks.at(-1).id, null, null]);
      assert.equal(saved.compact.recentLedger.manuals.filter(entry => entry.source.caskId === after.core.casks.at(-1).id).length, 1);
      await resume(page);
      assertMatchesRaw(await state(page), final.raw);
      assert.deepEqual(await disk(page), final);
    } catch (error) {
      throw Error(`fill ${mode}: ${error.message}`, {cause:error});
    } finally {
      await context.close();
    }
  }
}
