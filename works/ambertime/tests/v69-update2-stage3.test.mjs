import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';

const root = new URL('../', import.meta.url);
const url = 'https://sukimastock.github.io/yumaniwa-town-staging/works/ambertime/';
const types = {html:'text/html', js:'text/javascript', mjs:'text/javascript',
  png:'image/png', ttf:'font/ttf', wav:'audio/wav'};
const sizes = [[360,568,3], [375,620,2], [390,680,3], [430,740,3]];
const browserOptions = {skip: !process.env.AMBER_BROWSER_MODULE, timeout:180000};

test('restored shelf prices retain the product price and each contract’s actual rate', async () => {
  const context = vm.createContext({structuredClone, Event, console, setTimeout, clearTimeout,
    document:{documentElement:{dataset:{}}, dispatchEvent(){}}});
  vm.runInContext('globalThis.window=globalThis', context);
  vm.runInContext(await readFile(new URL('v69/preview-cases-a.js', root), 'utf8'), context);
  const bundle = await readFile(new URL('v69/game.js', root), 'utf8');
  const boundary = 'var caskSlots = [null, null, null, null];';
  assert.ok(bundle.includes(boundary));
  await vm.runInContext(bundle.replace(boundary, `
    const restored = readSession(amberTimePreviewCasesA['overseas-27-3-60'], {
      enabled:true, restore:restoreDistillery4,
      monthMs:PARALLEL_PARAMETERS2.monthMs, stepMs:PARALLEL_PARAMETERS2.distillStepMs
    }).game;
    // A historic self-sale price can differ from the standard price of the same release.
    restored.core.products.find(p=>p.id===18).price = 31.25;
    globalThis.prices = [
      shelfIncomeUnitPrice(restored,18,"retail"),
      shelfIncomeUnitPrice(restored,18,"town-liquor"),
      shelfIncomeUnitPrice(restored,18,"w-sea"),
      regionalDeliveryQuote(restored,18,"overseas-import-desk").unitPrice
    ];
    return;
    ${boundary}`), context);
  assert.deepEqual([...context.prices], [31.25,18.85,23.56,20.03]);
});

async function browserSession(run) {
  const {chromium} = await import(process.env.AMBER_BROWSER_MODULE);
  const browser = await chromium.launch({executablePath:process.env.AMBER_BROWSER_EXECUTABLE});
  try { await run(browser); } finally { await browser.close(); }
}

async function career(browser, [width,height,dpr]) {
  const page = await browser.newPage({viewport:{width,height},deviceScaleFactor:dpr,hasTouch:true,reducedMotion:'reduce'});
  await page.route('**/*', async route => {
    const request = route.request().url();
    if (!request.startsWith(url)) return route.abort();
    const path = request.slice(url.length).split('?')[0] || 'index.html';
    let body = await readFile(new URL(path,root));
    // Test-only access to the notice-opened dialog and a previously saved camera.
    if (path === 'v69/game.js') body = body.toString().replace('boot();\nif (debugEnabled', `
      window.stage3Test = {
        openDialog:openDailyMap,
        presetCamera: () => setMapBrowse({...currentMapBrowse(), transforms:{2:{zoom:2,panX:12,panY:8}}}),
        standard:id => salePrices(game,id).standard,
        ordinary:id => normalShopUnitPrice(game,id,'town-liquor'),
        wholesale:id => regionalDeliveryQuote(game,id,'overseas-import-desk').unitPrice
      };
      boot();\nif (debugEnabled`);
    await route.fulfill({body,contentType:types[path.split('.').at(-1)]});
  });
  await page.goto(url+'?debug=1&preview=1&local-start=overseas-27-3-60');
  await page.locator('[data-action="map-continue"]').click();
  return page;
}

async function box(locator) {
  return locator.evaluate(el => {
    const r=el.getBoundingClientRect();
    return [r.x,r.y,r.width,r.height].map(v=>Math.round(v*100)/100);
  });
}

