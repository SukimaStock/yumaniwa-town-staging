import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import vm from 'node:vm';
import * as D from '../partner-orders.mjs';
import {readSession} from '../placement-save.mjs';
import {compactFormalGame} from '../save-codec.mjs';
import {commitMarketRulesUpdate} from '../market-ui.mjs';
import {PARALLEL_PARAMETERS as timing} from '../economy-parameters.mjs';
import {routeMarket, marketUrl as url, marketKey as key} from './v69-market-fixture.mjs';

// #14. v69 no longer presents a v2→3 opt-in dialog. Keep the original
// placement-era save, explicit rule boundary and recovery contract independently.
async function legacyOptIn() {
  const fixture = JSON.parse(await readFile(new URL('./fixtures/placement-established-six.json',import.meta.url),'utf8'));
  const game = D.enableStoreMarket(D.enableStage4(D.restoreDistillery(fixture.raw)));
  const options = {enabled:true, restore:D.restoreDistillery, monthMs:timing.monthMs, stepMs:timing.distillStepMs};
  const raw = JSON.stringify({version:2,game,userPaused:true,elapsed:0});
  const before = readSession(raw,options).game;
  assert.equal(before.marketRules,undefined);
  const encode = state => JSON.stringify({version:3,game:compactFormalGame(D.serializeDistillery(state)),userPaused:true,elapsed:0});
  const original = encode(before);
  const current = readSession(original,options).game;
  assert.deepEqual(current,game);
  const next = D.enableMarketRules(current);
  const updates = new Map([['formal',original]]);
  const storage = {getItem:k=>updates.get(k)??null,setItem:(k,v)=>updates.set(k,v)};
  const failed = {...storage,setItem(){throw Error('quota')}};
  assert.throws(()=>commitMarketRulesUpdate(failed,'formal',original,encode(next)),/quota/);
  assert.deepEqual([...updates],[['formal',original]]);
  const {backupKey} = commitMarketRulesUpdate(storage,'formal',original,encode(next));
  assert.equal(updates.get(backupKey),original);
  const adopted = readSession(updates.get('formal'),options).game;
  assert.equal(adopted.marketRules.version,1);
  assert.deepEqual(adopted.core,game.core);
  assert.deepEqual(D.preMarketRulesState(adopted),game);
}

// Read the durable record, not the UI or the original localStorage import.
function records(page) {
  return page.evaluate(async key=>{
    const db = await new Promise((resolve,reject)=>{
      const req=indexedDB.open('sukimastock.ambertime:'+location.pathname);
      req.onsuccess=()=>resolve(req.result);
      req.onerror=()=>reject(req.error);
    });
    try {
      const store=db.transaction('records').objectStore('records');
      const read=req=>new Promise((resolve,reject)=>{
        req.onsuccess=()=>resolve(req.result);
        req.onerror=()=>reject(req.error);
      });
      const [keys,values]=await Promise.all([read(store.getAllKeys()),read(store.getAll())]);
      return {main:values[keys.indexOf(key)],backups:values.filter((_,i)=>keys[i].startsWith(key+'.before-market-rules.v1.'))};
    } finally {db.close();}
  },key);
}

