import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';

const root = new URL('../', import.meta.url);
const origin = 'https://sukimastock.github.io/yumaniwa-town-staging/works/ambertime/';
const saveKey = 'sukimastock.local-ambertime.main.v69';
const mime = {html:'text/html',js:'text/javascript',mjs:'text/javascript',css:'text/css',png:'image/png',wav:'audio/wav',ttf:'font/ttf'};

for (const bgmOn of [true, false]) test('recall entrance, chapter controls and succession with music ' + (bgmOn ? 'on' : 'off'), {
  skip:!process.env.AMBER_BROWSER_MODULE,timeout:90000
}, async () => {
  const cases = await readFile(new URL('v69/preview-cases-a.js',root),'utf8');
  const record = vm.runInNewContext(cases+";amberTimePreviewCasesA['national-handover']");
  const {chromium} = await import(process.env.AMBER_BROWSER_MODULE);
  const browser = await chromium.launch({executablePath:process.env.AMBER_BROWSER_EXECUTABLE});
  try {
    const page = await browser.newPage({viewport:{width:390,height:680},hasTouch:true,reducedMotion:'no-preference'});
    page.setDefaultTimeout(10000);
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.route('**/*',async route=>{
      const url = route.request().url();
      if (!url.startsWith(origin)) return route.abort();
      const file = url.slice(origin.length).split('?')[0] || 'index.html';
      await route.fulfill({body:await readFile(new URL(file,root)), contentType:mime[file.split('.').at(-1)]});
    });
    await page.addInitScript(({saveKey,record})=>{
      if (!localStorage.getItem(saveKey)) localStorage.setItem(saveKey,record);
    },{saveKey,record});
    const tap = selector=>page.locator(selector).first().tap();
    await page.addInitScript(on => {
      localStorage.setItem('ambertime-bgm-preferences-v1',JSON.stringify({on,volume:32}));
      window.phases=[];
      new MutationObserver(records=>{
        if (!window.lastCaskShown && records.some(r=>r.target.matches('.at-recall-player[data-intro="last"]')))
          window.lastCaskShown=performance.now();
      }).observe(document,{attributes:true,attributeFilter:['data-intro'],subtree:true});
      document.addEventListener('amber-recall-audio',e => window.phases.push([e.detail.phase,performance.now()]));
    },bgmOn);
    await page.goto(origin+'?debug=1&audio-test=1');
    await tap('#entry-continue');
    const landing=page.locator('#action-dialog[data-kind="generation-review"]');
    const openRecall=landing.locator('[data-action="generation-recall"]');
    await openRecall.waitFor();
    const period=await landing.locator('#dialog-body').innerText();
    assert.match(period, /年.*〜.*年/);
    assert.doesNotMatch(period, /造ったお酒|販売・納品/);
    await tap('[data-action="generation-history"]');
    const history=page.locator('#action-dialog[data-kind="history"]');
    assert.match(await history.locator('.generation-summary').innerText(), /販売.納品 合計242本/);
    await history.getByRole('button',{name:'振り返りへ戻る'}).tap();
    assert.equal(await landing.locator('#dialog-body').innerText(),period);
    await openRecall.tap();
    const player=page.locator('.at-recall-player[open]');
    const next=player.locator('[data-recall-action="next"]');
    await player.waitFor();
    const intro = player.locator('.at-recall-picture');
    await page.waitForFunction(() => document.querySelector('.at-recall-player[open]')?.dataset.intro === 'last');
    const started = await page.evaluate(() => window.lastCaskShown);
    assert.ok(Number.isFinite(started));
    const savedOperations = await page.evaluate(() => window.amberPlacement.snapshot().operations.length);
    assert.equal(await intro.getAttribute('data-intro-cask'), '20');
    await page.waitForFunction(() => document.querySelector('.at-recall-player[open]')?.dataset.intro === 'first');
    assert.equal(await intro.getAttribute('data-intro-cask'), '2');
    await next.waitFor();
    assert.equal(await page.evaluate(() => window.amberPlacement.snapshot().operations.length), savedOperations);
    assert.ok(await page.evaluate(() => performance.now()) - started >= 7600);
    const phases=await page.evaluate(()=>window.phases);
    assert.deepEqual(phases.map(p=>p[0]),['fade','quiet']);
    assert.ok(phases[0][1] - started >= 2600);
    assert.ok(phases[1][1] - phases[0][1] >= 1900);
    assert.ok(await page.evaluate(()=>performance.now()-window.phases[1][1])>=330);
    assert.equal(await page.evaluate(()=>window.__amberAudioDiagnostics.musicPlaying),false);
    const toggle=player.locator('[data-recall-action="toggle"]');
    await toggle.click();
    assert.equal(await toggle.getAttribute('aria-label'),'再開');
    await toggle.click();
    assert.equal(await toggle.getAttribute('aria-label'),'一時停止');
    await next.click();
    await player.getByRole('button',{name:'前の場面',exact:true}).click();
    assert.match(await player.locator('[data-recall-counter]').innerText(),/^1 \/ /);
    const total=Number((await player.locator('[data-recall-counter]').innerText()).split('/')[1]);
    for(let n=1;n<total-1;n++)await next.click();
    const bottlePanel = player.locator('.at-recall-bottle');
    await bottlePanel.waitFor({state:'visible'});
    await toggle.click();
    const debut=JSON.parse(record).game.brands[0];
    assert.equal(await bottlePanel.locator('.first-bottle-finished-name').textContent(), debut.name);
    assert.equal(await bottlePanel.locator('.first-bottle-base .package-box').count(), 1);
    assert.equal(await bottlePanel.locator('.first-bottle-assembly').evaluate(el=>el.offsetWidth),144);
    assert.equal(await player.locator('.at-keepsake').isVisible(),false);
    assert.equal(await player.evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(46, 49, 67)');
    await next.click();
    assert.equal(await next.innerText(),'次の代へ');
    const plaque=player.locator('.at-keepsake');
    assert.equal(await plaque.locator('h3').innerText(),'初代の歩み');
    assert.equal(await page.locator("body").getAttribute("data-room"),"distill");
    const text=await plaque.innerText(), image=await plaque.locator('canvas').evaluate(canvas=>canvas.toDataURL());
    assert.equal(await plaque.locator('.keepsake-brand').innerText(), debut.name);
    assert.equal(await plaque.locator('canvas').getAttribute('aria-label'), debut.name+'のビン');
    const facts=JSON.parse(record).historyRecord.generations.find(row=>row.id===1);
    const values=await plaque.locator('dd').allTextContents();
    assert.equal(values.length,5);
    assert.deepEqual([values[0],values[1],values[2],values[4]],
      [facts.totals.filled+'たる',facts.totals.bottled.toLocaleString('ja-JP')+'本',
        facts.totals.sold.toLocaleString('ja-JP')+'本',facts.estate.casks+'たる']);
    for (const [width,height] of [[360,568],[375,620],[390,680],[430,740]]) {
      await page.setViewportSize({width,height});
      const box=await plaque.boundingBox();
      assert.ok(box.x>=0 && box.y>=0 && box.x+box.width<=width+1 && box.y+box.height<=height+1);
      assert.equal(await plaque.locator('dt,dd').evaluateAll(nodes=>nodes.every(node=>node.scrollWidth<=node.clientWidth+1)),true);
    }
    assert.equal(await page.evaluate(()=>window.amberPlacement.snapshot().operations.length),savedOperations);
    if (!bgmOn) {
      // Fail exactly the formal write, after review and all its notices were saved.
      await page.evaluate(key=>{
        const put=IDBObjectStore.prototype.put;
        IDBObjectStore.prototype.put=function(value,id) {
          if(this.name==='records' && id===key) {
            IDBObjectStore.prototype.put=put;
            throw new DOMException('full','QuotaExceededError');
          }
          return put.apply(this,arguments);
        };
      },saveKey);
      await next.click();
      await page.locator('#retry-save').waitFor();
      const restored=await page.evaluate(()=>window.amberPlacement.snapshot());
      assert.equal(restored.generations.active.id,1);
      assert.doesNotMatch(await page.locator("#scene-notice").textContent(),/自分がここに|何から始めようかな/);
      assert.equal(restored.operations.length,savedOperations);
      await page.reload();
      await tap('#entry-continue');
      await openRecall.tap();
      await next.waitFor();
      for (let n=1;n<total;n++) await next.click();
      assert.equal(await plaque.innerText(),text);
    }
    await next.click();
    await player.waitFor({state:'hidden'});
    await page.waitForFunction(()=>window.amberPlacement.snapshot().generations.active.id===2);
    assert.equal(await page.evaluate(()=>window.phases.at(-1)[0]),'end');
    await page.waitForFunction(on=>window.__amberAudioDiagnostics.musicPlaying===on,bgmOn);
    assert.equal(await page.evaluate(()=>window.__amberAudioDiagnostics.options.bgmVolume),30);
    // Close an independently pending map notice, if any. It outranks the arrival.
    for(let i=0;i<6 && await page.locator('#action-dialog').isVisible();i++) {
      const more=page.locator('[data-action="map-continue"]');
      await (await more.isVisible()?more:page.locator('#close-dialog')).click();
    }
    assert.equal(await page.locator("body").getAttribute("data-room"),"distill");
    await page.waitForFunction(()=>/外からは|小さい頃は|届けてもらう|好きだった|一人で立つ|まさか自分/.test(document.querySelector('#scene-notice').textContent));
    const arrivalOps=await page.evaluate(()=>window.amberPlacement.snapshot().operations.length);
    await page.waitForFunction(()=>document.querySelector('#scene-notice').textContent==="さて、何から始めようかな。");
    assert.equal(await page.evaluate(()=>window.amberPlacement.snapshot().operations.length),arrivalOps);
    await page.reload();
    await tap('#entry-continue');
    await page.waitForFunction(()=>window.amberPlacement?.snapshot()?.generations?.active.id===2);
    assert.equal(await page.evaluate(()=>window.amberPlacement.snapshot().generations.completed.length),1);
    for(let i=0;i<6 && await page.locator('#action-dialog').isVisible();i++) {
      const more=page.locator('[data-action="map-continue"]');
      await (await more.isVisible()?more:page.locator('#close-dialog')).click();
    }
    const beforeReplay=await page.evaluate(()=>window.amberPlacement.snapshot().operations.length);
    await tap('#open-ledger');
    await tap('[data-action="ledger-history"]');
    await tap('[data-action="history-generation"][data-id="1"]');
    await tap('[data-action="history-keepsake"]');
    assert.equal(await plaque.innerText(),text);
    assert.equal(await plaque.locator('canvas').evaluate(canvas=>canvas.toDataURL()),image);
    assert.equal(await next.innerText(),'歩みへ戻る');
    await next.click();
    assert.equal(await page.evaluate(()=>window.amberPlacement.snapshot().operations.length),beforeReplay);
    assert.deepEqual(errors,[]);
  } finally {await browser.close();}
});

test('retirement notice closes into two unblocked distillery thoughts on a real career', {
  skip:!process.env.AMBER_BROWSER_MODULE, timeout:90000
}, async () => {
  // Stop an authentic career just before its last mash, reproducing the same
  // observer boundaries as an ordinary save instead of editing its final state.
  const sandbox = vm.createContext({structuredClone,Event,console,setTimeout,clearTimeout,
    document:{documentElement:{dataset:{}},dispatchEvent(){}}});
  vm.runInContext('globalThis.window=globalThis',sandbox);
  vm.runInContext(await readFile(new URL('v69/preview-cases-a.js',root),'utf8') +
    ';const amberTimePreviewCasesB={};',sandbox);
  const code = await readFile(new URL('v69/game.js',root),'utf8');
  const boundary = 'var caskSlots = [null, null, null, null];';
  await vm.runInContext(code.replace(boundary, `{
    const archived=JSON.parse(amberTimePreviewCasesA['national-handover']).game;
    let current=newDistillery5(archived.seed), history, recall;
    const context=emptyReplayContext();
    for (const op of archived.operations) {
      const before=current;
      current=apply4(before,op,context,before.operations.length);
      if (!recall && current.generations?.active?.id===1 && current.releases &&
          current.operations.every(o=>o.key.startsWith('enable-')||o.key==='adopt-placement')) {
        history=initializeHistoryRecord(current); recall=initializeRecall(current);
      } else if(recall) {
        history=advanceHistoryRecord(before,current,history);
        recall=advanceRecall(before,current,recall);
      }
      if (current.generations?.active.phase==='last-batch' && current.still.phase==='ready') break;
    }
    validateDistillery4(current);
    const recentLedger=migrateRecentLedger(current,{replay:observer=>D.replayDistilleryOperations(current,observer)});
    globalThis.record=JSON.stringify({version:9,game:compactVerifiedGame(current),elapsed:0,userPaused:true,
      caskSlots:initializeCaskSlots(current),historyRecord:history,recallRecord:recall,recentLedger});
    return;
  }
${boundary}`),sandbox);
  const {chromium} = await import(process.env.AMBER_BROWSER_MODULE);
  const browser = await chromium.launch({executablePath:process.env.AMBER_BROWSER_EXECUTABLE});
  try {
    const page = await browser.newPage({viewport:{width:360,height:568},hasTouch:true});
    await page.route('**/*', async route => {
      const url=route.request().url();
      if (!url.startsWith(origin)) return route.abort();
      const file=url.slice(origin.length).split('?')[0]||'index.html';
      await route.fulfill({body:await readFile(new URL(file,root)),contentType:mime[file.split('.').at(-1)]});
    });
    await page.addInitScript(({saveKey,record})=>{
      if(!localStorage.getItem(saveKey)) localStorage.setItem(saveKey,record);
    },{saveKey,record:sandbox.record});
    await page.goto(origin+'?debug=1');
    await page.locator('#entry-continue').tap();
    const advance=page.locator('[data-action="generation-continue"]');
    await advance.waitFor();
    await page.waitForFunction(()=>window.amberPlacement.snapshot().generations.active.noticedPhase==='last-batch');
    await advance.tap();
    const thought = page.locator('#scene-notice');
    await page.waitForFunction(()=>document.querySelector('#scene-notice').textContent==='ずっと待つのも悪くなかったな。');
    const before=await page.evaluate(()=>window.amberPlacement.snapshot());
    await page.waitForFunction(()=>document.querySelector('#scene-notice').textContent==='さて、最後の仕込みか。');
    assert.equal(await thought.innerText(),'さて、最後の仕込みか。');
    assert.equal(await page.locator('#action-dialog').evaluate(d=>d.open),false);
    assert.deepEqual(await page.evaluate(()=>window.amberPlacement.snapshot()),before);
    await page.reload();
    await page.locator('#entry-continue').tap();
    await page.waitForFunction(()=>window.amberPlacement?.snapshot()?.generations.active.noticedPhase==='last-batch');
    assert.deepEqual(await page.evaluate(()=>window.amberPlacement.snapshot()),before);
  } finally {await browser.close();}
});

test('a completed era without an archived film can still open its own partially observed keepsake', async()=>{
  const bundle=await readFile(new URL('v69/game.js',root),'utf8');
  const functions=bundle.slice(bundle.indexOf('function generationKeepsake('),bundle.indexOf('function finalCaskPortraits('));
  const generation={id:2,startedMonth:360,endedMonth:372};
  const game={core:{month:1090},generations:{completed:[generation],active:{id:4}}};
  const historyRecord={generations:[{id:2,coverage:{complete:false},totals:{filled:2,bottled:12000,sold:0},estate:{casks:null}}],events:[]};
  let options;
  const context={game,historyRecord,hasCompletedRecall:()=>false,generationName:()=>'二代',
    generationNewStores:()=>[],monthLabel:n=>'月'+n,recallScenePlayer:{open:value=>{options=value;}}};
  assert.equal(vm.runInNewContext(functions+';openCompletedRecall(2,true)',context),true);
  assert.equal(options.mode,'history');
  assert.equal(options.resumeLast,true);
  assert.equal(options.scenes.length,0);
  assert.equal(options.keepsake.period,'月360 ～ 月372');
  assert.equal(options.keepsake.portrait.art,'quiet');
  assert.deepEqual(Array.from(options.keepsake.figures,row=>row[1]),['2たる以上','12,000本以上','不明','不明','不明']);
  assert.equal(vm.runInNewContext('openCompletedRecall(9,true)',context),false);
});
