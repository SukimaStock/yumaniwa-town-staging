import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';

const root = new URL('../', import.meta.url);
const url = 'https://sukimastock.github.io/yumaniwa-town-staging/works/ambertime/';
const key = 'sukimastock.local-ambertime.main.v69';
const mime = {html:'text/html', js:'text/javascript', mjs:'text/javascript', ttf:'font/ttf', wav:'audio/wav', png:'image/png'};

test('first store portrait and cue require a committed contract and stay consumed on reload', {
  skip: !process.env.AMBER_BROWSER_MODULE, timeout:180000
}, async () => {
  const {chromium} = await import(process.env.AMBER_BROWSER_MODULE);
  const browser = await chromium.launch({executablePath:process.env.AMBER_BROWSER_EXECUTABLE});
  try {
    const page = await browser.newPage({viewport:{width:390,height:680},hasTouch:true});
    page.setDefaultTimeout(12000);
    await page.route('**/*', async route => {
      const request = route.request().url();
      if (!request.startsWith(url)) return route.abort();
      const file = request.slice(url.length).split('?')[0] || 'index.html';
      if (file === '__seed__') return route.fulfill({body:'<meta charset="utf-8">',contentType:mime.html});
      await route.fulfill({body:await readFile(new URL(file,root)),contentType:mime[file.split('.').at(-1)]});
    });
    await page.goto(url+'__seed__');
    await page.evaluate(async key => {
      const {previewRecord} = await import('./v69/debug-fixtures.mjs');
      const record = JSON.parse(await previewRecord('direct'));
      record.userPaused = true;
      localStorage.setItem(key, JSON.stringify(record));
    }, key);
    await page.addInitScript(() => {
      window.storeCues = 0;
      document.addEventListener('ambertime:interaction-sfx', e => { if(e.detail === 'deal') window.storeCues++; });
    });
    const tap = selector => page.locator(selector).first().tap();
    const status = () => page.evaluate(() => amberPlacement.snapshot().localDistribution.offers.find(o => o.storeId === 'r-hill').status);
    const cueCount = () => page.evaluate(() => window.storeCues);
    const portrait = page.locator('#action-dialog[data-kind="store-connection"][open]');
    async function enterSales() {
      await page.goto(url+'?debug=1');
      await tap('#entry-continue');
      await page.waitForFunction(() => window.amberPlacement?.diagnostics().canSave);
      const next = page.locator('[data-action=map-continue]');
      if (await next.isVisible()) await next.tap();
      await tap('#room-nav [data-room=sales]');
      await page.waitForFunction(() => document.body.dataset.room === 'sales');
    }
    async function openOffer() {
      await tap('#shop-offer');
      await tap('[data-action=direct-open][data-id=r-hill]');
      await page.locator('[data-action=direct-accept]').waitFor();
    }
    await enterSales();
    await openOffer();
    await page.evaluate(key => {
      const original = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function(value,id) {
        if (id === key && JSON.parse(value).game.localDistribution.offers.some(o => o.storeId === 'r-hill' && o.status === 'accepted')) {
          window.storeWriteRejected = true;
          throw new DOMException('test quota','QuotaExceededError');
        }
        return original.apply(this,arguments);
      };
    },key);
    await tap('[data-action=direct-accept]');
    await page.waitForFunction(() => window.storeWriteRejected && !amberPlacement.diagnostics().canSave);
    assert.equal(await status(),'pending');
    assert.equal(await portrait.count(),0);
    assert.equal(await cueCount(),0);

    await enterSales();
    assert.equal(await status(),'pending');
    await openOffer();
    await tap('[data-action=direct-accept]');
    await portrait.waitFor();
    assert.equal(await status(),'accepted');
    const title = portrait.locator('#dialog-title');
    assert.equal(await title.textContent(),'黒澤酒店');
    const alignment = await title.evaluate(node => {
      const heading = node.getBoundingClientRect();
      const dialog = node.closest('dialog').getBoundingClientRect();
      return {
        offset: (heading.left + heading.right - dialog.left - dialog.right) / 2,
        textAlign: getComputedStyle(node).textAlign
      };
    });
    assert.ok(Math.abs(alignment.offset) < 1, `Store title is ${alignment.offset}px from center`);
    assert.equal(alignment.textAlign,'center');
    assert.equal(await cueCount(),1);
    await portrait.tap();
    await page.locator('[data-market-shop=r-hill].market-new-connection').waitFor();
    assert.equal(await cueCount(),1);

    await enterSales();
    assert.equal(await status(),'accepted');
    assert.equal(await portrait.count(),0);
    assert.equal(await cueCount(),0);
  } finally { await browser.close(); }
});
