// Run against a locally served staging root, with its URL as the first argument.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {chromium,webkit}=createRequire(import.meta.url)('playwright');
const base=new URL(process.argv[2]);
const browser=process.env.WEBKIT_PATH ? await webkit.launch({executablePath:process.env.WEBKIT_PATH})
    : await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
try {
    for (const lang of ['ja','en']) {
        const page=await browser.newPage({reducedMotion:'reduce',hasTouch:true});
        const errors=[];
        page.on('pageerror',e=>errors.push(e.message));
        await page.route('**/*',route=>new URL(route.request().url()).origin===base.origin?route.continue():route.abort());
        await page.goto(new URL('?lang='+lang,base).href);
        await page.waitForFunction(()=>window.YUMANIWA_ARRIVAL_READY && isMessageOpen);
        await page.evaluate(()=>closeMessage());
        for(const [width,height] of [[390,675],[390,844],[320,568],[568,320],[844,390],[1280,800]]) {
            await page.setViewportSize({width,height});
            await page.evaluate(()=>{changeScene('station_plaza');openStationGuideMap()});
            await page.locator('#station-guide-map-layer.map-ready').waitFor();
            const result=await page.evaluate(()=>{
                const failures=[],sizes={},box=e=>e.getBoundingClientRect();
                const check=(ok,msg)=>{if(!ok) failures.push(msg)};
                let bottom;
                for(const spot of STATION_GUIDE_MAP_HOTSPOTS) {
                    showStationGuideMapConfirm(spot);
                    const card=document.querySelector('.station-guide-map-confirm-card');
                    const cancel=card.querySelector('[data-action=cancel]');
                    const body=card.querySelector('.station-guide-map-confirm-body');
                    check(box(card).height<=176 && box(cancel).height>=44,'map size '+spot.id);
                    check(body.clientHeight>0 && body.scrollWidth<=body.clientWidth+1,'map text '+spot.id);
                    if(innerHeight>=500 && innerWidth>=390)check(body.scrollHeight<=body.clientHeight+1,'map clipped '+spot.id);
                    check(bottom==null||Math.abs(bottom-box(cancel).bottom)<1,'map shifted');
                    bottom=box(cancel).bottom;
                    hideStationGuideMapConfirm();
                }
                closeStationGuideMap();
                const scene=document.querySelector('#scene-container');
                const get=s=>scene.querySelector(s);
                function inspect(name) {
                    const win=scene.firstElementChild;
                    check(win.scrollWidth<=win.clientWidth+1,name+' horizontal overflow');
                    check(scene.scrollWidth<=scene.clientWidth+1,name+' outer overflow');
                    sizes[name]=win.offsetHeight;
                    if(!win.matches('.town-reader'))return;
                    const back=get('.rpg-back');
                    check(box(win).top>=0 && box(win).bottom<=innerHeight+1,name+' viewport');
                    check(box(back).height>=44 && box(back).bottom<=innerHeight,name+' back');
                }
                for(const id of Object.keys(DESTINATIONS)) {
                    if(isTownScene(id))continue;
                    changeScene(id);
                    if(destinationViewMode==='intro') {
                        inspect(id+' intro');
                        returnDestinationMenu();
                    }
                    inspect(id);
                    if(id==='leisure_catalog'){
                        const guide=YUMANIWA_WORK_GUIDE;
                        guide.showMoods();renderDestination();inspect('moods');
                        guide.showBrowse('all');renderDestination();inspect('browse');
                    }
                    if(id==='town_feedback_box') {
                        const a=get('.rpg-menu-list').children;
                        check(box(a[1]).top-box(a[0]).bottom<=8,'mail spacing');
                        handleDestinationMenuItem(id,1);inspect('mail detail');
                        showDestinationMessage('Test','Long message. '.repeat(200));inspect('long letter');
                        const text=get('.town-reader-text');
                        text.scrollTop=text.scrollHeight;
                        check(text.scrollTop>0 && text.clientHeight>0,'long message scroll');
                    }
                    if(id==='town_update_history'){
                        for(let n=0;n<TOWN_UPDATES.length;n+=5) {
                            const list=get('.town-update-entries');
                            check(get('.town-update-nav-page').textContent.startsWith((n/5+1)+' /'), 'page index');
                            check(list.clientHeight>0 && list.clientHeight-box(list.lastElementChild).bottom+box(list).top<=12,'records whitespace');
                            inspect('records '+n);
                            for(let i=0;i<list.childElementCount;i++) {
                                handleDestinationMenuItem(id,i);inspect('detail '+(n+i));returnDestinationMenu();
                            }
                            if(n+5<TOWN_UPDATES.length)get('.town-update-nav-arrow:last-child').click();
                        }
                    }
                }
                return {failures,mail:sizes.town_feedback_box,records:sizes.town_update_history,shelf:sizes.tomogushi_game_board};
            });
            console.log(lang,width,height,JSON.stringify(result));
            assert.deepEqual(result.failures,[]);
        }
        assert.deepEqual(errors,[]);
        await page.close();
    }
} finally {await browser.close()}
