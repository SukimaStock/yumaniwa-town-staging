import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const root = new URL('../', import.meta.url);
const html = readFileSync(new URL('index.html', root), 'utf8');
const audio = html.match(/<script id="amber-audio-rhythm-c-integration">([\s\S]*?)<\/script>/)[1];
const bundle = readFileSync(new URL('v69/game.js', root), 'utf8');
const flush = () => new Promise(resolve => setImmediate(resolve));

async function audioFixture(bgmPreference = null) {
  const preferences = new Map();
  const window = new EventTarget(), document = new EventTarget(), elements = new Map();
  document.body = {dataset:{entry:'false'}};
  document.hidden = false;
  document.getElementById = id => {
    if (!elements.has(id)) elements.set(id, Object.assign(new EventTarget(), {
      setAttribute() {}, dataset:{}, textContent:id === 'amber-sfx-data' ? '{}' : ''
    }));
    return elements.get(id);
  };
  document.querySelector = () => ({content:'staging'});
  const contexts = [], tracks = [], timers = new Map();
  let serial = 0;
  class TestContext {
    state = 'running';
    currentTime = 0;
    constructor() { contexts.push(this); }
    createGain() {
      return {connect() {}, disconnect() {}, gain:{
        value:1, setTargetAtTime() {}, cancelScheduledValues() {},
        setValueAtTime() {}, linearRampToValueAtTime() {}
      }};
    }
    createBufferSource() {
      const source = {connect() {}, disconnect() {}, stop() { this.stopped = true; },
        start(time, offset) { this.offset = offset; tracks.push(this); }};
      return source;
    }
    decodeAudioData() { return Promise.resolve({duration:60}); }
    suspend() { this.state = 'suspended'; return Promise.resolve(); }
    close() { this.state = 'closed'; return Promise.resolve(); }
    resume() {
      if (this.stuck) return new Promise(() => {});
      this.state = 'running';
      return Promise.resolve();
    }
  }
  window.AudioContext = TestContext;
  vm.runInNewContext(audio, {window, document, URL, URLSearchParams,
    location:new URL('https://sukimastock.github.io/yumaniwa-town-staging/works/ambertime/?debug=1&audio-test'),
    localStorage:{getItem: key => key.includes('sfx') ? '{"on":false,"volume":23}' : bgmPreference,
      setItem:(key,value) => preferences.set(key,JSON.parse(value))},
    fetch:async () => ({ok:true, arrayBuffer:async () => new ArrayBuffer(4)}),
    setTimeout(fn, ms) { if (!ms) queueMicrotask(fn); else timers.set(++serial, fn); return serial; },
    clearTimeout(id) { timers.delete(id); }, MutationObserver:class { observe() {} }
  });
  const gesture = () => document.dispatchEvent(new Event('pointerdown'));
  const visibility = hidden => { document.hidden = hidden; document.dispatchEvent(new Event('visibilitychange')); };
  const recall = phase => document.dispatchEvent(Object.assign(new Event('amber-recall-audio'), {detail:{phase,duration:500}}));
  const active = () => tracks.filter(track => !track.stopped);
  const checkClock = () => { const work = [...timers.values()]; timers.clear(); work.forEach(fn => fn()); };
  gesture();
  await flush();
  assert.equal(active().length, 1);
  return {window, contexts, tracks, gesture, visibility, active, checkClock, recall, preferences, elements};
}

test('off-step preferences migrate to the step used by the range, output and mixer', async () => {
  const f = await audioFixture('{"on":true,"volume":32}');
  for (const [id, value] of [['bgm',30],['sfx',25]]) {
    const slider = f.elements.get('amber-'+id+'-volume');
    const output = f.elements.get('amber-'+id+'-volume-value');
    assert.equal(slider.value, String(value));
    assert.equal(output.textContent, value+'%');
    const migrated = [...f.preferences].find(([key]) => key.includes(id))[1];
    assert.equal(migrated.volume, value);
    assert.equal(migrated.on, id === 'bgm');
    assert.equal(f.window.__amberAudioDiagnostics.options[id+'Volume'], value);
    slider.value = '78';
    slider.dispatchEvent(new Event('input'));
    assert.equal(slider.value, '80');
    assert.equal(output.textContent, '80%');
    assert.equal(f.window.__amberAudioDiagnostics.options[id+'Volume'], 80);
  }
});

test('resume failure, stuck sample clock and page cache recover one loop at the saved offset', async () => {
  const f = await audioFixture();
  const first = f.contexts[0];
  first.currentTime = 12.014;
  f.visibility(true);
  f.gesture();
  assert.equal(f.active().length, 0);
  first.stuck = true;
  f.visibility(false);
  f.checkClock();
  f.gesture();
  await flush();
  assert.equal(first.state, 'closed');
  assert.equal(f.active().length, 1);
  assert.ok(Math.abs(f.active()[0].offset - 12) < 1e-6);
  const second = f.contexts[1];
  for (let i = 0; i < 3; i++) {
    f.window.dispatchEvent(new Event('pagehide'));
    f.gesture();
    assert.equal(f.active().length, 0);
    f.window.dispatchEvent(new Event('pageshow'));
    await flush();
    second.currentTime += 2;
    f.checkClock();
    f.gesture();
    assert.equal(f.contexts.length, 2);
    assert.equal(f.active().length, 1);
  }
  f.window.dispatchEvent(new Event('pageshow'));
  f.checkClock();
  f.gesture();
  assert.equal(f.contexts.length, 3, 'frozen running sample clock rebuilt');
  assert.equal(f.active().length, 1);
});

