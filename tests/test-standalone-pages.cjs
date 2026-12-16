'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {readStandalonePages,validateStandaloneHtml}=require('../tools/standalone-pages.cjs');const {buildSitemap}=require('../tools/generate-work-search-pages.cjs');const {assertProductionSnapshot}=require('../tools/work-lifecycle.cjs');
const ids=['orbit','diorama-calendar','rojiura-masala','steamclock','dotweather','junkissa-dive','midnight-cola','yakitori-wars','rainy-window','pumpoko'];
function fixture(){const root=fs.mkdtempSync(path.join(os.tmpdir(),'standalone-'));fs.mkdirSync(path.join(root,'data'));const p={id:'yumaniwa-tourist-desk',path:'works/yumaniwa-tourist-desk',status:'candidate',sourceSha:'0'.repeat(40),candidateDecision:'Owner accepts completed 0.5 candidate',productionInstruction:'Owner requests Production PR; merge held'};const save=()=>fs.writeFileSync(path.join(root,'data/standalone-pages.json'),JSON.stringify({schema:'yumaniwa-standalone-pages/1',pages:[p]}));save();fs.mkdirSync(path.join(root,p.path),{recursive:true});const html='<head><title>観光協会</title><meta name="description" content="町の案内"><meta name="robots" content="index,follow"><link rel="canonical" href="https://yumaniwa.town/works/yumaniwa-tourist-desk/"></head>';fs.writeFileSync(path.join(root,p.path,'index.html'),html);return {root,p,save,html};}
test('without standalone pages only live root and ordered work pairs enter production sitemap',()=>{
 const expected=['https://yumaniwa.town/',...ids.flatMap(id=>['https://yumaniwa.town/w/'+id+'/','https://yumaniwa.town/en/w/'+id+'/'])];
 const xml=buildSitemap(ids);
 assert.equal(xml,[
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
  ...expected.map(url=>'  <url><loc>'+url+'</loc></url>'),
  '</urlset>',''
 ].join('\n'));
 assert.equal(buildSitemap(ids,[],[],'staging'),null);
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'empty-'));assert.deepEqual(readStandalonePages(root),[]);});
test('explicit standalone canonical is appended once without altering existing URLs',()=>{const f=fixture(),pages=readStandalonePages(f.root),old=buildSitemap(ids),newer=buildSitemap(ids,pages);assert.equal(newer.replace('  <url><loc>'+pages[0].url+'</loc></url>\n',''),old);validateStandaloneHtml(f.root,pages[0]);assertProductionSnapshot(f.root,{works:[]},[]);});
test('unlisted directories and symlinks remain rejected',()=>{const f=fixture();fs.mkdirSync(path.join(f.root,'works/other'));assert.throws(()=>assertProductionSnapshot(f.root,{works:[]},[]),/unselected/);fs.rmdirSync(path.join(f.root,'works/other'));fs.symlinkSync('yumaniwa-tourist-desk',path.join(f.root,'works/alias'));assert.throws(()=>assertProductionSnapshot(f.root,{works:[]},[]),/symbolic/);});
test('invalid paths, provenance and reused approval are rejected',()=>{for(const patch of [{path:'../escape'},{sourceSha:'main'},{status:'active'},{productionInstruction:'Owner accepts completed 0.5 candidate'},{candidateDecision:''}]){const f=fixture();Object.assign(f.p,patch);f.save();assert.throws(()=>readStandalonePages(f.root));}});
test('noindex, wrong canonical and missing metadata cannot enter production sitemap',()=>{const f=fixture(),p=readStandalonePages(f.root)[0];for(const html of [f.html.replace('index,follow','noindex,nofollow'),f.html.replace('https://yumaniwa.town/','https://sukimastock.github.io/yumaniwa-town-staging/'),f.html.replace('https://yumaniwa.town/','https://sukimastock.github.io/yumaniwa-town/'),f.html.replace('<title>観光協会</title>','')]){fs.writeFileSync(path.join(f.root,f.p.path,'index.html'),html);assert.throws(()=>validateStandaloneHtml(f.root,p));}});
