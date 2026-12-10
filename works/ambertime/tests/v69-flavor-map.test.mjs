import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {cutBrowser, disk, fill, fillDialog, snapshot} from './v69-cut-browser.mjs';
import {career} from './v69-staff-fixture.mjs';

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

async function chartCareer() {
  const session = await career();
  const {D, step} = session;
  session.fill();
  step(D.tickDistillery);
  step(D.startRangeDistillation);
  step(D.beginCollection);
  for (let i = 0; i < 12; i++) step(D.distillStep);
  const record = JSON.parse(session.record());
  record.elapsed = 12 * 100;
  return JSON.stringify(record);
}

// Assert the marker at the modeled point in the live bitmap. Compare the
// marker with the board and point colors rather than pinning the palette.
async function expectPaintedPoint(page, profile, axis = 'fruit') {
  await page.waitForFunction(({body, depth}) => {
    const chart = document.querySelector('#action-dialog[open] #flavor-plot');
    if (!chart?.clientWidth || !chart.height) return false;
    const x = 3 + Math.round((chart.width - 7) * body);
    const y = 3 + Math.round((chart.height - 7) * (1 - depth));
    const ctx = chart.getContext('2d');
    const at = (x, y) => Array.from(ctx.getImageData(x, y, 1, 1).data).join(',');
    const board = at(1, 1), point = at(x, y);
    return [2,3,4].some(radius => {
      const marker = at(x - radius, y);
      return marker !== board && marker !== point &&
        [at(x + radius, y), at(x, y - radius), at(x, y + radius)].every(pixel => pixel === marker);
    });
  }, {body:profile.body, depth:axis === 'fruit' ? profile.fruit : Math.max(profile.fruit, profile.grain, profile.smoke)});
}

async function expectFlavorMeters(dialog, profile) {
  await dialog.getByText('味わいの詳細',{exact:true}).tap();
  for (const [label, key] of [['果実','fruit'],['麦','grain'],['煙','smoke'],['厚み','body'],['シゲキ','rough'],['スパイス','spice']]) {
    const meter = dialog.getByRole('meter',{name:label,exact:true});
    await meter.waitFor();
    assert.equal(Number(await meter.getAttribute('aria-valuenow')), profile[key], label);
  }
}

cutBrowser('v69 flavor map paints the current saved spirit and keeps separate historical points in the live dialog', async open => {
  const page = await open(await chartCareer());
  const before = await snapshot(page);
  const [previous] = before.core.casks;
  assert.ok(previous);
  assert.equal(before.still.distillation.progress,12);
  if (await page.locator('body').getAttribute('data-room') !== 'distill') {
    await page.locator('#room-nav [data-room=distill]').tap();
    await page.locator('body[data-room=distill]').waitFor({state:'attached'});
  }
  const glass = page.locator('#distill-glass');
  await page.waitForFunction(() => !document.querySelector('#distill-glass').disabled);
  await glass.tap();
  await fillDialog(page);
  const finished = await snapshot(page), saved = await disk(page);
  const spirit = finished.core.spirit;
  assert.deepEqual(JSON.parse(saved.raw).game.core.spirit,spirit);
  assert.equal(finished.operations.length,before.operations.length+1);
  assert.equal(finished.operations.at(-1).key,'stop');

  const dialog = page.locator('#action-dialog[open]');
  assert.equal(await dialog.locator('.fill-volume').innerText(),'原酒 '+spirit.litres.toFixed(1)+' L');
  const currentProfile = spirit.flavor.spirit ?? spirit.flavor.profile;
  const priorProfile = previous.flavor.spirit;
  const chart = dialog.locator('#flavor-plot');
  const {width,height} = await chart.evaluate(({width,height}) => ({width,height}));
  for (const depth of [p => p.fruit, p => Math.max(p.fruit,p.grain,p.smoke)]) {
    const pixel = p => [Math.round((width - 7) * p.body),Math.round((height - 7) * (1 - depth(p)))];
    assert.notDeepEqual(pixel(priorProfile),pixel(currentProfile),'the two cuts must occupy different plot positions');
  }
  await expectPaintedPoint(page,currentProfile);

  const map = dialog.locator('[data-action=map-open]');
  await map.tap();
  await dialog.getByText('今回の仕込み',{exact:true}).waitFor();
  await expectPaintedPoint(page,currentProfile);
  await expectFlavorMeters(dialog,currentProfile);
  await dialog.locator('[data-action=map-axis][data-id=aroma]').tap();
  await expectPaintedPoint(page,currentProfile,'aroma');
  await dialog.locator('[data-action=map-prev]').tap();
  assert.equal(await dialog.getByText('今回の仕込み',{exact:true}).count(),0);
  await expectPaintedPoint(page,priorProfile,'aroma');
  assert.equal(Number(await dialog.getByRole('meter',{name:'厚み',exact:true}).getAttribute('aria-valuenow')),priorProfile.body);
  await dialog.locator('#flavor-plot').press('ArrowRight');
  await expectPaintedPoint(page,currentProfile,'aroma');
  assert.deepEqual(await disk(page),saved);
  await dialog.locator('[data-action=cancel]').tap();
  await fillDialog(page);
  await expectPaintedPoint(page,currentProfile);
  await fill(page);
  await page.locator('body[data-room=warehouse]').waitFor();
  await page.locator('#open-ledger').tap();
  await dialog.locator('[data-action=ledger-section][data-id=recipes]').tap();
  await map.tap();
  assert.equal(await dialog.getByText('今回の仕込み',{exact:true}).count(),0);
  await expectPaintedPoint(page,currentProfile);
  await dialog.locator('[data-action=map-prev]').tap();
  await expectPaintedPoint(page,priorProfile);
}, {engine:process.env.AMBER_FLAVOR_ENGINE ?? 'chromium'});
