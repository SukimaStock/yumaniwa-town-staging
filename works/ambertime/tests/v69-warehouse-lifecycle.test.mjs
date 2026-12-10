import assert from 'node:assert/strict';
import { ageCask, ageLabel } from '../model.mjs';
import { PARAMETERS } from '../parameters.mjs';
import { cutBrowser, collect, disk, fill, fillDialog, resume, snapshot, start } from './v69-cut-browser.mjs';
import { career } from './v69-staff-fixture.mjs';

const engine = process.env.AMBER_WAREHOUSE_ENGINE ?? 'chromium';
const dialog = page => page.locator('#action-dialog[open]');
const rack = page => page.locator('#cask-rack > *');
const valueFields = ({age, litres, roughness, character, wood, flavor}) => ({
  age, litres, roughness, character, wood, flavor
});
const round = n => Math.round(n * 100) / 100;

function month(c) {
  if (c.game.trade.offer) c.step(c.D.declineOffer);
  assert.equal(c.game.decisions.length,0);
  const prior = c.game.core.month;
  c.step(c.D.tickDistillery);
  assert.equal(c.game.core.month,prior+1);
}

async function agedCareer() {
  const c = await career();
  c.step(c.D.selectFlavorCards,{malt:'peat',ferment:'long'});
  c.step(c.D.startRangeDistillation);
  c.step(c.D.beginCollection);
  for(let i=0;i<28;i++) c.step(c.D.distillStep);
  c.step(c.D.stopDistillation);
  c.step(c.D.fillBarrel,'bourbon');
  for(let i=0;i<37;i++) month(c);
  c.step(c.D.selectFlavorCards,{malt:'plain',ferment:'short'});
  c.fill();
  assert.deepEqual(c.game.core.casks.map(({type,age})=>[type,age]),[
    ['bourbon',37], ['refill',0]
  ]);
  return c.record();
}

async function fullCareer() {
  const c = await career();
  const {D,step} = c;
  // Earn the funds for a fifth in-game batch through ordinary retail. This
  // fixture never changes cash, slots or inventory directly.
  for(let batch=0;batch<3;batch++) {
    const id = c.fill();
    for(let i=0;i<14;i++) month(c);
    step(D.bottleBranded,id,batch===0?{name:'AmberTime'}:{brandId:1});
    const {id:releaseId, productId, brandId} = c.game.releases.at(-1);
    step(D.allocateProduct,{productId,releaseId,brandId,retail:c.game.result.bottles,shopCount:0});
    for(let i=0;i<30 && c.game.core.products.find(p=>p.id===productId)?.stock>0;i++) month(c);
    assert.ok(!c.game.core.products.some(p=>p.id===productId && p.stock>0));
  }
  for(let i=0;i<4;i++) {
    if(i>0) month(c);
    c.fill();
  }
  assert.equal(c.game.core.casks.length,4);
  return c.record();
}

async function room(page, roomName) {
  const intro = page.locator('[data-action=map-continue]:visible');
  if(await intro.count()) await intro.tap();
  await page.locator(`#room-nav [data-room="${roomName}"]`).tap();
  await page.waitForFunction(name=>document.body.dataset.room===name &&
    document.querySelector('#scene-root').dataset.room===name,roomName);
}

async function assertSlots(page, slots) {
  assert.deepEqual(await rack(page).evaluateAll(items=>items.map(item=>
    item.dataset.caskId ? Number(item.dataset.caskId) : null
  )),slots);
  const free = slots.filter(id=>id===null).length;
  assert.equal(await page.locator('#cask-rack .shelf-space').count(),free);
  assert.deepEqual(JSON.parse((await disk(page)).raw).caskSlots,slots);
}

async function inspect(page, cask) {
  const control = page.locator(`#cask-rack [data-cask-id="${cask.id}"]`);
  await control.tap();
  const details = page.locator('#action-dialog[open][data-kind=inspect] #selected-cask');
  await details.waitFor();
  assert.equal(await control.getAttribute('aria-pressed'),'true');
  assert.equal(await details.locator('#amount').textContent(),cask.litres.toFixed(1)+' L');
  assert.equal(await details.locator('#age').textContent(),ageLabel(cask.age));
}

async function close(page) {
  await page.keyboard.press('Escape');
  await dialog(page).waitFor({state:'hidden'});
}

async function waitForWrite(page) {
  await page.waitForFunction(()=>document.querySelector('#save-status').textContent==='保存済み' &&
    window.amberPlacement.diagnostics().canSave);
}

