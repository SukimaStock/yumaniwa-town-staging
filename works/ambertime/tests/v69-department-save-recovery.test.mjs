import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';

const bundle = await readFile(new URL('../v69/game.js', import.meta.url), 'utf8');
const fixtureScript = filename => readFile(new URL('../v69/'+filename, import.meta.url), 'utf8');
const [fixtures, moreFixtures] = await Promise.all(['preview-cases-a.js','preview-cases-b.js'].map(fixtureScript));
const stop = 'var caskSlots = [null, null, null, null];';
const quoteStart = 'function departmentOfferCandidate(s, productId)';
const quoteEnd = 'function departmentOfferInventory(offer)';

async function load() {
  const c = vm.createContext({structuredClone, Event, console, setTimeout, clearTimeout,
    document: {documentElement:{dataset:{}}, dispatchEvent(){}}});
  vm.runInContext('globalThis.window = globalThis', c);
  vm.runInContext(fixtures + ';globalThis.saved = JSON.parse(amberTimePreviewCasesA["pair-origin"]);', c);
  vm.runInContext(moreFixtures, c);
  const start = bundle.indexOf(quoteStart), end = bundle.indexOf(quoteEnd, start);
  assert.ok(start >= 0 && end > start && bundle.includes(stop));
  await vm.runInContext(bundle.replace(stop, bundle.slice(start,end) + `
    shopName = id => SHOPS4.find(row => row.id === id)?.name ?? id;
    globalThis.api = { D, apply4, newDistillery5, emptyReplayContext, readSession, serializeSession,
      initializeHistoryRecord, initializeRecall, migrateRecentLedger, initializeCaskSlots,
      advanceRecentLedger, advanceHistoryRecord, advanceRecall, PARALLEL_PARAMETERS2,
      reconcileCaskSlots, setRecall:r=>pendingRecall=r, getRecall:()=>pendingRecall,
      departmentOfferCandidate, departmentOfferQuoteCandidate, saved,
      fixtures: {...amberTimePreviewCasesA, ...amberTimePreviewCasesB},
      departmentTradeStage, departmentOfferGapForStage, extendDepartmentOfferGap, maybeDepartmentOffer, debugSkipMonth, debugSkipBarrier,
      departmentStore: SHOPS4.find(s => s.id === "department") };
    return;
    ${stop}`), c);
  return c.api;
}

function branchAtOffer(api) {
  let game = api.newDistillery5(api.saved.game.seed), history, recall;
  const ctx = api.emptyReplayContext();
  for (const op of api.saved.game.operations) {
    const old = game;
    game = api.apply4(game,op,ctx,game.operations.length);
    if (!recall) {
      if (game.origin===null && game.generations?.active?.id===1 && game.releases &&
          game.operations.every(o=>o.key.startsWith('enable-')||o.key==='adopt-placement')) {
        history=api.initializeHistoryRecord(game); recall=api.initializeRecall(game);
      }
    } else {
      history=api.advanceHistoryRecord(old,game,history);
      recall=api.advanceRecall(old,game,recall);
    }
    if (game.shop?.offer?.shopId==='department') break;
  }
  const offer=game.shop.offer, id=game.releases.find(r=>r.id===offer.sourceReleaseId).productId;
  assert.equal(game.core.month,176);
  assert.equal(game.productsById[id].listed,false);
  return {game,history,recall,offer,id};
}

