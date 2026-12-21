// node tests/test-patavision-visits.mjs http://127.0.0.1:8000/
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright');
const base=new URL(process.argv[2]);
assert(['localhost','127.0.0.1','[::1]'].includes(base.hostname));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
async function run(lang) {
    const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,
        locale:lang,serviceWorkers:'block',reducedMotion:'reduce'});
    page.setDefaultTimeout(15000);
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('dialog',d=>d.accept());
    let failed=false;
    await page.route('**/*',r=>{
        const url=new URL(r.request().url());
        if(url.origin!==base.origin)return r.abort();
        if(!failed&&url.pathname.endsWith('/works/oden/index.html')){
            failed=true;
            return r.fulfill({status:404,contentType:'text/html',body:'<h1>404</h1>'});
        }
        return r.continue();
    });
    await page.goto(new URL('?place=leisure_catalog&lang='+lang,base).href);
    const screen=page.locator('dialog[data-patavision] iframe:visible');
    const f=await (await screen.elementHandle()).contentFrame();
    const counts=()=>page.evaluate(()=>Object.fromEntries(Object.entries(YumaniwaMemory.getState().works).map(([id,w])=>[id,w.opened])));
    const card=n=>f.waitForFunction(n=>!playing&&!opening&&location.hash==='#terminal'&&
        parseInt(document.querySelector('#selected').textContent)===n&&!document.querySelector('#go').disabled,n);
    const expected={};
    await card(1);
    await f.locator('#memo').tap();
    await f.locator('#memo[aria-expanded=true]').waitFor();
    assert.match(await f.locator('#tubeText').textContent(),lang==='en'?/Turn dial/:/ダイヤル/);
    await f.locator('#memo').tap();
    await f.locator('#memo[aria-expanded=false]').waitFor();
    for(let n=1;n<=15;n++){
        if(n>1)await f.locator('#dial').press('ArrowRight');
        await card(n);
        const item=await f.evaluate(i=>({
            id:data.dest[i].split('/').at(-2), text:document.querySelector('#tubeText').textContent,
            line:english?enArt.entries[i].slice(1).join(' '):data.guide[i].guideLine
        }),n-1);
        assert(item.text.includes(item.line),item.text);
        assert.deepEqual(await counts(),expected);
        if(n>13||lang==='en')continue;
        if(n===1){
            await f.locator('#go').tap();
            await card(1);
            assert(failed);
            assert.deepEqual(await counts(),{});
        }
        await f.locator('#go').tap();
        await f.locator('#player.live').waitFor();
        expected[item.id]=1;
        assert.deepEqual(await counts(),expected);
        await f.locator('#exit').press('Enter');
        await card(n);
    }
    await f.locator('#exit').press('Enter');
    await page.waitForFunction(()=>currentScene==='leisure_center_map'&&canControlTownPlayer());
    if(lang==='ja'){
        assert.equal(Object.keys(expected).length,13);
        assert(await page.evaluate(()=>townPixel.touchesDetail(298,317,1,1)&&!checkCollision(player.x,player.y)));
        for(const [id,x,y] of [['by-the-way',299,317],['pumpoko',137,268],['orbit',255,82]]){
            if(id==='pumpoko')await page.evaluate(()=>changeScene('recreation_road_map'));
            await page.waitForFunction(()=>canControlTownPlayer()&&pixelDistrictReady(currentScene));
            await page.evaluate(([x,y])=>{
                Object.assign(player,{x:x===299?237:184,y:x===299?278:y-16,isMoving:false});
                draw();
            },[x,y]);
            const pt=await page.evaluate(([x,y])=>{
                const c=getCamera(),r=canvas.getBoundingClientRect();
                return [r.left+(x-c.cameraX)*r.width/c.viewW,r.top+(y-c.cameraY)*r.height/c.viewH];
            },[x,y]);
            await page.waitForTimeout(550);
            console.log(id,pt,await page.evaluate(([x,y])=>document.elementFromPoint(x,y)?.id,pt));
            await page.touchscreen.tap(...pt);
            await page.waitForFunction(id=>displayedWork===id,id);
            expected[id]++;
            assert.deepEqual(await counts(),expected);
            await page.evaluate(()=>closeWorkPlayer());
            await page.waitForFunction(()=>!isWorkPlayerOpen&&canControlTownPlayer());
        }
    }
    assert.deepEqual(errors,[]);
    console.log('PASS',lang,'15 descriptions, memo and visits',expected);
    await page.close();
}
try {for(const lang of ['ja','en'])await run(lang);}finally{await browser.close();}
