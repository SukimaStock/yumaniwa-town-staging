import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';

test('active sessions ignore stale entry actions; reload and conflict retain a confirmed record', {
  skip: !process.env.AMBER_BROWSER_MODULE, timeout: 45000
}, async () => {
  const {chromium} = await import(process.env.AMBER_BROWSER_MODULE);
  const browser = await chromium.launch({executablePath:process.env.AMBER_BROWSER_EXECUTABLE});
  const path = '/yumaniwa-town-staging/works/ambertime/';
  const address = 'https://sukimastock.github.io' + path + '?debug=1';
  const context = await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:3,isMobile:true,hasTouch:true});
  try {
    await context.route('**/*', async route => {
      const url = new URL(route.request().url());
      if (url.origin !== new URL(address).origin || !url.pathname.startsWith(path)) return route.abort();
      const rel = url.pathname.slice(path.length) || 'index.html';
      const contentType = rel.endsWith('.html') ? 'text/html' : /\.m?js$/.test(rel) ? 'application/javascript' : 'application/octet-stream';
      try {await route.fulfill({body:await readFile(new URL('../' + rel, import.meta.url)), contentType});}
      catch {await route.fulfill({status:404});}
    });
    const page = await context.newPage();
    const active = () => page.waitForFunction(() => window.amberPlacement?.diagnostics().sessionActive);
    const inspect = () => page.evaluate(() => window.amberPlacement.diagnostics());
    await page.goto(address);
    await page.locator('#entry-new:enabled').click();
    await active();
    await page.waitForFunction(() => !document.querySelector('#entry-screen').getBoundingClientRect().height);
    // Deliver an already queued entry action after its view was replaced.
    for (const id of ['entry-back','entry-recheck']) {
      await page.evaluate(id => document.getElementById(id).dispatchEvent(new MouseEvent('click',{bubbles:true})), id);
      assert.equal((await inspect()).entryView, 'playing');
    }
    await page.evaluate(() => {
      window.dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true}));
      window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}));
    });
    assert.equal((await inspect()).entryView, 'playing');
    await page.reload();
    await page.locator('#entry-continue:enabled').waitFor();
    const boot = (await inspect()).lastTitleTransition;
    assert.equal(boot.reason, 'document-start');
    assert.equal(boot.navigation, 'reload');
    await page.locator('#entry-continue').click();
    await active();
    const other = await context.newPage();
    await other.goto(address);
    await other.locator('#entry-continue:enabled').waitFor();
    await other.evaluate(async () => {
      const {createFormalStorage} = await import('./v69/formal-storage.mjs');
      const main = 'sukimastock.local-ambertime.main.v69';
      const store = createFormalStorage({scope: location.pathname, main, previous: main+'-old', legacy:[], onChange() {}});
      await store.refresh();
      const before = store.getItem(main), next = JSON.parse(before);
      next.userPaused = !next.userPaused;
      await store.commit(before, staged => staged.setItem(main, JSON.stringify(next)));
    });
    await page.waitForFunction(() => window.amberPlacement.diagnostics().lastSaveError?.code === 'conflict');
    assert.equal((await inspect()).entryView, 'playing');
    await page.locator('#retry-save').evaluate(node => node.click());
    await page.locator('#entry-continue:enabled').waitFor();
    assert.equal((await inspect()).lastTitleTransition.reason, 'recovery-recheck');
    await page.locator('#entry-continue').click();
    await active();
    assert.equal((await inspect()).lastSaveError, null);
  } finally {
    await browser.close();
  }
});
