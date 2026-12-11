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
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';

const root = new URL('../../', import.meta.url);
const url = 'https://sukimastock.github.io/yumaniwa-town-staging/works/ambertime/';
const saveKey = 'sukimastock.local-ambertime.main.v69';
const types = { html: 'text/html', js: 'text/javascript', mjs: 'text/javascript',
  ttf: 'font/ttf', png: 'image/png', wav: 'audio/wav' };

// Reconstruct the genuine offer month from the archived career, including each
// historical recall and ledger update. Never manufacture an offer or any stock.
async function careerAtOffer() {
  const context = vm.createContext({ structuredClone, Event, console, setTimeout, clearTimeout,
    document: { documentElement: { dataset: {} }, dispatchEvent() {} } });
  vm.runInContext('globalThis.window=globalThis', context);
  vm.runInContext(await readFile(new URL('v69/preview-cases-a.js', root), 'utf8') +
    ';const amberTimePreviewCasesB={};', context);
  const code = await readFile(new URL('v69/game.js', root), 'utf8');
  const boundary = 'var caskSlots = [null, null, null, null];';
  assert.ok(code.includes(boundary));
  await vm.runInContext(code.replace(boundary, `{
    const archived = JSON.parse(amberTimePreviewCasesA['pair-origin']).game;
    const first = archived.operations.findIndex(op => !op.key.startsWith('enable-') && op.key !== 'adopt-placement');
    function withHistory(snapshot, index) {
      const state = {};
      for (const key of Object.keys(archived)) {
        if (key === 'origin') state.origin = archived.origin;
        else if (key === 'operations') state.operations = archived.operations.slice(0,index+1);
        else if (Object.hasOwn(snapshot,key)) state[key] = snapshot[key];
      }
      return state;
    }
    let offered, recall, history;
    D.replayDistilleryOperations(archived, ({index,before,after}) => {
      if (offered || index < first-1) return;
      const next = withHistory(after,index);
      if (index === first-1) {
        recall = initializeRecall(next);
        history = initializeHistoryRecord(next);
        return;
      }
      const prev = withHistory(before,index-1);
      recall = advanceRecall(prev,next,recall);
      history = advanceHistoryRecord(prev,next,history);
      if (next.shop.offer?.shopId === 'department') offered = next;
    });
    validateDistillery4(offered);
    globalThis.record = JSON.stringify({version:9,game:compactVerifiedGame(offered),elapsed:0,userPaused:true,
      caskSlots:initializeCaskSlots(offered),historyRecord:history,recallRecord:recall,
      recentLedger:migrateRecentLedger(offered,{replay:observer=>D.replayDistilleryOperations(offered,observer)})});
    return;
  }\n${boundary}`), context);
  return context.record;
}

for(let repeat=1;repeat<=6;repeat++) test('room stage2 '+repeat, {
  skip: !process.env.AMBER_BROWSER_MODULE, timeout: 120000,
}, async () => {
  const record = await careerAtOffer();
  const { chromium } = await import(process.env.AMBER_BROWSER_MODULE);
  const browser = await chromium.launch({executablePath:process.env.AMBER_BROWSER_EXECUTABLE});
  try {
    for (const accept of [true, false]) {
      const page = await browser.newPage({viewport:{width:390,height:680},hasTouch:true,reducedMotion:'reduce'});
      await trackRoom(page);
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.route('**/*', async route => {
        if (!route.request().url().startsWith(url)) return route.abort();
        const file = route.request().url().slice(url.length).split('?')[0] || 'index.html';
        await route.fulfill({body:await readFile(new URL(file,root)),contentType:types[file.split('.').at(-1)]});
      });
      await page.addInitScript(({saveKey,record}) => localStorage.setItem(saveKey,record), {saveKey,record});
      await page.goto(url);
      const tap = selector => page.locator(selector).first().tap();
      async function closeDialogs() {
        for (let i=0; i<5 && await page.locator('#action-dialog').isVisible(); i++) await tap('#dialog-actions [data-close="true"]:visible,#dialog-actions [data-return="true"]:visible,#close-dialog:visible');
      }
      async function ledger() {
        await tap('#open-ledger');
        await tap('#ledger-section-shops');
      }
      async function mapAtTown() {
        await tap('#open-world-map');
        const stage = page.locator('.m0-stage-name');
        for(let i=0;i<6 && await stage.innerText() !== '町';i++) {
          const farther = ['地方','日本','地球'].includes(await stage.innerText());
          await tap(farther ? '[data-m0="stage-prev"]' : '[data-m0="stage-next"]');
        }
        assert.equal(await stage.innerText(), '町');
      }
      await tap('#entry-continue');
      await page.locator('#open-ledger').waitFor();
      if(await page.locator('[data-action="map-continue"]').isVisible()) await tap('[data-action="map-continue"]');
      await tap('[data-room="sales"]:visible');
      try { await page.locator('#shop-offer').first().tap({timeout:4000}); } catch(error) { await roomEvidence(page,'stage2 opening '+repeat); throw error; }
      await tap('[data-action="stockist-open"][data-id="department"]');
      await page.locator('[data-market-shop="department"]').waitFor();
      if (accept) {
        const calendar = await page.locator('#calendar').innerText();
        await tap('[data-market-place="department"]');
        await tap('[data-market-confirm="department"]');
        await page.locator('[data-market-shop="department"]').waitFor({state:'detached'});
        assert.equal(await page.locator('#calendar').innerText(),calendar);
        await ledger();
        await tap('#ledger-shop-department');
        const text = await page.locator('#dialog-body').innerText();
        assert.match(text,/5本 特選納品/);
        assert.doesNotMatch(text,/納品待ち/);
      } else {
        await tap('[data-market-stage="1"]');
        for (let month=0; month<8; month++) {
          await tap('[data-market-release="15"]');
          await tap('[data-market-portion="all"]');
          const target = page.locator('[data-market-place="trial-region-desk"]');
          const capacity = Number((await target.innerText()).match(/買取可能 (\d+)本/)[1]);
          await target.tap();
          const confirm = page.locator('[data-market-confirm="deliver"]');
          await confirm.waitFor();
          const summary = await page.locator('.market-return').innerText();
          const count = Number(summary.match(/へ (\d+)本/)[1]);
          assert.ok(count > 0 && count <= capacity);
          assert.equal(summary.includes('今月の買取残り ' + capacity + '本'), count === capacity);
          assert.match(summary, /合計 £[\d.]+/);
          await confirm.tap();
          await confirm.waitFor({state:'hidden'});
          if (await page.locator('#shop-offer').getAttribute('data-pending-direct') === null) break;
          const date = await page.locator('#calendar').innerText();
          await tap('#toggle-time');
          await page.waitForFunction(before => document.querySelector('#calendar').innerText !== before, date);
          await tap('#toggle-time');
        }
        assert.equal(await page.locator('#shop-offer').getAttribute('data-pending-direct'),null);
        await tap('#shop-offer');
        assert.equal(await page.locator('[data-action="stockist-open"][data-id="department"]').count(),0);
        await closeDialogs();
        await ledger();
        assert.equal(await page.locator('#ledger-shop-department').count(),0);
        await closeDialogs();
        await mapAtTown();
        assert.equal(await page.locator('.m0-pin[data-m0-shop="department"]').count(),0);
        assert.doesNotMatch(await page.locator('#automatic-news').innerText(), /百貨店から申し出/);
      }
      assert.deepEqual(errors, []);
      await page.close();
    }
  } finally { await browser.close(); }
});
