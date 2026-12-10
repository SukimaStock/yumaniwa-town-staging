import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {checkDelivery} from './v69-delivery.mjs';
import {career} from './v69-staff-fixture.mjs';
import {disk} from './v69-cut-browser.mjs';
import {BODY_SIZE,pixelTypography,textRuns} from '../text-metrics.mjs';
import {uniformRequested,uniformMetrics,installUniformTypography} from '../font-uniform.mjs';
const read=name=>fs.readFileSync(new URL('../'+name,import.meta.url),'utf8');
function renderer(){const source=read('canvas-scene.mjs').replace(/^import.*\n/gm,'').replace('export class CanvasScene','class CanvasScene');return vm.runInNewContext(source+'\nCanvasScene;',{BODY_SIZE,pixelTypography,textRuns,document:{documentElement:{dataset:{fontState:'ready'}}}}).prototype;}
test('current main defaults to uniform; exact 0 keeps the former comparison without persistence',()=>{
 assert.equal(uniformRequested('?font-uniform=0'),false);assert.equal(installUniformTypography('?font-uniform=0',null),null);
 for(const s of ['', '?placement=1','?font-uniform=1','?font-uniform=true','?font-uniform=2'])assert.equal(uniformRequested(s),true);
 const vars={},root={dataset:{},style:{setProperty:(k,v)=>vars[k]=v}},ui=installUniformTypography('',root);ui.resize({scale:1,dpr:3});assert.equal(root.dataset.fontUniform,'1');assert.equal(vars['--uniform-font-size'],64/3+'px');assert.equal(vars['--uniform-line-height'],80/3+'px');ui.resize({scale:1,dpr:2});assert.equal(vars['--uniform-font-size'],'20px');
});
test('Canvas body is sole size authority; DOM uses identical integer physical glyph dots',()=>{
 for(const width of [320,360,375,390,768])for(const dpr of [1,2,3]){const viewport={scale:Math.min(width/360,844/640),dpr},m=uniformMetrics(viewport),body=pixelTypography(BODY_SIZE,viewport.scale*dpr);assert.equal(m.pixels,body.pixels);assert.equal(m.cssSize*dpr,body.pixels);assert(Number.isInteger(m.dot));assert.equal(m.cssLine*dpr,m.dot*10);assert(Math.abs(m.lineLogical*viewport.scale*dpr-m.dot*10)<1e-9);}
});
test('uniform sizes include small labels/countdown and measure matches draw metrics, normal sizes unchanged',()=>{
 const p=renderer(),view={viewport:{scale:1,dpr:3},uniformTypography:null};
 for(const size of [8,16,20,24,28,48])assert.deepEqual(JSON.parse(JSON.stringify(p.textMetrics.call(view,size))),pixelTypography(size,3));
 view.uniformTypography={metrics:uniformMetrics(view.viewport)};for(const size of [8,16,20,24,28,48])assert.equal(p.textMetrics.call(view,size).pixels,64);
 const source=read('canvas-scene.mjs');assert.match(source,/while\(!this.uniformTypography&&headerSize>8/);assert.match(source,/if\(this.uniformTypography\)size=BODY_SIZE/);assert.match(source,/this.uniformTypography\?this.uniformTypography.metrics.lineLogical/);
});
test('CSS is attribute-scoped, handles every live text root and leaves sprite/icon geometry untouched',()=>{
 const css=read('index.html').match(/<style\b[^>]*id="font-uniform-style"[^>]*>([\s\S]*?)<\/style>/)?.[1];
 assert.ok(css,'the shipping page contains the scoped inline stylesheet');
 assert(css.includes('html[data-font-uniform="1"]'));for(const id of ['action-dialog','dialog-body','dialog-actions','dialog-title','save-choice','automatic-news','storage-notice','recovery','settings-source','market-board'])assert(css.includes('#'+id));
 assert(css.includes(':not(svg,svg *)'));assert(!/(?:^|[;{]\s*)(width|height|padding|margin|transform|display|border|color|background)\s*:/.test(css));assert(css.includes('font-size:var(--uniform-font-size)!important'));assert(css.includes('AmberMisaki'));
 const helper=read('font-uniform.mjs');assert(!/localStorage|sessionStorage|setTimeout|requestAnimationFrame|serialize|saveKey/.test(helper));
 const bundle=read('v69/game.js');
 assert.match(bundle,/\$\("font-uniform-style"\) \? installUniformTypography\(debugEnabled \? location.search : "", document.documentElement\) : null/);
 checkDelivery(['installUniformTypography','uniformMetrics'],['html[data-font-uniform="1"]']);
});

const origin = 'https://sukimastock.github.io/yumaniwa-town-staging/works/ambertime/';
const fontPath = 'fonts/misaki_gothic_2nd.ttf';
const saveKey = 'sukimastock.local-ambertime.main.v69';
const types = {html:'text/html', js:'text/javascript', mjs:'text/javascript', ttf:'font/ttf', wav:'audio/wav', png:'image/png'};

test('shipping Misaki face recovers through at most two requests and redraws the live game', {
  skip: !process.env.AMBER_BROWSER_MODULE, timeout: 45000, concurrency: true
}, async t => {
  const engine = process.env.AMBER_FONT_ENGINE ?? 'chromium';
  const browsers = await import(process.env.AMBER_BROWSER_MODULE);
  const browser = await browsers[engine].launch({executablePath:process.env.AMBER_BROWSER_EXECUTABLE || undefined});
  t.after(() => browser.close());
  const record = (await career()).record();

  await Promise.all([0,1,2,3].map(failures => t.test(`${failures} injected font failures`, async t => {
    const context = await browser.newContext({viewport:{width:390,height:680},deviceScaleFactor:3,hasTouch:true,reducedMotion:'reduce'});
    t.after(() => context.close());
    const page = await context.newPage();
    page.setDefaultTimeout(12000);
    const requests = [], failed = [], responses = [], errors = [];
    const permitRecovery = Promise.withResolvers();
    const isFont = request => new URL(request.url()).pathname.endsWith('/'+fontPath);
    page.on('requestfailed', request => { if (isFont(request)) failed.push(request.url()); });
    page.on('response', response => { if (isFont(response.request())) responses.push(response.status()); });
    page.on('pageerror', error => errors.push(error.message));
    await page.addInitScript(({saveKey,record}) => {
      if (!localStorage.getItem(saveKey)) localStorage.setItem(saveKey,record);
      const fillText = CanvasRenderingContext2D.prototype.fillText;
      window.fontDraws = {};
      CanvasRenderingContext2D.prototype.fillText = function(text, x, y, ...args) {
        const state = document.documentElement.dataset.fontState;
        if (this.canvas.id !== 'scene-canvas' || !/[年月]/.test(text) || window.fontDraws[state]) {
          return fillText.call(this,text,x,y,...args);
        }
        const width = this.measureText(text).width;
        const left = Math.max(0, Math.floor(x) - 2);
        const size = Number(this.font.match(/([\d.]+)px/)[1]);
        const top = Math.max(0, Math.floor(y - size));
        const w = Math.min(Math.ceil(width) + 4, this.canvas.width - left);
        const h = Math.min(Math.ceil(y) - top + 4, this.canvas.height - top);
        const before = this.getImageData(left,top,w,h).data;
        fillText.call(this,text,x,y,...args);
        const after = this.getImageData(left,top,w,h).data;
        const pixels = after.reduce((count, channel, index) => count + Number(channel !== before[index]),0);
        window.fontDraws[state] = {text,font:this.font,width,pixels,faceLoaded:[...document.fonts].some(
          face => face.family.replace(/["']/g,'') === 'AmberMisaki' && face.status === 'loaded'
        )};
      };
    },{saveKey,record});
    await page.route('**/*',async route => {
      const request = route.request();
      if (!request.url().startsWith(origin)) return route.abort();
      const path = request.url().slice(origin.length).split('?')[0] || 'index.html';
      if (path === fontPath) {
        requests.push(request.url());
        if (requests.length <= failures) return route.abort('connectionreset');
        if (failures) await permitRecovery.promise;
      }
      return route.fulfill({body:fs.readFileSync(new URL('../'+path,import.meta.url)),contentType:types[path.split('.').at(-1)]});
    });
    const state = () => page.evaluate(() => window.amberPlacement.snapshot());
    const waitForDraw = name => page.waitForFunction(name => window.fontDraws[name]?.pixels > 0,name).then(handle => handle.jsonValue());
    const draw = name => page.evaluate(name => window.fontDraws[name],name);
    let before, saved;
    try {
      await page.goto(origin+'?debug=1',{waitUntil:'domcontentloaded'});
      await page.locator('#entry-continue').tap();
      await page.locator('#open-ledger').waitFor();
      await page.waitForFunction(() => window.amberPlacement?.diagnostics().sessionActive);
      if (failures) {
        await waitForDraw('fallback');
        assert.equal((await draw('fallback')).faceLoaded,false);
        before = await state();
        saved = await disk(page);
        assert.equal(typeof saved.raw,'string');
      }
    } finally {
      permitRecovery.resolve();
    }
    if (failures < 3) {
      await waitForDraw('ready');
      const ready = await draw('ready');
      assert.match(ready.font,/AmberMisaki/);
      assert.equal(ready.faceLoaded,true);
      if (failures) {
        const fallback = await draw('fallback');
        assert.equal(ready.text,fallback.text);
        assert.notDeepEqual([ready.width,ready.pixels],[fallback.width,fallback.pixels]);
      }
    } else {
      if (failed.length < 3) {
        await page.waitForEvent('requestfailed',{predicate:request => isFont(request) && failed.length === 3});
      }
      assert.equal(await page.locator('html').getAttribute('data-font-state'),'fallback');
      await page.locator('#open-ledger').tap();
      await page.locator('#action-dialog[open]').waitFor();
      await page.keyboard.press('Escape');
      await page.locator('#action-dialog').waitFor({state:'hidden'});
    }
    if (failures) {
      assert.deepEqual(await state(),before);
      assert.deepEqual(await disk(page),saved);
    }
    await page.evaluate(() => {
      window.dispatchEvent(new Event('online'));
      window.dispatchEvent(new Event('pageshow'));
      document.dispatchEvent(new Event('visibilitychange'));
    });
    // An erroneous extra retry could be scheduled for four seconds.
    await page.waitForTimeout(4250);
    const expected = Math.min(1+failures,3);
    assert.equal(requests.length,expected);
    assert.equal(new Set(requests).size,expected);
    assert.equal(requests[0],origin+fontPath);
    assert.deepEqual(failed,requests.slice(0,failures));
    assert.deepEqual(responses,failures === 3 ? [] : [200]);
    assert.deepEqual(errors,[]);
  })));
});
