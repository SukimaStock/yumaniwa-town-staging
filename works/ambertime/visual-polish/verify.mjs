// Display fidelity/isolation checks. Run in Node with @napi-rs/canvas available.
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {createRequire} from 'node:module';
import * as baseMap from './baseline-map.mjs';
import {recallPixelScenes} from './baseline-recall.mjs';
import {MAP_CASES,MAP_PATCHES,SHOP_OPTIONS,mapFixture,drawMapCase,getShopExterior} from './maps.mjs';
import {RECALL_CASES,drawRecallCase,exportRecallProposal,getShelfBottle} from './recalls.mjs';
import {PROP_CASES,drawPropCase,keepsakeMarkup} from './props.mjs';

const require=createRequire(import.meta.url);
const {createCanvas}=require(process.env.AMBER_CANVAS_MODULE||'@napi-rs/canvas');
globalThis.document={createElement(tag){assert.equal(tag,'canvas');return createCanvas(32,32);}};
// The lab must remain a comparison against the pre-adoption, immutable source.
const pinnedHash='2e4ab5d811d6a1c9fa18c69497886987333690cdea10f5a8e56baa76bc489362';
let source=readFileSync(new URL('../v69/game.js',import.meta.url),'utf8');
if(createHash('sha256').update(source).digest('hex')!==pinnedHash){
  source=execFileSync('git',['show','7dc3c29cf834888fb44a5c91bc465edff76ccc35:works/ambertime/v69/game.js'],{
    cwd:new URL('.',import.meta.url),encoding:'utf8',maxBuffer:8*1024*1024});
}
assert.equal(createHash('sha256').update(source).digest('hex'),'2e4ab5d811d6a1c9fa18c69497886987333690cdea10f5a8e56baa76bc489362');
const beforeRecall=JSON.stringify(recallPixelScenes),beforeAtlas=JSON.stringify(baseMap.rpg_atlas_default);
const pixels=canvas=>Buffer.from(canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data);
const visible=canvas=>pixels(canvas).some((v,i)=>i%4===3&&v>0);
const counter={recallFidelity:0,mapFidelity:0,mapRenders:0,storeRenders:0,propRenders:0,brandVariants:0};

// Evaluate only the pinned original drawing slices, independently of lab wrappers.
const sceneLine=source.match(/^var recallPixelScenes=.*;$/m)[0];
const legacyLine=source.match(/^var legacyArt = .*;$/m)[0];
const motion=source.slice(source.indexOf('function recallStepIndex('),source.indexOf('const recallShopExteriors = new Map();'));
const drawing=source.slice(source.indexOf('function drawScene(ctx,view,time=2000){'),source.indexOf('// run18/src/ambertime/recall/debug-scene.mjs'));
const overlayStart=source.indexOf("        if(clip.shopId && (!clip.storeExteriorId || clip.storeExteriorId === 'town-liquor')){");
const overlay=source.slice(overlayStart,source.indexOf('\n      }\n    };',overlayStart));
const originalRecall=Function('recallShopExterior',`${sceneLine}\n${legacyLine}\n${motion}\n${drawing}\nfunction overlay(ctx,clip,ms){${overlay}\n}\nreturn (ctx,view,ms)=>{drawScene(ctx,view,ms);overlay(ctx,view,ms);};`)(id=>getShopExterior(id,'current'));
for(const item of RECALL_CASES)for(const time of [0,200,499,750,1000,1499,1750,1999])for(const bottleShape of ['round','square','slender','fancy'])for(const label of ['cream','dark']) {
  const options={time,bottleShape,label,bottles:6,storeId:'town-liquor',caskType:'bourbon'};
  const shop=['delivery','shop-start','pickup'].includes(item.id);
  const view={art:item.id==='pickup'?'delivery':item.id,scene:'neutral',bottles:6,bottleShape,label,caskType:'bourbon',...(shop?{shopId:'town-liquor'}:{}),...(shop&&item.id!=='pickup'?{storeExteriorId:'town-liquor'}:{}),...(item.id==='pickup'?{returned:true}:{})};
  const expected=createCanvas(32,32),current=createCanvas(32,32);
  originalRecall(expected.getContext('2d'),view,time);
  drawRecallCase(current.getContext('2d'),item.id,{...options,variant:'current'});
  assert.deepEqual(pixels(current),pixels(expected),`${item.id}/${time}/${bottleShape}/${label}`);
  if(!item.changed){const retained=createCanvas(32,32);drawRecallCase(retained.getContext('2d'),item.id,{...options,variant:'improved'});assert.deepEqual(pixels(retained),pixels(current));}
  counter.recallFidelity++;
}

