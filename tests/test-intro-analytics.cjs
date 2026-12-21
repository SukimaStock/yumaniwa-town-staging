'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const root = require('node:path').resolve(__dirname, '..');
const {readWorks,readWorkSearchMeta} = require('../tools/release-validator.cjs');
const {buildPage} = require('../tools/generate-work-search-pages.cjs');
const meta = readWorkSearchMeta(root);
const tracker = require('node:fs').readFileSync(root+'/town-analytics.js','utf8').match(/PLAUSIBLE_SCRIPT = "([^"]+)"/)[1];

function probe(page, href, framed=false) {
  const loads=[], redirects=[];
  const location=Object.assign(new URL(href),{replace:dest=>redirects.push(new URL(dest,href))});
  const window={location};
  window.parent=framed ? {} : window;
  const document={addEventListener(){},createElement:tag=>{assert.equal(tag,'script');return {};},
    head:{appendChild:script=>loads.push(script.src)}};
  const scripts=[...page.matchAll(/<script>([\s\S]*?)<\/script>/g)];
  const run=s=>vm.runInNewContext(s[1],{window,location,document,URL,URLSearchParams});
  scripts.forEach(run);
  const first=loads.slice();
  scripts.filter(s=>s[1].includes('plausible.io')).forEach(run);
  assert.deepEqual(loads,first);
  return {loads,redirects};
}

for (const work of readWorks(root).filter(w=>w.status==='open' && meta[w.id])) {
  for (const lang of ['ja','en']) test(work.id+' '+lang+' measures only standalone live introductions',()=>{
    const render=env=>buildPage(work.id,work,meta[work.id],lang,env);
    const page=render('production');
    const path=(lang==='ja'?'/':'/en/')+'w/'+work.id+'/';
    const url='https://yumaniwa.town'+path;
    assert.equal(page.split(tracker).length,2);
    assert.ok(!render('staging').includes('plausible.io'));
    for (const suffix of ['', 'index.html','?utm_medium=social','?open=0'])
      assert.deepEqual(probe(page,url+suffix).loads,[tracker]);
    for(const other of ['https://sukimastock.github.io/yumaniwa-town'+path,
      'https://sukimastock.github.io/yumaniwa-town-staging'+path,'http://localhost'+path,
      'https://yumaniwa.town/works/'+work.id+'/','https://yumaniwa.town/w/unrelated/'])
      assert.deepEqual(probe(page,other).loads,[]);
    assert.deepEqual(probe(page,url,true).loads,[]);
    const direct=probe(page,url+'?open=1&utm_source=test#play');
    assert.deepEqual(direct.loads,[]);
    assert.deepEqual(direct.redirects.map(u=>u.href),
      ['https://yumaniwa.town/?work='+work.id+'&lang='+lang+'&utm_source=test#play']);
  });
}
