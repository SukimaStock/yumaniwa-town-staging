import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import {
  checkRecovery, collectionRecord, cutBrowser, denyNextWrite, disk, fillDialog, resume, snapshot,
} from './v69-cut-browser.mjs';

const fixtureAPI = (async () => {
  const source = await readFile(new URL('../v69/game.js', import.meta.url), 'utf8');
  const boundary = 'var caskSlots = [null, null, null, null];';
  assert.equal(source.split(boundary).length, 2);
  const context = vm.createContext({
    structuredClone, Event, console, setTimeout, clearTimeout,
    document: {documentElement: {dataset: {}}, dispatchEvent() {}},
  });
  vm.runInContext('globalThis.window = globalThis', context);
  await vm.runInContext(source.replace(boundary, `{
    const fresh = () => {
      pendingRecall = null;
      return createFreshSession(D,42,seed =>
        enableImmediateDepartment(enableRealityAging(newBottlingAssignmentDistillery(seed))));
    };
    const codec = {enabled:true,serialize:D.serializeDistillery,restore:D.restoreDistillery,
      monthMs:PARALLEL_PARAMETERS2.monthMs,stepMs:PARALLEL_PARAMETERS2.distillStepMs};
    globalThis.api = {fresh, D, read: raw => {
      const session = readSession(raw, codec);
      pendingRecall = session.recallRecord;
      return session.game;
    },
      advance: (session,game) => ({game,
        userPaused:true, elapsed:game.still.distillation ? game.still.distillation.progress * codec.stepMs % codec.monthMs : 0,
        caskSlots:reconcileCaskSlots(game,session.caskSlots),
        recentLedger:advanceRecentLedger(session.game,game,session.recentLedger),
        historyRecord:advanceHistoryRecord(session.game,game,session.historyRecord),
        recallRecord:pendingRecall}),
      write: session => serializeSession(session.game,session,codec),
      recall: initial => { pendingRecall = initial.recallRecord; }};
    return;
  }
  ${boundary}`), context);
  return context.api;
})();

async function specialCollection(kind) {
  const {fresh, D, advance, write, recall} = await fixtureAPI;
  let session = fresh();
  recall(session);
  function step(action, ...args) {
    session = advance(session, action(session.game, ...args));
  }
  step(D.startRangeDistillation);
  if (kind === 'expired') {
    for (let n=0; n<88; n++) step(D.distillStep);
  } else {
    step(D.beginCollection);
    for (let n=0; n<12; n++) step(D.distillStep);
    step(D.stopDistillation);
    step(D.fillBarrel, 'refill');
    step(D.tickDistillery);
    step(D.hireStaff);
    step(D.reserveStaff, session.game.core.casks[0].id);
    step(D.beginUsual);
    step(D.distillStep);
    assert.equal(session.game.usual.reservation.status, 'active');
  }
  return write(session);
}

function observeBundle(source) {
  const boundary = '\nboot();';
  assert.equal(source.split(boundary).length, 2);
  return source.replace(boundary, `
    const glint = window.glintTrace;
    const trace = (kind, data = {}) => glint.events.push({kind, ...data});
    glint.current = () => scene2.distillCompletion?.token ?? null;
    glint.ready = () => scene2.fontSettled;
    const arm = scene2.startDistillCompletion.bind(scene2);
    scene2.startDistillCompletion = (id, done, ...rest) => {
      const fontSettled = scene2.fontSettled;
      if (glint.fault === "font-unsettled") scene2.fontSettled = false;
      const accepted = arm(id, next => {
        trace("callback", {now:performance.now(), modal:modal?.kind ?? null});
        // Alter only the in-memory candidate at the callback boundary to
        // exercise the stale-model guard without creating an invalid save.
        if (glint.fault === "different-spirit")
          game = {...game, core:{...game.core, spirit:{...game.core.spirit,id:next + 1000}}};
        if (glint.fault === "different-phase")
          game = {...game, still:{...game.still,phase:"ready"}};
        done(next);
      }, ...rest);
      scene2.fontSettled = fontSettled;
      trace("arm", {accepted, id, token:glint.current(), saved:lastSavedText,
        pending:versionedStorage.pending, modal:modal?.kind ?? null});
      glint.onArm(accepted);
      if (accepted && ["redraw", "different-spirit", "different-phase"].includes(glint.fault)) queueMicrotask(() => {
        for (let n=0; n<5; n++) {
          render2();
          trace("redraw", {token:glint.current(), modal:modal?.kind ?? null});
        }
      });
      return accepted;
    };
    const record = scene2.recordDistillCompletionFrame.bind(scene2);
    scene2.recordDistillCompletionFrame = function(now) {
      const before = this.distillCompletion?.paintedFrames;
      record(now);
      if (this.distillCompletion && this.distillCompletion.paintedFrames > before) {
        trace("paint", {step:this.completionStep, now,
          dwell:this.distillCompletion.stages[this.completionStep-1].ms, modal:modal?.kind ?? null});
        if (glint.fault === "offer") {
          glint.fault = null;
          // Same transient interruption boundary as the historical A1 test.
          // The actual offer priority and render handles the pending animation.
          queueMicrotask(() => {
            game = {...game, trade:{...game.trade, offer:{id:99}}};
            render2();
            trace("interrupt", {token:glint.current(), modal:modal?.kind});
          });
        }
      }
    };
    if (glint.fault === "unpaintable") scene2.worldCtx.isContextLost = () => true;
  ` + boundary);
}

