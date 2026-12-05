import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';

const work = new URL('../', import.meta.url);
const source = await readFile(new URL('v69/game.js',work),'utf8');
const start = source.indexOf('function scopedNotices(');
const end = source.indexOf('// run18/src/ambertime/notice-motion.mjs', start);
const makeQueue = new Function('noticeText', source.slice(start,end)+';return scopedNotices;')(events=>events[0].text);
const story = (id,kind='message') => ({id,kind,text:id});
function fixture(expired=()=>false) {
  const shown=[];
  let safe=true, quiet=true;
  const queue=makeQueue({room:()=> 'sales',safe:()=>safe,expired,show:(_,entries,duration,kind)=>shown.push({kind,duration}),hide(){},
    eligible:n=>!['ambient','heritage','anniversary','milestone'].includes(n.kind)||quiet,
    setTimer:()=>1,clearTimer(){},now:()=>0});
  return {queue,shown,safe(v){safe=v;queue.update()},quiet(v){quiet=v;queue.update()}};
}
test('business interrupts optional lines, preserves milestones and discards stale daily impressions',()=>{
  const h=fixture(), q=h.queue;
  q.push([story('daily-a','ambient')]);
  assert.equal(q.active,'ambient');
  q.push([story('heritage:previous-cask')]);
  assert.equal(q.active,'heritage');
  q.push([story('cash-receipt')]);
  assert.equal(q.active,'operation');
  q.clear();assert.equal(q.active,null);
  q.push([story('anniversary:30')]);
  q.push([story('trade-offer')]);
  assert.equal(q.active,'operation');
  assert.deepEqual(q.inspect().pending,[{kind:'anniversary',room:'sales'}]);
  q.clear();assert.equal(q.active,'anniversary');
  h.safe(false);assert.equal(q.active,null);
  h.safe(true);assert.equal(q.active,'anniversary');
  q.clear();
  q.push([story('daily-b','ambient')]);
  h.quiet(false);h.quiet(true);
  assert.equal(q.active,null);
  h.quiet(false);
  q.push([story('first-three-years','milestone')]);
  assert.equal(q.active,null);
  h.quiet(true);assert.equal(q.active,'milestone');
  h.safe(false);h.safe(true);
  q.push([story('first-three-years','milestone')]);
  assert.equal(q.active,null,'returning to the room must not replay an already displayed line');
});
test('the founder line stays out of mixed operation text and survives a stale presentation writer',()=>{
  const textSource=source.slice(source.indexOf('function noticeText('),source.indexOf('// Local v59: prologue'));
  const text=new Function(textSource+';return noticeText')();
  const notice=new Function(source.slice(source.indexOf('function threeYearNotice('),
    source.indexOf('function automaticEvents('))+';return threeYearNotice()')();
  assert.equal(text([notice]),'ようやく、3年か。');
  assert.equal(text([notice,{kind:'message',text:'business'}]),'business');
  const makePresentation=new Function(source.slice(source.indexOf('function createDistilleryPresentation('),
    source.indexOf('let distilleryPresentation;'))+';return createDistilleryPresentation')();
  const db=new Map(), storage={getItem:key=>db.get(key),setItem:(key,v)=>db.set(key,v)};
  const first=makePresentation(storage,'presentation',true),second=makePresentation(storage,'presentation',false);
  first.rememberMature();
  second.setDraft(null);
  assert.equal(second.matureSeen,true);
  assert.equal(makePresentation(storage,'presentation',false).matureSeen,true);
  assert.equal(makePresentation(storage,'presentation',true).matureSeen,false);
});

test('an interrupted anniversary expires after one month or a generation change',()=>{
  const from=source.indexOf('function historyLineExpired(');
  const to=source.indexOf('function quietNoticeSafe(',from);
  const expired=new Function(source.slice(from,to)+';return historyLineExpired')();
  for (const change of ['month','generation']) {
    const state={core:{month:360},generations:{active:{id:1}}};
    const q=fixture(n=>n.kind==='anniversary'&&expired(n.events[0],state)).queue;
    q.push([{...story('anniversary:30'),generation:1,month:360}]);
    q.push([story('sale')]);
    state.core.month++;
    q.update();assert.equal(q.inspect().pending.length,1);
    if(change==='month')state.core.month++;else state.generations.active.id++;
    q.clear();assert.equal(q.active,null);assert.equal(q.inspect().pending.length,0);
  }
});
test('quiet lines are eligible only outside distilling, a drag, repeat input, recall and a succession turn',()=>{
  const from=source.indexOf('function quietNoticeSafe(');
  const to=source.indexOf('function noteRepeatedInput(',from);
  const check=new Function('phase','drag','until','arrival','recall',source.slice(from,to)+`
    const game={still:{phase}},noticePointer={drag},performance={now:()=>100},quietUntil=until,
      room="distill",recallScenePlayer={isOpen:()=>recall};
    return quietNoticeSafe();`);
  assert.equal(check('ready',false,0,null,false),true);
  for(const args of [['distilling',false,0,null,false],['ready',true,0,null,false],
      ['ready',false,110,null,false],['ready',false,0,{},false],['ready',false,0,null,true]])
    assert.equal(check(...args),false);
});
test('repeated actions cannot accumulate flavor behind a protected first experience',()=>{
  const h=fixture(),q=h.queue;
  q.push([story('prologue:sold','prologue')]);
  for(let i=0;i<700;i++)q.push([story('daily:'+i,'ambient')]);
  assert.equal(q.active,'prologue');
  assert.equal(q.inspect().pending.length,0);
  assert.equal(q.inspect().seen,256);
  q.reset();assert.equal(q.inspect().pending.length,0);
});

