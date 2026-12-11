import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import {isDeepStrictEqual} from 'node:util';
import {disk, resume, snapshot} from './v69-cut-browser.mjs';
import {armEconomyFault, assertEconomyFault} from './v69-economy-boundary-browser.mjs';

const review = page => page.locator('#action-dialog[open][data-kind="generation-review"]');
const player = page => page.locator('.at-recall-player[open]');
const next = page => player(page).locator('[data-recall-action="next"]');
const count = (operations, key) => operations.filter(operation => operation.key === key).length;
const mainKey = 'sukimastock.local-ambertime.main.v69';

function assertSavedModel(raw, model) {
  const saved = JSON.parse(raw);
  if (saved.version === 9) {
    const town = saved.game.labConnection.town;
    assert.equal(town.replayVersion,1);
    assert.match(town.digest,/^[0-9a-f]{16}$/);
    saved.game.labConnection.town = model.labConnection.town;
  }
  assert.ok(isDeepStrictEqual(saved.game,model), 'formal game fields match the running model');
}


async function fixture() {
  const code = await readFile(new URL('../v69/preview-cases-a.js', import.meta.url), 'utf8');
  // The distributed career reached its review through the official model.
  // Load it as a regular save in an isolated browser using Continue.
  const raw = vm.runInNewContext(code + ";amberTimePreviewCasesA['national-handover']");
  const {game} = JSON.parse(raw);
  assert.equal(game.generations.active.reason, 'final-filled');
  assert.equal(game.generations.active.noticedPhase, null);
  assert.ok(game.core.casks.length && game.core.products.length && game.shop.relations.length);
  return raw;
}

async function ready(page) {
  await page.waitForFunction(() => {
    const button = document.querySelector('#action-dialog[open] [data-action="generation-recall"]');
    return button && !button.disabled && window.amberPlacement.diagnostics().canSave;
  });
  const record = await disk(page);
  const model = await snapshot(page);
  assert.equal(model.generations.active.phase, 'review');
  assert.equal(model.generations.active.noticedPhase, 'review');
  assert.equal(count(model.operations, 'generation-handover'), 0);
  assertSavedModel(record.raw,model);
  return {record,model};
}

async function reachConfirmation(page) {
  await review(page).locator('[data-action="generation-recall"]').tap();
  await next(page).waitFor();
  const total = Number((await player(page).locator('[data-recall-counter]').innerText()).split('/')[1]);
  assert.ok(Number.isInteger(total) && total > 1);
  for (let index = 1; index < total; index++) await next(page).click();
  assert.equal(await next(page).innerText(), '次の代へ');
  const keepsake = await player(page).locator('.at-keepsake').innerText();
  assert.ok(keepsake.trim());
  return keepsake;
}

async function committed(page) {
  await player(page).waitFor({state:'hidden'});
  await page.waitForFunction(() => {
    const model = window.amberPlacement.snapshot();
    const state = window.amberPlacement.diagnostics();
    return model.generations.active.id === 2 || state.lastSaveError;
  });
  const diagnostic = await page.evaluate(() => window.amberPlacement.diagnostics());
  assert.equal(diagnostic.lastSaveError,null,'the handover candidate must be accepted by formal save validation');
  assert.equal(diagnostic.canSave,true);
  const model = await snapshot(page);
  const record = await disk(page);
  assertSavedModel(record.raw,model);
  return {model,record};
}

function assertSuccession(before, after) {
  const {model,record} = after;
  const previous = before.model;
  const saved = JSON.parse(record.raw), prior = JSON.parse(before.record.raw);
  assert.equal(record.revision, before.record.revision + 1);
  assert.equal(model.generations.active.id, 2);
  assert.equal(model.generations.active.startedMonth, previous.core.month);
  assert.deepEqual(model.generations.completed.map(row => row.id), [1], 'one completed generation');
  assert.equal(model.generations.completed[0].lastCaskId, previous.generations.active.lastCaskId);
  assert.equal(model.generations.completed[0].endedMonth, previous.core.month);
  assert.equal(count(model.operations, 'generation-handover'), 1, 'one handover operation');
  assert.equal(model.operations.at(-1).key, 'generation-handover');
  assert.equal(model.operations.at(-1).value.id, 1);
  assert.deepEqual(model.operations.slice(0,-1), previous.operations);
  assert.equal(model.seed, previous.seed);
  assert.deepEqual(model.core, previous.core, 'inherited clock, RNG, casks, stock, cash and core journal');
  for (const field of ['shop','trade','staff','automation','worldNetwork','regionalPartners','regionalDeliveries',
    'localDistribution','brands','releases','storeMarket','placement','staffExperience']) {
    assert.deepEqual(model[field], previous[field], 'inherited ' + field);
  }
  assert.deepEqual(saved.caskSlots, prior.caskSlots);
  assert.equal(saved.historyRecord.operationCount, model.operations.length);
  assert.equal(saved.historyRecord.generations.filter(row => row.id === 1).length, 1);
  assert.equal(saved.historyRecord.events.filter(event => event.kind === 'generation-handover').length, 1);
  assert.deepEqual(saved.recallRecord.completed.map(row => row.generation), [1], 'one completed recall');
}

