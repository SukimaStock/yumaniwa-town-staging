// Optional actual Chromium regression. No browser dependency is shipped with the game.
// AMBER_BROWSER_MODULE=/absolute/path/playwright-core/index.mjs
// AMBER_BROWSER_EXECUTABLE=/absolute/path/chromium node --test <this file>
import {routeMarket,marketUrl} from './v69-market-fixture.mjs';
import test from 'node:test';
import {affinity} from '../market-sales.mjs';
import * as D from '../partner-orders.mjs';
import {career} from './v69-staff-fixture.mjs';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const enabled=!!process.env.AMBER_BROWSER_MODULE;
const viewports=[[360,568],[375,620],[390,680],[430,740]];
import {harnessHTML} from './market-browser-fixture.mjs';

// Product buttons now occupy the right side of every store. Place through an
// observed blank surface; never force a click through a return/details button.
async function placeAtBlank(page,shopId){
 const target=page.locator(`[data-market-place="${shopId}"]`);
 const point=await target.evaluate(el=>{const r=el.getBoundingClientRect();for(const fx of [.96,.9,.75,.5,.25])for(const fy of [.5,.8,.2]){const x=r.width*fx,y=r.height*fy,hit=document.elementFromPoint(r.left+x,r.top+y);if(hit&&(hit===el||el.contains(hit)))return {x,y};}return null;});
 assert(point,shopId+' has an unobstructed placement surface');await target.click({position:point});
}

