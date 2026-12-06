import {
  BASELINE_PROPS_META, codeaBottle, codeaCask, packageArt, bottleShape as sourceBottleShape,
  truckPixels, mapWildlifeSprite, createWarehouseMouseMotion, sampleWarehouseMouse,
  paintWarehouseMouse, drawBaselineCrate, BUTTERFLY_MARKUP, BUTTERFLY_CSS, KEEPSAKE_CSS,
} from './baseline-props.mjs';
import { getRecallAsset } from './recalls.mjs';

export { BASELINE_PROPS_META, KEEPSAKE_CSS, BUTTERFLY_CSS };

// Retained work is deliberately identical in both columns: these are quality references.
export const PROP_CASES = Object.freeze([
  {id:'bottle',label:'本編のビン',width:12,height:12,nativeScale:3,changed:false,reason:'4種類の輪郭と2種類のラベルを維持。回想を清書する際の形の基準。'},
  {id:'cask',label:'本編のたる',width:16,height:16,nativeScale:3,changed:false,reason:'丸み、たが、熟成による木の色を維持。年数の表現を上書きしない。'},
  {id:'crate',label:'地図の木箱',width:6,height:6,nativeScale:1,changed:false,reason:'6×6の描画内に2ドット単位で置く現行の木箱。地図のマス目を維持。'},
  {id:'truck',label:'トラック',width:12,height:8,nativeScale:1,changed:false,reason:'直近で清書された12×8素材を維持。車輪、窓、荷台がすでに読み取れる。'},
  {id:'mouse',label:'ネズミ',width:5,height:3,nativeScale:3,duration:1500,changed:false,reason:'6点の輪郭と、耳に少し遅れる尻尾を維持。位置を中央にそろえた既存動作の抜き出し。'},
  {id:'cat',label:'猫',width:5,height:3,nativeScale:2,duration:4000,changed:false,reason:'5×3の現行素材を維持。歩行・見回し・座る・丸くなる姿を順に確認。'},
  {id:'bird',label:'鳥',width:3,height:3,nativeScale:2,duration:4000,changed:false,reason:'現行の立つ・首をかしげる・ついばむ・飛ぶ姿を維持。'},
  {id:'butterfly',label:'蝶',width:16,height:16,nativeScale:1,duration:4800,changed:false,reason:'8×8の現行SVGと羽ばたき周期を維持。16×16の確認枠は移動時の余白。'},
  {id:'package',label:'記念額のビンと箱',width:24,height:24,nativeScale:4,changed:false,reason:'本編と同じpackageArtを使用。ビン・箱の接地と紙面の余白を維持。'},
  {id:'recall-cask',label:'回想のたる',width:8,height:8,nativeScale:4,changed:true,reason:'回想と同じ改善素材を拡大確認。角の置き方と右側の陰影を整理。'},
  {id:'recall-crate',label:'回想の木箱',width:11,height:8,nativeScale:4,changed:true,reason:'納品場面と同じ改善素材を拡大確認。木の縁と板の区切りを整理。'},
].map(Object.freeze));

const SAMPLE_PROFILE = Object.freeze({flavor:{version:1,profile:{fruit:.22,grain:.35,smoke:.76,body:.4,rough:.2,spice:.2,wood:.4,vanilla:.3}}});
const sampleBrand = (o) => ({name:o.brandName??'AmberTime',bottle:o.bottleShape??'round',label:o.label??'cream'});

