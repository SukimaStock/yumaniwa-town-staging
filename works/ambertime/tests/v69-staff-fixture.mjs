import assert from 'node:assert/strict';
import {readFile,mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import vm from 'node:vm';

const root = new URL('../', import.meta.url);
const origin = 'https://sukimastock.github.io/yumaniwa-town-staging/works/ambertime/';
const key = 'sukimastock.local-ambertime.main.v69';
const mime = {html:'text/html', js:'text/javascript', mjs:'text/javascript', ttf:'font/ttf', wav:'audio/wav', png:'image/png'};
export const sizes = [[360,568], [375,620], [390,680], [430,740], [1280,800]];

// Use the shipped model to build a real paused session. The browser receives
// the unmodified application and goes through its normal storage and title UI.
export async function career() {
  const ctx = vm.createContext({structuredClone, Event, console, setTimeout, clearTimeout,
    document:{documentElement:{dataset:{}},dispatchEvent(){}}});
  vm.runInContext('globalThis.window = globalThis',ctx);
  const code = await readFile(new URL('v69/game.js', root),'utf8');
  const boundary = 'var caskSlots = [null, null, null, null];';
  assert.ok(code.includes(boundary));
  await vm.runInContext(code.replace(boundary,`
    shopName = id => SHOPS4.find(s => s.id === id)?.name ?? id;
    const startGame = enableImmediateDepartment(enableRealityAging(D.newBottlingAssignmentDistillery(27)));
    pendingRecall = initializeRecall(startGame);
    globalThis.model = {
      D, initializeHistoryRecord, advanceHistoryRecord,
      initial: startGame,
      encode: (g,historyRecord) => serializeSession(g,{
        userPaused:true,elapsed:0,caskSlots:initializeCaskSlots(g),
        recentLedger:migrateRecentLedger(g,{replay:observer=>D.replayDistilleryOperations(g,observer)}),
        historyRecord,recallRecord: pendingRecall
      },{enabled:true,serialize:D.serializeDistillery,restore:D.restoreDistillery,
        monthMs:PARALLEL_PARAMETERS2.monthMs,stepMs:PARALLEL_PARAMETERS2.distillStepMs})
    };
    return;
  `+boundary),ctx);
  const m = ctx.model, {D} = m;
  let game = m.initial, history = m.initializeHistoryRecord(game);
  function step(action, ...args) {
    const next = action(game,...args);
    history = m.advanceHistoryRecord(game,next,history);
    game = next;
  }
  function fill() {
    step(D.startRangeDistillation);
    step(D.beginCollection);
    for (let i=0;i<65;i++) step(D.distillStep);
    assert.equal(game.still.distillation.progress,65);
    step(D.stopDistillation);
    step(D.fillBarrel,'refill');
    return game.core.casks.at(-1).id;
  }
  return {D,step,fill,get game(){ return game; },record:()=>m.encode(game,history)};
}

export async function enter(page) {
  await page.locator('#entry-continue').tap();
  await page.waitForFunction(()=>window.amberPlacement?.diagnostics().canSave &&
    window.amberPlacement.snapshot() && document.documentElement.dataset.fontState === 'ready');
  const map = page.locator('[data-action="map-continue"]');
  if (await map.isVisible()) await map.tap();
  await page.locator('#action-dialog').waitFor({state:'hidden'});
}

export async function staffPage(browser,record,{clock=false}={}) {
  const page = await browser.newPage({hasTouch:true,viewport:{width:390,height:680}});
  page.setDefaultTimeout(30000);
  const errors = [];
  page.on('pageerror', error=>errors.push(error.message));
  await page.route('**/*',async route=>{
    const url = route.request().url();
    if (!url.startsWith(origin)) return route.abort();
    const file = url.slice(origin.length).split('?')[0] || 'index.html';
    if (file === '__seed__') return route.fulfill({body:'<meta charset="utf-8">',contentType:mime.html});
    await route.fulfill({body:await readFile(new URL(file,root)),contentType:mime[file.split('.').at(-1)]});
  });
  await page.goto(origin+'__seed__');
  await page.evaluate(({key,record})=>localStorage.setItem(key,record),{key,record});
  if (clock) await page.clock.install();
  await page.goto(origin+'?debug=1');
  await enter(page);
  return {page,errors,snapshot:()=>page.evaluate(()=>window.amberPlacement.snapshot())};
}

// Capture review images only when requested, outside the tracked design archive.
export async function capture(page,name) {
  const dir = process.env.AMBER_STAFF_SCREENSHOTS;
  if (!dir) return;
  await mkdir(dir,{recursive:true});
  await page.screenshot({path:join(dir,name+'.png')});
}
