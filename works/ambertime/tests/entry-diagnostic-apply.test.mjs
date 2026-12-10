import test, {after, before} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import {disk, snapshot} from './v69-cut-browser.mjs';

const address = new URL('https://sukimastock.github.io/yumaniwa-town-staging/works/ambertime/');
const entry = address.href + '?debug=1';
const root = new URL('../', import.meta.url);
const mime = {html:'text/html', js:'text/javascript', mjs:'text/javascript', css:'text/css',
  ttf:'font/ttf', wav:'audio/wav', png:'image/png'};
const modulePath = process.env.AMBER_BROWSER_MODULE;
const options = {skip:!modulePath, timeout:180000};
const saveKey = 'sukimastock.local-ambertime.main.v69';

let browser, originalCareer;
before(async () => {
  if (!modulePath) return;
  // Decode the shipped data script only. All entry logic runs in the browser.
  const cases = await readFile(new URL('../v69/preview-cases-a.js',import.meta.url),'utf8');
  originalCareer = vm.runInNewContext(cases + ';amberTimePreviewCasesA["national-successor"]');
  const engines = await import(modulePath);
  const engine = engines[process.env.AMBER_ENTRY_ENGINE ?? 'chromium'];
  browser = await engine.launch({executablePath:process.env.AMBER_BROWSER_EXECUTABLE});
});
after(async () => { await browser?.close(); });

function replaceOnce(source, anchor, replacement) {
  assert.equal(source.split(anchor).length, 2, 'entry fault site must occur exactly once: ' + anchor);
  return source.replace(anchor, replacement);
}

// The browser runs the shipping entry and real IndexedDB adapter. Only the
// intercepted bundle for fault cases receives these entry-boundary probes.
function instrumentEntry(source) {
  const installStart = source.indexOf('async function installSession(');
  const installEnd = source.indexOf('var newGameBackupKey', installStart);
  assert.ok(installStart >= 0 && installEnd > installStart, 'locate the current session installer');
  let install = source.slice(installStart, installEnd);
  for (const [line, fault] of [
    ['recallScenePlayer.close();', 'apply-before-game'],
    ['scene2.resetMotion();', 'apply-after-game']
  ]) {
    install = replaceOnce(install, line, `globalThis.entryFault.hit(${JSON.stringify(fault)});\n  ${line}`);
  }
  install = replaceOnce(install, 'scene2.resetMotion();',
    'if (globalThis.entryFault.holdAt === "after-install") await globalThis.entryFault.hold("after-install");\n  scene2.resetMotion();');
  source = source.slice(0, installStart) + install + source.slice(installEnd);
  source = replaceOnce(source, '        restoreValidated = true;\n      }\n      await yieldTask();\n      if (!current()) return outcome = { ok: false, cancelled: true };', `        restoreValidated = true;
        if (globalThis.entryFault.holdAt === "before-write") await globalThis.entryFault.hold("before-write");
      }
      await yieldTask();
      if (!current()) {
        globalThis.entryFault.cancelled = true;
        return outcome = { ok: false, cancelled: true };
      }`);
  const entryStart = source.indexOf('var sessionEntry = createSessionEntry({');
  const entryEnd = source.indexOf('});\n// v35:', entryStart);
  assert.ok(entryStart >= 0 && entryEnd > entryStart, 'locate the current entry callbacks');
  let callbacks = source.slice(entryStart, entryEnd);
  callbacks = replaceOnce(callbacks, 'create: () => createFreshSession(partner_orders_exports, seed, newNativeGame),',
    'create: () => { globalThis.entryFault.hit("candidate-create"); return createFreshSession(partner_orders_exports, globalThis.entryFault.seed ?? seed, newNativeGame); },');
  callbacks = replaceOnce(callbacks, 'encode: (session) => sessionText(session.game, session.userPaused, session.elapsed, session.caskSlots, session.recentLedger, session.historyRecord, session.recallRecord),',
    'encode: (session) => { globalThis.entryFault.hit("candidate-validation"); return sessionText(session.game, session.userPaused, session.elapsed, session.caskSlots, session.recentLedger, session.historyRecord, session.recallRecord); },');
  callbacks = replaceOnce(callbacks, 'read: (raw) => readSession(raw, { ...sessionOptions, enabled: true }),',
    'read: (raw) => { const restored = readSession(raw, { ...sessionOptions, enabled: true }); globalThis.entryFault.hit("continue-restore"); return restored; },');
  source = source.slice(0, entryStart) + callbacks + source.slice(entryEnd);
  return replaceOnce(source, 'var scene2 = new CanvasScene();', `
globalThis.entryFault.read = () => ({
  game, pendingRecall, caskSlots, historyRecord, recentLedger, diagnostic: entryDiagnostic,
  runtimeHalted, lifecycleParked, elapsed, userPaused, sessionBusy: sessionEntry.busy,
  saving: versionedStorage.pending
});
globalThis.entryFault.lifecycleIdle = () => lifecycleWork;
var scene2 = new CanvasScene();`);
}

