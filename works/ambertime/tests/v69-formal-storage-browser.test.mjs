import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import test from 'node:test';

test('v69 migrates only the staging record and commits backups atomically with the main record', {
  skip: !process.env.AMBER_BROWSER_MODULE, timeout: 30000
}, async () => {
  const adapter = await readFile(new URL('../v69/formal-storage.mjs', import.meta.url));
  const server = createServer((req, res) => {
    if (req.url === '/formal-storage.mjs') {
      res.setHeader('Content-Type', 'text/javascript');
      res.end(adapter);
    } else res.end('<title>Storage test</title>');
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  let browser;
  try {
    const { chromium } = await import(process.env.AMBER_BROWSER_MODULE);
    browser = await chromium.launch({ executablePath: process.env.AMBER_BROWSER_EXECUTABLE });
    const page = await browser.newPage();
    await page.goto('http://127.0.0.1:' + server.address().port);
    const result = await page.evaluate(async () => {
      const { createFormalStorage } = await import('/formal-storage.mjs');
      const staging = '/yumaniwa-town-staging/works/ambertime/';
      const main = 'sukimastock.local-ambertime.main.v69', previous = main + '-old';
      const backup = main + '.before-reset';
      function open(scope) {
        return createFormalStorage({ scope, main, previous, legacy: [], onChange() {} });
      }
      localStorage.setItem(previous, 'legacy');
      const original = open(staging), stale = open(staging);
      await original.refresh();
      await stale.refresh();
      await original.commit('legacy', store => {
        store.setItem(backup, store.getItem(main));
        store.setItem(main, 'next');
      });
      let conflict = '';
      try {
        await stale.commit('legacy', store => store.setItem(main, 'stale'));
      } catch (error) { conflict = error.code; }
      const first = original.commit('next', store => store.setItem(main,'queued-1'));
      const second = original.commit('queued-1', store => store.setItem(main,'queued-2'));
      if (!original.pending) throw Error('Pending flag must cover the full queue');
      await Promise.all([first, second]);
      await original.whenIdle();
      if (original.pending) throw Error('Queue did not drain');
      await original.verify('queued-2');
      await stale.verify('legacy').then(() => {throw Error('Stale revision passed resume verification');},
        error => {if (error.code !== 'conflict') throw error;});

      const transaction = IDBDatabase.prototype.transaction;
      const setMain = value => store => store.setItem(main,value);
      let attempts = 0;
      IDBDatabase.prototype.transaction = function(...args) {
        if (args[1] === 'readwrite' && ++attempts === 1) {
          this.close();
          throw new DOMException('closed','InvalidStateError');
        }
        return transaction.apply(this,args);
      };
      await original.commit('queued-2',setMain('reopened'));
      if (attempts !== 2) throw Error('Connection was not reopened exactly once');

      const timeout = window.setTimeout;
      // Exercise real transactions with a shorter watchdog for dropped callbacks.
      window.setTimeout = (fn,delay,...args) => timeout(fn,delay === 5000 ? 120 : delay,...args);
      // The write reached disk, but WebKit lost the completion acknowledgement.
      // The adapter must read back the protected backup along with the candidate.
      attempts = 0;
      IDBDatabase.prototype.transaction = function(...args) {
        const tx = transaction.apply(this,args);
        if (args[1] === 'readwrite') {
          attempts++;
          Object.defineProperty(tx,'oncomplete',{set() {}});
          Object.defineProperty(tx,'onabort',{set() {}});
        }
        return tx;
      };
      await original.commit('reopened',store => {
        store.setItem(backup+'.uncertain','reopened');
        store.setItem(main,'acknowledged');
      });
      if (attempts !== 1) throw Error('An already committed write was replayed');

      attempts = 0;
      IDBDatabase.prototype.transaction = function(...args) {
        if (args[1] === 'readwrite') {
          attempts++;
          throw new DOMException('full','QuotaExceededError');
        }
        return transaction.apply(this,args);
      };
      await original.commit('acknowledged',setMain('failed')).then(() => {throw Error('Quota failure passed');},
        error => {if (error.name !== 'QuotaExceededError') throw error;});
      if (attempts !== 1) throw Error('Quota failure was retried');
      IDBDatabase.prototype.transaction = transaction;
      await original.verify('acknowledged');
      const openDatabase = indexedDB.open.bind(indexedDB);
      let opens = 0;
      indexedDB.open = () => {opens++; return {};};
      const unavailable = open('/no-callback/');
      await unavailable.refresh().then(() => {throw Error('Silent open passed');},
        error => {if (error.name !== 'TimeoutError') throw error;});
      if (opens !== 2 || unavailable.pending) throw Error('A silent open left the queue blocked');
      indexedDB.open = openDatabase;

      let reads = 0;
      IDBDatabase.prototype.transaction = function(...args) {
        const tx = transaction.apply(this,args);
        if (args[1] === 'readonly') {
          reads++;
          Object.defineProperty(tx,'oncomplete',{set() {}});
          Object.defineProperty(tx,'onabort',{set() {}});
          // An outstanding request keeps the transaction live until explicitly aborted.
          const store = tx.objectStore('records');
          const keepAlive = () => {store.get('@revision').onsuccess = keepAlive;};
          keepAlive();
        }
        return tx;
      };
      await original.verify('acknowledged').then(() => {throw Error('Silent read passed');},
        error => {if (error.name !== 'TimeoutError') throw error;});
      if (reads !== 2 || original.pending) throw Error('A silent transaction left the queue blocked');
      IDBDatabase.prototype.transaction = transaction;
      await original.verify('acknowledged');
      window.setTimeout = timeout;

      const production = open('/yumaniwa-town/works/ambertime/');
      await production.refresh();
      const productionBefore = production.getItem(main);
      await production.commit(null, store => store.setItem(main, 'fresh'));
      const cold = open(staging);
      await cold.refresh();
      return { conflict, productionBefore, production: production.getItem(main),
        original: localStorage.getItem(previous), retained: cold.getItem(backup), current: cold.getItem(main) };
    });
    assert.deepEqual(result, { conflict: 'conflict', productionBefore: null, production: 'fresh',
      original: 'legacy', retained: 'legacy', current: 'acknowledged' });
  } finally {
    await browser?.close();
    await new Promise(resolve => server.close(resolve));
  }
});

test('a backgrounded career verifies disk before accepting input, including a second interruption and a missed broadcast', {
  skip: !process.env.AMBER_BROWSER_MODULE, timeout: 30000
}, async () => {
  const {chromium} = await import(process.env.AMBER_BROWSER_MODULE);
  const browser = await chromium.launch({executablePath:process.env.AMBER_BROWSER_EXECUTABLE});
  try {
    const root = new URL('../',import.meta.url);
    const origin = 'https://sukimastock.github.io/yumaniwa-town-staging/works/ambertime/';
    const mime = {js:'text/javascript',mjs:'text/javascript',html:'text/html',png:'image/png',ttf:'font/ttf',wav:'audio/wav'};
    const context = await browser.newContext();
    await context.addInitScript(() => {window.BroadcastChannel = undefined;});
    await context.route('**/*',async route => {
      const request = route.request().url();
      if (!request.startsWith(origin)) return route.abort();
      const path = request.slice(origin.length).split('?')[0] || 'index.html';
      if (path === 'second-tab') return route.fulfill({body:'<title>Second writer</title>',contentType:mime.html});
      await route.fulfill({body:await readFile(new URL(path,root)),contentType:mime[path.split('.').at(-1)]});
    });
    const page = await context.newPage();
    await page.goto(origin);
    await page.locator('#entry-new').click();
    await page.locator('#open-ledger').waitFor();
    await page.evaluate(() => {
      window.cycle = hidden => {
        Object.defineProperty(document,'hidden',{configurable:true,value:hidden});
        document.dispatchEvent(new Event('visibilitychange'));
        window.dispatchEvent(new PageTransitionEvent(hidden ? 'pagehide' : 'pageshow',{persisted:true}));
      };
      window.resumeReads = 0;
      const transaction = IDBDatabase.prototype.transaction;
      IDBDatabase.prototype.transaction = function(...args) {
        const tx = transaction.apply(this,args);
        if (args[1] === 'readonly' && this.name.startsWith('sukimastock.ambertime:')) {
          window.resumeReads++;
          const until = performance.now()+450, store=tx.objectStore('records');
          const hold = () => {if (performance.now() < until) store.get('@revision').onsuccess=hold;};
          hold();
        }
        return tx;
      };
      cycle(true);
      cycle(false);
    });
    await page.waitForFunction(() => window.resumeReads === 1);
    await page.evaluate(() => {cycle(true); cycle(false);});
    await page.waitForFunction(() => window.resumeReads === 2);
    await page.locator('#open-ledger').click({trial:true});
    await page.waitForFunction(() => {
      // A programmatic click on the ledger must be suppressed during the check.
      document.querySelector('#open-ledger').click();
      return document.querySelector('#action-dialog').open;
    });
    assert.equal(await page.locator('#recovery').isVisible(),false);
    await page.evaluate(() => {
      const timeout=window.setTimeout, transaction=IDBDatabase.prototype.transaction;
      window.setTimeout=(fn,delay,...args)=>timeout(fn,delay===5000?150:delay,...args);
      IDBDatabase.prototype.transaction=function(...args){
        const tx=transaction.apply(this,args);
        if (args[1]==='readonly') {
          Object.defineProperty(tx,'oncomplete',{set(){}});
          Object.defineProperty(tx,'onabort',{set(){}});
        }
        return tx;
      };
      window.restoreConnection=()=>{IDBDatabase.prototype.transaction=transaction;window.setTimeout=timeout;};
      cycle(true); cycle(false);
    });
    await page.locator('#retry-save').waitFor();
    assert.match(await page.locator('#storage-notice').textContent(),/応答がありません/);
    const rescue = page.waitForEvent('download');
    await page.locator('#recovery-export').click();
    assert.ok(JSON.parse(await readFile(await (await rescue).path(),'utf8')).game);
    await page.evaluate(() => window.restoreConnection());
    await page.locator('#retry-save').click();
    await page.locator('#recovery').waitFor({state:'hidden'});
    await page.evaluate(() => cycle(true));
    const other = await context.newPage();
    await other.goto(origin+'second-tab');
    const key = 'sukimastock.local-ambertime.main.v69';
    const saved = await other.evaluate(async key => {
      const {createFormalStorage} = await import('./v69/formal-storage.mjs');
      const store = createFormalStorage({scope:location.pathname.replace(/second-tab$/,''),main:key,previous:'',legacy:[],onChange(){}});
      await store.refresh();
      const raw = store.getItem(key);
      // A same-text write still changes the revision. Foreground must not overwrite it.
      await store.commit(raw, staged => staged.setItem(key,raw));
      return raw;
    },key);
    await page.evaluate(() => cycle(false));
    await page.locator('#retry-save').waitFor();
    assert.match(await page.locator('#storage-notice').textContent(),/別の画面/);
    assert.equal(await page.locator('#recovery-new').isVisible(),false);
    const download = page.waitForEvent('download');
    await page.locator('#recovery-export').click();
    assert.equal(await readFile(await (await download).path(),'utf8'),saved);
    await page.locator('#retry-save').click();
    await page.locator('#entry-continue').click();
    await page.locator('#open-ledger').waitFor();
    assert.equal(await page.locator('#recovery').isVisible(),false);
  } finally {await browser.close();}
});
