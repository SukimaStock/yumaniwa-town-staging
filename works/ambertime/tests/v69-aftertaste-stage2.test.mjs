import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const directory = new URL('../v69/', import.meta.url);
const bundle = readFileSync(new URL('game.js', directory), 'utf8');
const fixture = readFileSync(new URL('preview-cases-a.js', directory), 'utf8');
const runtime = vm.createContext({structuredClone, Event, console, setTimeout, clearTimeout,
  document: {documentElement: {dataset: {}}, dispatchEvent() {}}});
vm.runInContext('globalThis.window = globalThis', runtime);
vm.runInContext(fixture, runtime);
const anchor = 'var caskSlots = [null, null, null, null];';
assert.ok(bundle.includes(anchor));
vm.runInContext(bundle.replace(anchor, `{
  const codec = {enabled: true, monthMs: PARALLEL_PARAMETERS2.monthMs, stepMs: PARALLEL_PARAMETERS2.distillStepMs,
    restore: D.restoreDistillery, serialize: D.serializeDistillery};
  globalThis.model = {localShelfTransaction, settleStoreMarket, eligibleShopReplies, shopAftertastes, shopDialogueHistory, createDialogueProjection,
    read: () => readSession(amberTimePreviewCasesA['pair-plain'], codec),
    encode: session => serializeSession(session.game, session, codec), decode: raw => readSession(raw, codec),
    act(session, method, ...args) {
      const before = session.game;
      pendingRecall = session.recallRecord;
      const next = D[method](before, ...args);
      return {...session, game: next, historyRecord: advanceHistoryRecord(before, next, session.historyRecord),
        caskSlots: reconcileCaskSlots(next, session.caskSlots), recentLedger: advanceRecentLedger(before, next, session.recentLedger),
        recallRecord: pendingRecall};
    }};
  return;}`), runtime);
const api = runtime.model;
const stories = [
  ['town-liquor', 'highball', /ハイボール/], ['bar', 'almonds', /アーモンド/],
  ['supermarket', 'at-home', /家で飲む/], ['r-valley', 'after-meal', /食後/],
  ['r-port', 'strong-smoke', /少し強い/], ['r-hill', 'younger', /若いもの/],
  ['j-north', 'likes-smoke', /好評/]
];
function settled(shopId, primary = 'smoke') {
  const regional = shopId.startsWith('r-') || shopId.startsWith('j-');
  const receipt = {id: 1, shopId, brandId: 1, productId: 3, releaseId: 1, count: 2, month: 10, revenue: 30};
  const before = {seed: 42, core: {month: 9}, shop: {deliveries: [], relations: [{shopId, brandId: 1, startedMonth: 1}]},
    storeMarket: {startedMonth: 0}, localDistribution: {offers: [{storeId: shopId, status: 'accepted'}]},
    operations: [{key: regional ? 'local-shelf' : 'store-assign', value: {shopId, productId: 3, count: 2}}],
    releases: [{id: 1, productId: 3, brandId: 1, age: 72,
      profile: {flavor: {version: 1, primary, profile: {smoke: .55, wood: .46, vanilla: .2}}}}]};
  const after = {core: {month: 10, lastMonth: {sales: [{channel: 'stockist', id: 3, sold: 2, revenue: 30, shopId}]}},
    shop: {deliveries: [receipt]}};
  return {before, after, receipt};
}

test('each shop requires its own paid, manually placed release and preserves its own authored line', () => {
  for (const [shopId, key, text] of stories) {
    const {before, after, receipt} = settled(shopId, shopId === 'supermarket' ? 'fruit' : 'smoke');
    const chosen = () => api.eligibleShopReplies(before, after, []).get(shopId);
    assert.equal(chosen(), receipt);
    const field = shopId === 'r-valley' ? 'aftertasteDeliveryId' : 'shopReplyDeliveryId';
    const history = {relationships: [{key: shopId + ':1', shopId, brandId: 1, [field]: 1}]};
    assert.equal(api.eligibleShopReplies(before, after, history.relationships).size, 0);
    assert.equal(api.shopAftertastes(after, history).length, 0);
    const [reply] = api.shopAftertastes({...after, core: {month: 11}}, history);
    assert.equal(reply.key, key);
    assert.equal(reply.shopId, shopId);
    assert.equal(reply.productId, 3);
    assert.match(reply.text, text);
    for (const invalidate of [
      s => { s.operations = []; }, s => { s.operations[0].value.autoSupply = true; },
      s => { s.operations[0].value.shopId = 'other'; }, s => { s.operations[0].value.productId++; },
      s => { s.operations[0].value.count = -1; }, s => { s.releases[0].id++; },
      s => { s.shop.relations = []; s.localDistribution.offers = []; },
      s => { s.releases[0].profile.flavor.version = 0; }
    ]) {
      const invalid = structuredClone(before);
      invalidate(invalid);
      assert.equal(api.eligibleShopReplies(invalid, after, []).size, 0, shopId);
    }
    assert.equal(api.eligibleShopReplies(before, {...after, shop: {deliveries: []}}, []).size, 0);
    assert.equal(api.eligibleShopReplies(before, {...after, core: {month: 10, lastMonth: {sales: []}}}, []).size, 0);
    receipt.shopId = 'trial-region-desk';
    assert.equal(api.eligibleShopReplies(before, after, []).size, 0);
  }
});

