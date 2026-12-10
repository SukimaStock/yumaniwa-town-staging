import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import {PARAMETERS} from '../parameters.mjs';
import {disk,resume,snapshot} from './v69-cut-browser.mjs';
import {career} from './v69-staff-fixture.mjs';

const mainKey = 'sukimastock.local-ambertime.main.v69';
const diagnostic = page => page.evaluate(() => amberPlacement.diagnostics());
const dialog = page => page.locator('#action-dialog[open]');
const rounding = value => Math.round(value*100)/100;
const faultCodes = {quota:DOMException.QUOTA_EXCEEDED_ERR,refuse:'Error',encode:'Error',conflict:'conflict'};

function observePostSaveEffects(source) {
  const anchor = 'if (debugEnabled) window.amberPlacement =';
  assert.equal(source.split(anchor).length,2);
  return source.replace(anchor,`if (debugEnabled) {
    const push = automaticNews.push, consume = marketUI.consume, reach = noteMapReach;
    const effect = name => window.economyEffects?.push({name,
      committed:window.economyPublication.some(event=>event.event==='commit'),operations:game.operations.length});
    automaticNews.push = function(...args) {
      effect('notice');
      return push.apply(this,args);
    };
    noteMapReach = function(...args) {
      effect('map');
      return reach.apply(this,args);
    };
    marketUI.consume = function(...args) {
      effect('market');
      return consume.apply(this,args);
    };
  }
  ${anchor}`);
}

async function setConflictConditions(context) {
  // A foreground tab that missed its broadcast reaches the native revision
  // check instead of learning about the competing write from the lifecycle.
  await context.addInitScript(() => {
    window.BroadcastChannel = undefined;
    Object.defineProperty(document,'hidden',{configurable:true,get:()=>false});
  });
}

export async function armEconomyFault(page, mode, {operation,value,nextMonth} = {}) {
  const previous = mode === 'refuse' ? (await disk(page)).raw : null;
  await page.evaluate(({mode,operation,value,nextMonth,previous,mainKey}) => {
    const trace = window.economyFault = [];
    function candidate(game) {
      const last = game?.operations?.at(-1);
      return game?.core && (!operation || last?.key === operation) &&
        (nextMonth === undefined || game.core.month === nextMonth) &&
        (!value || Object.entries(value).every(([key,expected]) => last?.value?.[key] === expected));
    }
    const objectStore = IDBObjectStore.prototype;
    function formal(store) {
      return store.name === 'records' && store.transaction.mode === 'readwrite' &&
        store.transaction.db.name === 'sukimastock.ambertime:' + location.pathname;
    }
    if (mode === 'encode') {
      const stringify = JSON.stringify;
      JSON.stringify = function(data,...args) {
        if (data?.version === 9 && candidate(data.game)) {
          JSON.stringify = stringify;
          trace.push({operation:data.game.operations.at(-1),month:data.game.core.month});
          throw Error('economy QA: formal encoding refused');
        }
        return stringify.call(this,data,...args);
      };
    } else if (mode === 'conflict') {
      const get = objectStore.get;
      objectStore.get = function(key) {
        const request = get.call(this,key);
        if (key === '@revision' && formal(this)) {
          objectStore.get = get;
          request.addEventListener('success',() => trace.push({revision:request.result}),{once:true});
        }
        return request;
      };
    } else {
      const put = objectStore.put;
      objectStore.put = function(raw,key) {
        if (key !== mainKey || !formal(this)) return put.call(this,raw,key);
        const {game} = JSON.parse(raw);
        if (!candidate(game)) return put.call(this,raw,key);
        objectStore.put = put;
        const attempt = {operation:game.operations.at(-1),month:game.core.month,aborted:false};
        trace.push(attempt);
        this.transaction.addEventListener('abort',() => {attempt.aborted = true;},{once:true});
        if (mode === 'quota') throw new DOMException('economy QA: formal write quota','QuotaExceededError');
        const request = put.call(this,previous,key);
        request.addEventListener('success',() => {attempt.wrotePrevious = true;},{once:true});
        return request;
      };
    }
  },{mode,operation,value,nextMonth,previous,mainKey});
}

