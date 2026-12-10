import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import {checkRecovery, cutBrowser, disk, snapshot} from './v69-cut-browser.mjs';

const storeId = 'r-inn';
const job = 'supply';
const noticeKey = 'staff-opportunity-notice';

async function pendingOpportunities() {
  // The shipped career qualifies for a supply worker and already has the inn's
  // offer. The public entry path reads the original, paused save verbatim.
  const script = await readFile(new URL('../v69/preview-cases-a.js', import.meta.url), 'utf8');
  return vm.runInNewContext(script + ";amberTimePreviewCasesA['pair-peat']");
}

async function inspectStockist(page, offerId) {
  await page.locator('#shop-offer[data-pending-direct]').tap();
  const directory = page.locator('#action-dialog[open][data-kind=stockists]');
  await directory.locator('.directory-offers [data-action=direct-open][data-id=' + storeId + ']').tap();
  const details = page.locator('#action-dialog[open][data-kind=stockist]');
  assert.ok(await details.locator('[data-action=direct-accept]').isEnabled());
  assert.equal(await details.locator('[data-action=direct-accept]').getAttribute('data-id'), offerId);
  await details.locator('[data-action=stockists-back]').tap();
  await directory.locator('[data-action=cancel]').tap();
  await directory.waitFor({state:'hidden'});
}

async function rejectNoticeWrite(page) {
  await page.evaluate(({job, noticeKey}) => {
    const main = window.amberPlacement.diagnostics().saveKey;
    const put = IDBObjectStore.prototype.put;
    const showModal = HTMLDialogElement.prototype.showModal;
    const probe = window.staffNoticeProbe = {opened:[], writes:[]};
    HTMLDialogElement.prototype.showModal = function(...args) {
      const result = showModal.apply(this, args);
      if (this.id === 'action-dialog') probe.opened.push(this.dataset.kind);
      return result;
    };
    IDBObjectStore.prototype.put = function(raw, key) {
      if (this.name !== 'records' || key !== main || this.transaction.mode !== 'readwrite' ||
          this.transaction.db.name !== 'sukimastock.ambertime:' + location.pathname) {
        return put.call(this, raw, key);
      }
      const operations = JSON.parse(raw).game.operations;
      const last = operations.at(-1);
      if (last?.key !== noticeKey || last.value.kind !== job) return put.call(this, raw, key);
      IDBObjectStore.prototype.put = put;
      const dialog = document.querySelector('#action-dialog');
      const entry = {
        operations,
        dialog:dialog.open ? dialog.dataset.kind : null,
        tradePending:document.querySelector('#shop-offer').hasAttribute('data-pending-direct'),
        aborted:false,
      };
      probe.writes.push(entry);
      this.transaction.addEventListener('abort', () => { entry.aborted = true; }, {once:true});
      throw new DOMException('Injected quota failure at staff notice record put', 'QuotaExceededError');
    };
  }, {job, noticeKey});
}

export function registerStaffNoticeRecovery(name) {
  cutBrowser(name, async open => {
    const page = await open(await pendingOpportunities());
    const mapContinue = page.locator('#action-dialog[open] [data-action=map-continue]');
    if (await mapContinue.isVisible()) await mapContinue.tap();
    const sales = page.locator('#room-nav [data-room=sales][data-scene-visible=true]');
    await page.waitForFunction(() => window.amberPlacement.diagnostics().canSave &&
      document.documentElement.dataset.fontState === 'ready' &&
      !document.querySelector('#action-dialog').open);
    await sales.tap();
    await page.waitForFunction(() => document.body.dataset.room === 'sales' &&
      document.querySelector('#scene-root').dataset.room === 'sales' &&
      document.querySelector('#room-nav [data-room=sales]').getAttribute('aria-pressed') === 'true');
    const staff = page.locator('#open-staff-panel[data-pending-opportunity]');
    await staff.waitFor();
    const initial = await snapshot(page);
    assert.notEqual(initial.autoSupply.opportunityNoticed, true);
    assert.notEqual(initial.autoSupply.staff?.hired, true);
    const offer = initial.localDistribution.offers.find(entry => entry.storeId === storeId);
    assert.equal(offer?.status, 'pending');
    await inspectStockist(page, offer.id);

    const original = await disk(page);
    assert.ok(original.raw);
    await rejectNoticeWrite(page);
    await staff.tap();
    await checkRecovery(page, DOMException.QUOTA_EXCEEDED_ERR);
    await page.waitForFunction(() => window.staffNoticeProbe.writes[0]?.aborted);
    const recovery = page.locator('#recovery');
    const dialog = page.locator('#action-dialog');
    assert.ok(await recovery.locator('#retry-save').isEnabled());
    assert.ok(await recovery.locator('#recovery-export').isEnabled());

    // Model a previously queued invitation click reaching its real handler
    // after the fault. It must not bypass the recovery renderer even though
    // the actual direct trade remains pending in the restored game.
    const action = page.locator('#shop-offer[data-pending-direct]');
    assert.equal(await action.count(), 1);
    await action.dispatchEvent('click', {}, {timeout:5000});
    assert.equal(await dialog.isVisible(), false);
    assert.ok(await recovery.isVisible());
    const probe = await page.evaluate(() => window.staffNoticeProbe);
    assert.deepEqual(probe.opened, ['staff-opportunity']);
    assert.equal(probe.writes.length, 1);
    const [rejected] = probe.writes;
    assert.equal(rejected.dialog, 'staff-opportunity');
    assert.equal(rejected.tradePending, true);
    assert.equal(rejected.aborted, true);
    assert.equal(rejected.operations.length, initial.operations.length + 1);
    assert.deepEqual(rejected.operations.slice(0, -1), initial.operations);
    assert.equal(rejected.operations.at(-1).key, noticeKey);
    assert.equal(rejected.operations.at(-1).value.kind, job);
    assert.deepEqual(await disk(page), original);
    assert.deepEqual(await snapshot(page), initial);

    await recovery.locator('#retry-save').tap();
    await recovery.waitFor({state:'hidden'});
    const retried = await disk(page);
    assert.equal(retried.revision, original.revision + 1);
    assert.deepEqual(JSON.parse(retried.raw).game.operations, initial.operations);
    assert.deepEqual(await snapshot(page), initial);

    await staff.tap();
    const notice = page.locator('#action-dialog[open][data-kind=staff-opportunity]');
    await page.waitForFunction(({job, noticeKey}) => {
      const game = window.amberPlacement.snapshot();
      return game.autoSupply.opportunityNoticed && game.operations.at(-1)?.key === noticeKey &&
        game.operations.at(-1).value.kind === job;
    }, {job, noticeKey});
    const acknowledged = await disk(page);
    assert.equal(acknowledged.revision, retried.revision + 1);
    const savedGame = JSON.parse(acknowledged.raw).game;
    assert.deepEqual(savedGame.operations, rejected.operations);
    assert.deepEqual(savedGame.localDistribution, initial.localDistribution);
    assert.deepEqual(savedGame.autoSupply, {...initial.autoSupply, opportunityNoticed:true});
    assert.deepEqual(savedGame.core, initial.core);
    await notice.locator('[data-action=staff-opportunity-later]').tap();
    await inspectStockist(page, offer.id);
    assert.deepEqual(await disk(page), acknowledged);
  }, {engine:process.env.AMBER_STAFF_NOTICE_ENGINE ?? 'chromium'});
}