test('native adopted rules phone UI, old-save opt-in, backup failure and reload',{skip:!process.env.AMBER_BROWSER_MODULE,timeout:180000},async()=>{
  await legacyOptIn();
  const {chromium}=await import(process.env.AMBER_BROWSER_MODULE);
  const browser=await chromium.launch({executablePath:process.env.AMBER_BROWSER_EXECUTABLE});
  const errors=[], measurements=[];
  try {
    const p=await browser.newPage({viewport:{width:390,height:680},deviceScaleFactor:3,hasTouch:true});
    await routeMarket(p);
    p.on('pageerror',e=>errors.push(e.message));
    const snapshot=()=>p.evaluate(()=>window.amberPlacement.snapshot());
    async function sales() {
      for (let i=0;i<8&&await p.locator('#action-dialog').evaluate(e=>e.open);i++) {
        const more=p.locator('[data-action="map-continue"]');
        await (await more.isVisible()?more:p.locator('#close-dialog')).click();
      }
      await p.locator('#room-nav [data-room="sales"]').click();
      await p.locator('[data-market-place="retail"]').waitFor();
    }
    await p.goto(url+'&preview=1&market-fixture=established');
    await p.waitForFunction(()=>window.amberPlacement?.snapshot()?.marketRules);
    await sales();
    await p.waitForFunction(()=>document.documentElement.dataset.fontState==='ready');
    assert.equal(await p.locator('.market-preference').count(),0);
    const names=await p.locator('.market-shop-name').evaluateAll(xs=>xs.map(x=>x.getAttribute('aria-label')));
    assert.ok(names.length && names.every(n=>n.endsWith('の店情報')));
    for (const [width,height] of [[360,568],[375,620],[390,680],[430,740]]) {
      await p.setViewportSize({width,height});
      await p.waitForFunction(()=>JSON.parse(document.querySelector('#scene-root').dataset.viewport).width===innerWidth);
      const g=await p.locator('#market-board').evaluate(e=>({
        width:innerWidth,height:innerHeight,client:e.clientHeight,scroll:e.scrollHeight,page:document.documentElement.scrollWidth,
        targets:[...e.querySelectorAll('.market-target')].map(x=>{
          const {left,right,top,bottom,height}=x.getBoundingClientRect();
          return {left,right,top,bottom,height,scroll:x.scrollHeight,client:x.clientHeight};
        })
      }));
      assert(g.client>0 && g.page<=width && g.targets.length>0);
      assert(g.targets.every(x=>x.height>0 && x.scroll<=x.client+1 && x.left>=0 && x.right<=width && x.top>=0 && x.bottom<=height),JSON.stringify(g));
      measurements.push(g);
    }

    // A supported v8 save with inventory and no bottling assignment triggers
    // commitMarketRulesUpdate on Continue. A failed backup must abort the transaction.
    const cases=await readFile(new URL('../v69/preview-cases-a.js',import.meta.url),'utf8');
    const record=JSON.parse(vm.runInNewContext(cases+';amberTimePreviewCasesA["pair-origin"]'));
    assert.equal(record.version,8);
    record.userPaused=true;
    const raw=JSON.stringify(record);
    await p.goto(new URL('__seed__',url).href);
    await p.evaluate(([k,v])=>localStorage.setItem(k,v),[key,raw]);
    await p.goto(url);
    await p.locator('#entry-continue').waitFor();
    assert.deepEqual(await records(p),{main:raw,backups:[]});
    await p.evaluate(key=>{
      const put=IDBObjectStore.prototype.put;
      window.backupAttempts=0;
      IDBObjectStore.prototype.put=function(value,k){
        if(k.startsWith(key+'.before-market-rules.v1.')){
          window.backupAttempts++;
          throw new DOMException('quota','QuotaExceededError');
        }
        return put.call(this,value,k);
      };
    },key);
    await p.locator('#entry-continue').click();
    await p.locator('#retry-save').waitFor();
    assert.equal(await p.evaluate(()=>window.backupAttempts),1);
    assert.equal(await p.evaluate(()=>window.amberPlacement.diagnostics().canSave),false);
    const unchanged=await snapshot();
    assert.deepEqual(unchanged.core,record.game.core);
    assert.deepEqual(unchanged.operations,record.game.operations);
    assert.deepEqual(await records(p),{main:raw,backups:[]});

    async function load() {
      await p.reload();
      await p.locator('#entry-continue').click();
      await p.waitForFunction(()=>window.amberPlacement?.snapshot()?.department?.immediateVersion && window.amberPlacement.diagnostics().canSave);
      return snapshot();
    }
    const adopted=await load(), saved=await records(p);
    assert.equal(JSON.parse(saved.main).version,9);
    assert.equal(saved.backups.filter(s=>s===raw).length,1);
    assert.equal(adopted.marketRules.version,1);
    assert.deepEqual(adopted.core,unchanged.core);
    assert.deepEqual(adopted.storeMarket,unchanged.storeMarket);
    assert.deepEqual(await load(),adopted);
    assert.deepEqual(await records(p),saved);

    await sales();
    await p.locator('[data-market-portion="5"]').click();
    const before=await snapshot(), product=before.core.products[0];
    await p.locator('[data-market-place="retail"]').click();
    await p.waitForFunction(id=>window.amberPlacement.snapshot().placement.retailByProduct[id]===5,product.id);
    const placed=await snapshot();
    assert.equal(placed.core.cash,before.core.cash);
    assert.equal(placed.core.products[0].stock,product.stock);
    assert.equal(await p.locator('#market-stock-retail-'+product.id+' .market-count').innerText(),'5本');
    await p.locator('#toggle-time').click();
    await p.waitForFunction(m=>window.amberPlacement.snapshot().core.month===m+1,before.core.month);
    await p.locator('#toggle-time').click();
    const after=await snapshot(), month=after.core.lastMonth;
    const sold=after.marketRules.ledgers.retail.result.sold;
    assert(sold>0 && sold<=5 && month.sales.some(x=>x.sold===sold));
    assert.equal(after.core.products[0].stock,product.stock-sold);
    assert.equal(after.placement.retailByProduct[product.id]??0,5-sold);
    assert.equal(after.core.cash,Math.round((before.core.cash+month.revenue-month.upkeep)*100)/100);
    await p.locator('#open-ledger').click();
    await p.locator('#action-dialog[data-kind="ledger"][open]').waitFor();
    assert.ok((await p.locator('#dialog-title').innerText()).length);
    await p.locator('#dialog-actions [data-close=true]').click();
    await p.locator('#open-aux-menu').click();
    const protectedRecords=p.locator('#aux-panel [data-protected-records]');
    await protectedRecords.locator('summary').click();
    const exports=protectedRecords.locator('button');
    assert.equal(await exports.count(),saved.backups.length);
    const exported=[];
    for (const button of await exports.all()) {
      const [download]=await Promise.all([p.waitForEvent('download'),button.click()]);
      exported.push(await readFile(await download.path(),'utf8'));
    }
    assert.deepEqual(exported.sort(),saved.backups.sort());
    assert.deepEqual(errors,[]);
    if(process.env.AMBER_BROWSER_RESULT)await writeFile(process.env.AMBER_BROWSER_RESULT,JSON.stringify({pass:true,measurements,errors,physicalSafari:false},null,2));
    if(process.env.AMBER_SCREENSHOT)await p.screenshot({path:process.env.AMBER_SCREENSHOT});
  } finally {await browser.close();}
});