export async function assertEconomyFault(page,mode) {
  await page.locator('#retry-save').waitFor();
  const state = await diagnostic(page);
  assert.equal(state.canSave,false);
  assert.equal(state.clockPending,false);
  assert.equal(state.lastSaveError.code,faultCodes[mode]);
  assert.equal(state.lastSaveError.phase,mode === 'encode' ? '保存検証' : '書込み・読戻し');
  if (mode === 'encode') assert.match(state.lastSaveError.message,/formal encoding refused/);
  if (mode === 'refuse') assert.match(state.lastSaveError.message,/書き込んだ記録が一致しません/);
  assert.equal(await page.locator('#save-status').textContent(),'未保存');
  assert.equal(await dialog(page).isVisible(),false);
  const trace = await page.evaluate(() => window.economyFault);
  assert.equal(trace.length,1,mode);
  if (mode === 'quota' || mode === 'refuse') assert.equal(trace[0].aborted,true);
  if (mode === 'refuse') assert.equal(trace[0].wrotePrevious,true);
  return trace[0];
}

async function makeFixture(path) {
  const c = await career();
  const caskId = c.fill();
  for (let month=0; month<14; month++) c.step(c.D.tickDistillery);
  if (path === 'market') c.step(c.D.bottleBranded,caskId,{name:'AmberTime'},8);
  return c.record();
}

async function dismissIntro(page) {
  const map = dialog(page).locator('[data-action="map-continue"]');
  if (await map.isVisible()) await map.tap();
  await dialog(page).waitFor({state:'hidden'});
}

async function draftGeneric(page, quantity) {
  await dismissIntro(page);
  const {core} = await snapshot(page);
  const cask = core.casks[0];
  assert.equal(cask.age,14);
  await page.locator(`#cask-rack [data-cask-id="${cask.id}"]`).tap();
  await dialog(page).locator('#open-bottle').tap();
  await dialog(page).locator('#brand-name').fill('Amber Archive');
  await dialog(page).locator('[data-action="brand-next"]').tap();
  await dialog(page).locator('#bottle-count').selectOption(String(quantity));
  const confirm = dialog(page).locator('[data-action="bottle"]');
  assert.equal(await confirm.isEnabled(),true);
  const expected = {key:'bottle-counted-branded',value:{count:quantity}};
  const check = async (before,after) => {
    const product = after.core.products.at(-1);
    assert.equal(after.core.cash,rounding(before.core.cash-quantity*PARAMETERS.bottlingCost));
    assert.equal(product.stock,quantity);
    assert.equal(product.sourceId,cask.id);
    assert.equal(after.core.products.length,before.core.products.length+1);
    assert.deepEqual(after.core.products.slice(0,-1),before.core.products);
    assert.ok(Math.abs(after.core.casks[0].litres-(cask.litres-quantity*PARAMETERS.bottleLitres))<1e-9);
    assert.equal(after.result.bottles,quantity);
    assert.equal(after.releases.length,before.releases.length+1);
    assert.equal(after.releases.at(-1).productId,product.id);
    assert.equal(after.brands.find(brand=>brand.id===after.releases.at(-1).brandId).name,'Amber Archive');
    await page.locator('body[data-room="sales"]').waitFor();
    await dialog(page).locator('[data-action="first-bottle-proceed"]').waitFor();
  };
  return {confirm,expected,check};
}

async function openMarket(page) {
  await dismissIntro(page);
  await page.locator('#room-nav [data-room="sales"]').tap();
  await page.locator('body[data-room="sales"] #market-board').waitFor();
}

async function draftMarket(page, quantity) {
  await openMarket(page);
  const {core} = await snapshot(page);
  const {id,stock} = core.products.find(product=>product.stock>0);
  const hand = page.locator(`[data-market-release="${id}"] .market-count`);
  assert.equal(await hand.textContent(),`${stock}本`);
  await page.locator(`[data-market-release="${id}"]`).tap();
  await page.locator(`[data-market-portion="${quantity}"]`).tap();
  const confirm = page.locator('[data-market-place="retail"]');
  assert.equal(await confirm.isEnabled(),true);
  const shelf = page.locator(`#market-stock-retail-${id} .market-count`);
  assert.equal(await shelf.count(),0);
  const expected = {key:'product-allocation',value:{productId:id,retail:quantity,shopCount:0}};
  const check = async (before,after) => {
    assert.deepEqual(after.core,before.core,'placing stock does not sell it or credit cash');
    assert.deepEqual(after.releases,before.releases.map(release=>
      release.productId === id ? {...release,listed:true} : release));
    assert.deepEqual(after.storeMarket,before.storeMarket);
    assert.deepEqual(after.shop.deliveries,before.shop.deliveries);
    assert.deepEqual(after.placement.retailByProduct,{
      ...before.placement.retailByProduct,[id]:quantity
    });
    await page.locator('#market-action-status').filter({hasText:`${quantity}本置きました。`}).waitFor({state:'attached'});
    assert.equal(await shelf.textContent(),`${quantity}本`);
    assert.equal(await hand.textContent(),`${stock-quantity}本`);
  };
  return {confirm,expected,check};
}

