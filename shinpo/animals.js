// The board shares the town's material ramps, with one dark pixel at the edge.
// Anchors sit on the ground line. The lit side stays on the left of the kitten.
function makeBoardSprites(){
 const tones=['#211d2b','#392d30','#785039','#986342','#b78051','#e7ba7d',
  '#833932','#ae4834','#ed8348','#f1ac52','#f5cd70','#fff0ce','#f5d7a2',
  '#cba374','#e49388','#604134'];
 function dots(ctx,x,y,rows,face=1,palette=tones){
  rows.forEach((row,j)=>{
   for(let i=0;i<row.length;i++)if(row[i]!=='.'){
    ctx.fillStyle=palette[parseInt(row[i],16)];
    ctx.fillRect(x+face*i,y+j,1,1)
   }
  })
 }
 // Face the visiting sparrow. Keep C2's markings, head and curled tail.
 const {kitten:a,coat}=window.YUMANIWA_TABBY;
 function cat(ctx,x,y,{breath,ear,blink,smile,look=0,tail=0,stretch=0}={}){
  const p=(u,v,rows)=>dots(ctx,x+7-u,y-10+v,rows,-1,coat);
  const reach=Math.round(stretch*3);
  const lift=look===2?4:reach?0:2+(breath?1:0);
  const hx=a.faceX+reach+(look===-1?1:look===1?-1:0);
  p(0,1-(breath?1:0),a.back);
  p(1,4,a.chin);
  if(reach)p(6+reach,7,['0333567760','.00000000']);
  p(hx,-lift,a.face);
  if(ear)p(hx+a.ear,-lift,['.00','045']);
  if(smile)p(hx+1,4-lift,['4147414','1618161']);
  else if(!blink)p(hx+1,4-lift,['4157514','6168616']);
  p(0,4,a.tail);
  p(a.tipX,a.tipY-(tail>1?1:0),a.tip)
 }
 const wings=[
  ['00.....','040....','0450...','03450..','.03550.','.022340','..01221'],
  ['000000..','01444400','.0125520','..012221','....111.'],
  ['....0110','...03441','..025431','.024321.','014310..','02210...','000.....'],
  ['....000.','..004540','01345321','0122411.','.0111...']
 ];
 function bird(ctx,x,y,{face=1,tilt=0,wing=null,step=false}={}){
  const paint=(dx,dy,rows)=>dots(ctx,x+face*dx,y+dy,rows,face);
  if(wing!=null){
   if(wing===0)paint(-1,-11,['...00','..040','.0340','02310']);
   paint(-7,-8,['........0000.','......0034300','000000334b00a','0244333441c0.','.0112235bc0..','....01cdd0...','......000....']);
   paint(wing===0?-5:-7,[-13,-9,-7,-7][wing],wings[wing]);
   return
  }
  paint(-2,-2,step?['.2.2.','17.17']:['.2.2.','.1717']);
  paint(-5,-7,['.....0000..','00.0043430.','03425445330','.0123215bc0','..0111cbc0.','....00000..']);
  if(tilt>0)paint(0,-8,['..000..','.04330.','03b04a0','01b10..','.2dc0..']);
  else if(tilt<0)paint(-1,-10,['..000..','.04330.','03b04a0','01b10..','.2dc0..']);
  else paint(0,-10,['.0000..','043430.','03b04a0','01b10..','12dc0..']);
 }
 return {cat,bird}
}