async function settleRecovery(page) {
  await page.locator('#retry-save').tap();
  await page.waitForFunction(() => window.amberPlacement.diagnostics().canSave &&
    document.querySelector('#recovery').hidden);
}

async function dismissMap(page) {
  const map = page.locator('#action-dialog[open] [data-action="map-continue"]');
  if (await map.isVisible()) await map.tap();
  await page.locator('#action-dialog[open]').waitFor({state:'hidden'});
}

async function resumeTime(page) {
  await dismissMap(page);
  const toggle = page.locator('#toggle-time');
  assert.match(await toggle.textContent(), /時間を進める/);
  await toggle.tap();
}

async function continueCareer(page, after) {
  await resume(page);
  assert.deepEqual(await disk(page), after.record);
  assert.deepEqual(await snapshot(page), after.model);
  await dismissMap(page);
  await page.locator('#open-ledger').tap();
  await page.locator('[data-action="ledger-history"]').tap();
  await page.locator('[data-action="history-generation"][data-id="1"]').tap();
  await page.locator('[data-action="history-keepsake"]').tap();
  assert.equal(await player(page).locator('.at-keepsake').innerText(), after.keepsake);
  assert.equal(await next(page).innerText(), '歩みへ戻る');
  await next(page).click();
  await player(page).waitFor({state:'hidden'});
  assert.deepEqual(await snapshot(page), after.model);
  assert.deepEqual(await disk(page), after.record);
  await page.locator('#action-dialog[open][data-kind="history-generation"] [data-action="comparison-back"]').tap();
  const footer = page.locator('#action-dialog[open] [data-action="cancel"]');
  for (let step = 0; step < 2 && await footer.isVisible(); step++) await footer.tap();
  const close = page.locator('#close-dialog');
  if (await close.isVisible()) await close.tap();
  await resumeTime(page);
  await page.waitForFunction(() => document.querySelector('#toggle-time').textContent === '時間を止める' &&
    amberPlacement.diagnostics().clockPending);
  const continued = await snapshot(page);
  assert.ok(isDeepStrictEqual(continued,after.model),'starting the clock preserves the inherited model and RNG');
  const persisted = await disk(page);
  assert.equal(persisted.revision,after.record.revision+1);
  assert.equal(JSON.parse(persisted.raw).userPaused,false);
  assertSavedModel(persisted.raw,continued);
}

async function expectQuota(page, operation) {
  const fault = await assertEconomyFault(page, 'quota');
  assert.equal(fault.operation.key, operation);
  assert.equal(await player(page).isVisible(), false);
  return fault;
}

function prepareNoticeQuota(page) {
  return page.addInitScript(key => {
    const put = IDBObjectStore.prototype.put;
    const evidence = window.handoverQuota = {attempts:[],committed:[]};
    IDBObjectStore.prototype.put = function(raw, id) {
      if (this.name === 'records' && id === key &&
          this.transaction.db.name === 'sukimastock.ambertime:' + location.pathname) {
        const operation = JSON.parse(raw).game.operations.at(-1);
        if (operation?.key === 'generation-notice') {
          IDBObjectStore.prototype.put = put;
          const attempt = {operation, aborted:false};
          evidence.attempts.push(attempt);
          this.transaction.addEventListener('abort', () => { attempt.aborted = true; }, {once:true});
          throw new DOMException('Handover QA: review acknowledgement quota', 'QuotaExceededError');
        }
        this.transaction.addEventListener('complete', () => evidence.committed.push(raw), {once:true});
      }
      return put.call(this,raw,id);
    };
  }, mainKey);
}

