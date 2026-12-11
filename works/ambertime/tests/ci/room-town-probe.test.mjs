const trackRoom = page => page.addInitScript(() => {
  window.roomInput=[];
  for (const type of ['pointerdown','pointerup','click']) addEventListener(type,event=>{
    const button=event.target.closest?.('#room-nav [data-room]');
    if(button) roomInput.push({type, target:button.dataset.room, body:document.body.dataset.room,
      front:document.querySelector('#action-dialog[open]')?.dataset.kind,
      x:event.clientX,y:event.clientY});
  },true);
});
async function roomEvidence(page, key) {
  const state=await page.evaluate(()=>({
    input:window.roomInput,room:document.body.dataset.room,scene:document.querySelector('#scene-root')?.dataset.room,
    active:window.amberPlacement?.diagnostics(),
    dialog:document.querySelector('#action-dialog[open]')?.dataset.kind,
    title:document.querySelector('#action-dialog[open] #dialog-title')?.innerText,
    mapContinue:document.querySelector('[data-action=map-continue]')?.outerHTML,
    canShop:document.querySelector('#shop-offer')?.outerHTML,
    nav:document.querySelector('#room-nav [data-room=sales]')?.outerHTML,
    marketHidden:document.querySelector('#market-board')?.hidden,
    visibility:document.visibilityState,
    focus:document.activeElement?.outerHTML.slice(0,190)
  }));
  if(state.active?.ui) delete state.active.ui;
  if(state.active?.market) delete state.active.market;
  console.log('ROOM_PROBE '+JSON.stringify({key,state}));
}
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';
import {checkRecovery, cutBrowser, denyNextWrite, disk, resume, snapshot} from '../v69-cut-browser.mjs';

const origin = 'https://sukimastock.github.io/yumaniwa-town-staging/works/ambertime/';
const root = new URL('../../', import.meta.url);
const types = {js:'text/javascript', html:'text/html', mjs:'text/javascript', png:'image/png', wav:'audio/wav', ttf:'font/ttf'};
const anchor = 'boot();\nif (debugEnabled';

test('a blocked local conversation fits the distant shelf and opens its store without moving the map', {
  skip: !process.env.AMBER_BROWSER_MODULE, timeout: 90000
}, async () => {
  const {chromium} = await import(process.env.AMBER_BROWSER_MODULE);
  const browser = await chromium.launch({executablePath:process.env.AMBER_BROWSER_EXECUTABLE});
  try {
    for (const [width,height] of [[360,568],[375,620],[390,680],[430,740]]) {
      const page = await browser.newPage({viewport:{width,height},hasTouch:true,reducedMotion:'reduce'});
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.route('**/*', async route => {
        const url = route.request().url();
        if (!url.startsWith(origin)) return route.abort();
        const file = url.slice(origin.length).split('?')[0] || 'index.html';
        let body = await readFile(new URL(file, root));
        // Exercise the shipped presentation with a single known committed slot
        // and a temporary layout obstacle. The saved career itself stays intact.
        if (file === 'v69/game.js') {
          const source = body.toString();
          assert.ok(source.includes(anchor));
          body = source.replace(anchor, `
            let storyBlocked = false;
            const naturalLayout = scene2.dialogueLayout.bind(scene2);
            scene2.dialogueLayout = (...args) => storyBlocked ? null : naturalLayout(...args);
            window.townTest = {
              queue() {
                automaticNews.reset();
                dialogueNotice.reset();
                storyBlocked = true;
                farSalesSince = performance.now() - 13000;
                const month = game.core.month;
                const before = {...game,core:{...game.core,month:month-1}};
                dialogueNotice.commit(before,game,{id:'test-opportunity',kind:'daily',key:'gift',shopId:'department',month});
                dialogueNotice.update();
                return {pending:pendingOrdinaryDialogue,view:currentMapBrowse()};
              },
              unblock() {
                storyBlocked = false;
                document.querySelector('.market-partners').dispatchEvent(new Event('scroll'));
                dialogueNotice.update();
                return automaticNews.active;
              },
              details() {return {modal,view:currentMapBrowse(),stage:currentSalesStage()}}
            };
            ` + anchor);
        }
        await route.fulfill({body,contentType:types[file.split('.').at(-1)]});
      });
      await page.goto(origin + '?debug=1&preview=1&local-start=overseas-27-3-60');
      await page.locator('[data-action="map-continue"]').click();
      await page.locator('#room-nav [data-room=sales]').tap();
      const stage = page.locator('.market-stage-label');
      for (let i=0;i<6 && await stage.innerText() !== '世界';i++)
        await page.locator('[data-market-stage="1"]').tap();
      assert.equal(await stage.innerText(),'世界');
      const prepared = await page.evaluate(() => townTest.queue());
      assert.ok(prepared.pending?.shopId);
      const line = page.locator('#shop-dialogue-notice');
      assert.equal(await line.isVisible(),false);
      assert.equal(await page.evaluate(() => townTest.unblock()),null,'defer until the shelf stops scrolling');
      await line.waitFor();
      const board = await page.locator('#market-board').boundingBox();
      const bubble = await line.boundingBox();
      assert.ok(board.y + board.height <= bubble.y + 1);
      await line.tap();
      const result = await page.evaluate(() => townTest.details());
      assert.equal(result.modal.kind,'stockist');
      assert.equal(result.modal.shopId,prepared.pending.shopId);
      assert.deepEqual(result.view,prepared.view);
      assert.equal(result.stage,6);
      assert.deepEqual(errors,[]);
      await page.close();
    }
  } finally {
    await browser.close();
  }
});

