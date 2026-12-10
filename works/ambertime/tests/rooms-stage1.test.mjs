import test from 'node:test';
import assert from 'node:assert/strict';
import * as D from '../partner-orders.mjs';
import {career} from './v69-staff-fixture.mjs';
import {checkRecovery,cutBrowser,disk,fillDialog,resume,snapshot} from './v69-cut-browser.mjs';

const engine = process.env.AMBER_FILL_ENGINE ?? 'chromium';
const formalKey = 'sukimastock.local-ambertime.main.v69';
const fillAction = (page, action, type) =>
  page.locator(`#action-dialog[open][data-kind=fill] [data-action="${action}"]${type ? `[data-id="${type}"]` : ''}`);
const firstFillNotice = page => page.locator('#automatic-news').filter({hasText:'初めてのたる詰めが終わった。'});
const mapReveal = page => page.evaluate(() => Object.entries(localStorage)
  .filter(([name]) => name.endsWith('.map-reveal.v1')));

function collectSpirit(c) {
  const {D,step} = c;
  step(D.startRangeDistillation);
  step(D.beginCollection);
  for (let i=0; i<65; i++) step(D.distillStep);
  step(D.stopDistillation);
  assert.equal(c.game.still.phase,'filling');
}

async function fillingCareer() {
  const c = await career();
  collectSpirit(c);
  return c;
}

async function selectBarrel(page,type) {
  const choice = fillAction(page,'fill-select',type);
  await choice.tap();
  assert.equal(await choice.getAttribute('aria-pressed'),'true');
  assert.equal(await fillAction(page,'fill',type).isEnabled(),true);
}

// A native read-only transaction sees the previous record and keeps the
// app's queued write locked until the test releases it. Nothing simulates
// successful persistence or intercepts the application's candidate builder.
async function holdCommittedRecord(page) {
  return page.evaluate(key => new Promise((resolve,reject) => {
    const name = 'sukimastock.ambertime:' + location.pathname;
    const open = indexedDB.open(name);
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction('records','readonly');
      const store = tx.objectStore('records');
      const raw = store.get(key), revision = store.get('@revision');
      const create = IDBDatabase.prototype.transaction;
      const gate = window.amberFillGate = {
        released:false, writerRequested:false,
        release() {
          this.released = true;
          IDBDatabase.prototype.transaction = create;
        }
      };
      tx.onabort = () => reject(tx.error);
      tx.oncomplete = () => db.close();
      IDBDatabase.prototype.transaction = function(names,mode,...options) {
        const writer = create.call(this,names,mode,...options);
        if (this.name === name && mode === 'readwrite' && writer.objectStoreNames.contains('records')) {
          gate.writerRequested = true;
        }
        return writer;
      };
      const keepReadOpen = () => {
        if (!gate.released) store.get('@revision').onsuccess = keepReadOpen;
      };
      revision.onsuccess = () => {
        keepReadOpen();
        resolve({raw:raw.result,revision:revision.result});
      };
    };
  }),formalKey);
}

async function assertSettledFill(page,previous,before,type,charge) {
  await page.locator('body[data-room=warehouse]').waitFor();
  await page.locator('#action-dialog[open][data-kind=fill]').waitFor({state:'hidden'});
  const record = await disk(page);
  const saved = JSON.parse(record.raw), old = JSON.parse(previous.raw);
  const after = await snapshot(page), added = after.core.casks.at(-1);
  assert.equal(record.revision,previous.revision+1);
  assert.equal(saved.version,9);
  assert.equal(saved.userPaused,old.userPaused);
  assert.equal(saved.elapsed,old.elapsed);
  assert.equal(before.core.cash-after.core.cash,charge);
  assert.equal(after.core.spirit,null);
  assert.equal(after.core.casks.length,before.core.casks.length+1);
  assert.deepEqual(after.core.casks.slice(0,-1),before.core.casks);
  assert.deepEqual(after.core.products,before.core.products);
  assert.equal(added.type,type);
  assert.equal(added.age,0);
  assert.equal(added.litres,before.core.spirit.litres);
  assert.equal(added.initialLitres,before.core.spirit.litres);
  assert.equal(added.batchId,before.core.spirit.id);
  assert.deepEqual(after.operations,[...before.operations,{key:'fill',value:type}]);
  assert.equal(after.staffExperience.manualFills,before.staffExperience.manualFills+1);
  const slots = old.caskSlots.slice();
  const firstFree = slots.indexOf(null);
  assert.ok(firstFree >= 0);
  slots[firstFree] = added.id;
  assert.deepEqual(saved.caskSlots,slots);
  const chosen = page.locator(`#cask-rack [data-cask-id="${added.id}"]`);
  assert.equal(await chosen.getAttribute('aria-pressed'),'true');
  assert.match(await chosen.getAttribute('aria-label'),new RegExp(`${added.litres.toFixed(1).replace('.','\\.')} L`));
  assert.equal(await page.locator('#save-status').textContent(),'保存済み');
  if (!before.core.casks.length) await firstFillNotice(page).waitFor();
  return {after,record};
}

