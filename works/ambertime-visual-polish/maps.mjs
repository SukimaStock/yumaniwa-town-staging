import * as original from './baseline-map.mjs';

// All coordinates below are native 72×72 atlas cells. The display stays 144×144.
// A patch records both palette indices so adoption can be reviewed or reversed.
const patchByCell = new Map();
function put(stage,x,y,after,reason) {
  const before=original.rpg_atlas_default.maps[stage-1][y][x];
  if(before===after)return;
  patchByCell.set(`${stage}:${x}:${y}`,Object.freeze({stage,x,y,before,after,reason}));
}
function row(stage,y,from,to,color,reason) {
  for(let x=from;x<=to;x++)put(stage,x,y,color,reason);
}
// The near maps keep their geometry. A few lower wall cells give buildings weight.
for(const [stage,x,y] of [[2,46,26],[2,47,26],[2,53,26],[2,54,26],[2,52,56],[2,53,56],[2,59,56],[2,60,56],[3,12,30],[3,17,30],[3,43,28],[3,48,28],[3,49,52],[3,54,52]]) {
  if(original.rpg_atlas_default.maps[stage-1][y][x]==='E')put(stage,x,y,'C','wall-base');
}
for(const [stage,x,y] of [[2,48,18],[2,49,18],[2,52,20],[2,53,20],[3,14,25]]) {
  if(original.rpg_atlas_default.maps[stage-1][y][x]==='A')put(stage,x,y,'B','roof-light');
}
// Three adjoining mountain silhouettes had long level feet. Keep the ridge,
// footprint and nearby paths; give the existing mass an uneven shoulder and foot.
for(const [x,y,c] of [[21,5,'7'],[22,6,'7'],[23,8,'7'],[16,9,'8'],[14,11,'8'],[13,12,'8'],[9,11,'8'],[10,11,'7'],[11,12,'7'],[7,13,'8'],[3,17,'8'],[2,18,'8'],[2,19,'8'],[3,19,'8'],[4,19,'8'],[5,20,'7'],[6,20,'7'],[7,20,'7'],[8,20,'7'],[17,20,'7'],[23,20,'7'],[24,20,'7'],[25,20,'7'],[26,20,'7'],[27,20,'7'],[28,19,'8'],[29,19,'8'],[30,19,'8'],[31,19,'8'],[32,19,'8'],[32,18,'8'],[32,17,'8'],[29,16,'8'],[30,16,'8'],[31,16,'8'],[32,16,'8'],[4,24,'8'],[5,24,'8'],[6,24,'8'],[7,24,'8'],[24,24,'8'],[25,24,'8'],[26,24,'8'],[25,23,'8'],[24,23,'8'],[6,23,'8'],[5,23,'8']]) {
  if('78'.includes(original.rpg_atlas_default.maps[3][y][x]))put(4,x,y,c,'mountain-contour');
}
// The right slope uses the existing darker vegetation color, not a new palette.
for(const [y,a,b] of [[7,21,21],[8,21,22],[9,21,23],[10,22,24],[11,22,25],[12,23,26],[13,23,26],[14,24,27],[15,24,28],[16,25,28],[17,25,30],[18,26,30],[19,26,27]]) {
  for(let x=a;x<=b;x++)if(original.rpg_atlas_default.maps[3][y][x]==='7')put(4,x,y,'5','mountain-slope');
}
for(const [y,a,b] of [[13,10,11],[14,10,12],[15,11,13],[16,11,14],[17,12,15],[18,12,16],[19,13,17]]) {
  for(let x=a;x<=b;x++)if(original.rpg_atlas_default.maps[3][y][x]==='7')put(4,x,y,'5','near-mountain-slope');
}
export const MAP_PATCHES=Object.freeze([...patchByCell.values()]);
export const MAP_CASES=Object.freeze(original.STAGES.map((label,i)=>({
 id:`map-${i+1}`, label, width:144, height:144, nativeScale:2,
 changed:MAP_PATCHES.some(p=>p.stage===i+1),
 reason:i===0?'蒸留所と余白は現行を維持。':i===1||i===2?'建物の裾と屋根の数ドットを調整。':i===3?'山の肩と裾を清書し、既存色で斜面を分けた。':i===4?'海岸線と島の位置は現行を維持。':'地球の輪郭と大陸の配置は現行を維持。',
 supports:{season:i<4,weather:i<3,relationship:i>0}
})));
export const SHOP_OPTIONS=Object.freeze([
 {id:'town-liquor',label:'井上酒店',stage:2},
 {id:'supermarket',label:'ふたばマート',stage:2},
 {id:'department',label:'大屋百貨店',stage:3},
 {id:'bar',label:'バー 灯',stage:2},
 ...original.STORE_CANDIDATES.map(s=>({id:s.id,label:s.name,stage:s.stage})),
 ...original.OFFICE_LIST.map(s=>({id:s.id,label:s.name,stage:s.stage}))
]);

