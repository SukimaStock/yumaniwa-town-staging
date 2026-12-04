import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const app = new URL('../', import.meta.url);
const key = 'sukimastock.local-ambertime.main.v69';
const origin = 'https://sukimastock.github.io/yumaniwa-town-staging/works/ambertime/';

async function formalOffer() {
  const ctx = vm.createContext({structuredClone, Event, console, setTimeout, clearTimeout,
    document:{documentElement:{dataset:{}}, dispatchEvent(){}}});
  vm.runInContext('globalThis.window=globalThis',ctx);
  vm.runInContext(await readFile(new URL('v69/preview-cases-a.js',app),'utf8'),ctx);
  const code = await readFile(new URL('v69/game.js',app),'utf8');
  const marker = 'var caskSlots = [null, null, null, null];';
  assert.ok(code.includes(marker));
  await vm.runInContext(code.replace(marker,`
    {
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
    globalThis.fixture = {game:g, projects:departmentBoardProjects, quote:departmentBoardQuote};
    globalThis.raw = serializeSession(g,{userPaused:true,elapsed:0,caskSlots:initializeCaskSlots(g),
      recentLedger:migrateRecentLedger(g,{replay:observer=>D.replayDistilleryOperations(g,observer)}),
      historyRecord:history,recallRecord:recall},{enabled:true,serialize:D.serializeDistillery,
      restore:D.restoreDistillery,monthMs:PARALLEL_PARAMETERS2.monthMs,stepMs:PARALLEL_PARAMETERS2.distillStepMs});
    return;
    }
    ${marker}`),ctx);
  return {raw:ctx.raw,...ctx.fixture};
}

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
    await tap(place);
    assert.equal(await page.locator('[data-market-confirm]').count(),0);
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
