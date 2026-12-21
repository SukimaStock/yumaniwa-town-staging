// node tests/test-language-history.mjs http://127.0.0.1:8000/
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {chromium} = createRequire(import.meta.url)('playwright');
const base = new URL(process.argv[2]);
assert(['localhost','127.0.0.1','[::1]'].includes(base.hostname));
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH});

async function check(lang) {
    const other = lang === 'ja' ? 'en' : 'ja';
    const key = 'yumaniwa:language:' + base.pathname;
    const page = await browser.newPage({viewport:{width:390,height:844}, isMobile:true,
        hasTouch:true, locale:other, serviceWorkers:'block', reducedMotion:'reduce'});
    page.setDefaultTimeout(15000);
    await page.route('**/*', r => new URL(r.request().url()).origin === base.origin ? r.continue() : r.abort());
    const read = () => page.evaluate(k=>[document.documentElement.lang, TownLanguage.current(),
        new URL(location.href).searchParams.get('lang'), localStorage.getItem(k)],key);
    const ready = async id => {
        await page.locator('#work-player.tw-ready[data-window="'+id+'"]').waitFor();
        await page.waitForFunction(()=>!document.querySelector('.tw-preview') && !document.getElementById('work-player').inert);
    };
    const close = async () => {
        await page.touchscreen.tap(195,5);
        await page.locator('#tw-close').tap();
        await page.waitForFunction(()=>!isWorkPlayerOpen && canControlTownPlayer());
    };
    try {
        const id = 'coffee-factory';
        await page.goto(new URL('?work='+id+'&lang='+lang+'#edge',base).href,{waitUntil:'commit'});
        await ready(id);
        assert.deepEqual(await read(),[lang,lang,lang,null]);
        await close();
        await page.locator('#interaction-hint.visible').tap();
        await ready(id);
        await close();
        await page.locator('#town-language button.active').tap();
        await page.locator('#town-language [data-key="'+other+'"]').tap();
        await page.goForward({waitUntil:'commit'});
        await ready(id);
        assert.deepEqual(await read(),[other,other,other,other]);
        assert.equal(new URL(page.url()).hash,'#edge');
        await page.reload({waitUntil:'commit'});
        await ready(id);
        assert.deepEqual(await read(),[other,other,other,other]);
        await close();

        // An incoming result link is temporary, even with an opposite saved language.
        const intro = (lang === 'en' ? 'en/' : '')+'w/oden/?open=1&work=wrong&lang='+other+'&extra=discard';
        await page.goto(new URL(intro,base).href,{waitUntil:'commit'});
        await ready('oden');
        assert.deepEqual([...new URL(page.url()).searchParams].sort(),[['lang',lang],['work','oden']]);
        assert.deepEqual(await read(),[lang,lang,lang,other]);
        await close();
        assert.deepEqual(await read(),[lang,lang,lang,other]);
        console.log('PASS',lang,'history, reload, shared result and saved preference');
    } finally { await page.close(); }
}
try {
    await check('ja');
    await check('en');
} finally { await browser.close(); }
