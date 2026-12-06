import {
  recallPixelScenes, recallMotion, recallFrameIndex, drawScene, drawRecallOverlay, recallSource,
} from './baseline-recall.mjs';
import { getShopExterior } from './maps.mjs';

// Only the proposed version uses these data. The original snapshot is never mutated.
const CASE_ROWS = [
  ['home-shelf','自家販売棚',true,'棚の上面と影、ビンの栓・肩・ラベルを整えた。棚の位置と置く動きは維持。'],
  ['pickup','ビンの引き取り',true,'棚板と支柱に厚みを付け、移動するビンをブランドの形にそろえた。'],
  ['distillation','蒸留',false,'蒸留機・グラス・滴・湯気は現行を維持。'],
  ['fill','たる詰め',true,'たるの四隅を削り、右側と底の陰影を整えた。口と吐出口の位置は維持。'],
  ['bottling','ビン詰め',true,'たるの輪郭とビンの肩を整え、選んだ形・ラベルを反映。栓を閉める順序は維持。'],
  ['sale','販売',true,'ビンだけを共通の回想用素材にそろえた。人物・カウンター・足元は維持。'],
  ['reaction','客の反応',true,'ビンだけを共通の回想用素材にそろえた。客の向きと足元は維持。'],
  ['shop-start','取引開始',true,'札の木枠の明暗を整えた。店舗別の外観も同じ条件で比較。'],
  ['delivery','納品',true,'木箱の板の境目と右側の影、ビンの形をそろえた。移動経路は維持。'],
  ['arrival','口コミの到達',false,'街並みと窓明かりの順序を維持。'],
  ['inquiry','問い合わせ',false,'封筒の形、影、置く位置は現行を維持。'],
  ['visit','訪問',true,'歩いている間の手を顔と同じ色に修正。入口、足元、歩幅、コマ数は維持。'],
  ['handover','世代交代',true,'挨拶中の手をそれぞれの顔と同じ色に修正。人物・入口・動きは維持。'],
  ['quiet','蒸留室の静止場面',false,'既存の蒸留室と蒸留機だけを表示する場面を維持。'],
  ['cask','最後のたる',true,'たるの素材だけを共通化。架台・画面構成は維持。'],
];
export const RECALL_CASES = Object.freeze(CASE_ROWS.map(([id,label,changed,reason])=>Object.freeze({
  id,label,changed,reason,width:32,height:32,nativeScale:6,duration:2000,
  category:'recall',store: ['shop-start','delivery','pickup'].includes(id),
  brand: ['home-shelf','pickup','bottling','sale','reaction','delivery'].includes(id),
})));