test('recall fade and silence survive lock/return and resume at recall end', async () => {
  const f = await audioFixture();
  f.recall('fade');
  const track = f.active()[0];
  f.gesture();
  assert.deepEqual(f.active(), [track]);
  f.visibility(true);
  f.visibility(false);
  f.gesture();
  await flush();
  assert.equal(f.active().length, 0);
  f.recall('end');
  assert.equal(f.active().length, 1);
});

test('forced holds block manual start while a normal pause and first-opening clock permit the lever', () => {
  const source = bundle.slice(bundle.indexOf('function manualStartAvailable()'), bundle.indexOf('var countdown = new StartCountdown({ canRun: () => manualStartAvailable()'));
  const base = {sessionActive:true, game:{decisions:[],trade:{offer:null},tastingId:null}, room:'distill',
    document:{hidden:false}, preview:false, canSave:true, versionedStorage:{pending:false}, runtimeHalted:false,
    fundsExhausted:()=>false, generationState:()=>({phase:'working'}), marketEditing:false, m0:{isOpen:false},
    userPaused:true, openingClockPending:()=>true};
  const canStart = patch => vm.runInNewContext(source + ';manualStartAvailable()', {...base, ...patch});
  assert.equal(canStart({}), true);
  for (const hold of [{fundsExhausted:()=>true}, {runtimeHalted:true}, {canSave:false},
    {generationState:()=>({phase:'review'})}, {versionedStorage:{pending:true}},
    {game:{...base.game,decisions:[{}]}}, {game:{...base.game,trade:{offer:{}}}}])
    assert.equal(canStart(hold), false);
});

test('manual resume commits the pause change with the start and keeps the previous speed', async () => {
  const act = bundle.slice(bundle.indexOf('async function act(fn,'), bundle.indexOf('async function actMarket('));
  const prepare = bundle.slice(bundle.indexOf('function prepareDistillation('), bundle.indexOf('function ordinaryNoticeSafe('));
  for (const saved of [false, true]) {
    const before = {core:{}}, distilling = {core:{}, still:{phase:'distilling'}};
    let finish, resolveWrite;
    const writes = [];
    const noop = () => {};
    const fixture = {
      document:{hidden:false}, sessionActive:true, game:before, userPaused:true, elapsed:300, playbackRate:2,
      canSave:true, preview:false, manualStartAvailable:()=>true, D:{canStart:()=>({ok:true})},
      stopClock:noop, modal:null, countdown:{active:false,start(fn){finish=fn;}}, distillRoom:{clearPrepared:noop},
      openingClockPending:()=>false, room:'distill', runtimeHalted:false, automaticNews:{push:noop},
      automaticEvents:noop, caskName:noop, noteMapReach:noop, render2:noop, schedule:noop,
      saveCandidate(...args){writes.push(args); return new Promise(resolve => {resolveWrite=resolve;});}
    };
    const start = vm.runInNewContext(act + prepare + ';prepareDistillation', fixture);
    start(() => distilling);
    assert.equal(fixture.userPaused, true, 'preserve pause during countdown');
    const writing = finish(noop);
    assert.deepEqual(writes, [[distilling,false,300]]);
    assert.equal(fixture.userPaused, true, 'preserve pause while the transaction is pending');
    resolveWrite(saved);
    await writing;
    assert.equal(fixture.userPaused, !saved);
    assert.equal(fixture.game, saved ? distilling : before);
    assert.equal(fixture.playbackRate, 2);
  }
});

test('an established distillery resumes at 2× after manual pause and a full lever pull', {
  skip: !process.env.AMBER_BROWSER_MODULE, timeout: 30000
}, async () => {
  const {chromium} = await import(process.env.AMBER_BROWSER_MODULE);
  const browser = await chromium.launch({executablePath:process.env.AMBER_BROWSER_EXECUTABLE});
  try {
    const page = await browser.newPage({viewport:{width:390,height:680},hasTouch:true});
    const url = 'https://sukimastock.github.io/yumaniwa-town-staging/works/ambertime/';
    const types = {html:'text/html',js:'text/javascript',mjs:'text/javascript',ttf:'font/ttf',wav:'audio/wav',png:'image/png'};
    await page.route('**/*', async route => {
      const request = route.request().url();
      if (!request.startsWith(url)) return route.abort();
      const path = request.slice(url.length).split('?')[0] || 'index.html';
      await route.fulfill({body:readFileSync(new URL(path,root)),contentType:types[path.split('.').at(-1)]});
    });
    await page.goto(url + '?debug=1&preview=1&local-start=pair-origin');
    await page.getByRole('button',{name:'つづける'}).click();
    await page.locator('#open-aux-menu').click();
    await page.locator('#toggle-speed').click();
    await page.locator('#close-dialog').click();
    const toggle = page.locator('#toggle-time');
    if ((await toggle.textContent()).includes('進める')) await toggle.tap();
    await toggle.tap();
    assert.equal(await page.locator('#time-status').textContent(),'停止中');
    await page.locator('#start-distill').tap();
    await page.locator('[data-action="flavor-start"]').tap();
    const lever = page.locator('#distill-lever');
    await lever.press('ArrowDown');
    await lever.press('ArrowDown');
    await lever.press('Enter');
    await page.waitForFunction(() => window.amberPlacement.snapshot().still.distillation?.progress > 0);
    assert.equal(await page.locator('#time-status').textContent(),'2倍速で進行中');
  } finally { await browser.close(); }
});
