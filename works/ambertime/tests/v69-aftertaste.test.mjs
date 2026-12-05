import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const root = new URL('../v69/', import.meta.url);
const source = readFileSync(new URL('game.js', root), 'utf8');
const boundary = 'var caskSlots = [null, null, null, null];';
const runtime = vm.createContext({console, structuredClone, Event, setTimeout, clearTimeout,
  document: {documentElement: {dataset: {}}, dispatchEvent() {}}});
vm.runInContext('globalThis.window = globalThis', runtime);
vm.runInContext(readFileSync(new URL('preview-cases-b.js', root), 'utf8'), runtime);
assert.ok(source.includes(boundary));
vm.runInContext(source.replace(boundary, `{
  const options = {enabled: true, serialize: D.serializeDistillery, restore: D.restoreDistillery,
    monthMs: PARALLEL_PARAMETERS2.monthMs, stepMs: PARALLEL_PARAMETERS2.distillStepMs};
  let loaded = readSession(amberTimePreviewCasesB['valley-successor'], options);
  let recall = loaded.recallRecord;
  const observed = createObservedModel(partner_orders_exports, ({before, after}) => {
    const prepared = after.operations.at(-1).key === 'generation-handover'
      ? prepareRecall(recall, before, before.operations.length) : undefined;
    recall = advanceRecall(before, after, recall, {prepared});
  });
  globalThis.model = {D: observed, get history() { return loaded.historyRecord; },
    publish(after) {
      const before = loaded.game;
      loaded = {...loaded, game: after, recentLedger: advanceRecentLedger(before, after, loaded.recentLedger),
        caskSlots: reconcileCaskSlots(after, loaded.caskSlots), recallRecord: recall,
        historyRecord: advanceHistoryRecord(before, after, loaded.historyRecord)};
      return after;
    },
    raw: () => serializeSession(loaded.game, loaded, options),
    decode: raw => readSession(raw, options),
    cold() {
      const raw = serializeSession(loaded.game, loaded, options);
      loaded = readSession(raw, options);
      recall = loaded.recallRecord;
      if (raw !== serializeSession(loaded.game, loaded, options)) throw Error('formal save round trip changed');
      return loaded.game;
    }, eligibleAftertasteSale: (before, after) => eligibleShopReplies(before, after, []).get('r-valley') ?? null,
    valleyAftertaste: (s, h) => shopAftertastes(s, h).find(row => row.shopId === 'r-valley') ?? null,
    shopDialogueHistory,
    createDialogueProjection, dialogueMarkup, packageArt, releasePriceTier,
    read(name) {
      if (name) {
        loaded = readSession(amberTimePreviewCasesB[name], options);
        recall = loaded.recallRecord;
      }
      return loaded.game;
    }};
  return;}`), runtime);
const {D, read, publish, cold, eligibleAftertasteSale, valleyAftertaste, shopDialogueHistory, createDialogueProjection,
  dialogueMarkup, packageArt, releasePriceTier} = runtime.model;
const shop = 'r-valley';
function tick(s) {
  if (s.trade.offer) s = publish(D.declineOffer(s));
  return publish(D.tickDistillery(s, s.core.month, {fundsSales: true}));
}
function place(s, count, autoSupply = false) {
  return publish(D.placeLocalShelf(s, {shopId: shop, productId: 33, count, autoSupply, index: s.operations.length}));
}
function digest(value) {
  return createHash('sha256').update(JSON.stringify(value)).digest('hex');
}

