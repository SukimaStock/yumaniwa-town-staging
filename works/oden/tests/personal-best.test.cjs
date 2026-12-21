'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
function section(from, to) {
  const start = html.indexOf(from);
  const end = html.indexOf(to, start);
  assert.ok(start >= 0 && end > start, from);
  return html.slice(start, end);
}

// Execute the work's storage, result and share handlers with isolated browser state.
const source = [
  section('const pendingBests=', 'function trackResult('),
  section('function releaseShareResult(', 'function drawRecordCard('),
  section('function prepareShareResult(', 'function toggleShareOptions('),
  section('function showBest(', 'function reset(options='),
].join('\n');
const key = 'oden.personalBest.staging.simmer';

function game(values = new Map(), environment = {}) {
  const writes = [], events = [], cards = [];
  const model = { mode: 'simmer', plates: 0 };
  const storage = {
    getItem(k) {
      if (this.denied) throw new Error('SecurityError');
      return values.get(k) ?? null;
    },
    setItem(k, value) {
      writes.push([k, value]);
      if (this.full) throw new Error('QuotaExceededError');
      values.set(k, value);
    },
  };
  const elements = {};
  const noop = () => {};
  function $(id) {
    return elements[id] ??= {
      hidden: true, style: { setProperty: noop }, focus: noop,
      setAttribute: noop, removeAttribute: noop,
    };
  }
  const context = vm.createContext({
    localStorage: storage, model, $, testSession: false, production: false, ...environment,
    fadeMusicAtEnd: noop, updateUI: noop, setStatus: noop, trackResult: e => events.push(e),
    URL, URLSearchParams, publicResultURL: () => 'https://example.invalid/',
    document: { createElement: () => ({ toBlob: noop }) },
    drawRecordCard: (_, score, updated) => cards.push([score, updated]),
  });
  vm.runInContext(source, context);
  return {
    storage, writes, events, cards, $, retry: context.retryBest, end: context.endGame,
    shareText: () => new URL($('shareToX').href).searchParams.get('text'),
    clear(score) {
      model.plates = score;
      context.recordClear(score);
    },
    restart(mode = 'simmer') {
      vm.runInContext('releaseShareResult(); newBest=false;', context);
      $('resultModal').hidden = true;
      Object.assign(model, { mode, plates: 0, over: false });
    },
  };
}

test('a successful clear persists before game over, ties and lower scores do not write', () => {
  const values = new Map();
  const g = game(values);
  g.clear(7);
  assert.equal(values.get(key), '7');
  g.end();
  assert.equal(g.$('resultBest').textContent, 'NEW BEST');
  assert.equal(g.$('bestNotice').hidden, true);
  for (const score of [2, 7]) {
    g.restart();
    g.clear(score);
    g.end();
    assert.equal(g.$('resultBest').textContent, 'BEST 7');
  }
  assert.deepEqual(g.writes, [[key, '7']]);
});

test('quota failure followed by the same score in a new game survives reload', () => {
  const values = new Map([[key, '9']]);
  const g = game(values);
  g.storage.full = true;
  g.clear(10);
  g.end();
  assert.equal(values.get(key), '9');
  assert.equal(g.$('bestNotice').hidden, false);
  assert.match(g.$('bestStatus').textContent, /10列.*未保存/);
  g.restart();
  g.storage.full = false;
  g.clear(10);
  g.end();
  assert.equal(values.get(key), '10');
  const reopened = game(values);
  reopened.end();
  assert.equal(reopened.$('resultBest').textContent, 'BEST 10');
});

test('failure after a successful clear suppresses result, share and analytics until retry', () => {
  const values = new Map();
  const g = game(values);
  g.clear(9);
  g.storage.full = true;
  g.clear(10);
  g.end();
  g.retry();
  assert.equal(values.get(key), '9');
  assert.equal(g.$('resultBest').textContent, '');
  assert.doesNotMatch(g.shareText(), /自己ベスト更新/);
  assert.deepEqual(g.cards, [[10, false]]);
  assert.deepEqual(g.events, ['ODEN: Game Over']);
  g.storage.full = false;
  g.retry();
  g.retry();
  assert.equal(values.get(key), '10');
  assert.equal(g.$('bestNotice').hidden, true);
  assert.equal(g.$('resultBest').textContent, 'NEW BEST');
  assert.match(g.shareText(), /10列\n自己ベスト更新/);
  assert.deepEqual(g.cards, [[10, false], [10, true]]);
  assert.deepEqual(g.events, ['ODEN: Game Over', 'ODEN: New Record']);
});

test('a failed read cannot lower 7 to 2 even if writes are allowed', () => {
  const values = new Map([[key, '7']]);
  const g = game(values);
  g.storage.denied = true;
  g.clear(2);
  g.end();
  g.retry();
  assert.equal(g.$('bestNotice').hidden, false);
  assert.equal(g.$('resultBest').textContent, '');
  g.storage.denied = false;
  g.retry();
  assert.deepEqual(g.writes, []);
  assert.equal(values.get(key), '7');
  assert.equal(g.$('resultBest').textContent, 'BEST 7');
  assert.deepEqual(g.cards, [[2, false]]);
});

test('retry respects a higher score saved elsewhere', () => {
  const values = new Map([[key, '9']]);
  const g = game(values);
  g.storage.full = true;
  g.clear(10);
  g.end();
  values.set(key, '15');
  g.storage.full = false;
  g.retry();
  assert.equal(values.get(key), '15');
  assert.equal(g.$('resultBest').textContent, 'BEST 15');
  assert.deepEqual(g.events, ['ODEN: Game Over']);
  assert.equal(g.writes.length, 1);
});

test('keep the highest pending score across games without crediting it to a lower run or another mode', () => {
  const values = new Map();
  const g = game(values);
  g.storage.full = true;
  g.clear(10);
  g.clear(12);
  g.end();
  g.restart('instant');
  g.storage.full = false;
  g.clear(3);
  g.end();
  assert.equal(values.get('oden.personalBest.staging.instant'), '3');
  assert.equal(values.has(key), false);
  g.restart();
  g.clear(4);
  g.end();
  assert.equal(values.get(key), '12');
  assert.equal(g.$('resultBest').textContent, 'BEST 12');
  assert.deepEqual(g.cards.at(-1), [4, false]);
});

test('an unknown record stays intact and a read-only retry at zero never writes', () => {
  const values = new Map([[key, 'unrecognized']]);
  const g = game(values);
  g.clear(4);
  g.end();
  g.retry();
  assert.equal(values.get(key), 'unrecognized');
  assert.deepEqual(g.writes, []);
  const reopened = game(values);
  reopened.end();
  assert.equal(reopened.$('bestNotice').hidden, false);
  values.set(key, '7');
  reopened.retry();
  assert.equal(reopened.$('resultBest').textContent, 'BEST 7');
  assert.deepEqual(reopened.writes, []);
});

test('environment namespaces are preserved, including QA on a production host', () => {
  const values = new Map();
  game(values, { production: true }).clear(5);
  game(values, { production: true, testSession: true }).clear(3);
  game(values).clear(4);
  assert.deepEqual([...values], [
    ['oden.personalBest.production.simmer', '5'],
    ['oden.personalBest.test.simmer', '3'],
    [key, '4'],
  ]);
});
