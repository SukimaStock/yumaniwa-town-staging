import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const app = new URL('../', import.meta.url);
const key = 'sukimastock.local-ambertime.main.v69';
const origin = 'https://sukimastock.github.io/yumaniwa-town-staging/works/ambertime/';

async function formalOffer() {
  let reducedMotion=true;
  const ctx = vm.createContext({structuredClone, Event, CustomEvent, console, performance,
    setTimeout:(...args)=>setTimeout(...args),clearTimeout:(...args)=>clearTimeout(...args),
    matchMedia:()=>({matches:reducedMotion,addEventListener(){}}), addEventListener(){},
    document:{documentElement:{dataset:{}}, dispatchEvent(){}}});
  vm.runInContext('globalThis.window=globalThis',ctx);
  vm.runInContext(await readFile(new URL('v69/preview-cases-a.js',app),'utf8'),ctx);
  const code = await readFile(new URL('v69/game.js',app),'utf8');
  const marker = 'var caskSlots = [null, null, null, null];';
  assert.ok(code.includes(marker));
  const shopNameInitializer=code.match(/^var shopName = .*$/m)?.[0];
  assert.ok(shopNameInitializer);
  await vm.runInContext(code.replace(marker,`
    {
    ${shopNameInitializer}
    const source = JSON.parse(amberTimePreviewCasesA['pair-origin']).game;
    let g = newDistillery5(source.seed), history, recall;
    const replay = emptyReplayContext();
    for (const op of source.operations) {
      const before = g;
      g = apply4(g,op,replay,g.operations.length);
      if (recall) {
        history = advanceHistoryRecord(before,g,history);
        recall = advanceRecall(before,g,recall);
      } else if (g.generations?.active?.id===1 && g.releases &&
          g.operations.every(o=>o.key.startsWith('enable-')||o.key==='adopt-placement')) {
        history = initializeHistoryRecord(g);
        recall = initializeRecall(g);
      }
      if (g.shop?.offer?.shopId==='department') break;
    }
    globalThis.fixture = {game:g, projects:departmentBoardProjects, quote:departmentBoardQuote,
      createMarketUI, model:partner_orders_exports, shops:availableMarketShops};
    globalThis.raw = serializeSession(g,{userPaused:true,elapsed:0,caskSlots:initializeCaskSlots(g),
      recentLedger:migrateRecentLedger(g,{replay:observer=>D.replayDistilleryOperations(g,observer)}),
      historyRecord:history,recallRecord:recall},{enabled:true,serialize:D.serializeDistillery,
      restore:D.restoreDistillery,monthMs:PARALLEL_PARAMETERS2.monthMs,stepMs:PARALLEL_PARAMETERS2.distillStepMs});
    return;
    }
    ${marker}`),ctx);
  return {raw:ctx.raw,...ctx.fixture,setReducedMotion:value=>{reducedMotion=value;}};
}

let boardFixture;
async function departmentBoard({geometry=false,reducedMotion=true,initial=null,deferSave=false}={}) {
  const fixture = await (boardFixture ??= formalOffer());
  let current = structuredClone(initial??fixture.game),pendingSave=null;
  const handlers = new Map();
  // Only the DOM is simulated; rendering, selection, quotes and operations use
  // the shipped v69 bundle and the existing replay-derived department offer.
  const root = {hidden:true,dataset:{},style:{setProperty(){}},scrollTop:0,innerHTML:'',
    contains:()=>true,querySelector:()=>null,querySelectorAll:()=>[],
    addEventListener:(type,fn,capture=false)=>handlers.set(type+(capture?':capture':''),fn)};
  const scene = {dataset:{viewport:JSON.stringify({scale:1,offsetX:0,offsetY:0})}};
  const doc = {hidden:false,activeElement:null,body:{append(){}},addEventListener(){},
    getElementById:id=>id==='market-board'?root:id==='scene-root'?scene:null};
  const motion=geometry?marketGeometry(root,doc):null;
  fixture.setReducedMotion(reducedMotion);
  const ui = fixture.createMarketUI({document:doc,model:fixture.model,state:()=>current,
    art:()=>'<svg></svg>',act:transaction=>{
      const next=transaction(current);
      if(deferSave)return new Promise(resolve=>{pendingSave=success=>{if(success)current=next;resolve(success);};});
      current=next;return true;
    },
    openProduct(){},openStockist(){},scopeForState:s=>({shops:fixture.shops(s),requestedStage:3,
      allowedStages:[1,2,3]})});
  const offer=fixture.game.shop.offer, release=fixture.game.releases.find(r=>r.id===offer.sourceReleaseId);
  ui.update({visible:true,sessionActive:true});
  return {ui,root,doc,motion,model:fixture.model,selectionId:offer.selectionId,productId:release.productId,
    read:()=>current,replace:s=>{current=s;},save:success=>{assert.ok(pendingSave);pendingSave(success);pendingSave=null;},
    click:dataset=>handlers.get('click')({target:{closest:()=>({dataset,disabled:false})}})};
}

