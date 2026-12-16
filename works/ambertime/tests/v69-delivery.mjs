import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {Script} from 'node:vm';

const root = new URL('../', import.meta.url);
const read = name => readFileSync(new URL(name, root), 'utf8');
const html = read('index.html');

// Keep the public URL and bytes paired. On a deliberate update change both
// (including the URL in the shipping entry), never just the expected digest.
const shipped = {
  './v69/game.js?rev=ambertime-analytics-20261211-window1': 'cd564be9d50bf2eadf1653e13a32f4df8e5d2c68876c1cd3ffdbb441977db029',
  './formal-storage.mjs?resume=2': '6a8d920c6acd2323ea9650d371f52c6c239d19f4e2b7060f2fcf31386fe3bf9d'
};
function verify(url, parent) {
  assert.ok(Object.hasOwn(shipped,url), 'Review new cache identity '+url);
  const source = readFileSync(new URL(url,parent),'utf8');
  assert.equal(createHash('sha256').update(source).digest('hex'),shipped[url],
    'Changed resource must receive a fresh cache key: '+url);
  return source;
}

export function checkDelivery(features, selectors) {
  const scripts = Array.from(html.matchAll(/<script\b[^>]*?\ssrc=["']([^"']+)["']/gi), m=>m[1]);
  assert.deepEqual(scripts,[Object.keys(shipped)[0]]);
  assert.doesNotMatch(html,/<link\b[^>]*rel=["'](?:stylesheet|modulepreload)["']/i);
  const bundle = verify(scripts[0],root);
  new Script(bundle);
  const imports = new Set(Array.from(bundle.matchAll(/\bimport\(\s*["']([^"']+)["']/g),m=>m[1]));
  assert.deepEqual(imports,new Set([Object.keys(shipped)[1],'./debug-fixtures.mjs']));
  const entry = new URL(scripts[0],root);
  verify(Object.keys(shipped)[1],entry);
  assert.match(readFileSync(new URL('./debug-fixtures.mjs',entry),'utf8'),/export const marketFixture/);
  assert.doesNotMatch(bundle,/new Worker\(|shop-app\.mjs\?v=/);
  for (const name of features) {
    assert.equal(bundle.split('function '+name+'(').length,2,'one linked implementation of '+name);
  }
  const css = Array.from(html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi),m=>m[1]).join('\n');
  for (const selector of selectors) assert.ok(css.includes(selector),'inline rule for '+selector);
}
