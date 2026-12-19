// The board shares the town's material ramps, with one dark pixel at the edge.
// Anchors sit on the ground line. The lit side stays on the left of the kitten.
function makeBoardSprites(){
 const tones=['#211d2b','#392d30','#785039','#986342','#b78051','#e7ba7d',
  '#833932','#ae4834','#ed8348','#f1ac52','#f5cd70','#fff0ce','#f5d7a2',
  '#cba374','#e49388','#604134'];
 function dots(ctx,x,y,rows,face=1){
  rows.forEach((row,j)=>{
   for(let i=0;i<row.length;i++)if(row[i]!=='.'){
    ctx.fillStyle=tones[parseInt(row[i],16)];
    ctx.fillRect(x+face*i,y+j,1,1)
   }
  })
 }
 const tails=[
  ['.....000','....0bc0','....0ad0','...0880.','...0770.','..09870.','009880..','08770...','0000....'],
  ['.....000','....0bc0','....0ad0','....0870','....0770','...09870','0009880.','087870..','00000...'],
  ['....00..','...0bc0.','...0ad0.','....0870','....0770','...09870','0009880.','087870..','00000...'],
  ['..000...','.0bbc0..','..0aa70.','...08870','....0770','...09870','0009880.','087870..','00000...']
 ];
 const sit=[
  '...0000000...',
  '..098bbbb80..',
  '..07cbbbb870.',
  '.088cbbbb7870',
  '.078cbbcbd970',
  '0989cbccbd870',
  '0879cbddcd770',
  '078ccbd1bd70.',
  '0ccbbb0bcc0..',
  '.000000000...'
 ];
 const bow=[
  '........0000000..',
  '.......098987890.',
  '......00998797870',
  '.....09a879897880',
  '....0989879988770',
  '...087c9988877870',
  '..088bcc88887770.',
  '.0cbbcccd7870c70.',
  '0bbcc0bbbc00cc0..',
  '.0000000000000...'
 ];
 function cat(ctx,x,y,{breath,ear,blink,smile,look=0,tail=0,stretch=0}={}){
  const reach=Math.round(stretch*4);
  const up=look===2,turn=look===1?1:look===-1?-1:0;
  const sway=turn-Math.round(reach*.75);
  const hx=x-7+sway,hy=y-17+reach-(up?2:breath?1:0);
  dots(ctx,x+3,y-10-Math.round(reach/2),tails[tail]);
  if(reach>=2)dots(ctx,x-11,y-10,bow);
  else dots(ctx,x-7,y-10,sit);
  dots(ctx,hx,hy,[
   ear?'..........0':'0.........0',
   ear?'00......090':'090.....090',
   ear?'0a000000980':'09900000980',
   '09e989898e0',
   '09988788980',
   '0999aca9880',
   '0accbbbc980',
   '0bbbbbbbbc0',
   '.0cbbbbcc0.',
   '..0000000..'
  ]);
  const ex=hx+5,ey=hy+(up?5:6);
  if(smile)dots(ctx,ex-4,ey-1,['.0.....0.','0.0...0.0']);
  else if(blink)dots(ctx,ex-3,ey,['00...00']);
  else dots(ctx,ex-3,ey-1,['0.....0','0.....0']);
  dots(ctx,ex,ey+1,['6']);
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