export function mapFixture(stage,month=3,relationship='active') {
 const active=relationship!=='none', established=relationship==='active';
 const partners=[];
 if(active) {
  for(const [id,bounds] of Object.entries(original.mapObservationBounds(stage))) {
   if(id==='retail')continue;
   partners.push({id,bounds,box:true,flowerStage:established?2:0,butterfly:established});
  }
  for(const s of original.STORE_CANDIDATES.filter(s=>s.stage===stage)) {
   partners.push({id:s.id,bounds:s.bounds,merchantCategory:s.category,box:true,flowerStage:established?2:0,butterfly:false});
  }
 }
 return {stage,month,partners};
}
function paintPatches(ctx,stage,month) {
 const colors=original.mapSeasonPalette(stage,month,original.rpg_atlas_default.colors);
 for(const p of MAP_PATCHES)if(p.stage===stage){ctx.fillStyle=colors[p.after];ctx.fillRect(p.x*2,p.y*2,2,2);}
}
function dots(ctx,cells){for(const[x,y,color]of cells){ctx.fillStyle=color;ctx.fillRect(x*2,y*2,2,2);}}
export function drawMapCase(ctx,id,{variant='current',time=2000,month=3,weather='auto',relationship='active'}={}) {
 const stage=Number(String(id).replace(/^map-/,''));
 if(!Number.isInteger(stage)||stage<1||stage>6)throw new RangeError('Unknown map case');
 const fixture=mapFixture(stage,month,relationship);
 const mode=stage<=3?(weather==='auto'?original.mapWeatherKey(stage,month,1):weather):'';
 ctx.save();ctx.imageSmoothingEnabled=false;
 original.renderMap(ctx,stage,month);
 if(variant==='improved')paintPatches(ctx,stage,month);
 original.drawMapSeason(ctx,stage,month,fixture);
 dots(ctx,original.mapWeatherStaticPixels(stage,month,mode,original.rpg_atlas_default.maps,fixture));
 if(relationship!=='none') {
  if(stage===2||stage===3)for(const p of fixture.partners) {
   const [x,y,w,h]=p.bounds;original.marker(ctx,x+w/2,y+h/2,'#e6d49e');
  }
  else if(stage===4)original.marker(ctx,88,40,'#e6d49e');
  else if(stage===5)original.marker(ctx,76,86,'#e6d49e');
 }
 const bar=fixture.partners.find(p=>p.id==='bar');
 if(bar)original.drawMerchant(ctx,bar.bounds,'町のバー');
 original.drawMapScenery(ctx,fixture);
 const blocked=[...Object.values(original.merchants[stage]??{}).map(b=>b.map(v=>v*2)),...original.mapWeatherProtected(stage,fixture)];
 if(!['rain','snow'].includes(mode))dots(ctx,original.mapAmbientPixels(stage,time,original.rpg_atlas_default.maps,blocked));
 dots(ctx,original.mapWeatherMotionPixels(stage,mode,time,original.rpg_atlas_default.maps,original.mapWeatherProtected(stage,fixture)));
 ctx.restore();
 return {stage,weather:mode,season:original.mapSeasonKey(stage,month)};
}

