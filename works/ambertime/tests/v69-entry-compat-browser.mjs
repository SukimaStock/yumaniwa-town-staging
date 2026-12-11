import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtemp, readFile, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import test from 'node:test';
import {disk} from './v69-cut-browser.mjs';

const root = new URL('../', import.meta.url);
const origin = 'https://sukimastock.github.io';
const staging = '/yumaniwa-town-staging/works/ambertime/';
export const production = '/yumaniwa-town/works/ambertime/';
const flavorLab = '/yumaniwa-town-staging/works/ambertime-flavor-lab-v02/';
const mime = {html:'text/html', js:'text/javascript', mjs:'text/javascript', css:'text/css',
  ttf:'font/ttf', wav:'audio/wav', png:'image/png'};
export const key = 'sukimastock.local-ambertime.main.v69';
export const oldMainKey = 'sukimastock.ambertime.main.v1';

export function entryBrowser(name, check) {
  test(name, {skip: !process.env.AMBER_BROWSER_MODULE, timeout: 60000}, async () => {
    const browsers = await import(process.env.AMBER_BROWSER_MODULE);
    const engine = process.env.AMBER_ENTRY_BROWSER_ENGINE ?? 'chromium';
    const browser = await browsers[engine].launch({executablePath: process.env.AMBER_BROWSER_EXECUTABLE});
    const errors = [];
    let releaseDir, release;
    try {
      const context = await browser.newContext({viewport:{width:390,height:844}, hasTouch:true, reducedMotion:'reduce'});
      await context.route('**/*', async route => {
        const address = new URL(route.request().url());
        const prefix = [staging, production, flavorLab].find(path => address.pathname.startsWith(path));
        if (address.origin !== origin || !prefix) return route.abort();
        const file = address.pathname.slice(prefix.length) || 'index.html';
        let body;
        try {
          const source = prefix === production ? release :
            prefix === flavorLab ? new URL('../ambertime-flavor-lab-v02/', root) : root;
          body = await readFile(new URL(file, source));
        } catch (error) {
          if (error.code === 'ENOENT') return route.fulfill({status:404});
          throw error;
        }
        await route.fulfill({body, contentType:mime[file.split('.').at(-1)]});
      });
      async function open({legacy = false, path = staging, query = '?debug=1', seed = {}} = {}) {
        if (path === production && !release) {
          releaseDir = await mkdtemp(join(tmpdir(), 'amber-entry-release-'));
          const destination = join(releaseDir, 'ambertime');
          execFileSync(process.execPath, [fileURLToPath(new URL('build-release.mjs', root)), destination]);
          release = pathToFileURL(destination + '/');
        }
        const page = await context.newPage();
        page.setDefaultTimeout(12000);
        page.on('pageerror', error => errors.push(error.message));
        page.on('requestfailed', request => {
          if (request.resourceType() === 'script') errors.push(request.failure().errorText + ' ' + request.url());
        });
        page.on('response', response => {
          if (!response.ok() && response.request().resourceType() === 'script') {
            errors.push(response.status() + ' ' + response.url());
          }
        });
        if (Object.keys(seed).length) {
          await page.addInitScript(values => {
            for (const [id, text] of Object.entries(values)) {
              if (localStorage.getItem(id) === null) localStorage.setItem(id, text);
            }
          }, seed);
        }
        await page.goto(origin + path + (legacy ? 'v69-legacy-entry.html' : '') + query);
        if (legacy) await page.waitForFunction(() => !!window.amberPlacement);
        if (path === staging && query.includes('debug=1') && query.includes('preview=1')) {
          await active(page);
        } else {
          await page.locator('body[data-entry=true] #entry-new:visible:enabled').waitFor();
        }
        return page;
      }
      try {
        await check(open);
      } catch (cause) {
        const states = await Promise.all(context.pages().map(page => page.evaluate(() => {
          const d = window.amberPlacement?.diagnostics();
          return {url:location.href, entry:d?.entryView, active:d?.sessionActive, canSave:d?.canSave,
            saveError:d?.lastSaveError, title:document.querySelector('#entry-status')?.textContent};
        }).catch(error => ({message:error.message}))));
        throw new Error(JSON.stringify({states, pageErrors:errors}), {cause});
      }
      assert.deepEqual(errors, []);
    } finally {
      try {
        await browser.close();
      } finally {
        if (releaseDir) await rm(releaseDir,{recursive:true,force:true});
      }
    }
  });
}

