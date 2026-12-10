import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import {monthLabel} from '../model.mjs';
import {marketValue, upkeep} from '../economy.mjs';
import {PARALLEL_PARAMETERS as time} from '../economy-parameters.mjs';
import {planSales} from '../market-sales.mjs';
import {NORMAL_SHOP_DEMAND} from '../shop-demand.mjs';
import {SHOPS} from '../shop-model.mjs';
import {cutBrowser, disk, resume, snapshot} from './v69-cut-browser.mjs';

const engine = process.env.AMBER_MARKET_ENGINE ?? 'chromium';
const hand = (page,id) => page.locator(`[data-market-release="${id}"]`);
const shelf = (page,shop,id) => page.locator(`[data-market-stock="${shop}:${id}"]`);
const round = value => Math.round(value*100)/100;
const beforeBoundary = time.monthMs - 10*time.distillStepMs;

// This shipped replay has two established products, three ordinary contracts
// and three bottles previously reserved by a direct outlet.
async function establishedRecord() {
  const source = await readFile(new URL('../v69/preview-cases-a.js',import.meta.url),'utf8');
  const record = JSON.parse(vm.runInNewContext(source+';amberTimePreviewCasesA["pair-peat"]'));
  // Resume the genuine timer shortly before its month boundary. All orders
  // still go through the ordinary clicked controls while the game is paused.
  return JSON.stringify({...record,userPaused:true,elapsed:beforeBoundary});
}

async function townSales(page) {
  const dialog = page.locator('#action-dialog[open]');
  for(let n=0;n<8 && await dialog.count();n++) {
    await page.locator('[data-action="map-continue"]:visible,#close-dialog:visible').first().tap();
  }
  await dialog.waitFor({state:'hidden'});
  await page.locator('#room-nav [data-room="sales"]').tap();
  await page.locator('#market-board').waitFor();
  await page.waitForFunction(()=>document.querySelector('#scene-root').dataset.room==='sales');
  const town = page.locator('[data-market-shop="town-liquor"]');
  if(!await town.count()) await page.locator('[data-market-stage="-1"]').tap();
  await town.waitFor();
  await page.locator('[data-market-shop="supermarket"]').waitFor();
  await page.locator('[data-market-shop="bar"]').waitFor();
}

async function place(page,shop) {
  const target = page.locator(`[data-market-place="${shop}"]`);
  await target.scrollIntoViewIfNeeded();
  // The placement field is behind the bottles on that same shelf. Use a
  // visible point on the field instead of clicking through a stock button.
  const point = await target.evaluate(element=>{
    const box = element.getBoundingClientRect();
    for(const width of [.96,.9,.75,.5,.25]) {
      for(const height of [.5,.8,.2]) {
        const x = box.width*width, y = box.height*height;
        const hit = document.elementFromPoint(box.left+x,box.top+y);
        if(hit && element.contains(hit)) return {x,y};
      }
    }
    return null;
  });
  assert.ok(point,`No visible placement field for ${shop}`);
  await target.tap({position:point});
}

async function savedOperation(page, action) {
  const before = await snapshot(page), original = await disk(page);
  await action();
  await page.waitForFunction(count=>window.amberPlacement.snapshot().operations.length>count,before.operations.length,{polling:120})
    .catch(async error=>{
      const detail = await page.evaluate(()=>({
        save:document.querySelector('#save-status').textContent,
        market:window.amberPlacement.diagnostics().market
      }));
      throw new Error(JSON.stringify(detail),{cause:error});
    });
  const after = await snapshot(page), committed = await disk(page);
  assert.deepEqual(after.operations.slice(0,-1),before.operations);
  assert.equal(after.operations.length,before.operations.length+1);
  assert.equal(committed.revision,original.revision+1);
  assert.deepEqual(JSON.parse(committed.raw).game.operations,after.operations);
  return after;
}

function destinationCount(state,shop,id) {
  if(shop==='retail') return state.placement.retailByProduct[id] ?? 0;
  return state.storeMarket.byShop[shop][id] ?? 0;
}

async function assertCount(control,count) {
  if(count===0) {
    await control.waitFor({state:'detached'});
    return;
  }
  await control.waitFor();
  assert.equal(await control.locator('.market-count').textContent(),`${count}本`);
}

