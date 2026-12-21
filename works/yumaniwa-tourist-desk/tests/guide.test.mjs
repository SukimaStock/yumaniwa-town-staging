import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import vm from 'node:vm';
const root=new URL('../../../',import.meta.url);
const read=p=>readFileSync(new URL(p,root),'utf8');
const html=read('works/yumaniwa-tourist-desk/index.html');
const mapSource=read('data/station-plaza.js')+'\n'+read('data/town-maps.js');
const works=vm.createContext({window:{}});
vm.runInContext(read('data/works.js'),works);
const places=[...html.matchAll(/\{id:\d+,key:'([a-z_]+)',name:/g)].map(m=>m[1]);
const cardSource=html.match(/const WORK_CARDS=Object\.freeze\(\{([\s\S]*?)\n\}\);/)[1];
const cards=[...cardSource.matchAll(/^\s*'([a-z-]+)':\{/gm)].map(m=>m[1]);
function routeFunctions(base){
 const loc=new URL(base+'works/yumaniwa-tourist-desk/');
 const context=vm.createContext({location:loc,URL,WORK_CARDS:Object.fromEntries(cards.map(id=>[id,{}]))});
 const town=html.split('\n').find(l=>l.startsWith('function townUrl('));
 const work=html.match(/^function workUrl\([^\n]*\{\n[\s\S]*?^\}/m);
 assert(town && work,'extract both route functions');
 vm.runInContext(town+'\n'+work[0],context);
 return context;
}
test('six diorama districts are actual existing town scene ids; no prototype destination',()=>{
 assert.deepEqual(places,['station_plaza','tomogushi_alley_map','leisure_center_map','yumado_street_map','onsen_slope_map','recreation_road_map']);
 for(const id of places)assert.match(mapSource,new RegExp("['\\x22]?id['\\x22]?\\s*:\\s*['\\x22]"+id+"['\\x22]"));
});
test('eleven exhibit cards resolve to open works and real introduction pages',()=>{
 assert.equal(cards.length,11);assert.equal(new Set(cards).size,11);
 for(const id of cards){assert.equal(works.WORKS.find(w=>w.id===id)?.status,'open',id);assert.ok(existsSync(new URL('w/'+id+'/index.html',root)),id);}
 assert.doesNotMatch(cardSource,/atodama|rainy-window/);
});
test('production and staging stay within their own town; shares use canonical introduction',()=>{
 for(const repo of ['yumaniwa-town','yumaniwa-town-staging']){
  const base='https://sukimastock.github.io/'+repo+'/', c=routeFunctions(base);
  for(const id of places)assert.equal(c.townUrl({place:id}),base+'?place='+id);
  for(const id of cards){assert.equal(c.workUrl(id),base+'w/'+id+'/');assert.equal(c.workUrl(id,true),'https://yumaniwa.town/w/'+id+'/');}
 }
});
test('accepted v36 art and furniture are unchanged exactly',()=>{
 for(const [name,hash] of Object.entries({APPROVED_DATA:'5825fa5789b940cf377b775271eb1d2e95a933734d0907066b7f263d184f5d70',AUTHOR_LAYOUT:'8649cdd11d6f26aa51eb20c512e4ae88b2899ff642fda7dfd9f26b5a91eb802e',DATA:'fcfb18a7afe7946066d4dcfc76261e2d109f29ef9f64618a1a4b05ca06093b0d'})){
  const line=html.split('\n').find(l=>l.trimStart().startsWith('const '+name+'='));
  const payload=line.trim().slice(('const '+name+'=').length,-1);
  assert.equal(createHash('sha256').update(payload).digest('hex'),hash,name);
 }
});
test('visitor view preserves the exit and keeps editing opt-in on the hosted page',()=>{
 assert.match(html,/data-tourist-author="false"\] #visitor-edit\{display:none!important\}/);
 assert.match(html,/const authorMode=!hostedTown\|\|new URLSearchParams\(location.search\).get\('dev'\)==='1'/);
 assert.match(html,/if\(next==='edit'&&!authorMode\)return/);
 assert.match(html,/authorMode\?localStorage\.getItem\(KEY\):null/);
 assert.match(html,/authorMode\?localStorage\.getItem\(STORAGE_KEY\):null/);
 assert.match(html,/visitor-exit'\)\.addEventListener\('click',\(\)=>goTown\(\{place:'station_plaza'\}\)\)/);
});
test('the old desk list is replaced; staging remains noindex and poster has no links',()=>{
 assert.match(html,/<meta name="robots" content="noindex,nofollow">/);
 assert.match(html,/<title>湯間庭町 観光協会｜町の案内・町内案内図<\/title>/);
 assert.doesNotMatch(html,/rel="canonical"|<ul class="notices">|<div class="desk-guide-strip">/);
 assert.match(html,/<script defer src="analytics\.js\?v=0\.36"><\/script>/);
 assert.doesNotMatch(html.match(/<section id="poster-stage"[\s\S]*?<\/section>/)[0],/<a\b/);
});

test('initial HTML hides author UI before the runtime executes',()=>{
 const initial=html.split(/<script\b/i)[0];
 assert.match(initial,/<html\b[^>]*data-tourist-author="false"/);
 assert.match(initial,/<body class="viewing">/);
 const head=initial.match(/<head\b[^>]*>([\s\S]*?)<\/head>/i)[1];
 assert.match(head,/html\[data-tourist-author="false"\] #visitor-edit\{display:none!important\}/);
 assert.match(head,/\.viewing #toolbox\{display:none\}/);
 assert.match(head,/\.viewing #selection-area\{display:none\}/);
 assert.match(head,/\.viewing \.site-header,\.viewing \.toolbar,[^{]*\{display:none!important\}/);
 assert.match(html,/mode='view'/);
 assert.match(html,/document\.body\.classList\.toggle\('viewing',mode==='view'\)/);
});
