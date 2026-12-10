import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import * as D from '../partner-orders.mjs';
import {FORMAL_SAVE_KEY as key} from '../placement-save.mjs';
test('native adopted rules phone UI, old-save opt-in, backup failure and reload',{skip:!process.env.AMBER_BROWSER_MODULE,timeout:180000},async()=>{
 const root=fileURLToPath(new URL('../../../',import.meta.url)),fixture=JSON.parse(await readFile(new URL('./fixtures/placement-established-six.json',import.meta.url),'utf8'));
 const game=D.enableStoreMarket(D.enableStage4(D.restoreDistillery(fixture.raw))),raw=JSON.stringify({version:2,game,userPaused:true,elapsed:0});
 const server=createServer(async(req,res)=>{try{const pathname=new URL(req.url,'http://localhost').pathname;let f=path.resolve(root,'.'+pathname);if(pathname.endsWith('/'))f=path.join(f,'index.html');if(!f.startsWith(root))throw Error('path');const b=await readFile(f);res.setHeader('Content-Type',({'.mjs':'text/javascript','.js':'text/javascript','.css':'text/css','.json':'application/json','.ttf':'font/ttf','.svg':'image/svg+xml','.png':'image/png'})[path.extname(f)]??'text/html');res.end(b);}catch{res.writeHead(404);res.end();}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port,{chromium}=await import(process.env.AMBER_BROWSER_MODULE);let browser;const errors=[],measurements=[];
 const launch=()=>chromium.launch({executablePath:process.env.AMBER_BROWSER_EXECUTABLE,headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--no-zygote','--single-process','--disable-gpu','--disable-software-rasterizer']});
 async function dismiss(p){for(let i=0;i<8&&await p.locator('#action-dialog').evaluate(e=>e.open);i++){if(await p.locator('[data-action="map-continue"]').isVisible())await p.locator('[data-action="map-continue"]').click();else await p.locator('#close-dialog').click();}}
 try{
  browser=await launch();let ctx=await browser.newContext({viewport:{width:390,height:680},deviceScaleFactor:3,hasTouch:true}),p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(15000);
  await p.goto(base+'/works/ambertime/?preview=1&market-fixture=established');await p.waitForFunction(()=>window.amberPlacement?.snapshot()?.marketRules);await dismiss(p);await p.locator('#room-nav [data-room="sales"]').click();await p.waitForFunction(()=>document.documentElement.dataset.fontState==='ready');assert.equal(await p.locator('.market-preference').count(),0);assert.equal(await p.locator('.market-shop-details').allTextContents().then(xs=>xs.every(t=>t==='店情報 ›')),true);
  for(const [width,height] of [[360,568],[375,620],[390,680],[430,740]]){await p.setViewportSize({width,height});await p.waitForFunction(()=>{const v=JSON.parse(document.querySelector('#scene-root').dataset.viewport);return v.width===innerWidth;});const g=await p.locator('#market-board').evaluate(e=>({width:innerWidth,height:innerHeight,client:e.clientHeight,scroll:e.scrollHeight,page:document.documentElement.scrollWidth,targets:[...e.querySelectorAll('.market-target')].map(x=>{const r=x.getBoundingClientRect();return {height:r.height,scroll:x.scrollHeight,client:x.clientHeight};})}));assert(g.client>0); /* Cards may grow; the existing board scrolls vertically. */assert(g.page<=width);assert(g.targets.every(x=>x.scroll<=x.client+1),JSON.stringify(g));measurements.push(g);}
  await browser.close();browser=await launch();ctx=await browser.newContext({viewport:{width:390,height:680},deviceScaleFactor:3,hasTouch:true});p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(15000);
  await ctx.addInitScript(({key,raw})=>{if(localStorage.getItem(key)===null){localStorage.setItem(key,raw);localStorage.setItem(key+'.map-reveal.v1',JSON.stringify({version:2,shown:6,announced:6}));}},{key,raw});
  await p.goto(base+'/works/ambertime/?debug=1');await p.waitForFunction(()=>window.amberPlacement?.snapshot()?.storeMarket);assert.equal(await p.evaluate(k=>localStorage.getItem(k),key),raw);assert.equal(await p.evaluate(()=>window.amberPlacement.diagnostics().migrationPending),true);
  const confirmOffDevice=d=>d.accept();p.on('dialog',confirmOffDevice);await p.locator('#backup-file').setInputFiles({name:'original.json',mimeType:'application/json',buffer:Buffer.from(raw)});await p.waitForFunction(()=>window.amberPlacement.diagnostics().saveVersion===3&&window.amberPlacement.diagnostics().canSave);await dismiss(p);const rulesBefore=await p.evaluate(k=>localStorage.getItem(k),key);assert.equal(JSON.parse(rulesBefore).version,3);assert.equal(await p.evaluate(()=>window.amberPlacement.snapshot().marketRules),undefined);
  await p.locator('#open-aux-menu').click();await p.locator('#open-settings').click();await p.locator('[data-action="market-rules-adopt"]').waitFor();
  await p.evaluate(()=>{window.originalStorageWrite=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k.includes('before-market-rules'))throw Error('quota');return window.originalStorageWrite.call(this,k,v);};});await p.locator('[data-action="market-rules-adopt"]').click();assert.equal(await p.evaluate(()=>window.amberPlacement.snapshot().marketRules),undefined);assert.equal(await p.evaluate(k=>localStorage.getItem(k),key),rulesBefore);
  await p.evaluate(()=>{Storage.prototype.setItem=window.originalStorageWrite;});assert.equal(await p.locator('#action-dialog').evaluate(d=>d.open),false);await p.locator('#retry-save').click();await p.locator('#open-aux-menu').click();await p.locator('#open-settings').click();await p.locator('[data-action="market-rules-adopt"]').click();const adopted=await p.evaluate(()=>window.amberPlacement.snapshot());assert.equal(adopted.marketRules.version,1);assert.deepEqual(adopted.core,game.core);const backup=await p.evaluate(key=>Object.keys(localStorage).filter(k=>k.startsWith(key+'.before-market-rules')).map(k=>localStorage.getItem(k)),key);assert.deepEqual(backup,[rulesBefore]);
  await p.locator('#close-dialog').click();await p.reload();await p.waitForFunction(()=>window.amberPlacement?.snapshot()?.marketRules);await dismiss(p);assert.deepEqual(await p.evaluate(()=>window.amberPlacement.snapshot()),adopted);
  await p.locator('#room-nav [data-room="sales"]').click();await p.locator('[data-market-portion="5"]').click();const before=await p.evaluate(()=>window.amberPlacement.snapshot());await p.locator('[data-market-place="retail"]').click();assert.equal((await p.evaluate(()=>window.amberPlacement.snapshot())).core.cash,before.core.cash);
  await p.locator('#toggle-time').click();await p.waitForFunction(m=>window.amberPlacement.snapshot().core.month===m+1,before.core.month,{timeout:15000});await dismiss(p);await p.locator('#toggle-time').click();const after=await p.evaluate(()=>window.amberPlacement.snapshot());assert(after.core.lastMonth.sales.some(x=>x.sold>0));assert(after.marketRules.ledgers.retail);assert.equal(after.core.cash,Math.round((before.core.cash+after.core.lastMonth.revenue-after.core.lastMonth.upkeep)*100)/100);
  await p.locator('#open-ledger').click();await p.waitForFunction(()=>document.querySelector('#dialog-title').textContent.length>0);await p.locator('#close-dialog').click();await p.locator('#open-aux-menu').click();await p.locator('#open-settings').click();assert.equal(await p.locator('[data-action="market-rules-export-before"]').count(),1);await p.locator('#close-dialog').click();
  assert.deepEqual(errors,[]);const results={pass:true,measurements,checks:['phone typography/layout','legacy boot unchanged','backup failure leaves state/save exact','explicit update backs up before write','reload exact candidate state','real allocation no revenue','native monthly sale and ledger','ledger reader','pre-boundary export available'],errors,physicalSafari:false};if(process.env.AMBER_BROWSER_RESULT)await writeFile(process.env.AMBER_BROWSER_RESULT,JSON.stringify(results,null,2));if(process.env.AMBER_SCREENSHOT)await p.screenshot({path:process.env.AMBER_SCREENSHOT});console.log(JSON.stringify(results));
 }finally{await browser?.close();await new Promise(r=>server.close(r));}
});

test('committed wholesale delivery drives one truck and survives reload on the current entry', {
  skip: !process.env.AMBER_BROWSER_MODULE, timeout: 180000
}, async () => {
  const {chromium} = await import(process.env.AMBER_BROWSER_MODULE);
  const browser = await chromium.launch({executablePath:process.env.AMBER_BROWSER_EXECUTABLE, args:['--no-sandbox']});
  const root = fileURLToPath(new URL('../../../', import.meta.url));
  const origin = 'https://sukimastock.github.io';
  const scope = '/yumaniwa-town-staging/';
  const url = origin + scope + 'works/ambertime/?debug=1';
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
      await page.route('**/*', async route => {
        const requested = new URL(route.request().url());
        if (requested.origin !== origin || !requested.pathname.startsWith(scope)) return route.abort();
        const name = requested.pathname.slice(scope.length);
        if (name === 'works/ambertime/__seed__') return route.fulfill({contentType:'text/html; charset=utf-8',body:'<meta charset="utf-8">'});
        const file = path.resolve(root, name, name.endsWith('/') ? 'index.html' : '');
        if (!file.startsWith(root)) return route.abort();
        try {
          const script = ['.js','.mjs'].includes(path.extname(file));
          await route.fulfill({path:file, ...(script ? {contentType:'application/javascript; charset=utf-8'} : {})});
        }
        catch { await route.fulfill({status:404, body:''}); }
      });
      // Exercise the existing import-on-first-open path into an isolated IndexedDB.
      await page.goto(origin + scope + 'works/ambertime/__seed__');
      await page.evaluate(async ({fixture,key}) => {
        const {previewRecord} = await import('./v69/debug-fixtures.mjs');
        const record = JSON.parse(await previewRecord(fixture));
        record.userPaused = true;
        localStorage.setItem(key, JSON.stringify(record));
      }, {fixture,key:'sukimastock.local-ambertime.main.v69'});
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