// Colors already used by the main game's bottle/cask/recall art.
const BOTTLE_PALETTE = ['#b87333','#8f9a7d','#5f6654','#c89632','#d9cba4','#303e3a'];
const BOTTLE_ROWS = {
  round:   ['..CC...','..AA...','.GAAg..','.GLLg..','.GLLg..','.GAAg..','..gg...'],
  square:  ['..CC...','..AA...','.GGGg..','.GLLLg.','.GLLLg.','.GAAAg.','.ggggg.'],
  slender: ['...C...','...C...','...G...','..GAg..','..GLg..','..GLg..','..Ggg..'],
  fancy:   ['..CC...','..AA...','.GAAAg.','GLLLAg.','GLLLAg.','.GAAAg.','..ggg..'],
};
const SMALL_ROWS = {
  round:   ['..C..','..A..','.GAg.','.GLg.','.GLg.','.ggg.'],
  square:  ['..CC.','..GG.','.GGGg','.GLLg','.GLLg','.gggg'],
  slender: ['..C..','..C..','..G..','.Gg..','.LL..','.gg..'],
  fancy:   ['..C..','..A..','.GAg.','GLLg.','GLLg.','.ggg.'],
};
function indexedRows(rows, label='cream') {
  const color = {'.':-1,C:0,G:1,g:2,A:3,L:label==='dark'?5:4};
  return rows.flatMap(row=>[...row].map(ch=>color[ch]));
}
function safeShape(shape) { return Object.hasOwn(BOTTLE_ROWS,shape) ? shape : 'round'; }
export function getCompactBottle(shape='round',label='cream',phase=3) {
  shape=safeShape(shape); phase=Math.max(0,Math.min(3,Math.floor(phase)));
  const rows=BOTTLE_ROWS[shape];
  let pixels=indexedRows(rows,label);
  // Keep the existing four filling phases: open neck, empty glass, liquid, cork.
  if (phase<3) pixels=pixels.map((p,i)=>{
    if(p===0)return -1;
    if(p===3 && (phase<2 || Math.floor(i/7)<5))return 1;
    return p;
  });
  return {format:'sukimastock.pixel-scene',version:1,palette:[...BOTTLE_PALETTE],asset:{
    id:'recall_bottle_'+shape+'_'+label,name:'本編ブランドを縮約したビン',template:'ambertime-v69-brand-compact',
    width:7,height:7,pivot:[3,6],frames:[{pixels}],derivedFrom:{
      original:'codeaBottle('+shape+','+label+')',originalSize:[12,12],method:'silhouette-preserved-7x7',
    },
  }};
}
export function getShelfBottle(shape='round',label='cream',pickup=false) {
  const rows=SMALL_ROWS[safeShape(shape)].filter((_,y)=>!pickup || y!==4);
  return {palette:[...BOTTLE_PALETTE],asset:{
    id:'shelf_bottle_'+safeShape(shape)+'_'+label,name:'棚のビン',width:5,height:rows.length,
    pivot:[1,rows.length-1],frames:[{pixels:indexedRows(rows,label)}],
  }};
}
function paletteIndex(scene,color) {
  let index=scene.palette.indexOf(color);
  if(index<0){index=scene.palette.length;scene.palette.push(color);}
  return index;
}
function transplant(scene, original, compact) {
  return {...original,derivedFrom:compact.asset.derivedFrom,frames:compact.asset.frames.map(frame=>({
    pixels:frame.pixels.map(p=>p<0?-1:paletteIndex(scene,compact.palette[p])),
  }))};
}
const proposedScenes=new Map();
function sceneFor(id,shape,label) {
  const key=id+':'+safeShape(shape)+':'+label;
  if(proposedScenes.has(key))return proposedScenes.get(key);
  const scene=structuredClone(recallPixelScenes[id]);
  if(!scene)return null;
  const cask=scene.assets.asset_5;
  if(cask?.width===8 && cask.height===8){
    // Keep the top opening (4,0), hoops, center bung and all layer coordinates.
    const changes=[[1,0,-1],[6,0,-1],[0,1,-1],[7,1,-1],[1,1,23],[6,1,23],
      [6,3,23],[7,3,25],[6,4,23],[7,4,25],[6,5,23],[7,5,25],
      [0,6,-1],[7,6,-1],[1,6,23],[6,6,23],[1,7,-1],[6,7,-1]];
    for(const [x,y,p] of changes)cask.frames[0].pixels[y*8+x]=p;
  }
  for(const [assetId,asset] of Object.entries(scene.assets)){
    if(asset.width===7 && asset.height===7 && (asset.name?.includes('瓶') || assetId==='asset_31')){
      const frames=asset.frames.map((_,i)=>transplant(scene,asset,getCompactBottle(shape,label,assetId==='asset_31'?i:3)).frames[0]);
      scene.assets[assetId]={...asset,frames,derivedFrom:getCompactBottle(shape,label).asset.derivedFrom};
    }
  }
  if(id==='delivery'){
    const pixels=scene.assets.asset_4.frames[0].pixels;
    for(const [x,y,p] of [[1,1,8],[9,1,8],[9,2,7],[9,3,6],[9,4,6],[9,5,7],
      [5,3,7],[5,4,7],[2,5,7],[3,5,8],[7,5,7],[8,5,8],[1,6,6],[9,6,6]])pixels[y*11+x]=p;
  }
  if(id==='shop-start'){
    for(const frame of scene.assets.asset_60.frames){
      for(let y=2;y<9;y++)for(let x=1;x<7;x++){
        const n=y*8+x;
        if(frame.pixels[n]!==16)continue;
        if(y===2)frame.pixels[n]=8;
        else if(x===1)frame.pixels[n]=7;
        else if(x===6 || y===8)frame.pixels[n]=6;
      }
    }
  }
  if(id==='visit'){
    // A legacy amber skin index survived on the swinging hand only.
    for(const frame of scene.assets.asset_person_b.frames)frame.pixels=frame.pixels.map((p,i)=>p===9 && i>=7*9?19:p);
  }
  if(id==='handover'){
    for(const [assetId,skin] of [['asset_person_c',23],['asset_person_d',27]])
      for(const frame of scene.assets[assetId].frames)frame.pixels=frame.pixels.map((p,i)=>p===9 && i>=5*9?skin:p);
  }
  proposedScenes.set(key,scene);
  return scene;
}

