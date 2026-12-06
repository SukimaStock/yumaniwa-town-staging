import {MAP_CASES, SHOP_OPTIONS, drawMapCase} from './maps.mjs';
import {RECALL_CASES, drawRecallCase} from './recalls.mjs';
import {PROP_CASES, drawPropCase, keepsakeMarkup, KEEPSAKE_CSS} from './props.mjs';

export const SOURCE_SHA = '7dc3c29cf834888fb44a5c91bc465edff76ccc35';
const STORAGE_KEY = 'ambertime-visual-polish.review.v1';
const LABELS = {recall:'回想', map:'地図', prop:'小物', keepsake:'記念額'};
const CHOICE_LABELS = {undecided:'保留', current:'現行', improved:'仕上げ案'};
const $ = id => document.getElementById(id);
const $$ = selector => [...document.querySelectorAll(selector)];
const keepsakeCase = {id:'keepsake',label:'初代の歩み',width:24,height:24,nativeScale:4,changed:false,reason:'木枠・紙・ビンと箱は現行の表現を維持。ブランドの形とラベル、文字との余白を確認します。'};
const CASES = [
  ...RECALL_CASES.map(row => ({...row,category:'recall'})),
  ...MAP_CASES.map(row => ({...row,category:'map'})),
  ...PROP_CASES.map(row => ({...row,sourceId:row.id,id:`prop-${row.id}`,category:'prop'})),
  {...keepsakeCase, category:'keepsake'},
];
const caseById = new Map(CASES.map(row => [row.id,row]));
if(caseById.size !== CASES.length) throw new Error('比較する素材のIDが重複しています。');
const stores = new Set(SHOP_OPTIONS.map(row => row.id));
const storeScenes = new Set(RECALL_CASES.filter(row => row.store).map(row => row.id));
let selected = CASES.find(row => row.id === 'home-shelf') ?? CASES[0];
let view = 'compare', displayScale = 'fit', elapsed = 1999, playing = false, raf = null, lastTick = null;
let reviews = {}, storageAvailable = true, catalogueDirty = true;
let recipe = {bottleShape:'round',label:'cream',bottles:6,storeId:stores.has('town-liquor')?'town-liquor':SHOP_OPTIONS[0]?.id,caskType:'bourbon',month:3,weather:'auto',relationship:'active',brandName:'AmberTime'};

function reviewKey(item = selected, settings = recipe) {
  return item.category === 'recall' && storeScenes.has(item.id) ? `${item.id}@${settings.storeId}` : item.id;
}
function isReviewKey(key) {
  const [id,store,...extra] = key.split('@');
  const item = caseById.get(id);
  const needsStore = item?.category === 'recall' && storeScenes.has(id);
  return !!item && extra.length === 0 && (needsStore ? stores.has(store) : store === undefined);
}
function sanitizeReviews(values) {
  if (!values || typeof values !== 'object' || Array.isArray(values)) throw new Error('選択データの形式を確認してください。');
  const cleaned = {};
  for(const [key,value] of Object.entries(values)) {
    if(!isReviewKey(key) || !['current','improved'].includes(value) || value==='improved' && caseById.get(key.split('@')[0]).changed===false) throw new Error('読み込めない素材や選択が含まれています。');
    cleaned[key] = value;
  }
  return cleaned;
}
try {
  const saved = localStorage.getItem(STORAGE_KEY);
  if(saved) {
    const data = JSON.parse(saved);
    if(data.sourceSha === SOURCE_SHA && data.version === 1) reviews = sanitizeReviews(data.reviews);
  }
} catch { storageAvailable = false; }

const style = document.createElement('style');
style.textContent = KEEPSAKE_CSS;
document.head.append(style);
for(const row of SHOP_OPTIONS) $('store').add(new Option(row.label ?? row.name,row.id));
$('store').value = recipe.storeId;

