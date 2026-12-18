// Serve the town root and run node tests/test-town-station-clock.mjs http://127.0.0.1:8044/
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {chromium, webkit} = createRequire(import.meta.url)('playwright');
const base = new URL(process.argv[2]);
const browser = process.env.WEBKIT_PATH ? await webkit.launch({executablePath:process.env.WEBKIT_PATH})
    : await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
try {
    const page = await browser.newPage({timezoneId:"Asia/Tokyo",viewport:{width:390,height:730}, isMobile:true,
        hasTouch:true, deviceScaleFactor:3, reducedMotion:'reduce'});
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.route('**/*', r => new URL(r.request().url()).origin === base.origin ? r.continue() : r.abort());
    await page.goto(new URL('?lang=ja',base).href);
    await page.waitForFunction(() => window.YUMANIWA_ARRIVAL_READY && document.body.dataset.art);
    if (await page.evaluate(() => isMessageOpen)) await page.locator('#message-window').tap();
    await page.waitForFunction(() => canControlTownPlayer() && playerSprites.stand.right.naturalWidth &&
        ['up','down','left','right'].every(dir=>townMotionCells(dir,0)));
    // Exercise the actual town draw across a local day boundary. Tokyo is
    // deliberately different from UTC, including the calendar day at midnight.
    for(const [instant,minute] of [
        ['2026-12-15T14:59:00Z',1439],['2026-12-15T15:00:00Z',0],
        ['2026-12-15T18:00:00Z',180],['2026-12-16T00:30:00Z',570],
        ['2026-12-16T03:15:00Z',735]
    ]){
        await page.clock.setFixedTime(new Date(instant));
        const value=await page.evaluate(()=>{
            const art=document.getElementById('artwork').contentWindow;
            const original=art.picture;
            let sampled;
            art.picture=function(...args){
                sampled=args[2];
                return original(...args);
            };
            try{ draw(); }finally{art.picture=original}
            return sampled;
        });
        assert.equal(value,minute,instant);
    }
    await page.evaluate(()=>{
        const art=document.getElementById('artwork').contentWindow;
        const check=(ok,label)=>{if(!ok)throw Error(label)};
        // Centre (91,308), radii 4 and 2.7. The short hand advances between hours.
        for(const [t,hx,hy,mx,my] of [
            [0,0,-3,0,-4],[180,3,0,0,-4],[375,0,3,4,0],
            [570,-3,-1,0,4],[720,0,-3,0,-4],[1080,0,3,0,-4],
            [1425,0,-3,-4,0]
        ]){
            const img=art.picture('station_plaza',player,t,performance.now());
            const data=new Uint32Array(img.getContext('2d').getImageData(86,303,11,11).data.buffer);
            const at=(x,y)=>data[(y+5)*11+x+5], enamel=at(3,3),hub=at(0,0);
            check(hub!==enamel && at(hx,hy)===hub,'hour '+t);
            check(at(mx,my)!==enamel && at(mx,my)!==hub,'minute '+t);
            for(const [x,y] of [[-2,-2],[2,-2],[3,-3]])check(at(x,y)===enamel,'old hand '+t);
            for(const [x,y] of [[0,5],[0,-5],[-5,0],[5,0]])check(at(x,y)!==enamel,'tick '+t);
        }
    });
    console.log('PASS device-local minute, station face and hands by day and night');
    // The station origin is (28,256). Compare the actual lit leaves, including
    // the hinge and the path of the handle, rather than just the tap result.
    for(const reduced of [true,false]){
        if(!reduced){
            await page.emulateMedia({reducedMotion:'no-preference'});
            await page.reload();
            await page.waitForFunction(()=>window.YUMANIWA_ARRIVAL_READY && document.body.dataset.art);
        }
        await page.evaluate(reduced=>{
            const art=document.getElementById('artwork').contentWindow;
            const check=(ok,msg)=>{if(!ok)throw Error(msg)};
            let now=performance.now();
            const tap=(x,y)=>check(art.inspectPainting(x,y)?.kind==='station','station hit');
            const same=(a,b)=>a.every((v,i)=>v===b[i]);
            for(const t of [720,1260]){
                function step(n){
                    let img;
                    for(let i=0;i<n;i++)img=art.picture('station_plaza',player,t,now+=40);
                    return new Uint32Array(img.getContext('2d').getImageData(77,335,29,29).data.buffer);
                }
                const closed=step(1);
                for(const [x,y] of [[91,308],[91,286],[55,345]]){
                    tap(x,y);
                    check(same(step(12),closed),'clock, roof or window moved the doors');
                    step(28);
                }
                for(const side of [-1,1]){
                    tap(91+side*3,351);
                    const opening=step(6);
                    tap(91-side*3,351);
                    const peak=step(8),closing=step(14);
                    for(const frame of [opening,peak,closing]){
                        check(frame.every((c,i)=>c===closed[i]||
                            (!reduced&&(i%29-14)*side>=0&&Math.abs(i%29-14)<14)),
                            'movement outside pressed leaf or with reduced motion');
                    }
                    if(!reduced){
                        const handle=closed[16*29+14+side*3];
                        check(peak[12*29+14+side*9]===handle,'handle did not move inward');
                        check(!same(peak,opening)&&!same(peak,closing),'no intermediate swing');
                    }
                    check(same(step(12),closed),'door did not return to its original pixels');
                }
            }
        },reduced);
    }
    console.log('PASS station door taps, hinges, repeat taps, return and reduced motion');
    assert.deepEqual(errors,[]);
}finally{await browser.close()}
