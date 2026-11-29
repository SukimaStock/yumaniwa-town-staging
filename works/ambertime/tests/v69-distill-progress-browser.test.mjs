import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';

const base = 'https://sukimastock.github.io/yumaniwa-town-staging/works/ambertime/';
const root = new URL('../', import.meta.url);
const types = {html:'text/html', js:'text/javascript', mjs:'text/javascript', wav:'audio/wav', ttf:'font/ttf', png:'image/png'};

test('regular distillation updates time, glass and saved progress without rewriting the hidden rooms', {
  skip: !process.env.AMBER_BROWSER_MODULE, timeout: 35000
}, async () => {
  const {chromium} = await import(process.env.AMBER_BROWSER_MODULE);
  const browser = await chromium.launch({executablePath: process.env.AMBER_BROWSER_EXECUTABLE});
  try {
    const page = await browser.newPage({viewport:{width:390,height:680}, hasTouch:true});
    await page.route('**/*', async route => {
      const url = route.request().url();
      if (!url.startsWith(base)) return route.abort();
      const file = url.slice(base.length).split('?')[0] || 'index.html';
      await route.fulfill({body:await readFile(new URL(file,root)),contentType:types[file.split('.').at(-1)]});
    });
    await page.goto(base + '?debug=1');
    await page.locator('#entry-new').click();
    await page.locator('#start-distill').tap();
    await page.locator('[data-action="flavor-start"]').tap();
    const lever = page.locator('#distill-lever');
    await lever.press('ArrowDown');
    await lever.press('ArrowDown');
    await lever.press('Enter');
    await page.waitForFunction(() => window.amberPlacement.snapshot()?.still.distillation?.progress >= 2);
    const sample = await page.evaluate(async () => {
      const scene = document.querySelector('#scene-root');
      const mutationCounts = {hiddenRooms:0, hitRegions:0};
      const hidden = new MutationObserver(rows => { mutationCounts.hiddenRooms += rows.length; });
      for (const id of ['room-warehouse','room-sales','staff-heading']) {
        hidden.observe(document.getElementById(id), {attributes:true,characterData:true,childList:true,subtree:true});
      }
      const controls = new MutationObserver(rows => { mutationCounts.hitRegions += rows.length; });
      controls.observe(scene, {attributes:true,attributeFilter:['data-hit-regions']});
      const initialHitRegions = scene.dataset.hitRegions;
      const start = Number(document.querySelector('#collection-access').getAttribute('aria-valuenow'));
      const nextQuarter = start + 8;
      await new Promise(resolve => {
        function sampleProgress() {
          const current = Number(document.querySelector('#collection-access').getAttribute('aria-valuenow'));
          if (current >= nextQuarter) resolve(); else requestAnimationFrame(sampleProgress);
        }
        sampleProgress();
      });
      hidden.disconnect();
      controls.disconnect();
      return {mutationCounts, initialHitRegions, hitRegions:scene.dataset.hitRegions,
        monthProgress:Number(scene.dataset.monthProgress), month:window.amberPlacement.snapshot().core.month,
        glassEnabled:!document.querySelector('#distill-glass').disabled,
        leverStep:JSON.parse(scene.dataset.distillTools).leverStep};
    });
    assert.deepEqual(sample.mutationCounts, {hiddenRooms:0, hitRegions:0});
    assert.equal(sample.hitRegions,sample.initialHitRegions);
    assert.equal(sample.month,0);
    assert.ok(sample.monthProgress>0);
    assert.equal(sample.leverStep,2);
    assert.ok(sample.glassEnabled);
    await page.reload();
    await page.locator('#entry-continue').click();
    await page.waitForFunction(() => document.body.dataset.phase === 'distilling');
    const restored = await page.evaluate(() => window.amberPlacement.snapshot());
    assert.ok(restored.still.distillation.progress >= 5, 'formal checkpoint is available after reload');
    assert.equal(restored.core.month,0);
  } finally {
    await browser.close();
  }
});