cutBrowser('integrated barrel commit saves the exact pre-existing model result before publishing it',async open => {
  for (const [type,charge] of [['bourbon',160],['refill',100]]) {
    const c = await fillingCareer();
    const page = await open(c.record());
    await fillDialog(page);
    const before = await snapshot(page), previous = await disk(page);
    const mapBefore = await mapReveal(page);
    c.step(c.D.fillBarrel,type);

    await selectBarrel(page,type);
    assert.equal(await fillAction(page,'fill-select',type).locator('.choice-price').textContent(),`£${charge}`);
    assert.deepEqual(await snapshot(page),before);
    assert.deepEqual(await disk(page),previous);

    await fillAction(page,'cancel').tap();
    await page.locator('#action-dialog[open][data-kind=fill]').waitFor({state:'hidden'});
    assert.deepEqual(await snapshot(page),before);
    assert.deepEqual(await disk(page),previous);
    await page.locator('#room-nav [data-room=distill]').tap();
    await fillDialog(page);
    await selectBarrel(page,type);
    const reopened = await disk(page);
    // Re-entering a room can persist the paused session again. Its contents
    // must still be identical to the record before choosing or cancelling.
    assert.equal(reopened.raw,previous.raw);

    assert.deepEqual(await holdCommittedRecord(page),reopened);
    try {
      await fillAction(page,'fill',type).tap();
      await page.waitForFunction(() => window.amberFillGate.writerRequested);
      assert.deepEqual(await snapshot(page),before,'pending IndexedDB commit cannot publish a new cask');
      assert.equal(await page.locator('body').getAttribute('data-room'),'distill');
      assert.equal(await fillAction(page,'fill-select',type).getAttribute('aria-pressed'),'true');
      assert.equal(await firstFillNotice(page).isVisible(),false);
    } finally {
      await page.evaluate(() => window.amberFillGate.release());
    }
    const {after,record} = await assertSettledFill(page,reopened,before,type,charge);
    assert.deepEqual(after,JSON.parse(JSON.stringify(c.game)));
    assert.deepEqual(JSON.parse(record.raw).game,JSON.parse(c.record()).game);
    assert.deepEqual(await mapReveal(page),mapBefore);
    await resume(page);
    assert.deepEqual(await disk(page),record);
    assert.deepEqual(await snapshot(page),after);
    await page.close();
  }

  // Two lawful fills and normal monthly costs leave enough money to start
  // the next batch. The dearer cask then fails the bottling reserve check.
  const c = await fillingCareer();
  c.step(c.D.fillBarrel,'bourbon');
  c.step(c.D.tickDistillery);
  collectSpirit(c);
  c.step(c.D.fillBarrel,'bourbon');
  for (let month=1; month<19; month++) c.step(c.D.tickDistillery);
  assert.equal(c.game.core.month,19);
  assert.equal(c.game.core.cash,668);
  assert.equal(c.D.canStart(c.game).ok,true);
  collectSpirit(c);
  const page = await open(c.record());
  await page.locator('#room-nav [data-room=distill]').tap();
  await fillDialog(page);
  const before = await snapshot(page), previous = await disk(page);
  assert.equal(before.core.cash,548);
  assert.equal(await fillAction(page,'fill-select','bourbon').isDisabled(),true);
  assert.equal(await fillAction(page,'fill-select','bourbon').getAttribute('aria-pressed'),'true');
  assert.equal(await fillAction(page,'fill','bourbon').isDisabled(),true);
  assert.match(await fillAction(page,'fill-select','bourbon').locator('..').locator('.fill-choice-reason').textContent(),/ビン詰め費用を残せるたる/);
  assert.deepEqual(await snapshot(page),before);
  assert.deepEqual(await disk(page),previous);
  await selectBarrel(page,'refill');
  const {after} = await assertSettledFillAfterTap(page,previous,before,'refill',100);
  assert.equal(after.core.cash,448);
},{engine});

async function armFillQuota(page) {
  await page.evaluate(key => {
    const proto = IDBObjectStore.prototype, put = proto.put;
    proto.put = function(value,name) {
      if (name === key && this.transaction.mode === 'readwrite' &&
          this.transaction.db.name === 'sukimastock.ambertime:' + location.pathname) {
        proto.put = put;
        window.amberRejectedFill = JSON.parse(value).game.operations.at(-1);
        throw new DOMException('Test formal fill quota','QuotaExceededError');
      }
      return put.call(this,value,name);
    };
  },formalKey);
}

