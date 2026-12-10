import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const runtime = new URL('../v69/', import.meta.url);
const source = readFileSync(new URL('game.js',runtime),'utf8');
const fixtures = readFileSync(new URL('preview-cases-b.js',runtime),'utf8');
function load() {
  const context = vm.createContext({console, structuredClone, Event, setTimeout, clearTimeout, document:{documentElement:{dataset:{}},dispatchEvent(){}}});
  vm.runInContext('globalThis.window = globalThis;',context);
  vm.runInContext(readFileSync(new URL('preview-cases-a.js',runtime),'utf8'),context);
  vm.runInContext(fixtures,context);
  const hook = 'var caskSlots = [null, null, null, null];';
  assert.equal(source.split(hook).length,2);
  vm.runInContext(source.replace(hook,`globalThis.model={D:partner_orders_exports,createObservedModel,
    offerSourceShop, directOutletPrice, directOutletTerms, profiledDirectOffers, STORE_CANDIDATES,
    shelfIncomeUnitPrice, salePrices,
    read:(name='valley-successor')=>readSession(amberTimePreviewCasesB[name] ?? amberTimePreviewCasesA[name],{enabled:true,
      restore:restoreDistillery4,monthMs:PARALLEL_PARAMETERS2.monthMs,stepMs:PARALLEL_PARAMETERS2.distillStepMs}).game};return;`),context);
  return context.model;
}
const river = 'trial-region-desk';
test('historic transactions replay exactly; the first live wholesale trade shares its save with the boundary',()=>{
  const model=load(), {D}=model;
  const historical=model.read(), historicalText=D.serializeDistillery(historical);
  assert.equal(createHash('sha256').update(historicalText).digest('hex'),'1de4c6d5c8198f144434a89ea9110c2bea4c22bf6537563c020953c4e5dddc6e');
  const observed=[];
  const live=model.createObservedModel(D,t=>observed.push(t.operation.key));
  const quote=live.regionalDeliveryQuote(historical,33,river);
  const allocation={partnerId:river,productId:33,contractId:quote.contractId,allocationId:quote.nextAllocationId,count:5};
  assert.equal(D.regionalDeliveryQuote(historical,33,river).unitPrice,13.60);
  assert.equal(quote.unitPrice,12.80);
  assert.throws(()=>live.assignRegionalProduct(historical,{...allocation,count:1000}));
  assert.deepEqual(observed,[]);
  assert.equal(historicalText,D.serializeDistillery(historical));
  const assigned=live.assignRegionalProduct(historical,allocation);
  const nextQuote=live.regionalDeliveryQuote(assigned,33,river);
  const next=live.deliverRegionalProduct(assigned,{partnerId:river,productId:33,contractId:quote.contractId,
    allocationIds:[allocation.allocationId],deliveryId:nextQuote.nextDeliveryId,routeVersion:1});
  assert.deepEqual(observed,['enable-shop-profiles','regional-assign','regional-deliver']);
  assert.equal(next.core.cash-historical.core.cash,64);
  assert.equal(next.operations.at(-1).value.receipt.unitPrice,quote.unitPrice);
  assert.equal(JSON.stringify(next.operations.slice(0,historical.operations.length)),JSON.stringify(historical.operations));
  const text=D.serializeDistillery(next),cold=load().D;
  assert.equal(cold.serializeDistillery(cold.restoreDistillery(text)),text);
});
test('direct sales pay the shop rate and feed its actual audience; origin copy follows the receipt',()=>{
  const model=load(), {D}=model;
  let s=model.read();
  const offer=s.localDistribution.offers[0];
  assert.equal(model.offerSourceShop(s,offer),'河岸酒販');
  assert.equal(model.offerSourceShop(s,{...offer,receiptId:'shop:404404'}),null);
  const initialCount=s.shop.deliveries.length;
  s=D.enableShopProfiles(s);
  // Preserve all older shipments to the distributor's regional node.
  const old=s.labConnection.town.shipments.find(r=>r.id==='shop:45');
  assert.equal(old.to,'near-wide');
  for(let i=0;i<12 && !s.shop.deliveries.slice(initialCount).some(d=>d.shopId===offer.storeId);i++){
    if(s.trade.offer)s=D.declineOffer(s);
    s=D.tickDistillery(s,s.core.month,{fundsSales:true});
  }
  const sale=s.shop.deliveries.slice(initialCount).find(d=>d.shopId===offer.storeId);
  assert.ok(sale);
  assert.equal(sale.unitPrice,model.directOutletPrice(s,sale.productId,offer.storeId));
  const shipment=s.labConnection.town.shipments.find(r=>r.id==='shop:'+sale.id);
  assert.equal(shipment.count,sale.count);
  assert.equal(shipment.to,model.directOutletTerms[offer.storeId].audience);
  assert.equal(s.labConnection.town.shipments.find(r=>r.id===old.id).to,old.to);
  assert.equal(Object.keys(model.directOutletTerms).length,18);
  for(const shop of model.STORE_CANDIDATES) {
    const profile=model.directOutletTerms[shop.id];
    assert.ok(profile.rate>0 && profile.chance>0 && profile.volume>=1 && s.labConnection.town.nodes[profile.audience]);
  }
});
test('later introductions need new supply or real shop sales after the previous contract',()=>{
  const model=load();
  const state=model.read();
  const network=state.localDistribution;
  const first=network.offers[0];
  const originalMonth=state.core.month;
  first.decidedMonth=originalMonth;
  model.profiledDirectOffers(state,network);
  assert.equal(network.offers.length,1);
  state.core.month+=10;
  model.profiledDirectOffers(state,network);
  assert.equal(network.offers.length,1);
});

