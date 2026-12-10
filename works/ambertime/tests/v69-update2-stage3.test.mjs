import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';

const root = new URL('../', import.meta.url);
const url = 'https://sukimastock.github.io/yumaniwa-town-staging/works/ambertime/';
const types = {html:'text/html', js:'text/javascript; charset=utf-8', mjs:'text/javascript; charset=utf-8',
  png:'image/png', ttf:'font/ttf', wav:'audio/wav'};
const sizes = [[360,568,3], [375,620,2], [390,680,3], [430,740,3]];
const browserOptions = {skip: !process.env.AMBER_BROWSER_MODULE, timeout:180000};

test('restored shelf prices retain historic receipts and quote each channel at the rate for the next sale', async () => {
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
    const original = JSON.stringify(restored);
    globalThis.prices = [
      shelfIncomeUnitPrice(restored,18,"retail"),
      shelfIncomeUnitPrice(restored,18,"town-liquor"),
      shelfIncomeUnitPrice(restored,18,"w-sea"),
      D.regionalDeliveryQuote(restored,18,"overseas-import-desk").unitPrice
    ];
    globalThis.oldPrices = [directOutletPrice(restored,18,"w-sea"),
      regionalDeliveryQuote(restored,18,"overseas-import-desk").unitPrice];
    globalThis.receipts = restored.regionalDeliveries.recentReceipts.map(r=>[r.count,r.unitPrice,r.revenue]);
    globalThis.unchanged = JSON.stringify(restored) === original;
    return;
    ${boundary}`), context);
  assert.deepEqual([...context.oldPrices], [23.56,20.03]);
  assert.deepEqual(JSON.parse(JSON.stringify(context.receipts)), Array.from({length:4},()=>[3,22.38,67.14]));
  assert.deepEqual([...context.prices], [31.25,18.85,24.74,22.38]);
  assert.ok(context.unchanged);
});

async function browserSession(run) {
  const {chromium} = await import(process.env.AMBER_BROWSER_MODULE);
  const browser = await chromium.launch({executablePath:process.env.AMBER_BROWSER_EXECUTABLE});
  try { await run(browser); } finally { await browser.close(); }
}

async function career(browser, [width,height,dpr], isMobile = false) {
  const page = await browser.newPage({viewport:{width,height},deviceScaleFactor:dpr,hasTouch:true,isMobile,reducedMotion:'reduce'});
  await page.route('**/*', async route => {
    const request = route.request().url();
    if (!request.startsWith(url)) return route.abort();
    const path = request.slice(url.length).split('?')[0] || 'index.html';
    let body = await readFile(new URL(path,root));
    // Test-only access to the notice-opened dialog and a previously saved camera.
    if (path === 'v69/game.js') body = body.toString().replace('boot();\nif (debugEnabled', `
      window.stage3Test = {
        scene: () => scene2,
        openDialog:openDailyMap,
        presetCamera: () => setMapBrowse({...currentMapBrowse(), transforms:{2:{zoom:2,panX:12,panY:8}}}),
        standard:id => salePrices(game,id).standard,
        ordinary:id => normalShopUnitPrice(game,id,'town-liquor')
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
          const pins=page.locator(dialog?'.map-shop-hit':'.m0-pin');
          const corners=page.locator(dialog?'.map-selection-cursor:visible':'.m0-corners:visible');
          const pressed=pins.and(page.locator('[aria-pressed="true"]'));
          assert.equal(await corners.count(),await pressed.count());
          for(let i=0;i<Math.min(3,await pins.count());i++) {
            const pin=pins.nth(i);
            await pin.evaluate(e=>e.click());
            assert.equal(await pin.getAttribute('aria-pressed'),'true');
            assert.equal(await corners.count(),1);
            assert.equal(await page.locator('.map-place-affordance:visible').count(),0);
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

test('touch drawer ends at the map or selected report and preserves the full camera', browserOptions, async () => {
  await browserSession(async browser => {
    for (const size of [...sizes, [768,1024,2], [1280,800,1]]) {
      const page = await career(browser, size);
      const tap = selector => page.locator(selector).tap();
      const clock = page.locator('#toggle-time');
      if ((await clock.textContent()).includes('止める')) await clock.tap();
      await tap('#open-world-map');
      const map = page.locator('.m0-map-window'), layer = page.locator('.m0-map-layer');
      const drawer = page.locator('.m0-drawer'), report = page.locator('.m0-report');
      const advance = '[data-m0="advance"]';
      for (let stage=1; stage<6; stage++) await tap('[data-m0="stage-next"]');
      const pin = page.locator('[data-m0-shop="overseas-import-desk"].m0-pin');
      const sides = [];
      for (const mode of ['half', 'full']) {
        if (mode === 'full') await tap(advance);
        assert.equal(await report.isVisible(), false);
        const frame = await box(map), bounds = await box(drawer);
        sides.push(frame[2]);
        const bottom = bounds[1] + bounds[3];
        assert.ok(Math.abs(bottom - frame[1] - frame[3]) < 6);
        assert.equal(await page.evaluate(([x,y]) => !!document.elementFromPoint(x,y)?.closest('#m0-observation'),
          [bounds[0] + bounds[2]/2, bottom + 3]), false);
        await pin.tap();
        assert.equal(await report.locator('strong').textContent(), await pin.getAttribute('aria-label'));
        assert.deepEqual(await box(map), frame);
        assert.ok((await box(drawer))[3] > bounds[3]);
        assert.match(await report.locator('.m0-report-metrics').innerText(), /^買取可能\s*\d+本$/);
        assert.doesNotMatch(await report.innerText(), /今月の出荷なし/);
        assert.deepEqual(await report.locator('button').allTextContents(), ['店情報','販売室へ']);
        if (mode === 'half') {
          await page.touchscreen.tap(frame[0]+5,frame[1]+5);
          assert.equal(await report.isVisible(), false);
          assert.deepEqual(await box(drawer), bounds);
        }
      }
      assert.ok(sides[1] >= sides[0] * 1.2, 'expanded map '+size);
      const [x,y,w] = await box(map), cx=x+w/2, cy=y+w/2;
      const cdp = await page.context().newCDPSession(page);
      const touch = (type, points) => cdp.send('Input.dispatchTouchEvent', {
        type, touchPoints:points.map(([x,y],id)=>({x,y,id})),
      });
      await touch('touchStart', [[cx-15,cy],[cx+15,cy]]);
      await touch('touchMove', [[cx-35,cy],[cx+35,cy]]);
      await touch('touchEnd', []);
      const zoomed = await box(layer);
      assert.ok(zoomed[2] > w * 1.5);
      await touch('touchStart', [[cx,cy]]);
      await touch('touchMove', [[cx+16,cy+10]]);
      await touch('touchEnd', []);
      const panned = await box(layer);
      assert.ok(panned[0] > zoomed[0]+10 && panned[1] > zoomed[1]+5);
      await tap(advance);
      await page.waitForSelector('#m0-observation[data-mode=half]');
      assert.equal(await pin.getAttribute('aria-pressed'), 'true');
      await tap(advance);
      await page.waitForSelector('#m0-observation[data-mode=full]');
      assert.deepEqual(await box(layer), panned);
      await cdp.detach();
      await page.close();
    }
  });
});

test('mobile touch zoom stays inside the full map', browserOptions, async () => {
  await browserSession(async browser => {
    const page = await career(browser, [390,680,3], true);
    const cdp = await page.context().newCDPSession(page);
    async function pinch(selector) {
      const [left, top, width, height] = await box(page.locator(selector));
      const x = left + width / 2, y = top + height / 2;
      for (const [i, distance] of [15,25,40,55].entries()) {
        await cdp.send('Input.dispatchTouchEvent', {type:i ? 'touchMove' : 'touchStart',
          touchPoints:[{x:x-distance,y,id:1},{x:x+distance,y,id:2}]});
      }
      await cdp.send('Input.dispatchTouchEvent', {type:'touchEnd',touchPoints:[]});
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
      assert.equal(await page.evaluate(()=>visualViewport.scale),1,selector);
    }
    await pinch('#scene-root');
    await page.touchscreen.tap(18,58);
    await page.touchscreen.tap(18,58);
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    assert.equal(await page.evaluate(()=>visualViewport.scale),1,'double tap');
    await page.locator('#open-aux-menu').tap();
    await pinch('#action-dialog');
    await page.locator('#close-dialog').tap();
    await page.locator('[data-room="sales"]:visible').tap();
    await pinch('#market-board');
    await page.locator('#open-world-map').tap();
    const before = await box(page.locator('.m0-map-layer'));
    await pinch('.m0-map-window');
    assert.deepEqual(await box(page.locator('.m0-map-layer')), before);
    await page.locator('[data-m0="advance"]').tap();
    const full = await box(page.locator('.m0-map-layer'));
    await pinch('.m0-map-window');
    assert.ok((await box(page.locator('.m0-map-layer')))[2] > full[2] * 1.5);
    await cdp.detach();
    await page.close();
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
      const standard=stage3Test.standard(18), release=s.releases.find(r=>r.productId===18);
      return {retail:product.price,ordinary:stage3Test.ordinary(18),direct:Math.round(standard*105)/100,
        wholesale:Math.round(standard*95)/100,brand:s.brands.find(b=>b.id===release.brandId).name,
        priorReceipts:s.regionalDeliveries.recentReceipts};
    });
    const selected=await page.locator('.market-notice').innerText();
    assert.ok(selected.includes(expected.brand));
    assert.ok(selected.includes('自家販売　1本 £'+expected.retail.toFixed(2)));
    assert.ok(!(await hand.innerText()).includes(expected.brand));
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
    const wholesaleTarget=page.locator('[data-market-place="overseas-import-desk"]');
    const remaining=Number((await wholesaleTarget.innerText()).match(/買取可能 (\d+)本/)[1]);
    await tap('[data-market-portion="all"]');
    await wholesaleTarget.click();
    const capped=await page.locator('.market-return').innerText();
    const cappedCount=Number(capped.match(/へ (\d+)本/)[1]);
    assert.equal(capped.includes('今月の買取残り '+remaining+'本'),cappedCount===remaining);
    await tap('[data-market-cancel="delivery"]');
    await tap('[data-market-portion="5"]');
    await wholesaleTarget.click();
    const pane=page.locator('.market-return'), content=await pane.innerText();
    const count=Number(content.match(/へ (\d+)本/)[1]);
    const total=Math.round(expected.wholesale*count*100)/100;
    assert.doesNotMatch(content, /1本の入金/);
    assert.equal(content.includes('今月の買取残り '+remaining+'本'),count===remaining);
    assert.ok(content.includes('合計 £'+total.toFixed(2)));
    await tap('[data-market-confirm="deliver"]');
    await page.waitForFunction(()=>!document.querySelector('.market-return'));
    const receipts=await page.evaluate(()=>window.amberPlacement.snapshot().regionalDeliveries.recentReceipts);
    assert.deepEqual(receipts.slice(0,-1),expected.priorReceipts);
    const receipt=receipts.at(-1);
    assert.equal(receipt.unitPrice,expected.wholesale);
    assert.equal(receipt.revenue,total);
    await page.close();
  });
});

test('small map keeps the wall, floor and room navigation while hiding the room furniture and shelves',browserOptions,async()=>{
  await browserSession(async browser=>{
    const page=await career(browser,sizes[0]);
    const tap=selector=>page.locator(selector).first().tap();
    const drawer=page.locator('#m0-observation'),board=page.locator('#market-board');
    const setRoom=async room=>{
      await tap('[data-room="'+room+'"]:visible');
      await page.waitForFunction(value=>document.body.dataset.room===value,room);
    };
    const scenePixels=()=>page.evaluate(()=>{
      const s=window.stage3Test.scene(), v=s.viewport;
      const pixels=s.ctx.getImageData(0,0,s.canvas.width,s.canvas.height).data;
      function at(x,y){
        const px=Math.floor((v.offsetX+(x+.5)*3*v.scale)*v.dpr);
        const py=Math.floor((v.offsetY+(y+.5)*3*v.scale)*v.dpr);
        const i=(py*s.canvas.width+px)*4;
        return pixels[i]*65536+pixels[i+1]*256+pixels[i+2];
      }
      let wallChanges=0, floorChanges=0;
      for(let y=42;y<122;y++)for(let x=10;x<110;x++){
        const mortar=y%5===0 || x%16===8*(Math.floor(y/5)%2);
        if(at(x,y)!==(mortar?0x35353e:0x41414b))wallChanges++;
      }
      for(let y=159;y<170;y++)for(let x=10;x<110;x++){
        const expected=x%12===0?0x3c281e:x%12===1?0xa0785a:0x644632;
        if(at(x,y)!==expected)floorChanges++;
      }
      return {wallChanges,floorChanges};
    });
    await setRoom('distill');
    await page.waitForFunction(()=>window.stage3Test.scene().fontSettled);
    assert.ok((await scenePixels()).wallChanges>0,'distillery equipment appears before the map opens');
    await tap('#open-world-map');
    for(const room of ['distill','sales','warehouse']){
      if(room!=='distill')await setRoom(room);
      await page.waitForFunction(()=>document.querySelector('#m0-observation').dataset.mode==='half');
      assert.ok(await drawer.isVisible());
      assert.equal(await board.isVisible(),false);
      assert.ok(await page.locator('#toggle-time').isVisible());
      assert.ok(await page.locator('#room-nav [data-room="distill"]').isVisible());
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
      assert.deepEqual(await scenePixels(),{wallChanges:0,floorChanges:0},room);
      const hiddenTools=room==='distill'?'#distill-lever, #distill-glass, #start-distill':room==='warehouse'?'#cask-rack [data-cask-id], #go-distill':'#market-board';
      assert.equal(await page.locator(hiddenTools).evaluateAll(nodes=>nodes.some(node=>
        node.getClientRects().length>0 && getComputedStyle(node).visibility!=='hidden' &&
        !node.disabled && !node.closest('[inert]') && getComputedStyle(node).pointerEvents!=='none')),false);
      if(room==='distill'){
        await tap('[data-m0="close"]');
        await drawer.waitFor({state:'hidden'});
        await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
        assert.ok((await scenePixels()).wallChanges>0);
        await tap('#open-world-map');
      }
    }
    for (let stage=1; stage<6; stage++) await tap('[data-m0="stage-next"]');
    const selected=page.locator('.m0-pin[data-m0-shop="overseas-import-desk"]');
    await selected.tap();
    const report=drawer.locator('.m0-report');
    assert.match(await report.innerText(),/Lira Trade/);
    await tap('[data-m0="inspect"]');
    await page.locator('#action-dialog[open]').waitFor();
    await page.keyboard.press('Escape');
    await page.locator('#action-dialog').waitFor({state:'hidden'});
    assert.equal(await selected.getAttribute('aria-pressed'),'true');
    await tap('[data-m0="advance"]');
    await page.locator('#m0-observation[data-mode=full]').waitFor();
    await tap('[data-m0="advance"]');
    await page.locator('#m0-observation[data-mode=half]').waitFor();
    assert.equal(await selected.getAttribute('aria-pressed'),'true');
    await tap('[data-m0="close"]');
    await drawer.waitFor({state:'hidden'});
    await page.waitForFunction(()=>document.body.dataset.room==='warehouse');
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    assert.ok((await scenePixels()).wallChanges>0,'warehouse shelving returns');
    await tap('#open-world-map');
    assert.equal(await selected.getAttribute('aria-pressed'),'false');
    await selected.tap();
    await tap('[data-m0="trade"]');
    await drawer.waitFor({state:'hidden'});
    await board.waitFor();
    assert.equal(await page.locator('body').getAttribute('data-room'),'sales');
    assert.ok(await page.locator('[data-market-shop="overseas-import-desk"]').isVisible());
    await page.close();
  });
});
