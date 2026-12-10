import assert from 'node:assert/strict';
import {cutBrowser, disk, resume, snapshot} from './v69-cut-browser.mjs';
import {enterDistill, waitForRoom} from './v69-preparation-browser.mjs';
import {career} from './v69-staff-fixture.mjs';

const engine = process.env.AMBER_STAFF_ECONOMY_ENGINE ?? 'chromium';
const dialog = page => page.locator('#action-dialog');
const action = (page, name, id) => dialog(page).locator(
  '[data-action="' + name + '"]' + (id === undefined ? '' : '[data-id="' + id + '"]')
);
const cash = value => Math.round(value * 100);
const finance = ({core, operations, automation, releases, staffProgression}) =>
  ({core, operations, automation, releases, staffProgression});

async function staffCareer(target) {
  const c = await career();
  const {D, step} = c;
  function advance() {
    if (c.game.shop.offer) step(D.acceptShop, c.game.shop.offer.shopId, c.game.shop.offer.id);
    if (c.game.trade.offer) step(D.declineOffer);
    const month = c.game.core.month;
    step(D.tickDistillery, month, {fundsSales:true});
    assert.equal(c.game.core.month, month + 1);
  }
  const rounds = target === 'bottling' ? 4 : 6;
  for (let run = 1; run <= rounds; run++) {
    if (target === 'distill' && run > 1) {
      step(D.startRangeDistillation);
      step(D.beginCollection);
      for (let i = 0; i < 12; i++) step(D.distillStep);
      step(D.stopDistillation);
      step(D.fillBarrel, 'refill');
    } else {
      c.fill();
    }
    const cask = c.game.core.casks.at(-1).id;
    if (target === 'distill' && run === rounds) break;
    const count = run === rounds ? 150 - c.game.staffExperience.manualBottles : D.quote(c.game, cask).count;
    step(D.bottleBranded, cask, run === 1 ? {name:'AmberTime'} : {brandId:1}, count);
    if (run === rounds) return {cask, record:c.record()};
    // Fund the sixth cask from ordinary shelf sales. Keeping the later
    // releases in stock leaves a narrow window between brewing and hiring.
    if (target === 'bottling' || run <= 3) {
      step(D.setMarketRetail, {productId:c.game.result.productId, count:target === 'distill' && run === 3 ? 20 : count});
    }
    const months = target === 'bottling' ? 12 : [14, 14, 7, 1, 1][run - 1];
    for (let i = 0; i < months; i++) advance();
  }
  while (!D.canStart(c.game).ok) {
    assert.ok(c.game.core.month < 60, 'shelf sales should restore the next brew reserve');
    advance();
  }
  const status = D.staffStatus(c.game);
  assert.equal(c.game.staffExperience.manualFills, 6);
  assert.equal(c.game.core.cash, 552);
  assert.equal(D.canStart(c.game).minimum, 532);
  assert.equal(status.hireMinimum, 572);
  assert.equal(status.hireCost, 40);
  assert.equal(status.unlocked, true);
  assert.deepEqual(Array.from(D.staffOpportunities(c.game), offer => offer.kind), ['distill', 'bottling']);
  const raw = D.serializeDistillery(c.game);
  assert.throws(() => D.hireStaff(c.game), /£572/);
  assert.equal(D.serializeDistillery(c.game), raw);
  return {record:c.record()};
}

async function clearIntro(page) {
  const map = action(page, 'map-continue');
  if (await map.isVisible()) await map.tap();
  await dialog(page).waitFor({state:'hidden'});
}