async function observePublication(page,path) {
  await page.evaluate(({mainKey,path}) => {
    const original = IDBObjectStore.prototype.put;
    const create = IDBDatabase.prototype.transaction;
    const formalWrites = new WeakSet();
    const baselineOps = amberPlacement.snapshot().operations.length;
    const trace = window.economyPublication = [];
    window.economyEffects = [];
    const seen = new Set();
    const add = (event,details = {}) => {
      if (!seen.has(event)) {
        seen.add(event);
        trace.push({event,...details});
      }
    };
    IDBDatabase.prototype.transaction = function(...args) {
      const transaction = create.apply(this,args);
      if (transaction.mode === 'readwrite') {
        transaction.addEventListener('complete',() => {
          if (!formalWrites.has(transaction)) return;
          add('commit',{
            operations:amberPlacement.snapshot().operations.length,
            cash:document.querySelector('#cash').textContent,
            room:document.body.dataset.room
          });
        },{once:true});
      }
      return transaction;
    };
    IDBObjectStore.prototype.put = function(raw,key) {
      const request = original.call(this,raw,key);
      if (key === mainKey && this.transaction.db.name === 'sukimastock.ambertime:' + location.pathname) {
        formalWrites.add(this.transaction);
        add('write');
      }
      return request;
    };
    new MutationObserver(() => {
      if (amberPlacement.snapshot()?.operations.length > baselineOps) add('published');
      if (path === 'generic') {
        if (document.body.dataset.room === 'sales') add('room');
        if (document.querySelector('[data-action="first-bottle-proceed"]')) add('completion');
      } else {
        if (document.querySelector('#market-board [data-market-stock^="retail:"]')) add('shelf');
        if (document.querySelector('#market-action-status').textContent.includes('本置きました。')) add('completion');
      }
    }).observe(document.body,{subtree:true,childList:true,attributes:true,characterData:true});
  },{mainKey,path});
}

function assertOperation(operation,expected) {
  assert.equal(operation.key,expected.key);
  for (const [key,value] of Object.entries(expected.value)) assert.equal(operation.value[key],value,key);
}

async function checkSuccess(page,path,before,previous,prepared) {
  const cash = await page.locator('#cash').textContent();
  await observePublication(page,path);
  await prepared.confirm.tap();
  await page.waitForFunction(count=>amberPlacement.snapshot().operations.length===count+1,before.operations.length);
  const after = await snapshot(page);
  await prepared.check(before,after);
  const record = await disk(page);
  const saved = JSON.parse(record.raw), former = JSON.parse(previous.raw);
  assert.equal(record.revision,previous.revision+1);
  assert.equal(saved.userPaused,former.userPaused);
  assert.equal(saved.elapsed,former.elapsed);
  assert.equal(saved.game.seed,former.game.seed);
  assert.deepEqual(saved.game.core,after.core);
  assert.deepEqual(saved.game.placement,after.placement);
  assert.deepEqual(saved.game.operations,after.operations);
  assert.deepEqual(after.operations.slice(0,-1),before.operations);
  assertOperation(after.operations.at(-1),prepared.expected);
  assert.equal(saved.historyRecord.operationCount,after.operations.length);
  if (path === 'generic') {
    assert.deepEqual(saved.historyRecord.events.slice(0,-1),former.historyRecord.events);
    const event = saved.historyRecord.events.at(-1);
    assert.equal(event.kind,'bottling');
    assert.equal(event.productId,after.result.productId);
    assert.equal(event.operationIndex,before.operations.length);
  } else {
    assert.deepEqual(saved.historyRecord.events,former.historyRecord.events);
  }
  const trace = await page.evaluate(()=>window.economyPublication);
  assert.deepEqual(trace.map(event=>event.event),['write','commit','published',path==='generic'?'room':'shelf','completion']);
  assert.deepEqual(trace[1],{event:'commit',operations:before.operations.length,cash,room:path==='generic'?'warehouse':'sales'});
  const effects = path === 'generic' ? ['notice','map'] : ['notice','map','market'];
  const observedEffects = await page.evaluate(()=>window.economyEffects);
  assert.deepEqual([...new Set(observedEffects.map(effect=>effect.name))],effects);
  for (const effect of observedEffects) {
    assert.equal(effect.committed,true,effect.name);
    assert.equal(effect.operations,after.operations.length,effect.name);
  }
  assert.equal(await page.locator('#save-status').textContent(),'保存済み');
  return {after,record};
}