function status(text) { $('status').textContent = text; }
function setPressed(selector,key,value) {
  for(const button of $$(selector)) button.setAttribute('aria-pressed',String(button.dataset[key] === value));
}
function persist() {
  try {
    localStorage.setItem(STORAGE_KEY,JSON.stringify({version:1,sourceSha:SOURCE_SHA,reviews}));
    storageAvailable = true;
  } catch { storageAvailable = false; }
  updateSaveNote();
}
function updateSaveNote() {
  $('save-note').textContent = storageAvailable
    ? '選択はこの端末に保存されます。本編への反映は別の工程です。'
    : 'この端末に保存できません。「選択を書き出す」で残してください。';
}
function updateDecisions() {
  const choice = reviews[reviewKey()] ?? 'undecided';
  setPressed('[data-choice]','choice',choice);
  $('decision-count').textContent = `${Object.keys(reviews).length}件を選択`;
  const keepOnly = selected.changed === false;
  document.querySelector('[data-choice="improved"]').disabled = keepOnly;
  catalogueDirty = true;
  if($('catalogue').open) renderCatalogue();
}
function updatePicker() {
  $('scene').replaceChildren();
  for(const item of CASES.filter(row => row.category === selected.category)) $('scene').add(new Option(item.label,item.id));
  $('scene').value = selected.id;
  setPressed('[data-category]','category',selected.category);
}
function updateConditions() {
  const category = selected.category;
  const visible = {
    brand:selected.brand === true || category === 'keepsake' || category === 'prop' && /bottle|package/.test(selected.id),
    bottles:selected.id === 'home-shelf',
    store:category === 'recall' && storeScenes.has(selected.id),
    cask:category === 'recall' && /fill|bottl|cask/.test(selected.id) || category === 'prop' && /cask|barrel/.test(selected.id),
    map:category === 'map',
    keepsake:category === 'keepsake',
  };
  for(const field of $$('[data-condition]')) field.hidden = !visible[field.dataset.condition];
  if(category==='map') for(const [id,support] of [['month','season'],['weather','weather'],['relationship','relationship']]) $(id).parentElement.hidden = !selected.supports?.[support];
  $('conditions').hidden = !$$('[data-condition]').some(field=>!field.hidden);
  $('timeline').hidden = category === 'keepsake';
  $('scale').disabled = category === 'keepsake';
}
function selectCase(id,{updateHash=true}={}) {
  const item = caseById.get(id);
  if(!item) return;
  stop();
  selected = item;
  elapsed = selected.category==='recall' ? endTime() : Math.min(1999,endTime());
  $('time').max = String(endTime());
  updatePicker();
  updateConditions();
  updateDecisions();
  render();
  if(updateHash) history.replaceState(null,'',`#${encodeURIComponent(id)}`);
}
function adjacent(direction) {
  const items = CASES.filter(row=>row.category === selected.category);
  selectCase(items[(items.indexOf(selected)+direction+items.length)%items.length].id);
}

