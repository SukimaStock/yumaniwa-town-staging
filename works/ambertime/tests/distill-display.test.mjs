import test from 'node:test';
import assert from 'node:assert/strict';
import * as D from '../partner-orders.mjs';
import {distillationReadout,distillationView} from '../spirit-view.mjs';
import {computeViewport,layoutScene,projectRect,hitTest,collectionGeometry} from '../canvas-layout.mjs';
import {cutBrowser,collectionRecord,snapshot,fillDialog,fill,resume,disk} from './v69-cut-browser.mjs';
const step=(s,n)=>{while(s.still.distillation.progress<n)s=D.distillStep(s);return s;};

test('no result before first tap or a staff recipe future start, quantity-only from first tap',()=>{
 let s=D.startRangeDistillation(D.newConnectedDistillery(42));
 assert.equal(distillationReadout(s),null);assert.equal(distillationReadout(step(s,40)),null);
 const future=structuredClone(s);future.still.distillation.collectStart=24;assert.equal(distillationReadout(future),null);
 s=D.beginCollection(s);const zero=distillationReadout(s);assert.equal(zero.phase,'estimate');assert.deepEqual(zero.axes,[]);assert.equal(zero.phrase,'');
 s=step(s,1);assert.equal(distillationReadout(s).phase,'estimate');assert.equal(distillationView(s).phase,'collecting','old forecast API unchanged before minimum width');
});

test('three ranges show existing current-stop yield, confirmed flavor only after tap; saves untouched',()=>{
 for(const [start,end] of [[0,12],[24,52],[74,99]]){
  let s=D.startRangeDistillation(D.newConnectedDistillery(42));s=D.beginCollection(step(s,start));s=step(s,end);
  const before=D.serializeDistillery(s),estimate=distillationReadout(s);
  assert.equal(estimate.phase,'estimate');assert.deepEqual(estimate.axes,[]);assert.equal(estimate.phrase,'');
  for(let i=0;i<5;i++)assert.deepEqual(distillationReadout(s),estimate);
  assert.equal(D.serializeDistillery(s),before);assert.deepEqual(distillationReadout(D.restoreDistillery(before)),estimate);
  const stopped=D.stopDistillation(s),confirmed=distillationReadout(stopped);
  assert.equal(estimate.litres,stopped.core.spirit.litres);assert.equal(confirmed.phase,'confirmed');assert.equal(confirmed.axes.length,2);assert(confirmed.phrase);
  assert.deepEqual(confirmed,distillationView(stopped));assert.deepEqual(D.fillBarrel(stopped,'refill').core.casks[0].flavor,stopped.core.spirit.flavor);
 }
});

test('lever and moving glass have their current hit targets at all three phone widths',()=>{
 for(const width of [360,375,390])for(const dpr of [1,2,3])for(const glassPosition of [0,1]){
  const v=computeViewport({width,height:568,dpr}),controls=layoutScene({room:'distill',tools:{glassPosition}}).controls;
  const lever=controls.find(c=>c.key==='distill-lever'),glass=controls.find(c=>c.key==='distill-glass');
  assert.deepEqual([lever.x,lever.y,lever.w,lever.h],[285,279,60,66]);assert.deepEqual([glass.x,glass.y,glass.w,glass.h],[glassPosition===0?165:228,333,54,54]);
  for(const r of [lever,glass]){const p=projectRect(v,r);assert(p.width>=44&&p.height>=44);assert(p.x>=0&&p.y>=0&&p.x+p.width<=width&&p.y+p.height<=568);assert.equal(hitTest(controls,r.x+r.w/2,r.y+r.h/2)?.key,r.key);}
 }
 const bar=collectionGeometry({current:.7,start:.2,end:.7});assert.deepEqual([bar.x,bar.y,bar.w,bar.h],[60,393,240,6]);assert.equal(bar.rangeEnd,.7);
});

cutBrowser('08 current and legacy cuts open the result with the correct spirit and selectable casks',async open=>{
  for(const legacy of [false,true]){
    const page=await open(await collectionRecord({legacy,width:legacy?18:24}));
    const before=await snapshot(page);
    await page.locator('#distill-glass').tap();
    await fillDialog(page);
    const result=await snapshot(page), spirit=result.core.spirit, choice=spirit.flavor.choice;
    assert.equal(result.still.phase,'filling');
    assert.equal(result.core.cash,before.core.cash);
    assert.deepEqual(result.core.casks,before.core.casks);
    assert.equal(choice.start,legacy?10/69:0);
    assert.equal(choice.end,legacy?28/69:24/99);
    assert.equal(await page.locator('#dialog-title').textContent(),'蒸留結果');
    assert.equal(await page.locator('.fill-volume').textContent(),'原酒 '+spirit.litres.toFixed(1)+' L');
    assert.ok((await page.locator('.fill-result-phrase').textContent()).trim());
    assert.equal(await page.locator('.fill-heading').textContent(),'たるを選ぶ');
    await page.locator('[data-action=fill-select][data-id=bourbon]').tap();
    await page.locator('[data-action=map-open]').tap();
    assert.match(await page.locator('.fm-cards').textContent(),legacy?/旧製法 14〜41％/:/0〜24％/);
    await page.locator('#close-dialog').tap();
    await fillDialog(page);
    assert.ok(await page.locator('[data-action=fill][data-id=bourbon]').isEnabled());
    assert.deepEqual(await snapshot(page),result);
    await page.locator('[data-action=cancel]').tap();
    await page.locator('#action-dialog').waitFor({state:'hidden'});
    assert.deepEqual(await snapshot(page),result);
    await page.close();
  }
});

cutBrowser('09 reload recovers the unfilled spirit and lets the player fill it exactly once',async open=>{
  const page=await open(await collectionRecord());
  await page.locator('#distill-glass').tap();
  await fillDialog(page);
  const before=await snapshot(page), stored=await disk(page);
  assert.ok(before.core.spirit);
  await resume(page);
  await fillDialog(page);
  assert.deepEqual(await snapshot(page),before);
  assert.deepEqual(await disk(page),stored);
  await fill(page);
  await page.locator('body[data-room=warehouse]').waitFor();
  const after=await snapshot(page);
  assert.equal(after.core.spirit,null);
  assert.equal(after.core.cash,before.core.cash-100);
  assert.equal(after.core.casks.length,1);
  assert.equal(after.core.casks[0].batchId,before.core.spirit.id);
  await resume(page);
  assert.deepEqual(await snapshot(page),after);
  assert.equal(await page.locator('#action-dialog[data-kind=fill]').isVisible(),false);
});