// Use the same shipped career and lawful order as the formal aftertaste
// regression. Leave the notification month itself to the real browser clock.
async function aftertasteCheckpoint() {
  const [source, cases] = await Promise.all(['game.js', 'preview-cases-b.js']
    .map(file => readFile(new URL('v69/' + file, root), 'utf8')));
  const checkpoint = 'var caskSlots = [null, null, null, null];';
  assert.equal(source.split(checkpoint).length, 2);
  const context = vm.createContext({structuredClone, Event, console, setTimeout, clearTimeout,
    document:{documentElement:{dataset:{}}, dispatchEvent(){}}});
  vm.runInContext('globalThis.window=globalThis', context);
  vm.runInContext(cases, context);
  await vm.runInContext(source.replace(checkpoint, `{
    const timing = PARALLEL_PARAMETERS2;
    const options = {enabled:true, serialize:D.serializeDistillery, restore:D.restoreDistillery,
      monthMs:timing.monthMs, stepMs:timing.distillStepMs};
    let session = readSession(amberTimePreviewCasesB['valley-successor'], options);
    pendingRecall = session.recallRecord;
    function step(action, ...args) {
      const before = session.game, next = action(before, ...args);
      session = {game:next, historyRecord:advanceHistoryRecord(before, next, session.historyRecord),
        recentLedger:advanceRecentLedger(before, next, session.recentLedger),
        caskSlots:reconcileCaskSlots(next, session.caskSlots), recallRecord:pendingRecall};
    }
    step(D.placeLocalShelf,{shopId:'r-valley', productId:33, count:3,
      autoSupply:false, index:session.game.operations.length});
    while (session.game.core.month < 329) {
      if (session.game.trade.offer) step(D.declineOffer);
      const month = session.game.core.month;
      step(D.tickDistillery, month, {fundsSales:true});
      if (session.game.core.month !== month + 1) throw Error('The aftertaste fixture did not advance');
    }
    globalThis.record = serializeSession(session.game, {
      ...session, userPaused:true, elapsed:timing.monthMs - timing.distillStepMs
    }, options);
    return;
  }\n${checkpoint}`), context);
  assert.ok(context.record);
  return context.record;
}

function observeReply(source) {
  const arm = 'if (reply && reply.month > before2.core.month) pendingAftertaste = reply;';
  for (const marker of [anchor, arm]) assert.equal(source.split(marker).length, 2, marker);
  return source.replace(anchor, `
    window.replyHistory = [];
    window.replyDiagnostic = () => ({
      note: pendingAftertaste, current: automaticNews.active, status: ordinaryNoticeSafe(),
      quiet: quietNoticeSafe(), layout: pendingAftertaste && !!shopDialogueLayout(pendingAftertaste),
      month:game.core.month, room, modal:modal?.kind
    });
  ` + anchor).replace(arm, `
    if (reply && reply.month > before2.core.month) {
      window.replyHistory.push({id:reply.id, raw:lastSavedText});
      pendingAftertaste = reply;
    }
  `);
}

