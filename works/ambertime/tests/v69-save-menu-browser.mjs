import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {disk, enterPreview, resume, snapshot} from './v69-cut-browser.mjs';
import {armEconomyFault, assertEconomyFault} from './v69-economy-boundary-browser.mjs';
import {career} from './v69-staff-fixture.mjs';

const key = 'sukimastock.local-ambertime.main.v69';
const legacyKey = 'sukimastock.local-ambertime.placement-trial.v1';
const statusText = page => page.locator('#save-status').textContent();
const diagnostic = page => page.evaluate(() => amberPlacement.diagnostics());
const dialog = page => page.locator('#action-dialog');
const title = page => page.locator('#entry-screen');
const playable = page => page.locator('#open-ledger').waitFor();
const initialized = page => page.locator('#entry-new:enabled').waitFor();
const resetButton = page => page.locator('#aux-panel [data-action=settings-reset]');

async function downloadText(page, button) {
  const [download] = await Promise.all([page.waitForEvent('download'),button.click()]);
  return readFile(await download.path(),'utf8');
}

async function legacyOptions() {
  const {raw} = JSON.parse(await readFile(new URL('./fixtures/placement-established-six.json',import.meta.url),'utf8'));
  return {raw, enter:false, preparePage:page=>page.addInitScript(({legacyKey,raw})=>{
    localStorage.setItem(legacyKey,raw);
  },{legacyKey,raw})};
}

