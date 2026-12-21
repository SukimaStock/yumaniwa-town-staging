const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
const live=fs.existsSync(path.join(__dirname,'..','CNAME'))&&read('CNAME').trim()==='yumaniwa.town';
const base=live?'https://yumaniwa.town/':'https://sukimastock.github.io/yumaniwa-town-staging/';
const expected=live?[...read('sitemap.xml').matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>m[1]):[];
const pages=new Map(), queue=[base];
while(queue.length){
 const url=queue.shift();if(pages.has(url))continue;
 const html=read(url.slice(base.length)+'index.html'), head=html.split('</head>')[0];
 const links=[...html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'').matchAll(/<a\b[^>]*?\shref="([^"]+)"/g)].map(m=>new URL(m[1],url).href);
 const schema=[...head.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map(m=>JSON.parse(m[1]));
 pages.set(url,{head,links,schema});
 for(const u of links)if(u.startsWith(base)&&/^(?:(?:en\/)?w\/[a-z0-9-]+\/|shinpo\/(?:[a-z0-9-]+\/)?|works\/yumaniwa-tourist-desk\/)$/.test(u.slice(base.length)))queue.push(u);
}
test('Every published URL is discoverable from town without scripts',()=>{
 assert.ok(pages.size>=43);if(live){assert.equal(new Set(expected).size,expected.length);assert.deepEqual([...pages.keys()].sort(),expected.sort())}
 const titles=new Set(),descriptions=new Set();
 for(const [url,{head,schema}] of pages){
  if(live){assert.ok(head.includes('href="'+url+'" rel="canonical"')||head.includes('rel="canonical" href="'+url+'"'),url);assert.ok(!head.includes('noindex'),url)}
  else assert.ok(head.includes('noindex'),url);
  const title=head.match(/<title>(.*?)<\/title>/)?.[1],desc=head.match(/<meta (?=[^>]*name="description")[^>]*content="([^"]+)"/)?.[1];
  assert.ok(title&&desc,url);assert.ok(!titles.has(title)&&!descriptions.has(desc),url);titles.add(title);descriptions.add(desc);
  if(!live&&url.startsWith(base+'shinpo/'))continue;
  assert.equal(schema.length,1,url);assert.equal(schema[0].url,url);
 }
});
test('Reciprocal language routes and news metadata',()=>{
 let n=0;
 for(const [url,{head,links,schema}] of pages){
  const route=url.slice(base.length);
  if(/^(en\/)?w\//.test(route)){
   const jp=route.replace(/^en\//,''),en='en/'+jp;
   for(const [lang,dest] of [['ja',jp],['en',en],['x-default',jp]])assert.ok(head.includes('hreflang="'+lang+'" href="'+base+dest+'"'),url);
   assert.ok(links.includes(base+(route===jp?en:jp)));n++;
  }
  if(live&&route.startsWith('shinpo/')&&route!=='shinpo/'){
   assert.equal(schema[0]['@type'],'Article');assert.match(schema[0].datePublished,/^\d{4}-\d{2}-\d{2}$/);
   assert.notEqual(schema[0].headline,schema[0].description)
  }
 }
 assert.ok(n>=26);assert.equal(pages.get(base).schema[0]['@type'],'WebSite');
 if(live)assert.deepEqual(pages.get(base+'shinpo/').schema[0].hasPart.map(a=>a.url).sort(),expected.filter(u=>u.startsWith(base+'shinpo/')&&u!==base+'shinpo/').sort());
});
