// Serve the town root and run node tests/test-town-slope-sign.mjs http://127.0.0.1:8044/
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
    const tap=await page.evaluate(async reduced=>{
        const art=document.getElementById('artwork').contentWindow,id='onsen_slope_map';
        await art.prepareDistrict(id);
        changeScene(id);
        Object.assign(player,{x:184,y:136,dir:'up',isMoving:false});
        draw();
        let now=performance.now();
        const sample=minute=>{
            const canvas=art.picture(id,player,minute,now+=50);
            const d=canvas.getContext('2d');
            const pixel=(x,y)=>Array.from(d.getImageData(x,y,1,1).data).join();
            return {bar:pixel(192,82),red:pixel(192,80),above:pixel(192,81),below:pixel(192,84),post:pixel(172,78)};
        };
        const check=(ok,msg)=>{if(!ok)throw Error(msg)};
        for(const minute of [720,1050,1250]){
            const {bar,red,above,below}=sample(minute);
            check(bar!==red && red===above && red===below,'missing no-entry symbol '+minute);
        }
        const rest=sample(720);
        for(const [x,y] of [[192,82],[178,76],[206,76],[172,66],[212,66]])
            check(art.inspectPainting(x,y)?.kind==='rope','miss '+x+','+y);
        check(art.inspectPainting(192,60)?.kind!=='rope','hit above rope');
        let up=false,down=false;
        for(let i=0;i<54;i++){
            const s=sample(720);
            check(s.post===rest.post,'moving post');
            up ||= s.above===rest.bar;
            down ||= s.below===rest.bar;
            if(i===53)check(s.bar===rest.bar&&s.above===rest.red&&s.below===rest.red,'did not settle');
        }
        check(reduced?!up&&!down:up&&down,'swing does not match motion setting');
        const r=canvas.getBoundingClientRect(),c=getCamera();
        return [r.left+(192-c.cameraX)*r.width/c.viewW,r.top+(82-c.cameraY)*r.height/c.viewH];
    },reduced);
    await page.touchscreen.tap(...tap);
    await page.waitForFunction(()=>!document.getElementById('field-note').hidden,null,{timeout:6000});
    assert.match(await page.locator('#field-note').innerText(),/工事中/);
    assert.deepEqual(errors,[]);
    await page.close();
  }
  console.log('PASS cedar sign, day and night, swing, hit mask and approach to construction notice');
}finally{await browser.close()}
