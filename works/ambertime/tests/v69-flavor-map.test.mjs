import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const root = new URL('../v69/', import.meta.url);
const source = name => readFileSync(new URL(name, root), 'utf8');
const context = vm.createContext({structuredClone, Event, console, setTimeout, clearTimeout,
  document: {documentElement: {dataset: {}}, dispatchEvent() {}}});
vm.runInContext('globalThis.window = globalThis', context);
for (const file of ['preview-cases-a.js', 'preview-cases-b.js']) vm.runInContext(source(file), context);
const boundary = 'var caskSlots = [null, null, null, null];';
await vm.runInContext(source('game.js').replace(boundary, `
  globalThis.api = { D: partner_orders_exports, plot: flavorPlot, rows: flavorMapRows, current: flavorMapCurrent,
    fixture: name => readSession(({...amberTimePreviewCasesA, ...amberTimePreviewCasesB})[name],
      {enabled: true, restore: D.restoreDistillery, monthMs: PARALLEL_PARAMETERS2.monthMs,
        stepMs: PARALLEL_PARAMETERS2.distillStepMs}).game };
  return;
` + boundary), context);
const {D, rows, current, fixture} = context.api;

function collect(s, legacy = false) {
  s = legacy ? D.startDistillation(s) : D.startRangeDistillation(s);
  while (s.still.distillation.progress < 45) s = D.distillStep(s);
  s = D.beginCollection(s);
  assert.equal(current(s), null);
  while (s.still.distillation.progress < 65) s = D.distillStep(s);
  return D.stopDistillation(s);
}

test('manual pending spirit stays separate, even if a candidate checkpoint is abandoned', () => {
  const pending = collect(D.newConnectedDistillery(42));
  const now = current(pending);
  assert.equal(now.recipe.start, 45 / 99);
  const candidate = D.fillBarrel(pending, 'bourbon');
  const saved = D.serializeDistillery(candidate);
  assert.equal(rows(pending).length, 0);
  assert.equal(current(candidate), null);
  const reloaded = D.restoreDistillery(saved);
  assert.equal(rows(reloaded)[0].id, now.id);
  assert.deepEqual(rows(reloaded)[0].profile, now.profile);
  assert.equal(rows(reloaded)[0].type, 'bourbon');
  assert.equal(rows(reloaded), rows(reloaded));
  assert.equal(D.serializeDistillery(reloaded), saved);
  const again = D.fillBarrel(collect(D.tickDistillery(reloaded)), 'refill');
  const [a, b] = rows(again);
  assert.notEqual(a.id, b.id);
  assert.deepEqual(a.profile, b.profile);
  assert.equal(rows(D.newConnectedDistillery(42)).length, 0);
  assert.equal(rows(reloaded).length, 1);
});

test('legacy cuts retain their model range and staff fills do not become manual points', () => {
  const pending = collect(D.newConnectedDistillery(43), true);
  const original = current(pending);
  assert.equal(original.recipe.start, 15 / 69);
  assert.equal(original.recipe.end, 35 / 69);
  assert.equal(original.recipe.collectionVersion, undefined);
  let s = D.fillBarrel(pending, 'refill');
  s = D.hireStaff(D.tickDistillery(s));
  s = D.beginUsual(D.reserveStaff(s, s.core.casks[0].id));
  for (let i = 0; i < 100 && s.usual.reservation; i++) s = D.distillStep(s);
  assert.equal(s.core.casks.length, 2);
  assert.equal(rows(s).length, 1);
  assert.deepEqual(rows(s)[0].profile, original.profile);
  assert.notDeepEqual(s.core.casks[0].flavor.profile, original.profile);
});

test('v8 career includes earlier generations and manual batches outside the recent ledger', () => {
  const s = fixture('founding-third-review');
  const before = JSON.stringify(s);
  const points = rows(s);
  assert.equal(points.length, 16);
  assert.deepEqual(Array.from(points, p => p.id), Array.from(D.manualRecipeSources(s), p => p.batchId));
  assert.deepEqual([...new Set(points.map(p => p.generationId))], [1, 2]);
  assert.equal(JSON.stringify(s), before);
});

test('pruned profiles are recovered from normalized cuts only, never aged flavor or stop position', () => {
  for (const legacy of [false, true]) {
    const pending = collect(D.newConnectedDistillery(44), legacy);
    const filled = D.fillBarrel(pending, 'refill');
    const snapshot = D.tickDistillery(filled);
    // Exercise the same missing-original fallback as an archived cask.
    delete snapshot.core.casks[0].flavor.spirit;
    assert.deepEqual(rows(snapshot)[0].profile, current(pending).profile);
  }
  let old = D.startDistillation(D.newFreeAgingDistillery(45));
  for (let i = 0; i < 65; i++) old = D.distillStep(old);
  old = D.stopDistillation(old);
  assert.equal(current(old), null);
  assert.equal(rows(D.fillBarrel(old, 'bourbon')).length, 0);
});

test('plot uses fixed endpoints, pixel groups and aroma excluding body', () => {
  const rows = [0, 1, 0.999].map(body => ({profile: {body, fruit: 0, smoke: 0.5, grain: 0.1}}));
  const {plot} = context.api;
  const fruit = plot(rows, 'fruit', 2, 60);
  assert.equal(fruit.groups.size, 2);
  assert.deepEqual(Array.from(fruit.selected.indices), [1, 2]);
  assert.equal(fruit.selected.x, 80);
  assert.equal(fruit.selected.y, 56);
  assert.equal(plot(rows, 'aroma', 2, 60).selected.y, 30);
  assert.equal(plot(rows.slice(0, 1), 'fruit', 0, 60).selected.x, 3);
});
