const test=require('node:test'), assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm')
const read=name=>fs.readFileSync(path.join(__dirname,'..',name),'utf8')
const desk=read('works/yumaniwa-tourist-desk/index.html')
const page=JSON.parse(desk.split('function ledgerPage(){return ')[1].split(';}\n')[0])
const js=page.split('<script>')[1].split('</script>')[0]
test('tourist desk has a direct notebook and keyboard entry, with no sample stamp switch',()=>{
 assert.match(desk,/type==='notebook'\)\{touchObject\(obj\);openLedger\(\)/)
 assert.match(desk,/ledgerKey.addEventListener\('click',openLedger\)/)
 assert.doesNotMatch(page,/見本帳|sample|demo|localStorage\.(setItem|removeItem|clear)/)
 new vm.Script(js)
})
test('22 destinations, stamps read shared records and the standalone fallback matches',()=>{
 const book=JSON.parse(read('work-routes.js').split('const book = ')[1].split(';')[0])
 const urls={...book.work,...book.outside,...book.place}
 let ctx={parent:{parent:{}},document:{addEventListener(){}},window:{addEventListener(){}},localStorage:{getItem:k=>k==='yumaniwa.played.v1.oden'?'1':null}}
 vm.runInNewContext(js.split('async function copyAddress')[0]+';this.entries=pages.flat().map(entry)',ctx)
 assert.equal(ctx.entries.length,22)
 assert.deepEqual(Array.from(ctx.entries,e=>e.url),Object.values(urls).map(s=>'https://yumaniwa.town/'+s))
 assert.deepEqual(Array.from(ctx.entries.filter(e=>e.played),e=>e.name),['ODEN'])
 ctx={...ctx};ctx.parent.parent.TownRecords={record:id=>({url:'https://yumaniwa.town/'+urls[id],played:id==='ambertime'})}
 vm.runInNewContext(js.split('async function copyAddress')[0]+';this.entries=pages.flat().map(entry)',ctx)
 assert.deepEqual(Array.from(ctx.entries.filter(e=>e.played),e=>e.name),['AmberTime'])
})
test('both languages keep 22 canonical copy URLs and pass the desk language to local visits only',()=>{
 const book=JSON.parse(read('work-routes.js').split('const book = ')[1].split(';')[0])
 const items=Object.entries({...book.work,...book.outside,...book.place})
 for(const lang of ['ja','en']){
  const ctx={parent:{parent:{},document:{documentElement:{lang}}},document:{addEventListener(){}},window:{addEventListener(){}},localStorage:{getItem:()=>null}}
  vm.runInNewContext(js.split('async function copyAddress')[0]+';this.entries=pages.flat().map(entry)',ctx)
  assert.equal(ctx.entries.length,22)
  items.forEach(([id,slug],i)=>{
   const e=ctx.entries[i],url='https://yumaniwa.town/'+slug
   if(id==='diorama-calendar')assert.equal(e.name,'DioramaCalendar')
   assert.equal(e.url,url)
   assert.equal(e.visit,book.outside[id]?url:url+'?lang='+lang)
   if(lang==='en')assert.doesNotMatch(e.name,/[ぁ-んァ-ン一-龯]/)
  })
  assert.equal(ctx.entries[12].name,lang==='en'?'Yakitori Wars':'やきとり屋 ゆまど')
  assert.equal(ctx.entries[21].name,lang==='en'?'Tourist Office':'観光協会')
 }
 assert.match(js,/a\.href=e\.visit/)
 assert.match(js,/copyAddress\(button,e\.url\)/)
})
