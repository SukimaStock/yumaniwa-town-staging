'use strict';

const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {readWorks,readWorkSearchMeta} = require('../tools/release-validator.cjs');
const {buildPage} = require('../tools/generate-work-search-pages.cjs');
const {workIntro} = require('../tools/work-intro.cjs');

const root = path.join(__dirname,'..');
const works = readWorks(root);
const metadata = readWorkSearchMeta(root);
const ids = ['oden','ambertime','dotweather','by-the-way','pumpoko','orbit','diorama-calendar',
  'coffee-factory','rojiura-masala','steamclock','junkissa-dive','midnight-cola','yakitori-wars'];

for (const [i,id] of ids.entries()) {
  for (const lang of ['ja','en']) test(id+' '+lang+' uses its own B4 artwork and canonical copy', () => {
    const meta = metadata[id];
    const work = works.find(w => w.id === id);
    const html = buildPage(id,work,meta,lang,'staging');
    assert.ok(html.includes('No. '+String(i+1).padStart(3,'0')+'</span>'));
    assert.match(html, /<figure role="img" aria-label="[^"]+">/);
    assert.doesNotMatch(html, /class="note"|class="lab"|data-url=/);
    const body = html.match(/<p class="copy [^"]+">(.+?)<\/p>/)[1].replace(/<\/?span[^>]*>/g,'');
    assert.equal(body,meta[lang].body.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;'));
    const folder = path.join(root,lang==='ja'?'':'en','w',id);
    const files = Array.from(html.matchAll(/(?:src|href)="([^"]*assets\/work-intro\/b4\/[^"]+)"/g),m=>m[1]);
    assert.ok(files.length>=6);
    assert.ok(files.some(f=>f.includes('/'+id+'/icon.')));
    assert.ok(files.some(f=>f.endsWith('/intro.css')));
    for (const file of files) {
      const absolute = path.resolve(folder,file);
      const inside = path.relative(path.join(root,'assets/work-intro/b4'),absolute);
      assert.ok(!inside.includes('/') || inside.startsWith(id+'/'),inside);
      assert.ok(fs.statSync(absolute).size>0,absolute);
    }
  });
}
test('new and staging-only works retain the default search-page template', () => {
  for (const id of ['rainy-window','atodama','future-release']) assert.equal(workIntro({id}),null);
});
