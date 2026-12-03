import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const root=new URL('../',import.meta.url);
const code=readFileSync(new URL('v69/game.js',root),'utf8');
function readModel() {
  const ctx=vm.createContext({structuredClone,Event,console,setTimeout,clearTimeout,
    document:{documentElement:{dataset:{}},dispatchEvent(){}}});
  vm.runInContext('globalThis.window=globalThis',ctx);
  vm.runInContext(readFileSync(new URL('v69/preview-cases-a.js',root),'utf8'),ctx);
  // Function declarations are available before the UI boot. Formally restoring
  // the fixture also supplies the in-memory generation/release checkpoint.
  const stop='var caskSlots = [null, null, null, null];';
  vm.runInContext(code.replace(stop,`globalThis.testApi={keepsakeBrand,
    read:()=>readSession(amberTimePreviewCasesA['national-successor'],{enabled:true,restore:restoreDistillery4,
    monthMs:PARALLEL_PARAMETERS2.monthMs,stepMs:PARALLEL_PARAMETERS2.distillStepMs})};return;`),ctx);
  return ctx.testApi;
}

test('a generation plaque follows release ownership, not cask origin, current inventory or current brand',()=>{
  const {keepsakeBrand}=readModel();
  const brands=[{id:1,name:'A',bottle:'round',label:'cream'},{id:2,name:'B',bottle:'round',label:'cream'}];
  const state={brands,releases:[{id:1,productId:8,brandId:1},{id:2,productId:12,brandId:2},
    {id:3,productId:20,brandId:2},{id:4,productId:28,brandId:1}]};
  const events=state.releases.map((r,i)=>({...r,kind:'bottling',releaseId:r.id,generationNumber:i+1,sourceGeneration:1,month:99}));
  for(const [index,id] of [1,2,2,1].entries())assert.equal(keepsakeBrand(state,{events},index+1).id,id);
  assert.equal(keepsakeBrand(state,{events:[{...events[0],brandId:2}]},1),null);
  assert.equal(keepsakeBrand(state,{events},5),null);
  assert.equal(keepsakeBrand(state,{events:[events[0],{...events[1],generationNumber:1}]},1),null);
});

test('incomplete visible history recovers the original bottle from a verified save without replaying on plaque open',()=>{
  const {read,keepsakeBrand}=readModel(),session=read();
  const s=session.game,first=s.releases[0].brandId;
  assert.equal(keepsakeBrand(s,{events:[]},1)?.id,first);
  assert.equal(keepsakeBrand(s,{events:[]},2),null);
  assert.equal(keepsakeBrand(s,session.historyRecord,1)?.id,first);
});

test('all native bottle shapes and labels keep their original pixels and 40-character names fit the plaque', {
  skip:!process.env.AMBER_BROWSER_MODULE,timeout:90000
},async()=>{
  const {chromium}=await import(process.env.AMBER_BROWSER_MODULE);
  const browser=await chromium.launch({executablePath:process.env.AMBER_BROWSER_EXECUTABLE});
  const url='https://sukimastock.github.io/yumaniwa-town-staging/works/ambertime/';
  try {
    const page=await browser.newPage({viewport:{width:360,height:568},deviceScaleFactor:3,hasTouch:true,reducedMotion:'reduce'});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.route('**/*',async route=>{
      if(!route.request().url().startsWith(url))return route.abort();
      const f=route.request().url().slice(url.length).split('?')[0]||'index.html';
      let body=readFileSync(new URL(f,root));
      if(f==='v69/game.js')body=code.replace('boot();\nif (debugEnabled',`
        window.showTestPlaque=brand=>{
          recallScenePlayer.close();
          const portrait={art:'brand-bottle',brand};
          recallScenePlayer.open({mode:'history',resumeLast:true,scenes:[],keepsake:{
            name:'第三十六代の歩み',period:'2026年1月 ～ 2070年12月',artLabel:brand.name+'のビン',portrait,
            figures:[['仕込んだたる','12,345たる'],['ビン詰め','123,456本'],['販売・納品','123,456本'],['新しい取引先','24軒'],['次の代に残したたる','4たる']]}});
          return codeaBottle(bottleShape(brand),{label:brand.label,priceTier:'standard'});
        };boot();\nif (debugEnabled`);
      const mime={html:'text/html; charset=utf-8',js:'text/javascript',mjs:'text/javascript',png:'image/png',ttf:'font/ttf',wav:'audio/wav'};
      await route.fulfill({body,contentType:mime[f.split('.').at(-1)]});
    });
    await page.goto(url+'?debug=1');
    await page.waitForFunction(()=>typeof window.showTestPlaque==='function');
    const variants=new Set();
    for(const bottle of ['round','square','slender','fancy'])for(const label of ['cream','dark']) {
      const brand={name:'琥珀'.repeat(20),bottle,label};
      const result=await page.evaluate(brand=>{
        const markup=window.showTestPlaque(brand),plaque=document.querySelector('.at-keepsake'),
          canvas=plaque.querySelector('canvas'),caption=plaque.querySelector('.keepsake-brand');
        const expected=document.createElement('canvas');
        expected.width=canvas.width;expected.height=canvas.height;
        const ctx=expected.getContext('2d');
        const svg=new DOMParser().parseFromString(markup,'image/svg+xml').documentElement;
        const [, , w, h]=svg.getAttribute('viewBox').split(' ').map(Number);
        const scale=Math.floor(Math.min(canvas.width/w,canvas.height/h));
        ctx.translate(Math.floor((canvas.width-w*scale)/2),Math.floor((canvas.height-h*scale)/2));
        ctx.scale(scale,scale);
        for(const r of svg.querySelectorAll('rect')) {
          ctx.fillStyle=r.getAttribute('fill');
          ctx.fillRect(...['x','y','width','height'].map(k=>Number(r.getAttribute(k))));
        }
        const area=plaque.getBoundingClientRect();
        return {image:canvas.toDataURL(),expected:expected.toDataURL(),name:caption.textContent,
          visible:!caption.hidden && caption.scrollWidth<=caption.clientWidth+1,
          fits:area.x>=0 && area.right<=innerWidth+1 && area.y>=0 && area.bottom<=innerHeight+1};
      },brand);
      assert.equal(result.name,brand.name);
      assert(result.visible && result.fits,bottle+' '+label);
      assert.equal(result.image,result.expected);
      variants.add(result.image);
    }
    assert.equal(variants.size,8);
    assert.deepEqual(errors,[]);
  } finally {await browser.close();}
});
