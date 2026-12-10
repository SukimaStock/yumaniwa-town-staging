import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const origin = 'https://sukimastock.github.io/yumaniwa-town-staging/works/ambertime/';
const root = new URL('../', import.meta.url);
const saveKey = 'sukimastock.local-ambertime.main.v69';
const mime = {html:'text/html', js:'text/javascript', mjs:'text/javascript', png:'image/png', ttf:'font/ttf', wav:'audio/wav'};

test('warehouse keeps the recent flavor cue while cask detail displays the flavor once', {
  skip: !process.env.AMBER_BROWSER_MODULE, timeout: 90000
}, async t => {
  const fixture = 'national-successor';
  const cases = await readFile(new URL('v69/preview-cases-a.js',root),'utf8');
  const record = JSON.parse(vm.runInNewContext(cases+';amberTimePreviewCasesA['+JSON.stringify(fixture)+']'));
  const target = record.game.core.casks.find(cask=>cask.id===record.caskSlots[0]);
  assert.ok(target,'the saved fixture has a cask in the first slot');
  const {chromium} = await import(process.env.AMBER_BROWSER_MODULE);
  const browser = await chromium.launch({executablePath: process.env.AMBER_BROWSER_EXECUTABLE});
  const errors = [];
  let page, stage = 'preparing the saved fixture';
  try {
    page = await browser.newPage({viewport:{width:390,height:680}, isMobile:true, hasTouch:true});
    page.setDefaultTimeout(6000);
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/*', async route => {
      const url = route.request().url();
      if (!url.startsWith(origin)) return route.abort();
      const path = url.slice(origin.length).split('?')[0] || 'index.html';
      if (path === '__seed__') return route.fulfill({body:'<meta charset="utf-8">',contentType:mime.html});
      let body = await readFile(new URL(path, root));
      if (path === 'v69/game.js') {
        body = body.toString().replace('function render2() {', `const originalCaskFeedback = caskFeedback, originalFlavorType = flavorType;
        const caskFixtureLabel = 'まろやかで厚みのある味';
        const fixtureProfile = (cask) => ({...cask, flavor:{...cask.flavor, version:1, label:caskFixtureLabel, history:[
          {months:0,label:'若い原酒'}, {months:cask.age,label:caskFixtureLabel}
        ]}});
        caskFeedback = (state, cask, ...args) => originalCaskFeedback(
          {...state, notesById:{...state.notesById, [cask.id]: {samples:[],observations:[]}}},
          {...fixtureProfile(cask), filledMonth:state.core.month-cask.age},
          ...args
        );
        flavorType = (profile) => originalFlavorType(profile?.age > 0 ? fixtureProfile(profile) : profile);
        function render2() {`);
      }
      await route.fulfill({body,contentType:mime[path.split('.').at(-1)]});
    });
    await page.goto(origin+'__seed__');
    const saved = JSON.stringify({...record,userPaused:true});
    assert.ok(await page.evaluate(({saveKey,saved})=>{
      localStorage.setItem(saveKey,saved);
      return localStorage.getItem(saveKey)===saved;
    },{saveKey,saved}),'the browser received the saved fixture');
    stage = 'reading the saved fixture on the title screen';
    await page.goto(origin+'?debug=1');
    await page.locator('#entry-continue').tap({timeout:20000});
    stage = 'restoring and verifying the formal save';
    await page.waitForFunction(() => {
      const placement = window.amberPlacement;
      const status = placement?.diagnostics();
      if (status?.lastSaveError) throw new Error(status.lastSaveError.message ?? JSON.stringify(status.lastSaveError));
      return status?.sessionActive && status.canSave && status.saveVersion===9 &&
        document.body.dataset.room && !document.querySelector('#game').hidden;
    },null,{polling:100,timeout:20000});
    const restored = await page.evaluate(()=>window.amberPlacement.snapshot());
    assert.equal(restored.core.month,record.game.core.month);
    assert.deepEqual(restored.core.casks,record.game.core.casks);
    stage = 'opening the restored warehouse';
    const continueMap = page.locator('[data-action="map-continue"]');
    if (await continueMap.isVisible()) await continueMap.tap();
    await page.locator('#action-dialog').waitFor({state:'hidden'});
    const warehouse = page.locator("button[data-room=warehouse]:visible");
    if (await warehouse.getAttribute("aria-pressed") !== "true") await warehouse.tap();
    const cask = page.locator(`#cask-rack button[data-cask-id="${target.id}"][data-scene-visible="true"]`);
    await cask.waitFor();
    await page.locator("#room-feedback").waitFor();
    const cue = await page.locator('#room-feedback').textContent();
    assert.match(cue, /まろやかで厚みのある味.*変化/);
    stage = 'opening details for cask '+target.id;
    await cask.tap();
    const details = page.locator('#action-dialog[open][data-kind="inspect"] #selected-cask');
    const flavor = details.locator('#connected-profile .flavor-type strong');
    await flavor.waitFor();
    assert.match(await details.locator('#cask-kind').textContent(),/^たる1(?:\s|$)/);
    assert.equal(await details.locator('#amount').textContent(),target.litres.toFixed(1)+' L');
    assert.equal(await details.locator('#age').textContent(),target.age+'か月');
    assert.equal(await flavor.textContent(),'まろやかで厚みのある味');
    assert.equal(await page.locator('#cask-feedback').isVisible(), Boolean(process.env.AMBER_CASK_BASELINE));
    if (process.env.AMBER_CASK_SCREENSHOT) await page.screenshot({path:process.env.AMBER_CASK_SCREENSHOT});
    assert.deepEqual(errors, []);
  } catch (error) {
    const state = await page?.evaluate(()=>({
      room:document.body.dataset.room,
      dialog:document.querySelector('#action-dialog')?.dataset.kind,
      notice:document.querySelector('#storage-notice')?.textContent,
      casks:window.amberPlacement?.snapshot()?.core.casks.map(({id,age,litres})=>({id,age,litres})),
      ...window.amberPlacement?.diagnostics()
    })).catch(()=>null);
    t.diagnostic(JSON.stringify({stage,state,errors}));
    throw error;
  } finally {
    await browser.close();
  }
});
