// District-specific scenery, ambient actions and local touch responses.
// All measurements are in the same 384 x 384 world as the original plaza.
window.PixelDistricts=function(E){
'use strict';
const {layer,rect:R,line:L,oval:O,pal,tree,bush,fence,leaves,moss,rn,pick,clip,
  world:w,garden:g,front:f,tintHex:C,glow,breeze,pane,hint,opts,props,age,leaf}=E;
const {PI,round,min,max,floor,abs,sin,cos,sqrt,hypot}=Math;
const types={
  curry_shop_01:'curry',kissaten_shop_01:'cafe',craft_cola_shop_01:'cola',yakitori_shop_01:'grill',
  alley_oden_cart:'cart',onsen_no_entry_barrier_01:'rope',
  leisure_counter_01:'desk',leisure_pickup_shelf_01:'shelf',leisure_exhibit_steamclock_01:'clock',
  leisure_exhibit_dotweather_01:'weather',leisure_exhibit_coffeefactory_01:'coffee',
  leisure_exhibit_diorama_calendar_01:'calendar',leisure_catalog_terminal_01:'guide'
};
const labels={curry:'路地裏マサラ',cafe:'純喫茶ダイヴ',cola:'クラフトコーラ研究所',grill:'焼き鳥屋 ゆまど',
 cart:'おでん屋台',rope:'この先は工事中',desk:'案内カウンター',shelf:'おすすめ棚',clock:'SteamClock',
 weather:'DotWeather',coffee:'CoffeeFactory',calendar:'Diorama Calendar',guide:'展示ガイド'};
const on={curry:1004,cafe:980,cola:1025,grill:1038,cart:1008};
const label=p=>E.zone==='street'&&p.kind==='sign'?'湯窓通り　・　商店予定地':labels[p.kind];
const red=pal('4b3835 4b3835 833932 833932 ae4834 d6603e ed8348 ed8348 f1ac52');
const pine=pal('173339 1e4042 225448 2a6250 357856 478c5c 69a260 93b65f b7cf75');
const grass=pal('677d40 819446 95a04c a1ac51 afb157 c2ba60 d6c276');
const wood=pal('352c2b 5b3b2e 754c34 985f3a b8834c d59d5b e8c587');
const rock=pal('343944 4a474b 635954 786d5e 978875 b9a88b d8c498');
const shades=pal('9a4840 d26955 f3aa7a f1d18b e8e3b8 9fb2c2 7b8eb1');
const shopColours={grill:'#ff8c42',cafe:'#efd495',cola:'#ffaf48',curry:'#f5b558'};
const beds=[[104,57,0],[211,57,1],[318,57,2],[104,246,2],[211,246,0],[318,246,1]];
const pools=[[54,183,44,35],[317,101,53,37],[331,299,47,42]];
const lamps=[[111,132],[273,139],[161,271],[222,271]];
let action,fx,fy,at;
function reset(){action='';fx=fy=0;at=-90}
const since=()=>E.elapsed-at;
const pulse=(k,d=1.65)=>action===k&&since()<d?sin(PI*since()/d):0;
const glowOn=()=>opts.lit?clip((E.dusk-.05)*1.8):0;
const phase=()=>opts.still?0:floor(E.now*8)/8;
function hit(k,x,y,title){at=E.elapsed;action=k;fx=x;fy=y;hint(title,1.6);return true}

// Retain each JPEG's tonal range. Alley stone, grass and tile use different ramps.
const ramps={
 alley:pal('201c23 2f282a 403232 4d3931 654735 76563b 896743 98764c aa8457 b88e5d c39a69 d1a874 dfb782 e9c590 f1d09e ffe2b3'),
 stone:pal('262831 34353f 46454c 544f50 605957 71655e 81756a 938579 a49986 b4a891 c2b69d d0c5a9 daceaf e1d6b7 ecdfbd f9eccc'),
 soil:pal('282325 463330 574035 6b4e38 866042 967350 a78056 b99060 caa16d d3ac76 dcb880 e5c38d eacc99 f0d7a7 f7dfb4 ffe7ba'),
 hall:pal('161f28 263034 3e3b39 514743 62564b 746556 8b7b6a 988976 a89a85 b3a58d c2b49b d4c4a9 e7d7b8 ece2c5 f9edce fff5df')
};
for(const key in ramps)ramps[key]=ramps[key].map(c=>parseInt(c.slice(1),16));
function bake(im,terrain){
  const d=layer(768,768,true);d.drawImage(im,0,0,768,768);
  const a=d.getImageData(0,0,768,768).data,b=terrain.createImageData(384,384),data=b.data;
  const id=E.zone;
  for(let i=0;i<147456;i++){
    const j=(floor(i/384)*768+i%384)*8,k=j+3072;
    const r=(a[j]+a[j+4]+a[k]+a[k+4])*.25,G=(a[j+1]+a[j+5]+a[k+1]+a[k+5])*.25,B=(a[j+2]+a[j+6]+a[k+2]+a[k+6])*.25;
    const ramp=id==='alley'?ramps.alley:id==='hall'?ramps.hall:r-B<53?ramps.stone:ramps.soil;
    const v=clip(round((G-(id==='alley'?22:id==='hall'?25:32))/(id==='alley'?14:15)),0,15);
    let rgb=ramp[v];
    if(id==='alley'){
      const x=i%384,y=floor(i/384);
      // Warm the street without lighting the shop backs. Suppress JPEG flecks.
      const road=y>=161&&y<219&&x<327;
      const level=road?clip(round((G-76)/24)+7,5,10):min(13,v+1);
      rgb=ramp[level];
    }
    if(id==='road'&&r-B<53&&G>112&&G<163)rgb=ramps.stone[7];
    if(id==='hall'&&G>163&&G<186)rgb=ramps.hall[10];
    if(id==='street'&&r-B>=53&&G>=172&&G<=196)rgb=ramps.soil[10];
    if(id==='slope'&&r-G<24&&G-B>42)rgb=[0x646e37,0x7e883d,0x969747,0xacac50,0xc5bf64][clip(round((G-110)/14),0,4)];
    data[4*i]=rgb>>16;data[4*i+1]=(rgb>>8)&255;data[4*i+2]=rgb&255;data[4*i+3]=255;
  }
  terrain.putImageData(b,0,0);
}
function turf(x,y,width,height){
  for(let j=0;j<height;j++){
    R(g,x,y+j,width,1,grass[3]);
    for(let i=0;i<width/25;i++)R(g,x+rn(width-3),y+j,1+rn(3),1,grass[1+rn(5)]);
  }
  for(let j=0;j<width*height/184;j++){
    const X=x+rn(width),Y=y+rn(height);
    L(g,X,Y,X-1,Y-2,grass[1]);L(g,X+1,Y,X+2,Y-3,grass[2]);R(g,X,Y-1,1,1,grass[6]);
  }
}
function stone(x,y,r){
  const h=round(r*.7);
  O(g,x,y+2,r+1,h,rock[0]);O(g,x,y,r,h,rock[2]);
  O(g,x-1,y-1,r-1,h-1,rock[3+rn(2)]);
  R(g,x-r*.5,y-h,round(r*1.1),2,rock[5]);R(g,x-r*.5,y-h,round(r*.65),1,rock[6]);
  if(r>8)R(g,x-2,y-1,3,1,rock[5]);
}
function posts(x,y,n){
  for(let j=0;j<n;j++){
    const X=x+16*j;
    R(g,X,y-9,16,4,wood[1]);R(g,X,y-9,16,1,wood[4]);
    R(g,X,y-13,5,14,wood[0]);R(g,X+1,y-12,3,12,wood[2]);R(g,X+1,y-12,1,11,wood[4]);R(g,X,y-13,5,2,wood[5]);
  }
}
function lattice(x,y,n){
  R(g,x,y,n,26,wood[0]);R(g,x+2,y+2,n-4,21,wood[1]);
  for(let i=4;i<n-3;i+=4)R(g,x+i,y+2,1,22,wood[3]);
  for(let i=6;i<26;i+=9)R(g,x+1,y+i,n-2,1,wood[2]);
  R(g,x,y,n,2,wood[4]);
}
function eaves(x,y,n){
  for(let j=0;j<4;j++){
    R(g,x-j*2,y+j*4,n+j*4,5,'#252532');
    for(let i=0;i<n+j*4-2;i+=5){
      R(g,x-j*2+i,y+4*j,4,3,'#42424b');R(g,x-j*2+i,y+4*j,1,3,'#68626a');
      R(g,x-j*2+i,y+4*j,3,1,'#827979');
    }
  }
  R(g,x-6,y+16,n+12,2,wood[0]);R(g,x-5,y+16,n+10,1,wood[4]);
}
function alley(){
  R(g,0,0,384,45,'#483837');
  for(let i=0;i<7;i++){lattice(i*61,15,60);eaves(i*61,4,59)}
  for(let i=0;i<6;i++){bush(g,14+i*62,51,12,pine)}
  fence(g,326,127,5);tree(361,116,35,red);bush(g,364,135,16,leaves);
  for(const x of [58,174,289]){lattice(x,345,111);eaves(x,323,109)}
  for(const x of [0,286])fence(g,x,286,x?9:5);
  for(let i=0;i<5;i++){bush(g,8+i*11,280+rn(5),11,leaves);bush(g,320+i*14,278+rn(5),11,pine)}
  tree(9,316,34,red);tree(36,357,37,pine);tree(379,323,31,red);tree(349,389,41,red);
  for(let j=0;j<15;j++)bush(f,13+j*26,388,14,pine,j%3===1);
  // Bottles, crates, barrels and a resting cat occupy only the non-walkable verge.
  for(const [x,y] of [[19,227],[43,233],[30,248],[339,254]]){
    R(g,x-8,y-13,19,14,wood[0]);R(g,x-7,y-12,17,12,wood[3]);
    for(let i=0;i<4;i++){
      const X=x-6+4*i;R(g,X,y-16,3,7,'#233b32');R(g,X+1,y-19,1,5,'#445f43');R(g,X+1,y-19,1,1,'#d6a746');
      R(g,X+1,y-15,1,2,'#899463');
    }
    for(let i=0;i<2;i++)R(g,x-7,y-9+5*i,17,1,wood[1]);
    R(g,x-7,y-11,17,1,wood[5]);R(g,x-2,y-8,6,4,wood[6]);
  }
  for(let i=0;i<4;i++){
    const x=16+24*i;R(g,x,302,23,37,wood[0]);R(g,x+2,304,19,33,wood[2]);
    for(let j=0;j<3;j++)R(g,x+1,306+j*13,21,3,'#413833');
  }
  for(const [x,y] of [[59,153],[321,152],[57,311],[291,313]]){
    O(g,x,y,7,2,'#281e24');R(g,x-4,y-9,9,9,wood[0]);
    R(g,x-3,y-8,7,6,'#995c38');R(g,x-5,y-9,11,2,wood[5]);bush(g,x,y-9,6,pine);
  }
  for(let i=0;i<63;i++)R(g,rn(384),pick([144,217,299,314])+rn(14),2,1,pick(['#a77d42','#725340','#bc6b34']));
}
function street(){
  turf(49,0,335,37);fence(g,48,33,29);
  for(let i=0;i<12;i++)bush(g,55+i*30,39,13,pick([leaves,moss]),i%4===0);
  for(const x of [70,147,246,364])tree(x,35+rn(8),24,leaves);
  turf(48,333,336,51);posts(50,357,21);
  for(let i=0;i<16;i++)bush(f,58+i*22,389,15,moss,i%3===1);
  for(const x of [67,167,285,365])tree(x,403,29,moss);
  for(const [x,y,c] of beds){
    turf(x-37,y-9,74,83);
    // Flowering edges leave the six empty shop sites open.
    for(let j=0;j<7;j++){
      const X=x-32+j*10;
      bush(g,X,y+5,6,pine);bush(g,X,y+70,5,leaves);
    }
    const flowers=[['#ba5864','#f69482','#ffe3b6'],['#5e729c','#829be0','#d7dfef'],['#cf8129','#f5b440','#fff6bb']][c];
    for(let j=0;j<(c===0?62:33);j++){
      const X=rn(66)-33,Y=rn(64)+4;
      if(abs(X)<25&&abs(Y-35)<25||c===1&&Y>23&&Y<57)continue;
      const k=rn(2);
      R(g,x+X,y+Y,3,3,'#476637');R(g,x+X-1,y+Y-1,4,2,flowers[k]);
      R(g,x+X,y+Y-2,2,3,flowers[1]);R(g,x+X,y+Y-1,1,1,flowers[2]);
    }
    for(let j=0;j<4;j++)O(g,x+rn(5)-2+sin(x+y+j*1.5)*5,y+22+10*j,5+rn(2),3,pick(['#c7b591','#decba4']));
    for(let i=0;i<(c===2?2:0);i++){
      const X=x+(i%2?-1:1)*(13+rn(9)),Y=y+18+rn(36);
      for(let k=0;k<4;k++){
        const u=X+rn(6),v=Y+rn(7);R(g,u,v,2,2,flowers[0]);R(g,u,v-1,2,1,flowers[2]);
      }
    }
    for(const i of [-1,1]){
      R(g,x+i*30-2,y+13,4,26,wood[1]);R(g,x+i*30-1,y+14,1,24,wood[5]);
      R(g,x+i*30-3,y+12,6,2,wood[2]);R(g,x+i*30-2,y+12,4,1,wood[5]);
    }
    for(let j=-30;j<=30;j++)R(g,x+j,y+15+round((900-j*j)/230),1,1,wood[1]);
  }
}
function road(){
  turf(0,0,131,384);turf(264,0,120,170);turf(274,212,110,172);
  // A narrow mill stream with stone banks and a footbridge.
  for(let j=0;j<384;j++){
    const x=bank(j);
    R(g,x-5,j,78,1,'#454b39');
    R(g,x,j,68,1,'#2b646a');R(g,x+4,j,57,1,'#387e7b');
    R(g,x+10+sin(j*.12)*4,j,38,1,'#519994');
    R(g,x+14+sin(j*.07)*6,j,16,1,'#79baad');
    if(!rn(3))R(g,x+rn(58),j,3+rn(5),1,pick(['#78beb041','#355e6b51','#a5e1c444']));
  }
  for(let j=0;j<389;j+=8){
    stone(bank(j)-2,j,5+rn(4));stone(bank(j)+68,j,6+rn(4));
    if(j%32===0)bush(g,bank(j)+74,j,9,moss);
  }
  for(let j=0;j<13;j++){
    const x=266+8*j;
    R(g,x,175,8,34,wood[1]);R(g,x,176,7,32,wood[3+rn(2)]);R(g,x,176,1,32,wood[5]);
    R(g,x+2,178,2,1,wood[1]);R(g,x+2,204,2,1,wood[1]);R(g,x+4,179+rn(17),1,6,wood[3]);
  }
  posts(267,178,7);posts(267,216,7);
  for(let j=0;j<12;j++)bush(g,123,8+j*34,11,leaves,j%3===0);
  for(let j=0;j<19;j++)bush(g,10,j*22,13,pine);
  for(let j=0;j<6;j++){
    tree(34+rn(22),34+72*j,36,pine);tree(94+rn(10),70+69*j,31,leaves);
    if(j!==2)tree(393,27+68*j,30,moss);
  }
  for(let j=0;j<25;j++){
    const x=rn(125),y=rn(384);
    R(g,x,y,2,2,'#e9ba57');R(g,x+1,y-1,1,2,'#fff5c0');
  }
  for(const j of [72,198,321]){R(g,179,j,2,15,'#d6be8c');R(g,180,j,1,15,'#998268')}
}
function bank(y){return round(277+6*sin(y*.035)+4*cos(y*.055))}
function slope(){
  for(let i=0;i<48;i++){
    const x=rn(2)?rn(94):290+rn(94),y=rn(384);
    stone(x,y,5+rn(10));
  }
  for(const [x,y,r,h] of pools){
    for(let i=0;i<3;i++)O(g,x,y,r-i*3,h-i*3,['#275357','#51857a','#73b6a7'][i]);
    for(let j=0;j<52;j++){
      const dx=rn(2*r)-r,dy=rn(2*h)-h;
      if((dx/r)**2+(dy/h)**2<.66)R(g,x+dx,y+dy,rn(6)+2,1,pick(['#a5d8c4','#5aa499','#94cdb8']));
    }
    for(let i=0;i<31;i++)stone(x+cos(i*.203)*r,y+sin(i*.203)*h,6+rn(7));
    R(g,x-10,y-h-9,16,23,wood[0]);R(g,x-8,y-h-11,12,24,wood[3]);R(g,x-6,y-h-10,7,24,'#3a5d57');R(g,x-4,y-h-8,3,20,'#91cfbc');
  }
  for(const [x,y] of lamps){
    O(g,x,y,10,3,'#44412c');R(g,x-3,y-22,7,22,rock[2]);R(g,x-2,y-22,3,20,rock[4]);
    R(g,x-8,y-29,17,12,rock[0]);R(g,x-5,y-27,11,8,'#efca84');
    for(let j=0;j<6;j++)R(g,x-11+j*2,y-30-j*2,23-j*4,2,rock[2+j%2]);
    R(g,x-1,y-43,3,5,rock[1]);R(g,x-3,y-45,7,3,rock[2]);R(g,x-2,y-46,5,1,rock[5]);
    R(g,x-6,y-5,13,3,rock[1]);R(g,x-5,y-5,11,1,rock[5]);
    R(g,x-11,y-30,23,1,rock[5]);R(g,x-9,y-18,19,2,rock[4]);R(g,x-6,y-3,13,3,rock[3]);
  }
  for(const [x,y,r,c] of [[20,83,45,pine],[94,60,37,leaves],[130,106,32,red],[45,116,29,pine],[244,62,37,pine],[287,46,30,red],[379,71,27,pine],[4,265,25,leaves],[72,277,30,red],[17,332,38,pine],[50,401,44,red],[378,226,37,red],[315,244,30,pine],[371,414,37,leaves]])tree(x,y,r,c);
  for(const [x,y] of [[143,85],[232,91],[66,238],[309,176],[301,363],[28,132],[89,355],[283,257]])bush(g,x,y,14,leaves,true);
  for(let j=0;j<170;j++){
    const x=rn(384),y=rn(384);if(x>145&&x<241||pools.some(([X,Y,r,h])=>hypot((X-x)/r,(Y-y)/h)<1))continue;
    R(g,x,y,2,1,pick(red.slice(-4)));R(g,x+1,y-1,2,1,red[6]);
  }
}
function hall(){
  // Wood paneling, gallery runners and brass edging leave all aisles intact.
  for(const x of [22,243]){
    lattice(x,22,119);R(g,x,21,119,3,wood[2]);
    R(g,x,94,119,2,wood[2]);R(g,x,94,119,1,wood[5]);
  }
  for(const x of [17,356]){
    R(g,x,30,10,324,wood[1]);R(g,x+2,30,6,324,wood[3]);
    for(let i=0;i<10;i++)R(g,x,38+33*i,10,2,wood[5]);
  }
  for(const [x,y] of [[64,151],[320,175],[64,263],[316,279],[192,282]]){
    O(g,x,y,28,8,'#674f40');O(g,x,y,26,7,'#49625a');
  }
  for(const x of [31,247]){
    lattice(x,330,105);R(g,x-2,327,108,5,wood[0]);R(g,x-2,328,108,2,wood[4]);
    for(let i=0;i<8;i++)R(g,x+6+i*13,333,1,21,wood[4]);
  }
  for(const x of [45,106,267,331]){
    R(g,x-7,317,15,10,wood[0]);R(g,x-6,318,13,8,'#a35c40');
    R(g,x-8,316,17,3,'#dfaa73');bush(g,x,317,10,pine);
  }
  for(const x of [149,232]){R(g,x,0,3,384,'#ac885776');R(g,x,0,1,384,'#f8e8ad')}
  for(let i=0;i<6;i++)for(const x of [152,225])R(g,x,36+60*i,6,3,'#ac824c');
}
function build(im,terrain){
  bake(im,terrain);
  ({alley,street,road,slope,hall})[E.zone]();
}

function lighting(d){
  if(!opts.lit)return;
  for(const p of props){
    const x=p.x,y=p.y;
    if(shopColours[p.kind])glow(d,x+59,y+93,40,20,.52*p.power);
    if(p.kind==='cart')glow(d,x+54,y+50,28,14,.51*p.power);
    if(E.zone==='hall')glow(d,x+p.art.w/2,p.foot-10,38,27,.08+E.dusk*.36);
  }
  if(!opts.extra)return;
  const k=glowOn();
  if(E.zone==='slope')for(const [x,y] of lamps)glow(d,x,y,31,17,k*.68);

  if(E.zone==='alley')for(let i=0;i<6;i++)glow(d,91+40*i,335,23,17,k*.3);
  if(E.zone==='hall')for(const x of [56,130,254,328])glow(d,x,321,32,29,.32);
}
function steam(x,y,h,n,k=1){
  const tick=phase();
  w.save();
  if(n>10){
    // Interrupted wisps widen and drift as they cool above the spring.
    for(let j=0;j<3;j++)for(let i=0;i<15;i++){
      const a=i/15,z=tick*.65+j*2.5-a*6;
      const X=x+(j-1.5)*7+sin(z)*(2+5*a)+a*10*breeze(x),Y=y-a*h*(.64+.32*sin(j*4+x)) + cos(z*2)*2;
      const width=round(1+a*3+sin(z)*.6);
      w.globalAlpha=round(16*clip(k*(1-a)*(.26+.13*sin(z*1.7+a*5))))/16;
      R(w,X-width,Y,width*2+1,3,'#f5f8ef');
    }
    w.restore();return;
  }
  for(let i=0;i<n;i++){
    const a=(tick*.33+i/n)%1;
    const X=x+sin(i*3.8)*n*.74+a*(breeze(x)*6+sin(tick*2+i)*4),Y=y-a*h;
    w.globalAlpha=clip((1-a)*k*.68);
    const s=round(1+a*4);O(w,X,Y,s,s,'#ffefdb');
    w.globalAlpha*=.5;O(w,X+1,Y+3,s+1,s,'#deeff0');
  }
  w.restore();
}
function lantern(x,y,r,k){
  const h=r+2;
  O(w,x,y,r,h,k>.25?'#ba482c':C('#ab4530'));
  O(w,x,y,r-2,h-1,k>.25?'#ff9a46':C('#de7047'));
  for(let i=-r;i<r;i+=3)R(w,x-r+1,y+i,r*2-1,1,'#712c2a62');
  for(const i of [-1,1])R(w,x-r+2,y+i*h-1,2*r-3,2,'#312625');
  R(w,x-2,y-3,1,4,'#ffd59d');
  glow(w,x,y,14,15,k*.69);
}
function ripple(x,y,r,c){
  const h=round(r*.42);
  for(let i=0;i<24;i++){
    const a=i*PI/12;
    if(i%6===2)continue;
    R(w,x+cos(a)*r,y+sin(a)*h,2,1,c);
  }
}
function cartAndShops(p,q){
  const {x,y,kind}=p,t=phase(),power=opts.lit?max(p.power,q*.7):0;
  if(kind==='cart'){
    lantern(x+57,y+24,4,power);
    steam(x+27,y+29,17+q*14,5,.68+q);
    if(q)steam(x+39,y+28,22,6,q);
    return;
  }
  const mat=YUMANIWA_TOWN_LIGHTING_MATERIALS.objects[p.sprite];
  for(const s of mat.shapes){
    if(s.kind!=='window')continue;
    // Keep the original wood dividers and the bottles on the sill.
    w.globalAlpha=.48;R(w,x+s.x,y+s.y,s.w,s.h,C('#675440'));w.globalAlpha=1;
    if(power){
      w.globalAlpha=power;R(w,x+s.x,y+s.y,s.w,s.h,shopColours[kind]);
      R(w,x+s.x,y+s.y+1,s.w,1,'#ffdc91');w.globalAlpha=1;
    }
  }
  glow(w,x+60,y+65,29,23,power*.32);
  if(kind==='grill'){
    R(w,x+40,y+49,8,11,C('#604134'));
    const swing=opts.still?0:round(breeze(x)+sin(age(p)*12)*q*3);
    L(w,x+43,y+46,x+43+swing,y+52,'#302423');
    lantern(x+43+swing,y+54,4,power);
    steam(x+55,y+15,24,5,.42+q);
  }
  if(kind==='cola'&&q){
    for(let i=0;i<11;i++){
      const a=(age(p)*.83+i/11)%1;
      const X=x+48+(i*13)%24+sin(i+a*6),Y=y+72-a*22;
      R(w,X,Y,2,1,'#fff6c9');R(w,X+1,Y-1,1,1,'#f4ca88');
    }
  }
  if(kind==='cafe'&&q){
    const delta=round(5*q);
    R(w,x+27,y+51,delta,32,'#492f25');R(w,x+27,y+53,delta,16,'#ffd283');
    glow(w,x+27,y+87,19,5,q*.65);
  }
  if(kind==='curry'&&q)steam(x+24,y+49,21,6,q);
  // The bottom threads of each curtain move independently, attached at the lintel.
  const flap=opts.still?0:round(breeze(x)*1.3+q*sin(age(p)*12)*2);
  if(flap){
    const X=kind==='curry'?15:17;
    for(let j=0;j<3;j++)w.drawImage(p.art.d.canvas,X+7*j,59,7,6,x+X+7*j+flap,y+59-(j===1?1:0),7,6);
  }
}
function exhibit(p,q){
  const {x,y,kind}=p,m=E.hour,t=phase();
  const power=opts.lit?.52+.27*E.dusk:0;
  if(kind==='clock'){
    const a=m*PI/30,b=m*PI/360;
    for(const [r,z] of [[4,a],[3,b]])L(w,x+30,y+26,x+30+sin(z)*r,y+26-cos(z)*r,'#493121');
    if(q||t%14<1.4)steam(x+17,y+11,15+10*q,6,q||sin(PI*(t%14)/1.4));
  }
  if(kind==='weather'){
    const X=x+21,Y=y+19;
    O(w,X,Y,8,7,C(q?'#7091ac':'#93bcbb'));
    O(w,X+3,Y-3,2,2,'#ffe4a8');
    const h=round(sin(t*.68)*2);
    R(w,X-6+h,Y-1,8,2,'#f8ede2');R(w,X-4+h,Y-3,4,2,'#fff6db');
    if(q)for(let j=0;j<5;j++)R(w,X-5+2*j,Y+1+floor(t*12+j*3)%5,1,2,'#ceeeff');
    if(q)glow(w,X,Y,13,13,power*.25);
  }
  if(kind==='coffee'){
    if(q){
      const a=t*9;
      L(w,x+25,y+19,x+25+cos(a)*7,y+19+sin(a)*3,'#e1b87e',2);
      O(w,x+26+cos(a)*7,y+19+sin(a)*3,2,2,'#4a2c22');
      steam(x+44,y+41,21,7,q);
    }
  }
  if(kind==='calendar'){
    const X=x+27,Y=y+23;
    if(q){
      for(let i=0;i<24;i++)R(w,X-16+(i*19)%34,Y-9+floor(t*14+i*7)%17,1,1,'#fff7cd');
    }
    glow(w,X,Y,18,11,power*.27);
  }
  if(kind==='desk'){
    const b=round(q*sin(t*12));O(w,x+68+b,y+74,4,3,'#b48543');R(w,x+67+b,y+70,2,2,'#ffe19d');
    R(w,x+64,y+77,9,1,'#54321e');glow(w,x+68,y+73,9,9,q*.64);
  }
  if(kind==='shelf'&&q){
    const X=x+31,Y=y+49-round(q*7);
    R(w,X,Y,10,13,'#472f32');R(w,X+1,Y+1,8,11,'#567875');R(w,X+2,Y+3,6,2,'#e8ce83');
  }
  if(kind==='guide'&&q){
    const X=x+11,Y=y+17;
    const u=round(q*11);R(w,X+u,Y,12-u,9,'#fff3c9');R(w,X+u,Y,1,9,'#b8a382');
    glow(w,X+7,Y+3,16,13,q*.5);
  }
  if(q)glow(w,x+p.art.w/2,p.foot-18,22,18,q*.24);
}
function detail(p,q){
  if(E.zone==='alley')cartAndShops(p,q);
  if(E.zone==='hall')exhibit(p,q);
  if(p.kind==='rope'&&q){
    const z=round(q*2*sin(age(p)*13));
    L(w,p.x+15,p.y+46,p.x+31,p.y+50+z,'#553326');
    L(w,p.x+31,p.y+50+z,p.x+49,p.y+46,'#553326');
    glow(w,p.x+32,p.y+51,9,10,q*.47);
  }
}
function stream(){
  const t=phase(),light=C('#b5d8ae');
  for(let i=0;i<33;i++){
    const y=(i*39+floor(t*(11+i%6)))%384;
    if(y>158&&y<219)continue;
    const x=bank(y)+8+i*23%49+sin(y*.09)*2;
    R(w,x,y,3+i%5,1,i%4?C('#83bfb0'):light);
  }
  for(const i of [0,2,3,5]){
    const y=[26,103,124,244,265,347][i]+sin(t*.48+i*3)*13;
    const x=bank(y)+34+cos(t*.75+i*2.5)*20, d=i%2?1:-1;
    const tail=round(sin(t*5+i)*2),clr=i%3===0?'#f7e5b4':'#e6753b';
    O(w,x+2,y+3,3,6,'#1d515e66');
    O(w,x,y,3,5,C(clr));O(w,x-1,y-d,2,2,C(i%3?'#ffcf89':'#d66336'));
    L(w,x,y+d*4,x+tail,y+8*d,C(clr),2);
    R(w,x-1,y-3*d,1,1,'#493936');
    R(w,x-3,y,1,2,C('#d6603e'));R(w,x+3,y,1,2,C('#d6603e'));
    if(pulse('water')&&abs(fy-y)<58)ripple(x,y,round(pulse('water')*10),light);
  }
  if(pulse('water'))ripple(fx,fy,3+round(since()*9),light);
}
function springs(){
  const t=phase();
  for(const [x,y,r,h] of pools){
    const ping=pulse('pool'+x);
    for(let j=0;j<3;j++){
      const X=x+sin(j*7.6)*r*.65,Y=y+cos(j*17)*h*.55;
      const k=(t*.8+j*.71)%1;
      if(k<.33)R(w,X,Y,2,2,C('#d8eed8'));else ripple(X,Y,round(2+k*6),C('#a3d8bf'));
    }
    const X=x-3,Y=y-h+12;
    R(w,X-2,Y,5,12,C('#a5dcca'));R(w,X,Y+floor(t*22)%6,1,6,C('#e3f6d4'));
    ripple(X,Y+11,round(t*8)%10,C('#ebf2d6'));
    if(ping)ripple(fx,fy,round(since()*12),C('#fff4dc'));
    steam(x-5,y+4,40+ping*20,15,.63+ping*.36);
    if(ping)steam(x+12,y-4,32,11,ping*.49);
  }
  for(const [x,y] of lamps){
    const lit=opts.lit?max(glowOn(),pulse('lamp'+x)):0;
    if(lit){pane(x-5,y-27,11,8,lit);glow(w,x,y-24,23,21,lit*.71)}
    R(w,x-3,y-27,1,8,C('#5b4e40'));R(w,x+3,y-27,1,8,C('#5b4e40'));
  }
}
function chimes(){
  let i=0;
  for(const [x,y,c] of beds){
    const p=pulse('bell'+i);
    const s=opts.still?0:round(breeze(x+y)*2+p*4*sin(since()*15));
    const X=x+s,Y=y+26;
    L(w,x,y+19,X,Y,wood[1]);O(w,X,Y,5,5,C(['#a7473d','#42647e','#c18833'][c]));
    R(w,X-4,Y,9,2,C(['#f58770','#97dfda','#ffca6e'][c]));R(w,X-3,Y-2,2,2,'#ffefb5');
    R(w,X-5,Y+4,11,1,'#543a2d');
    L(w,X,Y+5,X+s,Y+10,'#54412a');
    L(w,X+s,Y+10,X+2*s,Y+18,C(['#f9d98c','#e2eac6','#d94f3e'][c]),3);
    glow(w,X,Y,9,9,p*.25);
    if(!opts.still&&E.dusk<.55&&(i===0||i===5)){
      const h=phase()*.65+i*2.7,U=x+22*sin(h*.52),V=y+32+16*cos(h*.79),flap=1+round(1+sin(h*16));
      R(w,U,V+2,1,3,'#392e22');R(w,U-flap,V,flap,3,'#fbeb9b');R(w,U+1,V,flap,3,'#fff2b0');
    }
    i++;
  }
}
function alleyExtras(){
  const t=phase();
  for(let i=1;i<=6;i++){
    const x=51+40*i,y=306+round(9*sin(i*PI/7));
    if(i<6)L(w,x,y,x+40,306+round(9*sin((i+1)*PI/7)),'#352522');
    const k=pulse('lantern'+i),s=round(breeze(x)+k*sin(t*14)*4);
    L(w,x,y,x+s,y+7,wood[1]);lantern(x+s,y+11,6,max(k,glowOn()));
  }
  const k=pulse('cat',2.5),X=312,Y=250;
  O(w,X,Y+5,14,3,'#241c2aaa');O(w,X,Y,10,6,C('#df9347'));
  const Z=Y-round(4*k);
  O(w,X-7,Z-2,6,5,C('#efaa56'));
  for(const x of [X-12,X-4]){
    R(w,x,Z-9,3,5,C('#c17739'));R(w,x+1,Z-10,1,2,C('#c17739'));
  }
  for(const x of [X-10,X-6])R(w,x,Z-3,2,k>.35?2:1,'#32232a');
  R(w,X-9,Z,3,2,C('#fff2c5'));
  for(let i=0;i<3;i++)R(w,X+i*3,Y-5,1,4,C('#995436'));
  L(w,X+8,Y+2,X+14,Y-2-k*6,C('#dd9342'),2);
}
function below(){
  if(!opts.extra)return;
  if(E.zone==='road')stream();
  if(E.zone==='slope')springs();
  if(E.zone==='street')chimes();
  if(E.zone==='alley')alleyExtras();
}
function above(){
  if(!opts.extra||E.zone!=='hall'||!opts.lit)return;
  w.save();w.beginPath();w.rect(17,22,350,56);w.clip();
  for(const x of [57,121,260,327]){
    R(w,x-6,21,13,3,'#473324');R(w,x-4,24,9,2,'#fff0b4');glow(w,x,26,22,18,.36);
  }
  w.restore();
}
function touch(x,y){
  if(E.zone==='alley'){
    if(hypot(x-312,y-247)<21)return hit('cat',x,y,'屋台のそばの猫');
    for(let i=1;i<=6;i++)if(hypot(x-51-i*40,y-317-9*sin(i*PI/7))<17)return hit('lantern'+i,x,y,'横丁の提灯');
  }
  if(E.zone==='slope'){
    for(const [X,Y] of lamps)if(hypot(X-x,Y-18-y)<20)return hit('lamp'+X,x,y,'石灯籠');
    for(const [X,Y,r,h] of pools)if(hypot((X-x)/r,(Y-y)/h)<1.05)return hit('pool'+X,x,y,'湯けむり坂の湧き湯');
  }
  if(E.zone==='street')for(let i=0;i<beds.length;i++){
    const [X,Y,c]=beds[i];
    if(hypot(X-x,Y+31-y)<24){
      if(!opts.still)for(let j=0;j<5;j++)leaf(X-16+rn(18),Y+20,shades);
      return hit('bell'+i,X,Y,'風鈴');
    }
  }
  if(E.zone==='road'&&x>bank(y)-2&&x<bank(y)+70&&(y<169||y>216))return hit('water',x,y,'橋の下を流れる水路');
  return false;
}
return {types,on,label,reset,build,lighting,detail,below,above,touch};
};
