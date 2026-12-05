import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const root = new URL('../', import.meta.url);
const source = await readFile(new URL('v69/game.js', root), 'utf8');
function section(from, to) {
  const start = source.indexOf(from), end = source.indexOf(to, start);
  assert.ok(start >= 0 && end > start, from);
  return source.slice(start, end);
}
function presentation(overrides = {}) {
  const context = vm.createContext({ crypto, ...overrides });
  vm.runInContext([
    section('var phrases2 =', 'function previousAgingSample'),
    section('function previousAgingSample(', '// run18/src/ambertime/ledger-history-view.mjs'),
    section('function noticeText(', '// Local v59: prologue'),
    section('function scopedNotices(', '// run18/src/ambertime/notice-motion.mjs'),
    section('function mapWeatherRaw(', 'function mapWeatherProtected('),
    section('var DAILY_EVENT_TEXT =', '// run18/src/ambertime/canvas-scene.mjs'),
    section('const FIRST_BRAND_NAMES =', 'function firstBrandDraft()')
  ].join('\n'), context);
  return context;
}

test('display terms and editable suggestions stay outside model identity and saved records', () => {
  const x = presentation();
  assert.equal(x.uiText('樽香、果実香、刺激、渋み、冷暗所、給与'), 'たるのかおり、果実のかおり、シゲキ、しぶみ、涼しい棚、給料');
  assert.equal(x.uiText('琥珀色 穏やか 控えめ 穀物 未完成の原酒'), 'こはく色 おだやか ひかえめ こくもつ 造りかけの原酒');
  const oldText='樽香・琥珀の瓶を残した';
  const historical={id:'old-event',title:oldText,text:oldText};
  assert.equal(x.agingEventText(historical,null).text,oldText);
  assert.equal(x.agingEventText(historical,null).title,oldText);
  let draw = 0;
  const names = presentation({ crypto: { getRandomValues(array) { array[0] = draw++; } } });
  const choices = Array.from({length:24}, () => names.sampleBrandName());
  assert.equal(new Set(choices).size, 24);
  assert.deepEqual(choices.slice(0,4), ['AmberTime','山ノ音','Old Brook','石蔵']);
  let attempted = 0;
  const rejection = presentation({ crypto: { getRandomValues(a) { a[0] = attempted++ ? 23 : 0xffffffff; } } });
  assert.equal(rejection.sampleBrandName(), 'Misty Hill');
  assert.equal(attempted, 2);
});

test('actual displays, stable seasons, scarcity, reload and same-seed distillery isolation', t => {
  const x = presentation();
  assert.equal(x.DAILY_EVENT_TEXT.length, 170);
  let raw;
  const storage = {getItem:() => raw, setItem:(_key, value) => {raw=value;}};
  const first = x.createDistilleryPresentation(storage, 'slot', true);
  first.remember('E001');
  const restored = x.createDistilleryPresentation(storage, 'slot', false);
  assert.deepEqual([...restored.ids], ['E001']);
  const next = x.createDistilleryPresentation(storage, 'slot', true);
  assert.deepEqual([...next.ids], []);
  first.remember('E002');
  assert.deepEqual([...x.createDistilleryPresentation(storage, 'slot', false).ids], []);
  const rows = [{id:'winter'}, {id:'snow'}];
  assert.equal(x.chooseDailyRow(rows,['winter','snow'],1).id, 'winter');
  assert.equal(x.chooseDailyRow([],[],0), null);

  const mapped = new Set(['E001','E002','E014','E015','E021','E025','E026','E027','E112','E114','E117','E122']);
  const results=[];
  for (const seed of [1,2,3,12345,4294967295]) {
    const history = x.createDistilleryPresentation(null, 'slot', true);
    let safe=true,timer=null,now=0,draws=0;
    const shown=[];
    const queue=x.scopedNotices({room:()=>'distill', safe:()=>safe, now:()=>now, hide(){},
      setTimer:fn=>(timer=fn,1), clearTimer:()=>{timer=null;},
      show(_text, entries, _ms, kind, firstDisplay) {
        if(kind !== 'ambient' || !firstDisplay) return;
        const e=entries[0];
        assert.ok(!history.ids.includes(e.eventId));
        assert.ok(x.pool(e.month,seed).some(row=>row.id===e.eventId));
        history.remember(e.eventId);
        shown.push(e.eventId);
      }
    });
    for(let month=1;month<=1200;month++) {
      now+=10000;
      if(timer)timer();
      safe=month%13!==0;
      const events=month%7===0 ? [{kind:'message',text:'経営通知',id:'test:'+month}] : [];
      const e=x.dailyEventForMonth(seed,month,history.ids);
      if(e){events.push(e);draws++;}
      queue.push(events);
      if(queue.active==='ambient' && month%3===0) {
        safe=false;queue.update();safe=true;queue.update();
      }
    }
    results.push([seed,draws,shown.length,new Set(shown).size,shown.filter(id=>mapped.has(id)).length]);
  }
  assert.deepEqual(results.map(r=>r[1]), [206,190,194,187,187]);
  // Missed operation feedback no longer occupies the following month; its daily line may show.
  assert.deepEqual(results.map(r=>r[2]), [161,145,157,155,150]);
  t.diagnostic('seed, opportunities, shown, distinct, mapped: '+JSON.stringify(results));
});