async function toggleClock(page, paused) {
  await page.locator('#toggle-time').tap();
  await page.waitForFunction(pause=>document.querySelector('#toggle-time').textContent===
    (pause ? '時間を進める' : '時間を止める'),paused);
  await waitForWrite(page);
  assert.equal(JSON.parse((await disk(page)).raw).userPaused,paused);
}

cutBrowser('warehouse ages two distinct casks once, including a 37-month cask, and restores their matching details',async open=>{
  const page = await open(await agedCareer());
  await room(page,'warehouse');
  const before = await snapshot(page);
  const [old, fresh] = before.core.casks;
  const slots = [old.id,fresh.id,null,null];
  assert.notDeepEqual(old.flavor.choice,fresh.flavor.choice);
  await assertSlots(page,slots);
  await inspect(page,fresh);
  await close(page);
  await inspect(page,old);
  await close(page);
  await toggleClock(page,false);
  await page.waitForFunction(month=>window.amberPlacement.snapshot().core.month===month+1,before.core.month);
  await toggleClock(page,true);
  const aged = await snapshot(page);
  assert.equal(aged.core.month,before.core.month+1);
  assert.deepEqual(aged.operations.slice(0,-1),before.operations);
  assert.equal(aged.operations.at(-1).key,'month');
  for(const [index,cask] of before.core.casks.entries()) {
    const actual = aged.core.casks[index];
    assert.equal(actual.id,cask.id);
    assert.equal(actual.batchId,cask.batchId);
    assert.deepEqual(valueFields(actual),valueFields(ageCask(cask)));
    assert.ok(actual.litres<cask.litres);
  }
  await resume(page);
  await room(page,'warehouse');
  assert.deepEqual(await snapshot(page),aged);
  await assertSlots(page,slots);
  for(const cask of aged.core.casks) {
    await inspect(page,cask);
    await close(page);
  }
},{engine});

async function openBottling(page,cask) {
  await inspect(page,cask);
  await dialog(page).locator('#open-bottle').tap();
  await page.locator('#action-dialog[open][data-kind=quote]').waitFor();
  assert.equal(await dialog(page).locator('[data-action=bottle]').getAttribute('data-id'),String(cask.id));
}

async function bottle(page, count) {
  const confirm = dialog(page).locator('[data-action=bottle]');
  const before = await snapshot(page);
  // Dispatch two input events in one turn, as with two taps before a save
  // resolves. Both go through the real action listener.
  assert.equal(await confirm.isEnabled(),true);
  await confirm.evaluate(button=>{button.click();button.click();});
  await page.waitForFunction(operations=>window.amberPlacement.snapshot().operations.length>operations,before.operations.length).catch(async error=>{
    const state = await page.evaluate(()=>({kind:document.querySelector('#action-dialog').dataset.kind,
      save:document.querySelector('#save-status').textContent,diagnostics:window.amberPlacement.diagnostics()}));
    throw new Error(JSON.stringify(state),{cause:error});
  });
  await page.locator('body[data-room=sales]').waitFor();
  await dialog(page).waitFor({state:'hidden'});
  await waitForWrite(page);
  const after = await snapshot(page);
  assert.equal(after.result.bottles,count);
  assert.equal(after.operations.length,before.operations.length+1);
  assert.deepEqual(after.operations.slice(0,-1),before.operations);
  const operation = after.operations.at(-1);
  assert.equal(operation.key,'bottle-counted-branded');
  assert.equal(operation.value.count,count);
  assert.deepEqual(JSON.parse((await disk(page)).raw).game.operations,after.operations);
  const handCount = page.locator(`[data-market-release="${after.result.productId}"] .market-count`);
  assert.equal(await handCount.textContent(),`${count}本`);
  const retained = before.core.products.filter(p=>p.stock>0 || before.core.month-p.bottledMonth<=24);
  assert.deepEqual(after.core.products.slice(0,-1),retained);
  return after;
}