cutBrowser('an offered and revisited distiller cannot spend the next brew reserve on hiring', async open => {
  const {record} = await staffCareer('distill');
  const page = await open(record);
  await clearIntro(page);
  await enterDistill(page);
  const icon = page.locator('#open-staff-panel');
  assert.match(await icon.textContent(), /蒸留担当者/);
  assert.equal(await icon.getAttribute('data-pending-opportunity'), '');
  assert.equal(await page.locator('#start-distill').isEnabled(), true);
  const before = await snapshot(page), durable = await disk(page);
  await icon.tap();
  const portrait = dialog(page).locator('[data-staff-encounter=distill]');
  await portrait.waitFor();
  await page.waitForFunction(() => amberPlacement.snapshot().staffProgression.distill.noticed);
  const seen = await snapshot(page), noticed = await disk(page);
  assert.equal(seen.staff.hired, false);
  assert.equal(seen.core.cash, before.core.cash);
  assert.deepEqual(seen.core.totals, before.core.totals);
  assert.deepEqual(seen.operations.slice(0, -1), before.operations);
  assert.equal(seen.operations.at(-1).key, 'staff-opportunity-notice');
  assert.equal(seen.operations.at(-1).value.kind, 'distill');
  assert.equal(noticed.revision, durable.revision + 1);
  assert.deepEqual(JSON.parse(noticed.raw).game.operations, seen.operations);
  const hire = action(page, 'staff-opportunity-hire', 'distill');
  assert.equal(await hire.isDisabled(), true);
  assert.match(await dialog(page).innerText(), /採用と次の仕込み\s+ビン詰めに\s*£572\s+必要/);
  await action(page, 'staff-opportunity-later').tap();
  await dialog(page).waitFor({state:'hidden'});
  assert.deepEqual(await disk(page), noticed);

  await resume(page);
  await clearIntro(page);
  await enterDistill(page);
  await icon.tap();
  await hire.waitFor();
  assert.equal(await icon.getAttribute('data-pending-opportunity'), null);
  assert.equal(await portrait.count(), 0, 'revisiting the noticed offer shows the terms without a new encounter');
  assert.equal(await hire.isDisabled(), true);
  const revisit = await disk(page);
  assert.equal(revisit.raw, noticed.raw);
  // A dispatched click reaches the application handler even if native input is disabled.
  await hire.dispatchEvent('click');
  await action(page, 'staff-opportunity-later').tap();
  await dialog(page).waitFor({state:'hidden'});
  assert.deepEqual(await snapshot(page), seen);
  assert.deepEqual(await disk(page), revisit);
}, {engine, timeout:120000});

async function waitMonth(page, month) {
  await page.waitForFunction(month => amberPlacement.snapshot().core.month >= month, month);
  const stored = JSON.parse((await disk(page)).raw).game;
  assert.equal(stored.core.month, month);
  const current = await snapshot(page);
  assert.deepEqual(finance(stored), finance(current));
  return current;
}

function assertMonthlyBalance(before, after, cost) {
  assert.equal(cash(after.core.totals.costs - before.core.totals.costs), cash(cost));
  const revenue = cash(after.core.totals.revenue - before.core.totals.revenue);
  const upkeep = cash(after.core.totals.upkeep - before.core.totals.upkeep);
  assert.equal(cash(after.core.cash - before.core.cash), revenue - upkeep - cash(cost));
}

