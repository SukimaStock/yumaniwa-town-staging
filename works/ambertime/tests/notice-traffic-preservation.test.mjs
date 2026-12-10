import assert from 'node:assert/strict';
import {webcrypto} from 'node:crypto';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const seed = 42;
const months = 384;
const anchor = 'var caskSlots = [null, null, null, null];';
const sessionFields = ['game', 'caskSlots', 'recentLedger', 'historyRecord', 'recallRecord', 'userPaused', 'elapsed'];

// Expose the shipped model and notice functions without starting the DOM host.
// Keep the same formal session and replay path as the 100-year compatibility check.
function loadFormal() {
  const bundle = readFileSync(new URL('../v69/game.js', import.meta.url), 'utf8');
  assert.equal(bundle.split(anchor).length, 2);
  const jobs = bundle.match(/^var staffJobs = \{[\s\S]*?^var jobName = .*;$/m);
  assert.ok(jobs, 'v69 staff notice labels');
  const context = vm.createContext({
    structuredClone, Event, console, setTimeout, clearTimeout, crypto:webcrypto,
    document:{documentElement:{dataset:{}}, dispatchEvent() {}}
  });
  vm.runInContext('globalThis.window = globalThis;', context);
  vm.runInContext(bundle.replace(anchor, `
    shopName = id => SHOPS4.find(shop => shop.id === id)?.name ?? id;
    ${jobs[0].replace(/^var staffJobs/, 'staffJobs').replace(/^var jobName/m, 'jobName')}
    const timing = {enabled:true, monthMs:PARALLEL_PARAMETERS2.monthMs, stepMs:PARALLEL_PARAMETERS2.distillStepMs};
    globalThis.formal = {
      model:D, reserve:reserve5,
      create: seed => createFreshSession(D, seed, value =>
        enableImmediateDepartment(enableRealityAging(newBottlingAssignmentDistillery(value)))),
      read: text => readSession(text, {...timing, restore:D.restoreDistillery}),
      write: session => serializeSession(session.game, session, {...timing, restore:D.restoreDistillery, serialize:D.serializeDistillery}),
      advance(session, action, args) {
        pendingRecall = session.recallRecord;
        const before = session.game;
        let next = D[action](before, ...args);
        if (action === "tickDistillery" && next.core.month === before.core.month + 1) next = autoWelcomeConnections(next);
        return {...session, game:next, caskSlots:reconcileCaskSlots(next, session.caskSlots),
          recentLedger:advanceRecentLedger(before, next, session.recentLedger),
          historyRecord:advanceHistoryRecord(before, next, session.historyRecord), recallRecord:pendingRecall};
      },
      automaticEvents, addDailyEvent, createDialogueProjection, createDistilleryPresentation, noticeEventCurrent, scopedNotices,
      scenes: (edition, session) => buildBRecallViews(edition, session.game, session.historyRecord)
    };
    return;
  ` + anchor), context);
  return context.formal;
}

function career(formal, hidden) {
  let session = formal.create(seed);
  let now = 0;
  let serial = 0;
  const timers = new Map();
  const shown = [];
  const storage = new Map();
  const presentation = formal.createDistilleryPresentation({
    getItem:key => storage.get(key),
    setItem:(key, value) => storage.set(key, value)
  }, 'presentation', true);
  const projection = formal.createDialogueProjection();
  const lane = formal.scopedNotices({
    room: () => 'sales',
    month: () => session.game.core.month,
    safe: () => !hidden,
    eventCurrent: event => formal.noticeEventCurrent(event, session.game),
    expired: notice => notice.kind === 'milestone' && !notice.startedOnce && presentation.matureSeen,
    now: () => now,
    show(_text, entries, _lifetime, kind, firstDisplay) {
      if (firstDisplay) {
        shown.push({kind, month:session.game.core.month, ids:entries.map(entry => entry.id)});
        const event = entries[0];
        if (kind === 'ambient' && event?.eventId) presentation.remember(event.eventId);
        if (kind === 'milestone') presentation.rememberMature();
      }
    },
    hide() {},
    setTimer(callback, duration) {
      const id = ++serial;
      timers.set(id, {callback, deadline:now + duration});
      return id;
    },
    clearTimer: id => timers.delete(id)
  });
  let generated = 0;
  return {
    get session() { return session; },
    get generated() { return generated; },
    get shownAmbient() { return presentation.ids.length; },
    shown, lane,
    play(action, args) {
      const before = session.game;
      session = formal.advance(session, action, args);
      const next = session.game;
      const monthly = next.core.month === before.core.month + 1;
      if (next.operations.length !== before.operations.length) {
        const entry = monthly && projection.read(next, undefined, session.historyRecord);
        const reply = monthly && projection.transient(next, session.historyRecord);
        const events = formal.automaticEvents(before, next, undefined, undefined, monthly);
        const ambient = formal.addDailyEvent(events, before, next, {
          allow:monthly && !events.some(event => event.id.startsWith('town:')) &&
            entry?.month !== next.core.month && !next.shop.offer && !next.trade.offer && !next.decisions.length,
          recent:presentation.ids
        });
        const dialogue = [reply, entry].find(item => item?.month === next.core.month);
        if (dialogue) lane.push([{id:'shop:'+dialogue.id, kind:'shop', entry:dialogue}]);
        lane.push(ambient);
        generated += ambient.length + Number(!!dialogue);
      }
    },
    passMonth() {
      // The same synthetic traffic as the original stress check supplements
      // the genuine v69 events. The real display evidence is counted separately.
      const month = session.game.core.month;
      lane.push([
        {id:'town:stress:'+month, kind:'message', text:'研究用の町の知らせ'},
        {id:'daily:stress:'+month, kind:'ambient', text:'研究用の日常'}
      ]);
      const until = now + (month % 2 ? 1000 : 500);
      for (;;) {
        const next = [...timers].sort(([, a], [, b]) => a.deadline - b.deadline)[0];
        if (!next || next[1].deadline > until) break;
        const [id, task] = next;
        now = task.deadline;
        timers.delete(id);
        task.callback();
      }
      now = until;
      lane.update();
      const {pending, seen} = lane.inspect();
      assert.ok(pending.length <= 5, 'legacy notice queue limit');
      assert.ok(seen <= 256, 'legacy notification ID limit');
      if (hidden) assert.equal(timers.size, 0, 'occluded notices must not start a display timer');
    }
  };
}

const digest = value => ({
  month:value.core.month, operations:value.operations.length, cash:value.core.cash, rng:value.core.rngState,
  last:value.operations.at(-1), stock:value.core.products.map(({id, stock}) => ({id, stock}))
});

function equalFormal(visible, occluded, action) {
  const a = visible.session, b = occluded.session;
  const reason = () => JSON.stringify({action, visible:digest(a.game), occluded:digest(b.game)});
  if (a.game.core.rngState !== b.game.core.rngState) {
    assert.equal(a.game.core.rngState, b.game.core.rngState, 'economic RNG: ' + reason());
  }
  for (const key of sessionFields) {
    if (JSON.stringify(a[key]) !== JSON.stringify(b[key])) {
      assert.deepEqual(structuredClone(a[key]), structuredClone(b[key]), key + ': ' + reason());
    }
  }
}

test('32 years of visible/occluded notices leave formal state, RNG, history and recall identical', {timeout:180000}, t => {
  const formal = loadFormal();
  const silentFormal = loadFormal();
  const visible = career(formal, false);
  const occluded = career(silentFormal, true);
  const initial = formal.write(visible.session);
  assert.equal(silentFormal.write(occluded.session), initial);
  assert.deepEqual(Object.keys(visible.session).sort(), [...sessionFields].sort());
  assert.equal(visible.session.game.seed, seed);
  assert.equal(visible.session.game.core.month, 0);
  const play = (action, ...args) => {
    try {
      visible.play(action, args);
      occluded.play(action, args);
    } catch (error) {
      throw new Error(JSON.stringify({action, args, detail:error.message, visible:digest(visible.session.game), occluded:digest(occluded.session.game)}),
        {cause:error});
    }
    equalFormal(visible, occluded, action);
  };
  const brew = () => {
    play('startRangeDistillation');
    for (let i = 0; i < 24; i++) play('distillStep');
    play('beginCollection');
    for (let i = 0; i < 40; i++) play('distillStep');
    play('stopDistillation');
    play('fillBarrel', 'refill');
  };

  let operations = 0;
  let allocated = 0;
  let firstSaleMonth = null;
  let lastRng = visible.session.game.core.rngState;
  let rngChanges = 0;
  while (visible.session.game.core.month < months) {
    const before = visible.session.game;
    const era = before.generations.active;
    const cask = before.core.casks.find(candidate => candidate.age >= 12);
    if (before.decisions.length) {
      const decision = before.decisions[0];
      const option = decision.pending.options.find(item => item.id === 'wait') ??
        decision.pending.options.find(item => item.id === 'last');
      assert.ok(option, JSON.stringify(digest(before)));
      play('chooseDistillery', decision.caskId, option.id);
    } else if (before.trade.offer) {
      play('declineOffer');
    } else if (era.phase !== 'working' && era.noticedPhase !== era.phase) {
      play('noticeGeneration', era.id);
    } else if (era.phase === 'review') {
      play('handoverGeneration', era.id);
    } else if (era.phase === 'working' && cask) {
      play('bottleBranded', cask.id, before.brandIdentity.configured ? {brandId:1} : {name:'AmberTime'});
      const game = visible.session.game;
      const {productId, brandId, id:releaseId} = game.releases.at(-1);
      const stock = game.core.products.find(product => product.id === productId).stock;
      const quote = formal.model.storeMarketQuote(game, productId, 'town-liquor');
      const shelf = quote.ok ? Math.min(5, quote.maxCount) : 0;
      if (shelf > 0) play('assignStoreProduct', {productId, shopId:'town-liquor', count:shelf});
      // Listing alone strands every bottle in hand under the current rules.
      play('allocateProduct', {productId, releaseId, brandId, retail:stock - shelf, shopCount:0});
      allocated += stock;
    } else if (!before.core.casks.length && formal.model.canStart(before).ok &&
        (era.phase === 'last-batch' || before.core.month % 60 === 0)) {
      brew();
    } else {
      play('tickDistillery');
      const after = visible.session.game;
      assert.equal(after.core.month, before.core.month + 1, JSON.stringify(digest(after)));
      assert.ok(Number.isFinite(after.core.cash) && after.core.cash >= formal.reserve(after),
        'funds reserve must remain available: '+JSON.stringify(digest(after)));
      assert.ok(after.core.products.every(product => Number.isSafeInteger(product.stock) && product.stock >= 0));
      if (after.core.lastMonth?.revenue > 0) firstSaleMonth ??= after.core.month;
      if (after.core.rngState !== lastRng) rngChanges++;
      lastRng = after.core.rngState;
      visible.passMonth();
      occluded.passMonth();
      equalFormal(visible, occluded, 'notice timers at month boundary');
    }
    assert.ok(visible.session.game.operations.length > before.operations.length,
      'formal history must advance: ' + JSON.stringify(digest(before)));
    operations++;
  }

  assert.equal(visible.session.game.core.month, months);
  assert.equal(occluded.session.game.core.month, months);
  const settled = visible.session.game;
  assert.equal(settled.operations.filter(operation => operation.key === 'month').length, months);
  assert.ok(settled.generations.completed.length >= 1);
  assert.ok(settled.shop.deliveries.length > 0);
  assert.ok(allocated > 0 && firstSaleMonth !== null && rngChanges > 0);
  assert.ok(visible.generated > 0 && occluded.generated > 0);
  assert.ok(visible.shown.some(({kind}) => ['operation', 'recent', 'offer', 'shop', 'milestone'].includes(kind)),
    'must display genuine model-linked notices, not only synthetic town/ambient traffic');
  assert.ok(visible.shownAmbient > 0);
  assert.equal(occluded.shownAmbient, 0);
  assert.equal(occluded.shown.length, 0);
  assert.ok(occluded.lane.inspect().discarded > 0);

  const encoded = formal.write(visible.session);
  assert.equal(silentFormal.write(occluded.session), encoded);
  const restored = formal.read(encoded);
  assert.equal(formal.write(restored), encoded);
  assert.deepEqual(structuredClone(restored), structuredClone(visible.session));
  for (const edition of restored.recallRecord.completed) {
    assert.deepEqual(structuredClone(formal.scenes(edition, restored)),
      structuredClone(formal.scenes(edition, visible.session)));
  }
  t.diagnostic(JSON.stringify({seed, months, operations, allocated, firstSaleMonth, rngChanges,
    settled:digest(settled), deliveries:settled.shop.deliveries.length,
    handovers:settled.generations.completed.length, ambientShown:visible.shownAmbient,
    visible:visible.lane.inspect(), occluded:occluded.lane.inspect(),
    notices:{visible:visible.generated, occluded:occluded.generated}, formalBytes:Buffer.byteLength(encoded)}));
});