test('one committed sale becomes a reply the next month; historical play and ordinary conversations stay exact', () => {
  let s = read();
  // Legacy month 326 already had manual stock and a smoky sale for this release.
  assert.equal(s.shop.deliveries.at(-1).productId, 33);
  assert.equal(valleyAftertaste(s, runtime.model.history), null);
  assert.equal(digest(s), '1de4c6d5c8198f144434a89ea9110c2bea4c22bf6537563c020953c4e5dddc6e');
  s = place(s, 3);
  assert.equal(valleyAftertaste(s, runtime.model.history), null);
  let first;
  while (s.core.month < 341) {
    s = tick(s);
    if (s.core.month < 329) assert.ok(!runtime.model.history.relationships.some(row => row.aftertasteDeliveryId));
    if (s.core.month === 329) {
      assert.equal(s.shop.deliveries.at(-1).id, 46);
      assert.equal(runtime.model.history.relationships.find(row => row.aftertasteDeliveryId)?.aftertasteDeliveryId, 46);
      s = cold();
    }
    if (s.core.month <= 329) {
      assert.equal(valleyAftertaste(s, runtime.model.history), null);
    } else {
      if (!first) {
        s = cold();
        first = valleyAftertaste(s, runtime.model.history);
        assert.equal(first.shopId, shop);
        assert.equal(first.saleMonth, 329);
        assert.equal(first.month, 330);
        assert.equal(first.releaseId, 11);
        assert.equal(first.productId, 33);
      }
      assert.deepEqual(valleyAftertaste(s, runtime.model.history), first);
    }
  }
  const history = shopDialogueHistory(s, runtime.model.history);
  assert.equal(history.filter(row => row.kind === 'aftertaste').length, 1);
  assert.deepEqual(createDialogueProjection().read(s, shop, runtime.model.history), first);
  assert.equal(runtime.model.history.relationships.filter(row => row.aftertasteDeliveryId).length, 1);
  // Generated on base eddff627 with the same complete fixture, actions and 15 monthly updates.
  // Compare the entire game, including inventory, ledgers, operations, revenue and RNG state.
  assert.equal(digest(s), 'e7544103ae6d4a65bb9a4b3d1bf981a96cc5d0c0d8aeaeb884dfe562f618e834');
  assert.equal(digest(history.filter(row => row.kind !== 'aftertaste')),
    '64f14def6bc7a2167a8f0922b6e15c739f710886d89255b4e93a2a68f590efef');

  // A sale can outlive the current product. Art is keyed to the stored release and brand.
  const release = s.releases.find(row => row.id === first.releaseId);
  const brand = s.brands.find(row => row.id === first.brandId);
  const ice = structuredClone(s);
  ice.core.products = [];
  const art = packageArt(release.profile, brand, releasePriceTier(s, first.productId), release.age);
  const html = dialogueMarkup(first, ice, {heading: true});
  assert.ok(html.includes(art));
  assert.match(html, /太陽食堂/);
  assert.match(html, /私は煙が少し強いと思ったんですが、食後に飲んだ方は面白いかおりだと言っていましたよ。/);
  s = place(s, 2);
  s = place(s, -2);
  s = place(s, 1, true);
  assert.deepEqual(valleyAftertaste(cold(), runtime.model.history), first);
});

test('only a new retail receipt with accepted shop, manual placement and matching smoky release qualifies', () => {
  const base = {core: {month: 3}, shop: {deliveries: []},
    localDistribution: {offers: [{storeId: shop, status: 'accepted'}]},
    releases: [{id: 1, productId: 3, brandId: 1, profile: {flavor: {version: 1, profile: {smoke: .55}}}}],
    operations: [{key: 'local-shelf', value: {shopId: shop, productId: 3, count: 1}}]};
  const receipt = {id: 1, shopId: shop, month: 4, count: 1, revenue: 10, productId: 3, brandId: 1, releaseId: 1};
  const core = {month: 4, lastMonth: {sales: [{channel: 'stockist', id: 3, sold: 1, revenue: 10, shopId: shop}]}};
  const after = {core, shop: {deliveries: [receipt]}};
  assert.equal(eligibleAftertasteSale(base, after), receipt);
  for (const change of [
    s => { s.localDistribution.offers[0].status = 'pending'; },
    s => { s.operations[0].value.autoSupply = true; },
    s => { s.operations[0].value.count = -1; },
    s => { s.operations[0].value.shopId = 'r-port'; },
    s => { s.operations[0].value.productId = 6; },
    s => { s.operations = []; },
    s => { s.releases[0].profile.flavor.profile.smoke = .549; },
    s => { s.shop.deliveries = [receipt]; }
  ]) {
    const before = structuredClone(base);
    change(before);
    assert.equal(eligibleAftertasteSale(before, after), null);
  }
  for (const overrides of [{shopId: 'r-port'}, {shopId: 'trial-region-desk'}, {count: 0},
    {month: 3}, {releaseId: 2}, {productId: 6}, {brandId: 2}]) {
    const other = {core, shop: {deliveries: [{...receipt, ...overrides}]}};
    assert.equal(eligibleAftertasteSale(base, other), null);
  }
});

