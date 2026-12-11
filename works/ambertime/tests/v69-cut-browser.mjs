import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';

const root = new URL('../', import.meta.url);
const url = 'https://sukimastock.github.io/yumaniwa-town-staging/works/ambertime/';
const mime = {html:'text/html', js:'text/javascript', mjs:'text/javascript', css:'text/css', ttf:'font/ttf', wav:'audio/wav', png:'image/png'};
const key = 'sukimastock.local-ambertime.main.v69';

// Generate a valid paused collection at an exact step, including legacy cuts
// the current UI can no longer start. Only the fixture builder runs in a VM.
// The browser always loads the unmodified index and bundle.
export async function collectionRecord({legacy=false, width=12}={}) {
  const source = await readFile(new URL('v69/game.js',root),'utf8');
  const boundary = 'var caskSlots = [null, null, null, null];';
  assert.ok(source.includes(boundary));
  const c = vm.createContext({legacy, width, structuredClone, Event, console, setTimeout, clearTimeout,
    document:{documentElement:{dataset:{}},dispatchEvent(){}}});
  vm.runInContext('globalThis.window=globalThis',c);
  await vm.runInContext(source.replace(boundary, `{
    const initial = createFreshSession(D,42,seed=>enableImmediateDepartment(enableRealityAging(newBottlingAssignmentDistillery(seed))));
    pendingRecall = initial.recallRecord;
    const start = legacy ? 40 : 0;
    let state = legacy ? D.startDistillation(initial.game) : D.startRangeDistillation(initial.game);
    for(let i=0;i<start;i++) state=D.distillStep(state);
    state = D.beginCollection(state);
    for(let i=0;i<width;i++) state=D.distillStep(state);
    globalThis.record=serializeSession(state,{
      userPaused:true, elapsed:state.still.distillation.progress * PARALLEL_PARAMETERS2.distillStepMs,
      caskSlots:initial.caskSlots, recentLedger:advanceRecentLedger(initial.game,state,initial.recentLedger),
      historyRecord:advanceHistoryRecord(initial.game,state,initial.historyRecord), recallRecord:pendingRecall
    },{enabled:true,serialize:D.serializeDistillery,restore:D.restoreDistillery,
      monthMs:PARALLEL_PARAMETERS2.monthMs,stepMs:PARALLEL_PARAMETERS2.distillStepMs});
    return;
  }
  ${boundary}`),c);
  assert.ok(c.record);
  return c.record;
}

export function cutBrowser(name, check, {engine = 'chromium', timeout = 90000} = {}) {
  test(name, {skip: !process.env.AMBER_BROWSER_MODULE, timeout}, async () => {
    const browsers = await import(process.env.AMBER_BROWSER_MODULE);
    const browser = await browsers[engine].launch({executablePath:process.env.AMBER_BROWSER_EXECUTABLE});
    const viewport = {viewport:{width:390,height:680},hasTouch:true,reducedMotion:'reduce'};
    const errors = [];
    const newContext = () => browser.newContext(viewport);
    async function open(record, {context, search = '', preparePage, bundle, enter = true, debug = true} = {}) {
      const page = await (context ? context.newPage() : browser.newPage(viewport));
      page.setDefaultTimeout(15000);
      page.on('pageerror',error=>errors.push(error.message));
      await page.route('**/*',async route=>{
        const request=route.request().url();
        if(!request.startsWith(url)) return route.abort();
        const file=request.slice(url.length).split('?')[0] || 'index.html';
        const bytes = await readFile(new URL(file,root));
        const body = bundle && file === 'v69/game.js' ? bundle(bytes.toString()) : bytes;
        await route.fulfill({body,contentType:mime[file.split('.').at(-1)]});
      });
      if(record) await page.addInitScript(({key,record})=>{
        if(!localStorage.getItem(key)) localStorage.setItem(key,record);
      },{key,record});
      await preparePage?.(page);
      await page.goto(url+'?'+(debug?'debug=1':'')+search);
      if (enter) {
        await page.locator(record?'#entry-continue':'#entry-new').tap();
        await page.locator('#open-ledger').waitFor();
      }
      return page;
    }
    try {
      await check(open,{newContext});
      assert.deepEqual(errors,[]);
    } finally {
      await browser.close();
    }
  });
}

