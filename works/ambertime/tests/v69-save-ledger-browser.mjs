import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import {checkRecovery, cutBrowser, disk, resume} from './v69-cut-browser.mjs';
import {PARAMETERS} from '../parameters.mjs';
import {career} from './v69-staff-fixture.mjs';

const engine = process.env.AMBER_SAVE_LEDGER_ENGINE ?? 'chromium';
const formalKey = 'sukimastock.local-ambertime.main.v69';
const targetUpgrade = 'enable-auto-supply';

function replaceOnce(source, anchor, replacement) {
  assert.equal(source.split(anchor).length,2,anchor);
  return source.replace(anchor,replacement);
}

function readProbe(source) {
  const debug = 'if (debugEnabled) window.amberPlacement =';
  return replaceOnce(source,debug,`if (debugEnabled) window.readSavePublications = () =>
    structuredClone({game, caskSlots, recentLedger, historyRecord, recallRecord, pendingRecall,
      committedSession, lastSavedText});
  ${debug}`);
}

function bootProbe(source) {
  const beforeHistory = 'function candidateHistory(next) {';
  const advance = 'function advanceRecentLedger(before2, after, ledger) {';
  const debug = 'if (debugEnabled) window.amberPlacement =';
  source = replaceOnce(source,debug,`const nativeInstallSession = installSession;
  installSession = async function(...args) {
    const result = await nativeInstallSession(...args);
    window.bootInstallFinished = true;
    return result;
  };
  ${debug}`);
  source = replaceOnce(source,advance,`${advance}
    if (window.bootDisplayProbe) window.bootLedgerInputs.push({
      committedGame: before2 === committedSession.game,
      committedLedger: ledger === committedSession.recentLedger,
      displayGame: before2 === game,
      displayLedger: ledger === recentLedger,
      previous: structuredClone(before2.operations), candidate: structuredClone(after.operations)
    });`);
  return replaceOnce(readProbe(source),beforeHistory,`
  const nativeCandidateLedger = candidateLedger;
  candidateLedger = function(next) {
    if (next.operations.at(-1)?.key !== "${targetUpgrade}") return nativeCandidateLedger(next);
    // Recreate the old display-ahead condition with the real projected facts
    // for the next upgrade. Only the ledger builder sees the temporary display.
    const displayed = advanceRecentLedger(committedSession.game, next, committedSession.recentLedger);
    const originalGame = game, originalLedger = recentLedger;
    try {
      game = next;
      recentLedger = displayed;
      window.bootDisplayProbe = true;
      return nativeCandidateLedger(next);
    } finally {
      window.bootDisplayProbe = false;
      game = originalGame;
      recentLedger = originalLedger;
    }
  };
  ${beforeHistory}`);
}

async function traceWrites(page, {quotaAt, holdAt} = {}) {
  await page.addInitScript(({formalKey,quotaAt,holdAt})=>{
    window.bootLedgerInputs = [];
    const trace = window.formalLedgerWrites = [];
    const put = IDBObjectStore.prototype.put;
    const revisions = new WeakMap();
    IDBObjectStore.prototype.put = function(raw,key) {
      if (this.name !== 'records' || this.transaction.mode !== 'readwrite' ||
          this.transaction.db.name !== 'sukimastock.ambertime:' + location.pathname) {
        return put.call(this,raw,key);
      }
      const tx = this.transaction;
      if (!revisions.has(tx)) revisions.set(tx,{});
      const revision = revisions.get(tx);
      if (key === '@revision') revision.value = raw;
      if (key !== formalKey) return put.call(this,raw,key);
      const operation = JSON.parse(raw).game.operations.at(-1)?.key;
      const quota = operation === quotaAt && !sessionStorage.getItem('qa-ledger-quota-injected');
      const entry = {raw, operation, committed:false, quota};
      trace.push(entry);
      if (quota) {
        sessionStorage.setItem('qa-ledger-quota-injected','1');
        throw new DOMException('QA formal ledger quota','QuotaExceededError');
      }
      const request = put.call(this,raw,key);
      tx.addEventListener('complete',()=>{
        entry.committed = true;
        entry.revision = revision.value;
      },{once:true});
      if (operation === holdAt) {
        // Queue native reads to keep the real transaction alive after its
        // candidate put succeeds. The writer must await its actual completion.
        const gate = window.saveLedgerGate = {entered:false, released:false};
        const keepOpen = () => {
          if (!gate.released) this.get(formalKey).onsuccess = keepOpen;
        };
        request.addEventListener('success',()=>{
          gate.entered = true;
          keepOpen();
        },{once:true});
      }
      return request;
    };
  },{formalKey,quotaAt,holdAt});
}

