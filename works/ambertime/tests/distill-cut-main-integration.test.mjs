import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import * as D from '../partner-orders.mjs';
import {manualCompletedRuns} from '../distill-learning.mjs';
import {lateRelease,finishExtraction} from './generation-helpers.mjs';
import {host} from './r0-distill-host.mjs';
import {cutBrowser, collectionRecord, start, collect, fillDialog, fill, snapshot,
  resume, disk, denyNextWrite, checkRecovery, enterPreview} from './v69-cut-browser.mjs';
const baselineBytes=fs.readFileSync(new URL('../design/cut-main/model-baseline.json',import.meta.url));
const baseline=JSON.parse(baselineBytes);
const digest=raw=>createHash('sha256').update(raw).digest('hex');
const step=(s,p)=>{while(s.still.distillation.progress<p)s=D.distillStep(s);return s;};
// The historical artifact included old UI/app/test sources as well as formal
// modules. Only the explicit formal model closure stays byte-pinned: UI now has
// behavior/geometry/DOM/cache tests and may be reorganized without hash churn.
const protectedFormalSources=new Set([
 "works/ambertime-flavor-lab-v02/bridge.mjs",
 "works/ambertime-flavor-lab-v02/model.mjs",
 "works/ambertime/aroma-extraction.mjs",
 "works/ambertime/bottle-storage.mjs",
 "works/ambertime/brand-identity.mjs",
 "works/ambertime/brand-reputation.mjs",
 "works/ambertime/character.mjs",
 "works/ambertime/department-projects.mjs",
 "works/ambertime/distiller.mjs",
 "works/ambertime/distillery-parameters.mjs",
 "works/ambertime/distillery.mjs",
 "works/ambertime/economy-parameters.mjs",
 "works/ambertime/economy.mjs",
 "works/ambertime/experiments/reputation/v03/model.mjs",
 "works/ambertime/experiments/reputation/v05/core.mjs",
 "works/ambertime/experiments/reputation/v05/model.mjs",
 "works/ambertime/experiments/town-simulation/v01/model.mjs",
 "works/ambertime/generations.mjs",
 "works/ambertime/lab-flavor.mjs",
 "works/ambertime/market-sales.mjs",
 "works/ambertime/model.mjs",
 "works/ambertime/monthly.mjs",
 "works/ambertime/parallel-parameters.mjs",
 "works/ambertime/parameters.mjs",
 "works/ambertime/partial-bottling.mjs",
 "works/ambertime/partner-orders.mjs",
 "works/ambertime/partner-parameters.mjs",
 "works/ambertime/placement-mode.mjs",
 "works/ambertime/recipe-book.mjs",
 "works/ambertime/shop-demand.mjs",
 "works/ambertime/shop-model.mjs",
 "works/ambertime/store-market.mjs",
 "works/ambertime/town-connection.mjs",
 "works/ambertime/trade-parameters.mjs",
 "works/ambertime/trade.mjs",
 "works/ambertime/wholesale-parameters.mjs",
 "works/ambertime/wholesale-v08.mjs",
 "works/ambertime/wholesale.mjs"
]);
// #849 (678119b0) pinned six approved bar sources. Preserve the original
// cut artifact and 20 byte checks. The author confirmed the following deltas
// on 2026-12-10. These literals are from the reviewed commits, never HEAD.
// #904 d639f541: regional inventory holds and store-market import identity.
// #926 0778bcf4: partner-orders after #852, #903, #904, #907, #909, #923,
// and #926 (dialogue, distribution, replay, staff and offer selection).
const reviewedSourcePins={
  "works/ambertime/market-sales.mjs": "cbf883ec68598f232928b5a1874abb7442cea825f678284f718fe2c7d0772514",
  "works/ambertime/partner-orders.mjs": "bf5444dd396c445540dc66a36dd08f6096d53a3d1afeabff876c86ddb7e83a8e",
  "works/ambertime/placement-mode.mjs": "113661356664de67255961f8c933d954206a239faf8ab8b387456dc786f5b63f",
  "works/ambertime/shop-demand.mjs": "ee9cac7e0f321bea6b7beb5b6627f976e40a9d1522f48bdd16c4ca304e7b4edc",
  "works/ambertime/shop-model.mjs": "b14aaeabce8a55e98dff504d912c72a5b8314dfcd72c82afa36e89f4f89178d3",
  "works/ambertime/store-market.mjs": "4e3014d227e28ea287c08bcfed595dd50263f273603c7f8f534d3481c0abcf14"
};
const withoutImportQueries=s=>s.replace(/((?:from|import)\s*['"])([^'"]+)\?[^'"]+(['"])/g,'$1$2$3');
test('historical baseline is immutable and its 38 formal dependencies stay protected',()=>{
 assert.equal(digest(baselineBytes),'9bdd784a50879b74e4a25c7c54b565122d0be22419075104c5f5046789120261');
 assert.equal(baseline.base,'c927acf16128e0bd4b8096596221c70f9ed69355');assert.equal(baseline.formalSources.length,146);
 const formal=baseline.formalSources.filter(r=>protectedFormalSources.has(r.path));assert.equal(formal.length,38);
 for(const r of formal){
  // Approved merged 3323b4eb changed staff/bottling rules after the old cut
  // snapshot. Its current formal bytes are fixed separately; old20 states below
  // still compare against the original, unmodified raw/hash expectations.
  const expected=r.path==='works/ambertime/partner-orders.mjs'?'ea8f40410bacebcfb8a1c16ec921af095511de6db3732ee3d6f4cf2e9e32346b':r.sha256;
  const current=fs.readFileSync(new URL('../../../'+r.path,import.meta.url),'utf8');
  if(reviewedSourcePins[r.path])assert.equal(digest(current),reviewedSourcePins[r.path],r.path);
  else{
   const beforeBar=execFileSync('git',['show','34c537c17e5a17085fc7a47fdfa6912b5fb1824b:'+r.path],{encoding:'utf8',maxBuffer:4e6});
   assert.equal(digest(beforeBar),expected,r.path+' historical pin');
   assert.equal(withoutImportQueries(current),withoutImportQueries(beforeBar),r.path+' only import cache queries may change');
  }
 }
});
test('four same native cut sequences retain all twenty old state and cold-save bytes',()=>{
 assert.equal(baseline.cases.length,20);
 for(const {start,end,malt} of baseline.cases.filter(x=>x.tag==='before')){
  const rows=baseline.cases.filter(x=>x.start===start&&x.end===end&&x.malt===malt),match=(s,tag)=>{const row=rows.find(x=>x.tag===tag),raw=D.serializeDistillery(s);assert.equal(digest(raw),row.sha256,`${start}→${end} ${tag}`);assert.equal(raw,row.raw);assert.equal(D.serializeDistillery(D.restoreDistillery(raw)),raw);};
  let s=D.selectFlavorCards(D.newMarketRulesDistillery(42),{malt,ferment:'short'});s=D.startRangeDistillation(s);match(s,'before');s=D.beginCollection(step(s,start));match(s,'collect-start');s=D.stopDistillation(step(s,end));match(s,'finished');s=D.fillBarrel(s,'refill');match(s,'filled');s=D.bottleBranded(s,s.core.casks.at(-1).id,{});match(s,'bottled');
 }
});
cutBrowser('04 lever, collection and stop publish exactly one manual run, then one fill',async open=>{
  // Use a real paused session so scheduling cannot skip the 11-step boundary.
  const early=await open(await collectionRecord({width:11}));
  const partial=await snapshot(early), stored=await disk(early);
  assert.equal(partial.still.distillation.progress,11);
  assert.ok(await early.locator('#distill-glass').isDisabled());
  await early.locator('#distill-glass').evaluate(button=>button.click());
  assert.deepEqual(await snapshot(early),partial);
  assert.deepEqual(await disk(early),stored);
  await early.close();

  const page=await open(), initial=await disk(page);
  await start(page);
  await page.waitForFunction(()=>document.querySelector('#scene-root').dataset.countdown);
  assert.equal((await snapshot(page)).still.phase,'ready');
  assert.deepEqual(await disk(page),initial);
  await collect(page);
  const collecting=await snapshot(page);
  assert.equal(collecting.still.phase,'distilling');
  assert.equal(collecting.operations.at(-1).key,'collect-start');
  assert.equal(manualCompletedRuns(collecting),0);
  assert.equal(collecting.core.spirit.flavor,undefined,'the provisional spirit has no final cut yet');
  assert.equal(await page.locator('#action-dialog[open][data-kind=fill]').count(),0);

  const glass=page.locator('#distill-glass');
  await page.waitForFunction(()=>!document.querySelector('#distill-glass').disabled);
  await glass.evaluate(button=>{button.click();button.click();});
  await fillDialog(page);
  const done=await snapshot(page);
  assert.equal(done.still.phase,'filling');
  assert.equal(manualCompletedRuns(done),1);
  assert.equal(done.operations.filter(o=>o.key==='stop').length,1);
  assert.equal(await page.locator('#dialog-title').textContent(),'蒸留結果');
  assert.equal(await page.locator('.fill-heading').textContent(),'たるを選ぶ');
  await fill(page);
  await page.locator('body[data-room=warehouse]').waitFor();
  const filled=await snapshot(page);
  assert.equal(filled.still.phase,'ready');
  assert.equal(filled.core.casks.length,1);
  assert.equal(filled.core.casks[0].batchId,done.core.spirit.id);
  assert.equal(filled.operations.filter(o=>o.key==='fill').length,1);
  await resume(page);
  assert.deepEqual(await snapshot(page),filled);
});
test('cancelling countdown performs no formal operation or save',()=>{
 const h=host(),before=D.serializeDistillery(h.api.game()),stored=h.persisted();h.api.startFromLever();h.api.cancelCountdown();h.api.runCountdown();assert.equal(D.serializeDistillery(h.api.game()),before);assert.equal(h.persisted(),stored);assert.equal(h.writes(),0);assert.equal(manualCompletedRuns(h.api.game()),0);
});
cutBrowser('05 failed start and stop retain the durable game and can recover',async open=>{
  const first=await open(), initial=await snapshot(first), initialDisk=await disk(first);
  await denyNextWrite(first);
  await start(first);
  await checkRecovery(first);
  assert.deepEqual(await snapshot(first),initial);
  assert.deepEqual(await disk(first),initialDisk);
  await resume(first);
  assert.deepEqual(await snapshot(first),initial);
  await first.close();

  const page=await open(await collectionRecord());
  const before=await snapshot(page), stored=await disk(page);
  assert.equal(before.still.distillation.progress,12);
  await denyNextWrite(page);
  await page.locator('#distill-glass').tap();
  await checkRecovery(page);
  assert.deepEqual(await disk(page),stored);
  assert.deepEqual(await snapshot(page),before);
  await resume(page);
  assert.deepEqual(await snapshot(page),before);
  assert.equal(manualCompletedRuns(before),0);
  await page.locator('#distill-glass').tap();
  await fillDialog(page);
  assert.equal(manualCompletedRuns(await snapshot(page)),1);
});

cutBrowser('06 failed fill retains the spirit, protects conflicting records and charges once on retry',async open=>{
  for(const conflict of [false,true]){
    const page=await open(await collectionRecord());
    await page.locator('#distill-glass').tap();
    await fillDialog(page);
    const before=await snapshot(page);
    assert.ok(before.core.spirit);
    if(conflict) await disk(page,await collectionRecord({width:20}));
    else await denyNextWrite(page);
    const stored=await disk(page);
    await fill(page);
    await checkRecovery(page,conflict?'conflict':DOMException.QUOTA_EXCEEDED_ERR);
    assert.deepEqual(await snapshot(page),before);
    assert.deepEqual(await disk(page),stored);
    await resume(page);
    if(conflict){
      assert.equal((await snapshot(page)).still.distillation.progress,20);
    }else{
      await fillDialog(page);
      assert.deepEqual(await snapshot(page),before);
      await fill(page);
      await page.locator('body[data-room=warehouse]').waitFor();
      const after=await snapshot(page);
      assert.equal(before.core.cash-after.core.cash,100);
      assert.equal(after.core.spirit,null);
      assert.equal(after.core.casks.length,before.core.casks.length+1);
      assert.equal(after.core.casks[0].batchId,before.core.spirit.id);
      assert.equal(after.operations.filter(o=>o.key==='fill').length,1);
      await resume(page);
      assert.deepEqual(await snapshot(page),after);
    }
    await page.close();
  }
});

cutBrowser('07 preview reaches a real manual fill without accessing or replacing the formal record',async open=>{
  const page=await open(), formal=await snapshot(page), stored=await disk(page);
  await enterPreview(page);
  assert.notEqual((await snapshot(page)).seed,formal.seed);
  await start(page);
  await collect(page);
  await page.locator('#distill-glass').tap();
  await fillDialog(page);
  assert.equal(manualCompletedRuns(await snapshot(page)),1);
  await fill(page);
  await page.locator('body[data-room=warehouse]').waitFor();
  assert.equal((await snapshot(page)).core.casks.length,1);
  assert.equal(await page.locator('#save-status').textContent(),'試遊中 · 保存しません');
  assert.deepEqual(await page.evaluate(()=>window.previewAccess),[]);
  await resume(page);
  assert.deepEqual(await disk(page),stored);
  assert.deepEqual(await snapshot(page),formal);
});
test('guidance follows each formal game through runs one to three and reload, with no presentation mutations',()=>{
 let s=D.newMarketRulesDistillery(42);for(let n=0;n<=3;n++){const h=host({state:s,restored:true});const raw=D.serializeDistillery(s);assert.equal(manualCompletedRuns(h.api.game()),n);const tools=h.api.tools();assert.equal(tools.showLeverArrow,n<3);assert.equal(tools.guideDistance,n===0?9:n<3?6:0);for(let i=0;i<5;i++)h.api.tools();assert.equal(D.serializeDistillery(h.api.game()),raw);assert.equal(Object.hasOwn(h.api.game(),'completedRuns'),false);if(n<3){s=D.startRangeDistillation(s);s=D.stopDistillation(step(D.beginCollection(s),12));s=D.tickDistillery(D.fillBarrel(s,'refill'));s=D.restoreDistillery(D.serializeDistillery(s));}}
 assert.equal(manualCompletedRuns(D.newMarketRulesDistillery(42)),0);
});
test('automatic queued/cancelled/completed batches never count; generation handover never resets guidance',()=>{
 let s=D.fillBarrel(D.stopDistillation(step(D.startDistillation(D.newUsualDistillery(42)),65)),'refill');s=D.tickDistillery(s);const count=manualCompletedRuns(s),queued=D.reserveUsual(s);assert.equal(manualCompletedRuns(queued),count);assert.equal(manualCompletedRuns(D.cancelUsual(queued)),count);s=D.beginUsual(queued);const h=host({state:s});assert.equal(h.api.tools().leverEnabled,false);const before=D.serializeDistillery(h.api.game());h.api.startFromLever();h.api.runCountdown();assert.equal(D.serializeDistillery(h.api.game()),before);while(s.usual.reservation)s=D.distillStep(s);assert.equal(s.operations.at(-1).key,'complete-usual');assert.equal(manualCompletedRuns(D.restoreDistillery(D.serializeDistillery(s))),count);
 let generation=finishExtraction(D.startDistillation(lateRelease()));assert.equal(D.generationStatus(generation).phase,'review');generation=D.handoverGeneration(generation,1);assert.equal(D.generationStatus(generation).id,2);assert.equal(manualCompletedRuns(generation),3);assert.equal(host({state:generation}).api.tools().showLeverArrow,false);
});

// Each historical row starts a separate process: no previous row can supply a
// warm projection checkpoint. Keep original raw fixture bytes unchanged.
test('all twenty immutable cut saves replay in twenty independent cold processes',()=>{
 const script=`import fs from 'node:fs';import * as D from ${JSON.stringify(new URL('../partner-orders.mjs',import.meta.url).href)};process.stdout.write(D.serializeDistillery(D.restoreDistillery(fs.readFileSync(0,'utf8'))));`;
 assert.equal(baseline.cases.length,20);for(const row of baseline.cases){assert.equal(digest(row.raw),row.sha256);assert.equal(execFileSync(process.execPath,['--input-type=module','-e',script],{input:row.raw,encoding:'utf8',maxBuffer:8e6}),row.raw,`${row.start}→${row.end}/${row.tag} cold`);}
});
