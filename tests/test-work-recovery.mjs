// node tests/test-work-recovery.mjs http://127.0.0.1:8000/
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {chromium} = createRequire(import.meta.url)('playwright');
const base = new URL(process.argv[2]);
assert(['localhost','127.0.0.1','[::1]'].includes(base.hostname));
const scripts = {
    orbit:'sketch.js', 'coffee-factory':'sketch.js', dotweather:'sketch.js',
    'diorama-calendar':'sketch.js', 'rojiura-masala':'sketch.js', 'yakitori-wars':'main.js',
    steamclock:'sketch.js', 'junkissa-dive':'sketch.js', 'midnight-cola':'sketch.js',
    pumpoko:'app.js', ambertime:'v69/game.js'
};
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
async function check(id,file) {
    const page = await browser.newPage({viewport:{width:390,height:844},hasTouch:true,
        isMobile:true,serviceWorkers:'block',locale:'ja-JP'});
    page.setDefaultTimeout(20000);
    let blocked = false;
    try {
        await page.route('**/*',route=>{
            const url = new URL(route.request().url());
            if (url.origin !== base.origin) return route.abort();
            if (blocked || !url.pathname.endsWith('/works/'+id+'/'+file)) return route.continue();
            blocked = true;
            if (file !== 'index.html') return route.abort();
            return route.fulfill({status:404,contentType:'text/html',body:'<h1>Unavailable</h1>'});
        });
        const counts = () => page.evaluate(id=>[window.displayedWork,
            YumaniwaMemory.getState().works[id]?.opened || 0],id);
        await page.goto(new URL('?work='+id,base).href,{waitUntil:'domcontentloaded'});
        const retry = page.locator('#work-player.tw-pending #tw-retry');
        await retry.waitFor();
        assert(blocked);
        assert.deepEqual(await counts(),[null,0]);
        assert(await page.locator('#tw-close').isVisible());
        await retry.tap();
        await page.locator('#work-player.tw-ready').waitFor();
        assert.deepEqual(await counts(),[id,1]);
        assert.equal(await retry.count(),0);
        console.log('PASS',id,file);
    } finally {
        await page.close();
    }
}
try {
    const ids = [...Object.keys(scripts),'oden','by-the-way'];
    const cases = [...Object.entries(scripts),...ids.map(id=>[id,'index.html'])];
    const errors = [];
    await Promise.all(Array.from({length:3},async()=>{
        while (cases.length) {
            const args = cases.shift();
            try { await check(...args); }
            catch (e) { console.error('FAIL',...args,e.message.slice(0,300)); errors.push(e); }
        }
    }));
    if (errors.length) throw new AggregateError(errors);
} finally {
    await browser.close();
}