async function checkEconomyMode(open,newContext,input,path,mode) {
  const context = await newContext();
  try {
    if (mode === 'conflict') await setConflictConditions(context);
    const page = await open(input,{context,bundle:observePostSaveEffects});
    const prepare = path === 'generic' ? draftGeneric : draftMarket;
    const prepared = await prepare(page,5);
    const before = await snapshot(page), previous = await disk(page);
    const winner = mode === 'conflict' ? await open(input,{context,bundle:observePostSaveEffects}) : null;
    if (mode === 'ok') {
      const {after,record} = await checkSuccess(page,path,before,previous,prepared);
      await resume(page);
      assert.deepEqual(await snapshot(page),after);
      assert.deepEqual(await disk(page),record);
      return;
    }

    let expectedRecord = previous;
    let expectedGame = before;
    if (winner) {
      const draft = await prepare(winner,1);
      assert.deepEqual(await snapshot(winner),before,'the winner starts from the same model and history');
      const winnerBefore = await disk(winner);
      assert.equal(winnerBefore.raw,previous.raw);
      const winning = await checkSuccess(winner,path,before,winnerBefore,draft);
      expectedRecord = winning.record;
      expectedGame = winning.after;
    }

    await observePublication(page,path);
    const cashBefore = await page.locator('#cash').textContent();
    await armEconomyFault(page,mode,{operation:prepared.expected.key,value:prepared.expected.value});
    await prepared.confirm.tap();
    const fault = await assertEconomyFault(page,mode);
    if (winner) assert.equal(fault.revision,expectedRecord.revision);
    else assertOperation(fault.operation,prepared.expected);
    assert.deepEqual(await snapshot(page),before);
    assert.deepEqual(await disk(page),expectedRecord);
    assert.equal(await page.locator('#cash').textContent(),cashBefore);
    const events = await page.evaluate(()=>window.economyPublication.map(event=>event.event));
    assert.deepEqual(events,mode === 'refuse' ? ['write'] : []);
    assert.deepEqual(await page.evaluate(()=>window.economyEffects),[]);
    await resume(page);
    assert.deepEqual(await snapshot(page),expectedGame);
    assert.deepEqual(await disk(page),expectedRecord);
  } finally {
    await context.close();
  }
}

export async function verifyEconomyPublication(open,{newContext},{
  modes = ['ok','quota','conflict','refuse','encode'], paths = ['generic','market']
} = {}) {
  for (const path of paths) {
    const input = await makeFixture(path);
    for (const mode of modes) {
      try {
        await checkEconomyMode(open,newContext,input,path,mode);
      } catch (error) {
        throw new Error(`${path}/${mode}: ${error.message}`,{cause:error});
      }
    }
  }
}

async function legacyPlacementRecord() {
  const source = await readFile(new URL('../v69/game.js',import.meta.url),'utf8');
  const anchor = 'var caskSlots = [null, null, null, null];';
  assert.equal(source.split(anchor).length,2);
  const context = vm.createContext({structuredClone,Event,console,setTimeout,clearTimeout,
    document:{documentElement:{dataset:{}},dispatchEvent(){}}});
  vm.runInContext('globalThis.window=globalThis',context);
  // Build a valid v9 career using the retained historical placement rules.
  await vm.runInContext(source.replace(anchor,`{
    shopName = id => SHOPS4.find(s => s.id === id)?.name ?? id;
    let game = enableImmediateDepartment(enableRealityAging(newPlacementDistillery(27)));
    pendingRecall = initializeRecall(game);
    let historyRecord = initializeHistoryRecord(game);
    function step(action,...args) {
      const next = action(game,...args);
      historyRecord = advanceHistoryRecord(game,next,historyRecord);
      game = next;
    }
    step(D.startRangeDistillation);
    step(D.beginCollection);
    for (let n=0; n<65; n++) step(D.distillStep);
    step(D.stopDistillation);
    step(D.fillBarrel,'refill');
    for (let month=0; month<14; month++) step(D.tickDistillery);
    step(D.bottleBranded,game.core.casks[0].id,{name:'Amber Archive'},6);
    globalThis.record = serializeSession(game, {
      userPaused:true, elapsed:0, caskSlots:initializeCaskSlots(game),
      recentLedger:migrateRecentLedger(game,{replay:observer=>D.replayDistilleryOperations(game,observer)}),
      historyRecord, recallRecord:pendingRecall
    }, {serialize:D.serializeDistillery,restore:D.restoreDistillery,enabled:true,
      monthMs:PARALLEL_PARAMETERS2.monthMs,stepMs:PARALLEL_PARAMETERS2.distillStepMs});
    return;
  } ${anchor}`),context);
  assert.ok(context.record);
  return context.record;
}