const read = page => page.evaluate(()=>window.readSavePublications());
const writes = page => page.evaluate(()=>window.formalLedgerWrites);
const rawState = raw => {
  const saved = JSON.parse(raw);
  return {version:saved.version, month:saved.game.core.month,
    operation:saved.game.operations.at(-1)?.key, count:saved.game.operations.length};
};
function checkDisk(actual, expected) {
  assert.equal(actual.revision,expected.revision);
  assert.ok(actual.raw === expected.raw,
    `formal bytes differ: actual ${JSON.stringify(rawState(actual.raw))}, expected ${JSON.stringify(rawState(expected.raw))}`);
}
const restored = page => page.waitForFunction(()=>window.amberPlacement?.diagnostics().canSave &&
  !document.querySelector('#game').hidden &&
  document.querySelector('#save-status').textContent === '保存済み');

function checkProjections(state,saved) {
  for (const field of ['caskSlots','recentLedger','historyRecord','recallRecord']) {
    assert.deepEqual(state[field],saved[field],field);
    assert.deepEqual(state.committedSession[field],saved[field],`committed ${field}`);
  }
  assert.deepEqual(state.game,state.committedSession.game);
  assert.deepEqual(state.game.operations,saved.game.operations);
  assert.equal(state.game.seed,saved.game.seed);
}

function preservedLedger(saved, original) {
  const ledger = saved.recentLedger;
  assert.equal(ledger.operationCount,saved.game.operations.length);
  assert.deepEqual({...ledger,operationCount:original.operationCount},original);
  const casks = [...ledger.active,...ledger.ended].map(cask=>cask.caskId);
  const batches = ledger.manuals.map(manual=>manual.source.batchId);
  assert.equal(new Set(casks).size,casks.length);
  assert.equal(new Set(batches).size,batches.length);
}

export function registerBootLedger(name) {
  cutBrowser(name,async open=>{
    const cases = await readFile(new URL('../v69/preview-cases-a.js',import.meta.url),'utf8');
    const raw = vm.runInNewContext(`${cases}\namberTimePreviewCasesA['national-successor']`);
    const original = JSON.parse(raw);
    assert.equal(original.version,8);
    assert.ok(original.recentLedger.manuals.length && original.recentLedger.active.length);
    let successful;
    for (const fail of [false,true]) {
      const page = await open(raw,{
        bundle:bootProbe,
        preparePage:page=>traceWrites(page,{quotaAt:fail ? targetUpgrade : undefined})
      });
      await page.waitForFunction(()=>window.bootInstallFinished === true);
      if (fail) await checkRecovery(page);
      else await restored(page);
      const inputs = await page.evaluate(()=>window.bootLedgerInputs);
      assert.equal(inputs.length,1,'one second boot candidate reached the ledger builder');
      const [input] = inputs;
      const attempts = await writes(page);
      const first = attempts.find(row=>row.operation === 'enable-bottling-assignment' && row.committed);
      const second = attempts.find(row=>row.operation === targetUpgrade);
      assert.ok(first && second,'both actual boot candidates reached IndexedDB');
      assert.equal(attempts.filter(row=>row.operation===targetUpgrade).length,1);
      const firstSave = JSON.parse(first.raw);
      assert.deepEqual(input,{
        committedGame:true,committedLedger:true,displayGame:false,displayLedger:false,
        previous:firstSave.game.operations,candidate:JSON.parse(second.raw).game.operations
      });
      assert.deepEqual(firstSave.game.operations.slice(0,-1),original.game.operations);
      assert.equal(second.quota,fail);
      assert.equal(second.committed,!fail);
      const persisted = await disk(page);
      const state = await read(page);
      if (fail) {
        checkDisk(persisted,first);
        assert.equal(attempts.at(-1),second);
        assert.ok(state.lastSavedText === first.raw,'published formal record advanced after a failed boot upgrade');
      } else {
        checkDisk(persisted,attempts.at(-1));
        assert.equal(second.revision,first.revision+1);
        successful = persisted;
      }
      const saved = JSON.parse(persisted.raw);
      checkProjections(state,saved);
      assert.ok(state.lastSavedText === persisted.raw,'published formal bytes differ from IndexedDB');
      preservedLedger(saved,original.recentLedger);
      assert.equal(state.game.core.month,original.game.core.month);
      assert.equal(state.game.core.cash,original.game.core.cash);
      await resume(page);
      await page.waitForFunction(()=>window.bootInstallFinished === true);
      await restored(page);
      checkDisk(await disk(page),successful);
      checkProjections(await read(page),JSON.parse(successful.raw));
    }
  },{engine});
}

async function poll(page,condition,description) {
  const deadline = Date.now() + 10000;
  while (Date.now() < deadline) {
    if (await page.evaluate(condition)) return;
    await new Promise(resolve=>setTimeout(resolve,25));
  }
  assert.fail(`${description}: ${JSON.stringify(await page.evaluate(()=>({
    status:document.querySelector('#save-status').textContent,
    diagnostics:amberPlacement.diagnostics(),
    writes:window.formalLedgerWrites.map(({raw,...event})=>event)
  })))}`);
}