// Source markup is retained verbatim. This adapter only draws its rect geometry on
// a canvas at native coordinates; it does not fetch, initialize or save a game.
function attributes(tag) {
  return Object.fromEntries([...tag.matchAll(/([\w-]+)="([^"]*)"/g)].map(m=>[m[1],m[2]]));
}
function rectMarkup(ctx,svg) {
  const stack=[];
  let t={x:0,y:0,sx:1,sy:1};
  for (const match of svg.matchAll(/<\/?(?:g|rect)\b[^>]*>/g)) {
    const tag=match[0];
    if(tag.startsWith('</g')) {t=stack.pop()??t;continue;}
    const a=attributes(tag);
    if(tag.startsWith('<g')) {
      stack.push({...t});
      for(const m of (a.transform??'').matchAll(/(translate|scale)\(([^)]*)\)/g)) {
        const v=m[2].trim().split(/[ ,]+/).map(Number);
        if(m[1]==='translate'){t.x+=t.sx*v[0];t.y+=t.sy*(v[1]??0);}
        else {t.sx*=v[0];t.sy*=v[1]??v[0];}
      }
    } else {
      ctx.fillStyle=a.fill;
      ctx.fillRect(t.x+t.sx*Number(a.x??0),t.y+t.sy*Number(a.y??0),t.sx*Number(a.width),t.sy*Number(a.height));
    }
  }
}

function steppedKeyframe(frames,progress) {
  for(let i=0;i<frames.length-1;i++) {
    const [from,a]=frames[i], [to,b]=frames[i+1];
    if(progress>=from && progress<to) {
      const q=Math.floor(((progress-from)/(to-from))*2)/2;
      return a.map((v,k)=>v+(b[k]-v)*q);
    }
  }
  return frames.at(-1)[1];
}
function butterflyTransforms(time) {
  const wing=steppedKeyframe([[0,[1]],[.32,[.5]],[.64,[1]],[.8,[.5]],[1,[1]]],(time%480)/480)[0];
  const p=(time%4800)/2400, progress=p>1?2-p:p;
  const drift=steppedKeyframe([[0,[0,0]],[.18,[2,-2]],[.32,[2,-4]],[.58,[-4,-2]],[.78,[-2,2]],[1,[0,0]]],progress);
  return {wing,drift};
}

export function propSvg(id, options={}) {
  const brand=sampleBrand(options), shape=sourceBottleShape(brand);
  if(id==='bottle')return codeaBottle(shape,{label:brand.label,priceTier:options.priceTier??'standard',ageMonths:options.ageMonths??12});
  if(id==='cask')return codeaCask(options.caskType??'bourbon',options.ageMonths??12);
  if(id==='package')return packageArt(options.profile??SAMPLE_PROFILE,brand,options.priceTier??'standard',options.ageMonths??12);
  if(id==='truck')return `<svg viewBox="0 0 12 8" width="12" height="8" shape-rendering="crispEdges" xmlns="http://www.w3.org/2000/svg">${truckPixels}</svg>`;
  if(id==='butterfly') {
    const {wing,drift}=butterflyTransforms(options.time??2000);
    return BUTTERFLY_MARKUP
      .replace('viewBox="0 0 8 8"','viewBox="-4 -4 16 16"')
      .replace('<g class="map-scenery-drift">',`<g transform="translate(${drift[0]} ${drift[1]})">`)
      .replace('<g class="map-scenery-wings">',`<g transform="translate(4 4) scale(${wing} 1) translate(-4 -4)">`);
  }
  return null;
}

