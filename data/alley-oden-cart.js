(function () {
const YATAI_WIDTH = 128;
const YATAI_HEIGHT = 108;

function drawYatai(ctx, {moving=false, phase=0, steamPhase=0, reduced=false}={}) {
  const C = {
    ink:'#29241f', shadow:'#362b23', iron:'#393a33', ironLight:'#6d6a57',
    darkWood:'#493427', woodShade:'#65452e', wood:'#89603c', woodLight:'#a17a4f',
    edge:'#ba9360', paleWood:'#c4a071', grain:'#765135', grainLight:'#a88558',
    roofDark:'#373734', roof:'#514e47', roofLight:'#656154', roofEdge:'#7c7560',
    clothDark:'#602e2a', cloth:'#894637', clothLight:'#a3644d', clothHem:'#ba8362',
    paper:'#ddc39b', steelDark:'#54554b', steel:'#939482', steelLight:'#c2bea1',
    broth:'#795334', brothLight:'#977048', egg:'#e1cca2', eggLight:'#f1dfb5',
    daikon:'#d2bf8e', daikonLight:'#e7d3a5', konjac:'#77796b', konjacLight:'#a5a58b',
    fishcake:'#bc8851', fishcakeLight:'#dab275', kombu:'#424a32', kombuLight:'#647047',
    lanternDark:'#6c3025', lantern:'#ad4e2e', lanternLight:'#d87b3e', lanternCore:'#edaa59'
  };
  const r=(x,y,w,h,c)=>{ctx.fillStyle=c;ctx.fillRect(Math.round(x),Math.round(y),Math.round(w),Math.round(h));};
  const px=(x,y,c)=>r(x,y,1,1,c);
  const ln=(x0,y0,x1,y1,c)=>{
    x0=Math.round(x0);y0=Math.round(y0);x1=Math.round(x1);y1=Math.round(y1);
    let dx=Math.abs(x1-x0),sx=x0<x1?1:-1,dy=-Math.abs(y1-y0),sy=y0<y1?1:-1,e=dx+dy;
    for(let k=0;k<300;k++){px(x0,y0,c);if(x0===x1&&y0===y1)break;const e2=2*e;if(e2>=dy){e+=dy;x0+=sx;}if(e2<=dx){e+=dx;y0+=sy;}}
  };
  const oval=(cx,cy,rx,ry,c)=>{
    for(let y=-ry;y<=ry;y++){
      const half=Math.floor(rx*Math.sqrt(Math.max(0,1-y*y/(ry*ry))));
      r(cx-half,cy+y,half*2+1,1,c);
    }
  };
  ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.imageSmoothingEnabled=false;
  ctx.clearRect(0,0,YATAI_WIDTH,YATAI_HEIGHT);

  // A quiet, stepped ground shadow; no blur or filtered outlines.
  r(16,99,96,4,'#30271f58');r(10,100,108,2,'#30271f42');
  r(23,85,82,7,C.shadow);r(26,91,76,2,C.ink);
  r(25,85,2,8,C.woodShade);r(100,85,2,8,C.darkWood);
  // Wooden wheels, with an iron tyre and six restrained spokes.
  for(const cx of [32,96]){
    oval(cx,92,10,10,C.ink);oval(cx,92,8,9,C.iron);
    oval(cx,92,7,8,C.woodShade);oval(cx,92,6,7,C.darkWood);
    const spin=moving?((phase%1+1)%1)*Math.PI/3:0;
    for(let spoke=0;spoke<6;spoke++){
      const a=spoke*Math.PI/3+spin;
      ln(cx+Math.cos(a)*2,92+Math.sin(a)*2,cx+Math.cos(a)*6,92+Math.sin(a)*7,C.woodLight);
    }
    ln(cx-5,86,cx-2,84,C.ironLight);r(cx-1,90,3,4,C.ironLight);px(cx,91,C.paper);
    r(cx-6,99,12,1,C.shadow);
  }

  // Backboard and dark interior, seen through the serving opening.
  r(15,29,96,58,C.ink);
  r(21,31,84,29,C.woodShade);
  r(25,33,76,24,C.darkWood);
  r(26,34,73,2,'#513a2a');
  r(27,36,1,21,'#60412b');r(58,35,1,23,'#3b2c22');r(99,35,1,22,C.shadow);
  r(27,53,73,4,'#3b2b21');r(27,54,73,1,'#5e412b');

  // Front joinery: individual planks, deliberately sparse grain and square nails.
  r(20,62,87,23,C.darkWood);
  const boardShades=['#8c633f','#916943','#845b37','#926942','#89603b','#946d46','#855c39'];
  for(let i=0;i<7;i++){
    const x=23+i*11;
    r(x,64,10,18,boardShades[i]);r(x,64,1,18,C.grainLight);
    r(x+9,64,1,18,C.woodShade);r(x+1,81,8,1,C.grain);
    // Short grain follows each board, instead of a noisy all-over scratch pattern.
    const gy=68+(i*3%7);
    r(x+4,gy,1,6,C.grain);r(x+5,gy+2,1,4,C.grainLight);
    if(i===1||i===5){r(x+3,76,3,1,C.grain);r(x+4,75,1,3,C.grain);}
    px(x+2,65,C.iron);px(x+7,79,C.iron);
  }
  r(21,82,85,3,C.woodShade);r(22,82,83,1,C.edge);r(21,85,86,2,C.shadow);
  r(21,62,85,2,C.woodLight);

  // Three separate, weighted cotton noren panels.
  for(let i=0;i<3;i++){
    const x=64+i*14, bottom=52+(i===1?1:0);
    r(x,31,13,bottom-30,C.clothDark);r(x+1,34,11,bottom-33,C.cloth);
    r(x+1,34,1,bottom-34,C.clothLight);r(x+11,34,1,bottom-33,C.clothDark);
    r(x+1,31,10,2,'#73382e');r(x+2,bottom,9,1,C.clothHem);
    px(x+10,bottom-1,C.clothLight);
  }
  // 9-pixel kana, kept on one grid so the label remains part of the sprite.
  const glyphs=[
    ['000100000','000100100','111111010','000100001','000100000','000111100','001100010','010100001','100100001','100100010','011001100'],
    ['111111111','000001000','000010000','000101010','000100101','000100000','000100000','000010000','000010000','000001100','000000011'],
    ['000100000','000100000','001000000','001000000','001000000','010110000','011001000','010001000','100001001','100001010','000000100']
  ];
  glyphs.forEach((glyph,i)=>glyph.forEach((row,y)=>[...row].forEach((bit,x)=>{if(bit==='1')px(66+i*14+x,36+y,C.paper);})));

  // The worktop has a visible top, a light front arris, and a deep underside.
  r(15,56,96,3,C.woodLight);r(13,59,100,4,C.darkWood);
  r(15,58,96,3,C.edge);r(15,58,96,1,C.paleWood);r(16,61,94,1,C.wood);
  r(18,62,91,1,C.shadow);
  r(62,57,17,1,C.wood);r(89,57,11,1,C.wood);

  // Six-compartment oden pan, its top is taller than its front wall.
  r(21,44,42,13,C.shadow);r(22,42,40,13,C.steelDark);
  r(24,41,36,1,C.steelLight);r(23,42,38,2,C.steel);
  r(24,44,36,8,C.broth);r(25,44,34,1,C.brothLight);
  r(23,44,1,9,C.steelLight);r(60,44,1,9,C.steelDark);
  r(35,44,1,8,C.steelLight);r(47,44,1,8,C.steelLight);
  r(24,48,36,1,C.steel);r(25,48,34,1,'#a49b79');
  // Daikon, egg, triangle of konjac, chikuwa, knotted kombu, fried fishcake.
  r(27,44,5,3,C.daikon);r(28,44,3,1,C.daikonLight);px(29,46,'#baa875');
  r(39,44,4,3,C.egg);r(40,43,2,1,C.egg);r(40,44,2,1,C.eggLight);px(42,46,C.daikon);
  for(let y=0;y<4;y++)r(53-y,44+y,1+y*2,1,C.konjac);
  r(52,45,2,1,C.konjacLight);px(52,47,'#555f53');px(55,46,'#5e655a');
  r(27,50,5,2,C.fishcake);r(28,49,3,1,C.fishcakeLight);r(28,50,2,1,C.broth);px(31,50,C.fishcakeLight);
  r(39,49,2,3,C.kombu);r(42,49,1,3,C.kombuLight);r(38,50,6,1,C.kombu);r(40,50,2,2,C.kombuLight);
  r(51,49,6,3,C.fishcake);r(52,49,4,1,C.fishcakeLight);px(54,51,'#9a6238');
  r(22,53,40,3,C.steelDark);r(23,53,38,1,C.steelLight);r(24,54,35,1,C.steel);
  r(21,46,2,5,C.iron);r(61,46,3,5,C.iron);px(22,46,C.steelLight);px(62,46,C.steel);
  // A little bowl and upright chopsticks keep the counter in use, without clutter.
  r(69,54,11,2,C.paper);r(70,56,9,1,'#b29b77');r(72,57,5,1,'#846c50');
  r(70,53,9,1,'#ede0bf');r(72,54,5,1,'#8f8064');
  r(86,53,5,4,C.woodShade);r(87,54,3,2,C.woodLight);
  ln(86,53,85,49,C.paleWood);ln(88,53,89,48,C.edge);ln(90,53,91,50,C.paleWood);

  // Structural uprights and their narrow iron straps.
  for(const x of [18,103]){
    r(x,29,5,55,C.darkWood);r(x,30,1,52,C.edge);r(x+1,31,2,51,C.woodShade);r(x+4,30,1,54,C.shadow);
    for(const y of [58,77]){r(x-1,y,7,4,C.iron);r(x,y,5,1,C.ironLight);px(x+1,y+1,C.paper);px(x+4,y+2,'#21231f');}
  }

  // Lantern and a small iron hook. Broad colour bands suggest paper curvature.
  ln(106,32,113,32,C.iron);ln(113,32,113,36,C.iron);px(111,32,C.ironLight);
  r(110,36,8,2,C.ink);r(108,39,12,16,C.lanternDark);r(109,37,10,21,C.lanternDark);
  r(110,39,8,16,C.lantern);r(111,38,6,18,C.lanternLight);r(112,40,4,13,C.lanternCore);
  r(110,56,8,2,C.lanternDark);r(111,58,6,2,C.ink);
  for(const y of [40,44,48,52,55]){r(109,y,10,1,'#a15733');r(112,y,4,1,'#cb803f');}
  r(109,41,1,11,'#7e3527');r(117,40,1,13,'#9b4229');px(112,39,'#f1ba71');

  // Three courses of roof shingles, their joints staggered. Thickness reads at 1x.
  const starts=[13,9,5], widths=[102,110,118];
  r(13,8,102,2,C.roofDark);r(11,10,106,1,C.roofEdge);
  for(let course=0;course<3;course++){
    const x0=starts[course],y=10+course*5,w=widths[course];
    r(x0,y,w,5,C.roofDark);
    for(let x=x0+1;x<x0+w-1;x++){
      const n=Math.floor((x+course*9)/18),at=(x+course*9)%18;
      const shade=[C.roof,C.roofLight,'#56544b','#494942'][(n+course)%4];
      r(x,y+1,1,3,at===0?C.roofDark:shade);
      if(at>1&&at<14)px(x,y+4,n%2?C.roofEdge:'#706a57');
      if((at===5&&n%2===0)||(at===11&&n%3===1))px(x,y+2,n%2?'#4b4c44':'#666255');
    }
    // Two small irregular corners per course, enough wear to feel used.
    px(x0+27+course*7,y+4,C.roofDark);px(x0+w-22,y+4,C.roofDark);
  }
  r(3,25,122,3,C.shadow);r(4,25,120,1,C.edge);r(6,26,116,1,'#967951');
  r(7,28,114,3,C.ink);r(10,28,108,1,'#514333');
  r(17,31,91,1,C.shadow);

  // Steam comes from the actual pan, with thin broken curves and soft opacity.
  // A frame has at most three wisps; it disappears while the cart travels.
  if(!moving&&!reduced){
    const origins=[31,42,53];
    origins.forEach((x,i)=>{
      const t=((steamPhase+i/3)%1+1)%1, rise=Math.floor(t*12), y=43-rise;
      const drift=[0,0,1,1,0,-1,-1,0][Math.floor(t*8)%8];
      const alpha=t<.22?'b0':t<.65?'88':'48';
      r(x+drift,y,2,1,'#e6d7b8'+alpha);r(x+drift-1,y-2,1,2,'#e6d7b8'+alpha);
      if(t>.3&&t<.8)px(x+drift,y-4,'#e6d7b858');
    });
  }
  ctx.restore();
}

const scene=window.TOWN_SCENE_MAPS.tomogushi_alley_map;
const id='alley_oden_cart', triggerId='alley_oden_work', home=16;
scene.props.push({id,objectId:id,x:home,y:11.5,w:4,h:3.375,footY:14.69,enabled:true,
  collision:{enabled:true,x:.12,y:.68,w:.76,h:.26},
  interaction:{enabled:true,triggerId,x:.08,y:.05,w:.84,h:.89},tap:{enabled:true,x:.06,y:.04,w:.88,h:.92}});
scene.triggers.push({id:triggerId,type:'work',workId:'oden',label:'おでん屋台',actionLabel:'遊ぶ',
  text:'鍋から湯気が立っている。',area:{x:home,y:13,w:4,h:2},tapPadding:0});
const canvas=document.createElement('canvas');
canvas.width=YATAI_WIDTH;
canvas.height=YATAI_HEIGHT;
const frames=new Map();
function sprite(moving,index,reduced){
  const key=[moving,index,reduced].join('/');
  if(!frames.has(key)){
    drawYatai(canvas.getContext('2d'),{moving,phase:index/8,steamPhase:index/12,reduced});
    frames.set(key,canvas.toDataURL());
  }
  return frames.get(key);
}
const object={id,category:'furniture',type:'cart',src:sprite(false,0,false)};
window.YUMANIWA_WORLD_OBJECTS.objects[id]=object;
const preference=matchMedia('(prefers-reduced-motion: reduce)');
let elapsed=0,previous=0,activePart=null,holdUntil=0;
const areaTitle=document.getElementById('area-title');
const offsets=window.YUMANIWA_TOWN_PROP_RENDER_OFFSETS ||= {};
offsets[id]=function(active){
  if(window.isEditMode || window.debugMode) return 0;
  const now=performance.now();
  const delta=now-previous;
  previous=now;
  if(activePart!==active){
    activePart=active;
    holdUntil=now+3200;
  }
  if(areaTitle?.classList.contains('visible')) holdUntil=now+850;
  if(now<holdUntil) return 0;
  const before=elapsed;
  if(delta<500 && !document.hidden && !preference.matches) elapsed+=delta;
  const leg=Math.floor(elapsed/95000);
  const progress=Math.max(0,(elapsed%95000-90000)/5000);
  const moving=progress>0 && !preference.matches;
  const distance=Math.round(32*(leg%2 ? 1-progress : progress))/16;
  const nextX=home-distance;
  if(active.x!==nextX){
    const nextPart=Object.assign({},active,{x:nextX});
    const tiles=getTilesCoveredByPixelRect(getTownPartCollisionRectPixels(nextPart));
    const feet=getPlayerHitbox(player.x,player.y);
    if(tiles.some(tile=>isColliding(feet,{x:tile.x*TILE_SIZE,y:tile.y*TILE_SIZE,w:TILE_SIZE,h:TILE_SIZE}))){
      elapsed=before;
      return 0;
    }
    active.x=nextX;
    rebuildCollisionGridFromBase();
  }
  const trigger=window.activeTownSceneDef.triggers.find(item=>item.id===triggerId);
  if(trigger) trigger.area.x=active.x;
  const index=preference.matches?0:moving?Math.floor(distance*16)%8:Math.floor(elapsed/200)%12;
  const next=sprite(moving,index,preference.matches);
  if(next!==object.src && window.YUMANIWA_STATION_PLAZA_PROPS.preloadPropImage(next,{retryOnError:true})?.loaded){
    object.src=next;
  }
  return 0;
};
})();
