import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const origin = 'https://sukimastock.github.io/yumaniwa-town-staging/works/ambertime/';
const root = new URL('../', import.meta.url);
const mime = {html:'text/html', js:'text/javascript', mjs:'text/javascript', png:'image/png', ttf:'font/ttf', wav:'audio/wav'};

test('warehouse keeps the recent flavor cue while cask detail displays the flavor once', {
  skip: !process.env.AMBER_BROWSER_MODULE, timeout: 90000
}, async () => {
  const {chromium} = await import(process.env.AMBER_BROWSER_MODULE);
  const browser = await chromium.launch({executablePath: process.env.AMBER_BROWSER_EXECUTABLE});
  try {
    const page = await browser.newPage({viewport:{width:390,height:680}, isMobile:true, hasTouch:true});
    page.setDefaultTimeout(6000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/*', async route => {
      const url = route.request().url();
      if (!url.startsWith(origin)) return route.abort();
      const path = url.slice(origin.length).split('?')[0] || 'index.html';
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
    await page.goto(origin + '?debug=1&preview=1&local-start=national-successor');
    await page.waitForFunction(() => window.amberPlacement?.snapshot()?.core.casks.length);
    const continueMap = page.locator('[data-action="map-continue"]');
    if (await continueMap.isVisible()) await continueMap.tap();
    const warehouse = page.locator("button[data-room=warehouse]:visible");
    if (await warehouse.getAttribute("aria-pressed") !== "true") await warehouse.tap();
    await page.locator("#room-feedback").waitFor();
    const cue = await page.locator('#room-feedback').textContent();
    assert.match(cue, /まろやかで厚みのある味.*変化/);
    await page.locator("button[data-cask-id]:visible").first().tap();
    await page.locator("#connected-profile .flavor-type strong").waitFor();
    assert.equal(await page.locator('#connected-profile .flavor-type strong').textContent(), 'まろやかで厚みのある味');
    assert.equal(await page.locator('#cask-feedback').isVisible(), Boolean(process.env.AMBER_CASK_BASELINE));
    if (process.env.AMBER_CASK_SCREENSHOT) await page.screenshot({path:process.env.AMBER_CASK_SCREENSHOT});
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});