test('the first receipt and its package survive a real generation handover and formal restore', t => {
  let s = read('founding-overseas-sale');
  assert.equal(s.core.month, 605);
  s = publish(D.setSalePrice(s, 'high', 45));
  s = publish(D.placeLocalShelf(s, {shopId: shop, productId: 45, count: 3, index: s.operations.length}));
  s = tick(s);
  const sale = s.shop.deliveries.findLast(row => row.shopId === shop);
  assert.equal(sale.month, s.core.month);
  const release = s.releases.find(row => row.id === sale.releaseId);
  const brand = s.brands.find(row => row.id === sale.brandId);
  const saleArt = packageArt(release.profile, brand, 'high', release.age);
  s = publish(D.setSalePrice(s, 'low', 45));
  while (s.generations.active.phase !== 'review') {
    const previous = s.core.month;
    s = tick(s);
    assert.ok(s.core.month > previous && s.core.month <= 700);
  }
  const first = valleyAftertaste(s, runtime.model.history);
  assert.equal(first.releaseId, 15);
  assert.equal(first.priceTier, 'high');
  assert.equal(s.core.products.find(row => row.id === 45)?.stock ?? 0, 0);
  assert.ok(dialogueMarkup(first, s).includes(saleArt));
  assert.equal(first.saleMonth, 606);
  const previousGeneration = s.generations.active.id;
  s = publish(D.handoverGeneration(s, previousGeneration));
  assert.equal(s.generations.active.id, previousGeneration + 1);
  s = cold();
  assert.deepEqual(valleyAftertaste(s, runtime.model.history), first);
  assert.ok(dialogueMarkup(first, s).includes(saleArt));
  const projection = createDialogueProjection();
  const start = performance.now();
  assert.deepEqual(projection.read(s, shop, runtime.model.history), first);
  const projected = performance.now();
  for (let i = 0; i < 1000; i++) assert.deepEqual(projection.read(s, shop, runtime.model.history), first);
  t.diagnostic(`Month ${s.core.month}, ${s.operations.length} operations; first shop dialogue lookup ${(projected-start).toFixed(1)} ms, 1000 cached lookups ${(performance.now()-projected).toFixed(1)} ms`);
});

test('a later manual placement cannot authenticate a prior auto-only retail sale on restore', () => {
  let s = read('founding-overseas-sale');
  const place45 = autoSupply => publish(D.placeLocalShelf(s, {
    shopId: shop, productId: 45, count: 1, autoSupply, index: s.operations.length
  }));
  s = place45(true);
  s = tick(s);
  const sale = s.shop.deliveries.findLast(row => row.shopId === shop);
  assert.equal(sale.productId, 45);
  assert.equal(sale.month, 606);
  s = tick(s);
  s = place45(false);
  const raw = runtime.model.raw();
  assert.equal(valleyAftertaste(runtime.model.decode(raw).game, runtime.model.history), null);
  const forged = JSON.parse(raw);
  forged.historyRecord.relationships.find(row => row.shopId === shop && row.brandId === sale.brandId)
    .aftertasteDeliveryId = sale.id;
  assert.throws(() => runtime.model.decode(JSON.stringify(forged)));
});