// Each common storefront preserves its map category and its 16×16 footprint.
// 1 cell is 1 recall pixel. The category colors come from the existing game.
export const SHOP_PALETTE=Object.freeze({k:'#282832',t:'#a0785a',r:'#644632',w:'#f0e6c8',b:'#5a5a64',s:'#d9cba4'});
export const SHOP_TEMPLATES=Object.freeze({
 '酒販店':[
  '.....kkkkkk.....','....kttttttk....','...kttttttttk...','..kttttttttttk..',
  '.kttttttttttttk.','kkkkrrrrrrrrkkkk','.ssssssssssssss.','.wwwwwwwwwwwwww.',
  '.wwbbbbwwbbbbww.','.wwbssbwwbssbww.','.wwbbbbwwbbbbww.','.wwwwwwwkwwwkww.',
  '.wwwwwwwkwwwkww.','.swwwwwwkwwwkws.','.kkkkkkkkskskkk.','..kkkkkkkkkkkk..'
 ],
 '飲食店':[
  '.....kkkkkk.....','....kttttttk....','...kttttttttk...','..kttttttttttk..',
  '.ktttwttttwtttk.','kkkkkwkkkkwkkkkk','.ssssssssssssss.','.wwwwwwwwwwwwww.',
  '.wwbbbbwwbbbbww.','.wwbssbwwbssbww.','.wwbbbbwwbbbbww.','.wwkwwwkwwwwwww.',
  '.wwkwwwkwwwwwww.','.swkwwwkwwwwwws.','.kkkskskkkkkkkk.','..kkkkkkkkkkkk..'
 ],
 'バー':[
  '.kk.............','.krk............','.krk............','.kkkkkkkkkkkkkk.',
  'kttttttttttttttk','krrrrrrrrrrrrrrk','.ssssssssssssss.','.wwwwwwwwwwwwww.',
  '.wwbbbbwwwwwwww.','.wwbssbwwwwwwww.','.wwbbbbwwwwwwww.','.wwwwwwwkwwwkww.',
  '.wwwwwwwkwwwkww.','.swwwwwwkwwwkws.','.kkkkkkkkskskkk.','..kkkkkkkkkkkk..'
 ]
});
// Validate exported art at startup rather than letting a ragged row smear pixels.
for(const [name,rows]of Object.entries(SHOP_TEMPLATES)) {
 if(rows.length!==16||rows.some(r=>r.length!==16))throw new Error(`Invalid storefront template: ${name}`);
}
function drawTemplate(ctx,rows,x,y) {
 rows.forEach((row,j)=>[...row].forEach((key,i)=>{if(key!=='.'){ctx.fillStyle=SHOP_PALETTE[key];ctx.fillRect(x+i,y+j,1,1);}}));
}
function drawOffice(ctx,x,y) {
 const p=(dx,dy,w,h,c)=>{ctx.fillStyle=c;ctx.fillRect(x+dx,y+dy,w,h);};
 p(1,0,16,1,'#9a6448');p(0,1,18,4,'#9a6448');p(0,5,18,1,'#644632');
 p(1,6,16,12,'#dbcca8');p(1,6,16,1,'#b9a680');p(2,17,14,1,'#b9a680');
 p(6,12,6,6,'#293a3b');p(7,13,4,5,'#424853');
 p(3,9,3,2,'#5a5a64');p(12,9,3,2,'#5a5a64');
}
function clearMapBuildingFragments(ctx,stage,bounds) {
 // A recall crop can contain pieces of the map's larger symbolic house beneath
 // its 4×4 shop sign. Remove only those building cells, never roads or coastlines.
 const grid=original.rpg_atlas_default.maps[stage-1];
 const allowed=stage===4?'578':'49';
 const [bx,by,bw,bh]=bounds.map(n=>n/2);
 const groundAt=(x,y)=>{
  for(let d=1;d<=8;d++)for(let dy=-d;dy<=d;dy++)for(const dx of [-d+Math.abs(dy),d-Math.abs(dy)]) {
   const tile=grid[y+dy]?.[x+dx];if(allowed.includes(tile??'!'))return tile;
  }
  return stage===4?'8':'9';
 };
 for(let y=by-2;y<by+bh+2;y++)for(let x=bx-2;x<bx+bw+2;x++) {
  if(!'023ABE'.includes(grid[y]?.[x]??'!'))continue;
  ctx.fillStyle=original.rpg_atlas_default.colors[groundAt(x,y)];ctx.fillRect(x*2,y*2,2,2);
 }
}
const improvedExteriorCache=new Map();
export function getShopExterior(id,variant='current') {
 if(variant!=='improved')return original.recallShopExterior(id);
 if(improvedExteriorCache.has(id))return improvedExteriorCache.get(id);
 const store=original.STORE_CANDIDATES.find(s=>s.id===id);
 const office=original.OFFICE_BY_ID[id];
 const stage=store?.stage??office?.stage??[2,3].find(n=>Object.hasOwn(original.landmarks[n],id));
 if(!stage||id==='retail')return null;
 const bounds=store?.bounds??original.mapObservationBounds(stage)[id];
 const [x,y,w,h]=bounds;
 const zoom=Math.max(1,Math.min(office?3:2,Math.floor(24/Math.max(w,h))));
 const tx=Math.round(16-zoom*(x+w/2)),ty=Math.round(16-zoom*(y+h/2));
 const canvas=document.createElement('canvas');canvas.width=canvas.height=32;
 const ctx=canvas.getContext('2d');ctx.imageSmoothingEnabled=false;
 ctx.setTransform(zoom,0,0,zoom,tx,ty);original.renderMap(ctx,stage);
 paintPatches(ctx,stage,null);
 if(store)clearMapBuildingFragments(ctx,stage,bounds);
 if(id==='bar')original.drawMerchant(ctx,bounds,'町のバー');
 // The map's regional office is already drawn in the base atlas.
 if(office&&stage<5)original.drawMapScenery(ctx,{stage,partners:[{id,bounds}]});
 ctx.resetTransform();
 if(store)drawTemplate(ctx,SHOP_TEMPLATES[store.category],tx+x*zoom,ty+y*zoom);
 if(office&&stage>=5)drawOffice(ctx,tx+x*zoom,ty+y*zoom);
 // Same dimming used by the current recall player, applied after all pixel art.
 ctx.fillStyle='rgba(25,20,30,0.27)';ctx.fillRect(0,0,32,32);
 improvedExteriorCache.set(id,canvas);return canvas;
}
