'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const tool=require('../tools/shinpo-migrate.cjs');
const {buildPage}=require('../tools/generate-work-search-pages.cjs');
const {readWorks,readWorkSearchMeta}=require('../tools/release-validator.cjs');
const base='https://yumaniwa.town/';
const catalog=tool.articleCatalog();
const pages=tool.outputs({env:'production','published-articles':catalog.map(a=>a.id).join(',')});
const tags=new URLSearchParams({utm_source:'note',utm_medium:'social',utm_campaign:'冬 & 町',utm_content:'A',utm_term:'雪'});
const query='?'+tags+'&utm_source=duplicate&private=secret&dev=1&work=wrong&lang=en';
function visit(html,url,links,frame=false) {
  const loads=[],handlers=[];
  const window={location:new URL(url)};
  window.parent=frame?{}:window;
  const anchors=links.map(href=>({href,getAttribute(){return this.href;},setAttribute(k,v){this[k]=v;}}));
  const document={head:{appendChild:s=>loads.push(s.src)},createElement:()=>({}),
    addEventListener:(n,f)=>handlers.push(f),querySelectorAll:()=>anchors};
  for(const [,code] of html.matchAll(/<script>([\s\S]*?)<\/script>/g))
    vm.runInNewContext(code,{window,document,URL,URLSearchParams});
  handlers.forEach(f=>f());
  return {loads,links:anchors.map(a=>a.href)};
}
function expected(href,url) {
  const target=new URL(href,url);
  for(const [k,v] of tags) if(!target.searchParams.has(k))target.searchParams.set(k,v);
  return target.href;
}
const src=require('node:fs').readFileSync(require('node:path').join(__dirname,'../town-analytics.js'),'utf8').match(/PLAUSIBLE_SCRIPT = "([^"]+)"/)[1];
for(const [file,page] of pages)test(file+' standalone and embedded attribution',()=>{
  const url=base+file.replace('index.html','');
  const keep=['#toc','https://note.com/example','//other.example/w/oden/','/assets/img.png','mailto:a@example.com','/works/oden/','/shinpo/board.html'];
  const local=['/?place=shinpo_board','/w/orbit/','/en/w/oden/?utm_content=old#anchor','/shinpo/','/shinpo/coffee-factory/'];
  const links=[...keep,...local];
  const result=visit(page,url+query,links);
  assert.deepEqual(result.loads,[src]);
  assert.deepEqual(result.links,[...keep,...local.map(h=>expected(h,url))]);
  assert.deepEqual(visit(page,url+'?utm_source=&dev=1',links).links,links);
  for(const [u,frame] of [[url,true],['https://sukimastock.github.io/yumaniwa-town/'+file,false],['https://sukimastock.github.io/yumaniwa-town-staging/'+file,false]])
    assert.deepEqual(visit(page,u+query,links,frame),{links,loads:[]});
});
test('both languages retain tags through actual article links',()=>{
  const meta=readWorkSearchMeta(require('node:path').resolve(__dirname,'..'));
  let count=0;
  for(const work of readWorks(require('node:path').resolve(__dirname,'..')).filter(w=>w.status==='open'&&meta[w.id]))
    for(const lang of ['ja','en']){
      const html=buildPage(work.id,work,meta[work.id],lang,'production',catalog);
      const url=base+(lang==='ja'?'':'en/')+'w/'+work.id+'/';
      const links=Array.from(html.matchAll(/<a lang="ja" href="([^"]*shinpo[^"]*)"/g),m=>m[1]);
      if(!links.length)continue;
      assert.ok(html.includes('.articles a'));
      assert.deepEqual(visit(html,url+query,links).links,links.map(h=>expected(h,url)));
      count+=links.length;
    }
  assert.ok(count>0);
});
