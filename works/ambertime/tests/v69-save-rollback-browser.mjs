import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import {isDeepStrictEqual} from 'node:util';
import {cutBrowser, disk, fill, fillDialog, resume} from './v69-cut-browser.mjs';

const engine = process.env.AMBER_ROLLBACK_ENGINE ?? 'chromium';
const key = 'sukimastock.local-ambertime.main.v69';
const options = {engine, timeout:180000};

async function fixture(kind) {
  const input = await readFile(new URL('../v69/preview-cases-a.js',import.meta.url),'utf8');
  const source = await readFile(new URL('../v69/game.js',import.meta.url),'utf8');
  const stage = 'var caskSlots = [null, null, null, null];';
  assert.equal(source.split(stage).length,2);
  const context = vm.createContext({qaFixtureKind:kind,structuredClone,Event,console,setTimeout,clearTimeout,
    document:{documentElement:{dataset:{}},dispatchEvent(){}}});
  vm.runInContext('globalThis.window=globalThis;',context);
  vm.runInContext(input,context);
  await vm.runInContext(source.replace(stage,`{
    const options = { enabled:true, restore:D.restoreDistillery, serialize:D.serializeDistillery,
      monthMs:PARALLEL_PARAMETERS2.monthMs, stepMs:PARALLEL_PARAMETERS2.distillStepMs };
    const career = readSession(amberTimePreviewCasesA['national-successor'], options);
    let {game, recentLedger, historyRecord} = career;
    pendingRecall = career.recallRecord;
    let elapsed = options.monthMs - options.stepMs;
    function apply(action) {
      const next = action(game);
      recentLedger = advanceRecentLedger(game,next,recentLedger);
      historyRecord = advanceHistoryRecord(game,next,historyRecord);
      game = next;
    }
    if (!D.bottlingAssignmentMode(game)) apply(D.enableBottlingAssignment);
    if (!autoSupplyMode(game)) apply(D.enableAutoSupply);
    if (!bottlingScopeMode(game)) apply(D.enableBottlingScope);
    if (!game.realityAging) apply(D.enableRealityAging);
    if (game.department && !game.department.immediateVersion) apply(D.enableImmediateDepartment);
    if (qaFixtureKind === 'fill') {
      apply(D.startRangeDistillation);
      apply(D.beginCollection);
      for (let index=0;index<12;index++) apply(D.distillStep);
      apply(D.stopDistillation);
      elapsed = options.stepMs * 12;
    }
    globalThis.inputRecord = serializeSession(game,{...career,userPaused:true,elapsed,
      recentLedger,historyRecord,recallRecord:pendingRecall},options);
    return;
  }\n  ${stage}`),context);
  assert.ok(context.inputRecord);
  return context.inputRecord;
}

// Read the native application's complete committed projections while the
// recovery screen is active. This probe is served to the isolated test page only.
function withProbe(source) {
  const at = 'if (debugEnabled) window.amberPlacement =';
  assert.equal(source.split(at).length,2);
  return source.replace(at,`if (debugEnabled) window.readRollbackState = () =>
    structuredClone({ game, userPaused, elapsed, caskSlots, recentLedger, historyRecord,
      recallRecord, pendingRecall, recallPreview });
  if (debugEnabled) window.readRollbackCheckpoint = () => ({runtimeHalted,lastSavedText});
  ${at}`);
}

const state = page => page.evaluate(() => window.readRollbackState());
const readStatus = page => page.evaluate(() => window.amberPlacement.diagnostics());
const click = (page, selector) => page.locator(selector).first().evaluate(node => node.click());

async function clearOverlay(page) {
  const modal = page.locator('#action-dialog');
  for (let attempt=0;attempt<6&&await modal.isVisible();attempt++) {
    const map = page.locator('[data-action="map-continue"]');
    if (await map.isVisible()) await map.click();
    else await click(page,'#close-dialog');
  }
  await modal.waitFor({state:'hidden'});
}

const renderedClock = page => page.evaluate(() => ({
  cash:document.querySelector('#cash').textContent,
  date:document.querySelector('#calendar').textContent,
  progress:document.querySelector('#month-progress').getAttribute('aria-valuenow'),
}));