test('native compact market browser: short phones, saved real inventory, many releases and ordinary controls',{skip:!enabled,timeout:180000},async()=>{
 const root=path.resolve(fileURLToPath(new URL('../../../',import.meta.url)));
 const server=createServer(async(req,res)=>{try{
  const name=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
  if(name==='/__market_harness__/'){res.setHeader('Content-Type','text/html');res.end(harnessHTML);return;}
  let file=path.resolve(root,'.'+name);if(name.endsWith('/'))file=path.join(file,'index.html');if(!file.startsWith(root+path.sep))throw Error('path');
  const data=await readFile(file);res.setHeader('Content-Type',({'.mjs':'text/javascript','.js':'text/javascript','.css':'text/css','.ttf':'font/ttf','.json':'application/json','.svg':'image/svg+xml','.png':'image/png'})[path.extname(file)]??'text/html');res.end(data);
 }catch{res.writeHead(404);res.end();}});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const {chromium}=await import(process.env.AMBER_BROWSER_MODULE);let browser;
 const errors=[],checks=[];let expectedShops=2;
 try{
  const launch=()=>chromium.launch({executablePath:process.env.AMBER_BROWSER_EXECUTABLE,headless:true});
  const base=`http://127.0.0.1:${server.address().port}`;
  async function geometry(page,width,height){
   await page.setViewportSize({width,height});await page.waitForFunction(()=>{
    const b=document.querySelector('#market-board'),v=JSON.parse(document.querySelector('#scene-root').dataset.viewport||'null');return b&&!b.hidden&&v&&Math.abs(v.width-innerWidth)<1&&Math.abs(v.height-innerHeight)<1&&Math.abs(b.getBoundingClientRect().width-336*v.scale)<1;
   });
   const g=await page.evaluate(()=>{
    const board=document.querySelector('#market-board'),rect=e=>e?e.getBoundingClientRect().toJSON():null;return {width:innerWidth,height:innerHeight,pageWidth:document.documentElement.scrollWidth,pageHeight:document.documentElement.scrollHeight,board:rect(board),partners:rect(document.querySelector('#market-partners')),boardClient:board.clientHeight,boardScroll:board.scrollHeight,boardTop:board.scrollTop,shops:[...document.querySelectorAll('.market-shop')].map(rect),targets:[...document.querySelectorAll('[data-market-place]')].map(e=>({...rect(e),scrollWidth:e.scrollWidth,clientWidth:e.clientWidth,scrollHeight:e.scrollHeight,clientHeight:e.clientHeight})),selected:rect(document.querySelector('.market-selected-bottle')),details:[...document.querySelectorAll('.market-shop-name')].map(e=>({...rect(e),scrollWidth:e.scrollWidth,clientWidth:e.clientWidth,scrollHeight:e.scrollHeight,clientHeight:e.clientHeight})),footer:[...document.querySelectorAll('.market-special button')].map(rect),stocks:[...document.querySelectorAll('.market-stock')].map(e=>({bottle:rect(e.querySelector('.market-bottle')),button:rect(e),shelf:rect(e.closest('.market-stock-list'))}))};
   });
   assert(g.pageWidth<=width,JSON.stringify(g));assert(g.pageHeight<=height,JSON.stringify(g));assert(g.boardClient>0,JSON.stringify(g));assert(g.boardScroll<=g.boardClient+1,'S1 keeps fixed controls outside vertical scrolling');
   assert(g.board.top>=0&&g.board.bottom<=height+1,JSON.stringify(g));assert.equal(g.shops.length,expectedShops);assert(g.shops.every((r,i)=>i<2||g.shops[i-1].top<r.top),JSON.stringify(g));
   assert(g.details.every(r=>r.scrollWidth<=r.clientWidth+1&&r.scrollHeight<=r.clientHeight+1&&r.left>=g.board.left&&r.right<=g.board.right+1),JSON.stringify(g));assert(g.targets.every(r=>r.width>0&&r.height>0&&r.scrollWidth<=r.clientWidth+1&&r.scrollHeight<=r.clientHeight+1),JSON.stringify(g));
   assert(g.stocks.every(x=>x.button.top>=x.shelf.top-1&&x.button.bottom<=x.shelf.bottom+1&&x.bottle.top>=x.shelf.top-1&&x.bottle.bottom<=x.shelf.bottom+1),JSON.stringify(g));
   if(g.selected&&g.boardTop===0)assert(g.selected.top>=g.board.top&&g.selected.bottom<=g.board.bottom+1,JSON.stringify(g));assert(g.footer.every(r=>r.bottom<=g.board.bottom+1),JSON.stringify(g));assert(g.board.bottom-(g.partners??g.shops.at(-1)).bottom<6,JSON.stringify(g));g.targets.forEach((r,i)=>{assert(Math.abs(r.left-g.shops[i].left)<5&&Math.abs(r.width-g.shops[i].width)<8,'field surface is the placement target');assert(Math.abs(r.bottom-g.shops[i].bottom)<8,'placement at bottom');});return g;
  }
  async function assertHit(page,selector){
   await page.locator(selector).scrollIntoViewIfNeeded();const hit=await page.locator(selector).evaluate(e=>{const r=e.getBoundingClientRect(),top=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);return {visible:r.width>0&&r.height>0,hit:top===e||e.contains(top),rect:r.toJSON()};});assert(hit.visible&&hit.hit,selector+' '+JSON.stringify(hit));
  }
  async function dismissIntro(page){
   for(let i=0;i<8&&await page.locator('#action-dialog').evaluate(e=>e.open);i++){
    const more=page.locator('[data-action="map-continue"]');if(await more.isVisible())await more.click();else await page.keyboard.press('Escape');
   }
   assert.equal(await page.locator('#action-dialog').evaluate(e=>e.open),false);
  }
  // Run native, lawful six-bottle fixture at both physical glyph scales.
  for(const dpr of [1,3]){
   browser=await launch();const context=await browser.newContext({viewport:{width:390,height:680},deviceScaleFactor:dpr,hasTouch:true});const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(12000);
   await routeMarket(page);await page.goto(marketUrl+'&preview=1&market-fixture=established');await page.waitForFunction(()=>window.amberPlacement?.snapshot()?.storeMarket);await page.waitForFunction(()=>document.documentElement.dataset.fontState==='ready');await dismissIntro(page);
   await page.locator('#room-nav [data-room="sales"]').click();await page.locator('.market-hand-list [data-market-release]').first().waitFor({state:'visible'});
   for(const [w,h] of viewports)await geometry(page,w,h);
   await geometry(page,375,620);assert.equal(await page.locator('[data-market-portion]').count(),3);
   const state=()=>page.evaluate(()=>window.amberPlacement.snapshot());let before=await state();const id=Number(await page.locator('.market-hand-list [data-market-release][aria-pressed="true"]').getAttribute('data-market-release')),originalStock=before.core.products.find(p=>p.id===id).stock;assert.equal(originalStock,6);assert.equal(await page.locator('#market-release-select, .market-special, .market-locked').count(),0);assert.doesNotMatch(await page.locator('#market-board').innerText(),/取扱前|デパート|#\d+|第\d+回/);assert.match(await page.locator('.market-hand-list').innerText(),/26\/12/);
   assert.match(await page.locator('[data-market-release]').getAttribute('aria-label'),/2026\/12/);
   await page.locator('[data-market-portion="5"]').click();await placeAtBlank(page,'town-liquor');let s=await state();assert.equal(s.storeMarket.byShop['town-liquor'][id],5);assert.equal(s.core.cash,before.core.cash);assert.equal(s.shop.deliveries.length,before.shop.deliveries.length);assert.equal(s.core.products.find(p=>p.id===id).stock,6);
   if(process.env.AMBER_PLACEMENT_SCREENSHOT&&dpr===3)await page.screenshot({path:process.env.AMBER_PLACEMENT_SCREENSHOT});
   if(process.env.AMBER_HAND_SCREENSHOT&&dpr===3){await geometry(page,390,680);await page.waitForFunction(()=>window.amberPlacement.diagnostics().market.motions===0);await page.screenshot({path:process.env.AMBER_HAND_SCREENSHOT});}
   await page.locator('[data-market-portion="all"]').click();await placeAtBlank(page,'town-liquor');s=await state();assert.equal(s.storeMarket.byShop['town-liquor'][id],6);await page.waitForFunction(()=>document.querySelector('#market-action-status').textContent==='井上酒店に1本置きました。');assert.equal(await page.locator('#automatic-news').isVisible(),false);assert.equal(await page.locator('.market-hand-list [data-market-release]').count(),0);assert.equal(await page.locator('.market-hand').innerText(),'手元');assert.doesNotMatch(await page.locator('#market-board').innerText(),/瓶詰めした一本が並びます/);await geometry(page,360,568);
   await assertHit(page,`[data-market-stock="town-liquor:${id}"]`);await page.locator(`[data-market-stock="town-liquor:${id}"]`).click();await page.locator('.market-return').waitFor({state:'visible'});await assertHit(page,'[data-market-confirm="return"]');await page.locator('[data-market-confirm="return"]').click();s=await state();assert.equal(s.storeMarket.byShop['town-liquor'][id]??0,0);assert.equal(s.core.cash,before.core.cash);assert.equal(await page.locator('.market-hand').innerText(),'手元');assert.match(await page.locator('.market-hand-list').innerText(),/6本/);assert.equal(await page.locator('.market-hand-list [data-market-release][aria-pressed="true"]').getAttribute('data-market-release'),String(id));await geometry(page,360,568);
   // Details and original Canvas controls stay reachable around the native board.
   await assertHit(page,'[data-market-details="retail"]');await page.locator('[data-market-details="retail"]').click();assert.equal(await page.locator('#action-dialog').evaluate(e=>e.open),true);assert.equal(await page.locator('#dialog-title').innerText(),'自家販売');assert.match(await page.locator('#dialog-body').innerText(),/蒸留所で直接販売/);assert.doesNotMatch(await page.locator('#dialog-body').innerText(),/NaN|undefined/);
   // v69 reports the actual unit price via the release record.
   await page.locator('[data-action="market-retail-product"]').click();
   await page.locator('#dialog-body summary').first().click();
   await page.locator('[data-action=ledger-release]').click();
   await page.locator('#dialog-body summary').first().click();
   const record = (await page.locator('#dialog-body').innerText()).replace(/\s/g,'');
   assert(record.includes('価格£'+before.core.products.find(p=>p.id===id).price.toFixed(2)+'／本'));
   assert(record.includes('在庫6本'));
   assert.deepEqual(D.salePrices(before,id),{low:16,standard:16,high:19.84});
   // Store preferences affect sales but are no longer printed on the shelf.
   for(const key of ['smoke','body','fruit','grain']){
    assert.equal(affinity('town-liquor',{flavor:{[key]:1}}),['smoke','body'].includes(key)?1:0);
   }
   await page.keyboard.press('Escape');
   await dismissIntro(page);
   await page.locator('[data-market-details="town-liquor"]').click();
   assert.equal(await page.locator('#dialog-title').innerText(),'井上酒店');
   assert.match(await page.locator('#dialog-body').innerText(),/取扱い中/);
   await page.locator('[data-action="shop-shelf"]').click();
   await page.locator('#shop-offer').click();
   assert.equal(await page.locator('#action-dialog').evaluate(e=>e.open),true);
   await page.locator('[data-action="stockist-open"][data-id="town-liquor"]').click();
   assert.match(await page.locator('#dialog-title').innerText(),/井上酒店/);
   await page.keyboard.press('Escape');
   await dismissIntro(page);
   for(const selector of ['#open-ledger','#shop-offer','#open-aux-menu','#room-nav [data-room="warehouse"]','#room-nav [data-room="sales"]'])await assertHit(page,selector);
   const oldHits=await page.evaluate(()=>JSON.parse(document.querySelector('#scene-root').dataset.hitRegions).filter(x=>/^(product-|shelf-)|room-feedback/.test(x.key)));assert.deepEqual(oldHits,[]);
   await page.locator('#open-ledger').click();assert.equal(await page.locator('#action-dialog').evaluate(e=>e.open),true);await page.keyboard.press('Escape');
   await page.locator('#room-nav [data-room="warehouse"]').click();assert(await page.locator('#market-board').isHidden());await page.locator('#room-nav [data-room="sales"]').click();await geometry(page,390,680);
   await page.emulateMedia({reducedMotion:'reduce'});await page.locator('[data-market-portion="1"]').click();await placeAtBlank(page,'retail');assert.equal(await page.locator('.market-flight').count(),0);assert.equal(await page.locator('.market-delta').count(),2);assert.equal((await state()).core.cash,before.core.cash);
   let actualMonthlySale=null;
   if(dpr===3){
    // The one retail bottle plus the other five assigned to the real shop are
    // sold by the ordinary native clock, not by a UI-only fake receipt.
    await page.locator('[data-market-portion="all"]').click();await placeAtBlank(page,'town-liquor');const reserved=await state();assert.equal(reserved.storeMarket.byShop['town-liquor'][id],5);assert.equal(reserved.core.cash,before.core.cash);
    const observed=[];let totalSold=0;
    for(let attempt=0;attempt<3&&totalSold===0;attempt++){
     const beforeTick=await state();await page.locator('#toggle-time').click();await page.waitForFunction(month=>window.amberPlacement.snapshot().core.month===month+1,beforeTick.core.month,{timeout:12000});await dismissIntro(page);await page.locator('#toggle-time').click();
     const soldState=await state(),expected=D.tickDistillery(beforeTick),sales=soldState.core.lastMonth.sales.filter(x=>x.id===id),shopSales=sales.filter(x=>x.channel==='stockist'&&x.shopId==='town-liquor');assert.deepEqual(sales,expected.core.lastMonth.sales.filter(x=>x.id===id));
     const shopSold=shopSales.reduce((n,x)=>n+x.sold,0),sold=sales.reduce((n,x)=>n+x.sold,0);totalSold+=sold;assert.equal((beforeTick.storeMarket.byShop['town-liquor'][id]??0)-(soldState.storeMarket.byShop['town-liquor'][id]??0),shopSold);assert.equal(beforeTick.core.products.find(p=>p.id===id).stock-soldState.core.products.find(p=>p.id===id).stock,sold);
     const net=soldState.core.totals.revenue-beforeTick.core.totals.revenue-(soldState.core.totals.costs-beforeTick.core.totals.costs)-(soldState.core.totals.upkeep-beforeTick.core.totals.upkeep);assert.equal(Math.round((soldState.core.cash-beforeTick.core.cash)*100),Math.round(net*100));assert.deepEqual(soldState.shop.deliveries,expected.shop.deliveries);await geometry(page,390,680);observed.push({month:soldState.core.month,shopSold,retailSold:sales.filter(x=>x.channel!=='stockist').reduce((n,x)=>n+x.sold,0)});
    }
    assert(totalSold>0,'native monthly clock must demonstrate an actual nonzero sale');actualMonthlySale={observed,totalSold};
    const totalShop = observed.reduce((n,row)=>n+row.shopSold,0);
    const receipts = (await state()).shop.deliveries.filter(row=>row.shopId==='town-liquor');
    assert.equal(receipts.reduce((n,row)=>n+row.count,0),totalShop);
    await page.locator('#open-ledger').click();
    await page.locator('#ledger-section-shops').click();
    await page.locator('#ledger-shop-town-liquor').click();
    const detail = (await page.locator('.ledger-shop-detail').innerText()).replace(/\s/g,'');
    assert(detail.includes(totalShop?'納品計'+totalShop+'本':'実納品の記録なし'),detail);
   }
   checks.push({native:true,dpr,viewports,originalStock,assignment:5,returnCount:6,actualMonthlySale});
   if(process.env.AMBER_SCREENSHOT&&dpr===3)await page.screenshot({path:process.env.AMBER_SCREENSHOT});await browser.close();browser=null;
  }
  browser=await launch();
  {
   // The sales room is now gated until the first bottling. Use a real
   // one-bottle distillery with no contracts or unassigned stock.
   const fresh=await browser.newPage({viewport:{width:360,height:568},deviceScaleFactor:3,hasTouch:true});
   fresh.on('pageerror',e=>errors.push(e.message));
   await routeMarket(fresh);
   await fresh.goto(marketUrl+'&preview=1');
   await fresh.waitForFunction(()=>window.amberPlacement?.snapshot()?.marketRules);
   assert(await fresh.locator('#room-nav [data-room="sales"]').isHidden());
   const first=await career();
   first.step(first.D.bottleBranded,first.fill(),{name:'試遊'},1);
   first.step(first.D.setMarketRetail,{productId:first.game.core.products[0].id,count:1});
   for(let i=0;i<12 && first.game.core.products[0].stock;i++)first.step(first.D.tickDistillery);
   assert.equal(first.game.core.products[0].stock,0);
   assert.equal(first.game.shop.relations.length,0);
   const paused=first.record();
   await fresh.route('**/v69/debug-fixtures.mjs',route=>route.fulfill({
    contentType:'text/javascript', body:'export const previewRecord=()=>'+JSON.stringify(paused)
   }));
   await fresh.goto(marketUrl+'&preview=1&local-start=direct');
   await fresh.waitForFunction(()=>window.amberPlacement?.snapshot()?.core.products.length===1);
   await dismissIntro(fresh);
   await fresh.locator('#room-nav [data-room="sales"]').click();
   assert.equal(await fresh.locator('.market-shop').count(),1);
   const freshGeometry=await fresh.locator('#market-board').evaluate(e=>({height:e.getBoundingClientRect().height,last:e.querySelector('.market-shop').getBoundingClientRect().bottom,bottom:e.getBoundingClientRect().bottom}));
   assert(freshGeometry.height<280);assert(freshGeometry.bottom-freshGeometry.last<6);
   await fresh.locator('[data-market-details="retail"]').click();
   assert.equal(await fresh.locator('#dialog-title').innerText(),'自家販売');
   assert.equal(await fresh.locator('[data-action="market-retail-product"]').count(),0);
   await fresh.keyboard.press('Escape');
   assert.equal(await fresh.locator('[data-market-shop="town-liquor"],[data-market-shop="supermarket"]').count(),0);
  }
  await browser.close();browser=null;
  expectedShops=3;
  // A display-only harness stresses all release choices, off-screen receipts and
  // swipe cancellation using the real controller, assets, CSS and native font metrics.
  browser=await launch();const context=await browser.newContext({viewport:{width:390,height:680},deviceScaleFactor:3,hasTouch:true});const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(12000);await page.goto(base+'/__market_harness__/');await page.waitForFunction(()=>document.documentElement.dataset.harnessReady==='true');
  for(const contracts of [0,1,2]){await page.evaluate(n=>window.marketHarness.setContracts(n),contracts);expectedShops=contracts+1;for(const [w,h] of viewports)await geometry(page,w,h);}
  await page.evaluate(()=>window.marketHarness.setContracts(0));expectedShops=1;await placeAtBlank(page,'retail');await page.locator('[data-market-stock="retail:1"]').click();await assertHit(page,'[data-market-confirm="return"]');await page.locator('[data-market-confirm="return"]').click();
  await page.evaluate(()=>window.marketHarness.ui.update({visible:true,notice:'資金を残して停止しています。'}));for(const [w,h] of viewports)await geometry(page,w,h);await page.evaluate(()=>window.marketHarness.setContracts(2));expectedShops=3;
  for(const [w,h] of viewports)await geometry(page,w,h);assert.equal(await page.locator('.market-hand-list [data-market-release]').count(),12);assert.equal(await page.locator('#market-shelf-town-liquor [data-market-stock]').count(),12);
  const shelf=page.locator('#market-shelf-town-liquor');await shelf.focus();await page.keyboard.press('End');assert.equal(await page.locator('[data-market-stock="town-liquor:12"]').evaluate(e=>document.activeElement===e),true);const last=await shelf.evaluate(e=>e.scrollLeft);assert.equal(last,0);await page.locator('[data-market-release="12"]').click();assert.equal(await shelf.evaluate(e=>e.scrollLeft),last);await page.locator('[data-market-portion="5"]').click();assert.equal(await shelf.evaluate(e=>e.scrollLeft),last);
  const sourceArt=await page.locator('[data-market-release="12"] .market-bottle').innerHTML();await page.locator('[data-market-portion="all"]').click();await placeAtBlank(page,'town-liquor');assert.equal(await page.locator('[data-market-release="12"]').count(),0);assert.equal(await page.locator('[data-market-release][aria-pressed="true"]').getAttribute('data-market-release'),'1');assert.equal((await page.evaluate(()=>window.marketHarness.state())).assigned[12],20);await page.waitForFunction(()=>window.marketHarness.flights.length>0);assert.equal(await page.evaluate(()=>window.marketHarness.flights.at(-1)),sourceArt);await geometry(page,360,568);
  await page.locator('[data-market-stock="town-liquor:12"]').evaluate(e=>{e.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,pointerId:1,clientX:100,clientY:200,isPrimary:true}));e.dispatchEvent(new PointerEvent('pointermove',{bubbles:true,pointerId:1,clientX:60,clientY:200,isPrimary:true}));e.dispatchEvent(new PointerEvent('pointerup',{bubbles:true,pointerId:1,clientX:60,clientY:200,isPrimary:true}));e.dispatchEvent(new MouseEvent('click',{bubbles:true,detail:1}));});assert.equal(await page.locator('.market-return').count(),0);
  await page.locator('[data-market-stock="town-liquor:12"]').focus();await page.keyboard.press('Enter');await page.locator('.market-return').waitFor({state:'visible'});await page.keyboard.press('Escape');await page.locator('.market-return').waitFor({state:'detached'});
  await page.emulateMedia({reducedMotion:'reduce'});await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));const receiptView=await page.evaluate(()=>{const board=document.querySelector('#market-partners'),b=board.getBoundingClientRect();return {top:board.scrollTop,ids:[1,12].filter(id=>{const r=document.querySelector('[data-market-stock="town-liquor:'+id+'"] .market-count').getBoundingClientRect();return r.bottom>=b.top&&r.top<=b.bottom&&r.right>=b.left&&r.left<=b.right;})};});assert(receiptView.ids.length>0&&receiptView.ids.includes(12),'last focused release is visibly receiptable');await page.evaluate(()=>window.marketHarness.sale());await page.waitForFunction(n=>window.marketHarness.deltas.filter(x=>x.kind==='sale').length===n,receiptView.ids.length);assert.equal(await page.locator('#market-partners').evaluate(e=>e.scrollTop),receiptView.top,'sale never scrolls to an off-screen release');assert(await page.locator('[data-market-stock="town-liquor:12"] .market-count').evaluate(el=>{const r=el.getBoundingClientRect(),s=el.closest('.market-stock-list').getBoundingClientRect();return r.left>=s.left&&r.right<=s.right;}));if(process.env.AMBER_DELTA_SCREENSHOT)await page.screenshot({path:process.env.AMBER_DELTA_SCREENSHOT});assert.equal(await page.locator('.market-sale-notice').count(),0);assert.deepEqual(await page.evaluate(()=>window.marketHarness.deltas.filter(x=>x.kind==='sale').map(x=>[x.text,x.shopId,x.productId])),receiptView.ids.map(id=>['−1','town-liquor',String(id)]));const soldState=await page.evaluate(()=>window.marketHarness.state());assert.equal(soldState.assigned[1],1);assert.equal(soldState.assigned[12],19);assert.equal(soldState.core.products[0].sold,1);assert.equal(soldState.core.products[11].sold,1);await page.locator('.market-delta').first().waitFor({state:'detached'});const receiptCount=await page.evaluate(()=>window.marketHarness.deltas.length);await page.locator('[data-market-stock="town-liquor:1"]').scrollIntoViewIfNeeded();assert.equal(await page.locator('[data-market-stock="town-liquor:1"] .market-count').innerText(),'1本');assert.equal(await page.locator('.market-delta').count(),0);assert.equal(await page.evaluate(()=>window.marketHarness.deltas.length),receiptCount,'scrolling to an earlier release does not replay its sale');
  assert(await page.locator('.market-stock .market-count').evaluateAll(es=>es.every(e=>{const r=e.getBoundingClientRect(),s=e.closest('.market-stock-list').getBoundingClientRect();return r.top>=s.top-1&&r.bottom<=s.bottom+1;})));
  await geometry(page,360,568);assert.equal(await page.locator('.market-flight').count(),0);assert.equal((await page.evaluate(()=>window.marketHarness.state())).core.cash,1024);
  checks.push({displayHarness:true,releaseCount:12,saleReceipts:receiptView.ids.length,formalSoldReleases:2,reducedMotion:true});await browser.close();browser=null;assert.deepEqual(errors,[]);console.log(JSON.stringify({passed:true,checks,physicalSafari:false}));
 }finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
});
