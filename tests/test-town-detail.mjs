// Run against a locally served Staging root. No external requests or saved state.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
const {chromium}=createRequire(import.meta.url)('playwright');
const base=new URL(process.argv[2]);
assert(['localhost','127.0.0.1','[::1]'].includes(base.hostname));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
try {
    const page=await browser.newPage({viewport:{width:390,height:844},locale:'ja-JP',
        hasTouch:true,isMobile:true,reducedMotion:'reduce'});
    await page.route('**/*',r=>new URL(r.request().url()).origin===base.origin?r.continue():r.abort());
    await page.goto(new URL('?lang=ja',base).href);
    await page.waitForFunction(()=>window.YUMANIWA_ARRIVAL_READY && isMessageOpen && document.body.dataset.art && !document.querySelector('#town-opening'));
    await page.locator('#message-window').tap();
    await page.waitForFunction(()=>canControlTownPlayer() && ['up','down','left','right'].every(d=>townMotionCells(d,3)));
    // Standing, alternate foot and four motion frames per profile, from e722f727.
    const profiles=await page.evaluate(()=>['left','right'].map(dir=>
        [playerSprites.stand[dir],playerSprites.walk[dir],...[0,1,2,3].map(n=>townMotionCells(dir,n))]
            .map(im=>im.src).join('')));
    assert.deepEqual(profiles.map(data=>createHash('sha256').update(data).digest('hex')),[
        'dd7392bb004666e5f88b05ae9393bd3e53194babdfa49c16d6a36e7140bc72b2',
        'e9c438a6c3b91003f4da6a927cf79b9a31510678b637bb898eb8b68e55ec3538'
    ]);
    await page.evaluate(async()=>{
        const g=document.createElement('canvas').getContext('2d',{willReadFrequently:true});
        const pixels=(img,y,h)=>{g.clearRect(0,0,40,40);g.drawImage(img,0,0);return g.getImageData(0,y,32,h).data};
        for(const dir of ['up','down']){
            const hair=pixels(playerSprites.stand[dir],4,10);
            // Both the fallback step and even phases lower the head by one pixel.
            const checkHair=(frame,y,pose)=>{
                const step=pixels(frame,y,10);
                if(!hair.every((v,j)=>step[j]===v))throw Error('hair changed on '+dir+' '+pose);
            };
            checkHair(playerSprites.walk[dir],5,'walk');
            for(let i=0;i<4;i++)checkHair(townMotionCells(dir,i),i%2?4:5,'phase '+i);
        }
        await spirit.decode();
        if(spirit.naturalWidth!==37)throw Error('spirit is resampled');
        const ghost=pixels(spirit,28,2);
        // The redrawn lower curve turns at x=13 and runs along row 29 from x=14.
        for(let x=12;x<=24;x++){
            const i=4*(x<14?x:x+32);
            if(ghost[i+3]!==255 || ghost[i]>=65)throw Error('broken spirit outline '+x);
        }
        const art=document.querySelector('#artwork').contentWindow;
        for(const minute of [720,1260]){
            const c=art.picture(currentScene,player,minute,performance.now()).getContext('2d');
            // Upper rail of the north bench and visible seat edge of the south bench.
            for(const [x,y] of [[276,109],[293,213]]){
                const row=c.getImageData(x,y,38,1).data;
                if(row.some((v,i)=>i%4===0 && v>65))throw Error('broken bench rail '+y+' at '+minute);
            }
        }
    });
    console.log('PASS unchanged profiles, matching walking hair, native ghost and both bench outlines');
    for(const lang of ['ja','en']){
        if(lang==='en'){
            await page.locator('#town-language .active').tap();
            await page.locator('#town-language button:not(.active)').tap();
        }
        assert.equal(await page.locator('html').getAttribute('lang'),lang);
        await page.evaluate(()=>openStationGuideMap());
        await page.locator('.map-ready .station-guide-map-close').waitFor();
        for(const [width,height] of [[320,568],[568,320],[390,844],[844,390],[1280,800]]){
            await page.setViewportSize({width,height});
            const faults=await page.evaluate(()=>{
                const buttons=[...document.querySelectorAll('.station-guide-map-hotspot')];
                const image=document.querySelector('.station-guide-map-image').getBoundingClientRect();
                const axes={onsen:94,shinpo:37,yumado:157,tomogushi:31,station:48,leisure_center:96.5};
                const labels=[...document.querySelectorAll('.station-guide-map-label')];
                return labels.filter(label=>{
                    const button=buttons.find(b=>b.ariaLabel===label.firstElementChild.textContent);
                    const b=label.getBoundingClientRect();
                    if(!button||Math.abs(b.x+b.width/2-image.x-image.width*axes[button.dataset.hotspotId]/192)>1)return true;
                    for(const x of [b.left+2,b.left+b.width/2,b.right-2])
                        for(const y of [b.top+2,b.top+b.height/2,b.bottom-2])
                            if(document.elementFromPoint(x,y)!==button)return true;
                    return b.bottom>image.bottom+1||label.scrollWidth>label.clientWidth+1;
                }).map(l=>l.innerText);
            });
            assert.deepEqual(faults,[],lang+' '+width);
            assert.equal(await page.locator('.station-guide-map-label').count(),6);
        }
        await page.locator('.station-guide-map-close').tap();
        await page.waitForFunction(()=>canControlTownPlayer());
    }
    console.log('PASS landmark axes and hit targets across both languages and five sizes');
    await page.setViewportSize({width:390,height:844});
    await page.locator('#town-language .active').tap();
    await page.locator('#town-language button:not(.active)').tap();
    await page.evaluate(async()=>{
        await document.querySelector('#artwork').contentWindow.prepareDistrict('tomogushi_alley_map');
        changeScene('tomogushi_alley_map');
    });
    await page.waitForFunction(()=>canControlTownPlayer());
    for(const [x,id] of [[18,'yakitori-wars'],[8,'junkissa-dive'],[3,'rojiura-masala'],[13,'midnight-cola']]){
        const result=await page.evaluate(x=>{
            Object.assign(player,{x:x*16,y:128,dir:'up'});
            updateInteractionHint();
            draw();
            return [getNearbyTrigger()?.workId,document.getElementById('interaction-action').innerText];
        },x);
        assert.deepEqual(result,[id,'遊ぶ']);
    }
    await page.locator('#interaction-hint.peek').waitFor();
    assert.equal(await page.locator('#interaction-action').innerText(),'遊ぶ');
    assert.equal(await page.evaluate(()=>TownLanguage.text('選ふ\u3099 調へ\u3099る 閉し\u3099る スハ\u309aイス')),'選ぶ 調べる 閉じる スパイス');
    console.log('PASS all four shop prompts and composed voiced kana');
} finally {await browser.close();}
