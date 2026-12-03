import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const entry = 'https://sukimastock.github.io/yumaniwa-town-staging/works/ambertime/';
const root = new URL('../', import.meta.url);
const types = { html:'text/html; charset=utf-8', js:'text/javascript', mjs:'text/javascript',
  png:'image/png', ttf:'font/ttf', wav:'audio/wav' };

// Exercise the collection at a reachable size with the existing bottling, listing,
// allocation, and formal commit paths. No fixture changes the saved model by hand.
const hooks = `
window.bottleShelfTest = {
  ready: () => room === "sales" && !versionedStorage.pending && !modal && canSave,
  prepare: () => act(s => {
    for (let i = 0; i < 5; i++) {
      s = D.bottleBranded(s, s.core.casks[0].id, {brandId:1}, 5);
      s = D.listBottles(s, s.result.productId);
    }
    for (const p of s.core.products) {
      if (D.storeMarketInventory(s, p.id).hand < 3) continue;
      s = D.setMarketRetail(s, {productId:p.id, count:1});
      s = D.assignStoreProduct(s, {productId:p.id, shopId:'town-liquor', count:1});
    }
    return s;
  }, () => { salesStage = 3; }),
  nextMonth: () => act(s => D.tickDistillery(s, s.core.month)),
  showChoices: () => openModal("bottling-plan", game.core.casks[0].id)
};
`;
async function dismiss(page) {
  for (let i = 0; i < 12 && await page.locator('#action-dialog').evaluate(d => d.open); i++) {
    const next = page.locator('[data-action="map-continue"]');
    await (await next.isVisible() ? next : page.locator('#close-dialog')).click();
  }
}

async function swipe(cdp, x, y, dx, dy, midGesture) {
  await cdp.send('Input.dispatchTouchEvent', {type:'touchStart', touchPoints:[{x,y}]});
  for (let i = 1; i <= 12; i++) {
    await cdp.send('Input.dispatchTouchEvent', {type:'touchMove', touchPoints:[{x:x+dx*i/12, y:y+dy*i/12}]});
    if (i === 6 && midGesture) await midGesture();
    await new Promise(resolve => setTimeout(resolve, 18));
  }
  await cdp.send('Input.dispatchTouchEvent', {type:'touchEnd', touchPoints:[]});
}

test('late-generation notice keeps the deadline visible and request details conditional', async () => {
  const source = await readFile(new URL('v69/game.js', root), 'utf8');
  const fn = source.slice(source.indexOf('function finalBatchNoticeView('), source.indexOf('function generationReview2('));
  for (const [reservation, expected] of [[null,null], [{status:'queued'}, '仕込みの予約は次の代に引き継ぎます'],
      [{status:'queued',mode:'continuous'}, '繰り返しの依頼は交代すると終了します'], [{status:'active'},null]]) {
    const render = new Function('game', 'generationCauseText', 'monthLabel', 'esc12', fn+'return finalBatchNoticeView;')(
      {usual:{reservation}}, ()=>'在任期限', String, String);
    const html = render({fixedMonth:300});
    assert.equal(html.split('<details>')[0], '<p>たる詰め期限 312</p>');
    assert.match(html, /<summary>引継ぎについて<\/summary>.*在任期限.*造りかけの原酒も引き継ぎます/);
    assert.equal(html.includes('繰り返しの依頼') || html.includes('仕込みの予約'), !!expected);
    if (expected) assert(html.includes(expected));
  }
});