async function showHistory(page,eventId,month) {
  await page.locator('#open-ledger').tap();
  await page.locator('[data-action=ledger-history]').tap();
  const year = PARAMETERS.startYear+Math.floor(month/12);
  await page.locator(`[data-action=history-year][data-id="${year}"]`).tap();
  const events = page.locator(`#dialog-body [data-history-event="${eventId}"]`);
  await events.first().waitFor();
  assert.equal(await events.count(),1);
}

export function registerHistoryPublication(name) {
  cutBrowser(name,async open=>{
    const c = await career();
    const caskId = c.fill();
    for (let i=0;i<14;i++) c.step(c.D.tickDistillery,c.game.core.month);
    assert.ok(c.D.quote(c.game,caskId).count > 0);
    const operation = 'bottle-counted-branded';
    const page = await open(c.record(),{
      bundle:readProbe,
      preparePage:page=>traceWrites(page,{holdAt:operation})
    });
    await restored(page);
    const start = new Date('2026-12-10T08:00:00Z');
    await page.clock.install({time:start});
    const intro = page.locator('[data-action=map-continue]:visible');
    if (await intro.count()) await intro.tap();
    await page.locator(`#cask-rack [data-cask-id="${caskId}"]`).tap();
    await page.locator('#action-dialog[open][data-kind=inspect] #open-bottle').tap();
    const quote = page.locator('#action-dialog[open][data-kind=quote]');
    await quote.locator('#brand-name').fill('Amber Archive');
    await quote.locator('[data-action=brand-next]').tap();
    await quote.locator('#bottle-count').selectOption('5');
    const confirm = quote.locator('[data-action=bottle]');
    await confirm.waitFor();
    await page.clock.pauseAt(await page.evaluate(()=>Date.now()+500));
    const baseline = await disk(page);
    const before = await read(page);
    const beforeSave = JSON.parse(baseline.raw);
    checkProjections(before,beforeSave);
    await confirm.evaluate(button=>button.click());
    let pending;
    try {
      await poll(page,()=>window.saveLedgerGate?.entered,'bottling candidate was never put');
      const attempt = (await writes(page)).filter(entry=>entry.operation === operation);
      assert.equal(attempt.length,1);
      assert.equal(attempt[0].committed,false);
      pending = attempt[0].raw;
      const candidate = JSON.parse(pending);
      const held = await read(page);
      checkProjections(held,beforeSave);
      assert.equal(held.lastSavedText,baseline.raw);
      assert.deepEqual(held.game,before.game);
      assert.deepEqual(held.pendingRecall,candidate.recallRecord);
      assert.notDeepEqual(candidate.recallRecord,beforeSave.recallRecord);
      assert.notDeepEqual(candidate.historyRecord,beforeSave.historyRecord);
      assert.notDeepEqual(candidate.recentLedger,beforeSave.recentLedger);
    } finally {
      await page.evaluate(()=>{if (window.saveLedgerGate) window.saveLedgerGate.released = true;});
    }
    await poll(page,()=>window.formalLedgerWrites.some(event=>
      event.operation==='bottle-counted-branded' && event.committed) &&
      window.amberPlacement.snapshot().releases.length===1,'bottling was not formally published');
    const after = await disk(page);
    const saved = JSON.parse(after.raw);
    const state = await read(page);
    checkDisk(after,{raw:pending,revision:baseline.revision+1});
    checkProjections(state,saved);
    const [release] = state.game.releases;
    assert.equal(release.caskId,caskId);
    assert.deepEqual(state.game.operations.slice(0,-1),before.game.operations);
    assert.equal(state.game.operations.at(-1).key,operation);
    assert.equal(state.game.operations.at(-1).value.count,5);
    assert.equal(release.bottles,5);
    const eventId = `bottling:${release.productId}`;
    const event = saved.historyRecord.events.filter(event=>event.id === eventId);
    assert.equal(event.length,1);
    assert.equal(event[0].releaseId,release.id);
    assert.equal(saved.recallRecord.observer.counts.releases,beforeSave.recallRecord.observer.counts.releases+1);
    const links = [...saved.recentLedger.active,...saved.recentLedger.ended].filter(cask=>cask.caskId===caskId);
    assert.deepEqual(links.map(cask=>cask.releaseKeys),[[`release:${release.id}`]]);
    await page.clock.resume();
    await resume(page);
    await restored(page);
    checkDisk(await disk(page),after);
    checkProjections(await read(page),saved);
    await showHistory(page,eventId,event[0].month);
  },{engine});
}
