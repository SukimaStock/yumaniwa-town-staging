import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const root = new URL('../v69/', import.meta.url);
const ctx = vm.createContext({console, structuredClone, Event, setTimeout, clearTimeout,
  document: {documentElement: {dataset: {}}, dispatchEvent() {}}});
vm.runInContext('globalThis.window = globalThis', ctx);
vm.runInContext(readFileSync(new URL('preview-cases-b.js', root), 'utf8'), ctx);
const anchor = 'var caskSlots = [null, null, null, null];';
const source = readFileSync(new URL('game.js', root), 'utf8');
assert.ok(source.includes(anchor));
await vm.runInContext(source.replace(anchor, `
  const codec = {enabled: true, monthMs: PARALLEL_PARAMETERS2.monthMs, stepMs: PARALLEL_PARAMETERS2.distillStepMs,
    restore: D.restoreDistillery, serialize: D.serializeDistillery};
  globalThis.api = {localShelfTransaction, settleStoreMarket, eligibleShopReplies, shopAftertastes, createDialogueProjection,
    advanceHistoryRecord, assertHistoryRecord, fieldsForShop: id => shopReplies[id]?.fields ?? null, STORE_CANDIDATES, OFFICE_LIST,
    read: () => readSession(amberTimePreviewCasesB['founding-overseas-sale'], codec),
    encode: s => serializeSession(s.game, s, codec), decode: raw => readSession(raw, codec),
    step(session, method, ...args) {
      const before = session.game;
      pendingRecall = session.recallRecord;
      const next = D[method](before, ...args);
      return {...session, game: next, caskSlots: reconcileCaskSlots(next, session.caskSlots),
        recentLedger: advanceRecentLedger(before, next, session.recentLedger),
        historyRecord: advanceHistoryRecord(before, next, session.historyRecord), recallRecord: pendingRecall};
    }};
  return;` + anchor), ctx);
const api = ctx.api;

const profiles = {
  'town-liquor':'smoke', bar:'smoke', supermarket:'fruit', 'r-valley':'smoke', 'r-port':'smoke', 'r-hill':'wood', 'j-north':'smoke',
  'r-city':'fruit', 'r-shop':'grain', 'r-inn':'fruit', 'j-coast':'smoke', 'j-west':'body', 'j-urban':'fruit', 'j-old':'fruit',
  'j-island':'grain', 'w-port':'smoke', 'w-island':'fruit', 'w-sea':'grain', 'w-inland':'wood', 'w-hotel':'fruit', 'w-market':'grain'
};

