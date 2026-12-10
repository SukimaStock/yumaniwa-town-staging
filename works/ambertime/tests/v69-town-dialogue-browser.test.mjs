import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';

const origin = 'https://sukimastock.github.io/yumaniwa-town-staging/works/ambertime/';
const root = new URL('../', import.meta.url);
const types = {js:'text/javascript', html:'text/html', mjs:'text/javascript', png:'image/png', wav:'audio/wav', ttf:'font/ttf'};
const anchor = 'boot();\nif (debugEnabled';

test('a blocked local conversation fits the distant shelf and opens its store without moving the map', {
  skip: !process.env.AMBER_BROWSER_MODULE, timeout: 90000
}, async () => {
  const {chromium} = await import(process.env.AMBER_BROWSER_MODULE);
  const browser = await chromium.launch({executablePath:process.env.AMBER_BROWSER_EXECUTABLE});
  try {
    for (const [width,height] of [[360,568],[375,620],[390,680],[430,740]]) {
      const page = await browser.newPage({viewport:{width,height},hasTouch:true,reducedMotion:'reduce'});
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.route('**/*', async route => {
        const url = route.request().url();
        if (!url.startsWith(origin)) return route.abort();
        const file = url.slice(origin.length).split('?')[0] || 'index.html';
        let body = await readFile(new URL(file, root));
        // Exercise the shipped presentation with a single known committed slot
        // and a temporary layout obstacle. The saved career itself stays intact.
        if (file === 'v69/game.js') {
          const source = body.toString();
          assert.ok(source.includes(anchor));
          body = source.replace(anchor, `
            let storyBlocked = false;
            const naturalLayout = scene2.dialogueLayout.bind(scene2);
            scene2.dialogueLayout = (...args) => storyBlocked ? null : naturalLayout(...args);
            window.townTest = {
              queue() {
                automaticNews.reset();
                dialogueNotice.reset();
                storyBlocked = true;
                farSalesSince = performance.now() - 13000;
                const month = game.core.month;
                const before = {...game,core:{...game.core,month:month-1}};
                dialogueNotice.commit(before,game,{id:'test-opportunity',kind:'daily',key:'gift',shopId:'department',month});
                dialogueNotice.update();
                return {pending:pendingOrdinaryDialogue,view:currentMapBrowse()};
              },
              unblock() {
                storyBlocked = false;
                document.querySelector('.market-partners').dispatchEvent(new Event('scroll'));
                dialogueNotice.update();
                return automaticNews.active;
              },
              details() {return {modal,view:currentMapBrowse(),stage:currentSalesStage()}}
            };
            ` + anchor);
        }
        await route.fulfill({body,contentType:types[file.split('.').at(-1)]});
      });
      await page.goto(origin + '?debug=1&preview=1&local-start=overseas-27-3-60');
      await page.locator('[data-action="map-continue"]').click();
      await page.locator('#room-nav [data-room=sales]').tap();
      const stage = page.locator('.market-stage-label');
      for (let i=0;i<6 && await stage.innerText() !== '世界';i++)
        await page.locator('[data-market-stage="1"]').tap();
      assert.equal(await stage.innerText(),'世界');
      const prepared = await page.evaluate(() => townTest.queue());
      assert.ok(prepared.pending?.shopId);
      const line = page.locator('#shop-dialogue-notice');
      assert.equal(await line.isVisible(),false);
      assert.equal(await page.evaluate(() => townTest.unblock()),null,'defer until the shelf stops scrolling');
      await line.waitFor();
      const board = await page.locator('#market-board').boundingBox();
      const bubble = await line.boundingBox();
      assert.ok(board.y + board.height <= bubble.y + 1);
      await line.tap();
      const result = await page.evaluate(() => townTest.details());
      assert.equal(result.modal.kind,'stockist');
      assert.equal(result.modal.shopId,prepared.pending.shopId);
      assert.deepEqual(result.view,prepared.view);
      assert.equal(result.stage,6);
      assert.deepEqual(errors,[]);
      await page.close();
    }
  } finally {
    await browser.close();
  }
});