test('committed wholesale delivery drives one truck and survives reload on the current entry', {
  skip: !process.env.AMBER_BROWSER_MODULE, timeout: 180000
}, async () => {
  const {chromium} = await import(process.env.AMBER_BROWSER_MODULE);
  const browser = await chromium.launch({executablePath:process.env.AMBER_BROWSER_EXECUTABLE, args:['--no-sandbox']});
  try {
    for (const [fixture, desk, width, height, portion, motion] of [
      ['delivery', 'trial-region-desk', 360, 568, '1', 'no-preference'],
      ['national-3-3-36', 'national-specialist-desk', 375, 620, '5', 'no-preference'],
      ['overseas-27-3-60', 'overseas-import-desk', 390, 680, 'all', 'no-preference'],
      ['delivery', 'trial-region-desk', 430, 740, '1', 'reduce']
    ]) {
      const page = await browser.newPage({viewport:{width,height}, hasTouch:true, reducedMotion:motion});
      page.setDefaultTimeout(30000);
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await routeMarket(page);
      // Exercise the existing import-on-first-open path into an isolated IndexedDB.
      await page.goto(new URL('__seed__',url).href);
      await page.evaluate(async ({fixture,key}) => {
        const {previewRecord} = await import('./v69/debug-fixtures.mjs');
        const record = JSON.parse(await previewRecord(fixture));
        record.userPaused = true;
        localStorage.setItem(key, JSON.stringify(record));
      }, {fixture,key});
      await page.goto(url);
      await page.locator('#entry-continue').click();
      await page.waitForFunction(() => window.amberPlacement?.snapshot()?.regionalDeliveries).catch(async error=>{throw Error(fixture+' '+await page.locator('body').innerText()+' '+errors.join(', '),{cause:error});});
      async function dismiss() {
        for (let n=0; n<12 && await page.locator('#action-dialog').evaluate(d=>d.open); n++) {
          const more = page.locator('[data-action="map-continue"]');
          await (await more.isVisible() ? more : page.locator('#close-dialog')).click();
        }
      }
      await dismiss();
      await page.locator('#room-nav [data-room="sales"]').click();
      const target = page.locator(`[data-market-place="${desk}"]`);
      while (!await target.count() && await page.locator('[data-market-stage="1"]').isEnabled())
        await page.locator('[data-market-stage="1"]').click();
      const portions = page.locator(`[data-market-portion="${portion}"]`);
      await portions.click();
      // A desk accepts only releases covered by its contract.
      const releases = page.locator('[data-market-release]');
      for (let i=0; i<await releases.count(); i++) {
        await releases.nth(i).click();
        if (await target.isEnabled()) break;
      }
      await target.click();
      const confirm = page.locator('[data-market-confirm="deliver"]');
      const centered = await page.locator('.market-return').evaluate(el => {
        const r = el.getBoundingClientRect(), v = visualViewport;
        return Math.abs(r.left + r.width / 2 - v.offsetLeft - v.width / 2) < 1 &&
          Math.abs(r.top + r.height / 2 - v.offsetTop - v.height / 2) < 1;
      });
      assert.ok(centered, 'Confirm at visible viewport center on ' + width + '×' + height);
      await page.locator('[data-market-cancel]').click();
      assert.equal(await page.locator('.market-truck-lane').count(),0);
      const before = await page.evaluate(()=>window.amberPlacement.snapshot());
      await target.click();
      await page.evaluate(() => {
        window.trucks = [];
        new MutationObserver(records => {
          for (const record of records) for (const node of record.addedNodes) {
            if (!node.matches?.('.market-truck-lane')) continue;
            window.trucks.push({shop:node.dataset.shopId, flights: document.querySelectorAll('[data-kind="regional-sale-flight"]').length,
              pointer:getComputedStyle(node).pointerEvents, width:node.getBoundingClientRect().width,
              clip:getComputedStyle(node).overflow, inside:node.closest("[data-market-shop]")?.dataset.marketShop===node.dataset.shopId && node.getBoundingClientRect().left>=node.parentElement.getBoundingClientRect().left-1 && node.getBoundingClientRect().right<=node.parentElement.getBoundingClientRect().right+1});
          }
        }).observe(document.body,{childList:true,subtree:true});
      });
      await confirm.click();
      await page.waitForFunction(serial => window.amberPlacement.snapshot().regionalDeliveries.deliverySerial === serial+1,
        before.regionalDeliveries.deliverySerial);
      let after = await page.evaluate(()=>window.amberPlacement.snapshot());
      const receipt = after.regionalDeliveries.recentReceipts.at(-1);
      assert.equal(receipt.partnerId,desk);
      assert.equal(after.core.cash, Math.round((before.core.cash+receipt.revenue)*100)/100);
      assert.equal(after.core.products.find(p=>p.id===receipt.productId).stock,
        before.core.products.find(p=>p.id===receipt.productId).stock-receipt.count);
      if (motion === 'reduce') {
        await page.waitForFunction(()=>!document.querySelector('.market-regional-stage'));
        assert.deepEqual(await page.evaluate(()=>window.trucks),[]);
      } else {
        await page.waitForFunction(()=>window.trucks.length);
        const trucks = await page.evaluate(()=>window.trucks);
        assert.equal(trucks.length,1);
        assert.equal(trucks[0].shop,desk);
        assert.equal(trucks[0].flights,0);
        assert.equal(trucks[0].pointer,'none');
        assert(trucks[0].width<=width && trucks[0].width>0);
        assert.equal(trucks[0].clip,"hidden");
        assert.equal(trucks[0].inside,true);
        assert.equal(await page.locator('.market-content').evaluate(el=>el.inert),false);
        if (fixture === 'delivery') {
          // The next action interrupts the trip immediately. Only its own truck can run.
          await target.click();
          await confirm.click();
          await page.waitForFunction(()=>window.trucks.length===2);
          assert.equal(await page.locator('.market-truck-lane').count(),1);
          after = await page.evaluate(()=>window.amberPlacement.snapshot());
          await page.locator('#room-nav [data-room="distill"]').click();
        }
        await page.locator('.market-truck-lane').waitFor({state:'detached'});
      }
      await page.reload();
      await page.locator('#entry-continue').click();
      await page.waitForFunction(()=>window.amberPlacement?.snapshot()?.regionalDeliveries);
      const restored = await page.evaluate(()=>window.amberPlacement.snapshot());
      assert.deepEqual(restored, after);
      if (fixture === 'delivery' && motion === 'no-preference') {
        await dismiss();
        await page.locator('#room-nav [data-room="sales"]').click();
        await target.click();
        await page.evaluate(()=>{
          const put = IDBObjectStore.prototype.put;
          IDBObjectStore.prototype.put = function(value,key) {
            if (key === 'sukimastock.local-ambertime.main.v69') throw new DOMException('test quota','QuotaExceededError');
            return put.call(this,value,key);
          };
          window.failedTrucks = 0;
          new MutationObserver(records => {
            for (const record of records) for (const node of record.addedNodes)
              if (node.matches?.('.market-truck-lane')) window.failedTrucks++;
          }).observe(document.body,{childList:true,subtree:true});
        });
        await confirm.click();
        await page.waitForFunction(()=>!window.amberPlacement.diagnostics().canSave);
        assert.equal(await page.evaluate(()=>window.failedTrucks),0);
        assert.deepEqual(await page.evaluate(()=>window.amberPlacement.snapshot()),after);
        await page.reload();
        await page.locator('#entry-continue').click();
        await page.waitForFunction(()=>window.amberPlacement?.snapshot()?.regionalDeliveries);
        assert.deepEqual(await page.evaluate(()=>window.amberPlacement.snapshot()),after);
      }
      assert.deepEqual(errors,[]);
      await page.close();
    }
  } finally { await browser.close(); }
});

