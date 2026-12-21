'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname,'..');
test('staging pages opt out of indexing including implicit document heads', () => {
  const pages = require('node:child_process').execFileSync('git',['ls-files','-z','*.html'],{cwd:root,encoding:'utf8'}).split('\0').filter(f=>f && !/(^|\/)tests\/|\/official-license-[^/]+\.html$|^tools\/shinpo-(index-)?template\.html$/.test(f));
  assert.ok(pages.includes('works/by-the-way/index.html'));
  for(const f of pages){
    const head = fs.readFileSync(path.join(root,f),'utf8').split(/<\/head>|<body\b/i,1)[0];
    const tags = head.match(/<meta\b[^>]*>/gi) || [];
    assert.ok(tags.some(t=>/name=["']robots["']/i.test(t) && /content=["'][^"']*\bnoindex\b/i.test(t)), f);
  }
});