function drawAsset(ctx,asset,palette,x,y,frame=0) {
  const pixels=asset.frames[frame].pixels;
  for(let i=0;i<pixels.length;i++){
    const p=pixels[i];if(p<0)continue;
    const px=x+i%asset.width,py=y+Math.floor(i/asset.width);
    if(px<0||px>=32||py<0||py>=32)continue;
    ctx.fillStyle=palette[p];ctx.fillRect(px,py,1,1);
  }
}
function indexedCanvas(palette) {
  const pixels=Array(32*32).fill(-1);
  return {pixels,rect(x,y,w,h,color){const c=palette.indexOf(color);if(c<0)throw Error('Unknown palette color '+color);
    for(let yy=y;yy<y+h;yy++)for(let xx=x;xx<x+w;xx++)if(xx>=0&&xx<32&&yy>=0&&yy<32)pixels[yy*32+xx]=c;
  }};
}
const SHELF_PALETTE=['#282630','#473a36','#765940','#a0785a','#3c281e'];
function makeShelf() {
  const p=indexedCanvas(SHELF_PALETTE),r=p.rect;
  r(0,0,32,32,'#282630');
  r(2,4,28,2,'#473a36');r(2,6,2,21,'#473a36');r(28,6,2,21,'#473a36');
  r(4,14,24,2,'#765940');r(4,25,24,2,'#765940');
  r(3,4,26,1,'#765940');r(4,5,24,1,'#3c281e');
  r(3,6,1,20,'#765940');r(28,6,1,20,'#3c281e');
  for(const y of [14,25]){r(4,y,23,1,'#a0785a');r(4,y+1,24,1,'#473a36');r(4,y+2,24,1,'#3c281e');}
  for(const y of [9,20])r(3,y,1,2,'#473a36');
  return {id:'home_shelf',name:'自家販売棚',width:32,height:32,pivot:[0,0],frames:[{pixels:p.pixels}]};
}
export const homeShelfAsset=makeShelf();
const PICKUP_PALETTE=['#322b30','#997754','#746249','#3c281e','#a0785a','#473a36'];
function makePickup() {
  const p=indexedCanvas(PICKUP_PALETTE),r=p.rect;
  r(0,17,32,10,'#322b30');
  r(2,24,10,2,'#997754');r(19,24,12,2,'#997754');
  r(19,18,1,8,'#997754');r(30,18,1,8,'#997754');r(20,18,10,1,'#746249');
  r(2,24,10,1,'#a0785a');r(3,25,9,1,'#473a36');
  r(19,24,11,1,'#a0785a');r(20,25,11,1,'#473a36');
  r(20,18,10,1,'#a0785a');r(20,19,10,1,'#3c281e');r(30,19,1,7,'#473a36');
  r(3,26,8,1,'#3c281e');r(20,26,10,1,'#3c281e');
  return {id:'pickup_shelves',name:'引き取り先の棚',width:32,height:32,pivot:[0,0],frames:[{pixels:p.pixels}]};
}
export const pickupShelfAsset=makePickup();

function drawProposedShelf(ctx,time,view) {
  drawAsset(ctx,homeShelfAsset,SHELF_PALETTE,0,0);
  const slots=[[6,8],[11,8],[16,8],[6,19],[11,19],[16,19]];
  const visible=Math.min(slots.length,view.bottles);
  const bottle=getShelfBottle(view.bottleShape,view.label);
  for(let i=0;i<visible;i++){
    const [x,y]=slots[i];
    const dy=i===visible-1 ? y-2+Math.min(2,Math.floor(time/250)) : y;
    drawAsset(ctx,bottle.asset,bottle.palette,x-1,dy);
  }
}
function drawProposedScene(ctx,view,time) {
  if(view.art==='home-shelf'){drawProposedShelf(ctx,time,view);return;}
  const id=view.art==='cask'?'bottling':view.art==='quiet'?'distillation':view.art;
  const scene=sceneFor(id,view.bottleShape,view.label);
  for(const layer of scene.layers){
    if(layer.visible===false)continue;
    if(layer.name==='酒店の店先' && view.storeExteriorId && view.storeExteriorId!=='town-liquor'){
      const exterior=getShopExterior(view.storeExteriorId,'improved');
      if(exterior){ctx.drawImage(exterior,0,0);continue;}
    }
    if(view.art==='quiet'&&!['蒸留室','回想用に調整した蒸留機'].includes(layer.name))continue;
    if(view.art==='cask'&&!['瓶詰め台','樽の架台','樽'].includes(layer.name))continue;
    let asset=scene.assets[layer.assetId];
    if(!asset)continue;
    if(view.caskType==='refill'&&asset.width===8&&asset.height===8&&asset.name?.includes('樽')){
      asset={...asset,frames:asset.frames.map(frame=>({pixels:frame.pixels.map(p=>({23:26,24:27,25:28})[p]??p)}))};
    }
    const frame=recallFrameIndex(layer,asset,time),shift=recallMotion(layer.motion,time);
    drawAsset(ctx,asset,scene.palette,layer.position.x-(asset.pivot?.[0]||0)+shift.x,layer.position.y-(asset.pivot?.[1]||0)+shift.y,frame);
  }
}
function viewFor(id,options) {
  const shop=['delivery','shop-start','pickup'].includes(id);
  return {art:id==='pickup'?'delivery':id,scene:'neutral',bottles:Math.max(0,Math.min(6,Math.floor(options.bottles??6))),
    bottleShape:safeShape(options.bottleShape),label:options.label==='dark'?'dark':'cream',caskType:options.caskType||'bourbon',
    ...(shop?{shopId:options.storeId||'town-liquor'}:{}),
    ...(shop&&id!=='pickup'?{storeExteriorId:options.storeId||'town-liquor'}:{}),
    ...(id==='pickup'?{returned:true}:{}),
  };
}
export function drawRecallCase(ctx,id,{variant='current',time=2000,...options}={}) {
  if(!RECALL_CASES.some(item=>item.id===id))throw new Error('Unknown recall scene: '+id);
  const view=viewFor(id,options),ms=Math.max(0,Math.min(1999,Number(time)||0));
  ctx.imageSmoothingEnabled=false;ctx.clearRect(0,0,32,32);
  if(variant==='current'){
    drawScene(ctx,view,ms);drawRecallOverlay(ctx,view,ms);return;
  }
  drawProposedScene(ctx,view,ms);
  if(id==='pickup'){
    // Original movement formula and endpoints; only the raster drawing changes.
    drawRecallOverlay(ctx,{...view,returned:false},ms);
    drawAsset(ctx,pickupShelfAsset,PICKUP_PALETTE,0,0);
    const x=5+Math.round(18*Math.min(1,ms/1500));
    const bottle=getShelfBottle(view.bottleShape,view.label,true);
    drawAsset(ctx,bottle.asset,bottle.palette,x-1,19);
  } else drawRecallOverlay(ctx,view,ms);
}