export async function checkHandoverNoticeQuota(open) {
  const input = await fixture();
  const page = await open(input, {preparePage:prepareNoticeQuota,enter:false});
  const proceed = page.locator('#entry-continue');
  await proceed.waitFor();
  const baseline = await disk(page);
  assert.equal(baseline.raw,input);
  await proceed.tap();
  await page.locator('#retry-save').waitFor();
  assert.equal(await page.evaluate(() => amberPlacement.diagnostics().lastSaveError.code), DOMException.QUOTA_EXCEEDED_ERR);
  const {attempts,committed:writes} = await page.evaluate(() => window.handoverQuota);
  assert.equal(attempts.length,1);
  assert.equal(attempts[0].aborted,true);
  assert.equal(attempts[0].operation.key,'generation-notice');
  const before = await disk(page);
  const preNotice = writes.at(-1) ?? baseline.raw;
  assert.ok(before.raw === preNotice,'the failed acknowledgement preserves the exact pre-notice save');
  assert.equal(before.revision,baseline.revision+writes.length);
  const failed = await snapshot(page);
  assert.equal(failed.generations.active.noticedPhase,null);
  assert.deepEqual(failed.generations,JSON.parse(input).game.generations);
  const initialOperations = JSON.parse(input).game.operations;
  assert.ok(isDeepStrictEqual(failed.operations.slice(0,initialOperations.length),initialOperations),
    'loading preserves all archived operations');
  assert.ok(failed.operations.slice(initialOperations.length).every(operation => operation.key.startsWith('enable-')),
    'only formal entry migrations precede the injected failure');
  assertSavedModel(before.raw,failed);
  assert.equal(await review(page).isVisible(),false);
  await settleRecovery(page);
  const restored = await ready(page);
  assert.equal(count(restored.model.operations,'generation-notice'),count(failed.operations,'generation-notice')+1);
  assert.deepEqual(restored.model.operations.slice(0,-1),failed.operations);
  assert.deepEqual(restored.model.core,failed.core);
  const keepsake = await reachConfirmation(page);
  await next(page).click();
  const after = await committed(page);
  assertSuccession(restored,after);
  await continueCareer(page,{...after,keepsake});
}

async function quietLifecycle(context) {
  // A tab that misses asynchronous notifications still reaches the real
  // revision check in the shared native database.
  await context.addInitScript(() => {
    window.BroadcastChannel = undefined;
    Object.defineProperty(document,'hidden',{configurable:true,get:()=>false});
  });
}

export async function checkHandover(open,{newContext},order) {
  const input = await fixture();
  const context = await newContext();
  try {
    if (order.includes('conflict')) await quietLifecycle(context);
    const attempt = await open(input,{context});
    let before = await ready(attempt);
    let keepsake = await reachConfirmation(attempt);
    if (order.startsWith('quota')) {
      await armEconomyFault(attempt,'quota',{operation:'generation-handover'});
      await next(attempt).click();
      const failure = await expectQuota(attempt,'generation-handover');
      assert.equal(failure.operation.value.id,1);
      assert.deepEqual(await disk(attempt),before.record);
      assert.deepEqual(await snapshot(attempt),before.model);
      assert.doesNotMatch(await attempt.locator('#scene-notice').textContent(),/さて、何から始めようかな/);
      await settleRecovery(attempt);
      const recovered = await ready(attempt);
      assert.equal(recovered.record.raw,before.record.raw);
      assert.deepEqual(recovered.model,before.model);
      before = recovered;
      assert.equal(await reachConfirmation(attempt),keepsake);
    }

    let after;
    if (order.includes('conflict')) {
      const winner = await open(input,{context});
      assert.deepEqual(await ready(winner),before,'both pages hold the same formal revision and career');
      assert.equal(await reachConfirmation(winner),keepsake);
      await next(winner).click();
      after = await committed(winner);
      assertSuccession(before,after);
      assert.deepEqual(await snapshot(attempt),before.model,'the other tab is still on the former generation');
      await armEconomyFault(attempt,'conflict');
      await next(attempt).click();
      await attempt.waitForFunction(() => !document.querySelector('.at-recall-player[open]') &&
        (amberPlacement.snapshot().generations.active.id === 2 || amberPlacement.diagnostics().lastSaveError));
      assert.equal(await attempt.evaluate(() => amberPlacement.diagnostics().lastSaveError?.code),
        'conflict','the stale tab cannot commit a new generation');
      const conflict = await assertEconomyFault(attempt,'conflict');
      assert.equal(conflict.revision,after.record.revision);
      assert.deepEqual(await disk(attempt),after.record);
      assert.deepEqual(await snapshot(attempt),before.model);

      if (order === 'conflict-quota') {
        await attempt.locator('#retry-save').tap();
        await attempt.locator('#entry-continue').tap();
        await attempt.waitForFunction(() => window.amberPlacement.snapshot()?.generations.active.id === 2);
        assert.deepEqual(await disk(attempt),after.record);
        assert.deepEqual(await snapshot(attempt),after.model);
        // The stale request failed before put. Introduce quota at the first
        // ordinary write after the recovery screen loads the winning revision.
        await armEconomyFault(attempt,'quota',{operation:'generation-handover'});
        await resumeTime(attempt);
        const fault = await assertEconomyFault(attempt,'quota');
        assert.equal(fault.month,after.model.core.month);
        assert.deepEqual(fault.operation,after.model.operations.at(-1));
        assert.deepEqual(await disk(attempt),after.record);
        assert.deepEqual(await snapshot(attempt),after.model);
      }
      await winner.close();
    } else {
      await next(attempt).click();
      after = await committed(attempt);
      assertSuccession(before,after);
    }
    await continueCareer(attempt,{...after,keepsake});
    return {before,after};
  } finally {
    await context.close();
  }
}