function marketGeometry(root,doc) {
  const records=[],overlays=new Set(),props=new Map();
  const rect=(left,top,width,height)=>({left,top,width,height,right:left+width,bottom:top+height});
  const frame=rect(10,90,336,470),paneBox=rect(10,205,336,355),handBox=rect(120,130,24,32);
  const contains=(attribute,value)=>root.innerHTML.includes(attribute+'="'+value+'"');
  const animation=(node,frames,options)=>{
    let finish;
    const record={node,frames:structuredClone(frames),options:{...options},dataset:{...node.dataset},
      style:{...node.style},cancelled:false,done:false};
    const finished=new Promise(resolve=>{finish=()=>{record.done=true;resolve();};});
    record.finish=finish;records.push(record);
    return {finished,cancel(){record.cancelled=true;finish();}};
  };
  const element=(box,parent=null)=>{
    const node={dataset:{},style:{},className:'',innerHTML:'<svg></svg>',textContent:'',scrollLeft:0,scrollTop:0,
      getBoundingClientRect:()=>box,contains:()=>true,querySelector:()=>null,querySelectorAll:()=>[],
      closest:selector=>selector.includes('market-partners')?parent:null,
      setAttribute(){},removeAttribute(){},append:child=>overlays.add(child),remove:()=>overlays.delete(node)};
    node.classList={add:name=>{node.className+=' '+name;},contains:name=>node.className.split(' ').includes(name)};
    node.animate=(frames,options)=>animation(node,frames,options);
    return node;
  };
  const pane=element(paneBox),hand=element(handBox),handCount=element(rect(150,132,30,22));
  const handShelf=element(rect(105,120,230,70));
  const shops=new Map();
  for(const [id,top] of [['retail',215],['town-liquor',300],['department',390]]) {
    const shop=element(rect(20,top,316,80),pane),shelf=element(rect(175,top+10,155,60),pane);
    const stock=element(rect(205,top+10,95,60),pane),bottle=element(rect(220,top+15,24,32),pane);
    const count=element(rect(250,top+17,30,22),pane),icon=element(rect(34,top+10,24,28),pane);
    shop.dataset.marketShop=id;
    stock.querySelector=selector=>selector==='.market-count'?count:selector==='.market-bottle'?bottle:null;
    bottle.closest=count.closest=selector=>selector.includes('market-stock')?stock:selector.includes('market-partners')?pane:null;
    shop.querySelector=selector=>selector==='.market-store-icon'?icon:null;
    shops.set(id,{shop,shelf,stock,bottle,count,icon,target:element(shop.getBoundingClientRect(),pane)});
  }
  const department=shops.get('department');
  const reservation=element(department.stock.getBoundingClientRect(),pane);
  reservation.closest=selector=>selector.includes('market-stock-row')?department.stock:pane;
  const query=selector=>{
    let match;
    if((match=selector.match(/data-market-release="([^"]+)"/)))return !contains('data-market-release',match[1])?null:selector.includes('market-count')?handCount:hand;
    if((match=selector.match(/data-market-department="([^"]+)"/)))return contains('data-market-department',match[1])?reservation:null;
    if((match=selector.match(/data-department-receipt="([^"]+)"/)))return contains('data-department-receipt',match[1])?department.stock:null;
    if((match=selector.match(/data-market-(shop|place)="([^"]+)"/))) {
      const parts=shops.get(match[2]);
      if(!parts||!contains('data-market-'+match[1],match[2]))return null;
      return match[1]==='place'?parts.target:selector.includes('market-store-icon')?parts.icon:parts.shop;
    }
    return selector==='.market-partners'?pane:null;
  };
  const list=selector=>selector.includes('market-flight')||selector.includes('market-delta')?[...overlays]:
    selector==='[data-market-shop]'?[...shops.values()].filter(s=>contains('data-market-shop',s.shop.dataset.marketShop)).map(s=>s.shop):
    selector.includes('market-stock-list')?[handShelf,...[...shops.values()].map(s=>s.shelf)]:[];
  Object.assign(root,{querySelector:query,querySelectorAll:list,getBoundingClientRect:()=>frame,append:node=>overlays.add(node)});
  root.style.setProperty=(name,value)=>props.set(name,value);
  root.style.getPropertyValue=name=>props.get(name)??'';
  pane.querySelectorAll=list;
  const originalGet=doc.getElementById;
  doc.getElementById=id=>{
    if(id==='market-shelf-hand')return handShelf;
    for(const [shop,parts] of shops) {
      if(id==='market-shelf-'+shop&&contains('id',id))return parts.shelf;
      if(id.startsWith('market-stock-'+shop+'-')&&contains('id',id))return parts.stock;
    }
    return originalGet(id);
  };
  doc.createElement=()=>element(rect(0,0,24,32));
  doc.dispatchEvent=()=>{};
  return {records,overlays,handBox,department,finish:async()=>{
    for(let step=0;step<12;step++) {for(const record of records)if(!record.done)record.finish();await Promise.resolve();}
  }};
}

test('the visibly selected department bottle works automatically, after room return and after placing elsewhere',async()=>{
  const h=await departmentBoard(), initial=JSON.stringify(h.read());
  assert.equal(h.ui.diagnostics().selected,h.productId);
  assert.match(h.root.innerHTML,new RegExp('data-market-release="'+h.productId+'"[^>]*aria-pressed="true"'));
  await h.click({marketPlace:'department'});
  assert.equal(h.ui.diagnostics().editing?.department,true,'the gold-selected bottle must open confirmation');
  assert.ok(h.root.innerHTML.includes('data-market-confirm="department"'));
  await h.click({marketCancel:'department'});
  assert.equal(JSON.stringify(h.read()),initial,'opening and cancelling must not reserve bottles');

  await h.click({marketRelease:String(h.productId)});
  h.ui.update({visible:false,sessionActive:false});
  h.ui.update({visible:true,sessionActive:true});
  assert.equal(h.ui.diagnostics().selected,h.productId);
  await h.click({marketPlace:'department'});
  assert.equal(h.ui.diagnostics().editing?.department,true,'room return must preserve an actionable selection');
  assert.ok(h.root.innerHTML.includes('data-market-confirm="department"'));
  await h.click({marketCancel:'department'});

  await h.click({marketRelease:String(h.productId)});
  await h.click({marketPlace:'retail'});
  assert.equal(h.read().placement.retailByProduct[h.productId],1);
  assert.equal(h.ui.diagnostics().selected,h.productId);
  const placed=JSON.stringify(h.read());
  await h.click({marketPlace:'department'});
  assert.equal(h.ui.diagnostics().editing?.department,true,'ordinary placement must not invalidate selection');
  assert.ok(h.root.innerHTML.includes('data-market-confirm="department"'));
  await h.click({marketCancel:'department'});
  assert.equal(JSON.stringify(h.read()),placed);
});

test('correcting a department selection clears its warning and retains unrelated notices',async()=>{
  const h=await departmentBoard(), initial=structuredClone(h.read());
  const earlier=initial.releases.find(r=>r.productId!==h.productId);
  const wrong=structuredClone(initial);
  // Project a second available release only for the wrong-bottle UI guard.
  wrong.core.products.push({...wrong.core.products[0],id:earlier.productId,stock:8});
  h.replace(wrong);
  h.ui.update({visible:true,sessionActive:true});
  await h.click({marketRelease:String(earlier.productId)});
  await h.click({marketPlace:'department'});
  assert.equal(h.ui.diagnostics().editing,null);
  assert.match(h.root.innerHTML,/のビンを手元から選んでください/);
  h.replace(initial);
  await h.click({marketRelease:String(h.productId)});
  assert.equal(h.root.innerHTML.includes('のビンを手元から選んでください'),false);
  await h.click({marketPlace:'department'});
  assert.equal(h.ui.diagnostics().editing?.department,true);
  await h.click({marketCancel:'department'});

  const scarce=structuredClone(initial);
  scarce.core.products.find(p=>p.id===h.productId).stock=4;
  h.replace(scarce);
  h.ui.update({visible:true,sessionActive:true});
  await h.click({marketPlace:'department'});
  assert.equal(h.ui.diagnostics().editing,null,'fewer than five bottles must remain blocked');
  assert.match(h.root.innerHTML,/手元に5本必要/);
  const external='資金を残して停止しています。';
  h.ui.update({visible:true,sessionActive:true,notice:external});
  await h.click({marketRelease:String(h.productId)});
  assert.ok(h.root.innerHTML.includes(external),'bottle selection must retain an external notice');
});

test('department deposits move from hand to the reserved shelf only after a successful save',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  for(const success of [false,true]) {
    const h=await departmentBoard({geometry:true,reducedMotion:false,deferSave:true});
    t.after(()=>h.ui.reset());
    if(success) {
      const hand=h.model.storeMarketInventory(h.read(),h.productId).hand;
      h.replace(h.model.setMarketRetail(h.read(),{productId:h.productId,count:hand-5}));
      h.ui.update({visible:true,sessionActive:true});
    }
    const initial=JSON.stringify(h.read());
    await h.click({marketPlace:'department'});
    await h.click({marketCancel:'department'});
    assert.equal(h.motion.records.length,0,'backing out must not move a bottle');
    assert.equal(JSON.stringify(h.read()),initial);
    await h.click({marketPlace:'department'});
    const confirming=h.click({marketConfirm:'department'});
    assert.equal(h.motion.records.length,0,'an unresolved save must not move a bottle');
    assert.equal(JSON.stringify(h.read()),initial);
    h.save(success);
    // The UI runs in the bundle's VM realm; let its awaited save settle before
    // inspecting the motion, without completing any recorded animation.
    for(let step=0;step<8&&!h.motion.records.length;step++)await Promise.resolve();
    assert.equal(h.ui.presentingDispatch,success,'month progress is held only for the saved deposit motion');
    await h.motion.finish();
    await confirming;
    const flights=h.motion.records.filter(r=>r.node.className==='market-flight');
    if(!success) {
      assert.equal(flights.length,0,'a failed save must not present a deposit');
      assert.equal(JSON.stringify(h.read()),initial);
      continue;
    }
    assert.equal(h.read().department.interests.find(i=>i.selectionId===h.selectionId).pendingDelivery.count,5);
    assert.equal(h.model.storeMarketInventory(h.read(),h.productId).hand,0,
      'the captured hand origin must survive depositing the final five bottles');
    assert.equal(flights.length,1);
    assert.equal(flights[0].style.left,h.motion.handBox.left+'px');
    assert.equal(flights[0].style.top,h.motion.handBox.top+'px');
    const destination=h.motion.department.bottle.getBoundingClientRect();
    assert.equal(flights[0].frames.at(-1).transform,
      `translate(${destination.left-h.motion.handBox.left}px,${destination.top-h.motion.handBox.top}px)`);
    assert.equal(flights[0].cancelled,false);
    assert.equal(h.ui.presentingDispatch,false);
    const operations=h.read().operations.length;
    await h.click({marketDepartment:h.selectionId});
    const cancelling=h.click({marketConfirm:'department-cancel'});
    h.save(true);
    await cancelling;
    assert.equal(h.read().operations.length,operations+1);
    assert.equal(h.read().department.interests.some(i=>i.pendingDelivery),false);
    assert.equal(h.motion.records.filter(r=>r.node.className==='market-flight').length,1,
      'cancelling a reservation must not play another deposit');
  }
});

test('an older monthly feedback timeout cannot cancel a newly saved department deposit',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  const h=await departmentBoard({geometry:true,reducedMotion:false});
  t.after(()=>h.ui.reset());
  const before=h.model.setMarketRetail(h.model.listBottles(h.read(),h.productId),{productId:h.productId,count:5});
  const after=h.model.tickDistillery(before,before.core.month);
  assert.ok(after.core.lastMonth.sales.some(s=>!s.shopId&&s.sold>0));
  h.replace(after);
  h.ui.update({visible:true,sessionActive:true});
  h.ui.consume(before,after);
  await h.motion.finish();
  t.mock.timers.tick(1100);
  h.ui.cancel(); // The normal pointerdown path cancels old motions, not timers.
  await h.click({marketPlace:'department'});
  assert.equal(h.ui.diagnostics().editing?.department,true);
  const confirming=h.click({marketConfirm:'department'});
  for(let step=0;step<8;step++)await Promise.resolve();
  const flight=h.motion.records.filter(r=>r.node.className==='market-flight').at(-1);
  assert.equal(flight.options.duration,300);
  assert.equal(h.ui.presentingDispatch,true);
  t.mock.timers.tick(200); // The preceding sale's original 1300ms deadline.
  for(let step=0;step<8;step++)await Promise.resolve();
  assert.equal(flight.cancelled,false,'the previous monthly timer must not interrupt the new deposit');
  assert.equal(h.ui.presentingDispatch,true,'the unfinished deposit must still hold month progress');
  await h.motion.finish();
  await confirming;
  assert.equal(h.ui.presentingDispatch,false);
});

test('saved monthly department deliveries absorb once alongside ordinary sales, with hidden and reduced-motion suppression',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  for(const variant of [{ordinary:false},{ordinary:true},{hidden:true},{reduced:true}]) {
    const h=await departmentBoard({geometry:true,reducedMotion:!!variant.reduced});
    t.after(()=>h.ui.reset());
    const offer=h.read().shop.offer;
    let before=h.model.acceptShopDelivery(h.model.listBottles(h.read(),h.productId),h.productId,5,'department',offer.id);
    if(variant.ordinary)before=h.model.setMarketRetail(before,{productId:h.productId,count:5});
    h.replace(before);
    h.ui.update({visible:true,sessionActive:true});
    h.doc.hidden=!!variant.hidden;
    const after=h.model.tickDistillery(before,before.core.month);
    assert.equal(after.shop.deliveries.filter(d=>d.selectionId===h.selectionId).length,1);
    if(variant.ordinary)assert.ok(after.core.lastMonth.sales.some(s=>!s.shopId&&s.sold>0));
    h.replace(after);
    h.ui.consume(before,after);
    const flights=()=>h.motion.records.filter(r=>r.dataset.kind==='department-delivery-flight');
    if(variant.hidden||variant.reduced)assert.equal(flights().length,0);
    else {
      assert.equal(flights().length,1);
      assert.equal(Number(flights()[0].dataset.units),5);
      assert.equal(flights()[0].cancelled,false,'ordinary sales must not cancel the department flight');
      const sprite=h.motion.department.bottle.getBoundingClientRect(),icon=h.motion.department.icon.getBoundingClientRect();
      const end=flights()[0].frames.at(-1).transform.match(/translate\(([-.\d]+)px,\s*([-.\d]+)px\)/);
      assert.ok(end);
      assert.ok(Math.abs(sprite.left+sprite.width/2+Number(end[1])-icon.left-icon.width/2)<=3);
      assert.ok(Math.abs(sprite.top+sprite.height/2+Number(end[2])-icon.top-icon.height/2)<=3);
      h.ui.consume(before,after);
      assert.equal(flights().length,1,'the same saved delivery must not play twice');
      assert.equal(flights()[0].cancelled,false,'a duplicate consume must not cancel the original flight');
      if(variant.ordinary) {
        const ordinary=h.motion.records.filter(r=>r.dataset.kind==='sale-flight');
        assert.ok(ordinary.length>0);
        assert.ok(ordinary.every(r=>!r.cancelled));
      }
    }
    await h.motion.finish();
    t.mock.timers.tick(1500);
    await Promise.resolve();
    assert.equal(h.root.innerHTML.includes('data-department-receipt='),false,'delivery feedback must expire');
    h.doc.hidden=false;
    h.ui.update({visible:true,sessionActive:true});
    h.ui.consume(after,after);
    assert.equal(flights().length,variant.hidden||variant.reduced?0:1);
    const reloaded=await departmentBoard({geometry:true,reducedMotion:false,initial:after});
    t.after(()=>reloaded.ui.reset());
    reloaded.ui.consume(after,after);
    assert.equal(reloaded.motion.records.length,0,'loading a completed delivery must not replay its animation');
  }
});

