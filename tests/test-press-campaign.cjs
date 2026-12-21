'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const read = f => fs.readFileSync(path.join(__dirname,'..','press',f),'utf8');
const js = read('press.js');
const block = js.slice(js.indexOf('(function carryPressCampaign()'));
test('press preserves plain town link and carries only five campaign keys', () => {
  assert.match(read('index.html'), /href="\.\.\/">町を歩く/);
  for (const base of ['https://yumaniwa.town/', 'https://sukimastock.github.io/yumaniwa-town-staging/']) {
    for (const search of ['', '?private=X&dev=1&utm_campaign=', '?utm_source=note&utm_medium=email&utm_campaign=launch&utm_content=冬%26街&utm_term=a%2Bb&utm_source=other&work=oden&private=X#hash']) {
      let href = '../';
      const document = {querySelector(s) {
        assert.equal(s,'.mast .out a[href="../"]');
        return {setAttribute(k,v){assert.equal(k,'href');href=v;}};
      }};
      vm.runInNewContext(block,{document,window:{location:new URL(base+'press/'+search)},URLSearchParams});
      assert.equal(new URL(href,base+'press/').href,base+(search.includes('note')?'?utm_source=note&utm_medium=email&utm_campaign=launch&utm_content=%E5%86%AC%26%E8%A1%97&utm_term=a%2Bb':''));
    }
  }
});