async function renderedRecords(page) {
  await clearOverlay(page);
  const clock = await renderedClock(page);
  await click(page,'#open-ledger');
  await page.locator('#action-dialog[open][data-kind="ledger"]').waitFor();
  await click(page,'#ledger-section-aging');
  const casks = await page.locator('#action-dialog #dialog-body [data-action="ledger-cask-open"]').allTextContents();
  assert.ok(casks.length > 0,'the fixture renders its occupied cask slot');
  await click(page,'#ledger-section-releases');
  const releases = await page.locator('#action-dialog #dialog-body .ledger-release-row').allTextContents();
  assert.ok(releases.length > 0,'the fixture renders its historical inventory and releases');
  await click(page,'[data-action="ledger-history"]');
  const history = await page.locator('#action-dialog #dialog-body .history-elapsed').textContent();
  await click(page,'[data-action="history-year"]');
  const events = await page.locator('#dialog-body [data-history-event]').evaluateAll(nodes =>
    nodes.map(node => [node.getAttribute('data-history-event'),node.textContent]));
  assert.ok(events.length > 0,'the selected year renders durable events');
  await click(page,'[data-action="history-generation"][data-id="1"]');
  await click(page,'[data-action="history-keepsake"][data-id="1"]');
  const plaque = page.locator('.at-recall-player[open] .at-keepsake');
  const keepsake = await plaque.innerText();
  assert.match(keepsake,/初代の歩み/);
  await click(page,'.at-recall-player[open] [data-recall-action="next"]');
  await page.locator('.at-recall-player').waitFor({state:'hidden'});
  await clearOverlay(page);
  return {clock,casks,releases,history,events,keepsake};
}

async function inject(page, mode, {nextMonth,name} = {}) {
  await page.evaluate(({mode,nextMonth,name,key}) => {
    const put = IDBObjectStore.prototype.put;
    const trace = window.rollbackWriteTrace = [];
    const limit = mode === 'abort' ? 2 : 1;
    IDBObjectStore.prototype.put = function(raw,id) {
      if (this.name !== 'records' || id !== key ||
          nextMonth !== undefined && JSON.parse(raw).game.core.month !== nextMonth) {
        return put.apply(this,arguments);
      }
      if (trace.length + 1 === limit) IDBObjectStore.prototype.put = put;
      const entry = {raw,requestSucceeded:false,aborted:false};
      trace.push(entry);
      this.transaction.addEventListener('abort',() => { entry.aborted = true; },{once:true});
      if (mode === 'quota') throw new DOMException('injected save write rejected','QuotaExceededError');
      if (mode === 'exception') throw new Error(name);
      const request = put.apply(this,arguments);
      request.addEventListener('success', () => {
        entry.requestSucceeded = true;
        this.transaction.abort();
      },{once:true});
      return request;
    };
  },{key,mode,nextMonth,name});
}

const trace = page => page.evaluate(() => window.rollbackWriteTrace);
async function recovery(page, error, raw) {
  await page.locator('#retry-save').waitFor();
  const status = await readStatus(page);
  assert.equal(status.canSave,false);
  assert.equal(status.clockPending,false);
  assert.equal(status.lastSaveError.code,error);
  const checkpoint = await page.evaluate(() => window.readRollbackCheckpoint());
  assert.equal(checkpoint.runtimeHalted,true);
  assert.equal(checkpoint.lastSavedText,raw);
}

async function trackStaleTransaction(page) {
  await page.evaluate(() => {
    const get = IDBObjectStore.prototype.get;
    window.conflictReads = [];
    IDBObjectStore.prototype.get = function(id) {
      const request = get.apply(this,arguments);
      if (this.name === 'records' && this.transaction.mode === 'readwrite' && id === '@revision') {
        IDBObjectStore.prototype.get = get;
        request.addEventListener('success',() => window.conflictReads.push(request.result),{once:true});
      }
      return request;
    };
  });
}

async function fillDraft(page) {
  const dialog = page.locator('#action-dialog[open][data-kind="fill"]');
  if (!await dialog.isVisible()) await click(page,'#open-fill');
  await fillDialog(page);
}

function checkFill(before, after) {
  assert.equal(after.game.seed,before.game.seed);
  assert.deepEqual(after.game.operations.slice(0,before.game.operations.length),before.game.operations);
  assert.equal(after.game.operations.length,before.game.operations.length+1);
  assert.equal(after.game.operations.at(-1).key,'fill');
  assert.equal(after.game.core.cash,before.game.core.cash-100);
  assert.equal(after.game.core.spirit,null);
  assert.equal(after.game.core.casks.length,before.game.core.casks.length+1);
  const cask = after.game.core.casks.at(-1);
  assert.equal(cask.batchId,before.game.core.spirit.id);
  assert.equal(after.recentLedger.manuals.filter(entry => entry.source.caskId === cask.id).length,1);
  assert.equal(after.caskSlots.filter(id => id !== null).length,before.caskSlots.filter(id => id !== null).length+1);
  assert.deepEqual(after.game.core.products,before.game.core.products);
  assert.notDeepEqual(after.recentLedger,before.recentLedger);
  assert.deepEqual(after.recallRecord.completed,before.recallRecord.completed);
}