async function preparePage(page, {reduce = false, fault = null, clock = false} = {}) {
  if (clock) await page.clock.install();
  await page.emulateMedia({reducedMotion: reduce ? 'reduce' : 'no-preference'});
  await page.addInitScript(fault => {
    const key = 'sukimastock.local-ambertime.main.v69';
    const scope = 'sukimastock.ambertime:' + location.pathname;
    const glint = window.glintTrace = {fault, events: []};
    glint.armed = new Promise(resolve => { glint.onArm = resolve; });
    document.addEventListener('ambertime:interaction-sfx', e => {
      if (e.detail === 'distill_done') glint.events.push({kind:'sound'});
    });
    const records = new WeakMap();
    const transaction = IDBDatabase.prototype.transaction;
    IDBDatabase.prototype.transaction = function(...args) {
      const tx = transaction.apply(this, args);
      if (this.name === scope && tx.mode === 'readwrite') {
        records.set(tx, {});
        tx.addEventListener('complete', () => {
          const {raw, revision} = records.get(tx);
          if (raw !== undefined) glint.events.push({kind:'commit', raw, revision});
        });
      }
      return tx;
    };
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function(value, name) {
      const pending = records.get(this.transaction);
      if (pending && name === key) pending.raw = value;
      if (pending && name === '@revision') pending.revision = value;
      return put.call(this, value, name);
    };
  }, fault);
}

async function setup(open, {record, width, reduce, fault, clock} = {}) {
  const page = await open(record ?? await collectionRecord({width}), {
    bundle: observeBundle,
    preparePage: page => preparePage(page, {reduce, fault, clock}),
  });
  await page.waitForFunction(() => window.glintTrace.ready());
  await page.evaluate(() => { window.glintTrace.events.length = 0; });
  return page;
}

async function pauseClock(page) {
  const future = await page.evaluate(() => Date.now() + 1000);
  await page.clock.pauseAt(future);
}

const trace = page => page.evaluate(() => window.glintTrace.events);
const select = (events, kind) => events.filter(e => e.kind === kind);
const soundCount = events => select(events, 'sound').length;
const glass = page => page.locator('#distill-glass');
const neutral = async page => {
  assert.equal((await trace(page)).length, 0);
  assert.equal(await page.locator('#action-dialog[open][data-kind=fill]').count(), 0);
};

async function exactStop(page, before) {
  const diskAfter = await disk(page);
  const {D, read} = await fixtureAPI;
  const original = read(before.save.raw);
  assert.equal(D.serializeDistillery(original), D.serializeDistillery(before.game));
  const stopped = D.stopDistillation(original);
  assert.equal(D.serializeDistillery(stopped), D.serializeDistillery((await snapshot(page))));
  assert.equal(D.serializeDistillery(stopped), D.serializeDistillery(read(diskAfter.raw)));
  assert.equal(diskAfter.revision, before.save.revision + 1);
  const events = await trace(page);
  assert.deepEqual(select(events, 'commit'), [{kind:'commit', ...diskAfter}]);
  return {diskAfter, events};
}