async function assertRefusedFill(page,before,record,code,mapBefore) {
  await checkRecovery(page,code);
  assert.deepEqual(await snapshot(page),before);
  assert.ok(before.core.spirit,'the unfinished spirit is still available');
  assert.deepEqual(await disk(page),record);
  assert.equal(await page.locator('body').getAttribute('data-room'),'distill');
  assert.equal(await page.locator('#save-status').textContent(),'未保存');
  assert.equal(await page.locator('#recovery').isVisible(),true);
  assert.equal(await firstFillNotice(page).isVisible(),false);
  assert.deepEqual(await mapReveal(page),mapBefore);
  await fillAction(page,'fill').waitFor({state:'hidden'});
}

cutBrowser('quota leaves unfinished spirit, chosen cask and prior durable record unchanged',async open => {
  const c = await fillingCareer();
  const page = await open(c.record());
  await fillDialog(page);
  const before = await snapshot(page), previous = await disk(page);
  const mapBefore = await mapReveal(page);
  await selectBarrel(page,'bourbon');
  await armFillQuota(page);
  await fillAction(page,'fill','bourbon').tap();
  await assertRefusedFill(page,before,previous,DOMException.QUOTA_EXCEEDED_ERR,mapBefore);
  assert.deepEqual(await page.evaluate(() => window.amberRejectedFill),{key:'fill',value:'bourbon'});
  await resume(page);
  await fillDialog(page);
  await selectBarrel(page,'bourbon');
  const {after,record} = await assertSettledFillAfterTap(page,previous,before,'bourbon',160);
  await resume(page);
  assert.deepEqual(await snapshot(page),after);
  assert.deepEqual(await disk(page),record);
},{engine});

async function assertSettledFillAfterTap(page,previous,before,type,charge) {
  await fillAction(page,'fill',type).tap();
  return assertSettledFill(page,previous,before,type,charge);
}

cutBrowser('conflict leaves unfinished spirit, chosen cask and prior durable record unchanged',async (open,{newContext}) => {
  const c = await fillingCareer();
  const context = await newContext();
  // A missed cross-tab broadcast brings the stale tab to the durable
  // revision comparison even though the winning page has already saved.
  await context.addInitScript(() => { window.BroadcastChannel = undefined; });
  const stale = await open(c.record(),{context});
  const winner = await open(c.record(),{context});
  await fillDialog(stale);
  await fillDialog(winner);
  const before = await snapshot(stale), previous = await disk(stale);
  const mapBefore = await mapReveal(stale);
  assert.deepEqual(await disk(winner),previous);
  await selectBarrel(stale,'bourbon');
  await selectBarrel(winner,'refill');
  const {after,record} = await assertSettledFillAfterTap(winner,previous,before,'refill',100);
  assert.equal(await fillAction(stale,'fill-select','bourbon').getAttribute('aria-pressed'),'true');
  await fillAction(stale,'fill','bourbon').tap();
  await assertRefusedFill(stale,before,record,'conflict',mapBefore);
  await resume(stale);
  assert.deepEqual(await snapshot(stale),after);
  assert.deepEqual(await disk(stale),record);
  assert.deepEqual(await disk(winner),record);
  await context.close();
},{engine});

// Existing model-only coverage remains independent of browser availability.
const advance=(s,n)=>{for(let i=0;i<n;i++)s=D.distillStep(s);return s;},filling=D.stopDistillation(advance(D.beginCollection(D.startRangeDistillation(D.newMarketRulesDistillery(42))),42));
test('each exact cask eligibility preview is pure and the formal restore result is unchanged',()=>{const raw=D.serializeDistillery(filling);for(const type of['bourbon','refill'])D.fillBarrel(filling,type);assert.equal(D.serializeDistillery(filling),raw);assert.equal(D.serializeDistillery(D.restoreDistillery(raw)),raw);});
test('a lawful full warehouse prevents the next start; no unfinished spirit is fabricated for it',()=>{let s=D.newMarketRulesDistillery(42);for(let n=0;n<4;n++)s=D.tickDistillery(D.fillBarrel(D.stopDistillation(advance(D.beginCollection(D.startRangeDistillation(s)),12)),'refill'));assert.equal(s.core.casks.length,4);assert.equal(s.core.spirit,null);assert.equal(D.canStart(s).ok,false);assert.throws(()=>D.startRangeDistillation(s));assert.equal(D.serializeDistillery(D.restoreDistillery(D.serializeDistillery(s))),D.serializeDistillery(s));});
