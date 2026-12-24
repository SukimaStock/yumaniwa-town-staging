const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm')
const script=require('node:fs').readFileSync(require('node:path').join(__dirname,'../town-analytics.js'),'utf8')
function setup(hash='',type='navigate',live=false){
 const events=[],listeners={},sent=[],clean=[]
 const w={getWorkById:id=>({id}),TownRoutes:{requested:()=>'oden'},
  performance:{getEntriesByType:()=>[{type}]},
  history:{state:null,replaceState:(s,t,url)=>clean.push(url)},
  location:{origin:live?'https://yumaniwa.town':'https://localhost',hash,pathname:'/oden',search:'?lang=en'},
  console:{info:(tag,name,props)=>events.push([name,props])},
  addEventListener:(k,f)=>listeners[k]=f,plausible:(name,o)=>sent.push([name,o.props])}
 vm.runInNewContext(script,{window:w,document:{getElementById:()=>true}})
 function start(entry='direct'){
  w.trackYumaniwaEvent('Work Open',{work:'oden',entry})
  w.TownVisits.opened()
 }
 return {w,start,sent,events,clean,listeners,v:w.TownVisits}
}
for(const played of [false,true])test('direct milestones occur once, played='+played,async()=>{
 const {v,start,events,sent,listeners}=setup()
 start();v.loaded('oden');v.loaded('oden');v.closed('oden',true)
 if(played)listeners['yumaniwa:played-return']({detail:{source:'direct',id:'oden'}})
 await Promise.resolve()
 v.moved('street');v.moved('street')
 const direct=events.filter(([n])=>n.startsWith('Direct '))
 assert.deepEqual(direct.map(([n])=>n),['Direct Work Ready','Direct Town Return','Direct Town Explore'])
 assert.equal(direct[1][1].played,played)
 assert.equal(direct[2][1].played,played)
 assert.equal(sent.length,0)
})
test('ledger, history, guide, shop and aborted launches excluded',async()=>{
 for(const [hash,type,source,abort] of [['#ym-ledger'],['','reload'],['','back_forward'],['','','guide'],['','','town'],['','','direct',true]]){
  const {v,start,clean,events}=setup(hash,type)
  start(source);if(!abort)v.loaded('oden');v.closed('oden',true);await Promise.resolve();v.moved('street')
  assert.equal(events.some(([n])=>n.startsWith('Direct ')),false)
  if(hash)assert.deepEqual(clean,['/oden?lang=en'])
 }
})
test('only seven paper goals, no URLs or duplicate copies and visits',()=>{
 const {w,sent}=setup('','navigate',true), control={}
 const names=['Match Label Take','Match Label Copy','Ticket Take','Ticket Copy','Ledger Open','Ledger Visit','Ledger Copy']
 for(const name of [...names,'Unknown']){
  w.trackTownPaperGoal(name,control)
  if(/Copy|Visit/.test(name))w.trackTownPaperGoal(name,control)
 }
 assert.deepEqual(sent.map(([name])=>name),names)
 assert.ok(sent.every(([,p])=>Object.keys(p).length===0))
})