async function waitForCommit(page, predicate) {
  await page.waitForFunction(predicate,null,{polling:50});
  await page.locator('#recovery').waitFor({state:'hidden'});
}

function sameFields(actual,expected,label) {
  assert.deepEqual(Object.keys(actual).sort(),Object.keys(expected).sort());
  for (const key of Object.keys(expected)) if (!isDeepStrictEqual(actual[key],expected[key])) {
    const values = a => a && typeof a === 'object' ? Object.keys(a) : [];
    const changed = values(expected[key]).filter(k => !isDeepStrictEqual(actual[key]?.[k],expected[key]?.[k]));
    const brief = a => typeof a === 'object' ? JSON.stringify(a).slice(-350) : a;
    const key2 = changed[0];
    assert.fail(label+': '+key+' '+changed.join(',')+' '
      +JSON.stringify([brief(key2===undefined?actual[key]:actual[key][key2]),brief(key2===undefined?expected[key]:expected[key][key2])]));
  }
}

async function exactState(page, expected) {
  sameFields(await state(page),expected,'restored live state');
}

function compareCommitted(raw, live) {
  const record = JSON.parse(raw);
  const game = {...live.game,labConnection:{...live.game.labConnection,town:record.game.labConnection.town}};
  sameFields({
    version:9,game,userPaused:live.userPaused,elapsed:live.elapsed,caskSlots:live.caskSlots,
    recentLedger:live.recentLedger,historyRecord:live.historyRecord,recallRecord:live.recallRecord
  },record,'durable record versus live state');
  assert.deepEqual(live.pendingRecall,live.recallRecord);
  assert.equal(live.recallPreview,null);
}

export function registerRollbackFill(name) {
  cutBrowser(name,async (open,{newContext}) => {
    const record = await fixture('fill');
    for (const mode of ['quota','abort','conflict']) {
      const context = await newContext();
      const page = await open(record,{context,bundle:withProbe});
      const before = await state(page);
      const committed = await disk(page);
      compareCommitted(committed.raw,before);
      assert.ok(before.game.core.spirit);
      assert.ok(before.recallRecord.completed.length);
      const views = await renderedRecords(page);
      await fillDraft(page);
      if (mode === 'conflict') {
        const contender = await open(record,{context,bundle:withProbe});
        assert.deepEqual(await disk(contender),committed,'the second tab opens the same durable record');
        await disk(contender,committed.raw);
        await contender.close();
        await trackStaleTransaction(page);
      } else await inject(page,mode);

      await fill(page);
      const error = {quota:DOMException.QUOTA_EXCEEDED_ERR,abort:'previous-confirmed',conflict:'conflict'}[mode];
      await recovery(page,error,committed.raw);
      await exactState(page,before);
      const refused = await disk(page);
      assert.deepEqual(refused,{...committed,revision:committed.revision+Number(mode === 'conflict')});
      if (mode === 'conflict') {
        assert.deepEqual(await page.evaluate(() => window.conflictReads),[refused.revision]);
        await click(page,'#retry-save');
        await page.locator('#entry-continue').click();
      } else {
        const writes = await trace(page);
        assert.equal(writes.length,mode === 'abort' ? 2 : 1);
        for (const write of writes) {
          assert.equal(write.aborted,true);
          assert.equal(write.requestSucceeded,mode === 'abort');
          checkFill(before,JSON.parse(write.raw));
        }
        if (mode === 'quota') {
          await inject(page,'exception',{name:'rollback-recheck-exception'});
          await click(page,'#retry-save');
          await page.waitForFunction(() => window.amberPlacement.diagnostics().lastSaveError?.message === 'rollback-recheck-exception');
          assert.deepEqual((await trace(page)).map(({raw,aborted}) => ({raw,aborted})),[{raw:committed.raw,aborted:true}]);
          await exactState(page,before);
          assert.deepEqual(await disk(page),committed);
        }
        await click(page,'#retry-save');
      }
      await waitForCommit(page,() => window.amberPlacement.diagnostics().canSave);
      await exactState(page,before);
      assert.deepEqual(await renderedRecords(page),views);
      const recovered = await disk(page);
      assert.equal(recovered.raw,committed.raw);
      assert.equal(recovered.revision,refused.revision + Number(mode !== 'conflict'));
      await fillDraft(page);
      await fill(page);
      await waitForCommit(page,() => window.amberPlacement.snapshot().core.spirit === null);
      const saved = await disk(page);
      assert.equal(saved.revision,recovered.revision+1);
      const after = await state(page);
      checkFill(before,after);
      compareCommitted(saved.raw,after);
      await resume(page);
      await waitForCommit(page,() => window.amberPlacement.diagnostics().canSave);
      await exactState(page,after);
      assert.deepEqual(await disk(page),saved);
      await context.close();
    }
  },options);
}

