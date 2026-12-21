const test=require('node:test'), assert=require('node:assert/strict'), fs=require('node:fs'), path=require('node:path'),vm=require('node:vm');
const root=path.resolve(__dirname,'..'),read=f=>fs.readFileSync(path.join(root,f)),source=f=>read(f).toString();
const ids=fs.readdirSync(path.join(root,'w')).filter(id=>fs.existsSync(path.join(root,'w',id,'index.html')));
const window={getWorkById:id=>ids.includes(id)?{id,status:'open'}:null},document={currentScript:{src:'https://example.test/local/work-routes.js'},documentElement:{lang:'ja'}};
vm.runInNewContext(source('work-routes.js'),{window,document,URL});
const bridge=source('share-bridge.js'),build=vm.runInNewContext('('+bridge.slice(bridge.indexOf('function buildShareData('),bridge.indexOf('async function sharePendingResult(')).trim()+')',{window,document,navigator:{canShare:()=>true}});
test('Published routes retain dedicated home and social images',()=>{
 assert.ok(ids.length>=13);
 for(const id of ids){
  const manifest=JSON.parse(source('w/'+id+'/manifest.webmanifest')), icon=manifest.icons[0],png=read('assets/works/'+id+'/icon.png');
  assert.equal(icon.src,'../../assets/works/'+id+'/icon.png'+(id==='steamclock'?'?v=20261003-steamclock-icon':''));
  assert.equal(icon.sizes,png.readUInt32BE(16)+'x'+png.readUInt32BE(20));
  for(const k of ['id','start_url'])assert.equal(manifest[k],'../../?work='+id);
  const added=[];
  vm.runInNewContext(source('work-install-meta.js'),{window:{location:{search:'?work='+id}},URLSearchParams,document:{createElement:()=>({}),head:{appendChild:el=>added.push(el)}}});
  assert.deepEqual(added.map(l=>l.href.split('?')[0]),['./assets/works/'+id+'/icon.png','./w/'+id+'/manifest.webmanifest']);
  for(const lang of ['ja','en']){
   const local=(lang==='en'?'en/':'')+'w/'+id+'/', url='https://yumaniwa.town/'+local;
   const links=window.TownRoutes.links(id,lang==='en');
   assert.equal(links.share,url+'?open=1');assert.equal(links.publicIntroduction,url);assert.equal(links.introduction,'https://example.test/local/'+local);
   assert.ok(source(local+'index.html').includes('/assets/works/'+id+'/ogp.jpg'));
   document.documentElement.lang=lang;window.currentWorkId=id;
   const result={title:'test',file:{},workId:id,text:'記録'};
   const payload=build(result);assert.equal(payload.text,'記録\n\n'+url);assert.equal(payload.files[0],result.file);
   for(const text of ['',links.share])assert.equal(build({...result,text}).text,text);
   assert.equal(build({...result,workId:'../x'}).text,'記録');
  }
 }
});
test('News and tourist desk supply complete static social cards',()=>{
 const paths=['works/yumaniwa-tourist-desk','shinpo',...fs.readdirSync(path.join(root,'shinpo')).filter(f=>fs.existsSync(path.join(root,'shinpo',f,'index.html'))).map(f=>'shinpo/'+f)];
 assert.ok(paths.length>=16);
 for(const p of paths){
  const head=source(p+'/index.html').split('</head>')[0],tags={};
  for(const [,name,value] of head.matchAll(/<meta (?:name|property)="((?:og|twitter):[^"]+)" content="([^"]+)"/g)){
   assert.ok(!tags[name],p+' duplicate '+name);tags[name]=value;
  }
  for(const k of ['title','description','image','image:alt']){assert.ok(tags['og:'+k],p+' '+k);assert.equal(tags['og:'+k],tags['twitter:'+k])}
  assert.ok(tags['og:url'].endsWith('/'+p+'/'));assert.equal(tags['twitter:card'],'summary_large_image');
  assert.equal(tags['og:image'],tags['og:image:secure_url']);
  assert.ok(read('assets/'+tags['og:image'].split('/assets/')[1].split('?')[0]).length>0);
 }
});
