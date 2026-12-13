// Original 1x architectural layers for the Lab. The underlying assets stay available for comparison.
window.PixelArchitecture=function(E){
'use strict';
const {rect:R,oval:O,line:L,layer,world:w,tintHex:C,glow,pane,opts}=E;
const {abs,round,floor,min,max,sin,cos,PI}=Math;
const ink='#181924',dark='#392d30',shade='#604134',timber='#785039',oak='#986342',honey='#b78051',edge='#d79d62',gold='#e7ba7d',ivory='#fff0ce',cream='#f5d7a2';
const forest='#244445',teal='#306865',jade='#458686',sea='#65a99c',mint='#96cabc';
const red='#833932',scarlet='#ae4834',orange='#d6603e';
const slate=['#252634','#373644','#465069','#687795','#90a5b6'];
const brown=['#28242a','#4b3835','#665a56','#958471','#bbaa8d'];
const tin=['#252634','#373644','#465069','#687795','#c4cdd0'];
const roofs={curry:[47,18,40,brown],cafe:[45,20,39,slate],cola:[47,20,40,tin],grill:[48,21,39,slate]};
function panel(d,x,y,a,b,rim,fill){
  R(d,x,y,a,b,rim);R(d,x+1,y+1,a-2,b-2,fill);
}
// Each row exposes a short lip of glazed clay. The upper-left corner catches the sky.
function roof(d,cx,top,half,colors,rows=4){
  const [outline,low,mid,light,sun]=colors,base=top+rows*5+4;
  for(let i=0;i<rows;i++){
    const y=top+4+5*i,a=half-2*(rows-i);
    for(let j=0;j<5;j++){
      const r=a+floor((j+1)/3);
      R(d,cx-r,y+j,r*2+1,1,outline);
      R(d,cx-r+2,y+j,r*2-3,1,j===0?low:j===4?light:mid);
    }
    for(let k=-a+4;k<a-2;k+=5){
      const x=cx+k;
      R(d,x+1,y,1,5,low);R(d,x,y+1,1,3,light);
      R(d,x-2,y+4,3,1,mid);R(d,x,y+3,1,1,(k+i)%3===0?sun:light);
    }
    for(const z of [-1,1]){
      L(d,cx+z*(a-1),y,cx+z*(a+1),y+4,light);
      R(d,cx+z*a,y+2,1,1,sun);
    }
  }
  R(d,cx-half,base,2*half+1,3,ink);R(d,cx-half+1,base,2*half-1,1,light);
  for(let x=cx-half+2;x<cx+half-1;x+=5){R(d,x,base,3,2,low);R(d,x,base,2,1,light)}
  const h=half-2*rows;
  panel(d,cx-h-1,top,2*h+3,5,ink,low);
  R(d,cx-h,top+1,2*h+1,1,light);R(d,cx-h,top+2,2*h+1,1,mid);
  for(let x=cx-h+4;x<cx+h;x+=9)R(d,x,top+1,1,3,low);
  for(const z of [-1,1]){
    panel(d,cx+z*h-2,top-1,5,6,outline,mid);R(d,cx+z*h-1,top,2,1,sun);
    R(d,cx+z*half-1,base-2,3,4,outline);R(d,cx+z*half,base-1,1,2,light);
  }
}
function stationName(d){
  // ゆ・ま・に・わ in a small hand-set enamel sign.
  const chars=[
    [4,68,94,101,69,85,14,8],[4,126,4,62,4,60,70,57],
    [32,47,32,32,32,40,48,47],[16,16,118,25,49,81,17,22]
  ];
  panel(d,43,57,42,14,ink,honey);
  panel(d,44,58,40,12,gold,forest);
  for(let i=0;i<4;i++)chars[i].forEach((row,y)=>{
    for(let x=0;x<7;x++)if(row&(64>>x))R(d,47+i*9+x,60+y,1,1,ivory);
  });
}
function stationBody(d){
  // Raised plinth and cypress platform.
  R(d,6,106,116,16,ink);
  for(let i=0;i<3;i++){
    const x=7-i,y=106+i*5;
    R(d,x,y,128-2*x,5,dark);R(d,x+1,y,126-2*x,3,i===2?timber:oak);
    R(d,x+1,y,126-2*x,1,i===0?honey:edge);
    for(let u=x+7+i*3;u<121-i;u+=14)R(d,u,y,1,3,shade);
  }
  for(const x of [9,36,88,115])panel(d,x,121,5,4,ink,shade);
  for(let i=0;i<3;i++){
    const x=46-i*3,y=112+i*4;
    R(d,x,y,128-x*2,4,dark);R(d,x,y,128-x*2,2,'#ab9981');R(d,x+1,y,126-x*2,1,'#d9cbae');
  }
  // Wings, clerestory and framed vertical boarding.
  panel(d,9,58,110,50,ink,honey);
  R(d,10,62,108,12,cream);
  for(let x=11;x<=115;x+=4){
    R(d,x,75,4,32,x%3===0?timber:oak);R(d,x,75,1,31,shade);R(d,x+1,76,1,29,honey);
  }
  for(const y of [65,72,95,104]){R(d,9,y,110,3,dark);R(d,10,y,108,1,oak)}
  for(const x of [10,37,87,114]){
    panel(d,x,61,5,48,ink,timber);R(d,x+1,64,1,40,honey);R(d,x,103,5,4,dark);
    R(d,x+1,104,3,1,'#958471');
  }
  for(const x of [16,90]){
    panel(d,x-1,73,24,22,ink,shade);R(d,x,74,22,19,forest);
    for(let i=0;i<3;i++){
      const X=x+1+i*7;
      R(d,X,75,6,17,teal);R(d,X,76,6,6,'#90a5b6');R(d,X,84,6,7,'#687795');
      R(d,X,76,1,6,'#c4cdd0');R(d,X,84,1,4,sea);
    }
    R(d,x,82,22,2,dark);R(d,x-2,94,26,2,dark);R(d,x-2,93,26,1,edge);
  }
  // Narrow soffit, rain gutter and rafters under the main roof.
  roof(d,64,24,59,tin,6);
  R(d,6,61,116,4,dark);R(d,7,61,114,1,honey);
  for(let x=9;x<121;x+=6){R(d,x,63,3,4,shade);R(d,x,63,2,2,edge)}
  // Forward-facing gable with white plaster and a round brass clock.
  for(let y=12;y<=59;y++){
    const r=min(25,round((y-12)*.85));
    R(d,64-r,y,r*2+1,1,y<40?'#ebcc97':cream);
  }
  for(const x of [42,49,56,63,70,77,84]){
    const y=19+abs(64-x);R(d,x,y,2,59-y,shade);R(d,x,y,1,59-y,oak);
  }
  for(const y of [38,53]){R(d,39,y,51,3,dark);R(d,40,y,49,1,honey)}
  for(const side of [-1,1]){
    for(let i=0;i<=32;i++){
      const x=64+side*i,y=9+i;
      R(d,x,y,1,12,ink);R(d,x,y+1,1,4,slate[2]);R(d,x,y+1,1,1,slate[4]);
      R(d,x,y+7,1,4,oak);R(d,x,y+7,1,1,gold);
      if(i%5===0){R(d,x,y+1,1,4,slate[1]);R(d,x,y+3,1,1,slate[4])}
    }
    const x=64+32*side;panel(d,x-3,41,7,8,ink,slate[2]);R(d,x-2,42,5,1,slate[4]);
    L(d,64+side*12,52,64+side*24,42,shade,2);
  }
  panel(d,60,7,9,7,ink,slate[2]);R(d,61,8,7,1,slate[4]);R(d,62,10,5,2,slate[1]);
  for(const [r,c] of [[11,ink],[10,shade],[9,edge],[8,ivory]])O(d,64,39,r,r,c);
  for(let i=0;i<12;i++){
    const a=i*PI/6;R(d,64+sin(a)*7,39-cos(a)*7,1,1,timber);
  }
  // Recessed porch and timber lintel.
  panel(d,39,62,50,48,ink,dark);R(d,44,71,40,37,shade);
  for(const x of [38,84]){
    panel(d,x,62,6,49,ink,timber);R(d,x+1,64,1,40,edge);
    panel(d,x-1,104,8,7,dark,'#7d6d61');R(d,x,105,6,1,'#c9b99e');
  }
  R(d,35,56,58,7,ink);R(d,36,57,56,2,slate[3]);R(d,36,60,56,1,honey);
  for(let x=37;x<92;x+=4)R(d,x,57,1,3,slate[1]);
  stationName(d);
  panel(d,48,72,32,38,ink,dark);
  for(let x=50;x<79;x+=5)R(d,x,74,4,4,teal);
  for(const x of [45,82]){
    R(d,x,71,1,5,ink);panel(d,x-2,74,5,8,ink,cream);
    R(d,x-3,74,7,2,shade);
  }
  // A wooden waiting bench, flower box, timetable and brass fasteners.
  for(const x of [15,32])R(d,x,101,2,9,ink);
  for(const y of [97,100,104]){panel(d,12,y,25,3,ink,oak);R(d,13,y,23,1,edge)}
  panel(d,95,95,15,11,shade,cream);
  R(d,96,96,13,2,red);for(let j=0;j<3;j++)for(let i=0;i<3;i++)R(d,97+4*i,99+2*j,3,1,'#958471');
  panel(d,94,104,21,8,dark,oak);R(d,94,105,21,1,edge);
  for(let i=0;i<7;i++){
    const x=95+3*i,y=104-(i%3);
    O(d,x,y,2,2,forest);R(d,x,y-1,2,2,'#699045');
    if(i%2===0){R(d,x-1,y-2,3,2,i%4?orange:gold);R(d,x,y-3,1,1,ivory)}
  }
}
function artFor(kind,im,width,height){
  if(kind!=='station'&&!roofs[kind])return im;
  const d=layer(width,height);
  if(kind==='station')stationBody(d);
  else{
    const [cx,y,r,p]=roofs[kind];
    d.drawImage(im,0,0);d.clearRect(0,0,width,y+25);
    roof(d,cx,y,r,p);
  }
  return d.canvas;
}
function station(p,pulse,minutes){
  const a=p.power,q=opts.still?0:pulse;
  w.save();w.translate(p.x,p.y);
  // The hour hand moves with the minutes, even in clock preview.
  for(const [length,angle] of [[4,minutes*PI/360],[6,minutes*PI/30]]){
    L(w,64,39,64+round(length*sin(angle)),39-round(length*cos(angle)),C(ink));
  }
  R(w,64,39,1,1,C(scarlet));
  if(a){
    for(const x of [16,90]){
      for(let i=0;i<3;i++)for(const [y,h] of [[76,6],[84,7]])pane(x+1+i*7,y,6,h,a*.95);
      glow(w,x+10,84,21,17,a*.29);
    }
    for(const x of [45,82]){pane(x-1,76,3,5,a);glow(w,x,78,12,13,a*.71)}
    for(let x=50;x<79;x+=5)pane(x,74,4,4,a*.84);
    glow(w,64,39,13,12,a*.32);
    glow(w,64,63,23,10,a*.26);
  }
  const open=round(10*min(1,q*1.65));
  R(w,50,79,28,29,C('#28242a'));
  if(open){
    R(w,51,80,26,26,a>.5?'#a15a35':C(timber));
    for(let x=52;x<78;x+=6)R(w,x,82,5,12,a>.5?'#ffc66e':C(honey));
    R(w,52,99,24,1,C(shade));R(w,53,105,22,2,C(edge));
  }
  w.save();w.beginPath();w.rect(50,79,28,29);w.clip();
  for(const x of [50-open,64+open]){
    panel(w,x,79,14,29,C(ink),C(timber));
    for(const dx of [2,7]){
      R(w,x+dx,81,5,15,C(teal));R(w,x+dx,81,1,15,C(sea));
      if(a)pane(x+dx,81,5,15,a);
      R(w,x+dx,87,5,1,C(shade));
    }
    panel(w,x+2,98,10,8,C(shade),C(oak));
    R(w,x+2,98,10,1,C(honey));R(w,x+(x<64?11:1),94,2,4,C(gold));
  }
  w.restore();
  glow(w,64,91,25,25,a*.27);glow(w,64,110,26,8,a*(.18+q*.43));
  w.restore();
}

// Lower gallery: a woven runner and two different pieces of furniture
// against a continuous paneled wall. The centre is kept clear for walking.
function rug(d,x,y,width,height,body,border){
  panel(d,x,y,width,height,dark,border);
  panel(d,x+2,y+2,width-4,height-4,gold,body);
  for(const Y of [y+5,y+height-6]){
    R(d,x+5,Y,width-10,1,border);
    for(let X=x+8;X<x+width-6;X+=8)R(d,X,Y,2,1,honey);
  }
  for(const X of [x+5,x+width-6]){
    R(d,X,y+6,1,height-12,border);
    for(const Y of [y+5,y+height-6]){
      O(d,X,Y,3,2,border);O(d,X,Y,1,1,gold);
    }
  }
}
function palm(d,x,y){
  O(d,x,y+1,9,2,dark);
  panel(d,x-5,y-10,11,11,dark,oak);
  R(d,x-3,y-9,3,9,honey);panel(d,x-7,y-12,15,4,shade,edge);
  for(const [dx,dy] of [[-8,-25],[5,-28],[0,-33],[-12,-19],[12,-22],[-4,-18],[7,-16]]){
    L(d,x,y-12,x+dx,y+dy,forest,2);
    const s=Math.sign(dx)||1;
    for(let i=0;i<8;i++){
      const u=x+dx+s*(i-4),v=y+dy+floor((i-3)**2/5);
      R(d,u,v,2,4,forest);R(d,u,v,1,2,i<4?'#699045':'#426c42');
    }
    R(d,x+dx-1,y+dy,2,1,'#96ad50');
  }
}
function sofa(d){
  // Curved wood arms and three spring cushions.
  O(d,80,351,38,5,'#4b3835');
  for(const x of [50,108])panel(d,x,342,5,12,ink,timber);
  panel(d,49,323,64,25,dark,honey);panel(d,50,325,62,21,shade,forest);
  for(let i=0;i<3;i++){
    const x=53+i*19;
    panel(d,x,326,19,12,forest,teal);R(d,x+2,327,15,2,jade);
    R(d,x+8,331,2,2,forest);R(d,x+8,333,2,1,jade);
    panel(d,x,339,19,7,forest,jade);R(d,x+1,340,17,1,sea);
  }
  R(d,49,346,64,4,dark);R(d,51,346,60,1,edge);
  for(const x of [46,109]){
    panel(d,x,334,7,17,ink,timber);
    R(d,x+1,335,5,3,honey);R(d,x+1,335,5,1,gold);R(d,x+1,340,1,8,oak);
  }
  // Folded paper resting on one seat.
  R(d,93,340,11,5,shade);R(d,93,339,10,5,ivory);R(d,94,340,8,1,teal);R(d,95,342,4,1,honey);
}
function lamp(d){
  for(const x of [120,131])R(d,x,340,2,11,dark);
  panel(d,117,335,19,7,dark,oak);R(d,118,335,17,2,edge);
  R(d,120,332,12,3,dark);R(d,121,332,10,1,gold);
  R(d,125,316,3,17,timber);R(d,126,316,1,16,edge);
  for(let j=0;j<10;j++){
    const a=5+floor(j/3);
    R(d,126-a,308+j,2*a+1,1,shade);
    R(d,127-a,308+j,2*a-1,1,j<2?honey:gold);
    R(d,124,308+j,3,1,cream);
  }
  R(d,117,318,19,2,timber);R(d,125,305,3,3,honey);
}
function postcards(d){
  // Postcard pigeonholes above the counter and a framed view of the hills.
  panel(d,254,311,29,24,ink,honey);
  for(let i=0;i<3;i++)for(let j=0;j<2;j++){
    const x=256+i*8,y=313+j*10;
    panel(d,x,y,8,10,shade,dark);R(d,x+2,y+2,5,6,ivory);
    R(d,x+2,y+3,5,2,[teal,orange,slate[3]][(i+j)%3]);R(d,x+1,y+7,7,2,oak);
  }
  panel(d,286,311,34,20,dark,edge);panel(d,288,313,30,16,cream,'#90a5b6');
  O(d,310,317,2,2,ivory);
  for(let i=0;i<28;i++){
    const h=round(max(0,10-abs(i-9),7-abs(i-21)*.7));
    R(d,289+i,327-h,1,h,teal);
    if(h>7)R(d,289+i,327-h,1,h-7,ivory);
  }
  R(d,289,325,28,3,sea);R(d,299,326,9,1,mint);
}
function stampDesk(d){
  O(d,288,352,41,4,'#4b3835');
  panel(d,251,332,74,21,ink,timber);
  for(let i=0;i<3;i++){
    const x=254+23*i;
    panel(d,x,341,22,10,dark,oak);R(d,x+1,342,20,1,honey);
    R(d,x+9,344,4,2,dark);R(d,x+9,344,4,1,gold);
  }
  panel(d,249,330,78,11,dark,honey);R(d,250,339,76,1,edge);
  panel(d,257,332,14,6,timber,cream);R(d,258,333,12,1,teal);
  panel(d,281,331,21,8,shade,ivory);
  R(d,284,333,6,1,'#ab9981');R(d,284,335,4,1,'#ab9981');
  panel(d,305,332,10,6,ink,scarlet);
}
function gallery(d,front){
  // Interrupt the long aisle borders at the exhibit crossing.
  for(const x of [149,232]){
    R(d,x,0,2,182,'#ab8857');R(d,x,0,1,182,cream);
    R(d,x,235,2,15,honey);R(d,x,235,1,15,cream);
    for(const y of [35,95,155,241])R(d,x-1,y,4,3,oak);
  }
  rug(d,104,249,176,55,red,'#b78051');
  for(const x of [128,255]){
    for(let k=0;k<9;k++){
      const z=abs(k-4);
      R(d,x-8+z*2,272+k,17-z*4,1,honey);
      if(z<3)R(d,x-4+z*2,272+k,9-z*4,1,red);
    }
    R(d,x-1,275,3,3,gold);
  }
  // Wooden skirting and a finished south threshold.
  for(const x of [16,239]){
    panel(d,x,347,129,16,dark,timber);
    for(let i=0;i<8;i++){const X=x+2+16*i;panel(d,X,351,13,10,shade,oak);R(d,X+1,352,10,1,honey)}
    R(d,x,347,129,2,edge);R(d,x,349,129,1,dark);
  }
  for(const X of [144,235]){
    panel(d,X,349,6,35,dark,oak);R(d,X+1,350,1,33,honey);
  }
  for(let i=0;i<4;i++){
    R(d,149,362+i*5,86,5,shade);R(d,149,362+i*5,86,3,timber);
    R(d,149,362+i*5,86,1,honey);
  }
  rug(d,161,316,62,62,forest,teal);
  // A brass compass rose, set into the floor at the end of the hall.
  O(d,192,347,17,17,honey);O(d,192,347,16,16,forest);
  for(const [u,v] of [[1,0],[0,1],[-1,0],[0,-1]]){
    for(let i=0;i<15;i++){
      const a=floor((14-i)/3);
      for(let j=-a;j<=a;j++)R(d,192+i*u+j*v,347+i*v-j*u,1,1,j<0?oak:gold);
    }
    L(d,192+4*u-4*v,347+4*v+4*u,192+9*u-9*v,347+9*v+9*u,honey);
  }
  O(d,192,347,3,3,shade);O(d,192,347,2,2,edge);
  // Keep the tall decoration behind visitors and the low furniture at their feet.
  palm(d,35,347);lamp(d);postcards(d);palm(d,341,348);
  sofa(front);stampDesk(front);
}
function galleryLife(action,seconds){
  const read=action==='reading'&&seconds<2;
  if(opts.lit){
    const strength=read?.85:.34;
    glow(w,126,316,23,21,strength);
    R(w,119,317,15,1,read?ivory:gold);
  }
  if(read){
    const n=opts.still?2:round(4*sin(seconds*PI/2));
    L(w,93,339,98,339-n,ivory);L(w,98,339-n,103,339,cream);
  }
  // Lift the stamp, hold it against the postcard, and put it back on its stand.
  const stroke=action==='seal'&&!opts.still?max(0,min(1,seconds/.36,(.92-seconds)/.4)):0;
  const x=318-round(22*stroke),y=335-round(10*sin(PI*stroke));
  if(action==='seal'&&(seconds>=.36||opts.still)){
    panel(w,293,332,6,6,C(scarlet),C(cream));R(w,295,334,2,2,C(scarlet));
  }
  R(w,x-4,y-2,9,3,C(dark));R(w,x-3,y-2,7,1,C(orange));
  R(w,x-1,y-7,3,5,C(shade));O(w,x,y-8,3,3,C(red));R(w,x-1,y-10,2,1,C(edge));
}
return {artFor,station,gallery,galleryLife};
};