export function registerRollbackClock(name) {
  cutBrowser(name,async (open,{newContext}) => {
    const record = await fixture('clock');
    for (const mode of ['quota','conflict']) {
      const context = await newContext();
      const page = await open(record,{context,bundle:withProbe});
      const before = await state(page);
      const original = await disk(page);
      compareCommitted(original.raw,before);
      assert.ok(before.elapsed > 0);
      const views = await renderedRecords(page);
      const nextMonth = before.game.core.month+1;
      let start;
      if (mode === 'quota') {
        await inject(page,mode,{nextMonth});
        start = {...before,userPaused:false};
      } else {
        const contender = await open(record,{context,bundle:withProbe});
        assert.deepEqual(await disk(contender),original);
        await disk(contender,original.raw);
        await contender.close();
        await trackStaleTransaction(page);
        start = before;
      }
      await click(page,'#toggle-time');
      await page.locator('#retry-save').waitFor();
      const old = await disk(page);
      await recovery(page,mode==='quota'?DOMException.QUOTA_EXCEEDED_ERR:'conflict',old.raw);
      await exactState(page,start);
      assert.equal(old.revision,original.revision+1);
      compareCommitted(old.raw,start);
      if (mode === 'quota') {
        const [candidate,...extra] = await trace(page);
        assert.equal(extra.length,0);
        assert.equal(candidate.aborted,true);
        const proposed = JSON.parse(candidate.raw);
        assert.equal(proposed.game.core.month,nextMonth);
        assert.equal(proposed.elapsed,0);
        assert.deepEqual(proposed.game.operations.slice(0,before.game.operations.length),before.game.operations);
        assert.ok(proposed.game.operations.length > before.game.operations.length);
      } else assert.deepEqual(await page.evaluate(() => window.conflictReads),[old.revision]);
      assert.deepEqual(await renderedClock(page),views.clock);

      // Stop the newly scheduled clock with the actual ledger control as soon
      // as the recovery view closes, before the next clock interval.
      if (mode === 'conflict') {
        await click(page,'#retry-save');
        await page.locator('#entry-continue').click();
      } else {
        await page.evaluate(() => {
          const recovery = document.querySelector('#recovery');
          const observer = new MutationObserver(() => {
            if (!recovery.hidden) return;
            observer.disconnect();
            document.querySelector('#open-ledger').click();
          });
          observer.observe(recovery,{attributes:true,attributeFilter:['hidden']});
          document.querySelector('#retry-save').click();
        });
        await page.locator('#action-dialog[open][data-kind="ledger"]').waitFor();
      }
      await waitForCommit(page,() => window.amberPlacement.diagnostics().canSave);
      await exactState(page,start);
      const recovered = await disk(page);
      assert.deepEqual(recovered,{raw:old.raw,revision:old.revision+Number(mode === 'quota')});

      if (mode === 'quota') {
        // While the ledger suspends the schedule, restore the user's pause
        // preference via the actual control before cold reload.
        await click(page,'#toggle-time');
        await page.waitForFunction(() => window.readRollbackState().userPaused && !window.amberPlacement.diagnostics().clockPending);
      }
      await clearOverlay(page);
      await resume(page);
      await waitForCommit(page,() => window.amberPlacement.diagnostics().canSave);
      await exactState(page,before);
      const resumed = await disk(page);
      assert.deepEqual(resumed,{raw:original.raw,revision:recovered.revision+Number(mode === 'quota')});
      assert.deepEqual(await renderedRecords(page),views);
      await context.close();
    }
  },options);
}
