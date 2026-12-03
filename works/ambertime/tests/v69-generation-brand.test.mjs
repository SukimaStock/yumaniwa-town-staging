import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const root = new URL('../v69/', import.meta.url);
function model() {
  const c = vm.createContext({structuredClone, Event, console, setTimeout, clearTimeout,
    document:{documentElement:{dataset:{}}, dispatchEvent(){}}});
  vm.runInContext('globalThis.window=globalThis',c);
  for (const source of ['preview-cases-a.js','preview-cases-b.js']) vm.runInContext(readFileSync(new URL(source, root),'utf8'), c);
  const bundle = readFileSync(new URL('game.js',root),'utf8');
  const stop = 'var caskSlots = [null, null, null, null];';
  assert(bundle.includes(stop));
  vm.runInContext(bundle.replace(stop,`
    globalThis.brandTest = {D:partner_orders_exports, active:activeGenerationBrand, read: name =>
      readSession(amberTimePreviewCasesB[name] ?? amberTimePreviewCasesA[name], {enabled:true,restore:restoreDistillery4,
        monthMs:PARALLEL_PARAMETERS2.monthMs,stepMs:PARALLEL_PARAMETERS2.distillStepMs}).game};
    return;`), c);
  return c.brandTest;
}
const newBrand = {name:'川辺',bottle:'square',label:'dark'};

test('successor chooses during the first actual release, keeps its source and cannot change again',()=>{
  const {D,active,read}=model();
  const base=read('national-successor');
  assert.equal(active(base),null);
  const old=JSON.stringify(base);
  const c=base.core.casks[0];
  const inherited=D.bottleBranded(base,c.id,{brandId:1},2);
  assert.equal(active(inherited).id,1);
  const next=D.bottleBranded(base,c.id,newBrand,2);
  assert.equal(JSON.stringify(base),old);
  const r=next.releases.at(-1);
  assert.equal(r.brandId,2);
  assert.equal(r.batchId,c.batchId);
  assert.equal(r.caskId,c.id);
  assert.equal(active(next).name,newBrand.name);
  assert.equal(JSON.stringify(next.releases.slice(0,-1)),JSON.stringify(base.releases));
  assert.throws(()=>D.bottleBranded(next,c.id,{brandId:1},1));
  assert.throws(()=>D.bottleBranded(next,c.id,newBrand,1));
  assert.equal(D.bottleBranded(next,c.id,{brandId:2},1).brands.length,2);
  assert.equal(D.serializeDistillery(next),JSON.stringify(next));
});

test('month replay keeps old automatic releases and records a first actual hold only once',()=>{
  const {D,active,read}=model();
  let base=read('national-successor');
  if (!base.staffProgression.bottling.hired) base=D.hireBottlingStaff(base);
  const id=base.core.casks[0].id;
  base=D.reserveBottling(base,id,{mode:'stock',threshold:999,count:2});
  const previous=D.tickDistillery(base,base.core.month,{holdForBrand:false});
  assert.equal(previous.releases.length,base.releases.length+1);
  assert.equal(active(previous).id,1);
  assert.equal(previous.operations.at(-1).value.holdForBrand,undefined);
  assert.equal(D.serializeDistillery(previous),JSON.stringify(previous));

  const pending=D.tickDistillery(base,base.core.month);
  assert.equal(pending.core.month,base.core.month+1);
  assert.equal(active(pending),null);
  assert.equal(pending.releases.length,base.releases.length);
  assert.equal(pending.operations.at(-1).value.holdForBrand,true);
  assert.equal(D.bottlingReservation(pending,id).status,'active');
  const stillPending=D.tickDistillery(pending,pending.core.month);
  assert.equal(stillPending.releases.length,pending.releases.length);
  assert.equal(stillPending.operations.filter(op=>op.value?.holdForBrand).length,1);
  assert.equal(D.serializeDistillery(stillPending),JSON.stringify(stillPending));
  const next=D.bottleBranded(stillPending,id,newBrand,2);
  const job=D.bottlingReservation(next,id);
  assert.equal(job.status,'active');
  assert.equal(job.brandId,2);
  assert.equal(job.lastError,null);
  const resumed=D.tickDistillery(next,next.core.month);
  assert.equal(resumed.releases.length,next.releases.length+1);
  assert.equal(resumed.releases.at(-1).brandId,2);
  assert.equal(D.serializeDistillery(resumed),JSON.stringify(resumed));
});

test('a same-month release belongs to the generation that bottled it, even when reviving identical art',()=>{
  const {active}=model();
  const a={id:1,name:'A',bottle:'round',label:'cream'}, b={...a,id:2,name:'B'};
  const state={brandIdentity:{version:1,configured:true},brands:[a,b],generations:{active:{id:4,startedMonth:900}},
    releases:[{brandId:2,bottledMonth:900}],operations:[{key:'bottle-counted-branded'},{key:'generation-handover'}]};
  assert.equal(active(state),null);
  state.releases.push({brandId:1,bottledMonth:900});
  state.operations.push({key:'bottle-counted-branded'});
  assert.equal(active(state),a);
  state.generations.active={id:5,startedMonth:1000};
  state.operations.push({key:'generation-handover'});
  assert.equal(active(state),null);
});
