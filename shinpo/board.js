const $=id=>document.getElementById(id),book=$('book'),rack=$('rack'),page=$('scroll'),ghost=$('ghost');
const C3=72;
const english=parent.document.documentElement.lang==='en';
const reduce=matchMedia('(prefers-reduced-motion: reduce)'),clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)),host=window.frameElement;
// Keep all event names fixed. The town owns the tracker and the staging guard.
function reportShinpo(name){
 try{if(host?.isConnected)parent.trackYumaniwaEvent?.(name)}catch{}
}
document.addEventListener('click',event=>{
 if(event.defaultPrevented)return;
 const link=event.target?.closest?.('a[href]');
 if(!link||link.hasAttribute('download')||!(rack.contains(link)||sheets.contains(link)||page.contains(link)))return;
 if(link.protocol==='https:'&&link.hostname==='note.com')reportShinpo('Shinpo Note Click')
});
let seed=1564;
const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
function tile(name,w,h,paint){
 const c=document.createElement('canvas');c.width=w;c.height=h;paint(c.getContext('2d'),w,h);
 document.documentElement.style.setProperty('--'+name,'url('+c.toDataURL()+')')
}
tile('grain',224,224,(ctx,w,h)=>{
 for(let i=0;i<15500;i++){
  ctx.fillStyle=rand()>.54?'#4b46340f':'#fffcf033';
  ctx.fillRect(rand()*w|0,rand()*h|0,1,1);
 }
 for(let j=0;j<290;j++){
  let x=rand()*w,y=rand()*h,t=rand()*6.28,len=1+rand()*5;
  ctx.strokeStyle=rand()>.45?'#47392418':'#ffffed57';
  ctx.lineWidth=.55;ctx.beginPath();ctx.moveTo(x,y);
  ctx.lineTo(x+len*Math.cos(t),y+len*Math.sin(t));ctx.stroke()
 }
});
let mode=0,idx=-1,W,H,p=0,side=1,at=.79,frame=0,drag=null,open=false,offsets=Object.create(null);
const life=createBoardLife($,reduce,english,scenery);
function scenery(){
 const surface=life.prepare();
 if(!surface)return;
 const {w,h,X,Y,ctx,night,flowers}=surface;
 let state=719;
 const R=n=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296*n)|0;
 const box=(x,y,a,b,col)=>{ctx.fillStyle=life.tint(col);ctx.fillRect(Math.round(x),Math.round(y),a,b)};
 const dot=(x,y,col)=>box(x,y,1,1,col);
 function line(x,y,a,b,col){let n=Math.max(Math.abs(a-x),Math.abs(b-y),1);for(let t=0;t<=n;t++)dot(x+t*(a-x)/n,y+t*(b-y)/n,col)}
 const ink='#352934',iron='#48454a',sun='#ffe3a2';
 const plank=(x,y,a,b,v=false,t=0)=>{
 const pal=[['#6d4030','#a2623b','#bd8050','#e3a55d','#804932'],['#503233','#804835','#935a3c','#c28a54','#623932'],['#90583b','#cf9158','#e0aa6d','#f8ce89','#b37247']][t];
 box(x,y,a,b,ink);box(x+1,y+1,a-2,b-2,pal[0]);box(x+1,y+1,a-3,b-3,pal[1]);
 let n=v?b:a,m=v?a:b;
 for(let j=0;j<Math.floor(a*b/24);j++){
  let u=1+R(n-6),z=2+R(m-5),len=Math.min(2+R(10),n-u-2);
  box(x+(v?z:u),y+(v?u:z),v?1:len,v?len:1,pal[R(3)?2:4])
 }
 box(x+1,y+1,a-3,1,pal[3]);box(x+1,y+1,1,b-3,pal[2])
 };
 const nail=(x,y)=>{box(x,y,2,2,'#563b34');dot(x,y,'#cfb785')};
 function oval(x,y,a,b,col){for(let i=-b;i<=b;i++){let z=Math.round(a*Math.sqrt(1-i*i/b/b));box(x-z,y+i,z*2+1,1,col)}}
 function tuft(x,y,z=0){
 const pal=z?['#344539','#4d7052','#729051','#a6b75d']:['#3d563a','#667b3e','#98a444','#c9c45e'];
 for(let i=0;i<7;i++){let a=x-6+R(13),b=y-R(6),q=3+R(5);oval(a,b,q,q-2,pal[0]);oval(a,b-2,q-1,q-2,pal[1]);oval(a-1,b-3,q-2,q-3,pal[2]);box(a-1,b-q,2,1,pal[3])}
 }
 const left=-X-2,right=left+w+4;
 // The sky is painted beneath this layer. Keep the original scenery seed.
 for(let i=0;i<w/22;i++){R(w);R(Y+52);R(22);R(9)}
 for(let j=0;j<3;j++){
  let dy=0;for(let x=left;x<right;x++){
   dy=clamp(dy+R(3)-1,-4,4);
   let z=Math.round(50+j*21+11*Math.sin(.031*x+3*j)+6*Math.cos(.077*x+j)+dy);
   box(x,z,1,115,['#8cb1a6','#71988a','#578477'][j]);
   if(!R(4))box(x,z,1,2,'#a0b69a')
  }
 }
 for(let x=left+R(28);x<right+40;x+=44){
  const y=102+R(39);
  box(x,y,44,126,'#b38e65');box(x+1,y+1,42,94,'#e8c48a');
  for(let j=0;j<12;j++)box(x-j,y+j-12,44+2*j,1,j%3?'#555462':'#746977');
  box(x-11,y,66,3,'#3f3540');
  for(let k=0;k<3;k++){box(x+4+k*13,y+9,10,16,'#705145');box(x+5+k*13,y+10,8,13,'#58635d');box(x+8+k*13,y+10,1,13,'#a68059')}
  if(night>.16)for(const k of [0,2]){
   ctx.fillStyle='rgba(255,201,110,'+(night*.86)+')';
   ctx.fillRect(x+5+k*13,y+10,3,13);ctx.fillRect(x+9+k*13,y+10,4,13)
  }
  box(x,y+29,44,2,'#945939');box(x,y+32,44,82,'#84563c');
  for(let d=0;d<44;d+=5)box(x+d,y+34,1,65,'#633f35');
 }
 for(let x=left;x<right;x+=10)tuft(x,209+R(12),1);
 // Extend only the foreground, keeping the rest of the seeded scene identical.
 let savedSeed;
 for(let y=221;y<Math.max(346+Y,h-Y);y+=9){
  if(y>=346+Y&&savedSeed===undefined)savedSeed=state;
  box(left,y,w+4,9,'#a08d76');
  for(let x=left-R(24);x<right;x+=22){
   box(x,y,21,8,['#cbbb96','#cfb793','#bba589','#d6c49f'][R(4)]);box(x,y,20,1,'#e0cfa8');box(x+R(12),y+5,4,1,'#927b693b')
  }
 }
 if(savedSeed!==undefined)state=savedSeed;
 box(13,260,164,12,'#47354346');box(26,272,169,4,'#47354346');
 for(let x of [2,181]){
  box(x,11,4,116,'#705046');box(x,11,1,116,'#a57d5c');
  for(const y of [12,21]){
   box(x-6,y,16,2,iron);
   for(const a of [-5,7])box(x+a,y-2,2,3,iron)
  }
 }
 // Receding branches and patches of afternoon sky.
 for(const [x,d] of [[-16,1],[212,-1]]){
  box(x-3,15,8,212,'#503a37');box(x-1,15,2,196,'#7f593d');
  for(let j=0;j<4;j++)line(x+j,64,x+36*d+j,7,'#553c33');
  for(let j=0;j<32;j++)tuft(x+(R(65)-14)*d,R(46)-16,j%2);
  for(let j=0;j<15;j++)tuft(x+d*R(21),R(108),1)
 }
 for(let x=left;x<right;x+=9)if(x<15||x>184)tuft(x,244+R(15));
 for(let j=0;j<5;j++){R(77);R(12)}
 // Posts, backing, screw holes and traces of old notices.
 for(let x of [17,170]){plank(x,39,13,230,true,1);box(x-2,257,17,12,ink);box(x-1,258,15,10,'#78716a');box(x,258,13,2,'#b9a88c');box(x+9,260,5,8,'#564e4b')}
 box(10,44,180,202,ink);
 const board=['#345b50','#b18454','#704532'][mode];
 box(15,49,170,192,board);
 if(mode===2){for(let x=14;x<181;x+=19)plank(x,50,20,191,true,1)}
 else for(let j=0;j<3500;j++)box(16+R(166),49+R(190),1+R(2),1,mode===0?(R(2)?'#264b422c':'#b8c98e1f'):(R(2)?'#54332634':'#f6c58752'));
 for(let j=0;j<36;j++){let x=19+R(161),y=57+R(175);dot(x,y,'#2d1f2580');dot(x,y+1,'#f3d79955')}
 for(let x of [10,181]){plank(x,45,9,198,true,mode===0?2:0);for(let y of [59,223])nail(x+3,y)}
 plank(8,237,184,10,false,mode===0?2:0);plank(6,234,188,6,false,mode===0?2:0);
 for(let x of [14,181])nail(x,242);
 plank(8,43,184,11,false,1);box(19,54,162,9,'#321e273e');box(19,54,162,4,'#321e272d');
 // Overhanging tiled eaves.
 const roof=[['#29333c','#374e57','#557477','#92a49a'],['#482e2f','#793e2d','#ae5939','#d8884c'],['#253438','#31534d','#487668','#83a582']][mode];
 for(let y=0;y<14;y++){
  const edge=12-Math.floor(y*.68);
  box(edge,29+y,200-edge*2,1,roof[0]);
  if(y>0)for(let x=edge+1;x<199-edge;x++)dot(x,29+y,roof[(x+Math.floor((x-100)*y*.008)+600)%6===1?3:y%6===0?1:2]);
 }
 box(1,42,198,4,ink);
 for(let x=2;x<196;x+=6){box(x,41,5,4,roof[1]);box(x,42,4,2,roof[2]);box(x,41,4,1,roof[3]);dot(x+1,43,roof[3])}
 box(10,27,180,3,roof[0]);box(11,28,178,1,roof[3]);
 const sx=mode===2?18:47,sy=mode===2?35:34;
 box(sx+2,sy+3,106,25,'#21172166');plank(sx,sy,106,25,false,mode===1?2:1);
 for(let x of [sx+4,sx+100])nail(x,sy+11);
 $ ('sign').style.cssText='left:'+sx/2+'%;top:'+sy/3.08+'%;color:'+(mode===1?'#482e24':'#fff0bd');
 // Ivy, clipped leaves, pansies and a familiar visitor.
 function sprig(x,y,n){
 for(let i=0;i<n;i++){x+=R(3)-1;box(x,y,1,4,'#324332');let k=i%2?-1:1;box(x+(k<0?-4:1),y,4,3,'#375532');box(x+(k<0?-4:1),y,3,2,i%3?'#86a442':'#b6bf55');y+=3}
 }
 sprig(12,45,13);sprig(185,44,8);sprig(190,45,6);
 function flower(x,y){
 oval(x,y+1,16,3,'#46323b59');box(x-9,y-12,18,13,'#563933');box(x-8,y-11,16,11,'#ab5738');box(x-6,y-10,3,9,'#d5834b');box(x-11,y-15,22,5,'#5a3530');box(x-10,y-14,20,2,'#ee9d5a');
 tuft(x,y-17);for(let j=0;j<13;j++){const u=x-10+R(21),v=y-18-R(10),col=['#fff2b4','#ed995d','#db6350'][j%3];flowers.push({x:u,y:v,color:col})}
 }
 flower(21,278);flower(182,269);
 for(let i=0;i<17;i++){let x=R(190),y=271+R(35);if(x>123&&x<168)continue;box(x,y,3,1,'#98633c');dot(x+2,y-1,'#c48237')}
 // Keep the foreground on the same grid as the cat and the paving stones.
 const base=329+Math.min(12,Math.floor(Y*.45)), bx=114, bw=48;
 const dark='#422e2c',paper='#ffedbd',shade='#432e3755';
 // Keep paint and the paper tag legible at dusk without brightening the wood.
 function painted(x,y,w,h,color){
  box(x,y,w,h,color);
  if(night>0){
   ctx.fillStyle=color;ctx.globalAlpha=night*.32;
   ctx.fillRect(x,y,w,h);ctx.globalAlpha=1
  }
 }
 function letters(x,y,str,color){
  const tmp=document.createElement('canvas');tmp.width=str.length*8;tmp.height=10;
  const g=tmp.getContext('2d');g.font='8px Misaki';g.fillText(str,0,8);
  const pixels=g.getImageData(0,0,tmp.width,10).data;
  for(let j=0;j<10;j++)for(let i=0;i<tmp.width;i++)if(pixels[(j*tmp.width+i)*4+3]>90)painted(x+i,y+j,1,1,color)
 }
 function arrow(u,y,c){
  painted(u,y,9,2,c);for(let k=1;k<=3;k++){painted(u+k,y-k,2,1,c);painted(u+k,y+1+k,2,1,c)}
 }
 function hitarea(id,x,y,w,h){
  const b=$(id);
  Object.assign(b.style,{left:(X+x+w/2)*surface.scale+'px',top:(Y+y+h/2)*surface.scale+'px',width:w*surface.scale+'px',height:h*surface.scale+'px'})
 }
 {
  const x=32,y=base;
  oval(x+3,y,17,2,shade);oval(x,y,9,1,shade);
  plank(x-3,y-34,7,34,true,1);
  box(x-5,y-4,11,5,ink);box(x-4,y-3,9,3,'#867568');box(x-4,y-3,8,1,'#bbaa90');
  plank(x-16,y-31,38,16,false,1);
  for(let i=0;i<8;i++){
   const u=x-23+i;box(u,y-24-i,2,2+2*i,ink);
   if(i)box(u,y-23-i,2,2*i,i<2?'#b5784e':'#804835');
   dot(u,y-24-i,'#da945d')
  }
  arrow(x-15,y-24,paper);letters(x-2,y-28,english?'STN.':'駅前',paper);nail(x+18,y-24);
  hitarea('way',x-24,y-35,48,37);
 }
 // Two bundles tied in red twine, with the label on the front board.
 const B=base,lip=B-15;
 box(bx-2,B-2,bw+6,4,shade);box(bx+3,B,bw-2,3,shade);
 plank(bx+1,lip-7,bw-2,12,false,1);box(bx+3,lip-5,bw-6,8,'#452c27');
 function news(u,z,w,h){
  box(u,z,w,h,ink);box(u+1,z+1,w-2,h-2,'#dfceaa');box(u+1,z+1,w-3,2,'#fff1cf');
  for(let k=7;k<h-1;k+=2)box(u+1,z+k,w-2,1,k%4===1?'#a39278':'#bfab88');
  for(let k=2;k<6;k+=2)box(u+4,z+k,w-9,1,'#897864');
  for(let k of [6,w-9]){box(u+k,z,2,h,'#874132');box(u+k,z,1,h,'#cd6942')}
 }
 news(bx+5,lip-12,34,16);news(bx+9,lip-20,31,12);
 box(bx+22,lip-20,2,21,'#ab5538');box(bx+23,lip-20,1,21,'#efab65');
 box(bx+19,lip-22,4,3,dark);box(bx+24,lip-22,4,3,dark);
 box(bx+20,lip-21,2,1,paper);box(bx+25,lip-21,2,1,paper)

 plank(bx,lip,bw,B-lip,false,0);
 for(let d of [1,bw-6]){plank(bx+d,lip-2,5,B-lip+2,true,1);nail(bx+d+1,lip+1);nail(bx+d+1,B-4)}
 const label=english?'Issues':'過去号',u=bx+12;
 box(u-3,lip+2,30,11,dark);painted(u-2,lip+2,28,10,'#f4d99f');
 letters(u,lip+2,label,dark);
 box(bx+40,lip+6,2,4,'#8f3728');
 hitarea('bin',bx-1,lip-22,bw+2,40);
 life.paint();
}
function stamp(key){
  if(art[key]){
   const [colors,grid]=art[key],c=document.createElement('canvas');
   c.width=grid[0].length;c.height=grid.length;
   const g=c.getContext('2d');
   grid.forEach((row,y)=>[...row].forEach((v,x)=>{
    if(v!=='.'){g.fillStyle=colors[v.charCodeAt(0)-65];g.fillRect(x,y,1,1)}
   }));
   c.style.width=8.5*c.width/Math.max(c.width,c.height)+'cqw';
   return c
  }
}
// The notice and catalogue share the same destination. Leave note links
// native so long press, copy link and open-in-new-tab work on mobile.
function entry(a,i){
 const b=document.createElement(a.archivePage?'button':'a');
 b.dataset.index=i;
 if(a.archivePage){
  b.type='button';
  b.onclick=()=>pick(i)
 }else{
  b.href=a.url;b.target='_blank';b.rel='noopener noreferrer';
  b.addEventListener('click',()=>{
   parent.recordShinpoArticleOpen(a);
   parent.townStillness?.returnFromWork('newspaper')
  })
 }
 return b
}
function labelEntry(b,a,date=''){
 const label=[date,a.title];
 if(!a.archivePage){
  const badge=document.createElement('span');
  badge.className='note-link';
  badge.textContent='note ↗';
  b.querySelector('time,small').append(badge);
  label.push(english?'Open note in a new tab':'noteを新しいタブで開く')
 }
 b.setAttribute('aria-label',label.filter(Boolean).join('　'))
}
function mount(){
 rack.innerHTML='<div id="sign"><svg viewBox="0 0 16 16" aria-hidden="true"><path fill="currentColor" d="M4 3h1v3H4V3zm1 3h1v3H5zM8 1h1v3H8v2h1v3H7V6H6V4h2zm3 2h1v3h-1zm1 3h1v3h-1zM1 9h2v2h2v1h6v-1h2V9h2v3h-2v1h-2v1H5v-1H3v-1H1z"/></svg>湯間庭新報</div>';
 for(const [i,a] of articles.entries()){
  const b=entry(a,i);
  b.className='note';
  b.style.cssText='left:'+([23,103,23,103][i]/2)+'%;top:'+([66,65,151,151][i]/3.08)+'%;width:37%;height:25.32%;transform:rotate('+[-1,1,-1,1][i]+'deg);background-color:'+['#f6ebce','#e3d5b8','#f3dcac','#ede9d8'][i];
  b.innerHTML='<i class="pin p'+i+'"></i><strong></strong><small></small>';
  const [n,title,key]=marks[a.id]||[0,a.title,'-'];
  const txt=b.querySelector('strong');
  txt.textContent=lines[n]||title;
  if(lines[n])txt.style.whiteSpace="pre";
  const [,month,day]=parent.getNotePublishDate(a).split('-');
  b.querySelector('small').textContent=day?+month+'月'+(+day)+'日':'';
  labelEntry(b,a);
  const icon=stamp(key);
  if(icon)b.insertBefore(icon,txt);
  rack.append(b)
 }
 layout()
}
function layout(){
 scenery();
 for(const b of rack.querySelectorAll('.note')){
  const t=b.querySelector('strong'),im=b.querySelector('canvas');
  let size=Math.min(22,b.clientWidth*(im ? .103 : .119));
  do{t.style.fontSize=size+'px';size-=.5}
  while(size>10&&(t.scrollWidth>b.clientWidth*.96||t.scrollHeight+(im?im.clientHeight+6:0)>b.clientHeight*.72))
 }
}
// Read only the article. Keep the original URLs relative to its own archive.
let request;
async function fill(i){
 request?.abort();
 const controller=request=new AbortController(),a=collection()[i];
 const url=new URL(a.archivePage,parent.location.href);
 page.textContent='…';ghost.replaceChildren();
 try{
  const res=await fetch(url,{signal:controller.signal});
  if(!res.ok)throw Error();
  const tpl=document.createElement('template');
  tpl.innerHTML=await res.text();
  if(request!==controller)return;
  const body=tpl.content.querySelector('article');
  if(!body?.querySelector('h1'))throw Error();
  const after=tpl.content.querySelector("aside.afterword");
  if(after)body.append(after);
  body.querySelectorAll('.mast,script,style,iframe,object,embed').forEach(n=>n.remove());
  for(const el of body.querySelectorAll('a[href],img[src]')){
   const k=el.tagName==='A'?'href':'src';
   const raw=el.getAttribute(k);
   if(k==='href'&&raw.length>1&&raw.startsWith('#')){
    const heading=body.querySelector('#'+CSS.escape(raw.slice(1)));
    if(heading){
     el.removeAttribute('target');
     el.addEventListener('click',event=>{
      event.preventDefault();
      page.scrollTop+=heading.getBoundingClientRect().top-page.getBoundingClientRect().top;
      heading.tabIndex=-1;heading.focus({preventScroll:true})
     });
     continue
    }
   }
   el[k]=new URL(raw,url).href;
   if(k==='href'){el.target='_blank';el.rel='noopener noreferrer'}
  }
  page.replaceChildren(body);
  page.setAttribute('aria-label',a.title);
  const copy=body.cloneNode(true);
  copy.querySelectorAll('img').forEach(img=>img.removeAttribute('src'));
  copy.querySelectorAll('[id]').forEach(el=>el.removeAttribute('id'));
  ghost.inert=true;ghost.replaceChildren(copy);page.scrollTop=offsets[a.id]||0;
  if(!controller.signal.aborted&&request===controller&&open&&!closing)reportShinpo('Shinpo Article Open');
  parent.recordShinpoArticleOpen(a);
  parent.townStillness?.returnFromWork('newspaper')
 }catch(err){
  if(controller.signal.aborted)return;
  const link=document.createElement('a');link.href=url.href;link.target='_blank';link.rel='noopener';
  link.textContent=a.title+' ↗';link.className='paper';link.style.display='block';
  page.replaceChildren(link)
 }
}
// The catalogue stays mounted under the reading sheet, preserving its scroll.
const issues=host?.dataset.articles?parent.getSortedNoteArticlesForRack():[];
let browsing=false;
function collection(){return browsing?issues:articles}
function showBinder(){
 if(open||browsing||closing)return;
 const list=$('sheets');
 if(!list.children.length){
  if(english)$('binder-title').textContent='Back issues';
  $('count').textContent=issues.length+(english?' issues':' 編');
  issues.forEach((a,i)=>{
   const b=entry(a,i);
   const key=marks[a.id]?.[2];
   const date=parent.getNotePublishDate(a);
   b.innerHTML='<time></time><span></span><i></i>';
   b.querySelector('time').dateTime=date;
   b.querySelector('time').textContent=date.slice(5).replace('-','.');
   b.querySelector('span').textContent=a.title;
   labelEntry(b,a,date);
   const icon=stamp(key);
   if(icon)b.lastChild.append(icon);
   list.append(b)
  })
 }
 browsing=true;update();size();
 reportShinpo('Shinpo Archive Open');
 if(!reduce.matches){
  const {x,y}=crate;
  arrival=binder.animate([
   {transform:`translate(${x}px,${y}px) scale(.14) rotate(-5deg)`,opacity:.75},
   {transform:'none',opacity:1}],{duration:385,easing:'cubic-bezier(.2,.78,.24,1)'})
 }
 list.focus({preventScroll:true})
}
const binder=$('binder'),plaza=$('plaza'),sheets=$('sheets');
const toBoard=english?'Return to bulletin board':'掲示板へ戻る';
$('binderCorner').setAttribute('aria-label',toBoard);
let closing=false,invited=false,arrival,crate,held=[];

