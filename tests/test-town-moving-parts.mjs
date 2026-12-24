// Serve the town root and run node tests/test-town-moving-parts.mjs http://127.0.0.1:8044/
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {chromium, webkit} = createRequire(import.meta.url)('playwright');
const base = new URL(process.argv[2]);
const browser = process.env.WEBKIT_PATH ? await webkit.launch({executablePath:process.env.WEBKIT_PATH})
    : await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
try {
  for(const reduced of [false,true]){
    const page = await browser.newPage({viewport:reduced?{width:1280,height:800}:{width:390,height:730},
        isMobile:!reduced, hasTouch:true, deviceScaleFactor:reduced?1:3, reducedMotion:reduced?'reduce':'no-preference'});
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.route('**/*', r => new URL(r.request().url()).origin === base.origin ? r.continue() : r.abort());
    await page.goto(new URL('?lang=ja',base).href);
    await page.waitForFunction(() => window.YUMANIWA_ARRIVAL_READY && document.body.dataset.art);
    await page.waitForFunction(()=>!document.querySelector('#town-opening, #speech[data-typing]'));
    if (await page.evaluate(() => isMessageOpen)) await page.locator('#message-window').tap();
    await page.waitForFunction(() => canControlTownPlayer() && playerSprites.stand.right.naturalWidth &&
        ['up','down','left','right'].every(dir=>townMotionCells(dir,0)));
    await page.evaluate(async reduced=>{
        const art=document.getElementById('artwork').contentWindow;
        const hall='leisure_center_map',alley='tomogushi_alley_map',plaza='station_plaza';
        await Promise.all([hall,alley,plaza].map(id=>art.prepareDistrict(id)));
        const check=(ok,msg)=>{if(!ok)throw Error(msg)};
        const enter=id=>{
            changeScene(id);
            Object.assign(player,{x:-96,y:-96,dir:'up',isMoving:false});
            draw();
            townStillness.reset();
        };
        enter(hall);
        let now=performance.now(),draws=[],snow=[];
        const ctx=art.picture(hall,player,720,now).getContext('2d');
        const nativeDraw=ctx.drawImage,fill=ctx.fillRect;
        // Observe native sprite strips as well as the final composited pixels.
        ctx.drawImage=function(src,...args){
            if(args.length===8)draws.push([src,...args]);
            return nativeDraw.call(this,src,...args);
        };
        ctx.fillRect=function(...args){
            if(this.fillStyle==='#fff7cd')snow.push(args);
            return fill.apply(this,args);
        };
        function step(minute,dt=40){
            draws=[];snow=[];
            art.picture(currentScene,player,minute,now+=dt);
        }
        const pixel=(x,y)=>ctx.getImageData(x,y,1,1).data;
        const pixels=(...area)=>new Uint32Array(ctx.getImageData(...area).data.buffer);
        const same=(a,b)=>a.every((v,i)=>v===b[i]);
        const near=(a,b)=>a.every((v,i)=>Math.abs(v-b[i])<6);
        try {
            for(const [m,hx,hy,mx,my] of [[0,0,-2,0,-3],[180,2,0,0,-3],[375,0,2,3,0],[540,-2,0,0,-3],[720,0,-2,0,-3]]){
                step(m);
                const face=pixel(68,121);
                check(face[0]>135 && near(face,pixel(67,123)),'baked clock hand '+m);
                check(near(pixel(66,124),pixel(66+hx,124+hy)),'short hand '+m);
                check(pixel(66+mx,124+my)[0]<160,'long hand '+m);
            }
            for(const time of [720,1260]){
                const seen=new Set();
                let last=null,high=0,flakes=0,rotation=0;
                check(art.inspectPainting(40,225)?.kind==='coffee','grip tap');
                art.wakeDisplay('shelf');art.wakeDisplay('calendar');
                for(let n=0;n<95;n++){
                    if(n===8||n===16)art.wakeDisplay('coffee');
                    step(time,32);
                    const grips=draws.filter(([s,x,y])=>s.width===64&&x===6&&y===20);
                    check(grips.length===1,'draw one crank');
                    const [src,,,width,,x,y]=grips[0];
                    const rest=width===8;
                    check(!reduced||rest,'grinder moves with reduced motion');
                    if(last)check(Math.hypot(last[0]-x,last[1]-y)<3.5,'crank jumped');
                    // Positive cross product is clockwise on a screen (y grows down).
                    if(last)rotation+=(last[0]-45)*(y-224)-(last[1]-224)*(x-45);
                    last=[x,y];seen.add(x+','+y);
                    if(!rest&&y===221&&x===45){
                        check(art.inspectPainting(47,223)?.kind==='coffee','tap at far arc');
                    }
                    if(x>46){
                        check(pixel(39,225)[0]>120,'old handle still visible');
                        const grip=src.getContext('2d').getImageData(7,22,1,1).data;
                        check(near(pixel(x+1,y+2),grip),'missing grip');
                    }
                    const book=draws.find(([s,x,y])=>s.width===84&&x===31&&y===56);
                    check(!book||(book[6]>=49&&book[6]<56),'book bounds');
                    if(book)high=Math.max(high,56-book[6]);
                    for(const [x,y] of snow){
                        check(x>=301&&x<=331&&y>=244&&y<=258,'snow on frame');
                        flakes++;
                    }
                }
                check(reduced?seen.size===1:seen.size>=18,'rotation coverage '+seen.size);
                check(reduced?rotation===0:rotation>0,'clockwise crank');
                check(high===(reduced?0:7),'book travel '+high);
                check(reduced?!flakes:flakes>0,'snow setting');
            }
            // Wait out the last manual run. Step zero also looks like rest
            // once per turn, so require a full second of stillness on BOTH
            // sides of an unattended run (one turn takes 825 ms).
            for(let n=0;n<70;n++)step(720,50);
            let still=0,ready=false,started=-1,settled=false;
            for(let n=0;n<400;n++){
                step(720,50);
                const strip=draws.find(([s,x,y])=>s.width===64&&x===6&&y===20);
                const resting=strip[3]===8;
                check(!reduced||resting,'automatic motion with reduced setting');
                if(!resting){
                    if(ready&&started<0)started=n;
                    still=0;
                    continue;
                }
                if(++still<20)continue;
                if(started<0){ready=true;continue}
                const duration=(n-still+1-started)*50;
                check(duration>=3150&&duration<=3400,'automatic duration '+duration);
                settled=true;
                break;
            }
            check(reduced?still===400:settled,'automatic cycle must come to rest');
            enter(alley);
            for(const time of [720,1260]){
                // The cafe facade remains a launch target. Only its exposed
                // lattice slides. The sidelight, posts and shop window stay put.
                step(time);
                const lattice=()=>pixels(103,104,12,17);
                const closed=lattice(),windowPane=pixels(127,92,26,18);
                for(const [x,y,door] of [[107,72],[142,103],[106,98],[109,111,true]]){
                    check(art.inspectPainting(x,y)?.kind==='cafe','cafe tap '+x+','+y);
                    const slide=door&&!reduced;
                    for(let n=1;n<=40;n++){
                        if(n===12&&slide){
                            art.inspectPainting(109,111);
                            art.inspectPainting(107,72);
                            art.inspectPainting(106,98);
                        }
                        step(time);
                        check(same(windowPane,pixels(127,92,26,18)),'window flashed on cafe tap');
                        const frame=lattice();
                        if(!slide||n===40)check(same(frame,closed),'lattice moved or failed to shut');
                        if(slide&&n===19){
                            check(!same(frame,closed),'door stuck');
                            check(frame.every((v,i)=>i%12>=7||v===closed[i+5]),'lattice lost its slats');
                        }
                    }
                }
                const shops=[['curry',-1,38,16,52],['cafe',82,38,15,53],
                    ['grill',246,37,17,55],['cola',166,38,17,52]];
                for(const [kind,x,y] of shops){
                    check(art.inspectPainting(x+24,y+60)?.kind===kind,'tap '+kind);
                }
                const shifts=shops.map(()=>new Set());
                for(let n=0;n<38;n++){
                    step(time);
                    shops.forEach(([kind,x,y,u,v],i)=>{
                        const pieces=draws.filter(([s,sx,sy,,,dx])=>s.width===96&&
                            Math.abs(dx-x-sx)<=1&&sy>=v&&sy<=65);
                        const seam=pieces.find(c=>c[2]===v);
                        check(seam&&seam[5]===x+u&&seam[6]===y+v,'seam '+kind);
                        const body=pieces.find(c=>c[2]===v+2);
                        check(body&&body[3]>=20,'split motif '+kind);
                        const dx=body[5]-x-u;
                        shifts[i].add(dx);
                        for(const piece of pieces)if(piece!==seam)
                            check(piece[5]-x-piece[1]===dx,'torn hem '+kind);
                        // Door light must stay behind the cafe curtain.
                        if(kind==='cafe'){
                            const source=body[0].getContext('2d');
                            for(let j=55;j<65;j++)for(let k=24;k<=32;k++){
                                check(near(pixel(x+k+dx,y+j),source.getImageData(k,j,1,1).data),'light through fabric');
                            }
                        }
                    });
                }
                shifts.forEach(s=>check(reduced?s.size===1&&s.has(0):s.size>1,'sway '+[...s]));
            }
            enter(plaza);
            for(const time of [720,1260]){
                step(time);
                // Both bench orientations retain their hit area and spoken cue.
                for(const [x,y,h] of [[276,109,21],[293,213,16]]){
                    const wood=pixels(x,y,38,h);
                    const hit=art.inspectPainting(x+18,y+5);
                    check(hit?.kind==='bench'&&hit.label,'bench hit '+y);
                    for(let n=0;n<40;n++){
                        step(time);
                        check(same(wood,pixels(x,y,38,h)),'empty bench shifted '+y);
                    }
                }
            }
        }finally{ctx.drawImage=nativeDraw;ctx.fillRect=fill}
    },reduced);
    assert.deepEqual(errors,[]);
    await page.close();
  }
  console.log('PASS single mill handle, clock hands, snow, book and four curtains, day/night and reduced motion');
  console.log('PASS cafe door, repeat taps, steady windows and both station benches');
}finally{await browser.close()}