export function getRecallAsset(sceneId,assetId,variant='current',options={}) {
  const source=variant==='current'?recallPixelScenes[sceneId]:sceneFor(sceneId,options.bottleShape||'round',options.label||'cream');
  if(!source?.assets[assetId])throw new Error('Unknown recall asset: '+sceneId+'/'+assetId);
  return {palette:[...source.palette],asset:structuredClone(source.assets[assetId])};
}
function layerFor(id,assetId,position,motion={kind:'static'}) {
  return {id,name:id,assetId,position,visible:true,motion,
    animation:{durationsMs:[2000],loop:false,paused:true,holdFrame:0,speed:1,phaseMs:0}};
}
function exportShelfScene(shape,label,pickup=false) {
  const palette=[...(pickup?PICKUP_PALETTE:SHELF_PALETTE)];
  const base=structuredClone(pickup?pickupShelfAsset:homeShelfAsset);
  const scene={format:'sukimastock.pixel-scene',version:1,title:pickup?'ビンの引き取り（重ね描画）':'自家販売棚',
    canvas:{width:32,height:32},palette,assets:{[base.id]:base},layers:[layerFor(base.id,base.id,{x:0,y:0})]};
  const compact=getShelfBottle(shape,label,pickup);
  const bottle=transplant(scene,compact.asset,compact);scene.assets[bottle.id]=bottle;
  if(pickup){
    // Rounding the original 18 * time / 1500 curve gives these same 19 positions.
    scene.layers.push(layerFor('moving_bottle',bottle.id,{x:5,y:23},{kind:'path',loop:false,
      stepDurationsMs:[1500/36,...Array(17).fill(1500/18),2000-1500+1500/36],
      keys:[{step:0,x:0,y:0},{step:18,x:18,y:0}]}));
  } else {
    for(const [i,[x,y]] of [[6,13],[11,13],[16,13],[6,24],[11,24],[16,24]].entries()){
      scene.layers.push(layerFor('bottle_'+i,bottle.id,{x,y},i===5?{kind:'path',loop:false,
        stepDurationsMs:[250,250,1500],keys:[{step:0,x:0,y:-2},{step:1,x:0,y:-1},{step:2,x:0,y:0}]}:{kind:'static'}));
    }
  }
  return scene;
}
export function exportRecallProposal(options={}) {
  const shape=safeShape(options.bottleShape),label=options.label==='dark'?'dark':'cream';
  return {format:'ambertime-visual-polish-recall/1',source:recallSource,
    note:'採用判断前の試作。位置・コマ数・時間・経路は既存の回想と共通。',
    selection:{bottleShape:shape,label},
    scenes:Object.fromEntries(Object.keys(recallPixelScenes).map(id=>[id,structuredClone(sceneFor(id,shape,label))])),
    homeShelf:exportShelfScene(shape,label),
    pickup:exportShelfScene(shape,label,true),
    shelfBottle:getShelfBottle(shape,label),pickupBottle:getShelfBottle(shape,label,true),
  };
}
