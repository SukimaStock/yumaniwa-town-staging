import assert from 'node:assert/strict';
import {checkRecovery, collect, cutBrowser, disk, enterPreview, fill, fillDialog, resume, snapshot, start} from './v69-cut-browser.mjs';

const shadowQuery = '&shadow=1';
const browserOptions = {engine:process.env.AMBER_SAVE_ENGINE ?? 'chromium'};

function probeBundle(source) {
  const report = '  window.amberShadow =';
  const validate = '    const text2 = sessionText(next, paused, time, slots, ledger, history5);';
  for (const marker of [report,validate]) assert.equal(source.split(marker).length,2,marker);
  return source.replace(report, `
    if (shadowObserver) {
      const observe = shadowObserver.observe.bind(shadowObserver);
      shadowObserver.observe = (before, next) => {
        if (next.operations.length !== before.operations.length) {
          const trace = window.saveShadowTrace;
          trace.observations.push({before:before.operations.length, next:next.operations, write:trace.commits.at(-1)});
          if (trace.fault === "observer") {
            trace.hits.push(trace.fault);
            trace.fault = null;
            throw Error("test observer exception");
          }
        }
        return observe(before, next);
      };
    }
` + report).replace(validate, `
    if (window.saveShadowTrace.fault === "validation") {
      window.saveShadowTrace.hits.push("validation");
      window.saveShadowTrace.fault = null;
      throw Error("test candidate validation exception");
    }
` + validate);
}

async function preparePage(page) {
  await page.addInitScript(() => {
    const key = 'sukimastock.local-ambertime.main.v69';
    const transactions = new WeakMap();
    const trace = window.saveShadowTrace = {fault:null, commits:[], hits:[], observations:[]};
    const transaction = IDBDatabase.prototype.transaction;
    IDBDatabase.prototype.transaction = function(...args) {
      const tx = transaction.apply(this,args);
      if (this.name === 'sukimastock.ambertime:'+location.pathname && tx.mode === 'readwrite') {
        const pending = {};
        transactions.set(tx,pending);
        tx.addEventListener('complete',() => {
          if (pending.raw !== undefined) trace.commits.push(pending);
        });
      }
      return tx;
    };
    const put = IDBObjectStore.prototype.put, get = IDBObjectStore.prototype.get;
    IDBObjectStore.prototype.put = function(value, name) {
      const pending = transactions.get(this.transaction);
      if (pending && name === key) {
        if (['quota','write'].includes(trace.fault)) {
          const fault = trace.fault;
          trace.hits.push(fault);
          trace.fault = null;
          if (fault === 'quota') throw new DOMException('test formal quota','QuotaExceededError');
          throw Error('test formal write exception');
        }
        pending.raw = value;
      }
      if (pending && name === '@revision') pending.revision = value;
      return put.call(this,value,name);
    };
    IDBObjectStore.prototype.get = function(name) {
      const request = get.call(this,name);
      if (name === key && transactions.get(this.transaction)?.raw !== undefined && trace.fault === 'readback') {
        trace.hits.push('readback');
        trace.fault = null;
        Object.defineProperty(request,'result',{get:() => 'test readback mismatch'});
      }
      return request;
    };
  });
}

const options = {search:shadowQuery, preparePage, bundle:probeBundle};
const report = page => page.evaluate(() => amberShadow.report());
const trace = page => page.evaluate(() => window.saveShadowTrace);
const fault = (page,name) => page.evaluate(name => { window.saveShadowTrace.fault = name; },name);
const resumeRecovery = async page => {
  await page.locator('#retry-save').tap();
  await page.locator('#recovery').waitFor({state:'hidden'});
  assert.equal(await page.evaluate(() => amberPlacement.diagnostics().canSave),true);
};
async function waitForObservation(page) {
  await page.waitForFunction(() => window.saveShadowTrace.observations.length > 0);
  const [{before,next,write}] = (await trace(page)).observations;
  assert.ok(write,'the IndexedDB completion callback ran before the observer');
  assert.ok(Number.isInteger(write.revision));
  assert.ok(next.length > before);
  assert.deepEqual(JSON.parse(write.raw).game.operations,next);
  return {before,next,write};
}

