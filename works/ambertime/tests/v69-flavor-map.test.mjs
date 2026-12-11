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
  const aroma = plot(rows, 2, 60);
  assert.equal(aroma.groups.size, 2);
  assert.deepEqual(Array.from(aroma.selected.indices), [1, 2]);
  assert.equal(aroma.selected.x, 80);
  assert.equal(aroma.selected.y, 30);
  assert.equal(plot(rows.slice(0, 1), 0, 60).selected.x, 3);
  const aromas = ['fruit', 'grain', 'smoke'].map(key => ({
    profile: {body: 0.4, fruit: 0.1, grain: 0.1, smoke: 0.1, [key]: 0.8}
  }));
  for (const height of [48, 60]) {
    const {selected} = plot(aromas, 0, height);
    assert.deepEqual(Array.from(selected.indices), [0, 1, 2]);
    assert.ok(Math.abs((selected.y - 3) / (height - 7) - 0.2) <= 0.5 / (height - 7));
  }
});

async function chartCareer() {
  const session = await career();
  const {D, step} = session;
  session.fill();
  step(D.tickDistillery);
  session.fill();
  step(D.tickDistillery);
  step(D.selectFlavorCards,{malt:'peat',ferment:'short'});
  step(D.startRangeDistillation);
  step(D.beginCollection);
  for (let i = 0; i < 12; i++) step(D.distillStep);
  const record = JSON.parse(session.record());
  record.elapsed = 12 * 100;
  return JSON.stringify(record);
}

// Assert the marker at the modeled point in the live bitmap. Compare the
// marker with the board and point colors rather than pinning the palette.
async function expectPaintedPoint(page, profile) {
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
  }, {body:profile.body, depth:Math.max(profile.fruit, profile.grain, profile.smoke)});
}

async function tapPoint(chart, profile) {
  const position = await chart.evaluate((node, {body, depth}) => ({
    x:(3.5 + Math.round((node.width - 7) * body)) * node.clientWidth / node.width,
    y:(3.5 + Math.round((node.height - 7) * (1 - depth))) * node.clientHeight / node.height
  }), {body:profile.body, depth:Math.max(profile.fruit, profile.grain, profile.smoke)});
  await chart.tap({position});
}

