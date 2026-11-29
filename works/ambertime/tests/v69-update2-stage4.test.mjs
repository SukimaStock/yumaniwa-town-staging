import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';

const root = new URL('../', import.meta.url);
const origin = 'https://sukimastock.github.io/yumaniwa-town-staging/works/ambertime/';
const saveKey = 'sukimastock.local-ambertime.main.v69';
const mime = {html:'text/html', js:'text/javascript', mjs:'text/javascript', wav:'audio/wav', png:'image/png', ttf:'font/ttf'};
const browserCheck = {skip: !process.env.AMBER_BROWSER_MODULE, timeout: 70000};

async function withStaff(room, job, check) {
  const engine = process.env.AMBER_STAGE4_ENGINE ?? 'chromium';
  const browsers = await import(process.env.AMBER_BROWSER_MODULE);
  const browser = await browsers[engine].launch({executablePath:process.env.AMBER_BROWSER_EXECUTABLE || undefined});
  try {
    const page = await browser.newPage({viewport:{width:390,height:680},hasTouch:true});
    page.setDefaultTimeout(10000);
    const cases = await readFile(new URL('v69/preview-cases-a.js',root),'utf8');
    const fixture = room === 'sales' ? 'pair-origin' : 'national-successor';
    const record = JSON.parse(vm.runInNewContext(cases+';amberTimePreviewCasesA['+JSON.stringify(fixture)+']'));
    record.userPaused = true;
    await page.addInitScript(({saveKey,text})=>{
      if (!localStorage.getItem(saveKey)) localStorage.setItem(saveKey,text);
    }, {saveKey,text:JSON.stringify(record)});
    await page.route('**/*',async route=>{
      const url = route.request().url();
      if (!url.startsWith(origin)) return route.abort();
      const file = url.slice(origin.length).split('?')[0] || 'index.html';
      await route.fulfill({body:await readFile(new URL(file,root)),contentType:mime[file.split('.').at(-1)]});
    });
    const tap = selector=>page.locator(selector).first().tap();
    const panel = page.locator('#action-dialog');
    const action = name=>panel.locator('[data-action="'+name+'"]');
    const checked = async (control,on)=>{
      await page.waitForFunction(({selector,on})=>document.querySelector(selector)?.getAttribute('aria-checked')===String(on),
        {selector:'#action-dialog [data-action="'+control+'"]',on});
      const toggle = action(control).first();
      assert.equal(await toggle.innerText(),'任せる');
      assert.ok(await toggle.locator('.switch-track').isVisible());
    };
    async function enter() {
      await tap('#entry-continue');
      await page.locator('#open-ledger').waitFor();
      if (await action('map-continue').isVisible()) await action('map-continue').tap();
      await tap('[data-room="'+room+'"]:visible');
      await tap('#open-staff-panel');
    }
    await page.goto(origin);
    await enter();
    assert.equal(await panel.locator('[role="switch"]').count(),0);
    await action('staff-opportunity-hire').tap();
    const toggle = {distill:'distill-delegate', bottling:'bottling-toggle', supply:'auto-supply-toggle'}[job];
    await checked(toggle,false);
    async function readRecord() {
      return page.evaluate(async key=>{
        const db = await new Promise((resolve,reject)=>{
          const open = indexedDB.open('sukimastock.ambertime:'+location.pathname);
          open.onsuccess=()=>resolve(open.result);
          open.onerror=()=>reject(open.error);
        });
        try {
          return await new Promise((resolve,reject)=>{
            const request=db.transaction('records').objectStore('records').get(key);
            request.onsuccess=()=>resolve(request.result);
            request.onerror=()=>reject(request.error);
          });
        } finally {db.close();}
      },saveKey);
    }
    async function failedToggleRetainsState(on) {
      const before=await readRecord();
      await page.evaluate(()=>{
        const put=IDBObjectStore.prototype.put;
        IDBObjectStore.prototype.put=function(...args){
          IDBObjectStore.prototype.put=put;
          throw new DOMException('Injected quota failure','QuotaExceededError');
        };
      });
      await action(toggle).first().tap();
      await page.locator('#recovery').waitFor();
      assert.equal(await readRecord(),before);
      await page.reload();
      await enter();
      await checked(toggle,on);
    }
    await check({page,panel,action,tap,checked,toggle,readRecord,failedToggleRetainsState});
  } finally {await browser.close();}
}