cutBrowser('v69 shadow observes a durable operation, leaves the cursor intact on write failures, then advances on retry', async open => {
  const page = await open(undefined,options);
  const initial = await report(page);
  assert.equal(initial.status,'active');
  assert.equal(initial.state.commits,0);

  const failures = ['quota','write','readback','validation'];
  for (const [index,name] of failures.entries()) {
    const saved = await disk(page), game = await snapshot(page);
    await fault(page,name);
    await start(page);
    if (name === 'quota') await checkRecovery(page);
    else {
      await page.locator('#retry-save').waitFor();
      const {canSave,lastSaveError} = await page.evaluate(() => amberPlacement.diagnostics());
      assert.equal(canSave,false);
      assert.match(lastSaveError.message,{write:/test formal write/,readback:/書き込んだ記録が一致/,validation:/test candidate validation/}[name]);
    }
    assert.deepEqual((await trace(page)).hits,failures.slice(0,index+1));
    assert.deepEqual((await trace(page)).observations,[]);
    assert.deepEqual(await report(page),initial);
    assert.deepEqual(await disk(page),saved);
    assert.deepEqual(await snapshot(page),game);
    await resumeRecovery(page);
    assert.deepEqual((await trace(page)).observations,[]);
    assert.equal((await report(page)).state.commits,0);
    assert.equal((await disk(page)).raw,saved.raw);
  }

  const saved = await disk(page);
  await start(page);
  const {write,next} = await waitForObservation(page);
  assert.equal(write.revision,saved.revision+1);
  assert.equal(next.filter(op => /^(start|range-start)$/.test(op.key)).length,1);
  const observed = await report(page);
  assert.equal(observed.status,'active');
  assert.ok(observed.state.commits >= 1);
  assert.ok(observed.state.nativeCursor.operations >= next.length);
},browserOptions);

cutBrowser('v69 observer exception leaves the already committed operation recoverable', async open => {
  const page = await open(undefined,options);
  const initial = await disk(page);
  assert.equal((await report(page)).status,'active');
  await fault(page,'observer');
  await start(page);
  const {write,next} = await waitForObservation(page);
  assert.deepEqual(await report(page),{status:'stopped',error:'test observer exception'});
  assert.deepEqual((await trace(page)).hits,['observer']);
  assert.equal(write.revision,initial.revision+1);
  const {canSave,lastSaveError} = await page.evaluate(() => amberPlacement.diagnostics());
  assert.equal(canSave,true);
  assert.equal(lastSaveError,null);
  assert.equal(await page.locator('#recovery').isVisible(),false);
  const saved = await disk(page);
  assert.ok(saved.revision >= write.revision);
  assert.deepEqual(JSON.parse(saved.raw).game.operations.slice(0,next.length),next);
  await resume(page);
  assert.deepEqual((await snapshot(page)).operations.slice(0,next.length),next);
},browserOptions);

cutBrowser('v69 rejects a stale revision before advancing shadow', async open => {
  const page = await open(undefined,options);
  const initial = await report(page);
  assert.equal(initial.status,'active');
  const saved = await disk(page);
  // An independent IndexedDB connection changes the revision even though
  // the bytes are identical. The stale session must still reject the write.
  await disk(page,saved.raw);
  const newer = {raw:saved.raw,revision:saved.revision+1};
  assert.deepEqual(await disk(page),newer);
  await start(page);
  await checkRecovery(page,'conflict');
  assert.deepEqual(await report(page),initial);
  assert.deepEqual((await trace(page)).observations,[]);
  assert.deepEqual(await disk(page),newer);
  await resume(page);
  assert.deepEqual(await disk(page),newer);
  assert.deepEqual((await snapshot(page)).operations,JSON.parse(saved.raw).game.operations);
},browserOptions);

cutBrowser('v69 preview performs a real distillation and fill with formal faults and shadow configured but dormant', async open => {
  const page = await open(undefined,options);
  const formal = await disk(page), original = await snapshot(page);
  assert.equal((await report(page)).status,'active');
  await enterPreview(page,shadowQuery);
  assert.equal(await page.evaluate(() => typeof window.amberShadow),'undefined');
  await fault(page,'quota');
  await start(page);
  await collect(page);
  await page.waitForFunction(() => !document.querySelector('#distill-glass').disabled);
  await page.locator('#distill-glass').tap();
  await fillDialog(page);
  await fill(page);
  await page.locator('body[data-room=warehouse]').waitFor();
  const state = await snapshot(page);
  assert.equal(state.operations.filter(op => op.key === 'fill').length,1);
  assert.equal(state.core.casks.length,1);
  const [cask] = state.core.casks;
  const dialog = page.locator('#action-dialog[open]');
  await page.locator('#open-ledger').tap();
  await dialog.locator('[data-action=ledger-section][data-id=aging]').tap();
  await dialog.locator(`[data-action=ledger-cask-open][data-id="${cask.id}"]`).tap();
  assert.match(await dialog.locator('.ledger-cask-detail').innerText(),/原酒/);
  assert.ok((await dialog.locator('.ledger-cask-detail').innerText()).includes(cask.litres.toFixed(1)+' L'));
  assert.equal(await page.locator('#save-status').textContent(),'試遊中 · 保存しません');
  assert.deepEqual(await page.evaluate(() => window.previewAccess),[]);
  assert.deepEqual(await trace(page),{fault:'quota', commits:[], hits:[], observations:[]});
  await resume(page);
  assert.deepEqual(await disk(page),formal);
  assert.deepEqual(await snapshot(page),original);
},browserOptions);