test('visible notices on the formal entry respect touch gestures and survive a genuine reload', {
  skip:!process.env.AMBER_BROWSER_MODULE,timeout:90000
},async()=>{
  const {chromium}=await import(process.env.AMBER_BROWSER_MODULE);
  const browser=await chromium.launch({executablePath:process.env.AMBER_BROWSER_EXECUTABLE});
  const url='https://sukimastock.github.io/yumaniwa-town-staging/works/ambertime/';
  const page=await browser.newPage({viewport:{width:390,height:680},hasTouch:true});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  try {
    await page.route('**/*',async route=>{
      if(!route.request().url().startsWith(url))return route.abort();
      const path=route.request().url().slice(url.length).split('?')[0]||'index.html';
      if(path==='testing')return route.fulfill({contentType:'text/html; charset=utf-8',body:'<meta charset=utf-8>'});
      const types={js:'text/javascript; charset=utf-8',mjs:'text/javascript; charset=utf-8',html:'text/html; charset=utf-8',ttf:'font/ttf',wav:'audio/wav',png:'image/png'};
      let body=await readFile(new URL(path,work));
      if(path==='v69/game.js'){
        // Only the isolated browser test can inject a queue input. The shipped game has no test hook.
        body=body.toString().replace('boot();\nif (debugEnabled','window.noticeTest = automaticNews; boot();\nif (debugEnabled');
      }
      await route.fulfill({body,contentType:types[path.split('.').at(-1)]});
    });
    await page.goto(url+'testing');
    await page.evaluate(async()=>{
      const {previewRecord}=await import('./v69/debug-fixtures.mjs');
      const record=JSON.parse(await previewRecord('delivery'));
      record.userPaused=true;
      localStorage.setItem('sukimastock.local-ambertime.main.v69',JSON.stringify(record));
    });
    async function enter(){
      await page.goto(url+'?debug=1');await page.locator('#entry-continue').click();
      // The old fixture becomes visible to debug readers before its rules
      // migration finishes. Compare both sessions at the same committed boundary.
      await page.waitForFunction(()=>window.amberPlacement?.snapshot()?.department?.immediateVersion === 1);
      for(let i=0;i<12 && await page.locator('#action-dialog').evaluate(el=>el.open);i++){
        const next=page.locator('[data-action="map-continue"]');
        await (await next.isVisible()?next:page.locator('#close-dialog')).click();
      }
    }
    await enter();
    const before=await page.evaluate(()=>window.amberPlacement.snapshot());
    assert.equal(before.operations.filter(op=>op.key==='enable-immediate-department').length,1);
    const el=page.locator('#automatic-news');
    async function push(id,kind='ambient'){
      await page.evaluate(({id,kind})=>window.noticeTest.push([{id,kind,text:id}]),{id,kind});
    }
    await push('daily-touch');await el.waitFor({state:'visible'});
    await page.mouse.move(45,380);await page.mouse.down();await page.mouse.move(70,380);
    await el.waitFor({state:'hidden'});
    await push('during-drag');assert.equal(await el.isVisible(),false);
    await page.mouse.up();
    await push('daily-business');await el.waitFor({state:'visible'});
    await push('business-priority','message');assert.equal(await el.innerText(),'business-priority');
    await page.evaluate(()=>window.noticeTest.clear());
    await el.waitFor({state:'hidden'});
    assert.deepEqual(await page.evaluate(()=>window.amberPlacement.snapshot()),before);
    await enter();
    assert.deepEqual(await page.evaluate(()=>window.amberPlacement.snapshot()),before);
    assert.deepEqual(errors,[]);
  }finally{await browser.close();}
});
