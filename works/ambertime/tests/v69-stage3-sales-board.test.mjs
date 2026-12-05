import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const app = new URL('../', import.meta.url);
const key = 'sukimastock.local-ambertime.main.v69';
const origin = 'https://sukimastock.github.io/yumaniwa-town-staging/works/ambertime/';

async function formalOffer() {
  const ctx = vm.createContext({structuredClone, Event, console, setTimeout, clearTimeout, performance,
    matchMedia:()=>({matches:true,addEventListener(){}}), addEventListener(){},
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
      createMarketUI, model:partner_orders_exports, shops:availableMarketShops,
      confirm:confirmDepartmentBoard, eligible:departmentBrandRelease, expire:expiredDepartmentOfferIds,
      maybeOffer:s=>maybeDepartmentOffer(s,SHOPS4.find(shop=>shop.id==="department"))};
    globalThis.raw = serializeSession(g,{userPaused:true,elapsed:0,caskSlots:initializeCaskSlots(g),
      recentLedger:migrateRecentLedger(g,{replay:observer=>D.replayDistilleryOperations(g,observer)}),
      historyRecord:history,recallRecord:recall},{enabled:true,serialize:D.serializeDistillery,
      restore:D.restoreDistillery,monthMs:PARALLEL_PARAMETERS2.monthMs,stepMs:PARALLEL_PARAMETERS2.distillStepMs});
    return;
    }
    ${marker}`),ctx);
  return {raw:ctx.raw,...ctx.fixture};
}

let boardFixture;
async function departmentBoard() {
  const fixture = await (boardFixture ??= formalOffer());
  let current = structuredClone(fixture.game);
  const handlers = new Map();
  // Only the DOM is simulated; rendering, selection, quotes and operations use
  // the shipped v69 bundle and the existing replay-derived department offer.
  const root = {hidden:true,dataset:{},style:{setProperty(){}},scrollTop:0,innerHTML:'',
    contains:()=>true,querySelector:()=>null,querySelectorAll:()=>[],
    addEventListener:(type,fn,capture=false)=>handlers.set(type+(capture?':capture':''),fn)};
  const scene = {dataset:{viewport:JSON.stringify({scale:1,offsetX:0,offsetY:0})}};
  const doc = {hidden:false,activeElement:null,body:{append(){}},addEventListener(){},
    getElementById:id=>id==='market-board'?root:id==='scene-root'?scene:null};
  const ui = fixture.createMarketUI({document:doc,model:fixture.model,state:()=>current,
    art:()=>'<svg></svg>',act:transaction=>{current=transaction(current);return true;},
    openProduct(){},openStockist(){},scopeForState:s=>({shops:fixture.shops(s),requestedStage:3,
      allowedStages:[1,2,3]})});
  const offer=current.shop.offer, release=current.releases.find(r=>r.id===offer.sourceReleaseId);
  ui.update({visible:true,sessionActive:true});
  return {ui,root,productId:release.productId,read:()=>current,replace:s=>{current=s;},
    click:dataset=>handlers.get('click')({target:{closest:()=>({dataset,disabled:false})}})};
}

test('the visibly selected department bottle works automatically, after room return and after placing elsewhere',async()=>{
  const h=await departmentBoard(), initial=JSON.stringify(h.read());
  assert.equal(h.ui.diagnostics().selected,h.productId);
  assert.match(h.root.innerHTML,new RegExp('data-market-release="'+h.productId+'"[^>]*aria-pressed="true"'));
  await h.click({marketPlace:'department'});
  assert.equal(h.ui.diagnostics().editing?.department,true,'the gold-selected bottle must open confirmation');
  assert.ok(h.root.innerHTML.includes('data-market-confirm="department"'));
  assert.ok(h.root.innerHTML.includes('翌月分を5本預ける'));
  assert.equal(h.root.innerHTML.includes('この発売回の販売を始めます。'), !h.read().productsById[h.productId].listed);
  assert.doesNotMatch(h.root.innerHTML, /翌月の納品に5本を預けます。/);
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
  await h.click({marketPortion:'5'});
  assert.doesNotMatch(h.root.innerHTML,/手元に5本必要/);
  await h.click({marketPlace:'department'});
  h.replace(initial);
  h.ui.update({visible:true,sessionActive:true});
  assert.doesNotMatch(h.root.innerHTML,/手元に5本必要/,'inventory change dismisses the invalid quantity');
  h.replace(scarce);
  await h.click({marketPlace:'department'});
  h.ui.update({visible:false,sessionActive:true});
  h.ui.update({visible:true,sessionActive:true});
  assert.doesNotMatch(h.root.innerHTML,/手元に5本必要/,'reopening the board cannot replay the last error');
  const external='資金を残して停止しています。';
  h.ui.update({visible:true,sessionActive:true,notice:external});
  await h.click({marketRelease:String(h.productId)});
  assert.ok(h.root.innerHTML.includes(external),'bottle selection must retain an external notice');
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

test('journal boundary preserves a booked delivery and verifies brand-level immediate payment', async()=>{
  const f = await (boardFixture ??= formalOffer());
  const model = f.model, g = f.game, old = g.shop.offer;
  const r = g.releases.find(r=>r.id===old.sourceReleaseId);
  const target = {offerId:old.id,selectionId:old.selectionId,releaseId:r.id,productId:r.productId};
  const pending = f.confirm(g,target,model);
  assert.equal(pending.operations.at(-1).key,'department-accept-queue');
  const migrated = model.enableImmediateDepartment(pending);
  assert.equal(model.enableImmediateDepartment(migrated),migrated);
  assert.equal(migrated.operations.at(-1).key,'enable-immediate-department');
  assert.equal(JSON.stringify(migrated.department.interests),JSON.stringify(pending.department.interests));
  assert.equal(JSON.stringify(migrated.shop.deliveries),JSON.stringify(pending.shop.deliveries));
  const settled = model.tickDistillery(migrated);
  const delivery = settled.shop.deliveries.filter(d=>d.selectionId===old.selectionId);
  assert.equal(delivery.length,1);
  assert.equal(delivery[0].count,5);
  assert.equal(delivery[0].month,pending.core.month+1);
  assert.equal(model.serializeDistillery(model.restoreDistillery(model.serializeDistillery(settled))),model.serializeDistillery(settled));

  const branded = model.enableImmediateDepartment(g);
  assert.equal(branded.shop.offer.selectionMode,'brand');
  assert.equal(branded.shop.offer.sourceReleaseId,undefined);
  assert.ok(f.quote(branded,target).ok);
  const sold = f.confirm(branded,target,model);
  const before = branded.core.products.find(p=>p.id===r.productId), after=sold.core.products.find(p=>p.id===r.productId);
  const receipt = sold.shop.deliveries.at(-1);
  assert.equal(sold.operations.at(-1).key,'stockist-accept-delivery');
  assert.equal(before.stock-after.stock,5);
  assert.equal(after.sold-before.sold,5);
  assert.equal(receipt.month,branded.core.month);
  assert.equal(receipt.revenue,Math.round(f.quote(branded,target).unitPrice*500)/100);
  assert.equal(Math.round((sold.core.cash-branded.core.cash)*100),Math.round(receipt.revenue*100));
  assert.equal(sold.department.adoptions.at(-1).deliveryId,receipt.id);
  assert.deepEqual(Array.from(f.projects(sold)),[]);
  assert.throws(()=>f.confirm(sold,target,model));
  assert.equal(model.serializeDistillery(model.restoreDistillery(model.serializeDistillery(sold))),model.serializeDistillery(sold));
  assert.equal(sold.shop.nextOfferMonth,branded.shop.nextOfferMonth);
  assert.equal(sold.department.nextOfferMonth,sold.core.month+6);
  const afterPayment=JSON.stringify(sold.shop);
  f.maybeOffer(sold);
  assert.equal(JSON.stringify(sold.shop),afterPayment);
});

test('brand offer accepts another eligible release but excludes assigned stock, other brands and repeat lots',async()=>{
  const f = await (boardFixture ??= formalOffer()), g = f.model.enableImmediateDepartment(f.game);
  const old=f.game.shop.offer, r=g.releases.find(r=>r.id===old.sourceReleaseId);
  const other=g.releases.find(lot=>lot.id!==r.id);
  const projection=structuredClone(g), lot=projection.releases.find(x=>x.id===other.id);
  const p={...projection.core.products.find(x=>x.id===r.productId),id:lot.productId};
  projection.core.products=projection.core.products.filter(x=>x.id!==p.id).concat(p);
  projection.productsById[p.id]={...projection.productsById[r.productId],listed:true};
  Object.assign(lot,{brandId:r.brandId,age:r.age,profile:r.profile});
  Object.assign(p,{age:r.age,roughness:r.profile.roughness,stock:10});
  const target={offerId:old.id,selectionId:old.selectionId,releaseId:lot.id,productId:p.id};
  assert.ok(f.quote(projection,target).ok);
  lot.brandId++;
  assert.equal(f.quote(projection,target).ok,false);
  lot.brandId=r.brandId;
  projection.placement.retailByProduct[p.id]=6;
  assert.equal(f.quote(projection,target).ok,false);
  projection.placement.retailByProduct[p.id]=0;
  projection.shop.deliveries.push({shopId:'department',releaseId:lot.id});
  assert.equal(f.quote(projection,target).ok,false);
  projection.shop.deliveries.pop();
  projection.shop.offer=null;
  projection.shop.nextOfferMonth=projection.core.month+1;
  f.maybeOffer(projection);
  assert.equal(projection.shop.offer,null);
  projection.shop.nextOfferMonth=projection.core.month;
  for(const product of projection.core.products) product.stock=4;
  f.maybeOffer(projection);
  assert.equal(projection.shop.offer,null);
  p.stock=10;
  projection.department.seenSources=projection.department.seenSources.filter(id=>id!==lot.id);
  f.maybeOffer(projection);
  assert.equal(projection.shop.nextOfferMonth,projection.core.month,'ordinary partners retain their offer date');
  assert.equal(projection.department.nextOfferMonth,projection.core.month+6);
  assert.equal(projection.shop.offer?.selectionMode,'brand');
  assert.equal(projection.shop.offer?.sourceReleaseId,undefined);
  const offerId=projection.shop.offer.id;
  p.stock=4;
  assert.ok(f.expire(projection).includes(offerId));
});

test('department shelf delivers exactly five after confirmation, completes its handover and survives reload',{
  skip:!process.env.AMBER_BROWSER_MODULE, timeout:120000
},async()=>{
  const {raw,game} = await formalOffer();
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
      await page.waitForFunction(()=>window.amberPlacement?.diagnostics()?.canSave && window.amberPlacement.diagnostics().sessionActive && window.amberPlacement.snapshot()?.shop);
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
    const productId = initial.releases.find(r=>r.id===game.shop.offer.sourceReleaseId).productId;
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
    await page.waitForFunction(()=>!window.amberPlacement.diagnostics().market.visible);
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
    await page.evaluate(()=>{
      window.handoverPhases=[];
      new MutationObserver(changes=>{
        for(const change of changes) for(const node of change.addedNodes) {
          if(node.nodeType!==1) continue;
          const phase=node.matches('.market-regional-stage')?'shelf':node.matches('.market-flight[data-shop-id="department"]')?'sale':
            node.matches('.market-truck-lane[data-shop-id="department"]')?'truck':null;
          if(phase && !window.handoverPhases.includes(phase)) window.handoverPhases.push(phase);
        }
      }).observe(document.getElementById('market-board'),{subtree:true,childList:true});
    });
    await page.locator('[data-market-confirm="department"]').evaluate(el=>{el.click();el.click();});
    await page.waitForFunction(()=>window.amberPlacement.snapshot().shop.deliveries.some(d=>d.shopId==='department'));
    const done=await snapshot(), receipts=done.shop.deliveries.filter(d=>d.selectionId===offer.selectionId);
    assert.equal(receipts.length,1);
    assert.equal(done.department.interests.length,0);
    assert.equal(done.department.adoptions.filter(a=>a.selectionId===offer.selectionId).length,1);
    assert.equal(done.core.month,initial.core.month);
    assert.equal(Math.round((done.core.cash-initial.core.cash)*100),Math.round(receipts[0].revenue*100));
    await row.waitFor({state:'detached'});
    assert.deepEqual(await page.evaluate(()=>window.handoverPhases),['shelf','sale','truck']);
    await page.reload();
    await tap('#entry-continue');
    await page.waitForFunction(()=>window.amberPlacement?.diagnostics()?.canSave && window.amberPlacement.diagnostics().sessionActive && window.amberPlacement.snapshot()?.shop);
    assert.deepEqual((await snapshot()).shop.deliveries,done.shop.deliveries);
    assert.deepEqual(errors,[]);
  } finally { await browser.close(); }
});