test('real formal v8: repeated department quotes do not advance recall; explicit acceptance saves and settles once', async()=>{
  const api=await load(), {game,history,recall,offer,id}=branchAtOffer(api), {D}=api;
  const ledger=api.migrateRecentLedger(game,{replay:observer=>D.replayDistilleryOperations(game,observer)});
  const slots=api.initializeCaskSlots(game);
  const options={enabled:true,serialize:D.serializeDistillery,restore:D.restoreDistillery,
    monthMs:api.PARALLEL_PARAMETERS2.monthMs,stepMs:api.PARALLEL_PARAMETERS2.distillStepMs};
  const encode=(g,l,h,r,s)=>api.serializeSession(g,{userPaused:true,elapsed:0,caskSlots:s,
    recentLedger:l,historyRecord:h,recallRecord:r},options);
  api.setRecall(recall);
  const original=encode(game,ledger,history,recall,slots), snapshot=JSON.stringify(recall);
  for(let i=0;i<4;i++){
    assert.ok(D.shopOfferQuote(api.departmentOfferQuoteCandidate(game,id),id,'department').ok);
    assert.equal(JSON.stringify(api.getRecall()),snapshot);
    assert.equal(game.productsById[id].listed,false);
  }
  assert.equal(encode(game,ledger,history,api.getRecall(),slots),original);
  const next=D.acceptShopDelivery(api.departmentOfferCandidate(game,id),id,5,'department',offer.id);
  assert.equal(next.operations.length,game.operations.length+2);
  assert.equal(next.department.interests[0].pendingDelivery.count,5);
  const l=api.advanceRecentLedger(game,next,ledger), h=api.advanceHistoryRecord(game,next,history);
  const s=api.reconcileCaskSlots(next,slots), r=api.getRecall(), raw=encode(next,l,h,r,s);
  const cold=await load();
  const restored=cold.readSession(raw,{...options,restore:cold.D.restoreDistillery});
  assert.equal(JSON.stringify(restored.game),JSON.stringify(next));
  assert.equal(JSON.stringify(restored.recallRecord),JSON.stringify(r));
  api.setRecall(r);
  const settled=D.tickDistillery(next,next.core.month);
  assert.equal(settled.core.month,177);
  assert.equal(settled.shop.deliveries.filter(d=>d.shopId==='department').length,
    next.shop.deliveries.filter(d=>d.shopId==='department').length+1);
  const settledRaw=encode(settled,api.advanceRecentLedger(next,settled,l),
    api.advanceHistoryRecord(next,settled,h),api.getRecall(),api.reconcileCaskSlots(settled,s));
  assert.equal(cold.readSession(settledRaw,{...options,restore:cold.D.restoreDistillery}).game.core.month,177);
  api.setRecall(recall);
  const listed=D.listBottles(game,id), listedRecall=api.getRecall();
  assert.equal(api.departmentOfferQuoteCandidate(listed,id),listed);
  assert.equal(api.getRecall(),listedRecall);
  const listedNext=D.acceptShopDelivery(api.departmentOfferCandidate(listed,id),id,5,'department',offer.id);
  assert.equal(listedNext.operations.length,listed.operations.length+1);
});

test('recovery prioritizes retry and staff copy distinguishes hiring from store experience',()=>{
  const slice=(a,b)=>bundle.slice(bundle.indexOf(a),bundle.indexOf(b,bundle.indexOf(a)));
  const recovery=slice('function recoveryAccess()','function recordSaveError(');
  const nodes=new Map(), $2=id=>{if(!nodes.has(id))nodes.set(id,{hidden:false,open:false});return nodes.get(id);};
  const run=new Function('$2','game','lastSavedText','legacyRecord','debugEnabled','isCurrentSession',
    'protectedRecordExports','vaultPanels','modal',recovery+';recoveryAccess();');
  run($2,{},'valid',null,false,s=>s==='valid',()=>{},()=>{},null);
  assert.equal($2('retry-save').hidden,false);
  assert.equal($2('recovery-new').hidden,true);
  run($2,null,null,null,false,()=>false,()=>{},()=>{},null);
  assert.equal($2('recovery-new').hidden,false);
  assert.equal($2('retry-save').hidden,true);
  const copy=slice('function autoSupplyControls(','  let stateLabel = "";');
  assert.ok(copy.indexOf('if (!autoSupplyStaffHired(game))') < copy.indexOf('if (!source)'));
  assert.ok(copy.includes('この店への'));
});

test('accepted national and overseas contracts set a replayable cooldown; rumor and pending offer alone do not', async()=>{
  const api=await load(), cold=await load(), {D}=api;
  const settings={enabled:true, restore:D.restoreDistillery,
    monthMs:api.PARALLEL_PARAMETERS2.monthMs,stepMs:api.PARALLEL_PARAMETERS2.distillStepMs};
  const read = name => api.readSession(api.fixtures[name], settings);
  const cycle = (name, office, stage, gap) => {
    const saved=read(name);
    api.setRecall(saved.recallRecord);
    const initial=D.enableImmediateDepartment(saved.game);
    const invitation=initial.regionalPartners.offers.find(o=>o.partnerId===office && o.status==='pending');
    assert.equal(api.departmentTradeStage(initial),stage-1);
    assert.equal(api.departmentOfferGapForStage(api.departmentTradeStage(initial)),stage===5?6:12);
    assert.ok(invitation);
    assert.equal(initial.department.offerGap, undefined);
    const renewed=D.acceptRegionalOffer(initial,office,invitation.id);
    assert.equal(renewed.department.offerGap,gap);
    assert.deepEqual(Array.from(renewed.operations.slice(-2),op=>op.key),
      ['enable-department-offer-gap','regional-accept']);
    assert.equal(api.departmentTradeStage(renewed),stage);
    const during=D.tickDistillery(renewed);
    assert.equal(during.department.offerGap,gap);
    assert.equal(during.operations.filter(o=>o.key==='enable-department-offer-gap').length,1);
    const restored=cold.D.restoreDistillery(D.serializeDistillery(during));
    assert.equal(JSON.stringify(restored),JSON.stringify(during));
    assert.deepEqual(JSON.parse(D.serializeDistillery(initial)).operations,
      JSON.parse(D.serializeDistillery(during)).operations.slice(0,initial.operations.length));
  };
  cycle('founding-national','national-specialist-desk',5,12);
  cycle('founding-overseas','overseas-import-desk',6,24);
});

