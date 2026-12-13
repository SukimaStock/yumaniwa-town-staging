// 湯間庭町 六地区 • isolated pixel study
(() => {
'use strict';
const $=id=>document.getElementById(id), view=$('view'), ctx=view.getContext('2d',{alpha:false});
const W=384,T=16,N=W/T, {floor,round,min,max,abs,sin,cos,PI,sqrt,hypot}=Math;
function layer(w=W,h=W,cpu=false){
  const c=document.createElement('canvas'); c.width=w;c.height=h;
  const d=c.getContext('2d',{willReadFrequently:cpu}); d.imageSmoothingEnabled=false;return d;
}
const world=layer(),terrain=layer(),garden=layer(),front=layer(),floorLit=layer();
const opts={extra:true,grid:false,zoom:false,compare:false,shade:true,lit:true,live:false,play:false,
  still:matchMedia('(prefers-reduced-motion: reduce)').matches};
const pack=window.PLAZA_PACK, sprites={};
const clip=(v,a=0,b=1)=>min(b,max(a,v));
let seed=72829;
function rand(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
const rn=n=>floor(rand()*n),pick=a=>a[rn(a.length)];
const sq=n=>n*n;
function rect(d,x,y,w,h,c){d.fillStyle=c;d.fillRect(round(x),round(y),w,h)}
function line(d,x,y,X,Y,c,w=1){
  const n=max(1,abs(round(X-x)),abs(round(Y-y)));
  for(let i=0;i<=n;i++)rect(d,x+(X-x)*i/n,y+(Y-y)*i/n,w,w,c);
}
function oval(d,x,y,w,h,col){
  for(let j=-h;j<=h;j++){
    const r=round(w*sqrt(1-sq(j/(h+.3))));
    rect(d,x-r,y+j,r*2+1,1,col);
  }
}
const pal=s=>s.split(' ').map(x=>'#'+x);
const trunk=pal('392c30 634130 946042 c68b56'),stone=pal('484047 796957 9e8d76 c7b697 ebd9b2');
const leaves=pal('213937 213937 31543b 426c42 426c42 699045 96ad50 96ad50 c8ce6b');
const moss=pal('213937 213937 2b5045 396d50 396d50 5b9056 87b360 87b360 c8ce6b');

// A common set of material ramps, applied before time, light and contact shadows.
// Preserve untouched images for the original-placement view and alpha hit tests.
const palette=pal([
  '181924 28242a 392d30 4b3835 604134 785039 986342 b78051 d79d62 e7ba7d f5d7a2 fff0ce',
  '252634 373644 504b50 665a56 7d6d61 958471 a99982 bbaa8d c9b99e d9cbae e8ddc0',
  '57302f 833932 ae4834 d6603e ed8348 f1ac52 f5cd70',
  '674f40 82654d 9c7955 b78f62 cba374 dcb985 e7c991 f2d99f',
  '244445 306865 458686 65a99c 96cabc c3e3c5',
  '465069 687795 90a5b6 c4cdd0 496641 708347 9fa34f bbb85b'
].join(' ')).concat([...new Set([...leaves,...moss])]).map(c=>[1,3,5].map(i=>parseInt(c.slice(i,i+2),16)));
palette.forEach((c,i)=>{c.id=i});
const mapped=new Map();
function ink(r,g,b){
  const key=(r<<16)|(g<<8)|b;
  if(mapped.has(key))return mapped.get(key);
  let best=Infinity,chosen;
  for(const color of palette){
    const delta=2*sq(r-color[0])+3*sq(g-color[1])+2*sq(b-color[2]);
    if(delta<best){chosen=color;best=delta}
  }
  mapped.set(key,chosen);return chosen;
}
const trees=[],water={x:305,y:305},sparks=[],birds=[], props=[], actors=[];
let clock=17*60+52, t=0,gust=-10,dirty=true,lastTone=-1,elapsed=0,hintEnd=0,focusUntil=0;
let camX=0,camY=0,camW=W,camH=W,drag,aim=null,stamp=0;
const spawn=TOWN_SCENE_MAPS.station_plaza.spawnPoints.default;
const startAt={x:spawn.x*T+8,y:(spawn.y+1)*T,dir:['','down','left','up','right'].indexOf(spawn.dir)};
const player={...startAt,path:[],stride:0,walk:false,kind:'player',start:-5};
const reduced=()=>opts.still;
const baseHint=()=>opts.compare?'原画を表示中':opts.zoom?'ドラッグで見回す':'道をタップして歩く　・　気になるものに触れる';
function hint(s,sec=2.7){$('hint').textContent=s;hintEnd=elapsed+sec}
function loadImage(url){
  return new Promise((resolve,reject)=>{
    const im=new Image();im.onload=()=>resolve(im);im.onerror=()=>reject(Error(url));
    im.src=url.startsWith('data:')?url:pack?pack[url.split('?')[0]]:'../../'+url;
  });
}
// Decode once. Each sprite is a table of palette indices, with alpha zero reserved for air.
function indexArt(im,w,h){
  const src=layer(im.width,im.height);src.drawImage(im,0,0);
  const bytes=src.getImageData(0,0,im.width,im.height).data;
  const ids=new Uint16Array(w*h), colors=[[0,0,0]],seen=new Map();
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const i=4*(min(im.height-1,floor((y+.5)*im.height/h))*im.width+floor((x+.5)*im.width/w));
    if(bytes[i+3]<128)continue;
    const rgb=ink(bytes[i],bytes[i+1],bytes[i+2]);
    const k=(rgb[0]<<16)|(rgb[1]<<8)|rgb[2];
    if(!seen.has(k)){seen.set(k,colors.length);colors.push(rgb)}
    ids[y*w+x]=seen.get(k);
  }
  return {im,w,h,colors,ids,d:layer(w,h)};
}
// The JPEG's 2x2 samples become one ground dot. Separate sand and stone by chroma.
function ground(im){
  if(im.width!==W*2||im.height!==W*2)throw Error('駅前の地面は768×768で用意してください');
  const d=layer(im.width,im.height);d.drawImage(im,0,0);
  const a=d.getImageData(0,0,im.width,im.height).data;
  const sand=pal('795b44 957453 ab895f bf996b caa675 d3b27e dbbb87 e5c891 eccf98 f2d8a2 f9e1ad');
  const pave=pal('65524a 796457 8d7763 a18e77 b09e85 c1b298 d0c1a5 dfcfb0 ebd9b5 f2e5c4');
  for(let y=0;y<W;y++)for(let x=0;x<W;x++){
    const j=4*(floor(y*im.height/W)*im.width+floor(x*im.width/W));
    const chan=k=>(a[j+k]+a[j+k+4]+a[j+k+im.width*4]+a[j+k+im.width*4+4])/4;
    const r=chan(0),g=chan(1),b=chan(2), rock=r-b<55;
    const c=rock?pave[clip(round((g-104)/14),0,9)]:sand[clip(round((g-116)/12),0,10)];
    rect(terrain,x,y,1,1,c);
  }
  for(let i=0;i<320;i++){
    const x=rn(W),y=rn(W);
    if((x<78||x>305)&&y>140&&y<224||y>261&&x>156&&x<226)continue;
    rect(terrain,x,y,1+rn(2),1,pick(['#8d5b3d47','#fff0b757','#b68f604d']));
  }
}
// Short connected leaf clusters. Keep highlights in groups rather than single pixels.
function tuft(d,x,y,r,p,level){
  const h=max(2,round(r*.68)),k=clip(level,2,7);
  for(let j=-h;j<=h;j++){
    const span=round(r*sqrt(1-sq(j/(h+.5))))+rn(2);
    const cut=j>h*.76?2:j>h*.40?1:0;
    rect(d,x-span,y+j,span*2,1,p[k-cut]);
    if(j<h*.3){
      const shine=round(span*(.86-j/h*.67));
      rect(d,x-span,y+j,shine+rn(2),1,p[min(8,k+1)]);
    }
  }
  for(let i=0;i<round(r*.59);i++){
    const X=x+rn(r+2)-r*.58,Y=y+rn(h)-h*.64;
    const color=p[clip(k+(i%2===0?2:-1),1,8)];
    rect(d,X,Y,3,1,color);rect(d,X+1,Y-1,3,1,color);
  }
}
function bush(d,x,y,r,p,flowers=false){
  oval(d,x,y,r+2,3,'#423c365f');
  oval(d,x,y-r*.42,r,round(.51*r),p[0]);
  for(let i=0;i<5;i++){
    const dx=(i/2-1)*r*.76,dy=-sqrt(sq(r)-sq(dx))*.58+rn(4);
    tuft(d,x+dx,y+dy,max(3,round(r*.38)+rn(2)),p,4+rn(2));
  }
  if(flowers)for(let i=0;i<r*.27;i++){
    const X=x+rn(r*1.55)-r*.77,Y=y-rn(r*.52)-r*.35;
    const col=pick(['#e69a73','#c76c57','#e5cba3']);
    rect(d,X-1,Y,3,2,'#724e45');rect(d,X-1,Y,3,1,col);rect(d,X,Y-1,1,1,'#ffedac');
  }
}
function tree(x,y,r,p=leaves){
  const d=layer(r*2+16,2*r+32),cx=r+8,cy=r+5,base=d.canvas.height-3;
  const bend=rn(6)-3;
  for(let i=0;i<5;i++){
    const X=cx+round((i-2)*r*.28);
    line(d,cx-2,base-10,X,cy+rn(10),trunk[0],4);
    line(d,cx,base-10,X+1,cy+rn(10),trunk[1],2);
  }
  for(let j=0;j<base-cy;j++){
    const w=3+(j<6?round((6-j)*.7):0),X=cx+bend*sin(j*.08);
    rect(d,X-w,base-j,w*2+1,1,trunk[0]);rect(d,X-w+1,base-j,w+1,1,trunk[1]);
    if(rn(6))rect(d,X-w+1,base-j,rn(2)+1,1,trunk[2]);
  }
  // Broad shadow and three broken clusters, with a common upper-left sun.
  oval(d,cx,cy+3,r-3,round(r*.8),p[0]);
  for(let ring=0;ring<3;ring++){
    const count=[13,9,5][ring],offset=rand();
    for(let j=0;j<count;j++){
      const a=2*PI*(j+offset)/count;
      const dx=r*(.75-ring*.24)*cos(a),dy=r*((.62-ring*.16)*sin(a)-ring*.12);
      const radius=round(r*(.25+ring*.035))+rn(3);
      const y=cy+round(dy)+rn(5)-1;
      tuft(d,cx+round(dx),y,radius,p,clip(3+ring+rn(2)-round((dx*.52+dy)*2/r),2,6));
    }
  }
  for(let i=0;i<r;i++){
    const X=cx+rn(r*1.44)-r*.72,Y=cy+rn(r*1.12)-r*.58;
    const c=p[clip(4+rn(3)-round((X+Y-cx-cy)*2/r),1,8)];
    rect(d,X,Y,3,1,c);rect(d,X+1,Y-1,3,1,c);
  }
  trees.push({kind:'tree',x:x-cx,y:y-base,foot:y,r,p,cx:x,cy:y-base+cy,art:indexArt(d.canvas,d.canvas.width,d.canvas.height),start:-12});
}
function fence(d,x,y,n){
  for(let i=0;i<n;i++){
    const X=x+i*12;
    rect(d,X,y-19,12,19,'#615043');rect(d,X+1,y-18,11,12,'#b7986b');
    for(let j=0;j<3;j++){
      rect(d,X+1+j*4,y-16,3,12,pick(['#956441','#a36f46','#865b42']));
      rect(d,X+1+j*4,y-16,1,11,'#bf8956');
    }
    rect(d,X,y-2,12,2,'#493d35');rect(d,X+1,y-3,11,1,'#d5bb91');
    rect(d,X,y-22,12,5,'#373435');rect(d,X,y-21,12,2,'#625b57');
    for(let j=0;j<3;j++)rect(d,X+j*4,y-22,2,3,'#8a8171');
    if(i%4===0){rect(d,X,y-22,4,22,'#43342e');rect(d,X+1,y-20,2,19,'#855e42');rect(d,X-1,y-24,6,3,'#635851');rect(d,X-1,y-24,6,1,'#aba590')}
  }
}
function scenery(){
  const d=garden;
  // Planted edges end before the four walkable approaches.
  for(let y=0;y<W;y++)for(let x=0;x<W;x++){
    const f=y<140?min(106-y,max(135-x,x-250)):min(y-250,max(109-x,x-258));
    const n=f+sin(x*.09)*4+cos(y*.18)*3+round(sin((x-y)*.44)*1.5);
    if(n<0)continue;
    const k=clip(floor(n/3),0,5);
    rect(d,x,y,1,1,['#ac955e','#b6a955','#adab4e','#a5a747','#99a448','#939f47'][k]);
    if(!rn(138))rect(d,x,y,2,1,pick(['#7e8b40','#b5b94f','#d7c15f']));
    if(!rn(217)){line(d,x,y,x-1,y-2,'#6e8539');line(d,x+1,y,x+2,y-3,'#8b993c');rect(d,x+1,y-1,1,1,'#edd873')}
  }
  // Stone-lined spring.
  for(let j=0;j<6;j++)for(let i=0;i<6;i++){
    const x=249+i*16+(j%2)*5,y=267+j*12;
    if((i===0||i===5)&&(j===0||j===5))continue;
    rect(d,x,y,16,12,stone[1]);rect(d,x+1,y,15,11,stone[2]);rect(d,x+2,y+1,13,9,pick([stone[3],'#b6aa91','#cbb994']));
    rect(d,x+2,y,12,1,stone[4]);rect(d,x+rn(10)+2,y+rn(6)+2,2,1,stone[2]);
  }
  for(const [x,y,n] of [[-4,85,10],[268,85,10],[261,264,11],[-3,267,8]])fence(d,x,y,n);
  for(const [x,y,n] of [[0,89,6],[306,93,5],[0,253,5],[273,267,8],[234,400,10],[345,328,3]]){
    for(let i=0;i<n;i++)bush(d,x+i*16,y+rn(7),10+rn(7),pick([leaves,moss]),!rn(3));
  }
  for(const [x,y,r,p] of [[-4,49,34,1],[41,43,32],[87,37,28,1],[117,69,27],[62,76,34],[8,83,30,1],
    [268,54,31],[308,43,32,1],[358,46,39],[382,91,37,1],[331,77,29],[11,280,23],[377,281,23],[359,333,35,1],[376,399,44],[316,411,36,1],[265,423,41]]){
    tree(x,y,r,p?moss:leaves);
  }
  for(let i=0;i<8;i++)bush(front,234+i*20,382+rn(9),13+rn(7),i%2?leaves:moss,i%3===0);
  for(let i=0;i<7;i++)bush(front,5+rn(10),280+i*19,12+rn(6),leaves,i===3);
  // Stone basin, thin coping, timber water spout.
  const {x,y}=water;
  oval(d,x,y+9,29,11,'#4a403c66');
  for(let i=8;i>=0;i--)oval(d,x,y+i,26,11,i===8?stone[0]:i===0?stone[4]:i===1?stone[1]:stone[2]);
  for(let i=-24;i<26;i+=5){
    let j=round(sqrt(1-sq(i/26))*11);rect(d,x+i,y+j+2,1,6,stone[1]);rect(d,x+i+1,y+j+2,1,4,stone[3]);
  }
  oval(d,x,y,23,9,stone[0]);oval(d,x,y+1,22,8,'#29535a');oval(d,x,y+2,20,7,'#407e7b');
  oval(d,x-2,y+3,17,5,'#59a29a');rect(d,x-15,y+5,8,1,'#9cccb1');
  for(let i=0;i<3;i++){
    rect(d,x-17+i,y-27+i,7-i*2,23-i,pal('49442e 72773a acc45b')[i]);
    rect(d,x-15,y-22+i,16,5-i*2,pal('4c4227 878843 d7c362')[i]);
  }
  rect(d,x-17,y-13,7,2,'#5d4b32');rect(d,x-2,y-20,3,3,'#403f31');
  for(const [x,y] of [[261,329],[332,346],[350,349],[248,360],[17,251],[73,251],[104,88]])bush(d,x,y,12,leaves,true);
}

// Local solar time, sampled in minutes. RGB gain and toe keep the outlines readable.
const sky=[
 [0,.27,.35,.56,6,12,33],[255,.27,.35,.56,6,12,33],
 [300,.62,.56,.75,27,22,39],[355,.95,.77,.72,26,17,20],
 [440,1,.97,.92,6,7,6],[700,1,1,1,0,0,0],[910,1,.96,.89,4,1,3],
 [990,1.06,.93,.76,7,1,1],[1050,1.08,.83,.65,12,3,9],
 [1100,.69,.57,.68,15,8,25],[1140,.39,.43,.66,8,11,31],
 [1215,.29,.37,.59,6,12,33],[1440,.27,.35,.56,6,12,33]];
function skyAt(m){
  let j=1;while(j<sky.length-1&&m>sky[j][0])j++;
  const a=sky[j-1],b=sky[j];return a.map((v,i)=>v+(b[i]-v)*clip((m-a[0])/(b[0]-a[0])));
}
let tone=skyAt(clock),night=0;
const tint=(r,g,b)=>[min(255,r*tone[1]+tone[4]),min(255,g*tone[2]+tone[5]),min(255,b*tone[3]+tone[6])];
const tintHex=c=>'rgb('+tint(...[1,3,5].map(k=>parseInt(c.slice(k,k+2),16))).map(round).join(',')+')';
function paint(a){
  const im=a.buffer||(a.buffer=a.d.createImageData(a.w,a.h)),b=im.data;
  const lift=a.lift?night*a.lift:0;
  const shades=a.colors.map(rgb=>{
    const c=tint(...rgb);
    if(a.hero&&night>.01){
      const lum=(rgb[0]+rgb[1]+rgb[2])/3;
      return c.map((v,i)=>v+night*clip((lum-13)/44)*([30,34,38][i]+lum*.14));
    }
    return lift?c.map((v,i)=>v+(rgb[i]-v)*lift):c;
  });
  for(let k=0;k<a.ids.length;k++){
    const id=a.ids[k]; if(!id)continue;
    const rgb=shades[id];b[k*4]=rgb[0];b[k*4+1]=rgb[1];b[k*4+2]=rgb[2];b[k*4+3]=255;
  }
  a.d.putImageData(im,0,0);
}
function shadow(d,p){
  const tree=p.kind==='tree',a=p.art;
  const x=tree?p.cx:p.x+a.w/2,y=tree?p.foot:p.y+a.h-2;
  const dir=clip((720-clock)/310,-1,1);
  const h=tree?p.r*1.35:a.h*.52,reach=dir*(.08+abs(dir)*.68);
  if(tree){
    oval(d,x+reach*h,y+h*.31,p.r,round(p.r*.41),'#443b56');
    for(let j=0;j<58;j++){
      const angle=j*2.4,s=sin(j*25)*.13+.92;
      oval(d,x+reach*h+cos(angle)*p.r*s,y+h*.31+sin(angle)*p.r*.43*s,2+round(s*3),2,'#443b56');
    }
    line(d,x-2,y,x+reach*h,y+h*.31,'#443b56',4);
  }else{
    for(let j=0;j<a.h;j+=2){
      const dy=a.h-1-j;
      d.drawImage(a.d.canvas,0,j,a.w,2,round(p.x+dy*reach*.72),round(y+dy*.26),a.w,1);
    }
  }
}
const shadeLayer=layer(),back=layer(W,W,true);
const litData=floorLit.createImageData(W,W);
let baseExtra=null,baseData;
function prepare(){
  lastTone=floor(clock);tone=skyAt(lastTone);
  if(zone==='hall')tone=tone.map((v,i)=>i===0?v:i<4?.54+v*.46:v*.46);
  night=clip((.95-tone[2])*1.65);
  const scene=opts.extra?props.concat(trees):props;
  if(baseExtra!==opts.extra){
    const slot=opts.extra?'decorated':'plain';
    if(!current.cache[slot]){
      back.drawImage(terrain.canvas,0,0);
      if(opts.extra)back.drawImage(garden.canvas,0,0);
      const rgba=back.getImageData(0,0,W,W).data;
      const ids=new Uint8Array(W*W);
      for(let i=0;i<rgba.length;i+=4){
        ids[i/4]=ink(rgba[i],rgba[i+1],rgba[i+2]).id;
      }
      current.cache[slot]=ids;
    }
    baseData=current.cache[slot];baseExtra=opts.extra;
  }
  const im=litData,b=im.data;
  const colors=palette.map(rgb=>tint(...rgb));
  for(let i=0;i<baseData.length;i++){
    const c=colors[baseData[i]],k=i*4;
    b[k]=c[0];b[k+1]=c[1];b[k+2]=c[2];b[k+3]=255;
  }
  floorLit.putImageData(im,0,0);
  for(const art of current.art)paint(art);
  if(opts.extra){for(const tr of trees)paint(tr.art);paint(foreground)}
  if(opts.shade){
    const d=shadeLayer;d.clearRect(0,0,W,W);
    for(const p of scene)shadow(d,p);
    d.globalCompositeOperation='source-in';rect(d,0,0,W,W,'#302343');d.globalCompositeOperation='source-over';
    floorLit.globalAlpha=.21*(1-night);floorLit.drawImage(d.canvas,0,0);floorLit.globalAlpha=1;
    for(const p of scene){
      const a=p.art;
      oval(floorLit,p.kind==='tree'?p.cx:p.x+a.w/2,p.foot-2,p.kind==='tree'?12:p.kind==='lamp'||p.kind==='post'?7:floor(a.w*.43),2,'#211c3657');
    }
  }
  for(const p of props){
    p.power=opts.lit?max(clip((clock-p.on)/18),clip((362-p.order*3-clock)/16)):0;
    if(!p.power)continue;
    if(p.kind==='lamp')glow(floorLit,p.x+15,p.y+54,45,27,p.power*.68);
    if(p.kind==='station')glow(floorLit,p.x+64,p.y+121,58,16,p.power*.58);
  }
  if(zone!=="station")scenes.lighting(floorLit);
  actors.length=0;actors.push(...scene,player);dirty=false;
}
// Integer scanlines for light, including the light touching the paving.
const halos=new Map();
function glow(d,x,y,w,h,alpha){
  if(!opts.lit||alpha<=0)return;
  const key=w*100+h;
  if(!halos.has(key)){
    const a=layer(2*w+1,2*h+1),im=a.createImageData(2*w+1,2*h+1);
    for(let i=-h;i<=h;i++)for(let j=-w;j<=w;j++){
      const k=((i+h)*(w*2+1)+j+w)*4;
      const radius=sq(i/h)+sq(j/w);
      // A softer falloff for reflected light than for the small emitting core.
      const edge=((i+j)&1)?.017:-.017;
      const falloff=max(0,1-sqrt(radius)+edge);
      const strength=w>20?round(falloff*falloff*9)/12:round(falloff*falloff*8)/8;
      im.data[k]=255;im.data[k+1]=159;im.data[k+2]=72;im.data[k+3]=round(255*strength);
    }
    a.putImageData(im,0,0);halos.set(key,a.canvas);
  }
  d.save();d.globalCompositeOperation='lighter';d.globalAlpha=clip(alpha);
  d.drawImage(halos.get(key),round(x)-w,round(y)-h);d.restore();
}
const age=p=>elapsed-p.start;
const power=p=>age(p)<1.5?sin(PI*age(p)/1.5):0;
function breeze(offset){
  if(reduced())return 0;
  const s=elapsed-gust-offset*.0017;
  const step=floor(t*8)/8;
  return sin(step*1.8+offset*.03)*(.34+.29*sin(step*.83))+((s>0&&s<2.8)?sin(s*PI/2.8)*(1.45+.46*sin(s*8)):0);
}
function flutter(p,amount,limit){
  const a=p.art,im=a.d.canvas;
  let prev=0,dx=round(amount*1.8);
  for(let j=1;j<=limit&&dx!==0;j++){
    const next=round(amount*sq(1-j/limit)*1.8);
    if(next===dx)continue;
    world.drawImage(im,0,prev,a.w,j-prev,p.x+dx,p.y+prev,a.w,j-prev);
    prev=j;dx=next;
  }
  world.drawImage(im,0,prev,a.w,a.h-prev,p.x,p.y+prev,a.w,a.h-prev);
}
function pane(x,y,w,h,gain){
  world.globalAlpha=clip(gain);
  rect(world,x,y,w,h,'#ec974a');rect(world,x,y+1,w,h-1,'#ffce69');
  rect(world,x,y+1,1,max(1,h-2),'#fff5ab');world.globalAlpha=1;
}
function station(p){
  const {x,y}=p,q=power(p),gain=p.power,door=reduced()?0:round(7*min(1,q*2.3));
  if(gain){
    for(const [xx,w] of [[22,10],[96,4],[101,3]]){
      for(const [yy,h] of [[81,2],[86,7]])pane(x+xx,y+yy,w,h,gain);
      glow(world,x+xx+2,y+87,15,16,gain*.24);
    }
    for(const [xx,w] of [[50,6],[57,5],[65,5],[72,5]])for(const [yy,h] of [[79,4],[86,8]])pane(x+xx,y+yy,w,h,gain);
    glow(world,x+63,y+87,27,23,gain*.29);
  }
  if(door){
    rect(world,x+63-door,y+78,door*2,30,'#34232b');
    rect(world,x+64-door,y+79,door*2-2,27,gain>.4?'#d38843':'#6a4a35');
    rect(world,x+64-door,y+81,door*2-2,13,gain>.4?'#ffdb73':'#946444');
    rect(world,x+63-door,y+98,door*2,1,'#573a30');
    glow(world,x+63,y+107,door*3,7,gain*q*.63);
  }
}
function prop(p){
  const a=p.art,{x,y,kind}=p,q=power(p),s=age(p);
  if(opts.compare){world.drawImage(a.im,x,y,a.w,a.h);return}
  if(kind==='tree'||kind==='pot'){
    flutter(p,breeze(x)+(reduced()?0:q*sin(s*13)*2.5),kind==='tree'?a.h-17:18);return;
  }
  if(kind==='bench'&&q&&!reduced()){
    world.drawImage(a.d.canvas,0,0,a.w,35,x,y+round(1.6*q),a.w,35);
    world.drawImage(a.d.canvas,0,35,a.w,a.h-35,x,y+35,a.w,a.h-35);
  }else world.drawImage(a.d.canvas,x,y);
  if(kind==='station')station(p);
  if(zone!=='station')scenes.detail(p,q);
  if(kind==='lamp'){
    const k=opts.lit?max(p.power,q*(reduced()?.35:.92)):0;
    if(k){
      pane(x+11,y+13,1,4,k);pane(x+13,y+13,3,5,k);pane(x+17,y+13,1,4,k);
      glow(world,x+14,y+15,16+round(q*6),16+round(q*6),k*(.52+.43*q));
    }else{rect(world,x+13,y+13,3,5,tintHex('#dfd5ad'));rect(world,x+14,y+13,1,3,tintHex('#fff4d6'))}
  }
  if(kind==='post'&&q){
    rect(world,x+11,y+5,10,2,'#361a23');
    const dy=reduced()?0:round(10*(1-clip(s/.62)));
    if(s<.75){
      const h=min(6,dy);rect(world,x+11,y+6-dy,10,h,'#fff1ce');
      if(dy>4){line(world,x+11,y+6-dy,x+16,y+9-dy,'#ad7953');line(world,x+16,y+9-dy,x+20,y+6-dy,'#ad7953')}
    }
    rect(world,x+11,y+4,10,1,'#ffa97c');
  }
  if(kind==='board'||kind==='sign'||kind==='map'){
    const [sx,sy,w,h]=kind==='board'?[13,45,9,13]:kind==='map'?[33,26,8,10]:[10,5,12,14];
    const flap=round(max(0,(reduced()?0:breeze(x))*.88+q*5));
    if(flap&&kind!=='map'){
      for(let i=0;i<flap;i++)rect(world,x+sx+w-flap+i,y+sy+h-i,flap-i,1,tintHex('#fff0be'));
      rect(world,x+sx+w-1,y+sy+h-flap,1,flap,tintHex('#9e744e'));
    }
    if(q&&kind==='map'){
      rect(world,x+sx,y+sy+3,3,3,'#df513b');rect(world,x+sx+1,y+sy+4,1,1,'#fffebf');
      glow(world,x+sx+1,y+sy+4,9,8,q*.63);
    }
  }
}
function spring(){
  const x=water.x,y=water.y;
  const a=floor(t*6),col=tintHex('#c7f1d4'),dk=tintHex('#79c6ae');
  rect(world,x-1,y-17,2,17,dk);
  for(let j=0;j<16;j++)if((j-a+24)%6<3)rect(world,x,y-16+j,1,1,col);
  for(let j=0;j<3;j++){
    const w=(a+j*6)%18,h=round(w*.27);
    rect(world,x-w,y+1,w>5?2:1,1,col);rect(world,x+w,y+1,1,1,col);
    rect(world,x-round(w*.4),y+1+h,round(w*.6),1,dk);
    rect(world,x+1,y+1-h,round(w*.6),1,dk);
  }
  for(let i=0;i<6;i++)rect(world,x-14+(i*7)%28,y+2+round(sin(i*4+a*.25)*4),2,1,i%3?dk:col);
}

function leaf(x,y,p=leaves,k=1){
  if(sparks.length>=180)return;
  sparks.push({x,y,vx:rand()*19+8,vy:rand()*10+7,life:rand()*2.2+2,s:rand()*6,p:pick(p.slice(4,8)),k});
}
function burst(x,y){
  for(let i=0;i<7;i++)sparks.push({x,y,vx:rn(54)-26,vy:-30-rn(45),life:.5+rand()*.4,s:0,p:'#e3ffef',k:2});
}
function wind(){
  gust=elapsed;
  if(opts.extra&&!reduced())for(const p of trees)if(!rn(2))leaf(p.cx+rn(30)-15,p.cy+rn(12),p.p);
}
function animate(dt){
  if(!reduced()&&!opts.compare){
    t+=dt;
    if(t>1&&elapsed-gust>32&&opts.extra&&zone!=='hall')wind();
    for(let j=sparks.length-1;j>=0;j--){
      const s=sparks[j];s.life-=dt;s.s+=dt*5;
      if(s.life<=0||s.k===2&&s.y>water.y+4){sparks.splice(j,1);continue}
      s.x+=dt*(s.vx+(s.k===1?16*cos(s.s):0));s.y+=dt*s.vy;
      if(s.k===2)s.vy+=dt*190;
    }
  }
  if(opts.extra&&!opts.compare)for(const b of birds){
    if(hypot(player.x-b.x,player.y-b.y)<24&&player.walk&&b.land<elapsed)scatter(b);
    const f=clip((elapsed-b.start)/.96);
    if(f<1){b.x=b.sx+(b.tx-b.sx)*f;b.y=b.sy+(b.ty-b.sy)*f}
    else{b.x=b.tx;b.y=b.ty}
    b.z=reduced()?0:round(25*sin(PI*f));
    if(!reduced()&&elapsed>b.land+3){
      b.land=elapsed+rand()*6;b.dir=rand()<.5?-1:1;
      if(hypot(b.x-b.ox,b.y-b.oy)>15&&hypot(b.ox-player.x,b.oy-player.y)>35)scatter(b,true);
    }
  }
}
function scatter(b,home=false){
  if(elapsed-b.start<1)return;
  b.sx=b.x;b.sy=b.y;b.tx=home?b.ox:(b.x>190?120+rn(40):234+rn(36));b.ty=home?b.oy:184+rn(28);
  b.dir=Math.sign(b.tx-b.x)||1;b.start=elapsed;b.land=elapsed+1;
  if(reduced())b.start-=1;
}
function pigeon(b){
  const x=round(b.x),y=round(b.y-b.z),d=b.dir,w=b.z?round(sin(t*30)*4):0;
  const c=tintHex('#454452'),l=tintHex('#a19f9a'),h=tintHex('#eee3c7');
  if(opts.shade)oval(world,x,b.y,4,1,'#422f4566');
  world.save();world.translate(x,y);world.scale(d,1);
  rect(world,-2,-2,1,2,'#b46740');rect(world,1,-2,1,2,'#b46740');
  rect(world,-4,-5,7,4,c);rect(world,-6,-5,3,2,c);rect(world,-3,-5,6,3,l);
  const peck=!b.z&&!reduced()&&sin(t*1.6+b.ox)>.94;
  const Y=peck?-5:-9;
  rect(world,1,Y+1,4,-Y-2,c);rect(world,2,Y,2,2,c);rect(world,3,Y+1,1,1,h);rect(world,5,Y+2,2,1,tintHex('#ea9954'));
  rect(world,1,Y+3,3,1,tintHex('#518579'));
  rect(world,-4,-5+w,5,2,h);rect(world,-3,-4+w,3,1,l);
  if(b.z)line(world,-3,-4,0,-5+w,l,2);
  world.restore();
}
function hero(){
  const {x,y,walk,stride,dir}=player;
  const moving=walk&&!reduced(),step=moving&&(floor(stride/6)%2===1);
  const a=sprites[(step?'walk':'stand')+dir];
  if(opts.shade&&!opts.compare)oval(world,x,y-2,9,2,'#35283f7a');
  const X=round(x)-16,Y=round(y)-32-(step?1:0);
  world.drawImage(opts.compare?a.im:a.d.canvas,X,Y,32,32);
  if(opts.compare||!opts.lit)return;
  // A warm rim follows the figure across a lamp's pool.
  for(const p of props)if(p.kind==='lamp'){
    const side=p.x+15>x?1:-1;
    const strength=max(p.power,power(p))*clip(1-hypot((p.x+15-x)/45,(p.y+54-y)/28));
    if(!strength)continue;
    world.globalAlpha=strength;
    for(let i=4;i<25;i++){
      for(let j=0;j<32;j++){
        const k=side>0?31-j:j;
        if(a.ids[32*i+k]){rect(world,X+k,Y+i,1,1,'#ffcf78');break}
      }
    }
    world.globalAlpha=1;
  }
}
function render(){
  if(dirty||(!opts.play?lastTone!==floor(clock):abs(lastTone-clock)>=5))prepare();
  if(opts.compare)world.drawImage(raw,0,0,W,W);
  else{
    world.drawImage(floorLit.canvas,0,0);
    if(opts.extra&&zone==='station')spring();
    if(zone!=='station')scenes.below();
    for(const p of props)if(opts.lit&&p.kind==='lamp'&&power(p))glow(world,p.x+15,p.y+54,37,20,power(p)*.42);
  }
  if(aim&&!opts.compare){
    const {x,y}=aim;for(const i of [-1,1])for(const j of [-1,1]){
      rect(world,x+i*6-(i>0?3:0),y+j*5,4,1,'#fff5cc');
      rect(world,x+i*6,y+j*5-(j>0?2:0),1,3,'#fff5cc');
    }
  }
  player.foot=player.y;
  actors.sort((a,b)=>a.foot-b.foot||(a===player?1:b===player?-1:a.order-b.order));
  for(const a of actors){
    if(a===player)hero();
    else if(a.kind!=='tree'||!opts.compare)prop(a);
  }
  if(opts.extra&&!opts.compare){
    world.drawImage(foreground.d.canvas,0,0);
    for(const b of birds)pigeon(b);
    if(!reduced()){
      for(const s of sparks){
        const c=tintHex(s.p);rect(world,s.x,s.y,2,1,c);
        if(s.k===1)rect(world,s.x+sin(s.s),s.y-1,2,1,c);
      }
      if(night>.4&&opts.lit&&zone==='station')for(let j=0;j<4;j++){
        const x=(j%2?298:10)+j*13%64+sin(t*.64+j)*13,y=(j%3?58:322)+cos(t*.56+j*4)*14;
        const a=max(0,sin(t*1.6+j*43))*night;
        if(a>.12){glow(world,x,y,4,4,a*.58);rect(world,x,y,1,1,'#fff99d')}
      }
    }
  }
  if(zone!=='station'&&!opts.compare)scenes.above();
  if(opts.grid)for(let y=0;y<N;y++)for(let x=0;x<N;x++){
    if(walkable[y*N+x])rect(world,x*T,y*T,T,T,'#6be2cb3a');
    rect(world,x*T,y*T,T,1,'#fffbe55e');rect(world,x*T,y*T,1,T,'#fffbe55e');
  }
  if(!opts.compare)drawWays();
  ctx.imageSmoothingEnabled=false;
  ctx.drawImage(world.canvas,camX,camY,camW,camH,0,0,view.width,view.height);
}
const walkable=new Uint8Array(N*N);
// Mark only the connected component reached from the canonical entrance.
// In the source map, tiles behind the closed pass and shop roofs are isolated.
function reachable(origin){
  const start=origin.y*N+origin.x,open=[start],seen=new Uint8Array(N*N);
  if(!walkable[start])throw Error('Blocked entrance: '+zone);
  seen[start]=1;
  for(let i=0;i<open.length;i++){
    const u=open[i];
    for(const k of [u-N,u+N,u-1,u+1])if(walkable[k]&&!seen[k]&&abs(k%N-u%N)<=1){
      seen[k]=1;open.push(k);
    }
  }
  walkable.set(seen);
}
function buildGrid(){
  walkable.fill(0);
  const {passableRects,blockedRects,blockedPoints,props:stationPlazaProps}=current.map;
  for(const [group,value] of [[passableRects,1],[blockedRects,0]]){
    for(const {x,y,w,h} of group)for(let j=y;j<y+h;j++)walkable.fill(value,j*N+x,j*N+x+w);
  }
  for(const p of blockedPoints)walkable[p.y*N+p.x]=0;
  for(const p of stationPlazaProps){
    const c=p.collision;if(!p.enabled||!c?.enabled)continue;
    const x=p.x+p.w*c.x,y=p.y+p.h*c.y,w=max(1/T,c.w*p.w),h=max(1/T,c.h*p.h);
    let n=0;
    for(let j=floor(y);j<Math.ceil(y+h);j++)for(let i=floor(x);i<Math.ceil(x+w);i++){
      if(i+.5>=x&&i+.5<=x+w&&j+.5>=y&&j+.5<=y+h){walkable[j*N+i]=0;n++}
    }
    if(!n)walkable[floor(y+h/2)*N+floor(x+w/2)]=0;
  }
}
const center=i=>({x:(i%N)*T+8,y:(floor(i/N)+1)*T});
function go(x,y){
  pending=null;
  const way=exitAt(x,y);
  if(way){
    pending=way;
    const lane=floor((way.vertical?x:y)/T)*T+8;
    const X=way.vertical?lane:way.edge,Y=way.vertical?way.edge:lane;
    if(walkable[floor(Y/T)*N+floor(X/T)]){x=X;y=Y}
    else{x=way.x;y=way.y}
  }
  const start=clip(round((player.y-T)/T),0,N-1)*N+clip(floor(player.x/T),0,N-1);
  const prev=new Map([[start,-1]]),queue=[start];
  let dest=start,best=Infinity;
  for(let j=0;j<queue.length;j++){
    const u=queue[j],v=center(u),d=sq(x-v.x)+sq(y-v.y+8);
    if(d<best){best=d;dest=u}
    for(const k of [u-N,u+N,u-1,u+1]){
      if(!walkable[k]||prev.has(k)||abs(k%N-u%N)>1)continue;
      prev.set(k,u);queue.push(k);
    }
  }
  const path=[];
  for(let i=dest;i>=0;i=prev.get(i))path.unshift(center(i));
  if(path[0].x===player.x&&path[0].y===player.y)path.shift();
  if(hintEnd){hintEnd=0;$('hint').textContent=baseHint()}
  player.path=path;aim=path.length?{x:center(dest).x,y:center(dest).y-8}:null;
  focusUntil=0;
  if(pending&&best>1)pending=null;
}
function move(dt){
  let delta=dt*78;
  while(player.path.length&&delta>0){
    const a=player.path[0],dx=a.x-player.x,dy=a.y-player.y,l=hypot(dx,dy);
    if(l>0)player.dir=abs(dx)>abs(dy)?dx>0?4:2:dy>0?1:3;
    player.stride+=min(l,delta);
    if(l<=delta){player.x=a.x;player.y=a.y;player.path.shift();delta-=l}
    else{player.x+=delta*dx/l;player.y+=delta*dy/l;delta=0}
  }
  player.walk=player.path.length>0;if(!player.walk)aim=null;
  if(!player.walk&&pending&&!drag){
    const e=pending;pending=null;
    enter(idFor(e.target),e.targetSpawn);return;
  }
  if(opts.zoom&&!drag&&elapsed>=focusUntil){
    const dx=player.x-camX-camW/2,dy=player.y-14-camY-camH/2;
    camera(camX+Math.sign(dx)*min(max(0,abs(dx)-27),max(1,round(dt*150))),camY+Math.sign(dy)*min(max(0,abs(dy)-34),max(1,round(dt*150))));
  }
}
const names={map:'観光案内板',board:'掲示板',pot:'植木鉢',bench:'ベンチ',lamp:'街灯',station:'湯間庭駅',post:'郵便ポスト',sign:'更新記録の立て札',tree:'木'};
function tap(x,y){
  if(exitAt(x,y)){go(x,y);return}
  if(opts.compare){go(x,y);return}
  if(opts.extra){
    for(const b of birds)if(hypot(b.x-x,b.y-b.z-5-y)<12){scatter(b);return}
    if(zone==='station'&&abs(x-water.x)<26&&y>water.y-26&&y<water.y+19){
      if(!reduced()&&sparks.length<175)burst(water.x,water.y);
      hint('手水鉢　・　竹筒からこぼれる水');return;
    }
  }
  let best=null,dist=Infinity;
  for(let i=actors.length-1;i>=0;i--){
    const p=actors[i];if(p===player)continue;
    const a=p.art,lx=floor(x-p.x),ly=floor(y-p.y),rim=opts.zoom?4:8;
    if(lx< -rim||ly< -rim||lx>=a.w+rim||ly>=a.h+rim)continue;
    for(let j=max(0,ly-rim);j<=min(a.h-1,ly+rim);j++)for(let k=max(0,lx-rim);k<=min(a.w-1,lx+rim);k++){
      const r=sq(j-ly)+sq(k-lx);
      if(r<=rim*rim&&r<dist&&a.ids[j*a.w+k]){best=p;dist=r}
    }
    if(dist===0)break;
  }
  if((!best||dist>0)&&opts.extra&&zone!=='station'&&scenes.touch(x,y))return;
  if(!best){go(x,y);return}
  const p=best;p.start=elapsed;
  if(!reduced()&&['tree','pot'].includes(p.kind))for(let j=0;j<(p.r?4:2);j++)leaf(p.cx||p.x+16,p.cy||p.y+5,p.p);
  if(p.kind==='bench'&&!reduced()){
    const b=birds[0];
    if(opts.extra&&elapsed-b.start>=1){scatter(b);b.tx=p.x+25;b.ty=p.y+30;b.dir=-1}
  }
  const captions={map:'北は温泉、南はレクリエーションロード',sign:'町の更新記録',board:'湯間庭新報　・　広場の掲示板',station:'湯間庭駅　・　駅前広場',post:'町へのおたより'};
  hint(scenes.label(p)||captions[p.kind]||names[p.kind]||'',1.75);
}

function camera(x,y){camX=clip(round(x),0,W-camW);camY=clip(round(y),0,W-camH)}
function resize(){
  const portrait=innerHeight>innerWidth,zoom=opts.zoom;
  camW=zoom?192:W;camH=zoom?(portrait?min(310,max(192,round((innerHeight-(innerHeight>720?294:234))*192/innerWidth))):192):W;
  const r=camH/camW;
  view.style.width='';
  let size=parseFloat(getComputedStyle(view).width);
  const exact=floor(size*devicePixelRatio/camW)*camW/devicePixelRatio;
  if(exact/size>.95){size=exact;view.style.width=size+'px'}
  view.style.height=(size*r)+'px';
  const scale=max(1,round(size*devicePixelRatio/camW));
  view.width=scale*camW;view.height=scale*camH;
  camera(player.x-camW/2,player.y-16-camH/2);
}
function point(e){
  const r=view.getBoundingClientRect();
  return [(e.clientX-r.left)*camW/r.width,(e.clientY-r.top)*camH/r.height];
}
function updateClock(){
  const a=floor(clock),b=String(floor(a/60)).padStart(2,'0')+':'+String(a%60).padStart(2,'0');
  if($('time').textContent!==b){
    $('time').textContent=b;$('hour').value=a;$('hour').setAttribute('aria-valuetext',b);
    const idx=a<270||a>=1130?4:a<360?0:a<540?1:a<975?2:3;
    document.querySelectorAll('[data-at]').forEach((e,i)=>e.classList.toggle('on',i===idx));
  }
}
function controls(){
  for(const k of Object.keys(opts))$(k).setAttribute('aria-pressed',opts[k]);
  $('play').textContent=opts.play?'Ⅱ':'▶';
  $('play').setAttribute('aria-label',opts.play?'早送りを止める':'一日を早送り');
  $('zoom').textContent=opts.zoom?'全景':'拡大';
  for(const id of ['wind','extra','hour','live','play','shade','lit','still'])$(id).disabled=opts.compare;
  document.querySelectorAll('[data-at]').forEach(e=>e.disabled=opts.compare);
  $('wind').disabled=opts.compare||opts.still;
  $('wind').textContent=zone==='hall'?'展示を動かす':'風を吹かせる';
  $('hint').textContent=baseHint();dirty=true;
}
function bind(){
  for(const k of Object.keys(opts))$(k).onclick=()=>{
    opts[k]=!opts[k];
    if(k==='compare')pending=null;
    if(k==='zoom'){focusUntil=0;resize()}
    if(k==='play')opts.live=false;
    if(k==='live'||k==='compare'&&opts.compare)opts.play=false;
    if(k==='still'||k==='extra')sparks.length=0;
    controls();
  };
  $('places').onchange=e=>enter(e.target.value);
  $('wind').onclick=()=>{if(zone==='hall'){for(const p of props)p.start=elapsed}else wind()};
  $('reset').onclick=()=>{pending=null;Object.assign(player,{...startAt,path:[],walk:false});focusUntil=0;resize()};
  function setTime(v){opts.play=opts.live=false;clock=+v;controls();updateClock()}
  $('hour').oninput=e=>setTime(e.target.value);
  document.querySelectorAll('[data-at]').forEach(e=>e.onclick=()=>setTime(e.dataset.at));
  window.addEventListener('resize',resize);
  let hold=0;
  view.addEventListener('contextmenu',e=>e.preventDefault());
  view.addEventListener('pointerdown',e=>{
    if(drag||e.button!==0)return;
    view.setPointerCapture(e.pointerId);
    const [x,y]=point(e);drag={zone,id:e.pointerId,x,y,cx:camX,cy:camY,moved:false};
    hold=setTimeout(()=>{
      if(!drag||drag.moved||drag.zone!==zone)return;
      drag.held=true;go(x+camX,y+camY);
      hint('長押し　・　足元を指定',1);
    },410);
  });
  view.addEventListener('pointermove',e=>{
    if(e.pointerId!==drag?.id)return;
    const [x,y]=point(e),dx=x-drag.x,dy=y-drag.y;
    if(drag.held)return;
    if(hypot(dx,dy)>4)drag.moved=true;
    if(opts.zoom&&drag.moved){camera(drag.cx-dx,drag.cy-dy);focusUntil=Infinity}
  });
  view.addEventListener('pointerup',e=>{
    if(e.pointerId!==drag?.id)return;
    clearTimeout(hold);const [x,y]=point(e);if(!drag.moved&&!drag.held)tap(x+camX,y+camY);drag=null;
  });
  for(const event of ['lostpointercapture','pointercancel'])view.addEventListener(event,e=>{if(e.pointerId===drag?.id){drag=null;clearTimeout(hold)}});
  document.addEventListener('keydown',e=>{
    if(['INPUT','SELECT'].includes(e.target.tagName))return;
    const dir={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowRight:[1,0],ArrowLeft:[-1,0]}[e.key];
    if(!dir)return;
    e.preventDefault();if(player.path.length)return;
    const x=player.x+dir[0]*16,y=player.y+dir[1]*16;
    if(exitAt(x,y-8)){go(x,y-8);return}
    if(x>0&&x<W&&y>0&&y<=W&&walkable[(y/16-1)*N+(x-8)/16])go(x,y-8);
  });
  document.addEventListener('visibilitychange',()=>{stamp=0;drag=null;clearTimeout(hold)});
  controls();resize();updateClock();
}
let raw,foreground;
const types={station_building_01:'station',bench_wood_01:'bench',street_lamp_01:'lamp',planter_01:'pot',
  standing_sign_01:'sign',notice_board_01:'board',tourist_map_01:'map',post_box_01:'post'};

// Art for each district is created once on first visit. World data stays read-only.
const districts={
  station:['station_plaza','駅前広場'],
  alley:['tomogushi_alley_map','灯串横丁'],
  street:['yumado_street_map','湯窓通り'],
  slope:['onsen_slope_map','湯けむり坂'],
  road:['recreation_road_map','レクリエーションロード'],
  hall:['leisure_center_map','湯窓レジャーセンター']
};
const records={}, idFor=id=>Object.keys(districts).find(k=>districts[k][0]===id);
let hasVisited=false,zone='station',current,pending=null,ways=[];
const scenes=window.PixelDistricts({
  layer,rect,line,oval,pal,tree,bush,fence,leaves,moss,rand,rn,pick,clip,world,garden,front,
  tintHex,glow,breeze,pane,hint,opts,props,age,leaf,player,
  get zone(){return zone},get now(){return t},get dusk(){return night},
  get hour(){return clock},get windAge(){return elapsed-gust},get elapsed(){return elapsed}
});
Object.assign(types,scenes.types);
function connect(){
  ways=current.map.edgeWarps.map(e=>{
    const along=(e.min+e.max+1)*8;
    const vertical=e.side==='up'||e.side==='down';
    const edge=(e.side==='left'||e.side==='up')?8:376;
    let best=Infinity,point;
    for(let j=e.min;j<=e.max;j++){
      const a=j*16+8,x=vertical?a:edge,y=vertical?edge:a;
      if(!walkable[floor(y/T)*N+floor(x/T)]||abs(a-along)>=best)continue;
      best=abs(a-along);point={x,y};
    }
    if(!point)throw Error('出口を確認してください '+e.side);
    return {...e,...point,vertical,edge,along};
  });
}
function exitAt(x,y){
  return ways.find(e=>{
    const cross=e.vertical?x:y,depth=e.vertical?y:x;
    return abs(depth-e.edge)<=14&&cross>=e.min*T&&cross<(e.max+1)*T;
  });
}
function drawWays(){
  for(const e of ways){
    const x=e.vertical?e.along:e.edge,y=e.vertical?e.edge:e.along;
    const sign=e.edge===8?-1:1;
    world.save();world.translate(x,y);if(!e.vertical)world.rotate(-PI/2);
    const dy=sign*(pending===e?1:0);
    for(let i=-5;i<=5;i++){
      const k=dy+(2-floor(abs(i)*.8))*sign;
      rect(world,i,k-2,1,5,'#2d2a2ad9');rect(world,i,k-1,1,3,pending===e?'#ffb55a':'#fff0c1');
    }
    world.restore();
  }
}
function enter(key,spawnName='default'){
  const next=records[key];if(!next)return;
  zone=key;current=next;pending=aim=drag=null;focusUntil=0;seed=72829;
  for(const a of [props,trees,birds,sparks])a.length=0;
  props.push(...next.props);for(const p of props)p.start=-10;
  raw=next.im;
  for(const d of [terrain,garden,front])d.clearRect(0,0,W,W);
  if(!next.cache){
    if(key==='station'){ground(raw);scenery()}
    else scenes.build(raw,terrain);
    const bg=layer(),extra=layer();
    bg.drawImage(terrain.canvas,0,0);extra.drawImage(garden.canvas,0,0);
    next.cache={bg,extra,trees:[...trees],fg:indexArt(front.canvas,W,W)};
  }else{
    terrain.drawImage(next.cache.bg.canvas,0,0);garden.drawImage(next.cache.extra.canvas,0,0);
    trees.push(...next.cache.trees);for(const tr of trees)tr.start=-12;
  }
  foreground=next.cache.fg;scenes.reset();
  if(key==='station')for(const [x,y] of [[138,184],[155,192],[143,203]])birds.push({x,y,z:0,ox:x,oy:y,sx:x,sy:y,tx:x,ty:y,dir:1,start:-4,land:0});
  const start=next.map.spawnPoints[spawnName]||next.map.spawnPoints.default;
  buildGrid();reachable(start);connect();
  Object.assign(startAt,{x:start.x*T+8,y:(start.y+1)*T,dir:['','down','left','up','right'].indexOf(start.dir)});
  Object.assign(player,startAt,{walk:false,path:[],stride:0});
  baseExtra=null;stamp=0;dirty=true;
  $('places').value=key;

  const name=districts[key][1];
  $('districtTitle').textContent=name;
  document.querySelector('.place').classList.toggle('long',name.length>6);
  view.setAttribute('aria-label',name+'。道をタップして歩き、端の矢印で次の地区へ。矢印キーも使えます');
  controls();resize();render();
  if(!hasVisited){hint('道の端の矢印か左上の地名で移動',4);hasVisited=true}
}
async function init(){
  if(TILE_SIZE!==T||MAP_WIDTH!==N||MAP_HEIGHT!==N)throw Error('地図のサイズを確認してください');
  const jobs=new Map();
  for(const [key,[id,name]] of Object.entries(districts)){
    const map=TOWN_SCENE_MAPS[id],rec=records[key]={map,props:[]};
    $('places').add(new Option(name,key));
    for(const p of map.props.filter(p=>p.enabled!==false)){
      const type=types[p.objectId],sprite=p.objectId,w=round(p.w*T),h=round(p.h*T);
      if(!type)throw Error('Unknown object '+sprite);
      if(!jobs.has(sprite))jobs.set(sprite,loadImage(YUMANIWA_WORLD_OBJECTS.resolveSrc(sprite)).then(im=>sprites[sprite]=indexArt(im,w,h)));
      rec.props.push({id:p.id,sprite,kind:type,order:rec.props.length,x:round(p.x*T),y:round(p.y*T),
        foot:round((p.footY??p.y+p.h)*T),start:-10,on:scenes.on[type]??(type==='station'?1010:1030+rec.props.length*3)});
    }
    jobs.set(key,loadImage(map.backgroundImagePath).then(im=>rec.im=im));
  }
  const heroKeys=[];
  for(let i=1;i<=4;i++)for(const pose of ['stand','walk']){
    const id=pose+i;heroKeys.push(id);
    jobs.set(id,loadImage('assets/'+pose+'-'+i+'.png').then(im=>sprites[id]=indexArt(im,32,32)));
  }
  await Promise.all(jobs.values());
  for(const id of heroKeys)sprites[id].hero=true;
  for(const rec of Object.values(records)){
    rec.art=new Set(heroKeys.map(id=>sprites[id]));
    for(const p of rec.props){
      p.art=sprites[p.sprite];p.art.lift=p.kind==='post'?.29:.13;
      rec.art.add(p.art);
    }
  }
  bind();
  const key=new URLSearchParams(location.search).get('zone');
  enter(Object.hasOwn(districts,key)?key:'station');$('loading').remove();
  function frame(now){
    const dt=stamp?min(.1,(now-stamp)*.001):0;
    if(dt&&dt<.03&&!player.walk&&!player.path.length&&!dirty&&!drag&&!opts.play){requestAnimationFrame(frame);return}
    stamp=now;elapsed+=dt;
    if(opts.live){const date=new Date();clock=date.getHours()*60+date.getMinutes()}
    else if(opts.play)clock=(clock+dt*40)%1440;
    if(hintEnd&&elapsed>hintEnd){hintEnd=0;$('hint').textContent=baseHint()}
    if(opts.play||lastTone!==floor(clock))updateClock();
    move(dt);animate(dt);render();requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
init().catch(e=>{console.error(e);$('loading').textContent='町を読み込めませんでした。素材をご確認ください。'});
})();
