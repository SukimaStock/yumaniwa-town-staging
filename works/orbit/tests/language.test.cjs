'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const source = fs.readFileSync(path.join(__dirname, '../orbit-text.js'), 'utf8');
const packs = { en: require('../text/en.json'), ja: require('../text/ja.json') };

function boot({ standalone = false, query = '', saved = 'en' } = {}) {
  const address = new URL('https://example.org/works/orbit/' + query);
  const replacements = [];
  const window = {
    location: Object.freeze({ href: address.href, search: address.search }),
    history: { state: { id: 7 }, replaceState: (state, _, url) => replacements.push([state, url.href]) },
    localStorage: {
      getItem: () => saved,
      setItem(key, value) {
        assert.equal(key, 'sukimastock.orbit.lang');
        saved = value;
      },
    },
  };
  window.top = standalone ? window : {};
  const document = { baseURI: address.href, documentElement: { lang: 'ja' } };
  const context = {
    window, document, URL, URLSearchParams, console: { warn() {} },
    fetch: async url => ({ ok: true, json: async () => packs[path.basename(url.pathname, '.json')] }),
  };
  vm.runInNewContext(source, context);
  return { context, document, text: window.OrbitText, saved: () => saved, replacements };
}

for (const initial of ['ja', 'en']) {
  test('town entry overrides standalone preference only for this visit from ' + initial, async () => {
    const next = initial === 'ja' ? 'en' : 'ja';
    const g = boot({ saved: next });
    await g.text.load(initial);
    assert.equal(g.saved(), next);
    assert.equal(g.text.locale, initial);
    await g.text.setLocale(next);
    assert.equal(g.document.documentElement.lang, next);
    assert.equal(g.text.t('title.newOrbit'), packs[next].title.newOrbit);
    assert.equal(g.text.get('eve.phase'), packs[next].eve.phase);
    assert.deepEqual(g.replacements, []);
    await g.text.setLocale(initial);
    assert.equal(g.saved(), initial);
    assert.equal(g.text.get('credits.lines'), packs[initial].credits.lines);
  });
}

test('standalone honors saved language and replaces only an explicit query', async () => {
  const plain = boot({ standalone: true });
  await plain.text.load();
  assert.equal(plain.text.locale, 'en');
  await plain.text.setLocale('ja');
  assert.equal(plain.saved(), 'ja');
  assert.deepEqual(plain.replacements, []);
  const link = boot({ standalone: true, query: '?lang=ja&x=1#title' });
  await link.text.load();
  assert.equal(link.text.locale, 'ja');
  await link.text.setLocale('en');
  assert.deepEqual(link.replacements, [[{ id: 7 }, 'https://example.org/works/orbit/?lang=en&x=1#title']]);
});

test('failed pack preserves the displayed language and preference, blocked storage still allows a switch', async () => {
  const g = boot();
  await g.text.load();
  const fetch = g.context.fetch;
  g.context.fetch = async () => ({ ok: false, status: 404 });
  await g.text.setLocale('ja');
  assert.equal(g.text.locale, 'en');
  assert.equal(g.saved(), 'en');
  g.context.fetch = fetch;
  g.context.window.localStorage.setItem = () => { throw new Error('quota'); };
  await g.text.setLocale('ja');
  assert.equal(g.text.locale, 'ja');
  assert.equal(g.saved(), 'en');
});

test('selecting the active language again cancels a delayed request', async () => {
  const g = boot();
  await g.text.load();
  const pending = g.text.setLocale('ja');
  await g.text.setLocale('en');
  await pending;
  assert.equal(g.text.locale, 'en');
  assert.equal(g.saved(), 'en');
});

test('the five existing RESTORE definitions and their response hints follow title changes', async () => {
  const g = boot();
  await g.text.load('ja');
  const noop = () => {};
  const nodes = {};
  const node = id => nodes[id] ??= {
    classList: { add: noop, toggle: noop, remove: noop }, style: {},
    addEventListener: noop, setAttribute: noop, getContext: () => ({ setTransform: noop }),
  };
  node('ritualHost').attachShadow = () => ({
    appendChild: noop, getElementById: node, querySelector: node,
  });
  Object.assign(g.document, { createElement: node, getElementById: node, addEventListener: noop });
  Object.assign(g.context, { innerWidth: 390, innerHeight: 844, performance, requestAnimationFrame: noop });
  g.context.window.addEventListener = noop;
  const ritual = fs.readFileSync(path.join(__dirname, '../restore-ritual-inline.js'), 'utf8');
  vm.runInNewContext(ritual.replace('function getDef(){', 'window.definition = getDef; function getDef(){'), g.context);
  const { OrbitRitual, definition } = g.context.window;
  for (const lang of ['en', 'ja']) {
    await g.text.setLocale(lang);
    for (const name of ['wake', 'link', 'memory', 'resonance', 'rebirth']) {
      assert.equal(OrbitRitual.start(name), true);
      const pack = packs[lang].ritual;
      assert.equal(definition().instruction, pack[name].instruction);
      assert.equal(definition().response, pack[name].response);
      assert.equal(node('.responseHint').textContent, pack.responseHint);
      OrbitRitual.close();
    }
  }
});