test('formal sales shelves scroll from a bottle, survive a month and restore exactly', {
  timeout:240000, skip:!process.env.AMBER_BROWSER_MODULE
}, async () => {
  const {chromium} = await import(process.env.AMBER_BROWSER_MODULE);
  const browser = await chromium.launch({executablePath:process.env.AMBER_BROWSER_EXECUTABLE});
  try {
    const page = await browser.newPage({viewport:{width:360,height:568}, hasTouch:true, reducedMotion:'reduce'});
    page.setDefaultTimeout(30000);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.route('**/*', async route => {
      if (!route.request().url().startsWith(entry)) return route.abort();
      const name = route.request().url().slice(entry.length).split('?')[0] || 'index.html';
      if (name === '__seed__') return route.fulfill({body:'<meta charset="utf-8">',contentType:types.html});
      let body = await readFile(new URL(name,root));
      if (name === 'v69/game.js') body = body.toString().replace('boot();\nif (debugEnabled', hooks+'boot();\nif (debugEnabled');
      await route.fulfill({body,contentType:types[name.split('.').at(-1)]});
    });
    await page.goto(entry+'__seed__');
    await page.evaluate(async () => {
      const {previewRecord} = await import('./v69/debug-fixtures.mjs');
      const r = JSON.parse(await previewRecord('national-successor'));
      r.userPaused = true;
      localStorage.setItem('sukimastock.local-ambertime.main.v69', JSON.stringify(r));
    });
    await page.goto(entry+'?debug=1');
    await page.locator('#entry-continue').click();
    await page.waitForFunction(()=>window.amberPlacement?.snapshot()?.generations);
    await dismiss(page);
    await page.locator('#room-nav [data-room="sales"]').tap();
    await page.waitForFunction(()=>window.bottleShelfTest.ready());
    const prepared = await page.evaluate(()=>window.bottleShelfTest.prepare());
    assert(prepared, await page.locator('#storage-notice').textContent());
    await dismiss(page);
    const cdp = await page.context().newCDPSession(page);
    const shelves = ['hand','retail','town-liquor'].map(name => page.locator('#market-shelf-'+name));
    const originalOps = await page.evaluate(()=>amberPlacement.snapshot().operations.length);
    await page.evaluate(() => {
      window.shelfClicks = [];
      document.querySelector('#market-board').addEventListener('click',e=>{ if(e.isTrusted) window.shelfClicks.push(e.target.tagName); },true);
    });
    for (const shelf of shelves) {
      await shelf.scrollIntoViewIfNeeded();
      const {x,y,width,height} = await shelf.boundingBox();
      const start = {x:x+width*.85, y:y+height*.6};
      assert(await page.evaluate(({x,y})=>!!document.elementFromPoint(x,y)?.closest('.market-stock,.market-release'),start));
      await swipe(cdp,start.x,start.y,-Math.min(96,width*.65),8);
      await page.waitForFunction(id=>document.querySelector(id).scrollLeft>0, '#'+await shelf.getAttribute('id'));
      await page.waitForTimeout(350);
      assert(await shelf.evaluate(e=>e.scrollLeft>0 && e.scrollWidth>e.clientWidth));
    }
    assert.deepEqual(await page.evaluate(()=>window.shelfClicks),[]);
    assert.equal(await page.evaluate(()=>amberPlacement.snapshot().operations.length),originalOps);

    // A shorter available list (e.g. a status above the shelf) exercises scroll chaining.
    await page.locator('#market-partners').evaluate(e=>{e.style.maxHeight='90px'; e.scrollTop=0;});
    const stock = shelves[2], b = await stock.boundingBox();
    await swipe(cdp,b.x+b.width/2,b.y+b.height/2,5,-68);
    await page.waitForFunction(()=>document.querySelector('#market-partners').scrollTop>0);
    await page.waitForTimeout(350);
    assert.deepEqual(await page.evaluate(()=>window.shelfClicks),[]);
    await page.locator('#market-partners').evaluate(e=>{e.style.maxHeight=''; e.scrollTop=0;});
    await page.waitForTimeout(220);
    if (process.env.AMBER_SHELF_SCREENSHOT) await page.screenshot({path:process.env.AMBER_SHELF_SCREENSHOT});
    await stock.locator('button').nth(2).tap();
    await page.locator('[data-market-cancel]').tap();
    assert.equal(await page.evaluate(()=>amberPlacement.snapshot().operations.length),originalOps);
    const hbox = await shelves[0].boundingBox();
    const beforeMonth = await page.evaluate(()=>amberPlacement.snapshot().core.month);
    let left;
    await swipe(cdp,hbox.x+hbox.width*.8,hbox.y+hbox.height*.5,-70,0,async()=>{
      assert(await page.evaluate(()=>window.bottleShelfTest.nextMonth()));
      left = await shelves[0].evaluate(e=>e.scrollLeft);
    });
    assert.equal(await page.evaluate(()=>amberPlacement.snapshot().core.month),beforeMonth+1);
    await page.waitForTimeout(400);
    const hand = await shelves[0].evaluate(e=>[e.scrollLeft,e.scrollWidth-e.clientWidth]);
    assert(hand[0]>0 && hand[0]>=Math.min(left,hand[1])-1, JSON.stringify({left,hand}));
    const snapshot = await page.evaluate(()=>amberPlacement.snapshot());
    await page.reload();
    await page.locator('#entry-continue').click();
    await page.waitForFunction(()=>window.amberPlacement?.snapshot()?.generations);
    await dismiss(page);
    assert.deepEqual(await page.evaluate(()=>amberPlacement.snapshot()),snapshot);
    await page.evaluate(()=>window.bottleShelfTest.showChoices());
    const row = page.locator('#action-dialog .bottling-choice-row');
    for (const [width,height] of [[360,568],[375,620],[390,680],[430,740]]) {
      await page.setViewportSize({width,height});
      await page.waitForFunction(()=>JSON.parse(document.querySelector('#scene-root').dataset.viewport).width===innerWidth);
      const boxes = await row.locator('button').evaluateAll(buttons=>buttons.map(b=>{
        const r=b.getBoundingClientRect();
        return [r.top,r.bottom,r.height,b.scrollWidth,b.clientWidth];
      }));
      assert.equal(boxes.length,2);
      assert.equal(boxes[0][0], boxes[1][0],JSON.stringify(boxes));
      assert.equal(boxes[0][1], boxes[1][1],JSON.stringify(boxes));
      assert(boxes.every(b=>b[2]>=44 && b[3]<=b[4]+1),JSON.stringify(boxes));
      const bar = await page.locator('#scene-root').evaluate(e=>JSON.parse(e.dataset.timeBar));
      assert.equal(bar.h,6);
    }
    assert.deepEqual(errors,[]);
  } finally { await browser.close(); }
});
