import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';

const root = new URL('../v69/', import.meta.url);
const bundle = await readFile(new URL('game.js', root), 'utf8');
const boundary = 'var caskSlots = [null, null, null, null];';
assert.ok(bundle.includes(boundary));
const context = vm.createContext({ structuredClone, Event, console, setTimeout, clearTimeout,
  document: { documentElement: { dataset: {} }, dispatchEvent() {} } });
vm.runInContext('globalThis.window = globalThis; const amberTimePreviewCasesA = {}, amberTimePreviewCasesB = {};', context);
await vm.runInContext(bundle.replace(boundary, `
  globalThis.api = { D: partner_orders_exports, distillLiquidTint, glassColor2, drawDistillTools };
  return;
`), context);
const { D, distillLiquidTint, glassColor2, drawDistillTools } = context.api;

test('preview matches the stopped spirit at each sampled cut, including historical cut coordinates', () => {
  const families = new Set();
  for (const legacy of [false, true]) {
    for (const malt of ['plain', 'peat']) for (const ferment of ['short', 'long']) {
      for (const start of legacy ? [30, 52, 78] : [0, 32, 76]) {
        let game = D.selectFlavorCards(D.newMarketRulesDistillery(42), { malt, ferment });
        game = legacy ? D.startDistillation(game) : D.startRangeDistillation(game);
        while (game.still.distillation.progress < start) game = D.distillStep(game);
        assert.equal(distillLiquidTint(game, D.collectionState(game)), null);
        game = D.beginCollection(game);
        while (game.still.distillation.progress < 99) {
          game = D.distillStep(game);
          const collection = D.collectionState(game);
          const before = JSON.stringify(game);
          const tint = distillLiquidTint(game, collection);
          assert.equal(JSON.stringify(game), before, 'sampling leaves the model and operation log intact');
          if (!collection.canStop) assert.equal(tint, null);
          else {
            const stopped = D.stopDistillation(game);
            assert.deepEqual(tint, glassColor2(stopped.core.spirit.flavor.profile));
            assert.deepEqual(tint, distillLiquidTint(stopped, D.collectionState(stopped)));
            families.add(tint.family);
          }
        }
      }
    }
  }
  for (const family of ['fruit', 'grain', 'smoke', 'body']) assert.ok(families.has(family), family);
});

test('surface crest occupies one native row inside the glass and becomes level again', () => {
  function pixels(tilt, fill) {
    const out = new Map();
    const ctx = { fillRect(x, y, w, h) {
      for (let dx = 0; dx < w; dx++) for (let dy = 0; dy < h; dy++) out.set([x + dx, y + dy].join(','), this.fillStyle);
    } };
    drawDistillTools(ctx, { fill, liquidColor: 'spirit', liquidHighlight: 'surface' }, { glassX: 0, surfaceTilt: tilt });
    return out;
  }
  for (const fill of [0.01, 0.4, 0.8, 1]) {
    const level = pixels(0, fill);
    for (const tilt of [-1, 1]) {
      const crest = pixels(tilt, fill);
      const changed = [...crest].filter(([key, value]) => level.get(key) !== value);
      assert.equal(changed.length, 6);
      assert.equal(new Set(changed.map(([key]) => key.split(',')[0])).size, 3);
      const rows = changed.map(([key]) => Number(key.split(',')[1]));
      assert.equal(Math.max(...rows) - Math.min(...rows), 1);
    }
    assert.deepEqual(pixels(0, fill), level);
  }
  assert.deepEqual(pixels(1, 0), pixels(0, 0));
});
