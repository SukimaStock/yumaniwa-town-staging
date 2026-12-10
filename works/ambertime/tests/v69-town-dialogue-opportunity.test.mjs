import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const root = new URL('../v69/', import.meta.url);
const source = readFileSync(new URL('game.js', root), 'utf8');
const context = vm.createContext({console, structuredClone, Event, setTimeout, clearTimeout,
  document:{documentElement:{dataset:{}}, dispatchEvent(){}}});
vm.runInContext('globalThis.window = globalThis;', context);
for (const name of ['preview-cases-a.js', 'preview-cases-b.js'])
  vm.runInContext(readFileSync(new URL(name, root), 'utf8'), context);
const anchor = 'var caskSlots = [null, null, null, null];';
assert.ok(source.includes(anchor));
vm.runInContext(source.replace(anchor, `
  globalThis.api = {dialogueCandidates, shopDialogueHistory, townDialogueChoice, shopDialogueStillRelevant, dailyEventForMonth,
    read(name) {return readSession(amberTimePreviewCasesA[name] ?? amberTimePreviewCasesB[name],
      {enabled:true, restore:D.restoreDistillery, monthMs:PARALLEL_PARAMETERS2.monthMs, stepMs:PARALLEL_PARAMETERS2.distillStepMs});}};
  return;
`), context);
const api = context.api;

function runtimeFixture() {
  let state = structuredClone(api.read('founding-overseas-sale').game);
  const release = state.releases.at(-1);
  state.shop.deliveries.push({shopId:'town-liquor', count:1, month:state.core.month,
    releaseId:release.id, productId:release.productId, brandId:release.brandId});
  state.core.month += 30;
  return state;
}

test('a distant shelf keeps the committed opportunity and can select an existing truthful greeting', () => {
  const state = runtimeFixture(), month = state.core.month;
  const entry = {id:'shop-dialogue-test',month,shopId:'department',key:'gift',kind:'daily'};
  const shown = new Map();
  const chosen = api.townDialogueChoice(state,entry,shown,-Infinity,null);
  assert.equal(chosen.id,entry.id);
  assert.equal(chosen.month,month);
  assert.equal(chosen.key,'gap');
  assert.ok(['town-liquor','supermarket'].includes(chosen.shopId));
  assert.ok(api.shopDialogueStillRelevant(state,chosen));
  const late = structuredClone(state);
  late.core.month++;
  assert.ok(api.shopDialogueStillRelevant(late,chosen));
  const renewed = structuredClone(late);
  const previousSale = renewed.shop.deliveries.find(s => (s.shopId ?? 'town-liquor') === chosen.shopId);
  renewed.shop.deliveries.push({...previousSale, month:late.core.month});
  assert.equal(api.shopDialogueStillRelevant(renewed,chosen), false);
  late.core.month++;
  assert.equal(api.shopDialogueStillRelevant(late,chosen),false);
  shown.set(chosen.shopId+':'+chosen.key,month-7);
  const next = api.townDialogueChoice(state,entry,shown,month-5,chosen.shopId);
  assert.ok(!next || next.shopId !== chosen.shopId || next.key !== chosen.key);
  assert.notEqual(next?.kind,'memory');
});

test('a memory offered in a distant shelf retains the original release, product and brand receipt', () => {
  const state = runtimeFixture(), month = state.core.month;
  const entry = {id:'shop-dialogue-test',month,shopId:'department',key:'gift',kind:'daily'};
  const shown = new Map([['town-liquor:gap',month-1],['supermarket:gap',month-1]]);
  const chosen = api.townDialogueChoice(state,entry,shown,-Infinity,null);
  assert.equal(chosen.kind,'memory');
  assert.ok(state.shop.deliveries.some(row => (row.shopId ?? 'town-liquor') === chosen.shopId &&
    row.releaseId === chosen.releaseId && row.productId === chosen.productId && row.brandId === chosen.brandId));
  assert.ok(api.shopDialogueStillRelevant(state,chosen));
  const lostReceipt = structuredClone(state);
  lostReceipt.shop.deliveries = lostReceipt.shop.deliveries.filter(row => row.releaseId !== chosen.releaseId);
  assert.equal(api.shopDialogueStillRelevant(lostReceipt,chosen),false);
});