const draw=source.match(/^function drawGameMap\([^]*?^}/m)[0];
const args=['mapProgress','clampStage','mapSceneryProjection','shopPositions','renderMap','drawMapSeason','drawMapWeather','marker','drawMerchant','drawMapScenery'];
const vals=[game=>({activeShops:new Set(game.ids),reached:{near:game.active,national:game.active}}),n=>n,()=>{throw Error('No game state');},stage=>Object.fromEntries(Object.entries(baseMap.mapObservationBounds(stage)).filter(([id])=>!['retail','trial-region-desk'].includes(id)).map(([id,[x,y,w,h]])=>[id,[x+w/2,y+h/2]])),...args.slice(4).map(k=>baseMap[k])];
const originalMap=Function(...args,`return (${draw})`)(...vals);
const recordContext=()=>({calls:[],save(){},restore(){},fillStyle:'',fillRect(...a){this.calls.push([...a,this.fillStyle]);}});
for(const stage of [1,2,3,4,5,6])for(const month of [0,3,6,9])for(const relationship of ['none','new','active'])for(const time of [0,2000]) {
  const scene=mapFixture(stage,month,relationship),ctx=recordContext();
  originalMap({getContext:()=>ctx},{ids:scene.partners.map(p=>p.id),active:relationship!=='none',core:{month},seed:1},stage,6,scene);
  const mode=baseMap.mapWeatherKey(stage,month,1),blocked=[...Object.values(baseMap.merchants[stage]??{}).map(b=>b.map(v=>v*2)),...baseMap.mapWeatherProtected(stage,scene)];
  const dots=[];
  if(!['rain','snow'].includes(mode))dots.push(...baseMap.mapAmbientPixels(stage,time,baseMap.rpg_atlas_default.maps,blocked));
  dots.push(...baseMap.mapWeatherMotionPixels(stage,mode,time,baseMap.rpg_atlas_default.maps,baseMap.mapWeatherProtected(stage,scene)));
  for(const[x,y,c]of dots){ctx.fillStyle=c;ctx.fillRect(x*2,y*2,2,2);}
  const actual=recordContext();drawMapCase(actual,`map-${stage}`,{month,time,relationship,weather:'auto'});
  assert.deepEqual(actual.calls,ctx.calls,`map ${stage}/${month}/${relationship}/${time}`);counter.mapFidelity++;
}
for(const p of MAP_PATCHES){assert.equal(baseMap.rpg_atlas_default.maps[p.stage-1][p.y][p.x],p.before);if(p.stage===4)assert(['5','7','8'].includes(p.before));}
for(const item of MAP_CASES)for(const month of [0,3,6,9])for(const weather of ['auto','clear','rain','snow'])for(const relationship of ['none','new','active'])for(const variant of ['current','improved']) {
  const canvas=createCanvas(144,144);drawMapCase(canvas.getContext('2d'),item.id,{variant,month,weather,relationship,time:1000});
  assert(visible(canvas));assert(pixels(canvas).every((n,i)=>i%4!==3||n===255));counter.mapRenders++;
}
for(const store of SHOP_OPTIONS)for(const id of ['delivery','shop-start','pickup'])for(const variant of ['current','improved'])for(const time of [0,1000,1999]) {
  const canvas=createCanvas(32,32);drawRecallCase(canvas.getContext('2d'),id,{storeId:store.id,time,variant});assert(visible(canvas));counter.storeRenders++;
}
for(const item of PROP_CASES)for(const variant of ['current','improved'])for(let time=0;time<=(item.duration??2000);time+=100) {
  const calls=[];
  const ctx={clearRect(){},fillRect(x,y,w,h){assert([x,y,w,h].every(Number.isInteger),item.id);assert(x>=0&&y>=0&&x+w<=item.width&&y+h<=item.height,item.id);calls.push([x,y,w,h,this.fillStyle]);}};
  drawPropCase(ctx,item.id,{time,variant});assert(calls.length>0,item.id);
  if(item.id==='mouse')assert.equal(calls.length,6);
  const current=createCanvas(item.width,item.height),improved=createCanvas(item.width,item.height);
  drawPropCase(current.getContext('2d'),item.id,{time,variant:'current'});drawPropCase(improved.getContext('2d'),item.id,{time,variant:'improved'});
  if(!item.changed)assert.deepEqual(pixels(current),pixels(improved));counter.propRenders++;
}
function validateScene(scene) {
  assert.equal(scene.canvas.width,32);assert.equal(scene.canvas.height,32);
  for(const asset of Object.values(scene.assets))for(const frame of asset.frames){assert.equal(frame.pixels.length,asset.width*asset.height);assert(frame.pixels.every(p=>Number.isInteger(p)&&p>=-1&&p<scene.palette.length));}
  for(const layer of scene.layers??[])assert(scene.assets[layer.assetId]);
}
for(const bottleShape of ['round','square','slender','fancy'])for(const label of ['cream','dark']) {
  const proposal=exportRecallProposal({bottleShape,label});
  Object.values(proposal.scenes).forEach(validateScene);validateScene(proposal.homeShelf);validateScene(proposal.pickup);
  const {asset}=getShelfBottle(bottleShape,label),occupied=asset.frames[0].pixels.flatMap((p,i)=>p<0?[]:[i%asset.width]);
  assert(Math.max(...occupied)-Math.min(...occupied)+1<=4);counter.brandVariants++;
}
assert.equal(JSON.stringify(recallPixelScenes),beforeRecall,'baseline recall mutated');
assert.equal(JSON.stringify(baseMap.rpg_atlas_default),beforeAtlas,'baseline map mutated');
assert(!keepsakeMarkup({brandName:'<img src=x onerror=alert(1)>'}).includes('<img'));

// Only the isolated UI may use its single review key; snapshots stay display-only.
for(const name of ['app.mjs','maps.mjs','recalls.mjs','props.mjs','baseline-map.mjs','baseline-recall.mjs','baseline-props.mjs']) {
  const text=readFileSync(new URL(name,import.meta.url),'utf8');
  assert(!/\bindexedDB\s*[.(]|\b(?:fetch|XMLHttpRequest|WebSocket)\s*\(|\bserviceWorker\s*\./.test(text),name);
  assert(!/['"`]\.\.\//.test(text),name);
  if(name!=='app.mjs')assert(!/\b(?:localStorage|sessionStorage)\b/.test(text),name);
}
assert.equal(SHOP_OPTIONS.length,25);
assert.equal(new Set(SHOP_OPTIONS.map(s=>s.id)).size,25);
console.log(JSON.stringify({sourceSha:'7dc3c29cf834888fb44a5c91bc465edff76ccc35',...counter,mapPatches:MAP_PATCHES.length,cases:MAP_CASES.length+RECALL_CASES.length+PROP_CASES.length+1,baselineUnchanged:true,runtimeIsolation:true},null,2));