const cases = {
  order: async open => {
    const page = await setup(open, {clock:true});
    await pauseClock(page);
    const before = {game:await snapshot(page), save:await disk(page)};
    // Real DOM input presses twice in the same turn, while the first
    // asynchronous transaction is still in flight.
    await glass(page).evaluate(button => { button.click(); button.click(); });
    // The app has continued after its real IndexedDB transaction. Now advance
    // only animation time so coarse test-host scheduling cannot skip a frame.
    assert.equal(await page.evaluate(() => window.glintTrace.armed), true);
    await page.clock.runFor(1200);
    await fillDialog(page);
    const {diskAfter, events} = await exactStop(page, before);
    const [armed] = select(events, 'arm');
    assert.equal(armed?.accepted, true);
    assert.equal(armed.saved, diskAfter.raw);
    assert.equal(armed.pending, false);
    assert.equal(armed.modal, null);
    assert.equal(select(events, 'arm').length, 1);
    assert.equal(events.indexOf(armed), 1, 'real IndexedDB commit precedes the one arm');
    assert.equal(events[0].kind, 'commit');
    const painted = select(events, 'paint');
    assert.deepEqual([...new Set(painted.map(frame => frame.step))], [1,2,3,4,5,6,7,8,9,10,11]);
    assert.ok(painted.every(frame => frame.modal === null));
    const lastStage = painted.find(frame => frame.step === 11);
    const [callback] = select(events,'callback');
    assert.equal(callback.modal, null);
    assert.ok(callback.now >= lastStage.now + lastStage.dwell + 20, 'last stage dwell and light-off tail precede publication');
    assert.ok(events.indexOf(painted[0]) > events.indexOf(armed));
    assert.ok(events.indexOf(painted.at(-1)) < events.findIndex(event => event.kind==='sound'));
    assert.equal(select(events, 'callback').length, 1);
    assert.equal(soundCount(events), 1);
  },

  noReplay: async open => {
    for (const fault of ['quota','conflict']) {
      const page = await setup(open);
      if (fault === 'quota') await denyNextWrite(page);
      else {
        const original = await disk(page);
        await disk(page, original.raw);
        await page.evaluate(() => { window.glintTrace.events.length = 0; });
      }
      const before = await disk(page);
      await glass(page).tap();
      await checkRecovery(page, fault === 'quota' ? DOMException.QUOTA_EXCEEDED_ERR : 'conflict');
      await neutral(page);
      assert.deepEqual(await disk(page), before);
      await page.close();
    }
    const reduced = await setup(open, {reduce:true});
    const before = {game:await snapshot(reduced), save:await disk(reduced)};
    await glass(reduced).tap();
    await fillDialog(reduced);
    const {diskAfter, events} = await exactStop(reduced, before);
    assert.deepEqual(events.map(event => event.kind), ['commit','arm','sound']);
    assert.equal(select(events, 'arm')[0].accepted, false);
    await resume(reduced);
    await fillDialog(reduced);
    assert.deepEqual(await trace(reduced), [], 'recovered result does not re-arm or play audio');
    assert.deepEqual(await disk(reduced), diskAfter);
    await reduced.close();

    const expired = await setup(open, {record:await specialCollection('expired')});
    const original = await disk(expired);
    const {D, read} = await fixtureAPI;
    const state = read(original.raw);
    assert.equal(state.still.distillation.progress, 88);
    const expectation = D.restartRangeDistillation(state);
    const lever = expired.locator('#distill-lever');
    await lever.press('ArrowDown');
    await lever.press('ArrowDown');
    await lever.press('Enter');
    await expired.waitForFunction(() => amberPlacement.snapshot().operations.at(-1).key === 'restart-range');
    const restarted = await trace(expired);
    assert.equal(restarted[0].revision, original.revision + 1);
    assert.equal(D.serializeDistillery(read(restarted[0].raw)), D.serializeDistillery(expectation));
    assert.ok(restarted.every(event => event.kind === 'commit'));
  },

  minimum: async open => {
    const early = await setup(open, {width:11});
    assert.ok(await glass(early).isDisabled());
    const beforeEarly = await disk(early);
    await glass(early).evaluate(button => button.click());
    await neutral(early);
    assert.deepEqual(await disk(early), beforeEarly);
    await early.close();

    const page = await setup(open, {width:12});
    const before = {game:await snapshot(page), save:await disk(page)};
    await glass(page).tap();
    await fillDialog(page);
    const {events} = await exactStop(page, before);
    assert.equal(select(events, 'arm')[0].accepted, true);
    await page.close();

    const staff = await setup(open, {record:await specialCollection('automatic')});
    const initial = await snapshot(staff);
    assert.equal(initial.usual.reservation.status, 'active');
    assert.ok(await glass(staff).isDisabled());
    await staff.locator('#toggle-time').tap();
    await staff.waitForFunction(() => amberPlacement.snapshot().operations.some(op => op.key==='complete-usual'));
    const staffSave = JSON.parse((await disk(staff)).raw).game;
    assert.equal(staffSave.core.casks.length, initial.core.casks.length+1);
    assert.equal(staffSave.operations.filter(op=>op.key==='complete-usual').length, 1);
    const staffTrace = await trace(staff);
    assert.equal(select(staffTrace, 'arm').length, 0);
    assert.equal(select(staffTrace, 'paint').length, 0);
    assert.equal(soundCount(staffTrace), 0);
    assert.equal(await staff.locator('#action-dialog[open][data-kind=fill]').count(), 0);
  },

  priority: async open => {
    const page = await setup(open, {fault:'offer', clock:true});
    const before = await disk(page);
    await pauseClock(page);
    await glass(page).evaluate(button => button.click());
    assert.equal(await page.evaluate(() => window.glintTrace.armed), true);
    // Past the original finite watchdog, the same offer still owns the modal.
    await page.clock.runFor(1200);
    assert.equal(await page.locator('#action-dialog[open][data-kind=offer]').count(), 1);
    const events = await trace(page), saved = await disk(page);
    assert.deepEqual(events.map(e=>e.kind), ['commit','arm','paint','interrupt']);
    assert.deepEqual(select(events,'interrupt'), [{kind:'interrupt', token:null, modal:'offer'}]);
    assert.equal(saved.revision, before.revision+1);
    assert.equal(JSON.parse(saved.raw).game.still.phase, 'filling');
    assert.equal((await snapshot(page)).core.spirit.id, JSON.parse(saved.raw).game.core.spirit.id);
    assert.equal(select(events, 'callback').length, 0);
    assert.equal(soundCount(events), 0);
  },

  unpaintable: async open => {
    for (const fault of ['font-unsettled','unpaintable']) {
      const page = await setup(open, {fault});
      const before = {game:await snapshot(page), save:await disk(page)};
      await glass(page).tap();
      await fillDialog(page);
      const {events} = await exactStop(page, before);
      assert.deepEqual(events.map(event=>event.kind), ['commit','arm','sound']);
      assert.equal(select(events, 'arm')[0].accepted, false);
      await page.locator('[data-action=fill-select][data-id=refill]').tap();
      assert.ok(await page.locator('[data-action=fill][data-id=refill]').isEnabled());
      await page.close();
    }
  },

  stale: async open => {
    for (const fault of ['redraw','different-spirit','different-phase']) {
      const page = await setup(open, {fault});
      const before = await disk(page);
      await glass(page).tap();
      await page.waitForFunction(() => window.glintTrace.events.some(e=>e.kind==='callback'));
      const events = await trace(page);
      const [armed] = select(events, 'arm');
      assert.equal(armed?.accepted, true);
      assert.equal(select(events, 'arm').length, 1);
      const saved = await disk(page);
      assert.equal(saved.revision, before.revision+1);
      assert.deepEqual(select(events, 'commit'), [{kind:'commit', ...saved}]);
      assert.equal(JSON.parse(saved.raw).game.core.spirit.id, armed.id);
      assert.deepEqual(select(events,'redraw'), Array.from({length:5}, () =>
        ({kind:'redraw', token:armed.token, modal:null})));
      if (fault === 'redraw') {
        await fillDialog(page);
        assert.equal(soundCount(events), 1);
      } else {
        assert.equal(soundCount(events), 0);
        assert.equal(await page.locator('#action-dialog[open][data-kind=fill]').count(), 0);
      }
      assert.deepEqual(await disk(page),saved);
      await page.close();
    }
  },
};

export function glintCase(name, kind) {
  cutBrowser(name, cases[kind], {engine:process.env.AMBER_GLINT_ENGINE ?? 'chromium'});
}
