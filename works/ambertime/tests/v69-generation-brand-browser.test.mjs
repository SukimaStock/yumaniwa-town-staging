import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';

const root=new URL('../',import.meta.url);
const entry='https://sukimastock.github.io/yumaniwa-town-staging/works/ambertime/';
const key='sukimastock.local-ambertime.main.v69';
const mime={html:'text/html; charset=utf-8',mjs:'text/javascript',js:'text/javascript',ttf:'font/ttf',wav:'audio/wav',png:'image/png'};

test('successor cancels a choice, handles a failed write, then releases B on the formal browser entry', {
  skip:!process.env.AMBER_BROWSER_MODULE, timeout:240000
},async()=>{
  const {chromium}=await import(process.env.AMBER_BROWSER_MODULE);
  const browser=await chromium.launch({executablePath:process.env.AMBER_BROWSER_EXECUTABLE});
  try {
    const page=await browser.newPage({viewport:{width:390,height:680},hasTouch:true,reducedMotion:'reduce'});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.route('**/*',async route=>{
      if(!route.request().url().startsWith(entry))return route.abort();
      const file=route.request().url().slice(entry.length).split('?')[0]||'index.html';
      if(file==='__seed__')return route.fulfill({body:'<meta charset="utf-8">',contentType:mime.html});
      await route.fulfill({body:await readFile(new URL(file,root)),contentType:mime[file.split('.').at(-1)]});
    });
    await page.goto(entry+'__seed__');
    await page.evaluate(async key=>{
      const {previewRecord}=await import('./v69/debug-fixtures.mjs');
      const raw=JSON.parse(await previewRecord('national-successor'));
      raw.userPaused=true;
      localStorage.setItem(key,JSON.stringify(raw));
    },key);
    const tap=s=>page.locator(s).first().tap();
    const snap=()=>page.evaluate(()=>amberPlacement.snapshot());
    async function enter() {
      await page.goto(entry+'?debug=1');
      await tap('#entry-continue');
      await page.waitForFunction(()=>window.amberPlacement?.diagnostics()?.canSave && window.amberPlacement.snapshot()?.core);
      for(let i=0;i<10 && await page.locator('#action-dialog[open]').count();i++){
        const b=page.locator('[data-action="map-continue"]:visible, #close-dialog:visible').first();
        if(!await b.count())break;
        await b.tap();
      }
    }
    async function choices() {
      await tap('#room-nav [data-room="warehouse"]');
      await tap('#cask-rack [data-cask-id]');
      if(!await page.locator('#taste-bottle').isVisible())await tap('#taste-button');
      await tap('#taste-bottle');
      await page.locator('[data-action="brand-select"]').waitFor();
    }
    async function draft() {
      await tap('[data-action="brand-new"]');
      await page.locator('#brand-name').fill('川霧');
      await tap('[data-action="brand-bottle"][data-id="square"]');
      await tap('[data-action="brand-label"][data-id="dark"]');
      await tap('[data-action="brand-next"]');
    }
    await enter();
    const base=await snap();
    await choices();
    assert.equal(await page.locator('[data-action="brand-select"]').count(),1);
    const before=await snap();
    await draft();
    await tap('#close-dialog');
    assert.deepEqual(await snap(),before);

    await enter();
    await choices();
    await draft();
    await page.evaluate(key=>{
      const put=IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put=function(value,id){
        if(id===key && JSON.parse(value).game.brands.length===2){
          IDBObjectStore.prototype.put=put;
          throw new DOMException('test quota','QuotaExceededError');
        }
        return put.apply(this,arguments);
      };
    },key);
    const preFailure=await snap();
    await tap('[data-action="bottle"]');
    await page.locator('#retry-save').waitFor();
    assert.deepEqual(await snap(),preFailure);
    await enter();
    assert.equal((await snap()).brands.length,1);
    await choices();
    await draft();
    await tap('[data-action="bottle"]');
    await page.waitForFunction(()=>amberPlacement.snapshot().brands.length===2);
    const saved=await snap(), release=saved.releases.at(-1);
    assert.equal(release.brandId,2);
    assert.equal(saved.brands[1].name,'川霧');
    assert.equal(saved.brands[1].bottle,'square');
    assert.equal(saved.brands[1].label,'dark');
    assert.deepEqual(saved.releases.slice(0,-1),base.releases);
    const shelf=page.locator('[data-market-release="'+release.productId+'"]');
    await shelf.tap();
    assert.match(await page.locator('.market-notice').innerText(),/川霧/);
    await enter();
    assert.deepEqual(await snap(),saved);
    assert.deepEqual(errors,[]);
  } finally {await browser.close();}
});