function update(){
 const overlay=open||browsing;
 $('files').hidden=!browsing;
 $('files').inert=open;
 book.classList.toggle('closed',!open);
 $('paperCorner').setAttribute('aria-label',browsing?(english?'Return to back issues':'過去号へ戻る'):toBoard);
 if(plaza.inert===overlay)return;
 plaza.inert=overlay;
 life.reading(overlay);
 // A reader may pick a notice while it is still settling on the board.
 if(overlay){
  held=plaza.getAnimations({subtree:true}).filter(a=>a.playState==='running');
  held.forEach(a=>a.pause())
 }else{
  held.forEach(a=>{if(a.playState==='paused')a.play()});
  held=[]
 }
}

// Both papers use the same C3 crease. The article turns over a stationary
// ledger; the ledger finishes by settling into its box on the paving stones.
function paper(root){
 const part=name=>root.querySelector('.'+name);
 return {root,leaf:part('face'),shadow:part('shadow'),shade:part('shade'),
  flap:part('flap'),copy:part('copy'),gleam:part('gleam'),corner:part('fold')}
}
const issue=paper(book),archive=paper(binder);
function current(){return open?issue:browsing?archive:null}
function size(){
 const sheet=current();
 if(!sheet)return;
 W=sheet.root.clientWidth;H=sheet.root.clientHeight;
 if(sheet===archive){
  const r=$('bin').getBoundingClientRect(),d=$('files').getBoundingClientRect();
  crate={x:r.left+r.width/2-d.left-binder.offsetLeft-W/2,
         y:r.top+r.height/2-d.top-binder.offsetTop-H/2}
 }
}
function clearPaper(sheet){
 sheet.root.classList.remove('busy');
 sheet.root.style.transform=sheet.root.style.opacity='';
 sheet.shadow.style.opacity=sheet.leaf.style.clipPath=''
}
const clip=points=>'polygon('+points.map(q=>q.map(v=>v.toFixed(2)+'px').join(' ')).join(',')+')';
function foldShade({gleam,shade},x0,k,span){
 const angle=90-Math.atan(k)*180/Math.PI;
 const pos=Math.hypot(1,k),v=(x0-Math.min(-k*H,0))/pos;
 const grad=arr=>'linear-gradient('+angle+'deg,'+arr.map(([d,c])=>c+' '+(v+d)+'px').join(',')+')';
 gleam.style.background=grad([[-span,'#423c3000'],[-3,'#423c3006'],[0,'#423c3026']]);
 shade.style.background=grad([[-1,'#281d1400'],[0,'#281d1480'],[span*.5,'#281d1433'],[span*1.3,'#281d1400']])
}
function draw(v){
 const sheet=current();
 p=clamp(v);
 if(!sheet)return;
 if(!p||!W||!H){clearPaper(sheet);return}
 const {root,leaf,flap,copy,shade,gleam,shadow}=sheet;
 root.classList.add('busy');
 const bound=sheet===archive;
 // Keep the ledger in the hand during the pull. Start moving it towards
 // the actual box only after the gesture crosses its release threshold.
 if(bound){
  const travel=smooth(clamp((p-.3)/.7)),scale=1-.86*travel;
  // Compensate for the folded side so the remaining bundle lands over the label.
  const dx=(crate.x+side*.23*W*scale)*travel;
  binder.style.transform=`translate(${dx}px,${crate.y*travel}px) scale(${scale}) rotate(${-5*travel}deg)`;
  binder.style.opacity=1-clamp((p-.78)/.22)
 }else ghost.style.transform='translateY('+(-page.scrollTop)+'px)';
 shadow.style.opacity=1-clamp(p*5);
 const left=side<0,rev=left?'scaleX(-1)':'';
 const pt=([x,y])=>[left?W-x:x,y];
 // Start on the visible diagonal, then flatten the crease as the page turns.
 const progress=bound?p*.60:p;
 const tilt=clamp(Math.abs(at-.5)/.30);
 const start=side>0&&at>.8?smooth(Math.max(0,1-progress/.17)):0;
 const k0=(at>=.5?-1:1)*Math.min(.59,.64*W/H)*tilt*Math.min(1,progress*7,(1-progress)*5);
 const k=k0*(1-start)-start;
 const x0=(W+Math.abs(k*H))*(1-progress)-Math.max(0,k*H)-start*(bound?32:24);
 const line=y=>x0+k*y;
 const first=k===0?0:clamp((W-x0)/k,0,H),last=k===0?H:clamp(-x0/k,0,H);
 const ys=[0,first,last,H].sort((a,b)=>a-b);
 const curve=ys.map(y=>[clamp(line(y),0,W),y]);
 // Reflect the portion beyond the crease, not the visible face.
 const h=2/(1+k*k),a=1-h,b=k*h,d=1-k*k*h,e=h*x0,f=-k*e;
 const mirror=([x,y])=>[a*x+b*y+e,b*x+d*y+f];
 const yLo=k<0?first:0,yHi=k>0?first:H;
 const polygon=[[clamp(line(yLo),0,W),yLo]];
 if(last>yLo&&last<yHi)polygon.push([0,last]);
 polygon.push([clamp(line(yHi),0,W),yHi],[W,yHi],[W,yLo]);
 const matrix='matrix('+[a,b,b,d,e,f].join(',')+')';
 copy.style.transform=left?'translateX('+W+'px) scaleX(-1) '+matrix+' translateX('+W+'px) scaleX(-1)':matrix;
 leaf.style.clipPath=clip([[0,0],...curve,[0,H]].map(pt));
 flap.style.clipPath=clip(polygon.map(mirror).map(pt));
 flap.style.filter='drop-shadow(0 1px 2px #27190930)';
 foldShade(sheet,x0,k,Math.max(3,Math.sin(Math.PI*progress)*W*.077));
 gleam.style.transform=shade.style.transform=rev
}
function stop(){cancelAnimationFrame(frame);frame=0}
function ease(t){return 1-Math.pow(1-t,3)}
function smooth(t){return t*t*(3-2*t)}
function tween(to,ms,done,fn=ease){
 stop();const start=performance.now(),from=p;
 function run(t){
  const q=clamp((t-start)/ms);
  draw(from+(to-from)*fn(q));
  if(q<1)frame=requestAnimationFrame(run);
  else{frame=0;done?.()}
 }
 if(reduce.matches){draw(to);done?.()}else frame=requestAnimationFrame(run)
}
function closeShinpoLayer(){
 if(closing)return true;
 const sheet=current();
 if(!sheet)return false;
 drag=null;closing=true;
 if(!open&&arrival?.playState==='running')arrival.finish();
 if(!p){side=1;at=.93}
 if(open){
  request?.abort();
  offsets[collection()[idx].id]=page.scrollTop
 }
 const origin=open?(browsing?sheets:rack).querySelector('[data-index="'+idx+'"]'):$('bin');
 // Never send a second close to the sheet underneath a moving fold.
 tween(1,Math.max(170,(1-p)*(open?510:560)),()=>{
  clearPaper(sheet);p=0;
  if(open)open=false;else browsing=false;
  closing=false;update();size();
  origin?.focus({preventScroll:true})
 },p?ease:smooth);
 return true
}
function pick(i){
 if(open||closing)return;
 if(browsing&&arrival?.playState==='running')arrival.finish();
 stop();idx=i;fill(i);
 open=true;side=1;at=.93;update();size();draw(1);
 tween(0,510,()=>{
  page.focus({preventScroll:true});
  if(!invited){invited=true;issue.corner.classList.add('invite')}
 },smooth)
}
function reset(){drag=null;stop();draw(0)}

