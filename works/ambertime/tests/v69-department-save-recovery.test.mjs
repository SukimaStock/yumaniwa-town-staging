import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';

const bundle = await readFile(new URL('../v69/game.js', import.meta.url), 'utf8');
const fixtures = await readFile(new URL('../v69/preview-cases-a.js', import.meta.url), 'utf8');
const stop = 'var caskSlots = [null, null, null, null];';
const quoteStart = 'function departmentOfferCandidate(s, productId)';
const quoteEnd = 'function departmentOfferInventory(offer)';

async function load() {
  const c = vm.createContext({structuredClone, Event, console, setTimeout, clearTimeout,
    document: {documentElement:{dataset:{}}, dispatchEvent(){}}});
  vm.runInContext('globalThis.window = globalThis', c);
  vm.runInContext(fixtures + ';globalThis.saved = JSON.parse(amberTimePreviewCasesA["pair-origin"]);', c);
  vm.runInContext('const amberTimePreviewCasesB = {};', c);
  const start = bundle.indexOf(quoteStart), end = bundle.indexOf(quoteEnd, start);
  assert.ok(start >= 0 && end > start && bundle.includes(stop));
  await vm.runInContext(bundle.replace(stop, bundle.slice(start,end) + `
    shopName = id => SHOPS4.find(row => row.id === id)?.name ?? id;
    globalThis.api = { D, apply4, newDistillery5, emptyReplayContext, readSession, serializeSession,
      initializeHistoryRecord, initializeRecall, migrateRecentLedger, initializeCaskSlots,
      advanceRecentLedger, advanceHistoryRecord, advanceRecall, PARALLEL_PARAMETERS2,
      reconcileCaskSlots, setRecall:r=>pendingRecall=r, getRecall:()=>pendingRecall,
      departmentOfferCandidate, departmentOfferQuoteCandidate, saved };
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