test('a contract expansion extends the original department deadline and retains open work', async()=>{
  const api=await load();
  const oldOffer={shopId:'department',id:1,month:100};
  const oldReservation={shopId:'department',id:2,pendingDelivery:{count:5}};
  const state={core:{month:102},department:{offerGap:6,nextOfferMonth:106,interests:[oldReservation]},
    shop:{offer:oldOffer,nextOfferMonth:109,declinedUntil:{bar:121}},
    labConnection:{town:{events:[{type:'rumor',to:'world'}]}},
    localDistribution:{offers:[{storeId:'w-port',status:'pending'},{storeId:'j-old',status:'accepted'}]},
    regionalPartners:{contracts:[{partnerId:'trial-region-desk'}]}};
  assert.equal(api.departmentTradeStage(state),5);
  api.extendDepartmentOfferGap(state,api.departmentTradeStage(state));
  assert.equal(state.department.nextOfferMonth,112);
  state.localDistribution.offers[0].status='accepted';
  api.extendDepartmentOfferGap(state,api.departmentTradeStage(state));
  assert.equal(state.department.nextOfferMonth,124);
  assert.equal(state.department.offerGap,24);
  assert.equal(state.shop.offer,oldOffer);
  assert.equal(state.department.interests[0],oldReservation);
  assert.equal(state.shop.nextOfferMonth,109);
  assert.equal(state.shop.declinedUntil.bar,121);
});

test('an eligible release has identical department rules at each deadline except for the gap', async()=>{
  const api=await load(), seed=branchAtOffer(api);
  for (const gap of [6,12,24]) {
    const initial=api.D.enableImmediateDepartment(seed.game);
    initial.shop.offer=null;
    initial.shop.pendingOffers=[];
    initial.shop.nextOfferMonth=initial.core.month;
    initial.department.seenSources=[];
    initial.department.offerGap=gap;
    initial.department.nextOfferMonth=initial.core.month+1;
    api.maybeDepartmentOffer(initial,api.departmentStore);
    assert.equal(initial.shop.offer,null);
    initial.department.nextOfferMonth=initial.core.month;
    api.maybeDepartmentOffer(initial,api.departmentStore);
    assert.equal(initial.shop.offer?.shopId,'department');
    assert.equal(initial.shop.offer.selectionMode,'brand');
    assert.equal(initial.department.nextOfferMonth,initial.core.month+gap);
    assert.equal(initial.shop.nextOfferMonth,initial.core.month);
    const listed=api.D.shopOfferQuote(api.departmentOfferQuoteCandidate(initial,seed.id),seed.id,'department');
    assert.ok(listed.ok);
    assert.deepEqual(Array.from(listed.quantities),[5]);
  }
});

test('one debug month can save the applicable rule boundaries and replay the complete step', async () => {
  const api = await load(), {D} = api;
  const saved = api.readSession(api.fixtures['founding-overseas-sale'], {
    enabled:true, restore:D.restoreDistillery,
    monthMs:api.PARALLEL_PARAMETERS2.monthMs, stepMs:api.PARALLEL_PARAMETERS2.distillStepMs
  });
  api.setRecall(saved.recallRecord);
  const initial = D.enableImmediateDepartment(saved.game);
  assert.equal(api.debugSkipBarrier(initial, D), null);
  const {advanced, next} = api.debugSkipMonth(initial, D);
  assert.equal(advanced, true);
  assert.equal(next.core.month, initial.core.month + 1);
  assert.equal(next.department.offerGap, 24);
  assert.deepEqual(Array.from(next.operations.slice(-4), op => op.key),
    ['enable-shop-profiles','enable-area-store-prices','enable-department-offer-gap','month']);
  assert.equal(JSON.stringify(D.restoreDistillery(D.serializeDistillery(next))), JSON.stringify(next));
});
