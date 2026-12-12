import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const script = html.match(/<script id="ambertime-analytics">([\s\S]*?)<\/script>/)[1];
function run({ staging = false, embedded = false, search = '', origin = 'https://sukimastock.github.io', blocked = false } = {}) {
  const sent = [], logs = [], scripts = [];
  const window = { plausible: (...args) => { if (blocked) throw Error('blocked'); sent.push(args[0]); } };
  window.parent = embedded ? { trackYumaniwaEvent: (event, props) => { if (blocked) throw Error('blocked'); assert.equal(props.work, 'ambertime'); sent.push(event); } } : window;
  const context = vm.createContext({ window, location: { origin, pathname: `/yumaniwa-town${staging ? '-staging' : ''}/works/ambertime/`, search }, URLSearchParams, console: { info: (_, event) => logs.push(event) }, document: { createElement: () => ({}), head: { appendChild: el => scripts.push(el) } } });
  vm.runInContext(script, context);
  return { api: window.AmberTimeAnalytics, sent, logs, scripts, context };
}
const state = (...operations) => ({ operations: operations.map(op => typeof op === 'string' ? { key: op } : op) });
test('standalone production opens once and starts only when explicitly notified', () => {
  const x = run(); assert.deepEqual(x.sent, ['Work Open: ambertime']); assert.equal(x.scripts.length, 1);
  vm.runInContext(script, x.context); x.api.gameStart(); x.api.gameStart();
  assert.deepEqual(x.sent, ['Work Open: ambertime', 'Game Start: ambertime']); assert.equal(x.scripts.length, 1);
});
test('embedded production uses parent and never duplicates Work Open or pageview loader', () => {
  const x = run({ embedded: true }); assert.equal(x.scripts.length, 0); assert.deepEqual(x.sent, []);
  x.api.gameStart(); assert.deepEqual(x.sent, ['Game Start: ambertime']);
});
test('staging only logs; debug, preview, and nonproduction origins do not initialize', () => {
  for (const embedded of [false, true]) { const x = run({ staging: true, embedded }); x.api.gameStart(); assert.equal(x.scripts.length, 0); assert.deepEqual(x.sent, []); assert.ok(x.logs.includes('Game Start: ambertime')); }
  for (const opts of [{ search: '?debug=1' }, { search: '?preview=1' }, { origin: 'https://localhost' }]) { const x = run(opts); assert.equal(x.api, undefined); assert.deepEqual(x.sent, []); assert.equal(x.scripts.length, 0); }
});
test('first milestones use only newly committed operations and ignore historical milestones and returns', () => {
  const x = run({ embedded: true });
  const old = state('stop', 'bottle', { key: 'local-shelf', value: { count: -1 } }, { key: 'set-auto-supply', value: { enabled: false } });
  x.api.committed(old, old);
  x.api.committed(old, state(...old.operations, 'stop', 'bottle-branded', { key: 'local-shelf', value: { count: 2 } }, { key: 'set-auto-supply', value: { enabled: true } }, 'bottling-delegate', 'generation-handover'));
  assert.deepEqual(x.sent, ['AmberTime: First Delivery', 'AmberTime: First Delegation', 'AmberTime: Succession']);
  const y = run({ embedded: true }); y.api.committed(state(), state('stop', 'bottle-counted-branded', 'bottle-branded'));
  assert.deepEqual(y.sent, ['AmberTime: First Distillation', 'AmberTime: First Bottling']);
});
test('blocked analytics and malformed old state never throw', () => {
  for (const embedded of [false, true]) { const x = run({ embedded, blocked: true }); assert.doesNotThrow(() => x.api.gameStart()); assert.doesNotThrow(() => x.api.committed(null, state('stop'))); assert.doesNotThrow(() => x.api.committed(state(), state('stop'))); }
});
