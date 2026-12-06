import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import * as baseMap from '../visual-polish/baseline-map.mjs';
import {recallPixelScenes as baselineScenes,drawScene as baselineDraw,drawRecallOverlay as baselineOverlay} from '../visual-polish/baseline-recall.mjs';
import {MAP_PATCHES,mapFixture,drawMapCase} from '../visual-polish/maps.mjs';
import {RECALL_CASES,drawRecallCase} from '../visual-polish/recalls.mjs';

const source=readFileSync(new URL('../v69/game.js',import.meta.url),'utf8');
const extract=(a,b)=>{const start=source.indexOf(a),end=source.indexOf(b,start);assert(start>=0&&end>start,a);return source.slice(start,end);};
const one=(re)=>{const m=source.match(re);assert(m,re.source);return m[0];};
const recall=runInNewContext([
 one(/^var recallPixelScenes=.*;$/m),
 one(/^var legacyArt = .*;$/m),
 extract('function recallStepIndex(', 'const recallShopExteriors = new Map();'),
 extract('function drawScene(ctx,view,time=2000){','// run18/src/ambertime/recall/debug-scene.mjs'),
 '({drawScene,drawRecallOverlay,recallPixelScenes})'
].join('\n'),{recallShopExterior:()=>null});
const raster=(w,h)=>({pixels:Array(w*h).fill(null),fillStyle:'',
 clearRect(x,y,a,b){this.paint(x,y,a,b,null);},fillRect(x,y,a,b){this.paint(x,y,a,b,this.fillStyle);},
 paint(x,y,a,b,color){for(let j=y;j<y+b;j++)for(let i=x;i<x+a;i++)if(i>=0&&i<w&&j>=0&&j<h)this.pixels[j*w+i]=color;},
 save(){},restore(){}});

test('the independent source and all unselected source assets remain intact',()=>{
 assert.equal(JSON.stringify(recall.recallPixelScenes),JSON.stringify(baselineScenes));
 assert.match(source,/renderMap\(ctx, safe, month\);\s*drawApprovedMapPolish\(ctx, safe, month\);\s*drawMapSeason\(ctx, safe, month, scene3\);/);
 assert.match(source,/drawScene\(ctx,drawView,ms\);/);
 assert.match(source,/drawRecallOverlay\(ctx,clip,ms,drawView\);/);
});

test('approved recall art is pixel-identical to the trial at eight times, four bottles and both labels; retained cases are unchanged',()=>{
 const selected=new Set(['home-shelf','pickup','shop-start','visit','handover']);
 for(const {id} of RECALL_CASES)for(const time of [0,200,499,750,1000,1499,1750,1999])
 for(const bottleShape of ['round','square','slender','fancy'])for(const label of ['cream','dark'])for(const bottles of id==='home-shelf'?[0,1,6]:[6]){
  const opt={time,bottleShape,label,bottles,storeId:'town-liquor',caskType:'bourbon'};
  const shop=['delivery','shop-start','pickup'].includes(id);
  const view={art:id==='pickup'?'delivery':id,scene:'neutral',bottles,bottleShape,label,caskType:opt.caskType,
    ...(shop?{shopId:'town-liquor'}:{}),...(shop&&id!=='pickup'?{storeExteriorId:'town-liquor'}:{}),
    ...(id==='pickup'?{returned:true}:{})};
  const actual=raster(32,32),expected=raster(32,32);
  recall.drawScene(actual,view,time);recall.drawRecallOverlay(actual,view,time);
  drawRecallCase(expected,id,{...opt,variant:selected.has(id)?'improved':'current'});
  assert.deepEqual(actual.pixels,expected.pixels,id+'/'+time+'/'+bottleShape+'/'+label+'/'+bottles);
 }
});

test('other store IDs and generic shop totals are not opted into the selected town-liquor art',()=>{
 for(const shopId of ['supermarket','bar','department','unknown',undefined])
 for(const art of ['shop-start','delivery'])for(const returned of art==='delivery'?[false,true]:[false])
 for(const time of [0,750,1499,1999]){
  const view={art,scene:'neutral',shopId,returned,bottleShape:'fancy',label:'dark',bottles:6};
  const actual=raster(32,32),expected=raster(32,32);
  recall.drawScene(actual,view,time);recall.drawRecallOverlay(actual,view,time);
  baselineDraw(expected,view,time);baselineOverlay(expected,view,time);
  assert.deepEqual(actual.pixels,expected.pixels,art+'/'+shopId+'/'+returned+'/'+time);
 }
});

test('map stages 2–4 receive exactly the accepted overlays with identical final drawing order',()=>{
 const args=['mapProgress','clampStage','mapSceneryProjection','shopPositions','renderMap','drawMapSeason','drawMapWeather','marker','drawMerchant','drawMapScenery','mapSeasonPalette','rpg_atlas_default','MAP_CELL'];
 const env={mapProgress:game=>({activeShops:new Set(game.ids),reached:{near:game.active,national:game.active}}),
   clampStage:n=>n,mapSceneryProjection:()=>{throw Error('No game state');},
   shopPositions:stage=>Object.fromEntries(Object.entries(baseMap.mapObservationBounds(stage)).filter(([id])=>!['retail','trial-region-desk'].includes(id)).map(([id,[x,y,w,h]])=>[id,[x+w/2,y+h/2]]))};
 for(const k of args.slice(4))env[k]=baseMap[k];
 const code=extract('const approvedMapPolish = ','function drawGameMap(')+'\n'+one(/^function drawGameMap\([^]*?^}/m)+'\n({drawGameMap,approvedMapPolish})';
 const api=runInNewContext(code,env);
 assert.deepEqual(JSON.parse(JSON.stringify(api.approvedMapPolish)),Object.fromEntries([2,3,4].map(stage=>[stage,MAP_PATCHES.filter(p=>p.stage===stage).map(p=>[p.x,p.y,p.after])])));
 const record=()=>({calls:[],save(){},restore(){},fillStyle:'',fillRect(...a){this.calls.push([...a,this.fillStyle]);}});
 for(const stage of [1,2,3,4,5,6])for(const month of [0,3,6,9])for(const relationship of ['none','new','active'])for(const time of [0,2000]){
  const scene=mapFixture(stage,month,relationship),ctx=record();
  api.drawGameMap({getContext:()=>ctx},{ids:scene.partners.map(p=>p.id),active:relationship!=='none',core:{month},seed:1},stage,6,scene);
  const mode=baseMap.mapWeatherKey(stage,month,1),blocked=[...Object.values(baseMap.merchants[stage]??{}).map(b=>b.map(v=>v*2)),...baseMap.mapWeatherProtected(stage,scene)];
  const dots=[];
  if(!['rain','snow'].includes(mode))dots.push(...baseMap.mapAmbientPixels(stage,time,baseMap.rpg_atlas_default.maps,blocked));
  dots.push(...baseMap.mapWeatherMotionPixels(stage,mode,time,baseMap.rpg_atlas_default.maps,baseMap.mapWeatherProtected(stage,scene)));
  for(const[x,y,c]of dots){ctx.fillStyle=c;ctx.fillRect(x*2,y*2,2,2);}
  const expected=record();
  drawMapCase(expected,'map-'+stage,{month,time,relationship,weather:'auto',variant:[2,3,4].includes(stage)?'improved':'current'});
  assert.deepEqual(ctx.calls,expected.calls,'map '+stage+'/'+month+'/'+relationship+'/'+time);
 }
});