test('six map tiers keep the same framed square across selection, drawer modes and daily dialog',browserOptions,async()=>{
  await browserSession(async browser=>{
    for (const size of sizes) {
      const page=await career(browser,size);
      const tap=selector => page.locator(selector).first().click();
      const map=page.locator('.m0-map-window'), layer=page.locator('.m0-map-layer');
      await tap('#open-world-map');
      for (const mode of ['half','full','dialog']) {
        const dialog=mode==='dialog';
        if (mode==='full') await tap('[data-m0="advance"]');
        if (dialog) {
          await tap('[data-m0="close"]');
          await page.evaluate(()=>window.stage3Test.openDialog());
        }
        const prev=page.locator(dialog?'[data-action="world-map-in"]':'[data-m0="stage-prev"]');
        const next=page.locator(dialog?'[data-action="world-map-out"]':'[data-m0="stage-next"]');
        while(await prev.isEnabled()) await prev.click();
        for(let stage=1;stage<=6;stage++) {
          const canvas=page.locator(dialog?'#world-map-canvas':'.m0-map-layer canvas');
          const before=await box(canvas);
          assert.equal(before[2],before[3]);
          assert.ok(Math.abs(before[2]*size[2]/144-Math.round(before[2]*size[2]/144))<0.001);
          if (!dialog) {
            assert.deepEqual(await box(map),before);
            assert.deepEqual(await box(layer),before);
            assert.deepEqual(await box(page.locator('.m0-pins')),before);
          } else {
            const frame=await box(page.locator('.world-map-surface'));
            assert.ok(Math.abs(frame[2]-before[2]-6)<0.02);
          }
          const pin=page.locator(dialog?'.map-shop-hit':'.m0-pin').first();
          if(await pin.count()) {
            await pin.evaluate(e=>e.click());
            assert.deepEqual(await box(canvas),before,mode+' '+stage+' '+size);
          }
          if(stage<6) await next.click();
        }
        if(mode==='full') {
          await page.evaluate(()=>window.stage3Test.presetCamera());
          for(let i=0;i<4;i++) await prev.click();
          const frame=await box(map), zoom=await box(layer);
          assert.equal(zoom[2],2*frame[2]);
          await map.focus();
          await page.keyboard.press('ArrowRight');
          const moved=await box(layer);
          assert.ok(Math.abs(moved[0] - zoom[0] + 24) < 0.02);
          await page.locator('.m0-pin[data-m0-shop="town-liquor"]').evaluate(e=>e.click());
          assert.deepEqual(await box(layer),moved);
          assert.deepEqual(await box(map),frame);
        }
      }
      await page.close();
    }
  });
});

test('bottle selection, shelf returns and wholesale payment show the actual channel income', browserOptions,async()=>{
  await browserSession(async browser=>{
    const page=await career(browser,sizes[0]);
    const tap=selector => page.locator(selector).first().click();
    await tap('[data-room="sales"]:visible');
    const hand=page.locator('[data-market-release="18"]');
    await hand.click();
    const expected=await page.evaluate(()=>{
      const s=window.amberPlacement.snapshot(),product=s.core.products.find(p=>p.id===18);
      return {retail:product.price,ordinary:stage3Test.ordinary(18),direct:stage3Test.standard(18),wholesale:stage3Test.wholesale(18)};
    });
    assert.ok((await page.locator('.market-notice').innerText()).includes('自家販売　1本 £'+expected.retail.toFixed(2)));
    const stage=page.locator('.market-stage-label');
    while(await stage.innerText()!=='近所') await tap('[data-market-stage="-1"]');
    for(const [id,rate] of [['retail',expected.retail],['town-liquor',expected.ordinary]]) {
      await hand.click();
      await tap('[data-market-place="'+id+'"]');
      await tap('[data-market-stock="'+id+':18"]');
      assert.ok((await page.locator('.market-return').innerText()).includes('1本の入金 £'+rate.toFixed(2)));
      await tap('[data-market-confirm="return"]');
    }
    while(await stage.innerText()!=='世界') await tap('[data-market-stage="1"]');
    await tap('[data-market-stock="w-sea:18"]');
    assert.ok((await page.locator('.market-return').innerText()).includes('1本の入金 £'+expected.direct.toFixed(2)));
    await tap('[data-market-cancel="return"]');
    await hand.click();
    await tap('[data-market-portion="5"]');
    await tap('[data-market-place="overseas-import-desk"]');
    const pane=page.locator('.market-return'), content=await pane.innerText();
    const count=Number(content.match(/へ (\d+)本/)[1]);
    const total=Math.round(expected.wholesale*count*100)/100;
    assert.ok(content.includes('1本の入金 £'+expected.wholesale.toFixed(2)));
    assert.ok(content.includes('合計 £'+total.toFixed(2)));
    await tap('[data-market-confirm="deliver"]');
    await page.waitForFunction(()=>!document.querySelector('.market-return'));
    const receipt=await page.evaluate(()=>window.amberPlacement.snapshot().regionalDeliveries.recentReceipts.at(-1));
    assert.equal(receipt.unitPrice,expected.wholesale);
    assert.equal(receipt.revenue,total);
    await page.close();
  });
});