export const diagnostics = page => page.evaluate(() => amberPlacement.diagnostics());
export const local = (page, id) => page.evaluate(id => localStorage.getItem(id), id);
export const active = page => page.locator('body[data-entry=false] #open-ledger:visible').waitFor();
export const titleError = page => page.waitForFunction(() => amberPlacement.diagnostics().entryView === 'error');

export async function newGame(page) {
  await page.locator('#entry-new').click();
  await active(page);
}
export async function continueGame(page) {
  await page.locator('#entry-continue').click();
  await active(page);
}
export async function confirmNew(page) {
  await page.locator('#entry-new').click();
  await page.locator('#entry-begin:visible:enabled').waitFor();
}
export async function assertFresh(page, before) {
  const after = await disk(page), record = JSON.parse(after.raw);
  assert.equal(after.revision, before.revision + 1);
  assert.equal(record.version, 9);
  assert.equal(record.game.core.month, 0);
  assert.equal(record.elapsed, 0);
  assert.deepEqual(record.caskSlots, [null,null,null,null]);
  if (await page.evaluate(() => !!window.amberPlacement)) {
    const d = await diagnostics(page);
    assert.equal(d.canSave, true);
    assert.equal(d.lastSaveError, null);
    assert.deepEqual(d.caskSlots, record.caskSlots);
  }
  return after;
}
export async function exportText(page) {
  // Read the bytes the real download receives. Capturing the blob keeps the
  // check independent of platform-specific download dialogs in headless WebKit.
  await page.evaluate(() => {
    const original = URL.createObjectURL;
    URL.createObjectURL = function(blob) {
      window.entryExportText = blob.text();
      URL.createObjectURL = original;
      return original.call(this, blob);
    };
  });
  await page.locator('#entry-export').click();
  return page.evaluate(() => window.entryExportText);
}
export async function persistPausedClockChange(page) {
  await page.evaluate(key => {
    const put = IDBObjectStore.prototype.put;
    window.entryClockCommitted = false;
    IDBObjectStore.prototype.put = function(raw,id) {
      const request = put.apply(this, arguments);
      if (this.name === 'records' && id === key) {
        IDBObjectStore.prototype.put = put;
        this.transaction.addEventListener('complete', () => {
          window.entryClockCommitted = true;
        }, {once:true});
      }
      return request;
    };
  }, key);
  // Keep the ledger open to suspend model ticks while the normal clock control saves.
  await page.locator('#toggle-time').evaluate(button => button.click());
  await page.waitForFunction(() => window.entryClockCommitted);
  return disk(page);
}
export async function injectQuota(page) {
  await page.evaluate(key => {
    const put = IDBObjectStore.prototype.put;
    window.entryQuotaHits = [];
    IDBObjectStore.prototype.put = function(raw, id) {
      if (this.name === 'records' && id === key) {
        IDBObjectStore.prototype.put = put;
        window.entryQuotaHits.push(raw);
        throw new DOMException('stage 3-E formal write probe', 'QuotaExceededError');
      }
      return put.apply(this, arguments);
    };
  }, key);
}
export async function quotaCandidate(page) {
  const writes = await page.evaluate(() => window.entryQuotaHits);
  assert.equal(writes.length, 1);
  assert.equal((await diagnostics(page)).lastSaveError.code, DOMException.QUOTA_EXCEEDED_ERR);
  return JSON.parse(writes[0]);
}
export async function fileProbe(page, id, text) {
  return page.evaluate(({id,text}) => {
    window.entryFileReads = 0;
    const input = document.getElementById(id), files = new DataTransfer();
    const file = new File([text], 'save.json', {type:'application/json'});
    file.text = () => {
      window.entryFileReads++;
      return Promise.resolve(text);
    };
    files.items.add(file);
    input.files = files.files;
    input.dispatchEvent(new Event('change', {bubbles:true}));
    return window.entryFileReads;
  }, {id,text});
}
export async function scopedLegacy(page, id, replacement) {
  return page.evaluate(async ({id,replacement,key}) => {
    const {createFormalStorage} = await import('./v69/formal-storage.mjs');
    const store = createFormalStorage({scope:location.pathname, main:key,
      previous:'sukimastock.local-ambertime.main.v1', legacy:[id], onChange() {}});
    await store.refresh();
    if (replacement !== undefined) {
      await store.commit(store.getItem(key), record => record.setItem(id, replacement));
    }
    return store.getItem(id);
  }, {id,replacement,key});
}
