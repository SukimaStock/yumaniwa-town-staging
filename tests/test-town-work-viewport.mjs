// node tests/test-town-work-viewport.mjs http://127.0.0.1:8000/yumaniwa-town-staging/
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const base = new URL(process.argv[2]);
assert(['localhost', '127.0.0.1', '[::1]'].includes(base.hostname));
assert(base.pathname.endsWith('/yumaniwa-town-staging/'));
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
const page = await browser.newPage({
    viewport:{width:390,height:844}, hasTouch:true, isMobile:true, locale:'ja-JP', deviceScaleFactor:2
});
const errors = [];
page.on('pageerror', e=>errors.push(e.message));
page.setDefaultTimeout(15000);
await page.route('**/*', r=>new URL(r.request().url()).origin===base.origin ? r.continue() : r.abort());
const cdp = await page.context().newCDPSession(page);
const frame = page.locator('#work-player-frame');
async function visit(id) {
    await page.goto(new URL('?work='+id,base).href, {waitUntil:'domcontentloaded'});
    await page.locator('#work-player[data-window="'+id+'"].tw-ready').waitFor();
    await page.locator('.tw-preview').waitFor({state:'detached'});
    return (await frame.elementHandle()).contentFrame();
}
async function rotate(width, height) {
    await page.setViewportSize({width,height});
    await page.waitForFunction(([w,h])=>{
        const child = document.querySelector('#work-player-frame').contentWindow;
        return child.innerWidth===w && child.innerHeight===h;
    }, [width,height]);
}
async function checkSurface() {
    await page.waitForFunction(()=>{
        const doc = document.querySelector('#work-player-frame').contentDocument;
        return getComputedStyle(document.querySelector('#work-player-content')).backgroundColor ===
            getComputedStyle(doc.body).backgroundColor;
    });
}
try {
    await cdp.send('Emulation.setSafeAreaInsetsOverride',{insets:{top:47,bottom:34}});
    const oden = await visit('oden');
    assert.deepEqual(await frame.boundingBox(),{x:0,y:47,width:390,height:763});
    await checkSurface();
    await cdp.send('Emulation.setSafeAreaInsetsOverride',{insets:{}});
    for (const [w,h] of [[320,460],[844,390]]) {
        await rotate(w,h);
        await oden.waitForFunction(()=>{
            const range = document.createRange();
            range.selectNodeContents(document.querySelector('#titleLogo'));
            return [range,document.querySelector('#startGame'),document.querySelector('#titleHowTo')].every(el=>{
                const r = el.getBoundingClientRect();
                return r.width>0 && r.left>=0 && r.top>=0 && r.right<=innerWidth && r.bottom<=innerHeight;
            });
        });
    }
    await oden.locator('#startGame').tap();
    await oden.locator('#app.ready').waitFor();
    await checkSurface();
    const board = await oden.locator('#board').boundingBox();
    assert(board.height>0 && Math.abs(board.width-board.height*4/7)<1);
    assert(board.y>=0 && board.y+board.height<=390);
    console.log('PASS safe area, ODEN title ink, actions and board');

    const grill = await visit('yakitori-wars');
    const {x,y} = await grill.evaluate(()=>{
        const {btnPvp} = getTitleLayout(), s = LAYOUT.SCALE;
        if (btnPvp.y+btnPvp.h>LAYOUT.CANVAS_HEIGHT || btnPvp.h*s<43.99) throw Error('PVP button clipped');
        return {x:(btnPvp.x+btnPvp.w/2)*s, y:(btnPvp.y+btnPvp.h/2)*s};
    });
    await page.touchscreen.tap(x,y);
    await grill.waitForFunction(()=>state.screen==='game' && state.gameMode==='pvp');
    await page.locator('#tw-pause').tap();
    await page.locator('#tw-resume').waitFor();
    await rotate(390,844);
    assert(await grill.evaluate(()=>{
        const canvas = document.querySelector('#game');
        return townWindowAdapter.state()==='pause' &&
            canvas.getContext('2d').getImageData(canvas.width/2,canvas.height/2,1,1).data[3]>0;
    }), 'paused board stays visible after rotation');
    await page.locator('#tw-resume').tap();
    await grill.waitForFunction(()=>townWindowAdapter.state()==='play' && LAYOUT.CANVAS_HEIGHT===844);
    console.log('PASS landscape PVP, frozen frame and resume');

    const cola = await visit('midnight-cola');
    for (const [w,h] of [[390,844],[430,932],[844,390]]) {
        await rotate(w,h);
        const r = await cola.locator('#screen').boundingBox();
        assert(Math.abs(r.width-r.height*9/16)<1);
        assert(r.x>=0 && r.y>=0 && r.x+r.width<=w+1 && r.y+r.height<=h+1);
        if (w<h) assert(Math.abs(w-r.width)<1, 'no 360px cap');
    }
    console.log('PASS cola fits the screen at its own aspect ratio');

    await page.setViewportSize({width:390,height:844});
    const calendar = await visit('diorama-calendar');
    const paper = await calendar.locator('#gameCanvas').evaluate(c=>{
        const ctx = c.getContext('2d');
        return [1,c.height-2].map(y=>Array.from(ctx.getImageData(2,y,1,1).data));
    });
    for (const pixel of paper) assert.deepEqual(pixel,[247,245,239,255]);
    console.log('PASS calendar paper reaches both ends of the canvas');

    await page.setViewportSize({width:844,height:390});
    await cdp.send('Emulation.setSafeAreaInsetsOverride',{insets:{left:47,right:47,bottom:21}});
    const weather = await visit('dotweather');
    assert.deepEqual(await frame.boundingBox(),{x:47,y:0,width:750,height:369});
    await page.waitForFunction(()=>getComputedStyle(document.querySelector('#work-player-content'))
        .backgroundImage.includes('linear-gradient'));
    // Check the two fractional joins against their immediate neighbours.
    // Isolated stars and cloud edges should not count as a vertical stripe.
    const stripes = await weather.evaluate(()=>{
        const canvas = document.querySelector('#gameCanvas'), ctx = canvas.getContext('2d');
        const x = SSE.viewport.offsetX * canvas.width / innerWidth;
        return [x,canvas.width-x].map(join=>{
            const pixels = ctx.getImageData(Math.floor(join)-3,80,7,40).data;
            let dark = 0;
            for (let y=0; y<40; y++) {
                const blue = i=>pixels[(y*7+i)*4+2];
                if (Math.min(blue(2),blue(3),blue(4))+20<Math.min(blue(0),blue(6))) dark++;
            }
            return dark;
        });
    });
    assert(stripes.every(n=>n<20), 'sky should be continuous across both joins');
    assert.deepEqual(errors,[]);
    console.log('PASS landscape sky, side insets and both scenery joins');
} finally {
    await browser.close();
}