test('a direct store alone can earn the next connection through new shop receipts and a matching interest',()=>{
  const model=load(), state=model.read(), network=state.localDistribution;
  const first=network.offers[0];
  const release=state.releases.at(-1);
  first.decidedMonth=state.core.month;
  // Exercise the evidence selector separately; monthly sales and real receipt
  // creation are exercised in the integration test above.
  const offset=state.core.month;
  for(let i=1;i<=9;i++)state.shop.deliveries.push({
    id:500+i,shopId:first.storeId,productId:release.productId,releaseId:release.id,month:offset+i,count:3
  });
  state.core.month=offset+10;
  const events=state.labConnection.town.events;
  events.push({type:'arrival',id:'test-arrival',month:state.core.month,cohort:'shop:509:release:'+release.id,channel:'road'});
  events.push({type:'interest',id:'test-interest',sourceId:'test-arrival',month:state.core.month,mainReleaseId:release.id});
  model.profiledDirectOffers(state,network);
  const next=network.offers.at(-1);
  assert.equal(next.receiptId,'shop:509');
  assert.equal(next.eventId,'test-interest');
  assert.equal(next.officeId,first.officeId);
  assert.notEqual(next.storeId,first.storeId);
  model.profiledDirectOffers(state,network);
  assert.equal(network.offers.length,2);
});


test('all active outlet quotes use approved area additions with independent store rates',()=>{
  const model=load(), game=model.read();
  const expected={
    'r-shop':.85,'r-hill':1.05,'r-port':.95,'r-city':1.15,'r-valley':.90,'r-inn':1.20,
    'j-north':1.01,'j-coast':1.23,'j-west':.99,'j-urban':1.13,'j-old':1.19,'j-island':1.05,
    'w-port':1.27,'w-island':1.17,'w-sea':1.05,'w-inland':1.25,'w-hotel':1.35,'w-market':1.10
  };
  for (const [storeId, rate] of Object.entries(expected)) {
    const quoting={...game, localDistribution:{...game.localDistribution, offers:[{storeId,status:'accepted'}]}};
    const standard=model.salePrices(game,33).standard;
    assert.equal(model.shelfIncomeUnitPrice(quoting,33,storeId),Math.round(standard*rate*100)/100,storeId);
  }
});

for (const [fixture,store,productId] of [
  ['national-3-3-36','j-west',18], ['overseas-27-3-60','w-sea',18], ['founding-overseas-sale','w-inland',45]
]) test(fixture + ': new prices begin in one recorded month and replay with matching cash',()=>{
  const model=load(), {D}=model;
  const initial=D.enableShopProfiles(model.read(fixture));
  const original=D.serializeDistillery(initial);
  const quote=model.shelfIncomeUnitPrice(initial,productId,store);
  const transitions=[];
  const live=model.createObservedModel(D,t=>transitions.push(t.operation.key));
  assert.throws(()=>live.tickDistillery(initial,initial.core.month-1));
  assert.deepEqual(transitions,[]);
  let updated=initial, legacy=initial;
  const first=initial.shop.deliveries.length;
  for(let month=0;month<18;month++){
    if(updated.trade.offer) updated=live.declineOffer(updated);
    if(legacy.trade.offer) legacy=D.declineOffer(legacy);
    updated=live.tickDistillery(updated,updated.core.month,{fundsSales:true});
    legacy=D.tickDistillery(legacy,legacy.core.month,{fundsSales:true});
    if(updated.shop.deliveries.slice(first).some(d=>d.shopId===store)) break;
  }
  const current=updated.shop.deliveries.slice(first).filter(d=>d.shopId===store);
  const historical=legacy.shop.deliveries.slice(first).filter(d=>d.shopId===store);
  assert.ok(current.length);
  assert.equal(current.length,historical.length);
  assert.equal(current[0].count,historical[0].count);
  assert.equal(current[0].unitPrice,quote);
  assert.ok(quote>historical[0].unitPrice);
  const cents=n=>Math.round(n*100);
  assert.equal(cents(updated.core.cash-legacy.core.cash),cents(current[0].revenue-historical[0].revenue));
  assert.equal(transitions.filter(key=>key==='enable-area-store-prices').length,1);
  assert.equal(JSON.stringify(updated.operations.slice(0,initial.operations.length)),JSON.stringify(initial.operations));
  assert.equal(D.serializeDistillery(initial),original);
  const encoded=D.serializeDistillery(updated);
  assert.equal(D.serializeDistillery(D.restoreDistillery(encoded)),encoded);
});
