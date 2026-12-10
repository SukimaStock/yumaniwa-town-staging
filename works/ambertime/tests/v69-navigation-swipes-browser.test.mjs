import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const origin = 'https://sukimastock.github.io/yumaniwa-town-staging/works/ambertime/';
const app = new URL('../', import.meta.url);
const mime = {html:'text/html', js:'text/javascript', mjs:'text/javascript', wav:'audio/wav',
  png:'image/png', ttf:'font/ttf'};

test('single-touch navigation shares room, market and recall controls', {
  skip: !process.env.AMBER_BROWSER_MODULE, timeout: 90000
}, async () => {
  const {chromium} = await import(process.env.AMBER_BROWSER_MODULE);
  const browser = await chromium.launch({executablePath:process.env.AMBER_BROWSER_EXECUTABLE});
  try {
    const page = await browser.newPage({viewport:{width:390,height:680}, deviceScaleFactor:2,
      hasTouch:true, isMobile:true});
    const cdp = await page.context().newCDPSession(page);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/*', async route => {
      const url = route.request().url();
      if (!url.startsWith(origin)) return route.abort();
      const file = url.slice(origin.length).split('?')[0] || 'index.html';
      await route.fulfill({body:await readFile(new URL(file,app)),contentType:mime[file.split('.').pop()]});
    });
    async function swipe(x, y, dx, dy = 0, end = 'touchEnd') {
      for (const [type,step] of [['touchStart',0],['touchMove',0.3],['touchMove',0.7],['touchMove',1],[end,1]]) {
        const points = type === end ? [] : [{id:1,x:x+dx*step,y:y+dy*step}];
        await cdp.send('Input.dispatchTouchEvent',{type,touchPoints:points});
      }
    }
    async function center(locator) {
      const {x,y,width,height} = await locator.boundingBox();
      return [x+width/2,y+height/2];
    }
    await page.goto(origin+'?debug=1&preview=1&local-start=direct-sold');
    await page.waitForFunction(() => window.amberPlacement?.snapshot()?.core);
    const mapNotice = page.locator('#action-dialog[open] [data-action="map-continue"]');
    for (let n=0; n<8 && await mapNotice.isVisible(); n++) await mapNotice.tap();
    const room = page.locator('#room-nav [aria-pressed="true"]');
    const currentRoom = () => room.getAttribute('data-room');
    assert.equal(await currentRoom(),'distill');
    const [,navY] = await center(room);
    await swipe(220,navY,-65,0,'touchCancel');
    assert.equal(await currentRoom(),'distill');
    await swipe(220,navY,-65);
    await page.waitForFunction(() => document.querySelector('#room-nav [aria-pressed=true]').dataset.room === 'warehouse');
    await swipe(220,navY,-65);
    await page.waitForFunction(() => document.querySelector('#room-nav [aria-pressed=true]').dataset.room === 'sales');

    const stage = page.locator('#market-board .market-stage-label');
    const previous = await stage.innerText();
    const [stageX,stageY] = await center(stage);
    await swipe(stageX,stageY,70);
    assert.notEqual(await stage.innerText(),previous);
    await swipe(stageX,stageY,-70);
    assert.equal(await stage.innerText(),previous);
    await swipe(160,navY,65);
    await page.waitForFunction(() => document.querySelector('#room-nav [aria-pressed=true]').dataset.room === 'warehouse');

    await page.goto(origin+'?debug=1&preview=1&recall-preview=1');
    const player = page.locator('.at-recall-player[open]');
    await player.locator('[data-recall-action=toggle]').tap();
    const counter = player.locator('[data-recall-counter]');
    const first = await counter.innerText();
    const total = Number(first.split('/')[1]);
    assert.ok(total>1);
    const [x,y] = await center(player.locator('.at-recall-picture'));
    await swipe(x,y,-65);
    assert.equal(await counter.innerText(),'2 / '+total);
    await swipe(x,y,65);
    assert.equal(await counter.innerText(),first);
    for (let n=2;n<=total;n++) {
      await swipe(x,y,-65);
      assert.equal(await counter.innerText(),n+' / '+total);
    }
    await swipe(x,y,-65);
    assert.equal(await player.count(),1);
    assert.equal(await counter.innerText(),total+' / '+total);
    assert.deepEqual(errors,[]);
  } finally {
    await browser.close();
  }
});
