import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';

const root = new URL('../v69/',import.meta.url);
const [bundle, a, b] = await Promise.all(['game.js','preview-cases-a.js','preview-cases-b.js'].map(
  name => readFile(new URL(name,root),'utf8')));
const cut = 'var caskSlots = [null, null, null, null];';
assert.ok(bundle.includes(cut));

async function launch() {
  const ctx = vm.createContext({structuredClone,Event,console,setTimeout,clearTimeout,
    document:{documentElement:{dataset:{}},dispatchEvent(){}}});
  vm.runInContext('globalThis.window=globalThis;'+a+b,ctx);
  await vm.runInContext(bundle.replace(cut,`
    generationName = String;
    shopName = id => SHOPS4.find(x=>x.id===id)?.name ?? id;
    globalThis.tools={
      read(id){return readSession(amberTimePreviewCasesA[id] || amberTimePreviewCasesB[id],
        {enabled:true,restore:D.restoreDistillery,monthMs:PARALLEL_PARAMETERS2.monthMs,stepMs:PARALLEL_PARAMETERS2.distillStepMs});},
      edition(s,id){return s.recallRecord.completed.find(e=>e.generation===id) || prepareRecall(s.recallRecord,s.game);},
      build:buildBRecallViews, timeline:verifiedTimeline, keepsake:generationKeepsake
    };return;
    ${cut}`),ctx);
  return ctx.tools;
}

const roles = film => Array.from(film,row=>row.role);
const elapsed = film => film.reduce((sum,row)=>sum+1.6*(row.holdMs+row.beats.reduce((n,b)=>n+b.durationMs,0)),0);

test('real v8 current review combines home, shops and wholesale, advances in order and preserves all source bytes',async () => {
  const api = await launch();
  const s = api.read('national-handover'), edition = api.edition(s,1);
  const before = JSON.stringify(s), film = api.build(edition,s.game,s.historyRecord);
  const tags = roles(film);
  for (const tag of ['first-fill','first-bottle','home-shelf','home-sale','new-shop','shop-shelf','regional-delivery',
    'visit','aging','fills-total','bottles-total','sales-total','last-cask','tenure']) assert.ok(tags.includes(tag),tag);
  assert.ok(film.length >= 18);
  assert.ok(elapsed(film)>=60000 && elapsed(film)<=125000);
  for (let i=1;i<film.length;i++) {
    assert.ok(film[i].beats[0].month >= film[i-1].beats[0].month);
    if (film[i].beats[0].month===film[i-1].beats[0].month)
      assert.ok(film[i].evidence[0].operationIndex>=film[i-1].evidence[0].operationIndex);
  }
  const datum = role => film.find(x=>x.role===role);
  assert.equal(datum('last-cask').beats[0].caskId,s.game.generations.active.lastCaskId);
  assert.match(datum('fills-total').sentence,/7個/);
  assert.match(datum('bottles-total').sentence,/251本/);
  assert.match(datum('sales-total').sentence,/242本/);
  assert.ok(datum('home-shelf').beats[0].bottleShape);
  assert.deepEqual(new Set(film.filter(x=>x.role==='regional-delivery').map(x=>x.evidence[0].receiptId)).size,2);
  assert.equal(JSON.stringify(s),before);
});

test('handover presentation is identical to a later ledger replay, including same-month ownership',async () => {
  const api = await launch();
  const now = api.read('national-handover'), later = api.read('national-successor');
  const initial = api.build(api.edition(now,1),now.game,now.historyRecord);
  assert.equal(JSON.stringify(api.build(api.edition(later,1),later.game,later.historyRecord)),JSON.stringify(initial));
  const mixed = api.read('founding-third-review');
  const first = api.edition(mixed,1), second = api.edition(mixed,2);
  const early = api.timeline(mixed.game,first.boundary.operationIndex);
  assert.equal(early,api.timeline(mixed.game,second.boundary.operationIndex),'increasing boundaries reuse one full career index');
  const next = api.build(second,mixed.game,mixed.historyRecord);
  assert.ok(next.some(x=>x.role==='inherit'));
  for (const row of next) assert.ok(row.evidence[0].operationIndex>first.boundary.operationIndex);
  for (const [edition, film, start] of [[first,api.build(first,mixed.game,mixed.historyRecord),-1],
                                         [second,next,first.boundary.operationIndex]]) {
    const release = mixed.game.releases.find(r => {
      const index = early.releaseOperations.get(r.id);
      return index > start && index < edition.boundary.operationIndex;
    });
    const brand = mixed.game.brands.find(b => b.id === release.brandId);
    assert.ok(film.every(view => view.role !== 'quiet-return' && view.beats.every(beat => !beat.bottle)));
    const {portrait} = api.keepsake(mixed.game,mixed.historyRecord,edition.generation);
    assert.equal(portrait.brand.name, brand.name);
    assert.equal(portrait.brand.label, brand.label);
    assert.equal(portrait.brand.bottle, brand.bottle);
    assert.deepEqual(portrait.release.profile, release.profile);
    assert.equal(portrait.release.age, release.age);
  }
  const before = JSON.stringify(api.build(first,mixed.game,mixed.historyRecord));
  assert.equal(JSON.stringify(api.build(first,mixed.game,mixed.historyRecord)),before);
});