cutBrowser('a due bottler publishes one release and charges one salary at the actual month boundary', async open => {
  const {cask, record} = await staffCareer('bottling');
  const page = await open(record);
  await clearIntro(page);
  await waitForRoom(page, 'warehouse');
  const before = await snapshot(page);
  assert.equal(before.staffExperience.manualBottles, 150);
  const icon = page.locator('#open-staff-panel');
  assert.match(await icon.textContent(), /ビン詰め担当者/);
  await icon.tap();
  const hire = action(page, 'staff-opportunity-hire', 'bottling');
  await hire.tap();
  await page.locator('#action-dialog[open][data-kind=bottler-panel]').waitFor();
  const hired = await snapshot(page);
  assert.equal(hired.staffProgression.bottling.hired, true);
  assert.equal(before.core.cash - hired.core.cash, 20);
  assert.equal(hired.core.totals.costs - before.core.totals.costs, 20);
  assert.deepEqual(hired.operations.slice(before.operations.length).map(op => op.key), [
    'staff-opportunity-notice', 'bottling-staff-hire'
  ]);
  assert.match(await dialog(page).innerText(), /給料\s*£2／回/);

  await action(page, 'bottling-policy-edit').tap();
  await page.locator('#bottling-condition').fill('2');
  await action(page, 'bottling-policy-save').tap();
  const toggle = action(page, 'bottling-toggle', cask);
  await toggle.tap();
  await page.waitForFunction(cask => document.querySelector(
    '[data-action=bottling-toggle][data-id="' + cask + '"]'
  )?.getAttribute('aria-checked') === 'true', cask);
  const queued = await snapshot(page);
  const reservation = queued.automation.reservations.find(row => row.caskId === cask);
  assert.equal(reservation.status, 'active');
  assert.equal(reservation.age, 2);
  assert.equal(reservation.count, 10);
  assert.equal(queued.core.cash, hired.core.cash);
  assert.deepEqual(queued.core.totals, hired.core.totals);
  assert.deepEqual(queued.releases, hired.releases);
  assert.deepEqual(finance(JSON.parse((await disk(page)).raw).game), finance(queued));

  await action(page, 'cancel').tap();
  await page.locator('[data-cask-id="' + cask + '"]').tap();
  assert.equal(await action(page, 'bottling-manual').isDisabled(), true);
  await page.keyboard.press('Escape');
  await dialog(page).waitFor({state:'hidden'});
  const clock = page.locator('#toggle-time');
  await clock.tap();
  const waiting = await waitMonth(page, queued.core.month + 1);
  assertMonthlyBalance(queued, waiting, 0);
  assert.equal(waiting.core.casks.find(row => row.id === cask).age, 1);
  assert.equal(waiting.automation.lastBottlings.length, 0);
  assert.equal(waiting.releases.length, queued.releases.length);

  const due = await waitMonth(page, queued.core.month + 2);
  assertMonthlyBalance(waiting, due, 32);
  assert.equal(due.automation.lastBottlings.length, 1);
  const receipt = due.automation.lastBottlings[0];
  assert.equal(receipt.caskId, cask);
  assert.equal(receipt.month, due.core.month);
  assert.equal(receipt.count, 10);
  assert.equal(receipt.cost, 30);
  assert.equal(receipt.salary, 2);
  assert.equal(due.releases.length, waiting.releases.length + 1);
  const released = due.releases.at(-1);
  assert.equal(released.caskId, cask);
  assert.equal(released.productId, receipt.productId);
  assert.equal(released.bottles, 10);
  assert.equal(released.age, 2);
  assert.equal(due.core.products.find(product => product.id === receipt.productId).stock, 10);
  assert.equal(due.staffExperience.manualBottles, 150);
  assert.equal(due.automation.reservations.find(row => row.caskId === cask).status, 'completed');

  const following = await waitMonth(page, queued.core.month + 3);
  await clock.tap();
  await page.waitForFunction(() => !amberPlacement.diagnostics().clockPending &&
    document.querySelector('#toggle-time').textContent === '時間を進める');
  assertMonthlyBalance(due, following, 0);
  assert.equal(following.releases.length, due.releases.length);
  assert.equal(following.automation.lastBottlings.length, 0);
  const saved = await disk(page);
  await resume(page);
  await clearIntro(page);
  assert.deepEqual(await snapshot(page), following);
  assert.deepEqual(await disk(page), saved);
  await page.locator('#open-ledger').tap();
  await page.locator('#ledger-section-releases').tap();
  const release = dialog(page).locator('[data-action=ledger-release][data-id="release:' + released.id + '"]');
  await release.waitFor();
  assert.equal(await release.count(), 1);
  assert.match(await release.innerText(), /10本/);
}, {engine});