async function assign(page,productId,shop,portion,count,remaining) {
  const selected = hand(page,productId);
  await selected.tap();
  assert.equal(await selected.getAttribute('aria-pressed'),'true');
  const quantity = page.locator(`[data-market-portion="${portion}"]`);
  await quantity.tap();
  assert.equal(await quantity.getAttribute('aria-pressed'),'true');
  const next = await savedOperation(page,()=>place(page,shop));
  assert.equal(destinationCount(next,shop,productId),count);
  await assertCount(shelf(page,shop,productId),count);
  await assertCount(hand(page,productId),remaining);
  return next;
}

function assertOnlyReserved(before,after) {
  assert.deepEqual(after.core,before.core);
  assert.deepEqual(after.shop,before.shop);
  assert.deepEqual(after.regionalDeliveries,before.regionalDeliveries);
  assert.deepEqual(after.localDistribution,before.localDistribution);
  assert.deepEqual(after.department,before.department);
}

async function oneMonth(page,before) {
  const toggle = page.locator('#toggle-time');
  const paused = JSON.parse((await disk(page)).raw);
  assert.equal(paused.elapsed,beforeBoundary);
  assert.equal(paused.userPaused,true);
  await toggle.tap();
  await page.waitForFunction(()=>document.querySelector('#toggle-time').textContent==='時間を止める' &&
    window.amberPlacement.diagnostics().clockPending);
  assert.equal(JSON.parse((await disk(page)).raw).userPaused,false);
  // The native snapshot clones a long replay. Poll at a bounded interval so
  // verification does not copy that history on every animation frame.
  await page.waitForFunction(month=>window.amberPlacement.snapshot().core.month>month,before.core.month,
    {polling:180,timeout:30000}).catch(async error=>{
    const last = await page.evaluate(()=>({month:window.amberPlacement.snapshot().core.month,
      time:document.querySelector('#time-status').textContent,
      save:document.querySelector('#save-status').textContent,
      diagnostics:window.amberPlacement.diagnostics()}));
    throw new Error(JSON.stringify(last),{cause:error});
  });
  await toggle.tap();
  await page.waitForFunction(()=>document.querySelector('#toggle-time').textContent==='時間を進める' &&
    document.querySelector('#save-status').textContent==='保存済み');
  assert.equal(JSON.parse((await disk(page)).raw).userPaused,true);
  const after = await snapshot(page);
  assert.deepEqual(after.operations.slice(0,before.operations.length),before.operations);
  const added = after.operations.slice(before.operations.length);
  assert.deepEqual(added.map(op=>op.key),['enable-shop-profiles','month','local-direct-decision']);
  // The scheduled shop-profile adoption auto-accepts a contact in this replay.
  assert.equal(added.at(-1).value.decision,'accepted');
  assert.equal(after.core.month,before.core.month+1);
  return after;
}

function saleRows(state) {
  return state.core.lastMonth.sales.map(sale=>({
    shop:sale.shopId ?? 'retail',id:sale.id,count:sale.sold,revenue:sale.revenue
  }));
}

async function checkShopLedger(page,state,shop,newMonthReceipts) {
  await page.locator(`#ledger-shop-${shop}`).tap();
  const detail = page.locator('.ledger-shop-detail');
  await detail.waitFor();
  const history = state.shop.deliveries.filter(receipt=>receipt.shopId===shop);
  const facts = Object.fromEntries(await detail.locator('.copy-fact').evaluateAll(facts=>facts.map(fact=>[
    fact.querySelector('.copy-label').textContent, fact.querySelector('.copy-value').textContent
  ])));
  if(history.length) {
    assert.equal(facts['納品計'],history.reduce((total,receipt)=>total+receipt.count,0)+'本');
    assert.equal(facts['入金'],'£'+history.reduce((total,receipt)=>total+receipt.revenue,0).toFixed(2));
  } else {
    assert.equal(facts['納品計'],undefined);
    assert.equal(facts['入金'],undefined);
    assert.match(await detail.innerText(),/実納品の記録なし/);
  }
  const newest = detail.locator('.shop-history summary').filter({hasText:monthLabel(state.core.month)});
  assert.equal(await newest.count(),newMonthReceipts.length);
  for(const [index,receipt] of newMonthReceipts.entries()) {
    const entry = newest.nth(index);
    assert.match(await entry.textContent(),new RegExp(`(?:^|\\D)${receipt.count}本(?:\\D|$)`));
    await entry.tap();
    assert.match(await entry.locator('..').textContent(),new RegExp('入金 £'+receipt.revenue.toFixed(2).replace('.','\\.')));
  }
  await page.locator('[data-action=comparison-back]').tap();
  await page.locator('#action-dialog[open][data-kind=ledger]').waitFor();
}