function readRecords(page) {
  return page.evaluate(async () => {
    const db = await new Promise((resolve,reject)=>{
      const open = indexedDB.open('sukimastock.ambertime:'+location.pathname);
      open.onsuccess = () => resolve(open.result);
      open.onerror = () => reject(open.error);
    });
    try {
      const store = db.transaction('records').objectStore('records');
      const read = request => new Promise((resolve,reject)=>{
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      const [keys,values] = await Promise.all([read(store.getAllKeys()),read(store.getAll())]);
      return Object.fromEntries(keys.map((key,index)=>[key,values[index]]));
    } finally {
      db.close();
    }
  });
}

// Expose edges of the shipped closure only in this isolated browser route.
// The application still performs the actual action, save and restoration.
function exposeSaveEdges(source) {
  const anchor = 'if (debugEnabled) window.amberPlacement =';
  const restoredClock = '  elapsed = session.elapsed;';
  assert.equal(source.split(anchor).length,2);
  assert.equal(source.split(restoredClock).length,2);
  return source.replace(restoredClock,restoredClock+`
  if (debugEnabled) window.formalClockRestored = window.saveBoundaryQA.view();`)
  .replace(anchor,`if (debugEnabled) window.saveBoundaryQA = {
    save, candidate: () => saveCandidate(game ?? newNativeGame(seed)), blockedAction: () => act(() => {
      window.saveGateRan = true;
      throw Error('Unconfirmed game accepted an action');
    }), view: () => ({userPaused, elapsed, cash:game.core.cash, count:game.operations.length}),
    advance: (time) => act(s => D.tickDistillery(s), () => {
      window.actionPublication.push({event:'callback',...window.saveBoundaryQA.view()});
    }, null, {paused:false,time})
  };
  ${anchor}`);
}

async function confirmSaveGate(page, original) {
  assert.equal((await diagnostic(page)).sessionActive,false);
  assert.equal(await page.locator('#scene-root').evaluate(node=>node.inert),true);
  assert.equal(await dialog(page).isVisible(),false);
  const attempt = await page.evaluate(async () => {
    const {save,candidate,blockedAction} = window.saveBoundaryQA;
    return [await save(), await candidate(), await blockedAction(), !!window.saveGateRan];
  });
  assert.deepEqual(attempt,[false,false,false,false]);
  assert.deepEqual(await readRecords(page),original);
}

export async function legacySaveGate(open) {
  const {raw,...options} = await legacyOptions();
  const page = await open(undefined,{...options,bundle:exposeSaveEdges});
  await initialized(page);
  const before = await readRecords(page);
  assert.equal(before[legacyKey],raw);
  assert.equal(Object.hasOwn(before,key),false);
  await confirmSaveGate(page,before);

  // The real entry candidate reaches a records transaction. A failed start
  // must return to the protected title and leave every row, revision included.
  await page.locator('#entry-new').tap();
  await page.locator('#entry-confirm-copy').waitFor();
  await armEconomyFault(page,'quota');
  await page.locator('#entry-begin').tap();
  await page.waitForFunction(()=>amberPlacement.diagnostics().entryView === 'error');
  const attempts = await page.evaluate(()=>window.economyFault);
  assert.equal(attempts.length,1);
  assert.equal(attempts[0].aborted,true);
  await confirmSaveGate(page,before);
  await page.reload();
  await initialized(page);
  await confirmSaveGate(page,before);
}

export async function legacyAndBlockedDialogs(open) {
  const {raw,...options} = await legacyOptions();
  const legacyPage = await open(undefined,options);
  await initialized(legacyPage);
  const before = await readRecords(legacyPage);
  assert.match(await legacyPage.locator('#entry-status').textContent(),/以前の開発版の記録/);
  assert.equal(await legacyPage.locator('#entry-continue').isVisible(),false);
  assert.equal(await dialog(legacyPage).isVisible(),false);
  const protectedList = legacyPage.locator('#entry-records [data-protected-records]');
  await protectedList.locator('summary').tap();
  assert.equal(await downloadText(legacyPage,protectedList.locator('button')),raw);
  await legacyPage.locator('#entry-recheck').tap();
  await initialized(legacyPage);
  assert.deepEqual(await readRecords(legacyPage),before);
  await legacyPage.close();

  const c = await career();
  for (let index=0; index<4; index++) {
    c.fill();
    if (index<3) c.step(c.D.tickDistillery,c.game.core.month,{legacyFunds:true});
  }
  for (let month=0; month<24 && !c.game.decisions.length; month++) {
    c.step(c.D.tickDistillery,c.game.core.month,{legacyFunds:true});
  }
  assert.equal(c.game.decisions[0]?.eventId,'funds');
  const page = await open(c.record());
  const decision = page.locator('#action-dialog[open][data-kind=decision]');
  await decision.waitFor();
  const record = await disk(page);
  await armEconomyFault(page,'quota');
  await decision.locator('[data-action=cancel]').tap();
  await assertEconomyFault(page,'quota');
  assert.equal(await downloadText(page,page.locator('#recovery-export')),record.raw);
  await page.locator('#retry-save').tap();
  await page.locator('#recovery').waitFor({state:'hidden'});
  await decision.waitFor();
  const saved = await disk(page);
  assert.equal(saved.revision,record.revision+1);
  assert.equal(saved.raw,record.raw);
}

async function observeActionPublication(page) {
  await page.evaluate(({key})=>{
    const view = window.saveBoundaryQA.view;
    const events = window.actionPublication = [];
    const writes = new WeakSet();
    const transaction = IDBDatabase.prototype.transaction;
    const put = IDBObjectStore.prototype.put;
    IDBDatabase.prototype.transaction = function(...args) {
      const native = transaction.apply(this,args);
      if (native.mode === 'readwrite') native.addEventListener('complete',()=>{
        if (writes.has(native)) events.push({event:'commit',...view()});
      },{once:true});
      return native;
    };
    IDBObjectStore.prototype.put = function(raw,recordKey) {
      if (recordKey === key && this.transaction.db.name === 'sukimastock.ambertime:'+location.pathname) {
        const {userPaused,elapsed} = JSON.parse(raw);
        events.push({event:'write',candidate:{userPaused,elapsed},...view()});
        writes.add(this.transaction);
      }
      return put.call(this,raw,recordKey);
    };
  },{key});
}

export async function actionSaveMetadata(open) {
  const c = await career();
  // A held cask guarantees the month operation has a fee and aging work.
  c.fill();
  const input = c.record();
  const model = JSON.parse(JSON.stringify(c.D.tickDistillery(structuredClone(c.game))));
  for (const mode of ['ok','quota','conflict','refuse','encode']) {
    const page = await open(input,{bundle:exposeSaveEdges});
    const view = () => page.evaluate(()=>window.saveBoundaryQA.view());
    const previous = await disk(page), oldLive = await view(), oldModel = await snapshot(page);
    const targetMonth = oldModel.core.month+1;
    assert.equal(oldLive.userPaused,true);
    assert.equal(oldLive.elapsed,0);
    let competing = previous;
    if (mode === 'conflict') {
      const changed = {...JSON.parse(previous.raw),elapsed:100};
      await disk(page,JSON.stringify(changed));
      competing = await disk(page);
    }
    await observeActionPublication(page);
    if (mode !== 'ok') await armEconomyFault(page,mode,{nextMonth:targetMonth});
    const sent = await page.evaluate(()=>window.saveBoundaryQA.advance(200));
    const trace = await page.evaluate(()=>window.actionPublication);
    if (mode === 'ok') {
      assert.equal(sent,true);
      const record = await disk(page), saved = JSON.parse(record.raw), next = await snapshot(page);
      assert.equal(record.revision,previous.revision+1);
      assert.equal(next.core.month,targetMonth);
      const {revenue,upkeep} = next.core.lastMonth;
      assert.equal(next.core.cash,Math.round((oldModel.core.cash+revenue-upkeep)*100)/100);
      assert.ok(next.core.cash < oldModel.core.cash);
      assert.ok(next.operations.length > oldModel.operations.length);
      assert.deepEqual(next.operations,model.operations);
      const newLive = {userPaused:false,elapsed:200,cash:next.core.cash,count:next.operations.length};
      assert.equal(saved.userPaused,newLive.userPaused);
      assert.equal(saved.elapsed,newLive.elapsed);
      assert.deepEqual(trace,[
        {event:'write',candidate:{userPaused:false,elapsed:200},...oldLive},
        {event:'commit',...oldLive},
        {event:'callback',...newLive}
      ]);
      await resume(page);
      assert.deepEqual(await page.evaluate(()=>window.formalClockRestored),newLive);
      assert.deepEqual(await snapshot(page),next);
      assert.deepEqual(await disk(page),record);
    } else {
      assert.equal(sent,false);
      await assertEconomyFault(page,mode);
      assert.strictEqual(trace.some(entry=>entry.event === 'commit' || entry.event === 'callback'),false);
      assert.deepEqual(await view(),oldLive);
      assert.deepEqual(await snapshot(page),oldModel);
      assert.deepEqual(await disk(page),competing);
      await resume(page);
      assert.deepEqual(await page.evaluate(()=>window.formalClockRestored),
        {...oldLive,elapsed:JSON.parse(competing.raw).elapsed});
      assert.deepEqual(await snapshot(page),oldModel);
      assert.deepEqual(await disk(page),competing);
    }
    await page.close();
  }
}

export async function recoveryExport(open) {
  const c = await career(), caskId = c.fill();
  const page = await open(c.record());
  await page.locator(`#cask-rack [data-cask-id="${caskId}"]`).tap();
  const tasting = page.locator('#action-dialog[open][data-kind=inspect]');
  await tasting.locator('#taste-button').tap();
  await page.waitForFunction(id=>amberPlacement.snapshot().tastingId === id,caskId);
  const before = await snapshot(page), confirmed = await disk(page);
  assert.equal(before.tastingId,caskId);
  assert.equal(before.operations.at(-1).key,'sample');
  await armEconomyFault(page,'quota');
  await tasting.locator('#close-dialog').tap();
  await assertEconomyFault(page,'quota');
  assert.equal(await downloadText(page,page.locator('#recovery-export')),confirmed.raw);
  assert.deepEqual(await snapshot(page),before);
  assert.deepEqual(await disk(page),confirmed);
  await resume(page);
  assert.deepEqual(await snapshot(page),before);
  assert.deepEqual(await disk(page),confirmed);
}

export async function saveMenuStates(open) {
  const empty = await open(undefined,{enter:false});
  await initialized(empty);
  assert.equal(await title(empty).isVisible(),true);
  assert.equal(await empty.locator('#entry-continue').isVisible(),false);
  assert.equal(await empty.locator('#entry-export').isVisible(),false);
  assert.equal((await disk(empty)).raw,undefined);
  assert.doesNotMatch(await statusText(empty),/保存済み/);
  await empty.close();

  const c = await career();
  c.fill();
  const page = await open(c.record(),{enter:false,debug:false});
  await page.locator('#entry-continue:enabled').tap();
  await playable(page);
  const before = await disk(page);
  assert.equal(before.raw,c.record());
  assert.equal(await statusText(page),'保存済み');

  // Use normal gameplay to first open the menu and then change the clock.
  await page.locator('#open-aux-menu').tap();
  await resetButton(page).waitFor();
  assert.equal(await page.locator('#local-export').isVisible(),false);
  await page.locator('#close-dialog').tap();
  await armEconomyFault(page,'quota');
  await page.locator('#toggle-time').tap();
  await page.locator('#retry-save').waitFor();
  assert.match(await page.locator('#storage-notice').innerText(),/保存容量が足りません/);
  assert.equal(await statusText(page),'未保存');
  assert.equal(await downloadText(page,page.locator('#recovery-export')),before.raw);
  assert.deepEqual(await disk(page),before);
  await page.close();

  const preview = await open(c.record());
  const formal = await disk(preview);
  await enterPreview(preview);
  assert.match(await statusText(preview),/試遊中.*保存しません/);
  await preview.locator('#open-aux-menu').tap();
  assert.equal(await preview.locator('#local-export').isVisible(),false);
  assert.deepEqual(await preview.evaluate(()=>window.previewAccess),[]);
  assert.deepEqual(await disk(preview),formal);
}

export async function separatedExportAndReset(open) {
  const c = await career();
  const normal = await open(c.record(),{enter:false,debug:false});
  await normal.locator('#entry-continue:enabled').tap();
  await playable(normal);
  const original = await disk(normal);
  await normal.locator('#open-aux-menu').tap();
  await resetButton(normal).tap();
  assert.equal(await normal.locator('#entry-export').isVisible(),false);
  assert.match(await normal.locator('#entry-confirm-copy').innerText(),/今の記録を消して、はじめから/);
  assert.equal(await normal.locator('#entry-begin').isVisible(),true);
  assert.deepEqual(await disk(normal),original);
  await normal.locator('#entry-back').tap();
  await resetButton(normal).waitFor();
  assert.deepEqual(await disk(normal),original);
  await normal.close();

  const {raw,...legacy} = await legacyOptions();
  const debug = await open(c.record(),legacy);
  await debug.locator('#entry-continue:enabled').waitFor();
  assert.equal(await debug.locator('#entry-transfer').isVisible(),false);
  assert.equal(await downloadText(debug,debug.locator('#entry-export')),c.record());
  await debug.locator('#entry-continue').tap();
  await playable(debug);
  const before = await readRecords(debug);
  await debug.locator('#open-aux-menu').tap();
  const restore = resetButton(debug);
  assert.equal(await restore.evaluate(node=>node.closest('details') === null),true);
  assert.equal(await downloadText(debug,debug.locator('#local-export')),c.record());
  assert.deepEqual(await readRecords(debug),before);
  const archived = debug.locator('#aux-panel [data-protected-records]');
  await archived.locator('summary').tap();
  assert.equal(await downloadText(debug,archived.locator('button')),raw);
  assert.equal(await archived.locator('[data-action=settings-reset]').count(),0);
  assert.equal(await debug.locator('[data-action=market-rules-adopt]').count(),0);
  await restore.tap();
  await debug.locator('#entry-confirm-copy').waitFor();
  assert.equal(await debug.locator('#entry-export').isVisible(),false);
  assert.deepEqual(await readRecords(debug),before);
  await debug.locator('#entry-begin').tap();
  await playable(debug);
  const after = await readRecords(debug);
  assert.equal(after[legacyKey],raw);
  assert.equal(after['@revision'],before['@revision']+1);
  assert.notEqual(after[key],before[key]);
  assert.equal((await snapshot(debug)).core.month,0);

  const empty = await open(undefined,{enter:false});
  await initialized(empty);
  const transfer = empty.locator('#entry-transfer');
  assert.equal(await transfer.isVisible(),true);
  await transfer.locator('summary').tap();
  assert.equal(await transfer.locator('#entry-load-file').isVisible(),true);
  assert.equal(await empty.locator('#entry-records [data-protected-records]').count(),0);
}