test('distillation settings do not reserve a batch; queued work can be cancelled and failed opt-in rolls back',browserCheck,async()=>{
  await withStaff('distill','distill',async({page,action,checked,toggle,readRecord,failedToggleRetainsState})=>{
    const initial=await readRecord();
    await page.locator('[data-action="staff-mode"][data-id="continuous"]').tap();
    assert.equal(await readRecord(),initial);
    await action(toggle).tap();
    await checked(toggle,true);
    const reserved=JSON.parse(await readRecord()).game.usual.reservation;
    assert.equal(reserved.mode,'continuous');
    assert.equal(reserved.status,'queued');
    await action(toggle).tap();
    await checked(toggle,false);
    assert.equal(JSON.parse(await readRecord()).game.usual.reservation,null);
    await failedToggleRetainsState(false);
  });
});

test('a cask shares its saved switch with the staff panel and keeps manual bottling separate',browserCheck,async()=>{
  await withStaff('warehouse','bottling',async({page,panel,action,tap,checked,toggle,readRecord,failedToggleRetainsState})=>{
    await failedToggleRetainsState(false);
    await action(toggle).first().tap();
    await checked(toggle,true);
    const cask = await action(toggle).first().getAttribute('data-id');
    await action('cancel').tap();
    await tap('[data-cask-id="'+cask+'"]');
    await checked(toggle,true);
    assert.ok(await action('bottling-manual').isDisabled());
    await action(toggle).tap();
    await checked(toggle,false);
    assert.equal(await panel.getAttribute('data-kind'),'inspect');
    const before=await readRecord();
    await action('bottling-manual').tap();
    await page.locator('#action-dialog[data-kind="quote"]').waitFor();
    assert.equal(await readRecord(),before);
  });
});

test('a shop switch is restored to its committed state after a failed change',browserCheck,async()=>{
  await withStaff('sales','supply',async({action,toggle,checked,failedToggleRetainsState})=>{
    await action(toggle).first().tap();
    await checked(toggle,true);
    await failedToggleRetainsState(true);
  });
});

for (const [mode,stopAfter] of [['once',false],['continuous',false],['continuous',true]]) {
  test('active '+mode+' distillation '+(stopAfter?'honours a pending stop':'completes with the selected duration'),browserCheck,async()=>{
    await withStaff('distill','distill',async({page,panel,action,tap,checked,toggle,readRecord})=>{
      await action('staff-mode').filter({hasText:mode==='once'?'今回だけ':'続ける'}).tap();
      await action(toggle).tap();
      await checked(toggle,true);
      await action('cancel').tap();
      await tap('#toggle-time');
      await page.waitForFunction(()=>document.body.dataset.phase==='distilling',null,{timeout:30000});
      await tap('#open-staff-panel');
      await checked(toggle,true);
      if (stopAfter) {
        await action(toggle).tap();
        await checked(toggle,false);
        assert.match(await panel.innerText(),/今回で終了/);
        const working=JSON.parse(await readRecord()).game;
        assert.equal(working.usual.reservation.stopAfter,true);
        assert.equal(working.still.phase,'distilling');
      } else if (mode === 'once') {
        assert.ok(await action(toggle).isDisabled());
      }
      const before=JSON.parse(await readRecord()).game.core.casks.length;
      await action('cancel').tap();
      await page.waitForFunction(()=>document.body.dataset.phase==='ready',null,{timeout:30000});
      await tap('#open-staff-panel');
      const continues=mode==='continuous' && !stopAfter;
      await checked(toggle,continues);
      const finished=JSON.parse(await readRecord()).game;
      if (continues) assert.equal(finished.usual.reservation.mode,'continuous');
      else assert.equal(finished.usual.reservation,null);
      assert.equal(finished.core.casks.length,before+1);
    });
  });
}
