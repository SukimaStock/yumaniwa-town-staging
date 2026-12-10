import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import * as D from '../partner-orders.mjs';
import {checkRecovery, cutBrowser, denyNextWrite, disk, fillDialog, resume, snapshot} from './v69-cut-browser.mjs';
import {career} from './v69-staff-fixture.mjs';
import {brewingPanelState, manualCards} from '../brewing-cards.mjs';
import {engine, enterDistill, fillingRecord, waitForRoom} from './v69-preparation-browser.mjs';
import {createDistillRoomController} from '../distill-room-controller.mjs';

const BASE='f7ba8023706be803b1711b3e3374b7e1bf83c4d9';
const previous=execFileSync('git',['show',BASE+':works/ambertime/shop-app.mjs'],{encoding:'utf8',maxBuffer:4e6});
assert.equal(createHash('sha256').update(previous).digest('hex'),'604208174263d5a804b92e764a9eba0df76f0cb7b80b8dca95827dc8c8769913','immutable pre-R3 application');
const plain=x=>JSON.parse(JSON.stringify(x));
function oldPreparation(){
 const context={};vm.createContext(context);
 vm.runInContext(previous.split('\n').find(x=>x.startsWith('let distillPrepared=')),context);
 const open=previous.match(/const preparedAtOpen=distillPrepared;distillPrepared=false;/)[0];
 const confirm=previous.match(/if\(a==='flavor-start'&&kind==='flavor-cards'\)\{(.*?)modal=null;/)[1];
 const cancel=previous.match(/distillPrepared=!!\(modal.preparedAtOpen&&confirmed&&confirmed.malt===draft.malt&&confirmed.ferment===draft.ferment\);/)[0];
 const invalidate=previous.split('\n').find(x=>x.includes("if(game.still.phase!=='ready'||confirmedBrewing?.batch"));
 return {
  get confirmation(){return vm.runInContext('confirmedBrewing',context);},
  isPreparedFor(batch){context.batch=batch;return vm.runInContext('distillPrepared&&preparedForDistillation===batch',context);},
  beginEdit(){return vm.runInContext('(function(){'+open+'return preparedAtOpen;})()',context);},
  confirm(cards,batch){Object.assign(context,{game:{core:{lastDistillation:batch}},manualCards:()=>cards});vm.runInContext(confirm,context);},
  cancelEdit(preparedAtOpen,choice,draft){Object.assign(context,{modal:{preparedAtOpen},confirmed:choice,draft});vm.runInContext(cancel,context);},
  clearPrepared(){vm.runInContext('distillPrepared=false;',context);},
  invalidate(phase,batch){context.game={still:{phase},core:{lastDistillation:batch}};vm.runInContext(invalidate,context);},
  reset(){vm.runInContext('distillPrepared=false;confirmedBrewing=null;',context);}
 };
}
const view=controller=>plain({confirmation:controller.confirmation,prepared:[null,undefined,0,1,2,3].map(batch=>controller.isPreparedFor(batch))});
test('R3 confirmation state sequences match pinned original inline statements, including dormant batch and cancellation quirks',()=>{
 const old=oldPreparation(),next=createDistillRoomController(),trace=[];
 const call=(name,...args)=>{assert.deepEqual(plain(next[name](...args)??null),plain(old[name](...args)??null),name);assert.deepEqual(view(next),view(old),name);trace.push(view(next));};
 assert.deepEqual(view(next),view(old));
 for(const batch of [0,1,2])for(const malt of ['plain','peat'])for(const ferment of ['short','long']){
  const cards=Object.freeze({malt,ferment});call('confirm',cards,batch);call('invalidate','ready',batch);
  const saved=next.beginEdit(),oldSaved=old.beginEdit();assert.equal(saved,oldSaved);assert.deepEqual(view(next),view(old));
  call('cancelEdit',saved,{...cards,editable:true},cards);
  call('beginEdit');call('cancelEdit',true,cards,{...cards,malt:malt==='plain'?'peat':'plain'});
  assert.equal(next.confirmation.malt,malt,'changed cancellation retains old confirmed label');
  call('beginEdit');call('cancelEdit',true,cards,cards);
  call('invalidate','distilling',batch);assert.equal(next.confirmation,null);
  call('reset');call('cancelEdit',true,cards,cards);assert.equal(next.isPreparedFor(batch),true,'reset preserves dormant marker exactly as old code');
  call('clearPrepared');call('invalidate','ready',batch+1);call('cancelEdit',false,cards,cards);
 }
 assert(trace.length>100);
});
test('R3 controller reads explicit projection inputs only; confirmation is copied and formal state/save bytes remain unchanged',()=>{
 const state=D.newMarketRulesDistillery(42),raw=D.serializeDistillery(state),cards=Object.freeze(manualCards(state)),controller=createDistillRoomController();
 controller.confirm(cards,state.core.lastDistillation);assert.notEqual(controller.confirmation,cards);assert.deepEqual(controller.confirmation,{...cards,batch:state.core.lastDistillation});
 const confirmation=controller.confirmation;assert.equal(controller.beginEdit(),true);controller.cancelEdit(true,brewingPanelState(state,confirmation),cards);
 assert(controller.isPreparedFor(state.core.lastDistillation));controller.invalidate('ready',state.core.lastDistillation+1);assert.equal(controller.confirmation,null);
 assert.equal(D.serializeDistillery(state),raw);assert.deepEqual(manualCards(state),cards);
 const source=fs.readFileSync(new URL('../distill-room-controller.mjs',import.meta.url),'utf8');
 const forbidden=()=>{throw Error('unexpected effect dependency');};
 const ctx={document:new Proxy({},{get:forbidden}),localStorage:new Proxy({},{get:forbidden}),performance:new Proxy({},{get:forbidden}),setTimeout:forbidden,Date:forbidden};
 const make=vm.runInNewContext(source.replace('export function','function')+'\ncreateDistillRoomController;',ctx),isolated=make();isolated.confirm(cards,0);isolated.beginEdit();isolated.cancelEdit(true,cards,cards);isolated.invalidate('ready',0);isolated.clearPrepared();isolated.reset();
});

const countdown = page => page.locator('#scene-root');
const lever = page => page.locator('#distill-lever');
const brew = page => page.locator('#start-distill');
const dialog = page => page.locator('#action-dialog');
const card = (page, choice) => page.locator('[data-action=flavor-card][data-group=malt][data-id=' + choice + ']');
const ready = page => page.waitForFunction(() => !document.querySelector('#distill-lever').disabled);

async function confirm(page) {
  await page.locator('[data-action=flavor-start]').tap();
  await dialog(page).waitFor({state:'hidden'});
  await ready(page);
}

async function pullLever(page) {
  await lever(page).press('ArrowDown');
  await lever(page).press('ArrowDown');
  await lever(page).press('Enter');
}

async function cancelDialog(page) {
  await page.keyboard.press('Escape');
  await dialog(page).waitFor({state:'hidden'});
}

async function choose(page, value) {
  const before = await disk(page);
  await card(page, value).tap();
  await page.waitForFunction(value => amberPlacement.snapshot().labConnection.cards.malt === value &&
    document.querySelector('[data-group=malt][data-id=' + value + ']').getAttribute('aria-pressed') === 'true', value);
  const after = await disk(page);
  assert.equal(after.revision, before.revision + 1);
  assert.notEqual(after.raw, before.raw);
  assert.equal((await snapshot(page)).operations.at(-1).key, 'flavor-cards');
  return after;
}

cutBrowser('R3 actual root brewing open/card/confirm/cancel preserves formal selection timing and effect order', async open => {
  const page = await open();
  const initial = await disk(page);
  await brew(page).tap();
  assert.deepEqual(await disk(page), initial);
  const peat = await choose(page, 'peat');
  await confirm(page);
  assert.deepEqual(await disk(page), peat);
  assert.match(await brew(page).textContent(), /ピート/);

  await brew(page).tap();
  const plain = await choose(page, 'plain');
  await cancelDialog(page);
  assert.deepEqual(await disk(page), plain);
  assert.match(await brew(page).textContent(), /ピート/, 'cancel preserves the old confirmation label');
  assert.equal(await lever(page).isDisabled(), true);

  await brew(page).tap();
  await choose(page, 'peat');
  await confirm(page);
  await brew(page).tap();
  await choose(page, 'plain');
  const changedBack = await choose(page, 'peat');
  await cancelDialog(page);
  await ready(page);
  assert.deepEqual(await disk(page), changedBack);
  await resume(page);
  assert.equal(await lever(page).isDisabled(), true, 'reload discards the runtime-only confirmation');
  assert.deepEqual(await disk(page), changedBack);
}, {engine});

cutBrowser('R3 actual root countdown, cut, integrated result, cask selection and next batch keep every ordered effect and save', async open => {
  const page = await open();
  await brew(page).tap();
  await confirm(page);
  const initial = await snapshot(page), initialDisk = await disk(page);
  await page.evaluate(() => {
    window.preparationFrames = [];
    const scene = document.querySelector('#scene-root');
    new MutationObserver(records => {
      for (const record of records) if (record.oldValue) preparationFrames.push(record.oldValue);
    }).observe(scene, {attributes:true, attributeFilter:['data-countdown'], attributeOldValue:true});
  });
  await pullLever(page);
  await page.waitForFunction(() => !!document.querySelector('#scene-root').dataset.countdown);
  assert.deepEqual(await disk(page), initialDisk);
  assert.equal((await snapshot(page)).still.phase, 'ready');
  await page.waitForFunction(() => document.body.dataset.phase === 'distilling');
  assert.deepEqual(await page.evaluate(() => [...new Set(preparationFrames)]), ['3', '2', '1']);
  const started = await snapshot(page);
  assert.equal(initial.core.cash - started.core.cash, 120);
  assert.deepEqual(started.core.casks, initial.core.casks);
  assert.deepEqual(started.core.products, initial.core.products);
  assert.equal(started.operations.length, initial.operations.length + 1);
  assert.deepEqual(started.operations.slice(0, -1), initial.operations);
  const startCommit = await disk(page);
  assert.ok(startCommit.revision > initialDisk.revision);
  const startRecord = JSON.parse(startCommit.raw).game;
  assert.equal(startRecord.still.phase, 'distilling');
  assert.equal(startRecord.core.cash, started.core.cash);
  assert.deepEqual(startRecord.operations, started.operations);
  await page.locator('#distill-glass').tap();
  await page.waitForFunction(() => Number.isInteger(amberPlacement.snapshot().still.distillation.collectStart));
  await page.waitForFunction(() => !document.querySelector('#distill-glass').disabled);
  await page.locator('#distill-glass').tap();
  await fillDialog(page);
  const stopped = await snapshot(page), beforeSelect = await disk(page);
  assert.equal(stopped.still.phase, 'filling');
  assert.equal(stopped.operations.filter(operation => operation.key === 'stop').length, 1);
  const resultRecord = JSON.parse(beforeSelect.raw).game;
  assert.equal(resultRecord.still.phase, 'filling');
  assert.deepEqual(resultRecord.operations, stopped.operations);
  await page.locator('[data-action=fill-select][data-id=refill]').tap();
  assert.deepEqual(await disk(page), beforeSelect);
  await page.locator('[data-action=fill][data-id=refill]').tap();
  await waitForRoom(page, 'warehouse');
  const filled = await snapshot(page);
  assert.equal(filled.core.casks.length, 1);
  assert.equal(filled.core.casks[0].batchId, stopped.core.spirit.id);
  assert.equal(stopped.core.cash - filled.core.cash, 100);
  assert.equal(filled.operations.filter(operation => operation.key === 'fill').length, 1);
  const fillRecord = JSON.parse((await disk(page)).raw).game;
  assert.deepEqual(fillRecord.core.casks, filled.core.casks);
  assert.deepEqual(fillRecord.operations, filled.operations);
  await enterDistill(page);
  assert.equal((await snapshot(page)).core.month, filled.core.month);
  assert.equal(await brew(page).isDisabled(), true, 'same month still barred after a successful cask');
  const sameMonth = await disk(page);
  await brew(page).evaluate(button => button.click());
  assert.equal(await dialog(page).isVisible(), false);
  assert.deepEqual(await disk(page), sameMonth);
  if (await page.locator('#toggle-time').textContent() === '時間を進める') {
    await page.locator('#toggle-time').tap();
  }
  await page.waitForFunction(month => amberPlacement.snapshot().core.month > month &&
    !document.querySelector('#start-distill').disabled, filled.core.month);
  assert.equal(await lever(page).isDisabled(), true, 'the next batch needs its own confirmation');
  await brew(page).tap();
  await confirm(page);
}, {engine});

cutBrowser('R3 an otherwise eligible next brew is blocked when the legal reserve is one pound short', async open => {
  const c = await career();
  c.fill();
  do {
    const month = c.game.core.month;
    c.step(c.D.tickDistillery, month);
    assert.equal(c.game.core.month, month + 1);
    assert.ok(month < 100, 'the real clock and maintenance should reach the reserve');
  } while (c.D.canStart(c.game).ok);
  assert.equal(c.game.core.cash, 516);
  assert.equal(c.D.canStart(c.game).minimum, 517);
  assert.equal(c.game.core.casks.length, 1);
  assert.notEqual(c.game.core.lastDistillation, c.game.core.month);
  const page = await open(c.record());
  await enterDistill(page);
  const before = await snapshot(page), durable = await disk(page);
  assert.equal(before.still.phase, 'ready');
  assert.equal(await brew(page).isDisabled(), true);
  assert.equal(await lever(page).isDisabled(), true);
  assert.match(await page.locator('#distill-caption').textContent(), /仕込みとたる・ビンに £517 必要/);
  await brew(page).evaluate(button => button.click());
  assert.equal(await dialog(page).isVisible(), false);
  assert.deepEqual(await snapshot(page), before);
  assert.deepEqual(await disk(page), durable);
}, {engine});

async function fault(page, action) {
  await page.evaluate(action => { window.preparationFault = action; }, action);
}

function modelFaults(bundle) {
  for (const [action, anchor] of [['start', 'function startRangeDistillation(s) {'], ['fill', 'function fillBarrel5(s, type) {']]) {
    assert.equal(bundle.split(anchor).length, 2);
    bundle = bundle.replace(anchor, anchor + `
      if (globalThis.preparationFault === '${action}') {
        globalThis.preparationFault = null;
        throw new Error('QA model ${action}');
      }
    `);
  }
  return bundle;
}

cutBrowser('R3 generic start/stop failures and candidate fill failures retain their distinct memory/save/notice policies', async open => {
  // Existing v69-save-distill-browser and v69-save-rollback-browser exercise
  // transaction/refusal/competition during stop and fill with real persistence.
  for (const mode of ['quota', 'abort', 'stale', 'model']) {
    const page = await open(undefined, mode === 'model' ? {bundle:modelFaults} : undefined);
    await brew(page).tap();
    await confirm(page);
    const before = await snapshot(page), durable = await disk(page);
    let expected = durable;
    if (mode === 'quota') await denyNextWrite(page);
    if (mode === 'stale') {
      await disk(page, durable.raw);
      expected = {...durable, revision:durable.revision + 1};
    }
    if (mode === 'abort') {
      await page.evaluate(() => {
        const transaction = IDBDatabase.prototype.transaction;
        IDBDatabase.prototype.transaction = function(...args) {
          const tx = transaction.apply(this, args);
          if (args[0] === 'records' && args[1] === 'readwrite') {
            window.preparationAborts = (window.preparationAborts ?? 0) + 1;
            if (window.preparationAborts === 2) IDBDatabase.prototype.transaction = transaction;
            tx.objectStore('records').get('@revision').addEventListener('success', () => {
              tx.abort();
            });
          }
          return tx;
        };
      });
    }
    if (mode === 'model') await fault(page, 'start');
    await pullLever(page);
    await page.locator('#storage-notice').waitFor();
    await page.waitForFunction(() => !document.querySelector('#scene-root').dataset.countdown);
    if (mode === 'quota') await checkRecovery(page);
    if (mode === 'abort') assert.equal(await page.evaluate(() => preparationAborts), 2, 'both formal transaction attempts were aborted');
    if (mode === 'stale') assert.match(await page.locator('#storage-notice').textContent(), /別の画面/);
    if (mode === 'model') {
      assert.equal(await page.locator('#storage-notice').textContent(), 'QA model start');
      assert.equal(await page.evaluate(() => preparationFault), null);
      assert.equal(await page.locator('#recovery').isVisible(), false);
      assert.match(await brew(page).textContent(), /ふつう/);
    }
    assert.deepEqual(await snapshot(page), before);
    assert.deepEqual(await disk(page), expected);
    assert.equal(await dialog(page).isVisible(), false);
    assert.equal(await countdown(page).getAttribute('data-countdown'), null);
    await page.close();
  }

  const page = await open(await fillingRecord(), {bundle:modelFaults});
  await fillDialog(page);
  const before = await snapshot(page), durable = await disk(page);
  await page.locator('[data-action=fill-select][data-id=refill]').tap();
  const commit = page.locator('[data-action=fill][data-id=refill]');
  assert.equal(await commit.isEnabled(), true);
  await fault(page, 'fill');
  await commit.tap();
  await page.locator('#dialog-error').waitFor();
  assert.equal(await page.locator('#dialog-error').textContent(), 'QA model fill');
  assert.equal(await page.evaluate(() => preparationFault), null);
  await fillDialog(page);
  await waitForRoom(page, 'distill');
  assert.deepEqual(await snapshot(page), before);
  assert.deepEqual(await disk(page), durable);
}, {engine, timeout:120000});

cutBrowser('R3 hidden, room change, restart and reload preserve preparation boundaries without new formal operations', async open => {
  const {D, step, fill, record} = await career();
  fill();
  step(D.tickDistillery);
  const page = await open(record());
  for (const mode of ['hidden', 'room']) {
    await enterDistill(page);
    await brew(page).tap();
    await confirm(page);
    const initial = await snapshot(page), before = await disk(page);
    await pullLever(page);
    await page.waitForFunction(() => !!document.querySelector('#scene-root').dataset.countdown);
    if (mode === 'room') {
      await page.locator('#room-nav [data-room=warehouse]').tap();
      await waitForRoom(page, 'warehouse');
      await enterDistill(page);
    } else {
      await page.evaluate(() => {
        for (const value of [true, false]) {
          Object.defineProperty(document, 'hidden', {value, configurable:true});
          document.dispatchEvent(new Event('visibilitychange'));
        }
        delete document.hidden;
      });
    }
    await page.waitForFunction(() => !document.querySelector('#scene-root').dataset.countdown);
    assert.deepEqual(await snapshot(page), initial);
    assert.equal((await disk(page)).raw, before.raw);
    await ready(page);
  }
  const confirmed = await disk(page);
  await resume(page);
  await enterDistill(page);
  assert.equal(await lever(page).isDisabled(), true);
  assert.equal((await disk(page)).raw, confirmed.raw);
  await page.close();

  step(D.startRangeDistillation);
  for (let i = 0; i < 88; i++) step(D.distillStep);
  const expired = await open(record());
  await enterDistill(expired);
  const beforeRestart = await snapshot(expired);
  assert.equal(beforeRestart.still.distillation.progress, 88);
  await ready(expired);
  await pullLever(expired);
  await expired.waitForFunction(() => amberPlacement.snapshot().operations.at(-1).key === 'restart-range');
  const restarted = await snapshot(expired);
  assert.equal(restarted.still.distillation.progress, 0);
  assert.equal(restarted.core.cash, beforeRestart.core.cash);
  assert.equal(restarted.operations.length, beforeRestart.operations.length + 1);
  assert.equal(await countdown(expired).getAttribute('data-countdown'), null);
}, {engine});

cutBrowser('R3 restored lawful legacy and automatic staff states keep their bytes and manual input gates', async open => {
  const {formalTraces} = await import('./r0-formal-trace.mjs');
  const staff = formalTraces().find(trace => trace.name === 'staff-monthly-seed42');
  const staffRaw = staff.raws.find(raw => JSON.parse(raw).usual?.reservation?.status === 'active');
  assert.ok(staffRaw);
  const legacy = JSON.parse(fs.readFileSync(new URL('./fixtures/bottling-policy-legacy.json', import.meta.url), 'utf8')).before.raw;
  for (const raw of [legacy, staffRaw]) assert.equal(D.serializeDistillery(D.restoreDistillery(raw)), raw);

  const {D:model, step, fill, record} = await career();
  const id = fill();
  step(model.bottleBranded, id, {name:'AmberTime'}, 1);
  step(model.hireStaff);
  step(model.reserveStaff, id);
  step(model.tickDistillery);
  step(model.beginUsual);
  const page = await open(record());
  await enterDistill(page);
  const active = await snapshot(page), stored = await disk(page);
  assert.equal(active.usual.reservation.status, 'active');
  assert.equal(active.still.phase, 'distilling');
  assert.equal(await lever(page).isDisabled(), true);
  assert.equal(await page.locator('#distill-glass').isDisabled(), true);
  await pullLever(page);
  await page.locator('#distill-glass').evaluate(button => button.click());
  assert.deepEqual(await snapshot(page), active);
  assert.deepEqual(await disk(page), stored);
}, {engine});
