import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import {cutBrowser, disk, resume, snapshot} from './v69-cut-browser.mjs';
import {career} from './v69-staff-fixture.mjs';

const root = new URL('../', import.meta.url);
const dialog = page => page.locator('#action-dialog[open]');
const reveal = page => dialog(page).locator('.map-introduction');
const notice = page => page.locator('#automatic-news');
const continueMap = page => dialog(page).locator('[data-action="map-continue"]');
const visible = locator => locator.filter({visible:true});

async function beforeNationalArrival() {
  // Stop the shipped national career on the operation immediately preceding
  // its first national rumor. The actual browser performs the month transition.
  const [bundle, fixtures] = await Promise.all([
    readFile(new URL('v69/game.js', root), 'utf8'),
    readFile(new URL('v69/preview-cases-a.js', root), 'utf8')
  ]);
  const boundary = 'var caskSlots = [null, null, null, null];';
  assert.equal(bundle.split(boundary).length, 2);
  const context = vm.createContext({structuredClone, Event, console, setTimeout, clearTimeout,
    document:{documentElement:{dataset:{}}, dispatchEvent(){}}});
  vm.runInContext('globalThis.window=globalThis', context);
  vm.runInContext(fixtures, context);
  await vm.runInContext(bundle.replace(boundary, `{
    shopName = id => SHOPS4.find(row => row.id === id)?.name ?? id;
    const archive = JSON.parse(amberTimePreviewCasesA["national-3-3-36"]).game;
    const first = archive.operations.findIndex(op => !op.key.startsWith("enable-") && op.key !== "adopt-placement");
    const context = emptyReplayContext();
    let state = newDistillery5(archive.seed), history, recall;
    for (const [index, operation] of archive.operations.entries()) {
      const next = apply4(state, operation, context, index);
      if (mapProgress(state).max < 5 && mapProgress(next).reached.national) {
        if (operation.key !== "month" || state.core.month !== 77 || mapProgress(state).max !== 3 ||
            next.core.month !== 78 || mapProgress(next).max !== 5) throw Error("National reveal fixture changed");
        globalThis.record = serializeSession(state, {
          userPaused:true, elapsed:PARALLEL_PARAMETERS2.monthMs-PARALLEL_PARAMETERS2.distillStepMs,
          caskSlots:initializeCaskSlots(state), historyRecord:history, recallRecord:recall,
          recentLedger:migrateRecentLedger(state,{replay:observe=>D.replayDistilleryOperations(state,observe)})
        }, {enabled:true, serialize:D.serializeDistillery, restore:D.restoreDistillery,
          monthMs:PARALLEL_PARAMETERS2.monthMs, stepMs:PARALLEL_PARAMETERS2.distillStepMs});
        break;
      }
      if (index === first - 1) {
        history = initializeHistoryRecord(next);
        recall = initializeRecall(next);
      } else if (index >= first) {
        history = advanceHistoryRecord(state,next,history);
        recall = advanceRecall(state,next,recall);
      }
      state = next;
    }
    return;
    } ${boundary}
  `), context);
  assert.ok(context.record, 'The fixture must reach a national rumor through a real month operation');
  return context.record;
}

const announced = page => page.evaluate(() => {
  const key = Object.keys(localStorage).find(name => name.endsWith('.map-reveal.v1'));
  return JSON.parse(localStorage.getItem(key)).announced;
});

async function assertUnchanged(page, checkpoint) {
  assert.deepEqual(await snapshot(page),checkpoint.state);
  assert.deepEqual(await disk(page),checkpoint.saved);
}

async function waitForFormalSession(page) {
  await page.waitForFunction(() => {
    const state = window.amberPlacement?.snapshot();
    // The archive predates these two migrations. Painting the room alone
    // does not imply that the last migration has published its state.
    return state?.realityAging && state.department?.immediateVersion &&
      !document.getElementById('game').hidden &&
      document.getElementById('save-status').textContent === '保存済み' &&
      window.amberPlacement.diagnostics().canSave;
  }, null, {polling:50});
}

async function checkpoint(page) {
  const state = await snapshot(page), saved = await disk(page);
  assert.deepEqual(JSON.parse(saved.raw).game.operations,state.operations);
  return {state,saved};
}

async function viewAndClose(page, stage, text) {
  await reveal(page).waitFor();
  assert.match(await reveal(page).textContent(), text);
  assert.equal(await announced(page), stage);
  const reached = await checkpoint(page);
  await continueMap(page).tap();
  await dialog(page).waitFor({state:'hidden'});
  assert.equal(await announced(page),stage);
  await assertUnchanged(page,reached);
  // Open and close a normal modal to exercise a subsequent render.
  await page.locator('#open-ledger').tap();
  await dialog(page).waitFor();
  assert.equal(await reveal(page).count(),0);
  await page.keyboard.press('Escape');
  await dialog(page).waitFor({state:'hidden'});
  await assertUnchanged(page,reached);
}