export const snapshot = page => page.evaluate(()=>amberPlacement.snapshot());
export const fillDialog = page => page.locator('#action-dialog[open][data-kind=fill]').waitFor();
export async function resume(page) {
  await page.goto(url+'?debug=1');
  await page.locator('#entry-continue').tap();
  await page.locator('#open-ledger').waitFor();
}
export async function start(page) {
  await page.locator('#start-distill').tap();
  await page.locator('[data-action=flavor-start]').tap();
  const lever=page.locator('#distill-lever');
  await lever.press('ArrowDown');
  await lever.press('ArrowDown');
  await lever.press('Enter');
}
export async function collect(page) {
  await page.waitForFunction(()=>document.body.dataset.phase==='distilling' && !document.querySelector('#distill-glass').disabled);
  await page.locator('#distill-glass').tap();
  await page.waitForFunction(()=>Number.isInteger(amberPlacement.snapshot().still.distillation.collectStart));
}
export async function fill(page) {
  await page.locator('[data-action=fill-select][data-id=refill]').tap();
  await page.locator('[data-action=fill][data-id=refill]').tap();
}

// Read the disk transaction independently of the application's cached copy.
// A conflicting writer updates both the revision and the actual record.
export async function disk(page, replacement) {
  return page.evaluate(async ({key,replacement})=>{
    const db = await new Promise((resolve,reject)=>{
      const req=indexedDB.open('sukimastock.ambertime:'+location.pathname);
      req.onsuccess=()=>resolve(req.result);
      req.onerror=()=>reject(req.error);
    });
    try {
      const tx=db.transaction('records',replacement?'readwrite':'readonly');
      const store=tx.objectStore('records'), value=store.get(key), revision=store.get('@revision');
      if(replacement) revision.onsuccess=()=>{
        store.put(replacement,key);
        store.put(revision.result+1,'@revision');
      };
      await new Promise((resolve,reject)=>{
        tx.oncomplete=resolve;
        tx.onabort=()=>reject(tx.error);
      });
      return {raw:value.result,revision:revision.result};
    } finally {
      db.close();
    }
  },{key,replacement});
}
export async function denyNextWrite(page) {
  await page.evaluate(()=>{
    const original=IDBDatabase.prototype.transaction;
    IDBDatabase.prototype.transaction=function(...args){
      if(args[1]==='readwrite' && args[0]==='records'){
        IDBDatabase.prototype.transaction=original;
        throw new DOMException('Test quota exceeded','QuotaExceededError');
      }
      return original.apply(this,args);
    };
  });
}
export async function checkRecovery(page, code=DOMException.QUOTA_EXCEEDED_ERR) {
  await page.locator('#retry-save').waitFor();
  const d=await page.evaluate(()=>amberPlacement.diagnostics());
  assert.equal(d.canSave,false);
  assert.equal(d.lastSaveError.code,code);
  assert.equal(await page.locator('#action-dialog').isVisible(),false);
  assert.equal(await page.locator('#distill-glass').isDisabled(),true);
}

export async function enterPreview(page, search = '') {
  await page.addInitScript(({key})=>{
    if(!location.search.includes('preview=1')) return;
    window.previewAccess=[];
    const open=IDBFactory.prototype.open;
    IDBFactory.prototype.open=function(...args){
      window.previewAccess.push(args[0]);
      return open.apply(this,args);
    };
    for(const method of ['getItem','setItem','removeItem']){
      const original=Storage.prototype[method];
      Storage.prototype[method]=function(...args){
        if(args[0]===key) window.previewAccess.push(method);
        return original.apply(this,args);
      };
    }
  },{key});
  await page.goto(url+'?debug=1&preview=1&seed=42'+search);
  await page.locator('#start-distill').waitFor();
}
