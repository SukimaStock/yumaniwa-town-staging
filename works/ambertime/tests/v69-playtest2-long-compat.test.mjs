import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const directory = new URL('../v69/', import.meta.url);
const source = name => readFileSync(new URL(name, directory), 'utf8');
const context = vm.createContext({
  structuredClone, Event, console, setTimeout, clearTimeout,
  document: {documentElement: {dataset: {}}, dispatchEvent() {}}
});
vm.runInContext('globalThis.window = globalThis;', context);
for (const filename of ['preview-cases-a.js', 'preview-cases-b.js']) vm.runInContext(source(filename), context);
const entry = source('game.js');
const anchor = 'var caskSlots = [null, null, null, null];';
assert.ok(entry.includes(anchor));
vm.runInContext(entry.replace(anchor, `
  shopName = id => SHOPS4.find(shop => shop.id === id)?.name ?? id;
  const timing = {enabled:true, monthMs:PARALLEL_PARAMETERS2.monthMs, stepMs:PARALLEL_PARAMETERS2.distillStepMs};
  globalThis.formal = {
    fixtures: {...amberTimePreviewCasesA, ...amberTimePreviewCasesB},
    read: text => readSession(text, {...timing, restore:D.restoreDistillery}),
    write: session => serializeSession(session.game, session, {...timing, restore:D.restoreDistillery, serialize:D.serializeDistillery}),
    advance(session, action, ...args) {
      pendingRecall = session.recallRecord;
      const before = session.game;
      const next = D[action](before, ...args);
      return {...session, game:next, caskSlots:reconcileCaskSlots(next, session.caskSlots),
        recentLedger:advanceRecentLedger(before, next, session.recentLedger),
        historyRecord:advanceHistoryRecord(before, next, session.historyRecord), recallRecord:pendingRecall};
    },
    canStart: game => D.canStart(game).ok,
    scenes: (edition, session) => buildBRecallViews(edition, session.game, session.historyRecord)
  };
  return;
` + anchor), context);
const formal = context.formal;
const hash = text => createHash('sha256').update(text).digest('hex');

// Canonical exports from the pre-update Staging entry point at 3e5a0e7.
const legacyExports = {
  'founding-national': '3309405a7f48fba4ece892c87974d1462f88eaf87384e60c547d213c6b794e5a',
  'founding-overseas-sale': 'b8ea1d2af8124c1fe3d8797bfed7a428c869163864b381e5ff48933b0022770b',
  'founding-overseas': '90782146f3509bd911b916518575c26aed6717cbcae616dd6ecb7a6165c32ff7',
  'founding-third-review': '002c2532e9d1c256494b37707aa7c278538c15a90be4126d85b2cd447fdb4f0a',
  'national-3-3-36': '59bd8515ca34e3879d11846946310083c0a4a79afc8a8923b5183b2b6bd62b18',
  'national-handover': '309079845fb8c17950b410666044ea77c03bd031753eef94ca3a68134863894b',
  'national-pending-turn': 'bc73eae4ef353b49226b2c35b7a30c15b51796d95171e5f9c807ad6990360d44',
  'national-successor': '08f35ce2f3be26c403b3b97491865311605295ef8f1ba8ec6248bf94ecf21dce',
  'overseas-27-3-60': 'efb531bd0138587495ea39a33e203d82e7a0de3b766c2153b3422679cd2c5eec',
  'overseas-handover': 'd91c09466e30c8fe23fdedceeef059f649ed73f6444936d7d8a683ea17c7744d',
  'pair-origin': 'd4a3803da212551bd16312826917efeb230b62c0972fcfb004d2e78510bfe1f2',
  'pair-peat': '8642c32c7184b1ff1a6954561d02ca2fbb227ac15f7bb52d8e5e130c88d68f3b',
  'pair-plain': 'bf1dd37b465f712fab691de0a42c4612cbf83db2d2b7e68bd59b10e601d9860d',
  'valley-successor': 'f2d99aff66302b619764bfabecf58820784717254c1dda4b68ff5059544c7f99'
};
test('every shipped v8 career has the same full formal export as the pre-update entry', () => {
  assert.deepEqual(Object.keys(formal.fixtures).sort(), Object.keys(legacyExports).sort());
  for (const [name, expected] of Object.entries(legacyExports)) {
    const original = formal.fixtures[name];
    assert.equal(JSON.parse(original).version, 8, name);
    const session = formal.read(original);
    const output = formal.write(session);
    assert.equal(JSON.parse(output).version, 9, name);
    assert.equal(hash(output), expected, name);
  }
});