test('sparse legacy evidence never borrows a box or brand from another generation',async () => {
  const api = await launch(), {game,historyRecord} = api.read('national-successor');
  const first = api.keepsake(game,historyRecord,1);
  assert.ok(first.portrait.release);
  const missingProfile = {...game, releases:game.releases.map((r,i) => i ? r : {...r,profile:null})};
  const legacy = api.keepsake(missingProfile,historyRecord,1);
  assert.equal(legacy.portrait.brand.id,first.portrait.brand.id);
  assert.equal(legacy.portrait.release,undefined);
  assert.equal(api.keepsake(game,historyRecord,2).portrait.art,'quiet');
  const missingLog = api.keepsake({...game, operations:[]},historyRecord,1);
  assert.equal(missingLog.portrait.release,undefined);
});

// Isolate the projection for styles with no shipped formal save. These are
// selection tests over explicit evidence, not model or storage round trips.
const regionNodes = [{id:'town',name:'町',level:'町'},{id:'near',name:'地方',level:'周辺地域'},
  {id:'national',name:'全国',level:'全国'},{id:'abroad',name:'海外',level:'海外'}];
const editor = (...args) => roles(project(...args));
function project(ops, events=[], additions={}, releaseOperations=new Map()) {
  const from = bundle.indexOf('function buildBRecallViews('), to = bundle.indexOf('function recallStepIndex',from);
  const months = ops.map((_,n)=>n);
  const timeline = {months,releaseOperations,handovers:new Map(),fillByIndex:new Map(),shelfPlacements:new Set(),
    monthTicks:new Map(ops.map((o,i)=>[i,i]).filter(([i])=>ops[i].key==='month')),returns:new Set()};
  const ctx = vm.createContext({verifiedTimeline:()=>timeline,shopName:id=>id,sceneViews:()=>[],monthLabel:String,
    tradingPartner:id=>id==='desk'?{shortName:'河岸酒販'}:null,
    NODES3:regionNodes,level:new Map(regionNodes.map(n=>[n.id,n.level])),generationNewStores:()=>[],console});
  const build = vm.runInContext(bundle.slice(from,to)+';buildBRecallViews',ctx);
  const era = {id:1,startedMonth:0,phase:'review',lastStatus:'unfinished'};
  const state = {operations:ops, generations:{active:era,completed:[]},...additions};
  const history = {events:events.map(e=>({generationNumber:1,...e})),generations:[]};
  const edition = {generation:1,startMonth:0,boundary:{month:months.at(-1),operationIndex:ops.length},scenes:[]};
  return build(edition,state,history);
}
const op=(key,value=null)=>({key,value});
const event=(kind,i,props={})=>({kind,id:kind+i,month:i,operationIndex:i,...props});

test('different histories retain their own styles while absent records do not create achievements',()=>{
  const shop = editor([op('local-shelf',{shopId:'a',count:1}),op('local-shelf',{shopId:'a',count:2}),
    op('local-shelf',{shopId:'a',count:4})]);
  assert.ok(shop.includes('familiar-shop')); assert.ok(!shop.includes('regional-delivery'));
  const returns = editor([op('local-shelf',{shopId:'a',count:-2})]);
  assert.ok(!returns.includes('shop-shelf'));
  const wholesale = editor([op('regional-deliver',{partnerId:'desk',receipt:{id:'r',regionId:'trial-region',partnerId:'desk',month:0,count:2}})]);
  assert.ok(wholesale.includes('regional-delivery')); assert.ok(!wholesale.includes('home-sale'));
  const home = editor([op('month'),op('month')],[],{labConnection:{town:{shipments:[{id:'retail:1:7',count:1,month:1}]}}});
  assert.ok(home.includes('home-sale')); assert.ok(!home.includes('shop-shelf'));
  const aged = n=>editor([op('month'),op('bottle-branded')],[event('bottling',1,{age:n,count:2})]);
  assert.ok(aged(60).includes('aging')); assert.ok(!aged(3).includes('aging'));
  const manual = editor([op('start'),op('start'),op('start')]);
  assert.ok(manual.includes('lever')); assert.ok(!manual.includes('usual-fill'));
  const staff = editor([op('staff-hire'),op('bottling-staff-hire'),op('hire-auto-supply-staff'),op('complete-usual')]);
  for(const role of ['distill-hire','bottling-hire','supply-hire','usual-fill']) assert.ok(staff.includes(role));
  const funds = editor([op('choose',{key:'review-funds'}),op('month')]);
  assert.ok(!funds.includes('after-funds')); assert.ok(!funds.includes('last-cask')); assert.ok(!funds.includes('sales-total'));
  assert.ok(editor([op('choose',{key:'review-funds'}),op('start')]).includes('after-funds'));
});

