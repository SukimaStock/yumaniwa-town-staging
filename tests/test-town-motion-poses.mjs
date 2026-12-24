// Serve the town root and run node tests/test-town-motion-poses.mjs http://127.0.0.1:8044/
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {chromium, webkit} = createRequire(import.meta.url)('playwright');
const base = new URL(process.argv[2]);
const browser = process.env.WEBKIT_PATH ? await webkit.launch({executablePath:process.env.WEBKIT_PATH})
    : await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
try {
    const page = await browser.newPage({viewport:{width:390,height:730}, isMobile:true,
        hasTouch:true, deviceScaleFactor:3, reducedMotion:'no-preference'});
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.route('**/*', r => new URL(r.request().url()).origin === base.origin ? r.continue() : r.abort());
    await page.goto(new URL('?lang=ja',base).href);
    await page.waitForFunction(() => window.YUMANIWA_ARRIVAL_READY && document.body.dataset.art && !document.querySelector('#town-opening'));
    await page.waitForFunction(()=>!document.querySelector('#town-opening, #speech[data-typing]'));
    if (await page.evaluate(() => isMessageOpen)) await page.locator('#message-window').tap();
    await page.waitForFunction(() => canControlTownPlayer() && playerSprites.stand.right.naturalWidth &&
        ['up','down','left','right'].every(dir=>townMotionCells(dir,0)));
    await page.evaluate(() => {
        const ctx = document.createElement('canvas').getContext('2d',{willReadFrequently:true});
        ctx.canvas.width=ctx.canvas.height=32;
        const check = (ok,label) => { if (!ok) throw Error(label); };
        // Probe the actual native cells before scene occlusion. Keep subpixel filtering out.
        function sample(draw) {
            ctx.clearRect(0,0,32,32);
            ctx.save();
            ctx.translate(8-player.x,16-player.y);
            const drawn=draw(ctx);
            ctx.restore();
            check(drawn,'missing pose');
            return new Uint32Array(ctx.getImageData(0,0,32,32).data.buffer);
        }
        const items=['oden','midnight-cola','junkissa-dive','yakitori-wars','newspaper'];
        const match=(a,b)=>a.every((v,i)=>v===b[i]);
        for (const sign of [-1,1]) {
            const x=331-sign*30;
            Object.assign(player,{x:x-8,y:144,isMoving:false});
            function pose(kind,id,time) {
                const stop={canReact:true,hand:id?{id}:null,
                    age:k=>k==='scenery'?1:k==='basin'&&kind==='basin'?time:0,
                    greeting:kind==='ghost'?{known:true,t:time}:null};
                return sample(d=>townPauses.draw(d,stop,{kind,time,pool:x+sign*22,y:160},false));
            }
            const stand=pose('mist',null,1.5);
            for (const id of [null,...items]) {
                const label=String(id)+' '+sign;
                const look=pose('mist',id,2.1);
                // A one-pixel lift retains the haircut and shoes. An 'up' walk cell does not.
                check(match(look.slice(0,11*32),stand.slice(32,12*32)),'mist head '+label);
                check(match(look.slice(27*32),stand.slice(27*32)),'mist feet '+label);
                if (!id) continue;
                for (const kind of sign===1?['ghost','basin']:['ghost']) {
                    const nod=pose(kind,id,3);
                    // The head dips one pixel. Preserve the jaw outline above each held object.
                    for(let y=17;y<=19;y++)for(let u=10;u<=21;u++){
                        const i=y*32+u;
                        if(stand[i-32])check(nod[i]===stand[i-32],kind+' jaw '+label);
                    }
                    check(!match(nod,pose(kind,id,2.1)),kind+' did not move '+label);
                }
            }
        }
        // Both sides of the bridge. Each knee bend keeps the soles, lowers
        // the head in whole pixels and unwinds in the reverse order.
        const original=window.townStillness;
        try {
            for(const dir of ['up','down'])for(const id of [null,...items]){
                const hand=id?{id}:null;
                window.townStillness={hand};
                const base=playerSprites.stand[dir];
                const lit=window.YUMANIWA_TOWN_LIGHTING?.image(currentScene,base,'@player')||base;
                const stand=sample(d=>{d.drawImage(lit,player.x-8,player.y-16);return true});
                const draw=t=>sample(d=>snackArt.watch(d,'fish',t,dir));
                const skewer=id==='oden' || id==='yakitori-wars';
                const held=skewer && sample(d=>{
                    d.drawImage(snackArt.held(lit,dir,hand),player.x-8,player.y-16);
                    return true;
                });
                for(const [t,dip,grip] of [[1.2,1,1],[1.4,3,2],[2,5,3]]){
                    const frame=draw(t),label=dir+' '+id+' '+dip;
                    check(match(frame,draw(1.15+5.38-t)),'return '+label);
                    check(match(frame.slice(29*32),stand.slice(29*32)),'soles '+label);
                    // The skewer follows the hand, not the head. Preserve every
                    // head pixel, including transparency outside the moving tip.
                    const head=frame.slice(dip*32,(dip+12)*32);
                    check(head.every((pixel,i)=>{
                        const x=i%32, handIndex=i+(dip-grip)*32;
                        const tip=skewer && (dir==='up'?x>=24 && x<29:x>=4 && x<9);
                        const carried=tip && held[handIndex]!==stand[handIndex] && held[handIndex];
                        return pixel===(stand[i] || carried || 0);
                    }),'head '+label);
                    if(hand){
                        window.townStillness={hand:null};
                        check(!match(frame,draw(t)),'missing carry '+label);
                        window.townStillness={hand};
                    }
                }
            }
        } finally {window.townStillness=original}
        // One instant inside each of the ten authored stages for all five dishes.
        const times={
            oden:[.19,.51,1.25,1.98,2.37,2.77,3.16,3.87,4.45,4.85],
            'midnight-cola':[.19,.51,1.2,1.9,2.48,3.05,3.38,3.95,4.45,4.85],
            'junkissa-dive':[.19,.53,1.37,2.19,2.72,3.23,3.74,4.35,4.73,5.04],
            'yakitori-wars':[.19,.53,1.2,1.83,2.23,2.64,3.09,3.79,4.29,4.67],
            'rojiura-masala':[.19,.56,1.21,1.87,2.35,2.85,3.3,3.92,4.44,4.84]
        };
        for(const [id,stages] of Object.entries(times)){
            const draw=(left,t)=>sample(d=>snackArt.show(d,{id,left,age:2.08+t}));
            const rest=draw(false,stages[0]);
            for(const [n,time] of stages.entries()){
                const right=draw(false,time),left=draw(true,time);
                check(right.every((v,i)=>v===left[i^31]),id+' mirror '+n);
                check(match(rest.slice(26*32),right.slice(26*32)),id+' shoes '+n);
                check(match(right,rest)===(n===0||n===9),id+' stage '+n);
                const reach=id==='midnight-cola' && n===4 ? 29 : 28;
                check(right.every((v,i)=>!v||i%32<=reach),id+' reach '+n);
            }
        }
    });
    assert.deepEqual(errors,[]);
    console.log('PASS bridge poses, mist profiles, carried bows and ten tasting stages on both sides');
} finally { await browser.close(); }