function nativeScale(item) {
  if(item.category !== 'recall') return item.nativeScale || 4;
  // Same physical-pixel sizing as createRecallPlayer.size() and computeViewport().
  const width = innerWidth || 360;
  const height = Math.max(1,Math.min(innerHeight || 640,visualViewport?.height || 640));
  const dpr = Math.max(1,Math.min(3,devicePixelRatio || 1));
  const scale = Math.min(width/360,height/640);
  const pixels = Math.max(1,Math.min(2*Math.max(1,Math.round(3*scale*dpr)),Math.floor(Math.min(360,width)*dpr/item.width)));
  return pixels/dpr;
}
function getScale(item) {
  if(displayScale === 'native') return nativeScale(item);
  if(displayScale !== 'fit') return Number(displayScale);
  const available = $('comparison').clientWidth;
  const cellWidth = view === 'compare' ? (available - (innerWidth>=700?24:12))/2 : available;
  return Math.max(1,Math.min(item.category === 'map'?3:8,Math.floor((cellWidth-14)/item.width)));
}
function layoutArt() {
  const item = selected, scale = getScale(item), width = item.width*scale, height = item.height*scale;
  const compare = $('comparison');
  compare.classList.toggle('single',view !== 'compare');
  const half = (compare.clientWidth-(innerWidth>=700?24:12))/2;
  compare.classList.toggle('stacked',view === 'compare' && (item.category === 'keepsake' && half<285 || ['native','fit'].includes(displayScale) && half<width+14));
  for(const variant of ['current','improved']) {
    const figure = document.querySelector(`figure[data-variant="${variant}"]`);
    figure.hidden = view !== 'compare' && view !== variant;
    const canvas = $(`${variant}-canvas`), plaque = $(`${variant}-plaque`);
    canvas.hidden = item.category === 'keepsake';
    plaque.hidden = item.category !== 'keepsake';
    if(item.category === 'keepsake') continue;
    canvas.width = item.width;
    canvas.height = item.height;
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    const slot = canvas.parentElement;
    canvas.style.marginLeft = `${Math.max(0,Math.floor((slot.clientWidth-width)/2))}px`;
    canvas.style.marginRight = canvas.style.marginLeft;
    slot.style.minHeight = `${height+26}px`;
  }
  $('dimensions').textContent = item.category === 'keepsake' ? `ビンと箱 24 × 24 ／ 表示 ${innerHeight<=620?72:96}px` : `${item.width} × ${item.height}  ·  ${Number(scale.toFixed(2))}倍${displayScale==='native'?'（本編）':''}`;
}
function renderPictures() {
  // The current film gives ordinary cuts 1950ms and advances at delta/1.6.
  // Compare a single cut with that pacing; a paused final frame needs no auto-next hold.
  const time = selected.category==='recall' ? Math.min(1999,elapsed/endTime()*1999) : elapsed;
  const options = {...recipe,time};
  for(const variant of ['current','improved']) {
    if(view !== 'compare' && view !== variant) continue;
    if(selected.category === 'keepsake') {
      const host = $(`${variant}-plaque`);
      host.parentElement.style.minHeight = '';
      host.innerHTML = `<p class="sample-label">確認用データ</p>${keepsakeMarkup({...options,variant})}`;
      const dpr=Math.max(1,Math.min(3,devicePixelRatio||1));
      const s=Math.min(Math.min(360,innerWidth)/360,Math.min(innerHeight,window.visualViewport?.height||innerHeight)/640);
      host.querySelector('.at-recall-player').style.fontSize=`${Math.max(16,Math.max(8,Math.round(20*s*dpr/8)*8)/dpr)}px`;
      continue;
    }
    const canvas = $(`${variant}-canvas`), ctx = canvas.getContext('2d');
    ctx.setTransform(1,0,0,1,0,0);
    ctx.clearRect(0,0,canvas.width,canvas.height);
    ctx.imageSmoothingEnabled = false;
    ctx.save();
    if(selected.category === 'map') drawMapCase(ctx,selected.id,{...options,variant});
    else if(selected.category === 'recall') drawRecallCase(ctx,selected.id,{...options,variant});
    else drawPropCase(ctx,selected.sourceId,{...options,variant});
    ctx.restore();
    canvas.setAttribute('aria-label',`${selected.label}・${variant==='current'?'現行':'仕上げ案'}`);
  }
  $('time').value = String(Math.round(elapsed));
  $('time-output').textContent = `${(elapsed/1000).toFixed(2)}秒`;
}
function render() {
  $('change-state').textContent = selected.changed === false ? '現行を維持' : '調整案あり';
  $('change-note').textContent = selected.reason || '';
  layoutArt();
  renderPictures();
}
function stop() {
  playing = false;
  if(raf !== null) cancelAnimationFrame(raf);
  raf = null;
  lastTick = null;
  $('play').textContent = '再生';
  $('play').setAttribute('aria-label','アニメーションを再生');
}
function endTime() {
  if(selected.category==='recall') return (selected.id==='quiet'?2000:1950)*1.6-1;
  return (selected.duration ?? (selected.category==='map'?6000:2000))-1;
}
function tick(now) {
  raf = null;
  if(!playing || document.hidden) {stop();return;}
  if(lastTick !== null) elapsed = Math.min(endTime(),elapsed+Math.min(100,Math.max(0,now-lastTick)));
  lastTick = now;
  renderPictures();
  if(elapsed >= endTime()) stop();
  else raf = requestAnimationFrame(tick);
}
function play() {
  if(selected.category === 'keepsake') return;
  if(elapsed >= endTime()) elapsed = 0;
  playing = true;
  lastTick = null;
  $('play').textContent = '停止';
  $('play').setAttribute('aria-label','アニメーションを停止');
  if(raf === null) raf = requestAnimationFrame(tick);
}
function seek(time) {stop();elapsed = Math.max(0,Math.min(endTime(),time));renderPictures();}
function renderCatalogue() {
  if(!catalogueDirty) return;
  catalogueDirty = false;
  const root = $('catalogue-items');
  root.replaceChildren();
  for(const [category,label] of Object.entries(LABELS)) {
    const section = document.createElement('section');section.className='catalogue-group';
    const heading = document.createElement('h3');heading.textContent=label;section.append(heading);
    for(const item of CASES.filter(row=>row.category===category)) {
      const button=document.createElement('button');button.type='button';button.className='catalogue-row';
      button.dataset.case=item.id;
      const name=document.createElement('span');name.textContent=item.label;
      const state=document.createElement('span');state.className='catalogue-state';
      state.textContent=CHOICE_LABELS[reviews[reviewKey(item)]??'undecided'];
      const description=document.createElement('small');description.textContent=(item.changed===false?'維持：':'調整：')+(item.reason||'');
      button.append(name,state,description);
      button.addEventListener('click',()=>{selectCase(item.id);$('scene').focus();window.scrollTo({top:0,behavior:'instant'});});
      section.append(button);
    }
    root.append(section);
  }
}