// Validate the two historical cutovers through the actual installer. The older
// shop-app VM tests cannot parse the current module's import.meta expression.
test('v69 publishes bar and dialogue boundaries only after committing to IndexedDB',
 {skip:!process.env.AMBER_BROWSER_MODULE, timeout:120000}, async()=>{
  const source=await readFile(new URL('../v69/game.js',import.meta.url),'utf8');
  const boundary='var caskSlots = [null, null, null, null];';
  assert.ok(source.includes(boundary));
  const c=vm.createContext({structuredClone,Event,console,setTimeout,clearTimeout,
    document:{documentElement:{dataset:{}},dispatchEvent(){}}});
  vm.runInContext('globalThis.window=globalThis',c);
  await vm.runInContext(source.replace(boundary,`
    globalThis.records=[D.newMarketRulesDistillery,D.newAlleyBarDistillery].map(create=>{
      const session=createFreshSession(D,42,create);
      session.userPaused=true;
      return serializeSession(session.game,session,{enabled:true,serialize:D.serializeDistillery,
        restore:D.restoreDistillery,monthMs:PARALLEL_PARAMETERS2.monthMs,stepMs:PARALLEL_PARAMETERS2.distillStepMs});
    });
    return;
  `+boundary),c);
  const {chromium}=await import(process.env.AMBER_BROWSER_MODULE);
  const browser=await chromium.launch({executablePath:process.env.AMBER_BROWSER_EXECUTABLE});
  try {
    for(const [i,op] of ['enable-alley-bar','enable-shop-dialogue'].entries()){
      const raw=c.records[i],p=await browser.newPage();
      await routeMarket(p);
      await p.goto(new URL('__seed__',url).href);
      await p.evaluate(([k,v])=>localStorage.setItem(k,v),[key,raw]);
      await p.goto(url);
      await p.locator('#entry-continue').waitFor();
      await p.evaluate(k=>{
        const put=IDBObjectStore.prototype.put;
        window.rejected=0;
        IDBObjectStore.prototype.put=function(value,id){
          if(id===k){window.rejected++;throw new DOMException('quota','QuotaExceededError');}
          return put.call(this,value,id);
        };
      },key);
      await p.locator('#entry-continue').click();
      await p.locator('#retry-save').waitFor();
      assert.deepEqual(await p.evaluate(()=>{
        const {canSave, clockPending, lastSaveError}=amberPlacement.diagnostics();
        return {
          writes:window.rejected,
          canSave,
          clockPending,
          error:lastSaveError?.code,
          status:document.querySelector('#save-status').textContent,
          notice:document.querySelector('#storage-notice').textContent,
          recovery:!document.querySelector('#recovery').hidden,
        };
      }), {
        writes:1,
        canSave:false,
        clockPending:false,
        error:DOMException.QUOTA_EXCEEDED_ERR,
        status:'未保存',
        notice:'保存容量が足りません。記録を再確認してください。',
        recovery:true,
      });
      const failed=await p.evaluate(()=>amberPlacement.snapshot());
      assert.equal(failed.operations.some(o=>o.key===op),false);
      assert.equal(!!failed.alleyBar,i===1);
      assert.equal((await records(p)).main,raw);
      for(let attempt=0;attempt<2;attempt++){
        await p.reload();
        await p.locator('#entry-continue').click();
        await p.waitForFunction(()=>amberPlacement.snapshot()?.department?.immediateVersion && amberPlacement.diagnostics().canSave);
        const restored=await p.evaluate(()=>amberPlacement.snapshot());
        assert.deepEqual(restored.core,failed.core);
        assert.equal(restored.operations.filter(o=>o.key===op).length,1);
        assert.equal(restored.operations[failed.operations.length].key,op);
        assert.equal(restored.alleyBar.version,1);
        assert.deepEqual(await p.evaluate(()=>({
          status:document.querySelector('#save-status').textContent,
          recovery:!document.querySelector('#recovery').hidden,
        })), {status:'保存済み', recovery:false});
      }
      await p.close();
    }
  } finally {await browser.close();}
});