// Keep normal taps on links and rows native. Capture only a horizontal
// pull, so vertical scrolling never starts a page turn.
let suppressUntil=0;
document.addEventListener('pointerdown',()=>{suppressUntil=0},true);
document.addEventListener('click',e=>{
 if(e.detail&&performance.now()<suppressUntil){
  e.preventDefault();e.stopImmediatePropagation();suppressUntil=0
 }
},true);
function startPull(e){
 const sheet=current();
 if(!sheet||sheet.root!==e.currentTarget||closing||frame||drag||e.button!==0||!e.isPrimary)return;
 if(open&&e.target.closest('a,summary'))return;
 if(!open&&arrival?.playState==='running')return;
 const r=sheet.root.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top;
 if(Math.min(x,W-x)>clamp(W*.19,58,88))return;
 if(e.pointerType==='mouse')e.target.setPointerCapture(e.pointerId);
 side=x>W/2?1:-1;at=clamp(y/H,.02,.98);
 drag={id:e.pointerId,x:e.clientX,y:e.clientY,moved:false,ready:false}
}
function track(e){
 if(!drag||drag.id!==e.pointerId)return;
 const dx=(drag.x-e.clientX)*side,dy=Math.abs(e.clientY-drag.y);
 if(!drag.moved&&((dy>7&&dy>Math.abs(dx))||dx< -7)){drag=null;return}
 if(!drag.moved&&dx<6)return;
 if(!drag.moved){
  drag.moved=true;
  if(e.type==='pointermove')e.currentTarget.setPointerCapture(e.pointerId)
 }
 const f=Math.max(0,dx)/C3;
 drag.ready=dx>=C3;
 const t=Math.max(0,dx-C3)/Math.max(1,W*.83-C3);
 draw(f<=1?.30*f:Math.min(.998,.30+.70*(1-(1-clamp(t))**1.55)))
}
function release(e){
 if(!drag||drag.id!==e.pointerId)return;
 if(e.type==='lostpointercapture'&&e.target!==e.currentTarget)return;
 if(e.type==='pointerup')track(e);
 const d=drag;drag=null;
 if(!d?.moved)return;
 // A synthetic click can arrive after a reduced-motion close.
 suppressUntil=performance.now()+500;
 if(e.type==='pointerup'&&d.ready)closeShinpoLayer();
 else tween(0,190+150*p)
}
for(const sheet of [archive,issue]){
 sheet.corner.onclick=closeShinpoLayer;
 sheet.root.addEventListener('pointerdown',startPull);
 sheet.root.addEventListener('pointermove',track);
 for(const type of ['pointerup','pointercancel','lostpointercapture'])sheet.root.addEventListener(type,release)
}
document.addEventListener('keydown',e=>{
 if(!['Escape','ArrowLeft','Backspace'].includes(e.key))return;
 e.preventDefault();
 if(e.repeat)return;
 if(!closeShinpoLayer())parent.backToDestinationReturnScene('shinpo_board')
});
if(!host?.dataset.articles)location.replace('./');
else{
 var articles=JSON.parse(host.dataset.articles).map(id=>parent.getNoteArticleById(id)).filter(Boolean);
 const archiveLink=$('bin');
 if(english){
  $('way').setAttribute('aria-label','Return to Station Square');
  archiveLink.setAttribute('aria-label','Back issues · Articles in Japanese');
  rack.setAttribute('aria-label','Town Bulletin · Articles in Japanese')
 }
 $('way').onclick=()=>parent.backToDestinationReturnScene('shinpo_board');
 mount();update();life.resume();
 archiveLink.onclick=event=>{
  if(event.ctrlKey||event.metaKey||event.shiftKey||event.altKey||!issues.length)return;
  event.preventDefault();
  showBinder()
 };
 function reveal(){
  if(reduce.matches||open||browsing)return;
  // The town handles the scene transition. Only the pinned notes settle here.
  rack.querySelectorAll('.note').forEach((b,i)=>{
   b.style.transformOrigin='50% 6%';
   b.animate([{rotate:'0deg'},{rotate:(i%2?-3:3)+'deg',offset:.35},{rotate:'0deg'}],
    {duration:440,delay:100+55*i,easing:'ease-in-out'})
  })
 }
 if(parent.YUMANIWA_ARRIVAL_READY)reveal();
 else parent.addEventListener('yumaniwa:arrival-ready',reveal,{once:true});
 document.fonts.ready.then(layout);
 const viewport=new ResizeObserver(entries=>{
  if(entries.some(e=>e.target===$('vista')))layout();
  size();if(drag)reset();else if(current())draw(p)
 });
 viewport.observe($('vista'));
 viewport.observe($('desk'));
 window.addEventListener('blur',()=>{if(drag)reset()});
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&drag)reset()});
 // Signal only after the paper controls, board and station exit are wired.
 if(document.querySelector('link[rel="stylesheet"]')?.sheet){
  document.documentElement.dataset.shinpoReady='true';
  reportShinpo('Shinpo Board Open')
 }
}