test('first name remains editable after closing, reopening and resuming the same distillery', {
  skip: !process.env.AMBER_BROWSER_MODULE, timeout: 130000
}, async () => {
  const {chromium}=await import(process.env.AMBER_BROWSER_MODULE);
  const browser=await chromium.launch({executablePath:process.env.AMBER_BROWSER_EXECUTABLE});
  const url='https://sukimastock.github.io/yumaniwa-town-staging/works/ambertime/';
  const mime={html:'text/html',js:'text/javascript',mjs:'text/javascript',css:'text/css',png:'image/png',wav:'audio/wav',ttf:'font/ttf'};
  try {
    const page=await browser.newPage({viewport:{width:360,height:568},hasTouch:true,reducedMotion:'reduce'});
    page.setDefaultTimeout(15000);
    const errors=[];
    page.on('pageerror', e=>errors.push(e.message));
    await page.route('**/*',async route=>{
      const request=route.request().url();
      if(!request.startsWith(url))return route.abort();
      const file=request.slice(url.length).split('?')[0] || 'index.html';
      await route.fulfill({body:await readFile(new URL(file,root)),contentType:mime[file.split('.').at(-1)]});
    });
    const tap=selector=>page.locator(selector).first().tap();
    await page.goto(url+'?debug=1');await tap('#entry-new');await page.locator('#open-ledger').waitFor();
    await tap('#start-distill');await tap('[data-action="flavor-start"]');
    const lever=page.locator('#distill-lever');
    await lever.press('ArrowDown');await lever.press('ArrowDown');await lever.press('Enter');
    await page.waitForFunction(()=>window.amberPlacement.snapshot().still.distillation?.progress>=15);
    await tap('#distill-glass');
    await page.waitForFunction(()=>window.amberPlacement.snapshot().still.distillation?.progress>=65);
    await tap('#distill-glass');
    await tap('[data-action="fill-select"][data-id="refill"]');await tap('[data-action="fill"]');
    await page.waitForFunction(()=>window.amberPlacement.snapshot().core.casks[0]?.age>=3,null,{timeout:35000});
    const openBrand=async()=>{
      if (!await page.locator('#action-dialog[open][data-kind="inspect"]').count()) await tap('#cask-rack [data-cask-id]');
      if (!await page.locator('#taste-bottle').isVisible()) await tap('#taste-button');
      await tap('#taste-bottle');
      await page.locator('#brand-name').waitFor();
    };
    const typed='樽香・琥珀';
    await openBrand();
    const name=page.locator('#brand-name');
    const choices=vm.runInContext('FIRST_BRAND_NAMES', presentation());
    const suggested=await name.inputValue();
    assert.ok(choices.includes(suggested));
    await tap('[data-action="cancel"]');
    await openBrand();assert.equal(await name.inputValue(),suggested);
    await name.fill(typed);await tap('[data-action="cancel"]');
    await page.reload();await tap('#entry-continue');await page.locator('#open-ledger').waitFor();
    await tap('[data-room="warehouse"]:visible');await openBrand();
    assert.equal(await name.inputValue(),typed);
    await tap('[data-action="brand-next"]');await tap('[data-action="bottle-all"]');await tap('[data-action="bottle"]');
    await tap('[data-action="first-bottle-proceed"]');
    assert.ok(await page.evaluate(typed=>window.amberPlacement.snapshot().brands.some(b=>b.name===typed),typed));
    assert.deepEqual(errors,[]);
  } finally { await browser.close(); }
});