test('tenure uses years and remaining months, while aging retains its own units',()=>{
  for (const [months,text] of [[8,'8か月'],[13,'1年1か月'],[359,'29年11か月'],[360,'30年']]) {
    const film = project(Array.from({length:months+1},()=>op('month')),[event('bottling',1,{age:30})]);
    assert.equal(film.find(s=>s.role==='tenure').sentence,'この蒸留所で'+text+'過ごした。');
    assert.equal(film.find(s=>s.role==='aging').sentence,'30か月寝かせた原酒。');
  }
});

test('first and most distant arrivals survive later, nearer arrivals and equal distances',()=>{
  const filmFor = ids=>project(ids.map(()=>op('month')),ids.map((regionId,i)=>event('region-reached',i,{regionId})));
  assert.deepEqual(Array.from(filmFor(['town','abroad','near','national']).filter(s=>s.role==='region'),s=>s.beats[0].month),[0,1]);
  assert.equal(filmFor(['national','near','national']).filter(s=>s.role==='region').length,1);
});

test('completed operations select the work caption, including late manual work in a mixed career',()=>{
  const store = {shop:{relations:[{shopId:'town-liquor',name:'井上酒店'}]}};
  const options = {shopId:'town-liquor',count:1};
  const shelf = autoSupply=>op('store-assign',{...options,autoSupply});
  const delegated = project([shelf(true),shelf(true),shelf(true)],[],store);
  const text = (film,role)=>film.find(s=>s.role===role).sentence;
  assert.equal(text(delegated,'familiar-shop'),'井上酒店にお酒が届いた。');
  const mixed = project([shelf(false),shelf(false),shelf(true),shelf(false),shelf(true)],[],store);
  assert.equal(text(mixed,'familiar-shop'),'また井上酒店に届けた。');
  assert.equal(mixed.find(s=>s.role==='familiar-shop').beats[0].month,3);
  assert.equal(text(project([shelf(false),shelf(false),shelf(false)]),'familiar-shop'),'また同じお店に届けた。');
  assert.equal(text(project(Array.from({length:3},()=>op('complete-usual'))),'lever'),'今日も仕込みが終わった。');
  const bottled = [0,1,2].map(i=>event('bottling',i,{releaseId:i+1}));
  const indices = new Map([[1,0],[2,1],[3,2]]);
  assert.equal(text(project([op('bottle'),op('month'),op('bottle')],bottled,{},indices),'ordinary-bottling'),'ビンが棚に並んだ。');
  assert.equal(text(project([op('bottle'),op('month'),op('bottle'),op('bottle')],
    [...bottled,event('bottling',3,{releaseId:4})],{},new Map([...indices,[4,3]])),'ordinary-bottling'),'ビンを一本ずつ並べた。');
});

test('recurring wholesale uses the evidenced partner and the actor of that shipment',()=>{
  const shipment = (month,partnerId,autoSupply)=>op('regional-deliver',{partnerId,autoSupply,
    receipt:{id:'r'+month,regionId:'trial-region',partnerId,month,count:2}});
  const recurring = ops=>project(ops).find(s=>s.role==='regular-wholesale');
  const manual = recurring([shipment(0,'desk',false),shipment(1,'desk',false),
    shipment(2,'desk',false),shipment(3,'other',true)]);
  assert.equal(manual.sentence,'また河岸酒販に届けた。');
  assert.equal(manual.beats[0].storeExteriorId,'desk');
  const delegated = recurring([0,1,2].map(i=>shipment(i,'desk',true)));
  assert.equal(delegated.sentence,'河岸酒販にお酒が届いた。');
  assert.equal(recurring(['a','b','c'].map((id,i)=>shipment(i,id,false))).sentence,'またお酒を届けた。');
});