test('21 outlets require a matching release, manual placement and retail receipt; 21 stored replies remain individually readable', t => {
  const session = api.read();
  const sourceGame = session.game;
  const receipts = [], relationships = [];
  const productFor = {fruit:30, smoke:33, grain:36, body:42, wood:45};
  const releases = new Map();
  for (const [shopId, family] of Object.entries(profiles)) {
    const before = structuredClone(sourceGame);
    const source = before.shop.deliveries.length;
    const regional = /^[rjw]-/.test(shopId);
    const productId = productFor[family];
    const release = before.releases.find(r => r.productId === productId);
    // Distinct shops can share an identical flavor profile, including its secondary notes.
    Object.assign(release, {age: 96});
    Object.assign(release.profile.flavor, {primary: family === 'wood' ? 'body' : family, spirit: {fruit: .5},
      profile: {...release.profile.flavor.profile, wood: .67, vanilla: .55, smoke: .6, body: .56}});
    releases.set(productId, structuredClone(release));
    if (regional) {
      before.localDistribution.offers = [{storeId:shopId, status:'accepted', stock:{}}];
    } else {
      before.shop.relations.push({shopId, brandId:release.brandId, startedMonth:1});
    }
    before.operations.push({key: regional ? 'local-shelf' : 'store-assign', value: {shopId, productId, count:1}});
    const receipt = {id:source+1, shopId, releaseId:release.id, productId, brandId:release.brandId, count:1, month:before.core.month+1, revenue:12};
    const after = {core:{month:receipt.month,lastMonth:{sales:[{id:productId, channel:'stockist', shopId, sold:1, revenue:12}]}},
      shop:{deliveries:[...before.shop.deliveries,receipt]}};
    assert.equal(api.eligibleShopReplies(before,after,[]).get(shopId), receipt, shopId);
    const op = before.operations.pop();
    before.operations = before.operations.filter(o => !(o.value?.shopId === shopId && o.value.productId === productId));
    assert.equal(api.eligibleShopReplies(before,after,[]).size,0);
    op.value.autoSupply = true;
    before.operations.push(op);
    assert.equal(api.eligibleShopReplies(before,after,[]).size,0);
    delete op.value.autoSupply;
    receipt.releaseId++;
    assert.equal(api.eligibleShopReplies(before,after,[]).size,0);
    receipt.releaseId--;
    after.core.lastMonth.sales[0].channel='wholesale';
    assert.equal(api.eligibleShopReplies(before,after,[]).size,0);
    after.core.lastMonth.sales[0].channel='stockist';
    Object.assign(release.profile.flavor, {primary: family === 'fruit' ? 'body' : 'fruit',
      profile: {...release.profile.flavor.profile, wood:0, vanilla:0, smoke:0, body:0}});
    if (shopId==='supermarket') release.profile.flavor.primary='body';
    assert.equal(api.eligibleShopReplies(before,after,[]).size,0,shopId);
    receipts.push({...receipt,id:receipts.length+1});
    relationships.push({shopId, brandId:receipt.brandId, key:shopId+':'+receipt.brandId,
      [api.fieldsForShop(shopId)[0]]:receipts.length});
  }
  const state = {...sourceGame, releases: Array.from(releases.values()), core: {...sourceGame.core, month: sourceGame.core.month+2}, shop:{...sourceGame.shop,deliveries:receipts}};
  const history = {relationships};
  const all = Array.from(api.shopAftertastes(state,history));
  assert.equal(all.length,21);
  assert.equal(new Set(all.map(entry => entry.text)).size,21);
  assert.equal(new Set(all.map(entry => entry.releaseId)).size,5);
  for (const [shopId, family] of Object.entries(profiles)) {
    assert.equal(all.find(reply => reply.shopId === shopId).productId, productFor[family]);
  }
  const projection = api.createDialogueProjection();
  for (const entry of all) assert.equal(projection.read(state, entry.shopId, history).text, entry.text);
  assert.equal(projection.transient(state,history).deliveryId,1);
  for (const shopId of ['department','trial-region-desk','national-specialist-desk','overseas-import-desk']) {
    assert.equal(api.fieldsForShop(shopId),null);
  }
  // All 18 regional outlets cannot be accepted together. Formal replay must reject a manufactured ledger.
  assert.deepEqual(Array.from(api.OFFICE_LIST, o => o.limit),[3,4,4]);
  // Exercise the complete history validator separately from the deliberately impossible
  // contract/unlock replay. The baseline career's other recorded events stay intact.
  const hypothetical = structuredClone(session);
  const game = hypothetical.game, record = hypothetical.historyRecord;
  game.core.month = record.month = state.core.month;
  for (const release of releases.values()) {
    Object.assign(game.releases.find(r => r.id === release.id), release);
    const event = record.events.find(e => e.kind === 'bottling' && e.releaseId === release.id);
    Object.assign(event, {age:release.age, profile:structuredClone(release.profile)});
  }
  const extraBytes = [];
  for (const r of receipts) {
    const regional = /^[rjw]-/.test(r.shopId);
    if (regional) {
      const prior = game.localDistribution.offers.find(o => o.storeId === r.shopId);
      if (prior) prior.status='accepted';
      else game.localDistribution.offers.push({storeId:r.shopId, status:'accepted'});
    } else game.shop.relations.push({shopId:r.shopId,brandId:r.brandId,startedMonth:1});
    game.operations.push({key:regional?'local-shelf':'store-assign', value:{shopId:r.shopId,productId:r.productId,count:1}});
    const issued = {...r,id:game.shop.deliveries.length+1};
    game.shop.deliveries.push(issued);
    let row = record.relationships.find(row=>row.key===r.shopId+':'+r.brandId);
    if (!row) {
      row = {shopId:r.shopId,brandId:r.brandId,key:r.shopId+':'+r.brandId};
      record.relationships.push(row);
    }
    const beforeBytes=JSON.stringify(row).length;
    row[api.fieldsForShop(r.shopId)[0]]=issued.id;
    extraBytes.push(JSON.stringify(row).length-beforeBytes);
  }
  record.operationCount=game.operations.length;
  assert.equal(api.assertHistoryRecord(game,record),record);
  t.diagnostic('21 reference fields add '+extraBytes.reduce((a,b)=>a+b,0)+' ASCII bytes at standard cap in this synthetic ledger');
  const forged = JSON.parse(api.encode(session));
  forged.historyRecord.relationships = relationships;
  assert.throws(() => api.decode(JSON.stringify(forged)));
  t.diagnostic('21 simultaneous synthetic receipts: one temporary speaker, every store readable; fabricated formal history rejected');
});

