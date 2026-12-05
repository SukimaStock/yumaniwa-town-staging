import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';

const root = new URL('../', import.meta.url);
const site = 'https://sukimastock.github.io/yumaniwa-town-staging/works/ambertime/';
const mime = {html:'text/html', js:'text/javascript', mjs:'text/javascript', ttf:'font/ttf', png:'image/png', wav:'audio/wav'};

test('touch and keyboard keep focus on the current room, dialog, notice and recall', {
  skip: !process.env.AMBER_BROWSER_MODULE, timeout: 120000
}, async () => {
  const {chromium} = await import(process.env.AMBER_BROWSER_MODULE);
  const browser = await chromium.launch({executablePath:process.env.AMBER_BROWSER_EXECUTABLE});
  try {
    for (const [width,height] of [[360,568],[375,620],[390,680],[430,740]]) {
      const page = await browser.newPage({viewport:{width,height},hasTouch:true,reducedMotion:'reduce'});
      page.setDefaultTimeout(7000);
      await page.route('**/*', async route => {
        if (!route.request().url().startsWith(site)) return route.abort();
        const file = route.request().url().slice(site.length).split('?')[0] || 'index.html';
        let body = await readFile(new URL(file, root));
        if (file === 'v69/game.js') {
          // Drive the actual lifecycle callbacks at deliberate boundaries in this browser fixture.
          body = body.toString().replace(/\}\)\(\);\s*$/, `
            window.focusFixture = {
              news(id) {
                automaticNews.clear();
                automaticNews.push([{id,kind:"message",text:id}]);
              },
              menu(kind) { openModal(kind); },
              recall(options) { recallScenePlayer.open(options); },
              closeRecall() { recallScenePlayer.close(); }
            };
          })();`);
        }
        await route.fulfill({body,contentType:mime[file.split('.').at(-1)]});
      });
      await page.goto(site+'?debug=1&preview=1&local-start=overseas-27-3-60');
      await page.locator('[data-action="map-continue"]').tap();
      for (const room of ['warehouse','sales','distill']) {
        await page.locator('[data-room="'+room+'"]:visible').first().tap();
        await page.waitForFunction(room=>document.body.dataset.room===room,room);
        assert.equal(await page.evaluate(()=>document.activeElement.matches(':focus-visible')),false);
      }
      const ledger = page.locator('#open-ledger'), dialog=page.locator('#action-dialog');
      await ledger.tap();
      assert.equal(await page.evaluate(()=>document.activeElement.id),'dialog-title');
      assert.equal(await page.locator('#close-dialog').isVisible(),false);
      assert.equal(await dialog.locator('#dialog-title').evaluate(node=>getComputedStyle(node).outlineStyle),'none');
      await dialog.locator('#dialog-actions [data-close=true]').tap();
      await page.waitForFunction(()=>!document.querySelector('#action-dialog').open);
      assert.equal(await page.evaluate(()=>document.activeElement.id==='open-ledger'),false);
      await ledger.focus();
      await page.keyboard.press('Enter');
      await dialog.waitFor();
      await page.keyboard.press('Escape');
      await page.waitForFunction(()=>document.activeElement.id==='open-ledger');
      assert.ok(await ledger.evaluate(node=>node.matches(':focus-visible')));

      await page.locator('#open-world-map').tap();
      await page.locator('.m0-map-window').waitFor();
      const pin = page.locator('.m0-pin').first();
      if (await pin.count()) {
        await pin.focus();
        await page.keyboard.press('Enter');
        assert.ok(await pin.evaluate(node=>node===document.activeElement && node.matches(':focus-visible')));
      }
      await page.locator('[data-room="sales"]:visible').first().tap();
      await page.waitForFunction(()=>document.body.dataset.room==='sales');
      // The half map stays open over room changes. Return to the normal room
      // before testing ordinary notices, which wait while the map is visible.
      await page.locator('[data-m0="close"]').tap();
      await page.locator('.m0-map-window').waitFor({state:'hidden'});
      await page.locator('#open-staff-panel').tap();
      await dialog.waitFor();
      assert.ok(await dialog.evaluate(node=>node.contains(document.activeElement)));
      const footer=dialog.locator('#dialog-actions [data-close=true]');
      if(await footer.isVisible()) await footer.tap();
      else await dialog.locator('#close-dialog').tap();
      for(const kind of ['staff-manager','stockists','aux-panel']) {
        await page.evaluate(kind=>window.focusFixture.menu(kind),kind);
        assert.equal(await dialog.getAttribute('data-kind'),kind);
        const headerExit=dialog.locator('#close-dialog');
        if(kind==='aux-panel') await headerExit.tap();
        else {
          assert.equal(await headerExit.isVisible(),false);
          await dialog.locator('#dialog-actions [data-close=true], #dialog-actions [data-return=true]').tap();
        }
        await dialog.waitFor({state:'hidden'});
      }
      await page.evaluate(()=>window.focusFixture.news('focus-notice-one'));
      const news=page.locator('#automatic-news');
      await news.waitFor();
      await news.focus();
      await page.evaluate(()=>window.focusFixture.news('focus-notice-two'));
      await page.waitForFunction(()=>document.querySelector('#automatic-news').textContent.includes('focus-notice-two'));
      assert.equal(await news.evaluate(node=>node===document.activeElement),false);

      await ledger.focus();
      await page.keyboard.press('Tab');
      await ledger.focus();
      await page.evaluate(()=>window.focusFixture.recall());
      const player=page.locator('.at-recall-player');
      await player.waitFor();
      assert.ok(await player.evaluate(node=>node.contains(document.activeElement)));
      // The old launcher becomes unavailable during the film. Closing must
      // not redirect keyboard focus into that hidden surface.
      const restoredHidden = await ledger.evaluate(node=>{
        node.hidden = true;
        window.focusFixture.closeRecall();
        return node === document.activeElement;
      });
      assert.equal(restoredHidden, false);
      await ledger.evaluate(node=>{node.hidden=false;});
      // Enter the archive with the current pointer modality, as after tapping a history row.
      await ledger.tap();
      await dialog.locator('#dialog-actions [data-close=true]').tap();
      const scenes=[{date:'2026年1月',sentence:'最初の仕込み',scene:'neutral'},
        {date:'2027年1月',sentence:'次の仕込み',scene:'neutral'}];
      await page.evaluate(scenes=>window.focusFixture.recall({mode:'history',scenes}),scenes);
      await page.locator('.at-recall-player[open]:not([data-intro])').waitFor();
      const title=player.locator('h2');
      assert.equal(await title.evaluate(n=>n===document.activeElement && getComputedStyle(n).outlineStyle==='none'),true);
      assert.equal(await player.locator('header button:visible').count(),0);
      assert.equal(await player.locator('[data-recall-action=previous]').isVisible(),false);
      assert.match(await player.evaluate(n=>getComputedStyle(n,'::backdrop').backgroundColor),/^rgb\(\d+, \d+, \d+\)$/);
      const exit=player.locator('[data-recall-action=close]');
      await exit.tap();
      await player.waitFor({state:'hidden'});
      await page.evaluate(scene=>window.focusFixture.recall({mode:'history',scenes:[scene]}),scenes[0]);
      await page.locator('.at-recall-player[open]:not([data-intro])').waitFor();
      assert.equal(await player.locator('[data-recall-counter]').isVisible(),false);
      assert.equal(await player.locator('[data-recall-action=previous]').isVisible(),false);
      assert.equal(await player.getByRole('button',{name:'歩みへ戻る'}).count(),1);
      await player.locator('[data-recall-action=next]').tap();
      await player.waitFor({state:'hidden'});
      if(width===360) {
        const cases=await readFile(new URL('v69/preview-cases-a.js',root),'utf8');
        const record=vm.runInNewContext(cases+";amberTimePreviewCasesA['pair-origin']");
        await page.addInitScript(record=>localStorage.setItem('sukimastock.local-ambertime.main.v69',record),record);
        await page.goto(site);
        await page.locator('#entry-new').tap();
        const back=page.locator('#entry-back');
        assert.equal(await back.evaluate(n=>n===document.activeElement && getComputedStyle(n).outlineStyle==='none'),true);
        await back.tap();
        await page.locator('#entry-new:enabled').waitFor();
        await page.locator('#entry-new').focus();
        await page.keyboard.press('Enter');
        assert.equal(await back.evaluate(n=>n===document.activeElement && n.matches(':focus-visible')),true);
        await back.tap();
      }
      await page.close();
    }
  } finally { await browser.close(); }
});