test('queued and accepted invitations keep independent identifiers on the department shelf',async()=>{
  const {game,projects,quote} = await formalOffer();
  const original = game.shop.offer;
  const release = game.releases.find(r=>r.id===original.sourceReleaseId);
  // Project the queued invitation alongside a consultation for another release.
  const second = structuredClone(original);
  second.id++;
  second.selectionId='department-selection-'+second.id;
  const earlierRelease = game.releases.find(r=>r.id!==release.id);
  const older = {...original, sourceReleaseId:earlierRelease.id, brandId:earlierRelease.brandId};
  const mixed = structuredClone(game);
  mixed.shop.offer = null;
  mixed.shop.pendingOffers = [second];
  mixed.department.interests = [older];
  assert.deepEqual(Array.from(projects(mixed),o=>o.selectionId),[second.selectionId,older.selectionId]);
  const target = {offerId:second.id,selectionId:second.selectionId,releaseId:release.id,productId:release.productId,reserved:false};
  const before = JSON.stringify(mixed);
  assert.equal(quote(mixed,target).ok,true);
  for(const wrong of [{offerId:older.id},{selectionId:older.selectionId},{releaseId:older.sourceReleaseId},
    {productId:earlierRelease.productId},{reserved:true}]) assert.equal(quote(mixed,{...target,...wrong}).ok,false);
  assert.equal(JSON.stringify(mixed),before);
});