for(const button of $$('[data-category]')) button.addEventListener('click',()=>selectCase(CASES.find(row=>row.category===button.dataset.category).id));
for(const button of $$('[data-view]')) button.addEventListener('click',()=>{view=button.dataset.view;setPressed('[data-view]','view',view);render();});
for(const button of $$('[data-choice]')) button.addEventListener('click',()=>{
  const value=button.dataset.choice,key=reviewKey();
  if(value==='undecided') delete reviews[key]; else reviews[key]=value;
  persist();updateDecisions();
});
$('scene').addEventListener('change',event=>selectCase(event.target.value));
$('previous').addEventListener('click',()=>adjacent(-1));
$('next').addEventListener('click',()=>adjacent(1));
$('scale').addEventListener('change',event=>{displayScale=event.target.value;render();});
$('play').addEventListener('click',()=>playing?stop():play());
$('restart').addEventListener('click',()=>{stop();elapsed=0;renderPictures();play();});
$('time').addEventListener('input',event=>seek(Number(event.target.value)));
$('start-frame').addEventListener('click',()=>seek(0));
$('middle-frame').addEventListener('click',()=>seek(Math.floor((endTime()+1)/2)));
$('end-frame').addEventListener('click',()=>seek(endTime()));
const fields={'bottle-shape':'bottleShape','bottle-label':'label',bottles:'bottles',store:'storeId',cask:'caskType',month:'month',weather:'weather',relationship:'relationship','brand-name':'brandName'};
for(const [id,key] of Object.entries(fields)) $(id).addEventListener(id==='brand-name'?'input':'change',event=>{
  recipe[key]=['month','bottles'].includes(key)?Number(event.target.value):event.target.value;
  updateDecisions();renderPictures();
});
$('catalogue').addEventListener('toggle',()=>{if($('catalogue').open)renderCatalogue();});
$('export-choices').addEventListener('click',()=>{
  const data={format:'ambertime-visual-polish-review',version:1,sourceSha:SOURCE_SHA,exportedAt:new Date().toISOString(),reviews,preview:{caseId:selected.id,...recipe},note:'素材の仮の選択。本編への反映・Production公開は行っていません。'};
  const blob=new Blob([JSON.stringify(data,null,2)+'\n'],{type:'application/json'});
  const url=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=url;a.download='ambertime-visual-polish-selection.json';document.body.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
  status('選択データを書き出しました。後でこの画面に読み込めます。');
});
$('import-choices').addEventListener('click',()=>$('import-file').click());
$('import-file').addEventListener('change',async event=>{
  const file=event.target.files?.[0];if(!file)return;
  try {
    if(file.size>1024*1024)throw new Error('1MB以下の選択データを読み込んでください。');
    const data=JSON.parse(await file.text());
    if(data.format!=='ambertime-visual-polish-review'||data.version!==1)throw new Error('この比較画面で書き出した選択データを読み込んでください。');
    if(data.sourceSha!==SOURCE_SHA)throw new Error('比較元の版が違うため、読み込めません。');
    const next=sanitizeReviews(data.reviews);
    reviews=next;persist();updateDecisions();
    status(`${Object.keys(next).length}件の選択を読み込みました。`);
  } catch(error) {status(error instanceof SyntaxError?'JSONの形式を確認してください。':error.message);}
  event.target.value='';
});
addEventListener('resize',()=>render());
visualViewport?.addEventListener('resize',()=>render());
addEventListener('hashchange',()=>{try{selectCase(decodeURIComponent(location.hash.slice(1)),{updateHash:false});}catch{status('素材のリンクを確認してください。');}});
addEventListener('pagehide',()=>stop());
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
updateSaveNote();
let fromHash='';try{fromHash=decodeURIComponent(location.hash.slice(1));}catch{}
selectCase(caseById.has(fromHash)?fromHash:selected.id,{updateHash:false});
document.documentElement.dataset.ready='true';