cutBrowser('v69 ordinary stores preserve allocations and settle each sale once into saved stock, cash and ledger',async open=>{
  const page = await open(await establishedRecord());
  await townSales(page);
  const initial = await snapshot(page);
  const [old, young] = initial.core.products.filter(product=>product.stock>0);
  assert.deepEqual([old,young].map(p=>[p.id,p.age,p.stock,p.price]),[[15,60,12,23.56],[18,12,21,16]]);
  const direct = initial.localDistribution.offers.find(offer=>offer.storeId==='r-port');
  assert.equal(direct.stock[young.id],3);
  await assertCount(hand(page,old.id),12);
  await assertCount(hand(page,young.id),18);

  await assign(page,old.id,'town-liquor','5',5,7);
  await assign(page,old.id,'supermarket','5',5,2);
  // A five-bottle portion with only two in hand cannot use assigned bottles.
  const allocated = await assign(page,old.id,'retail','5',2,0);
  assert.equal(await hand(page,young.id).getAttribute('aria-pressed'),'true');
  assertOnlyReserved(initial,allocated);
  assert.equal(destinationCount(allocated,'town-liquor',old.id),5);
  assert.equal(destinationCount(allocated,'supermarket',old.id),5);

  const oldTown = shelf(page,'town-liquor',old.id);
  const returnBox = page.locator('.market-return');
  const confirm = page.locator('[data-market-confirm="return"]');
  const reserved = await disk(page);
  await oldTown.tap();
  await confirm.waitFor();
  assert.match(await returnBox.innerText(),/5本/);
  await page.locator('[data-market-cancel]').tap();
  await returnBox.waitFor({state:'detached'});
  const afterCancel = await disk(page);
  assert.equal(afterCancel.revision,reserved.revision);
  assert.ok(afterCancel.raw===reserved.raw,'cancelling a return must not write a save');
  assert.deepEqual(await snapshot(page),allocated);

  await oldTown.tap();
  await confirm.waitFor();
  const returned = await savedOperation(page,()=>confirm.tap());
  await assertCount(oldTown,0);
  await assertCount(hand(page,old.id),5);
  assertOnlyReserved(initial,returned);
  assert.equal(destinationCount(returned,'supermarket',old.id),5);
  assert.equal(destinationCount(returned,'retail',old.id),2);

  await assign(page,old.id,'town-liquor','all',5,0);
  await assign(page,young.id,'retail','1',1,17);
  const before = await assign(page,young.id,'bar','5',5,12);
  assertOnlyReserved(initial,before);
  await page.locator('#room-nav [data-room="warehouse"]').tap();
  await page.waitForFunction(()=>document.querySelector('#scene-root').dataset.room==='warehouse');
  await townSales(page);
  assert.deepEqual(await snapshot(page),before);
  await assertCount(shelf(page,'bar',young.id),5);
  await assertCount(hand(page,young.id),12);

  const after = await oneMonth(page,before);
  // The automatically accepted regional contact can switch the sales board.
  await townSales(page);
  // Independently project sales with the approved venue rates and pure demand rules.
  const venues = ['retail','town-liquor','supermarket','bar'];
  const projected = venues.flatMap(shop=>{
    const rate = shop==='retail' ? 1 : SHOPS.find(entry=>entry.id===shop).rate;
    const items = [old,young].map(product=>({
      ...product, count:destinationCount(before,shop,product.id), price:round(product.price*rate),
      referencePrice:shop==='retail' ? marketValue(product) : NORMAL_SHOP_DEMAND.referencePaidPrice[shop]
    })).filter(product=>product.count>0);
    const plan = planSales(items,shop,before.marketRules.ledgers[shop],{month:after.core.month,seed:before.seed});
    assert.deepEqual(after.marketRules.ledgers[shop],plan.ledger);
    return items.map(item=>{
      const count = plan.sales.find(sale=>sale.id===item.id)?.count ?? 0;
      return {shop,id:item.id,count,revenue:round(item.price*count)};
    }).filter(sale=>shop==='retail' || sale.count>0);
  });
  assert.deepEqual(saleRows(after),projected);
  assert.deepEqual(projected,[
    {shop:'retail',id:old.id,count:1,revenue:23.56},
    {shop:'retail',id:young.id,count:0,revenue:0},
    {shop:'supermarket',id:old.id,count:1,revenue:23.56},
    {shop:'bar',id:young.id,count:1,revenue:17.60}
  ]);
  for(const product of [old,young]) {
    const sales = projected.filter(sale=>sale.id===product.id);
    const sold = sales.reduce((sum,sale)=>sum+sale.count,0);
    const earnings = sales.reduce((sum,sale)=>sum+sale.revenue,0);
    const next = after.core.products.find(item=>item.id===product.id);
    assert.equal(next.stock,product.stock-sold);
    assert.equal(next.sold,product.sold+sold);
    assert.equal(next.revenue,round(product.revenue+earnings));
    for(const shop of venues) {
      const remaining = destinationCount(before,shop,product.id)-(sales.find(sale=>sale.shop===shop)?.count ?? 0);
      assert.equal(destinationCount(after,shop,product.id),remaining);
      await assertCount(shelf(page,shop,product.id),remaining);
    }
  }
  assert.deepEqual(after.localDistribution.offers.find(offer=>offer.id===direct.id),direct);
  await assertCount(hand(page,young.id),12);
  const revenue = round(projected.reduce((sum,sale)=>sum+sale.revenue,0));
  const maintenance = upkeep(before);
  assert.equal(revenue,64.72);
  assert.equal(maintenance,4);
  assert.equal(after.core.lastMonth.revenue,revenue);
  assert.equal(after.core.lastMonth.upkeep,maintenance);
  assert.equal(after.core.lastMonth.bottles,3);
  assert.equal(after.core.cash,round(before.core.cash+revenue-maintenance));
  assert.equal(after.core.totals.revenue,round(before.core.totals.revenue+revenue));
  assert.equal(after.core.totals.upkeep,round(before.core.totals.upkeep+maintenance));
  assert.equal(after.core.totals.costs,before.core.totals.costs);
  assert.equal(after.core.totals.bottlesSold,before.core.totals.bottlesSold+3);

  const receipts = after.shop.deliveries.slice(before.shop.deliveries.length);
  assert.deepEqual(after.shop.deliveries.slice(0,before.shop.deliveries.length),before.shop.deliveries);
  assert.deepEqual(receipts.map(({shopId,productId,count,revenue})=>({shop:shopId,id:productId,count,revenue})),
    projected.filter(sale=>sale.shop!=='retail'));
  assert.equal(new Set(receipts.map(receipt=>receipt.id)).size,2);
  for(const receipt of receipts) {
    assert.equal(receipt.month,after.core.month);
    assert.equal(receipt.releaseId,before.releases.find(release=>release.productId===receipt.productId).id);
    assert.equal(receipt.unitPrice,receipt.revenue/receipt.count);
  }

  const committed = await disk(page);
  assert.deepEqual(JSON.parse(committed.raw).game.operations,after.operations);
  await resume(page);
  await townSales(page);
  assert.deepEqual(await snapshot(page),after);
  const restored = await disk(page);
  const originalRecord = JSON.parse(committed.raw), restoredRecord = JSON.parse(restored.raw);
  const changed = Object.keys(originalRecord).filter(key=>JSON.stringify(originalRecord[key])!==JSON.stringify(restoredRecord[key]));
  assert.ok(changed.every(key=>key==='elapsed'),JSON.stringify({changed,revision:[committed.revision,restored.revision]}));
  assert.ok(restored.revision>=committed.revision);
  await assertCount(hand(page,young.id),12);
  await page.locator('#open-ledger').tap();
  await page.locator('#ledger-section-shops').tap();
  for(const shop of ['town-liquor','supermarket','bar']) {
    await checkShopLedger(page,after,shop,receipts.filter(receipt=>receipt.shopId===shop));
  }
  const afterLedger = await disk(page);
  assert.equal(afterLedger.revision,restored.revision);
  assert.ok(afterLedger.raw===restored.raw,'opening ledger records must not write a save');
},{engine,timeout:120000});