function assertBottled(before,after,cask,count) {
  const product = after.core.products.at(-1), release = after.releases.at(-1);
  assert.equal(after.core.cash,round(before.core.cash-count*PARAMETERS.bottlingCost));
  assert.equal(product.stock,count);
  assert.equal(product.sourceId,cask.id);
  assert.equal(product.batchId,cask.batchId);
  assert.equal(product.type,cask.type);
  assert.equal(product.age,cask.age);
  assert.equal(product.cut,cask.cut);
  assert.equal(product.roughness,cask.roughness);
  assert.equal(product.character,cask.character);
  assert.equal(product.wood,cask.wood);
  assert.deepEqual(product.flavor,cask.flavor);
  assert.equal(release.productId,product.id);
  assert.equal(release.caskId,cask.id);
  assert.equal(release.bottles,count);
  assert.equal(release.age,cask.age);
  assert.equal(after.result.litres,round(count*PARAMETERS.bottleLitres));
  assert.deepEqual(after.core.casks.filter(x=>x.id!==cask.id),before.core.casks.filter(x=>x.id!==cask.id));
}

cutBrowser('full warehouse bottles only the chosen cask, frees its slot on exhaustion and reuses that slot',async open=>{
  const page = await open(await fullCareer());
  await room(page,'warehouse');
  const initial = await snapshot(page);
  const [first, chosen, third, fourth] = initial.core.casks;
  const slots = [first.id,chosen.id,third.id,fourth.id];
  await assertSlots(page,slots);

  await inspect(page,first);
  await close(page);
  await room(page,'distill');
  assert.equal(await page.locator('#start-distill').isDisabled(),true);
  assert.match(await page.locator('#distill-caption').textContent(),/4たるで満杯/);
  await room(page,'warehouse');
  assert.equal(await page.locator(`#cask-rack [data-cask-id="${first.id}"]`).getAttribute('aria-pressed'),'true');
  await openBottling(page,chosen);
  const limit = Math.floor((chosen.litres+1e-9)/PARAMETERS.bottleLitres);
  const quantity = dialog(page).locator('#bottle-count');
  const available = (await quantity.locator('option').evaluateAll(options=>options.map(o=>Number(o.value)))).filter(n=>n>0);
  assert.ok(available.includes(limit));
  assert.ok(available.every(n=>n<=limit));
  await quantity.selectOption('1');
  assert.equal(await dialog(page).locator('#bottle-remainder').textContent(),
    `残り ${(chosen.litres-PARAMETERS.bottleLitres).toFixed(2)} L`);
  await close(page);
  assert.deepEqual(await snapshot(page),initial);

  await openBottling(page,chosen);
  await dialog(page).locator('#bottle-count').selectOption('1');
  const partial = await bottle(page,1);
  assertBottled(initial,partial,chosen,1);
  const remaining = partial.core.casks.find(c=>c.id===chosen.id);
  assert.ok(Math.abs(remaining.litres-(chosen.litres-PARAMETERS.bottleLitres))<1e-9);
  assert.deepEqual(valueFields({...remaining,litres:chosen.litres}),valueFields(chosen));
  await room(page,'warehouse');
  await assertSlots(page,slots);

  await openBottling(page,remaining);
  await dialog(page).locator('[data-action=bottle-all]').tap();
  assert.match(await dialog(page).locator('#bottle-remainder').textContent(),/1本未満.*たる終了/);
  const exhausted = await bottle(page,limit-1);
  assertBottled(partial,exhausted,remaining,limit-1);
  assert.ok(!exhausted.core.casks.some(cask=>cask.id===chosen.id));
  const free = [first.id,null,third.id,fourth.id];
  await room(page,'warehouse');
  await assertSlots(page,free);

  // The remaining three casks are still selectable after cold reload. The
  // next actual fill goes into the freed middle slot.
  await resume(page);
  await room(page,'warehouse');
  await assertSlots(page,free);
  assert.deepEqual(await snapshot(page),exhausted);
  await toggleClock(page,false);
  await page.waitForFunction(month=>window.amberPlacement.snapshot().core.month===month+1,exhausted.core.month);
  await toggleClock(page,true);
  await room(page,'distill');
  await start(page);
  await collect(page);
  await page.waitForFunction(()=>!document.querySelector('#distill-glass').disabled);
  await page.locator('#distill-glass').tap();
  await fillDialog(page);
  const pending = await snapshot(page);
  await fill(page);
  await page.locator('body[data-room=warehouse]').waitFor();
  const filled = await snapshot(page), replacement = filled.core.casks.at(-1);
  assert.notEqual(replacement.id,chosen.id);
  assert.equal(replacement.batchId,pending.core.spirit.id);
  await assertSlots(page,[first.id,replacement.id,third.id,fourth.id]);
  await inspect(page,replacement);
},{engine});
