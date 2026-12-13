const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function boot(values = new Map(), render = {}) {
  const storage = {
    get: (key, fallback) => values.has(key) ? structuredClone(values.get(key)) : fallback,
    set(key, value) { values.set(key, structuredClone(value)); return true; },
    info: () => ({ persistent: true }),
  };
  const ctx = {
    document: { addEventListener() {}, visibilityState: 'visible' },
    addEventListener() {}, removeEventListener() {},
    BEGAN: 'BEGAN', ENDED: 'ENDED', CANCELLED: 'CANCELLED', MOVING: 'MOVING',
    SSE: {
      theme: { color: () => ({r: 255, g: 255, b: 255}) },
      storage, analytics: { track() {} }, audio: { tone() {} },
      ui: { hit: ({ x, y }, r) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h },
    },
  };
  Object.assign(ctx, render);
  ctx.window = ctx;
  vm.createContext(ctx);
  for (const module of ['data', 'pixel', 'world', 'ui', 'moon', 'viewmode', 'scenery']) {
    const filename = path.join(__dirname, '..', 'dotweather-' + module + '.js');
    vm.runInContext(fs.readFileSync(filename, 'utf8'), ctx, { filename });
  }
  const ui = new ctx.DotWeatherUI();
  ui.refreshWeather = () => {};
  ui.enter({});
  return ui;
}

test('same-name locations regenerate their own skyline and recover it on return', () => {
  const { world } = boot();
  const first = { id: 'x', name: 'Newtown', seed: 123, timeOfDay: 'day' };
  world.setCity(first);
  const shape = JSON.stringify(world.nearBuildings);
  world.setCity({ ...first, id: 'y', seed: 789 });
  assert.equal(world.seed, 789);
  assert.notEqual(JSON.stringify(world.nearBuildings), shape);
  world.setCity(first);
  assert.equal(JSON.stringify(world.nearBuildings), shape);
});

test('cancel on a visible city arrow never starts or saves a transition', () => {
  const store = new Map();
  const ui = boot(store);
  for (const state of ['BEGAN', 'CANCELLED']) ui.touch({ state, x: 302, y: 598 }, {});
  assert.equal(ui.transition.phase, 'idle');
  assert.equal(ui.getCity().id, 'tokyo');
  assert.equal(store.get('cityState').activeId, 'tokyo');
});

test('a preview has no effect until confirmed, and cancel on SET discards it', () => {
  const store = new Map();
  const ui = boot(store);
  ui.startView('tokyo', 'menu');
  ui.preview.kind = 'wire';
  assert.equal(store.has('sceneryV1'), false);
  for (const state of ['BEGAN', 'CANCELLED']) ui.touch({ state, x: 250, y: 155 }, {});
  assert.ok(!ui.preview);
  assert.equal(ui.currentSceneryTitle(), 'CITY');
  assert.equal(store.has('sceneryV1'), false);
});

test('scenery follows city IDs across reload, reordering, reset and removal', () => {
  const store = new Map();
  const ui = boot(store);
  for (const [id, kind] of [['tokyo', 'field'], ['london', 'sea']]) {
    ui.startView(id, true);
    assert.equal(ui.preview.kind, 'city');
    ui.preview.kind = kind;
    ui.exitView(true);
  }
  assert.deepEqual(store.get('sceneryV1').byId, { tokyo: 'field', london: 'sea' });
  const saved = boot(store);
  saved.selectedCityId = 'tokyo';
  saved.moveSelectedCity(1);
  assert.equal(saved.getCity().id, 'tokyo');
  assert.equal(saved.currentSceneryTitle(), 'FIELDS');
  saved.startView('london', true);
  assert.equal(saved.preview.kind, 'sea');
  saved.preview.kind = 'city';
  saved.exitView(true);
  assert.deepEqual(store.get('sceneryV1').byId, { tokyo: 'field' });
  saved.selectedCityId = 'tokyo';
  saved.removeSelectedCity();
  assert.deepEqual(store.get('sceneryV1')?.byId ?? {}, {});
  assert.equal(saved.currentSceneryTitle(), 'CITY');
});

test('loading, failure and relative cache age remain distinct', () => {
  const ui = boot();
  ui.weatherStatus = 'loading';
  assert.equal(ui.getDisplayCity().description, 'UPDATING');
  ui.weatherStatus = 'error';
  assert.equal(ui.getDisplayCity().description, 'UNAVAILABLE');
  const city = ui.getCity();
  Object.assign(city, { dataSource: 'open-meteo', updatedAt: Date.now() - 42 * 60000 });
  assert.equal(ui.getDisplayCity().description, 'CACHED 42M AGO');
});

test('all illuminated lunar phases are connected, mirrored and nested on the native grid', () => {
  const cells = new Set();
  const canvas = {
    getTransform: () => ({ a: 1, d: 1, e: 0, f: 0 }),
    resetTransform() {},
    fillRect(x, y, w, h) {
      if (this.fillStyle !== 'rgb(224,224,224)') return;
      assert.equal(h, 2);
      for (let i = 0; i < w; i += 2) cells.add(((y / 2) * 32) + (x + i) / 2);
    },
  };
  const { world } = boot(new Map(), {
    withCanvasContext: draw => draw(canvas),
  });
  // The extension looks up the same engine theme as the app.
  const phases = ['new', 'waxing-crescent', 'first-quarter', 'waxing-gibbous',
    'full', 'waning-gibbous', 'last-quarter', 'waning-crescent'];
  const masks = phases.map(moonPhaseVisual => {
    cells.clear();
    world.drawMoon({ top: [0,0,0], bottom: [0,0,0], moonAlpha: 255 },
      { moonPhaseVisual }, { x: 18, y: 18 });
    return new Set(cells);
  });
  assert.deepEqual(masks.map(m => m.size), [0, 68, 152, 236, 285, 236, 152, 68]);
  for (const mask of masks.slice(1)) {
    const remaining = new Set(mask);
    const queue = [mask.values().next().value];
    while (queue.length) {
      const cell = queue.pop();
      if (remaining.delete(cell)) queue.push(cell - 1, cell + 1, cell - 32, cell + 32);
    }
    assert.equal(remaining.size, 0);
  }
  for (let i = 1; i <= 3; i++) {
    for (const cell of masks[i]) {
      assert.ok(masks[i + 1].has(cell));
      assert.ok(masks[8 - i].has(cell + 18 - 2 * (cell % 32)));
    }
  }
});
