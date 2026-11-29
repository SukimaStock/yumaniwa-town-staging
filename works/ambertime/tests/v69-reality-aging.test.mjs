import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';

const root = new URL('../', import.meta.url);
const context = vm.createContext({structuredClone, Event, console, setTimeout, clearTimeout,
  document:{documentElement:{dataset:{}},dispatchEvent(){}}});
vm.runInContext('globalThis.window=globalThis', context);
vm.runInContext(await readFile(new URL('v69/preview-cases-a.js', root),'utf8'), context);
const source=await readFile(new URL('v69/game.js',root),'utf8');
const boundary='var caskSlots = [null, null, null, null];';
assert.ok(source.includes(boundary));
await vm.runInContext(source.replace(boundary,`
  globalThis.api={
    D:partner_orders_exports, events:automaticEvents, income:shelfIncomeUnitPrice,
    cask:codeaCask, bottle:codeaBottle, wholesale:regionalDeliveryQuote,
    fresh:()=>enableBottlingScope(enableAutoSupply(enableBottlingAssignment(newWorldNetworkDistillery(42)))),
    fixture:name=>readSession(amberTimePreviewCasesA[name],{enabled:true,restore:restoreDistillery4,
      monthMs:PARALLEL_PARAMETERS2.monthMs,stepMs:PARALLEL_PARAMETERS2.distillStepMs}).game
  };return;
  ${boundary}`),context);
const {D,events,income,cask,bottle,wholesale,fresh,fixture}=context.api;

function advance(s) {
  while(s.decisions.length) {
    const decision=s.decisions[0];
    const option=decision.pending.options.find(o=>o.id==='wait') ?? decision.pending.options.find(o=>o.id==='last');
    s=D.chooseDistillery(s,decision.caskId,option.id);
  }
  return D.tickDistillery(s);
}
function brew(s,malt,ferment,start,end) {
  s=D.selectFlavorCards(s,{malt,ferment});
  s=D.startRangeDistillation(s);
  while(s.still.distillation.progress<start)s=D.distillStep(s);
  s=D.beginCollection(s);
  while(s.still.distillation.progress<end)s=D.distillStep(s);
  return D.stopDistillation(s);
}
for(const [malt,ferment,start,end] of [['plain','short',12,32],['peat','long',60,85]]) {
  test(malt+' extraction keeps flavour and RNG; partial bottlings freeze their actual age',()=>{
    const legacy=brew(fresh(),malt,ferment,start,end);
    let s=brew(D.enableRealityAging(fresh()),malt,ferment,start,end);
    assert.equal(s.core.spirit.litres,34);
    assert.deepEqual(s.core.spirit.flavor,legacy.core.spirit.flavor);
    assert.equal(s.core.rngState,legacy.core.rngState);
    let control=D.fillBarrel(legacy,'refill');
    s=D.fillBarrel(s,'refill');
    const id=s.core.casks[0].id;
    let milestones=0;
    for(let month=0;month<=36;month++) {
      if(month>=35) {
        const brand=month===35?{}:{brandId:1};
        s=D.bottleBranded(s,id,brand,2);
        control=D.bottleBranded(control,id,brand,2);
        const latest=s.core.products.at(-1), old=control.core.products.at(-1);
        assert.equal(latest.age,month);
        assert.ok(Math.abs(latest.price-old.price*(month===36?1.05:1))<.011);
        assert.equal(income(s,latest.id,'retail'),latest.price);
      }
      const before=s;
      s=advance(s);control=advance(control);
      assert.equal(s.core.month,before.core.month+1);
      milestones+=events(before,s).filter(e=>e.id==='first-three-years').length;
    }
    assert.equal(milestones,1);
    assert.deepEqual(Array.from(s.core.products,p=>p.age),[35,36]);
    const raw=D.serializeDistillery(s);
    assert.equal(D.serializeDistillery(D.restoreDistillery(raw)),raw);
  });
}
test('old established inventory keeps cash, taste, prices and existing wholesale quotes on opt-in',()=>{
  const old=fixture('overseas-27-3-60'), s=D.enableRealityAging(old);
  assert.equal(JSON.stringify(s.core),JSON.stringify(old.core));
  assert.equal(JSON.stringify(s.releases),JSON.stringify(old.releases));
  for(const p of old.core.products) {
    for(const shop of ['retail','town-liquor','w-sea']) assert.equal(income(s,p.id,shop),income(old,p.id,shop));
    assert.equal(wholesale(s,p.id,'overseas-import-desk').unitPrice,wholesale(old,p.id,'overseas-import-desk').unitPrice);
  }
  const raw=D.serializeDistillery(s);
  assert.equal(D.serializeDistillery(D.restoreDistillery(raw)),raw);
});
test('hired distiller repeats a recorded recipe with 34 litres',()=>{
  let s=D.enableRealityAging(fixture('pair-origin'));
  s=D.reserveUsual(D.hireStaff(s),'once');
  if(!D.canBeginUsual(s).ok)s=advance(s);
  s=D.beginUsual(s);
  for(let i=0;i<115 && s.still.phase==='distilling';i++)s=D.distillStep(s);
  const c=s.core.casks.at(-1);
  assert.equal(c.initialLitres,34);
  assert.deepEqual([c.flavor.choice.malt,c.flavor.choice.ferment,c.flavor.choice.start,c.flavor.choice.end],['peat','short',25/99,40/99]);
  const raw=D.serializeDistillery(s);
  assert.equal(D.serializeDistillery(D.restoreDistillery(raw)),raw);
});
function pixels(svg) {
  return new Map(Array.from(svg.matchAll(/<rect x="(\d+)" y="(\d+)" width="1" height="1" fill="(#[\da-f]+)"\/>/gi),m=>[m[1]+','+m[2],m[3]]));
}
test('mature caps recolor existing native cap pixels only across all bottle silhouettes',()=>{
  for(const shape of ['standard','square','tall','fancy'])for(const label of ['cream','dark']) {
    const art=ageMonths=>bottle(shape,{label,ageMonths,priceTier:'standard'});
    const young=pixels(art(35)),old=pixels(art(36));
    assert.ok(young.size>25);
    assert.deepEqual([...old.keys()],[...young.keys()]);
    const changed=[...young].filter(([k,v])=>old.get(k)!==v);
    assert.ok(changed.length);
    assert.ok(changed.every(([k])=>{const y=Number(k.split(',')[1]);return y>=1&&y<=(shape==='tall'?2:1);}));
    assert.equal(art(36),art(95));
  }
});
test('the cask center label changes at 36 months without adding opaque pixels',()=>{
  for(const type of ['refill','bourbon','first']) {
    const old=pixels(cask(type,35)), mature=pixels(cask(type,36));
    assert.ok(old.size>70);
    assert.deepEqual([...old.keys()],[...mature.keys()]);
    for(const key of ['6,7','7,7'])assert.notEqual(mature.get(key),old.get(key));
    assert.equal(mature.get('6,7'),mature.get('7,7'));
    assert.equal(old.get('3,14'),mature.get('3,14'));
    assert.equal(old.get('3,3'),mature.get('3,3'));
  }
});
test('the crate-only truck keeps its three original paths and paint',()=>{
  const truck=source.match(/<g class="map-truck"[^>]+>(.*?)<\/g>/)?.[1];
  assert.equal(truck,'<path fill="#715748" d="M0 0h4v3H0z"/><path fill="#e7c899" d="M4 1h2v2H4z"/><path fill="#353542" d="M1 3h1v1H1zM4 3h1v1H4z"/>');
});