async function inBrowser(check, {instrument = true} = {}) {
  const context = await browser.newContext({viewport:{width:390,height:844}, reducedMotion:'reduce'});
  try {
    const page = await context.newPage();
    page.setDefaultTimeout(20000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    if (instrument) {
      await page.addInitScript(() => {
        window.entryFault = {
          next: null,
          seed: null,
          hits: [],
          holdAt: null,
          held: null,
          cancelled: false,
          hold(stage) {
            this.held = stage;
            return new Promise(resolve => {
              this.release = () => {
                this.holdAt = this.held = null;
                resolve();
              };
            });
          },
          hit(stage) {
            if (this.next !== stage) return;
            this.next = null;
            this.hits.push(stage);
            throw Object.assign(new Error('Entry probe ' + stage), {name:'InjectedApplyError', code:stage});
          }
        };
      });
    }
    await context.route('**/*', async route => {
      const url = new URL(route.request().url());
      if (url.origin !== address.origin || !url.pathname.startsWith(address.pathname)) return route.abort();
      const path = url.pathname.slice(address.pathname.length) || 'index.html';
      let body = await readFile(new URL(path,root));
      if (instrument && path === 'v69/game.js') body = instrumentEntry(body.toString());
      await route.fulfill({body,contentType:mime[path.split('.').at(-1)] ?? 'application/octet-stream'});
    });
    await page.goto(entry);
    await page.locator('#entry-new:enabled').waitFor();
    await check(page);
    assert.deepEqual(errors,[]);
  } finally {
    await context.close();
  }
}

function assertDisk(actual, expected, message) {
  assert.equal(actual.revision, expected.revision, message + ' revision');
  assert.ok(actual.raw === expected.raw, message + ' raw');
}

const probe = page => page.evaluate(() => window.entryFault.read());

async function waitActive(page) {
  await page.waitForFunction(() => {
    const diagnostics = window.amberPlacement?.diagnostics();
    return diagnostics?.sessionActive && diagnostics.canSave &&
      !document.querySelector('#entry-screen').getBoundingClientRect().height &&
      (!window.entryFault || !window.entryFault.read().sessionBusy);
  });
}

async function assertInstalled(page, raw, {instrument = true} = {}) {
  const record = JSON.parse(raw);
  const current = await snapshot(page);
  assert.equal(current.seed, record.game.seed);
  assert.equal(current.core.month, record.game.core.month);
  assert.equal(current.core.cash, record.game.core.cash);
  assert.deepEqual(current.core.casks, record.game.core.casks);
  assert.deepEqual(current.core.products, record.game.core.products);
  assert.deepEqual(current.operations, record.game.operations);
  if (instrument) {
    const state = await probe(page);
    assert.deepEqual(state.caskSlots, record.caskSlots);
    assert.deepEqual(state.pendingRecall, record.recallRecord);
    assert.deepEqual(state.historyRecord, record.historyRecord);
    assert.deepEqual(state.recentLedger, record.recentLedger);
    assert.equal(state.elapsed, record.elapsed);
    assert.equal(state.userPaused, record.userPaused);
  }
}

async function continueFromTitle(page, expected, options) {
  await page.locator('#entry-continue:enabled').click();
  await waitActive(page);
  assertDisk(await disk(page), expected, 'continue readback');
  await assertInstalled(page, expected.raw, options);
}

async function importCareer(page) {
  await page.locator('#entry-load-file').setInputFiles({
    name:'national-successor.json', mimeType:'application/json', buffer:Buffer.from(originalCareer)
  });
  await page.locator('#entry-continue:enabled').waitFor();
  // Stabilize the existing career through its normal feature migrations before
  // exercising the entry fault. Later Continue attempts should only read it.
  await page.locator('#entry-continue:enabled').click();
  await waitActive(page);
  const saved = await disk(page);
  const source = JSON.parse(originalCareer).game, current = JSON.parse(saved.raw);
  assert.equal(current.version,9);
  assert.equal(current.game.seed,source.seed);
  assert.equal(current.game.core.month,source.core.month);
  assert.equal(current.game.core.cash,source.core.cash);
  assert.ok(current.game.operations.length >= source.operations.length);
  assert.deepEqual(current.game.operations.slice(0,source.operations.length),source.operations);
  assert.ok(current.game.core.casks.length > 0);
  assert.ok(current.game.core.products.some(product => product.stock > 0));
  await page.reload();
  await page.locator('#entry-continue:enabled').waitFor();
  return saved;
}

async function startReplacement(page) {
  const map = page.locator('[data-action="map-continue"]:visible');
  if (await map.count()) await map.click();
  const reset = page.locator('[data-action="settings-reset"]:visible');
  if (!await reset.isVisible()) await page.locator('#open-aux-menu').click();
  await reset.click();
  await page.locator('#entry-begin:enabled').waitFor();
}

async function lifecycle(page,type) {
  return page.evaluate(async type => {
    window.dispatchEvent(new PageTransitionEvent(type,{persisted:true}));
    await window.entryFault.lifecycleIdle();
    return window.entryFault.read().lifecycleParked;
  },type);
}

async function assertError(page, fault, stage, formalState) {
  await page.locator('#entry-error-details').waitFor({state:'visible'});
  const text = await page.locator('#entry-diagnostic-text').textContent();
  const state = await probe(page);
  assert.equal(state.diagnostic.stage,stage);
  assert.equal(state.diagnostic.exception.name,'InjectedApplyError');
  assert.equal(state.diagnostic.exception.code,fault);
  assert.equal(state.diagnostic.formalState,formalState);
  assert.equal(state.diagnostic.writeVerified,formalState === 'candidate-verified');
  assert.equal(state.diagnostic.protection.backupPresent,false);
  assert.ok(text.includes('['+stage+']') && text.includes(fault));
  const diagnostics = await page.evaluate(() => window.amberPlacement.diagnostics());
  assert.equal(diagnostics.entryView,'error');
  assert.equal(diagnostics.sessionActive,false);
  assert.equal(diagnostics.canSave,false);
  assert.equal(diagnostics.clockPending,false);
  assert.equal(state.runtimeHalted,true);
  assert.equal(state.sessionBusy,false);
  assert.equal(state.saving,false);
  return state;
}

function readBackups(page) {
  return page.evaluate(async key => {
    const db = await new Promise((resolve,reject) => {
      const request = indexedDB.open('sukimastock.ambertime:' + location.pathname);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    try {
      return await new Promise((resolve,reject) => {
        const backups = [];
        const request = db.transaction('records').objectStore('records').openCursor();
        request.onsuccess = () => {
          const row = request.result;
          if (!row) return resolve(backups);
          if (row.key.startsWith(key+'.before-market-rules.v1.')) backups.push([row.key,row.value]);
          row.continue();
        };
        request.onerror = () => reject(request.error);
      });
    } finally {
      db.close();
    }
  },saveKey);
}

async function assertInterruption(page, expected) {
  for (let attempt=0; attempt<2; attempt++) {
    assert.equal(await lifecycle(page,'pagehide'),true);
    assert.equal(await lifecycle(page,'pageshow'),false);
    assertDisk(await disk(page),expected,'interrupted error screen');
  }
}

async function entryProbe(page, fault, stage, {replace = false, seed = null} = {}) {
  const beforeDisk = await disk(page);
  const backups = await readBackups(page);
  const beforeState = await probe(page);
  const initialHits = await page.evaluate(() => window.entryFault.hits);
  await page.evaluate(({fault,seed}) => {
    window.entryFault.next = fault;
    window.entryFault.seed = seed;
  },{fault,seed});
  if (replace) {
    await startReplacement(page);
    assertDisk(await disk(page),beforeDisk,'replacement confirmation');
  }
  await page.locator(replace?'#entry-begin:enabled':'#entry-continue:enabled').click();
  const written = replace && stage === 'session-apply';
  const state = await assertError(page,fault,stage,written?'candidate-verified':'unchanged');
  assert.deepEqual(await page.evaluate(() => window.entryFault.hits),[...initialHits,fault]);
  const afterDisk = await disk(page);
  if (written) {
    assert.equal(afterDisk.revision,beforeDisk.revision+1);
    assert.ok(afterDisk.raw !== beforeDisk.raw);
    const record = JSON.parse(afterDisk.raw);
    assert.equal(record.game.seed,seed);
    assert.equal(record.game.core.month,0);
    assert.equal(record.recallRecord.seed,seed);
  } else assertDisk(afterDisk,beforeDisk,'failure before formal write');
  if (fault === 'apply-after-game') {
    assert.equal(state.game.seed,seed);
    assert.equal(state.pendingRecall.seed,seed);
  } else {
    assert.deepEqual(state.game,beforeState.game);
    assert.deepEqual(state.pendingRecall,beforeState.pendingRecall);
  }
  await assertInterruption(page,afterDisk);
  assert.deepEqual(await readBackups(page),backups,'entry leaves existing backup records untouched');
  await page.reload();
  await continueFromTitle(page,afterDisk);
  return afterDisk;
}

test('a normal new start commits its initial save once and Continue restores it after reload', options, async () => {
  await inBrowser(async page => {
    const empty = await disk(page);
    assert.equal(empty.raw,undefined);
    await page.locator('#entry-new:enabled').click();
    await waitActive(page);
    const saved = await disk(page);
    assert.equal(saved.revision,empty.revision+1);
    const {game}=JSON.parse(saved.raw);
    assert.equal(game.seed,20261015);
    assert.equal(game.core.month,0);
    assert.ok(game.core.cash > 0);
    await assertInstalled(page,saved.raw,{instrument:false});
    await page.reload();
    await continueFromTitle(page,saved,{instrument:false});
  },{instrument:false});
});

// No. 19 leaves the existing save untouched and never starts its clock.
test('actual continue application failure stays on title and cannot autosave an uninstalled game', options, async () => {
  await inBrowser(async page => {
    const original = await importCareer(page);
    const recovered = await entryProbe(page,'apply-before-game','session-apply');
    assertDisk(recovered,original,'recover existing career');
  });
});

// No. 20 and No. 21 run in both orders. A new input seed distinguishes each
// native candidate so a stale overwrite is detectable even after two retries.
for (const order of [
  ['apply-before-game','apply-after-game'],
  ['apply-after-game','apply-before-game']
]) {
  test(`actual new-game application ${order[0].slice(6)} failure preserves committed candidate without lifecycle rollback or mandatory backup`, options, async () => {
    await inBrowser(async page => {
      const original = await importCareer(page);
      if (order[0] === 'apply-before-game') {
        await entryProbe(page,'apply-before-game','session-apply');
      } else {
        await continueFromTitle(page,original);
      }
      for (const [index,fault] of order.entries()) {
        await entryProbe(page,fault,'session-apply',{replace:true,seed:41+index});
      }
      if (order[0] === 'apply-after-game') {
        await page.reload();
        await entryProbe(page,'apply-before-game','session-apply');
      }
    });
  });
}

for (const [failure,stage] of [['create','candidate-create'],['encode','candidate-validation']]) {
  test(`actual candidate ${failure} failure does not touch old game, recall or formal bytes`, options, async () => {
    await inBrowser(async page => {
      const original = await importCareer(page);
      await continueFromTitle(page,original);
      const recovered = await entryProbe(page,stage,stage,{replace:true});
      assertDisk(recovered,original,'recover after failed candidate preparation');
    });
  });
}

test('a Continue reader exception preserves the formal record and allows normal recovery', options, async () => {
  await inBrowser(async page => {
    const original = await importCareer(page);
    const recovered = await entryProbe(page,'continue-restore','continue-restore');
    assertDisk(recovered,original,'recover after failed Continue reader');
  });
});

test('pagehide before writing cancels entry and pagehide after installation retains the committed candidate', options, async () => {
  await inBrowser(async page => {
    const original = await importCareer(page);
    await continueFromTitle(page,original);
    const backups = await readBackups(page);
    await startReplacement(page);
    await page.evaluate(() => { window.entryFault.holdAt = 'before-write'; });
    await page.locator('#entry-begin:enabled').click();
    await page.waitForFunction(() => window.entryFault.held === 'before-write');
    assertDisk(await disk(page),original,'validated candidate waiting before write');
    assert.equal(await lifecycle(page,'pagehide'),true);
    assert.match(await page.locator('#entry-status').textContent(),/開始を中断しました/);
    assert.equal(await lifecycle(page,'pageshow'),false);
    await page.evaluate(() => window.entryFault.release());
    await page.waitForFunction(() => window.entryFault.cancelled);
    assertDisk(await disk(page),original,'cancelled entry');
    await page.locator('#entry-back:enabled').click();
    await waitActive(page);
    await assertInstalled(page,original.raw);

    await startReplacement(page);
    await page.evaluate(() => { window.entryFault.holdAt = 'after-install'; });
    await page.locator('#entry-begin:enabled').click();
    await page.waitForFunction(() => window.entryFault.held === 'after-install');
    const candidate = await disk(page);
    assert.equal(candidate.revision,original.revision+1);
    assert.ok(candidate.raw !== original.raw);
    await assertInstalled(page,candidate.raw);
    assert.equal(await lifecycle(page,'pagehide'),true);
    assertDisk(await disk(page),candidate,'installed candidate during suspension');
    await page.evaluate(() => window.entryFault.release());
    await waitActive(page);
    assert.equal(await lifecycle(page,'pageshow'),false);
    assertDisk(await disk(page),candidate,'installed candidate after resume');
    assert.deepEqual(await readBackups(page),backups);
    await page.reload();
    await continueFromTitle(page,candidate);
  });
});