for(let repeat=1;repeat<=6;repeat++) cutBrowser('room town '+repeat, async open => {
  const page = await open(await aftertasteCheckpoint(), {bundle:observeReply,preparePage:trackRoom});
  const mapIntro = page.locator('[data-action="map-continue"]');
  if (await mapIntro.isVisible()) await mapIntro.tap();
  await page.locator('#action-dialog').waitFor({state:'hidden'});
  await page.locator('#room-nav [data-room=sales]').tap();
  try { await page.locator('#market-board').waitFor({timeout:4000}); } catch(error) { await roomEvidence(page,'town opening '+repeat); throw error; }
  const reply = page.locator('#shop-dialogue-notice .shop-dialogue-line[data-dialogue-kind=aftertaste]');
  assert.equal(await reply.isVisible(), false);

  const clockStart = new Date('2026-12-10T08:00:00Z');
  await page.clock.install({time:clockStart});
  await page.clock.pauseAt(new Date(+clockStart + 1000));
  const toggle = page.locator('#toggle-time');
  await toggle.evaluate(button => button.click());
  await page.waitForFunction(() => amberPlacement.diagnostics().clockPending, null, {polling:25});
  const previous = await disk(page);
  const before = await snapshot(page);
  assert.equal(before.core.month, 329);
  const receipt = before.shop.deliveries.find(row => row.id === 46);
  assert.deepEqual([receipt.shopId, receipt.productId, receipt.releaseId, receipt.month], ['r-valley', 33, 11, 329]);
  assert.ok(receipt.count > 0 && receipt.revenue > 0);
  await denyNextWrite(page);
  await page.clock.runFor(100);
  await checkRecovery(page);
  assert.deepEqual(await disk(page), previous);
  assert.deepEqual(await snapshot(page), before);
  assert.equal(await page.evaluate(() => replyHistory.length), 0);
  assert.equal(await reply.isVisible(), false);

  await page.locator('#retry-save').evaluate(button => button.click());
  await page.waitForFunction(() => document.getElementById('recovery').hidden &&
    amberPlacement.diagnostics().clockPending, null, {polling:25});
  await page.clock.runFor(100);
  await page.waitForFunction(() => amberPlacement.snapshot().core.month === 330 &&
    amberPlacement.diagnostics().clockPending, null, {polling:25});
  const settled = await disk(page);
  assert.equal(settled.revision, previous.revision + 2);
  assert.equal(JSON.parse(settled.raw).game.core.month, 330);
  const expectedReply = `shop-dialogue-aftertaste:${before.seed}:46`;
  assert.deepEqual(await page.evaluate(() => replyHistory), [{id:expectedReply, raw:settled.raw}]);
  // Give this long reply and its package enough vertical room in the real layout.
  await page.setViewportSize({width:430,height:930});
  for (let step = 0; step < 40 && !await reply.isVisible(); step++) {
    const activeNotice = page.locator('#automatic-news');
    if (await activeNotice.isVisible()) await activeNotice.evaluate(node =>
      node.dispatchEvent(new KeyboardEvent('keydown', {key:'Escape', bubbles:true})));
    await page.clock.runFor(100);
  }
  assert.equal(await reply.isVisible(), true, JSON.stringify(await page.evaluate(() => replyDiagnostic())));
  assert.equal(await reply.getAttribute('data-dialogue-id'), expectedReply);
  assert.match(await reply.locator('.shop-dialogue-store').textContent(), /太陽食堂/);
  assert.equal(await reply.locator('.shop-dialogue-package').count(), 1);
  assert.deepEqual(await disk(page), settled);

  await reply.locator('..').evaluate(node =>
    node.dispatchEvent(new KeyboardEvent('keydown', {key:'Escape', bubbles:true})));
  assert.equal(await reply.isVisible(), false);
  assert.deepEqual(await disk(page), settled);
  await toggle.evaluate(button => button.click());
  await page.waitForFunction(() => !amberPlacement.diagnostics().clockPending, null, {polling:25});
  const paused = await disk(page);
  const {userPaused, elapsed, ...pausedState} = JSON.parse(paused.raw);
  assert.equal(userPaused, true);
  assert.ok(elapsed < 6000);
  const {userPaused:wasPaused, elapsed:previousElapsed, ...settledState} = JSON.parse(settled.raw);
  assert.equal(wasPaused, false);
  assert.equal(previousElapsed, 0);
  assert.deepEqual(pausedState, settledState);
  await page.clock.resume();
  await resume(page);
  assert.equal(await page.evaluate(() => replyHistory.length), 0);
  assert.deepEqual(await disk(page), paused);
  assert.equal(await reply.isVisible(), false);
}, {engine:process.env.AMBER_TOWN_ENGINE ?? 'chromium'});