test('department reveal is queued once per selection, and not on each render', async()=>{
  const code = await readFile(new URL('v69/game.js',app),'utf8');
  const start=code.indexOf('const pendingStoreReveals = [];');
  const end=code.indexOf('let highlightedStore = null;',start);
  assert.ok(start>=0 && end>start);
  const api=new Function('departmentBoardProjects',code.slice(start,end)+'return {queueDepartmentReveal,pendingStoreReveals,seenDepartmentReveals};')(s=>s.projects);
  const old={selectionId:'a'}, newer={selectionId:'b'};
  api.queueDepartmentReveal({projects:[old]});
  assert.deepEqual(api.pendingStoreReveals,['department']);
  api.pendingStoreReveals.shift();
  api.queueDepartmentReveal({projects:[old]});
  assert.deepEqual(api.pendingStoreReveals,[]);
  api.queueDepartmentReveal({projects:[]});
  api.queueDepartmentReveal({projects:[newer]});
  assert.deepEqual(api.pendingStoreReveals,['department']);
  api.pendingStoreReveals.shift();
  api.queueDepartmentReveal({projects:[{...newer,pendingDelivery:{count:5}}]});
  assert.deepEqual(api.pendingStoreReveals,[]);
  api.seenDepartmentReveals.clear();
  api.queueDepartmentReveal({projects:[newer]});
  assert.deepEqual(api.pendingStoreReveals,['department']);
});