export function drawPropCase(ctx,id,{variant='current',time=2000,bottleShape='round',label='cream',caskType='bourbon',...rest}={}) {
  const info=PROP_CASES.find(item=>item.id===id);
  if(!info)throw Error('Unknown prop case: '+id);
  if(!['current','improved'].includes(variant))throw Error('Unknown variant: '+variant);
  const t=Math.max(0,Number.isFinite(time)?time:0);
  ctx.clearRect(0,0,info.width,info.height);
  ctx.imageSmoothingEnabled=false;
  const svg=propSvg(id,{time:t,bottleShape,label,caskType,...rest});
  if(svg && id!=='butterfly') {rectMarkup(ctx,svg);return;}
  if(id==='recall-cask'||id==='recall-crate') {
    const {palette,asset}=getRecallAsset(id==='recall-cask'?'fill':'delivery',id==='recall-cask'?'asset_5':'asset_4',variant,{bottleShape,label});
    asset.frames[0].pixels.forEach((index,i)=>{
      if(index<0)return;
      // Same refill mapping as the original recall renderer.
      const p=id==='recall-cask'&&caskType==='refill'?({23:26,24:27,25:28}[index]??index):index;
      ctx.fillStyle=palette[p];ctx.fillRect(i%asset.width,Math.floor(i/asset.width),1,1);
    });
    return;
  }
  if(id==='crate'){drawBaselineCrate(ctx);return;}
  if(id==='mouse') {
    // One actual seeded episode, sampled over its visible segment and centered.
    // The body, pose, ear lag and tail values are all returned by source logic.
    const mouse=sampleWarehouseMouse(1000+t%1500,{x:0,w:72,rails:[18]},createWarehouseMouseMotion(69));
    if(!mouse.visible)return;
    paintWarehouseMouse.call({pixelRect(x,y,w,h,color){ctx.fillStyle=color;ctx.fillRect(x/3,y/3,w/3,h/3);}},
      {...mouse,x:mouse.direction===1?3:1,y:0,clipLeft:0,clipRight:4});
    return;
  }
  if(id==='cat'||id==='bird') {
    const poses=id==='cat'?['walk','look','sit','curl']:['stand','tilt','peck','fly'];
    const pose=rest.pose??poses[Math.floor(t/1000)%poses.length];
    const cells=mapWildlifeSprite(id,id==='cat'?2:1,1,rest.direction??1,pose,Math.floor(t/120),rest.palette??0);
    for(const [x,y,color] of cells){ctx.fillStyle=color;ctx.fillRect(x,y,1,1);}
    return;
  }
  if(id==='butterfly') {
    // SVG crispEdges snaps the exact source's rectangular paths to raster cells.
    // Keep the original 480ms steps(2,end) wing and 2400ms alternate drift.
    const {wing,drift}=butterflyTransforms(t);
    const cells=[[0,0,2,4,'#eac17c'],[2,2,2,4,'#eac17c'],[6,0,2,4,'#eac17c'],[4,2,2,4,'#6e4560']];
    for(const [x,y,w,h,color] of cells) {
      const left=Math.round(4+drift[0]+4+(x-4)*wing), right=Math.round(4+drift[0]+4+(x+w-4)*wing);
      ctx.fillStyle=color;ctx.fillRect(left,4+drift[1]+y,right-left,h);
    }
  }
}

const escapeHtml = value => String(value).replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
export const KEEPSAKE_SAMPLE = Object.freeze({
  name:'初代の歩み', period:'2026年1月 ～ 2056年1月',
  figures:Object.freeze([['仕込んだたる','12たる'],['ビン詰め','240本'],['販売・納品','216本'],['新しい取引先','4軒'],['次の代に残したたる','2たる']].map(Object.freeze)),
});

export function keepsakeMarkup(options={}) {
  const brand=sampleBrand(options), sample={...KEEPSAKE_SAMPLE,...options};
  const art=packageArt(options.profile??SAMPLE_PROFILE,brand,options.priceTier??'standard',options.ageMonths??12);
  // The frame, title/period/art/brand/5-figure order and source CSS are retained.
  // The sample note is outside the frame and does not pretend to be game history.
  return `<div class="at-recall-player"><article class="at-keepsake" aria-label="確認用データの記念額"><p class="keepsake-title" lang="en">AmberTime</p><h3>${escapeHtml(sample.name)}</h3><p class="keepsake-period">${escapeHtml(sample.period)}</p><span class="keepsake-package" role="img" aria-label="${escapeHtml(brand.name)}のビンと箱">${art}</span><p class="keepsake-brand">${escapeHtml(brand.name)}</p><dl>${sample.figures.map(([label,value])=>`<div><dt>${escapeHtml(label)}</dt><dd>${escapeHtml(value)}</dd></div>`).join('')}</dl></article></div>`;
}