test('a century of play preserves the legacy prefix, new operations, histories and completed recall scenes', () => {
  let session = formal.read(formal.fixtures['founding-third-review']);
  const prefix = JSON.stringify(session.game.operations);
  const originalLength = session.game.operations.length;
  const play = (action, ...args) => { session = formal.advance(session, action, ...args); };
  while (session.game.core.month < 1200) {
    const game = session.game;
    const era = game.generations.active;
    const cask = game.core.casks.find(c => c.age >= 3);
    if (game.decisions.length) {
      const choice = game.decisions[0];
      const option = choice.pending.options.find(o => o.id === 'wait') ?? choice.pending.options.find(o => o.id === 'last');
      play('chooseDistillery', choice.caskId, option.id);
    } else if (game.trade.offer) {
      play('declineOffer');
    } else if (era.phase !== 'working' && era.noticedPhase !== era.phase) {
      play('noticeGeneration', era.id);
    } else if (era.phase === 'review') {
      play('handoverGeneration', era.id);
    } else if (era.phase === 'working' && cask) {
      play('bottleBranded', cask.id, {brandId:1});
      const release = session.game.releases.at(-1);
      play('allocateProduct', {productId:release.productId, releaseId:release.id, brandId:release.brandId,
        retail:session.game.core.products.at(-1).stock, shopCount:0});
    } else if (!game.core.casks.length && formal.canStart(game) &&
               (era.phase === 'last-batch' || game.core.cash < 2200 && game.core.month % 15 === 0)) {
      play('startRangeDistillation');
      while (session.game.still.distillation.progress < 35) play('distillStep');
      play('beginCollection');
      while (session.game.still.distillation.progress < 65) play('distillStep');
      play('stopDistillation');
      play('fillBarrel', 'bourbon');
    } else {
      play('tickDistillery');
      assert.equal(session.game.core.month, game.core.month + 1);
    }
    assert.ok(session.game.operations.length > game.operations.length, 'each play advances the formal history');
  }
  assert.equal(JSON.stringify(session.game.operations.slice(0, originalLength)), prefix);
  assert.equal(session.game.operations.filter(op => op.key === 'enable-shop-profiles').length, 1);
  assert.equal(session.game.operations.filter(op => op.key === 'enable-area-store-prices').length, 1);
  // Same 3 Oak Cellar bottles and handovers as before. Each now brings
  // 29.45 instead of 25.44. Only these receipts raise the former 2858.10 balance.
  assert.equal(session.game.core.cash, 2870.13);
  assert.equal(session.game.generations.active.id, 4);
  const encoded = formal.write(session);
  assert.equal(hash(encoded), '148fb3fd36e89ef260e5464073c06b38447006a93f20333743397c032af01c9e',
    'the full export from the 100-year comparison career');
  const restored = formal.read(encoded);
  assert.equal(formal.write(restored), encoded);
  for (const key of ['game','caskSlots','recentLedger','historyRecord','recallRecord']) {
    assert.equal(JSON.stringify(restored[key]), JSON.stringify(session[key]), key);
  }
  assert.ok(restored.recallRecord.completed.length >= 2);
  for (const edition of restored.recallRecord.completed) {
    assert.equal(JSON.stringify(formal.scenes(edition, restored)), JSON.stringify(formal.scenes(edition, session)));
  }
});
