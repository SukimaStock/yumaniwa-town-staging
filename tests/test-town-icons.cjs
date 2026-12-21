const fs=require('node:fs'),path=require('node:path'),test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm');
const root=path.resolve(__dirname,'..'),read=f=>fs.readFileSync(path.join(root,f)),text=f=>read(f).toString();
test('Yunowa town links coexist with separate direct work identities',()=>{
 function links(search){
  const added=[];
  vm.runInNewContext(text('work-install-meta.js'),{window:{location:{search}},document:{createElement:()=>({}),head:{appendChild:el=>added.push([el.rel,el.href])}},URLSearchParams});
  return added;
 }
 for(const q of ['','?lang=en','?place=shinpo_board&utm_source=test'])assert.deepEqual(links(q),[['apple-touch-icon','./apple-touch-icon.png'],['manifest','./manifest.webmanifest']]);
 assert.deepEqual(links('?work=orbit'),[['apple-touch-icon','./assets/works/orbit/icon.png'],['manifest','./w/orbit/manifest.webmanifest']]);
});
test('Relative identity, opaque install icons and multiple favicon sizes',()=>{
 const m=JSON.parse(text('manifest.webmanifest'));
 for(const k of ['scope','start_url','id'])assert.equal(m[k],'./');
 assert.deepEqual(m.icons.map(i=>[i.sizes,i.purpose]),[['192x192','any'],['512x512','any'],['512x512','maskable']]);
 for(const {src,sizes} of [...m.icons,{src:'apple-touch-icon.png',sizes:'180x180'}]){
  const b=read(src);assert.equal(b[25],2);assert.equal(b.readUInt32BE(16)+'x'+b.readUInt32BE(20),sizes);
 }
 const ico=read('favicon.ico');assert.equal(ico.readUInt16LE(4),3);assert.deepEqual([6,22,38].map(i=>ico[i]),[16,32,48]);
});
test('Town, news and introduction favicons resolve under a repository subpath',()=>{
 const pages=['index.html','shinpo/index.html'];
 for(const dir of ['w','en/w','shinpo'])for(const id of fs.readdirSync(path.join(root,dir))){
  const file=dir+'/'+id+'/index.html';if(fs.existsSync(path.join(root,file)))pages.push(file);
 }
 assert.ok(pages.length>=42);
 for(const f of pages){
  const links=[...text(f).matchAll(/<link rel="(icon|apple-touch-icon)"[^>]*href="([^"]+)"/g)].map(m=>path.posix.join(path.dirname(f),m[2]));
  assert.deepEqual(links,['assets/icons/yunowa-32.png','assets/icons/yunowa-96.png',...(f==='index.html'?[]:['apple-touch-icon.png'])],f);
 }
});