cutBrowser('v69 flavor map paints the current saved spirit and keeps separate historical points in the live dialog', async open => {
  const page = await open(await chartCareer());
  const before = await snapshot(page);
  const [previous, repeated] = before.core.casks;
  assert.deepEqual(previous.flavor.spirit, repeated.flavor.spirit);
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
  const phrase = dialog.locator('#fm-preview-phrase');
  assert.equal(await phrase.textContent(),'煙のかおりが豊か');
  assert.deepEqual(await phrase.locator('.fm-phrase-part').allTextContents(),['煙のかおりが','豊か']);
  const wrapped = await phrase.locator('.fm-phrase-part').evaluateAll(parts => parts.map(part => {
    const range = document.createRange();
    range.selectNodeContents(part);
    return [range.getClientRects().length, part.offsetTop];
  }));
  assert.deepEqual(wrapped.map(([lines]) => lines),[1,1]);
  assert.ok(wrapped[0][1] < wrapped[1][1]);
  assert.equal(await dialog.getByRole('button',{name:'味わいの地図',exact:true}).count(),1);
  assert.equal(await dialog.locator('.fm-preview-arrow').getAttribute('aria-hidden'),'true');
  assert.notEqual(await dialog.locator('.fm-preview-arrow').evaluate(arrow => getComputedStyle(arrow,'::before').boxShadow),'none');
  const currentProfile = spirit.flavor.spirit ?? spirit.flavor.profile;
  const priorProfile = previous.flavor.spirit;
  const chart = dialog.locator('#flavor-plot');
  const {width,height} = await chart.evaluate(({width,height}) => ({width,height}));
  const pixel = p => [Math.round((width - 7) * p.body),Math.round((height - 7) * (1 - Math.max(p.fruit,p.grain,p.smoke)))];
  assert.notDeepEqual(pixel(priorProfile),pixel(currentProfile),'the two cuts must occupy different plot positions');
  await expectPaintedPoint(page,currentProfile);

  const caskChoice = dialog.locator('[data-action=fill-select][data-id=bourbon]');
  await caskChoice.tap();
  const map = dialog.locator('[data-action=map-open]');
  await map.tap();
  await dialog.getByText('今回の仕込み',{exact:true}).waitFor();
  await expectPaintedPoint(page,currentProfile);
  assert.equal(await dialog.getByRole('meter').count(),0);
  assert.equal(await dialog.locator('[data-action=map-axis], .fm-info ~ details, #dialog-actions [data-action=cancel]').count(),0);
  assert.ok(await dialog.locator('[data-action=map-next]').isDisabled());
  await dialog.locator('[data-action=map-prev]').tap();
  assert.equal(await dialog.getByText('今回の仕込み',{exact:true}).count(),0);
  await expectPaintedPoint(page,priorProfile);
  assert.equal(await dialog.locator('.fm-position').innerText(),'同じ位置 2 / 2');
  await tapPoint(chart,priorProfile);
  assert.equal(await dialog.locator('.fm-position').innerText(),'同じ位置 1 / 2');
  assert.ok(await dialog.locator('[data-action=map-prev]').isDisabled());
  await chart.press('ArrowRight');
  await chart.press('ArrowRight');
  await expectPaintedPoint(page,currentProfile);
  assert.deepEqual(await disk(page),saved);
  await chart.press('Escape');
  await fillDialog(page);
  assert.equal(await caskChoice.getAttribute('aria-pressed'),'true');
  assert.equal(await map.evaluate(node => node === document.activeElement),true);
  await expectPaintedPoint(page,currentProfile);
  await fill(page);
  await page.locator('body[data-room=warehouse]').waitFor();
  await page.locator('#open-ledger').tap();
  await dialog.locator('[data-action=ledger-section][data-id=recipes]').tap();
  await map.tap();
  assert.equal(await dialog.getByText('今回の仕込み',{exact:true}).count(),0);
  await expectPaintedPoint(page,currentProfile);
  await tapPoint(chart,priorProfile);
  await expectPaintedPoint(page,priorProfile);
  await dialog.locator('#close-dialog').tap();
  assert.equal(await dialog.getAttribute('data-kind'),'ledger');
  await dialog.locator('[data-action=ledger-recipe-open]').first().tap();
  await dialog.getByText('原酒',{exact:true}).tap();
  assert.ok(await dialog.locator('.tasting-flavor').count() > 0);
  await dialog.locator('[data-action=ledger-source-compare]').tap();
  await dialog.locator('#ledger-compare-choice').waitFor();

  const recipeSession = await career();
  recipeSession.step(recipeSession.D.selectFlavorCards,{malt:'peat',ferment:'short'});
  recipeSession.fill();
  recipeSession.step(recipeSession.D.tickDistillery);
  recipeSession.step(recipeSession.D.selectFlavorCards,{malt:'plain',ferment:'short'});
  const reusePage = await open(recipeSession.record());
  const reuseDialog = reusePage.locator('#action-dialog[open]');
  await reusePage.locator('#open-ledger').tap();
  await reuseDialog.locator('[data-action=ledger-section][data-id=recipes]').tap();
  await reuseDialog.locator('[data-action=map-open]').tap();
  await reuseDialog.getByRole('button',{name:'この仕込みを参考にする'}).tap();
  await reusePage.locator('#action-dialog[open][data-kind=flavor-cards]').waitFor();
  const reused = await snapshot(reusePage);
  assert.equal(reused.labConnection.cards.malt,'peat');
  assert.equal(reused.still.phase,'ready');
  assert.equal(reused.core.spirit,null);
}, {engine:process.env.AMBER_FLAVOR_ENGINE ?? 'chromium'});