async function firstBottling(open) {
  const c = await career(), caskId = c.fill();
  for (let month=0;month<14;month++) c.step(c.D.tickDistillery);
  const page = await open(c.record());
  await waitForFormalSession(page);
  assert.equal(await announced(page),0);
  assert.equal(await reveal(page).count(),0);

  await page.locator(`#cask-rack [data-cask-id="${caskId}"]`).tap();
  await dialog(page).locator('#open-bottle').tap();
  await dialog(page).locator('#brand-name').fill('Amber Map');
  await dialog(page).locator('[data-action="brand-next"]').tap();
  await dialog(page).locator('#bottle-count').selectOption('5');
  await dialog(page).locator('[data-action="bottle"]').tap();
  const proceed = dialog(page).locator('[data-action="first-bottle-proceed"]');
  await proceed.waitFor();
  const bottled = await checkpoint(page);
  assert.equal(bottled.state.releases.length,1);
  assert.equal(bottled.state.releases[0].bottles,5);
  assert.equal(await announced(page),0,'The bottling ceremony takes precedence over the map');
  await proceed.tap();
  await waitForReveal(page);
  await assertUnchanged(page,bottled);
  await viewAndClose(page,1,/最初の一本/);
  await page.close();
}

async function dismissNews(page) {
  // Escape is the production dismissal route; activating the notice itself
  // would navigate on purpose and exercise a separate path.
  await notice(page).focus();
  await notice(page).press('Escape');
}

async function waitForReveal(page) {
  for (let displayed=0;displayed<8;displayed++) {
    await visible(reveal(page)).or(visible(notice(page))).first().waitFor();
    if (await reveal(page).isVisible()) return;
    await dismissNews(page);
  }
  assert.fail('The map reveal remained blocked after dismissing the news');
}

async function advanceToNational(open) {
  const page = await open(await beforeNationalArrival());
  await waitForFormalSession(page);
  const earlier = await checkpoint(page);
  assert.equal(earlier.state.core.month,77);
  assert.equal(await announced(page),3,'Previously reached town is already introduced');
  assert.equal(await reveal(page).count(),0);

  const startTime = new Date('2026-12-10T08:00:00Z');
  await page.clock.install({time:startTime});
  await page.clock.pauseAt(new Date(+startTime+1000));
  await page.locator('#toggle-time').evaluate(button=>button.click());
  await page.waitForFunction(()=>window.amberPlacement.diagnostics().clockPending,null,{polling:25});
  await page.clock.runFor(100);
  // Either surface can satisfy the wait, but only the sellout announcement
  // is acceptable as the first visible result of this month.
  await visible(notice(page).filter({hasText:/完売/})).or(visible(reveal(page))).first().waitFor();
  const reached = await checkpoint(page);
  assert.equal(reached.state.core.month,78);
  assert.deepEqual(reached.state.operations.slice(0,earlier.state.operations.length),earlier.state.operations);
  assert.ok(reached.state.labConnection.town.arrivals.some(row => row.to === 'national-food' &&
    row.month===78 && row.channel !== 'direct'));
  assert.equal(await reveal(page).count(),0,'A live sellout notice defers the newly reached map');
  assert.equal(await notice(page).isVisible(),true);
  assert.match(await notice(page).textContent(),/完売/);
  assert.equal(await announced(page),3);

  await dismissNews(page);
  await waitForReveal(page);
  await assertUnchanged(page,reached);
  assert.equal(await page.evaluate(()=>amberPlacement.diagnostics().clockPending),false);
  await viewAndClose(page,5,/全国/);

  // Pause through the normal control before reloading, so the restore
  // assertion cannot race another month tick once real timers resume.
  await page.locator('#toggle-time').evaluate(button=>button.click());
  await page.waitForFunction(() => document.getElementById('toggle-time').textContent === '時間を進める',
    null, {polling:25});
  const paused = await checkpoint(page);
  assert.deepEqual(paused.state,reached.state);
  assert.equal(JSON.parse(paused.saved.raw).userPaused,true);
  assert.equal(paused.saved.revision,reached.saved.revision+1);
  await page.clock.resume();
  await resume(page);
  await waitForFormalSession(page);
  assert.equal(await announced(page),5);
  assert.equal(await reveal(page).count(),0,'Reopening the formal save must not replay the reveal');
  await assertUnchanged(page,paused);
}

export function registerMapReveal(name) {
  cutBrowser(name, async open => {
    await firstBottling(open);
    await advanceToNational(open);
  }, {engine:process.env.AMBER_MAP_REVEAL_ENGINE ?? 'chromium'});
}