test('shop profile boundaries and three different perspectives on the very same smoky release', () => {
  for (const [shopId, key] of stories) {
    const {before, after} = settled(shopId);
    const release = before.releases[0], flavor = release.profile.flavor;
    const qualifies = () => api.eligibleShopReplies(before, after, []).has(shopId);
    if (key === 'younger') {
      release.age = 71; assert.equal(qualifies(), false);
      release.age = 72; flavor.profile.wood = .45; assert.equal(qualifies(), false);
      flavor.profile.vanilla = .451; assert.equal(qualifies(), true);
    } else if (['r-valley', 'r-port', 'j-north'].includes(shopId)) {
      flavor.profile.smoke = .549; assert.equal(qualifies(), false);
      flavor.profile.smoke = .55; assert.equal(qualifies(), true);
    } else {
      const eligible = key === 'at-home' ? ['fruit', 'grain'] : ['smoke', 'body'];
      for (const type of ['fruit', 'grain', 'body', 'smoke']) {
        flavor.primary = type;
        assert.equal(qualifies(), eligible.includes(type), shopId + ' ' + type);
      }
    }
  }
  const shops = ['r-valley', 'r-port', 'j-north'];
  const receipts = shops.map((id, index) => ({...settled(id).receipt, id: index + 1}));
  const relationships = receipts.map(r => ({key: r.shopId + ':1', shopId: r.shopId, brandId: 1,
    [r.shopId === 'r-valley' ? 'aftertasteDeliveryId' : 'shopReplyDeliveryId']: r.id}));
  const replies = Array.from(api.shopAftertastes({seed: 42, core: {month: 11}, shop: {deliveries: receipts}}, {relationships}));
  assert.equal(new Set(replies.map(r => r.releaseId)).size, 1);
  assert.equal(new Set(replies.map(r => r.text)).size, 3);
  assert.deepEqual(replies.map(r => r.shopId), shops);
});

function placeFive(session) {
  const offer = session.game.localDistribution.offers.find(row => row.storeId === 'r-valley');
  session = api.act(session, 'decideLocalDirectOffer', offer.id, 'accepted');
  for (const shopId of ['r-port', 'r-valley']) {
    session = api.act(session, 'placeLocalShelf', {shopId, productId: 15, count: 3, index: session.game.operations.length});
  }
  for (const [shopId, productId, count] of [['bar', 15, 2], ['town-liquor', 15, 2], ['supermarket', 18, 5]]) {
    session = api.act(session, 'assignStoreProduct', {shopId, productId, count});
  }
  return session;
}
function tick(session) {
  if (session.game.trade.offer) session = api.act(session, 'declineOffer');
  return api.act(session, 'tickDistillery', session.game.core.month, {fundsSales: true});
}
function digest(value) {
  return createHash('sha256').update(value).digest('hex');
}