async function draftPlacement(page,quantity) {
  await dismissIntro(page);
  const before = await snapshot(page);
  assert.equal(before.storeMarket,undefined);
  const product = before.core.products.find(p=>p.stock===6);
  await page.locator('#room-nav [data-room="sales"]').tap();
  await page.locator(`#product-shelf [data-product-id="${product.id}"]`).tap();
  await dialog(page).locator('[data-action="placement-portion"][data-id="1"]').tap();
  for (let n=0; n<quantity; n++) await dialog(page).locator('[data-action="placement-place"][data-id="retail"]').tap();
  assert.equal(await dialog(page).locator('#placement-retail').textContent(),`${quantity}本`);
  assert.equal(await dialog(page).locator('#placement-hand').textContent(),String(product.stock-quantity));
  const confirm = dialog(page).locator('[data-action="placement-confirm"]');
  assert.equal(await confirm.isEnabled(),true);
  return {confirm,productId:product.id,expected:{key:'product-allocation',value:{productId:product.id,retail:quantity,shopCount:0}}};
}

async function checkPlacementCommit(page,prepared,before,previous) {
  const quantity = prepared.expected.value.retail;
  await prepared.confirm.tap();
  await dialog(page).locator('#placement-receipt').filter({hasText:`${quantity}本`}).waitFor();
  const record = await disk(page), model = await snapshot(page);
  const saved = JSON.parse(record.raw);
  assert.equal(record.revision,previous.revision+1);
  assert.deepEqual(model.core,before.core);
  assert.deepEqual(model.operations.slice(0,-1),before.operations);
  assertOperation(model.operations.at(-1),prepared.expected);
  assert.equal(model.placement.retailByProduct[prepared.productId],quantity);
  assert.deepEqual(saved.game.placement,model.placement);
  assert.deepEqual(saved.game.operations,model.operations);
  assert.equal(saved.historyRecord.operationCount,model.operations.length);
  return {record,model};
}

export async function verifyPlacementRollback(open,{newContext}) {
  const input = await legacyPlacementRecord();
  for (const mode of ['quota','conflict','refuse','encode']) {
    const context = await newContext();
    try {
      if (mode === 'conflict') await setConflictConditions(context);
      const page = await open(input,{context});
      const prepared = await draftPlacement(page,2);
      const before = await snapshot(page), previous = await disk(page);
      const winner = mode === 'conflict' ? await open(input,{context}) : null;
      assert.equal(before.placement.retailByProduct[prepared.productId] ?? 0,0);
      let expectedRecord = previous, expectedModel = before;
      if (winner) {
        const winning = await draftPlacement(winner,1);
        const winnerBefore = await disk(winner);
        assert.equal(winnerBefore.raw,previous.raw);
        ({record:expectedRecord,model:expectedModel} = await checkPlacementCommit(winner,winning,before,winnerBefore));
      }
      await armEconomyFault(page,mode,{operation:prepared.expected.key,value:prepared.expected.value});
      await prepared.confirm.tap();
      const fault = await assertEconomyFault(page,mode);
      if (winner) assert.equal(fault.revision,expectedRecord.revision);
      else assertOperation(fault.operation,prepared.expected);
      assert.deepEqual(await snapshot(page),before);
      assert.deepEqual(await disk(page),expectedRecord);
      await resume(page);
      assert.deepEqual(await snapshot(page),expectedModel);
      assert.deepEqual(await disk(page),expectedRecord);
      if (mode === 'quota') {
        const retry = await draftPlacement(page,2);
        const {record,model} = await checkPlacementCommit(page,retry,before,await disk(page));
        await resume(page);
        assert.deepEqual(await snapshot(page),model);
        assert.deepEqual(await disk(page),record);
      }
    } catch (error) {
      throw new Error(`placement/${mode}: ${error.message}`,{cause:error});
    } finally {
      await context.close();
    }
  }
}