test('each new regional shop can sell a manually stocked bottle under native monthly settlement', () => {
  const sourceGame = api.read().game;
  for (const [shopId,family] of Object.entries(profiles).filter(([id]) => /^[rjw]-/.test(id))) {
    let g=structuredClone(sourceGame);
    const offer=g.localDistribution.offers.find(o => o.status==='accepted');
    g.localDistribution.offers=[{...offer,id:'fixture:'+shopId, storeId:shopId,status:'accepted',stock:{}}];
    const release=g.releases.find(r => r.productId===36);
    release.age=96;
    Object.assign(release.profile.flavor,{primary:family==='wood'?'body':family,
      spirit:{fruit:.5},profile:{...release.profile.flavor.profile,wood:.67, vanilla:.5, smoke:.6, body:.56}});
    g=api.localShelfTransaction(g,{shopId,productId:36,count:1,index:g.operations.length});
    let sale;
    for(let i=0;i<60&&!sale;i++){
      const before=structuredClone(g);
      g.core.month++;
      g.core.lastMonth={...g.core.lastMonth,sales:[],bottles:0,revenue:0};
      g.automation.lastShipments=[];
      api.settleStoreMarket(g);
      sale=api.eligibleShopReplies(before,g,[]).get(shopId);
    }
    assert.ok(sale?.count===1 && sale.revenue>0,shopId);
  }
});

test('formal career can accept Umineko, sell out its grain release, and retain its reply on cold restore', () => {
  let s=api.read();
  const offer=s.game.localDistribution.offers.find(o=>o.storeId==='j-island');
  s=api.step(s,'decideLocalDirectOffer',offer.id,'accepted');
  s=api.step(s,'placeLocalShelf',{shopId:'j-island',productId:36,count:1,index:s.game.operations.length});
  s=api.step(s,'placeLocalShelf',{shopId:'r-valley',productId:45,count:2,index:s.game.operations.length});
  for(let i=0;i<8;i++){
    if(s.game.trade.offer)s=api.step(s,'declineOffer');
    s=api.step(s,'tickDistillery',s.game.core.month,{fundsSales:true});
  }
  const raw=api.encode(s);
  const restored=api.decode(raw);
  assert.equal(api.encode(restored),raw);
  const earned=api.shopAftertastes(restored.game,restored.historyRecord);
  const reply=earned.find(e=>e.shopId==='j-island');
  assert.equal(reply.deliveryId,53);
  assert.equal(reply.text,'食後にゆっくり飲むのにいいそうですよ。');
  assert.equal(reply.productId,36);
  assert.ok(earned.some(e=>e.shopId==='r-valley'));
});
