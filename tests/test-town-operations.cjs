const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const read=p=>fs.readFileSync(path.resolve(process.env.TOWN_ROOT||path.join(__dirname,'..'),p),'utf8');
const section=(p,a,b)=>{const s=read(p),i=s.indexOf(a),j=s.indexOf(b,i);assert(i>=0&&j>i);return s.slice(i,j)};
test('display window in JST, end exclusive, invalid dates fail closed, newest first',()=>{
 const t=vm.createContext({}); t.window=t;
 vm.runInContext(read('data/updates.js')+section('town-update-sign.js','function getUpdateSource','function getPageCount'),t);
 const launch=t.TOWN_UPDATES.filter(x=>x.date==='2026-12-24'&&x.tags?.includes('move'));
 assert.equal(launch.length,1);
 for(const [at,count] of [['2026-12-23T14:59:59.999Z',0],['2026-12-23T15:00:00Z',1],['2026-12-31T15:00:00Z',1]]){
  vm.runInContext('Date.now=()=>Date.parse("'+at+'")',t);
  const visible=t.getUpdateSource();
  assert.equal(visible.filter(x=>x===launch[0]).length,count);
  assert.equal(t.buildTownUpdateHistoryText(1).includes(launch[0].title),!!count);
  if(count)assert.equal(visible[0],launch[0]);
 }
 // Keep the synthetic 09:00 expiry fixture independent of the real midnight post.
 t.TOWN_UPDATES=t.TOWN_UPDATES.filter(x=>x!==launch[0]);
 const original=t.TOWN_UPDATES.slice();
 const record={date:'2026-12-24',publishAt:'2026-12-24T09:00:00+09:00',expiresAt:'2027-01-01T00:00:00+09:00'};
 t.TOWN_UPDATES.push(record,{date:'2040-01-01'},{date:'2026-12-23',draft:true},{date:'2026-02-30'});
 for(const [at,delta] of [['2026-12-23T23:59:59Z',0],['2026-12-24T00:00:00Z',1],['2026-12-31T15:00:00Z',0]]){
  vm.runInContext('Date.now=()=>Date.parse("'+at+'")',t);const rows=t.getUpdateSource();
  assert.equal(t.buildTownUpdateHistoryText(1).includes('2026.12.24'),!!delta);
  assert.equal(rows.length,original.length+delta);assert.equal(rows.includes(record),!!delta);
  assert(rows.every((x,i)=>!i||x.date<=rows[i-1].date));
 }
});
test('paper archive and opt-in rack are separate',()=>{
 const t=vm.createContext({URL,window:{}});vm.runInContext('Date.now=()=>Date.parse("2026-12-24T00:00Z");'+read('data/notes.js').split('(function setupFirstStationVisitGuide')[0]+section('main.js','function getSortedNoteArticlesForRack()','window.renderNoteCardRack ='),t);
 const old=t.getVisibleNoteArticles();assert.equal(old.length,51);assert.equal(old.filter(x=>x.archivePage).length,14);
 t.NOTE_ARTICLES.unshift({title:'future',url:'future',publishedAt:'2040-01-01',showInShinpo:true},{title:'archive',url:'archive',publishedAt:'2026-12-23',showInShinpo:false});
 assert.equal(t.getVisibleNoteArticles().length,52);
 for(let i=0;i<100;i++){const items=t.buildNoteRackSelection();assert.equal(items.length,4);assert(items.every(x=>old.includes(x.article)&&x.article.showInShinpo));assert.equal(new Set(items.map(x=>x.article.id)).size,4)}
});
const code=section('works/rojiura-masala/sketch.js','function readSalesSnapshot','\n  }\n\n  function '+(read('works/rojiura-masala/sketch.js').includes('function playtestSnapshot')?'playtestSnapshot':'finishNight'))+'\n  }';
for(const fault of ['normal','quota','damaged','denied','stale','retry','history','early','new'])test('sales '+fault,()=>{
 const pack=value=>JSON.stringify({version:1,value}),db=fault==='new'?{}:{bestSales:pack(1000),nightSales:pack([1000])};
 if(fault==='damaged')db.nightSales='{?';
 let denied=['retry','quota'].includes(fault);
 const t=vm.createContext({model:{},localStorage:{getItem(k){if(fault==='denied')throw Error();return db[k]??null}},SSE:{storage:{key:k=>k,set(k,v){if(denied||fault==='history'&&k==='nightSales')return false;db[k]=pack(v);return true}}}});
 vm.runInContext(code,t);t.model.salesSnapshot=t.readSalesSnapshot();t.model.sessionPriorBestSales=t.model.salesSnapshot?.best||0;
 if(fault==='stale')db.bestSales=pack(2000);
 if(fault==='early')assert(t.persistSales(1500,false));
 const before=JSON.stringify(db);let r=t.savePersonalNightSales(1500);
 if(fault==='retry'){assert(r.unsaved);denied=false;r=t.savePersonalNightSales(1500)}
 if(['normal','early','retry','new'].includes(fault)){assert(r.newBest||r.firstRecord);assert.equal(t.readSalesSnapshot().best,1500);assert.equal(t.readSalesSnapshot().nights.at(-1),1500)}
 else{assert(r.unsaved&&!r.firstRecord&&!r.newBest);if(fault!=='history')assert.equal(JSON.stringify(db),before);else assert.equal(db.nightSales,pack([1000]))}
});