test('five lawful store sales share a quiet transient window, remain readable and preserve the previous formal game', t => {
  let session = placeFive(api.read());
  const projection = api.createDialogueProjection();
  const replies = () => Array.from(api.shopAftertastes(session.game, session.historyRecord));
  assert.deepEqual(replies(), []);
  for (let month = 224; month <= 241; month++) {
    session = tick(session);
    assert.equal(session.game.core.month, month);
    if (month === 224) assert.deepEqual(replies(), []);
    if (month === 225) assert.deepEqual(replies().map(row => row.shopId), ['supermarket']);
    if (month === 226) assert.deepEqual(replies().map(row => row.shopId), ['supermarket']);
    if (month === 227) {
      const sameSaleMonth = replies().filter(row => row.saleMonth === 226);
      assert.deepEqual(sameSaleMonth.map(row => [row.shopId, row.deliveryId]), [['bar', 10], ['r-port', 11], ['r-valley', 12]]);
      assert.equal(new Set(sameSaleMonth.map(row => row.releaseId)).size, 1);
      assert.equal(projection.transient(session.game, session.historyRecord).shopId, 'bar');
      session = api.decode(api.encode(session));
    }
  }
  const earned = replies();
  assert.deepEqual(earned.map(row => row.shopId), ['supermarket', 'bar', 'r-port', 'r-valley', 'town-liquor']);
  for (const entry of earned) assert.deepEqual(projection.read(session.game, entry.shopId, session.historyRecord), entry);
  // Recorded by running these exact public operations on #1049 (fc7df102). The hashes cover
  // the complete game, then every field of the formal save after removing only new reply references.
  assert.equal(digest(JSON.stringify(session.game)), '20258f0dcdd3a6e1ab29b9e7f65804e9f9188a1bc40148fed5f94b008d2fa290');
  const save = JSON.parse(api.encode(session));
  for (const row of save.historyRecord.relationships) {
    delete row.shopReplyDeliveryId;
    delete row.shopReplyPriceTier;
  }
  assert.equal(digest(JSON.stringify(save)), 'b4911e8abe77f6dabf5d05dc61a3bb29ab3b6dd2447eb4ead5d313a142ea4701');

  while (session.game.generations.active.phase !== 'review') {
    const previous = session.game.core.month;
    session = tick(session);
    assert.ok(session.game.core.month > previous && session.game.core.month <= 372);
  }
  session = api.act(session, 'handoverGeneration', session.game.generations.active.id);
  assert.equal(session.game.generations.active.id, 2);
  session = api.decode(api.encode(session));
  assert.equal(digest(JSON.stringify(session.game)), '73fc3cb831a0ff30b581734a98f4130ab7a20d38a507050803fd61eadd5859ba');
  assert.deepEqual(replies(), earned);
  const ordinary = Array.from(api.shopDialogueHistory(session.game));
  assert.ok(ordinary.some(entry => earned.some(reply => reply.shopId === entry.shopId && reply.month < entry.month)));
  const start = performance.now();
  for (const entry of earned) assert.deepEqual(projection.read(session.game, entry.shopId, session.historyRecord), entry);
  const projected = performance.now();
  for (let i = 0; i < 1000; i++) projection.read(session.game, earned[i % earned.length].shopId, session.historyRecord);
  t.diagnostic(`Five earned shops, month ${session.game.core.month}: full lookup ${(projected - start).toFixed(1)} ms, 1000 cached lookups ${(performance.now() - projected).toFixed(1)} ms`);
});

test('real direct-sale settlement posts paid receipts for Kurosawa and Kitamura before qualifying their replies', () => {
  // The preview careers do not include these two contracts or a 72-month oak release.
  // Prepare just those inputs, then use native manual placement, sales, cash and receipt code.
  let g = placeFive(api.read()).game;
  g = structuredClone(g);
  const offer = g.localDistribution.offers.find(row => row.status === 'accepted');
  for (const [shopId, productId] of [['r-hill', 18], ['j-north', 15]]) {
    g.localDistribution.offers.push({...offer, id: 'fixture:' + shopId, storeId: shopId, stock: {},
      officeId: shopId === 'r-hill' ? 'trial-region-desk' : 'national-specialist-desk'});
    g = api.localShelfTransaction(g, {shopId, productId, count: 1, index: g.operations.length});
  }
  const oak = g.releases.find(row => row.productId === 18);
  oak.age = 72;
  oak.profile.flavor.profile.wood = .46;
  const earned = new Map();
  for (let i = 0; i < 30 && earned.size !== 7; i++) {
    const before = structuredClone(g);
    g.core.month++;
    g.core.lastMonth = {...g.core.lastMonth, sales: [], bottles: 0, revenue: 0};
    g.automation.lastShipments = [];
    api.settleStoreMarket(g);
    const relationships = [...earned.values()].map(d => ({shopId: d.shopId,
      [d.shopId === 'r-valley' ? 'aftertasteDeliveryId' : 'shopReplyDeliveryId']: d.id}));
    for (const [shopId, receipt] of api.eligibleShopReplies(before, g, relationships)) {
      assert.ok(receipt.count > 0 && receipt.revenue > 0);
      assert.ok(g.core.cash > before.core.cash);
      assert.ok(!earned.has(shopId));
      earned.set(shopId, receipt);
    }
  }
  assert.deepEqual([...earned.keys()].sort(), stories.map(([id]) => id).sort());
  assert.equal(earned.get('r-hill').productId, 18);
  assert.ok(['r-valley', 'r-port', 'j-north'].every(id => earned.get(id).productId === 15));
});