test('department shelf reserves exactly five after confirmation, settles once and survives reload',{
  skip:!process.env.AMBER_BROWSER_MODULE, timeout:120000
},async()=>{
  const {raw} = await formalOffer();
  const {chromium} = await import(process.env.AMBER_BROWSER_MODULE);
  const browser = await chromium.launch({executablePath:process.env.AMBER_BROWSER_EXECUTABLE});
  try {
    const page = await browser.newPage({viewport:{width:360,height:568},hasTouch:true});
    const errors = [];
    page.on('pageerror',err=>errors.push(err.message));
    await page.route('**/*',async route=>{
      const request = route.request().url();
      if (!request.startsWith(origin)) return route.abort();
      const file = request.slice(origin.length).split('?')[0] || 'index.html';
      const types = {js:'text/javascript; charset=utf-8',mjs:'text/javascript; charset=utf-8',
        html:'text/html; charset=utf-8',ttf:'font/ttf',wav:'audio/wav',png:'image/png'};
      await route.fulfill({body:await readFile(new URL(file,app)),contentType:types[file.split('.').at(-1)]});
    });
    await page.addInitScript(({key,raw})=>{if(!localStorage.getItem(key))localStorage.setItem(key,raw);},{key,raw});
    const tap = selector => page.locator(selector).first().tap();
    const snapshot = () => page.evaluate(()=>window.amberPlacement.snapshot());
    const row = page.locator('[data-market-shop="department"]');
    async function salesRoom() {
      await tap('#entry-continue');
      await page.waitForFunction(()=>window.amberPlacement?.diagnostics()?.canSave);
      for(let i=0;i<8 && await page.locator('#action-dialog').isVisible();i++) {
        await tap('[data-action="map-continue"]:visible,#close-dialog:visible');
      }
      await tap('[data-room="sales"]:visible');
      await row.waitFor({state:'visible'});
      assert.equal(await page.locator('.market-stage-label').textContent(),'町');
      assert.ok(await row.locator('.market-shop-name .market-store-icon').isVisible());
      assert.equal(await row.locator('[data-market-place="department"]').count(),1);
    }
    await page.goto(origin+'?debug=1');
    await salesRoom();
    const initial = await snapshot(), offer=initial.shop.offer;
    const productId = initial.releases.find(r=>r.id===offer.sourceReleaseId).productId;
    const project = '[data-market-department="'+offer.selectionId+'"]';
    const place = '[data-market-place="department"]';
    // The automatic reveal must not force the town again after a manual stage change.
    await tap('[data-market-stage="-1"]');
    await row.waitFor({state:'detached'});
    await page.waitForTimeout(2600);
    assert.equal(await row.count(),0);
    await tap('[data-market-stage="1"]');
    await row.waitFor({state:'visible'});
    // The gold-selected hand bottle is actionable even before an explicit tap.
    assert.equal(await page.locator('[data-market-release="'+productId+'"]').getAttribute('aria-pressed'),'true');
    await tap(place);
    assert.equal(await page.locator('[data-market-confirm="department"]').count(),1);
    await tap('[data-market-cancel]');
    await tap('[data-room="warehouse"]:visible');
    await tap('[data-room="sales"]:visible');
    await row.waitFor({state:'visible'});
    assert.equal(await page.locator('[data-market-release="'+productId+'"]').getAttribute('aria-pressed'),'true');
    await tap(place);
    assert.equal(await page.locator('[data-market-confirm="department"]').count(),1);
    await tap('[data-market-cancel]');
    await tap('[data-market-release="'+productId+'"]');
    await tap('[data-market-portion="1"]');
    await tap(place);
    assert.match(await page.locator('.market-return').innerText(),/販売を始め/);
    await tap('[data-market-cancel]');
    assert.deepEqual(await snapshot(),initial);
    await tap(place);
    await page.locator('[data-market-confirm="department"]').evaluate(el=>{el.click();el.click();});
    await page.waitForFunction(()=>window.amberPlacement.snapshot().department.interests.some(i=>i.pendingDelivery));
    const pending = await snapshot(), reservation=pending.department.interests.find(i=>i.selectionId===offer.selectionId);
    assert.equal(reservation.pendingDelivery.count,5);
    assert.equal(pending.operations.length,initial.operations.length+2);
    assert.deepEqual(pending.shop.deliveries,initial.shop.deliveries);
    await page.reload();
    await salesRoom();
    assert.deepEqual(await snapshot(),pending);
    await tap(project);
    assert.ok(await page.locator('[data-market-confirm="department-cancel"]').isVisible());
    await tap('[data-market-cancel]');
    await tap('#toggle-time');
    await page.waitForFunction(()=>!!document.querySelector('.department-receipt'));
    assert.match(await row.innerText(),/5本 納品/);
    await row.waitFor({state:'detached'});
    const done = await snapshot();
    assert.equal(done.department.adoptions.filter(a=>a.selectionId===offer.selectionId).length,1);
    const receipts=done.shop.deliveries.filter(d=>d.selectionId===offer.selectionId);
    assert.equal(receipts.length,1);
    assert.equal(receipts[0].revenue,Math.round(reservation.pendingDelivery.unitPrice*5*100)/100);
    await page.reload();
    await tap('#entry-continue');
    await page.waitForFunction(()=>window.amberPlacement?.diagnostics()?.canSave);
    assert.deepEqual((await snapshot()).shop.deliveries,done.shop.deliveries);
    assert.deepEqual(errors,[]);
  } finally { await browser.close(); }
});
