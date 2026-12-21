'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const pixels = read('town-pixel.js');
const main = read('main.js');
const motion = {matches:false};
let target, time = 0, metDays = 0, opened = 0;
const el = {hidden:true, classList:{add(){}, remove(){}, toggle(){}, contains:()=>true},
    querySelector(){return el}, setAttribute(){}, removeAttribute(){}};
const speech={hidden:true};
const ctx = {
    document:{getElementById:id=>id==='aside-ghost'?speech:el, documentElement:{lang:'ja'}, addEventListener(){}},
    matchMedia:()=>motion, addEventListener(){}, TownLanguage:{text:s=>s},
    YUMANIWA_TOWN_INTERACTION:{isMoving:()=>false}, YUMANIWA_ARRIVAL_READY:true,
    currentScene:'station_plaza', TILE_SIZE:16, player:{}, keys:{}, dpad:{}, triggers:[],
    canControlTownPlayer:()=>true, pixelDistrictReady:()=>true, getNearbyTrigger:()=>target,
    YumaniwaMemory:{getNpcSnapshot:()=>({metDays})},
    getNoteArticleById:()=>({url:'https://example.org/'}), recordShinpoArticleOpen(){opened++}
};
ctx.window = ctx;
vm.createContext(ctx);
const run = text => vm.runInContext(text, ctx);
function section(text, start, end) {
    const i=text.indexOf(start), j=text.indexOf(end,i);
    assert(i>=0 && j>i, start);
    return text.slice(i,j);
}
run(read('data/work-guide-meta.js'));
run(section(pixels, 'const snackArt=', 'function paintActor('));
run(pixels.slice(pixels.indexOf('// Stationary observations')));
run(section(main, 'var currentWorkId = null;', 'var workPlayerReturnDestinationId'));
run(section(main, 'window.openNoteArticleFromRack =', 'function renderNoteRackCard'));
const stop = ctx.townStillness;
function stand(x, y, dir='right') {
    stop.reset();
    Object.assign(ctx.player,{x:x-8,y:y-16,dir,isMoving:false});
}
function wait(ms) {
    stop.step(time);
    for(let i=0;i<ms;i+=50)stop.step(time+=50);
}

stand(280,315);
wait(3000);
assert(stop.age('basin')>2.99);
ctx.dpad.left=true;
wait(100);
assert(!stop.age('basin'));
ctx.dpad.left=false;
stand(312,160);
wait(2000);
assert.equal(stop.greeting.known,false);
metDays=1;
stop.reset();
wait(2000);
assert.equal(stop.greeting.known,true);

// Leave the radius to rearm. Sample the entire 5–8 second start window.
stand(200,210);
wait(100);
motion.matches=true;
stand(312,160);
let sawText=false;
for(let i=0;i<82;i++){
    wait(100);
    assert(!stop.greeting && !stop.canReact);
    if(!speech.hidden && speech.textContent)sawText=true;
}
assert(sawText,'reduced motion preserves the text-only aside');
wait(3000);
assert(speech.hidden);
motion.matches=false;

ctx.currentScene='tomogushi_alley_map';
stand(200,144,'up');
target={id:'midnight_cola_booth',workId:'midnight-cola',area:{x:12,w:3}};
wait(3000);
assert.equal(stop.taste.id,'midnight-cola');
ctx.player.isMoving=true;
wait(100);
assert(!stop.taste && !stop.hand);

ctx.currentWorkId='midnight-cola';
const src='https://example.org/works/midnight-cola/index.html';
const doc={readyState:'complete',body:{childElementCount:1},title:'Game'};
for(const url of ['about:blank',src+'-previous']) {
    assert(!ctx.validWorkFrame({src,contentDocument:{...doc,URL:url}}));
    assert.equal(ctx.displayedWork,null);
}
assert(ctx.validWorkFrame({src,contentDocument:{...doc,URL:src}}));
// HTML alone cannot grant a carried item. The window reports a playable adapter
// before the town calls returnFromWork (covered by test-work-recovery.mjs).
assert.equal(ctx.displayedWork,null);
stop.returnFromWork(ctx.currentWorkId);
assert.equal(stop.hand.id,'midnight-cola');
// Returning from an open work leaves its item in hand. Stop for one taste,
// or leave immediately and carry the item to the next shop or the bench.
const vendors=['midnight-cola','oden','yakitori-wars','junkissa-dive','rojiura-masala'];
for(const id of vendors){
    target={id:'shop-'+id,workId:id,area:{x:12,w:3}};
    stand(200,144,'up');
    stop.returnFromWork(id);
    const carried=stop.hand;
    wait(1400);
    assert(!stop.taste);
    wait(200);
    assert.equal(stop.taste.id,id);
    assert.equal(stop.taste.fromHand,id===carried?.id);
    assert(stop.taste.startedAt>=1.5 && stop.taste.startedAt<=stop.taste.age);
    wait(7800);
    assert(!stop.taste);
    assert.equal(stop.hand,carried);
}
stop.returnFromWork('midnight-cola');
target={id:'oden-cart',workId:'oden',area:{x:12,w:3}};
stand(200,144);
wait(3000);
assert.equal(stop.taste.id,'oden');
assert.equal(stop.taste.fromHand,false);
ctx.player.isMoving=true;
wait(100);
assert(!stop.taste);
assert.equal(stop.hand.id,'midnight-cola');
ctx.open=()=>null;
ctx.openNoteArticleFromRack('article');
assert.equal(opened,0);
assert.equal(stop.hand.id,'midnight-cola');
ctx.open=()=>({});
ctx.openNoteArticleFromRack('article');
assert.equal(opened,1);
assert.equal(stop.hand.id,'newspaper');

stand(200,144);
wait(3000);
assert.equal(stop.taste.id,'oden');
assert.equal(stop.hand.id,'newspaper');
motion.matches=true;
wait(100);
assert(!stop.taste && !stop.hand);
motion.matches=false;
stop.returnFromWork('newspaper');
target=null;
ctx.currentScene='station_plaza';
stand(312,205);
wait(11000);
assert.equal(stop.hand.id,'newspaper','standing near a seat must not consume an item');
stand(296,155);
wait(3000);
stop.markSeated();
wait(2000);
stand(200,256);
wait(6000);
assert.equal(stop.hand.id,'newspaper','walking away keeps the folded paper');
stand(296,155);
wait(3000);
stop.markSeated();
wait(7200);
assert(!stop.hand);
motion.matches=true;
stop.returnFromWork('oden');
stand(312,160);
wait(3000);
assert(!stop.hand && !stop.greeting);

// A work appearing at an existing stop must not restart the scenery.
motion.matches=false;
ctx.currentScene='recreation_road_map';
stand(232,82);
wait(2600);
const token=stop.token;
target={id:'mini_orbit',workId:'orbit'};
wait(1600);
assert.equal(stop.token,token);
assert(stop.age('scenery')>4 && stop.age('preview')<2);
motion.matches=true;
wait(1800);
assert(!stop.age('scenery') && stop.age('preview')>1.5);
motion.matches=false;
ctx.currentScene='tomogushi_alley_map';
stand(282,254,'up');
target={id:'alley_oden_work',workId:'oden',area:{x:16,w:3}};
stop.returnFromWork('oden');
wait(4100);
assert(stop.taste.fromHand && stop.age('cat')>4);
ctx.dpad.up=true;
wait(100);
assert(!stop.taste && !stop.age('cat') && !stop.age('preview'));
assert.equal(stop.hand.id,'oden');
ctx.dpad.up=false;
stand(282,254,'up');
wait(4000);
assert(stop.taste && !stop.age('cat'),'cat cooldown is independent of tasting');

ctx.currentScene='station_plaza';
target={id:'station_ghost_npc_trigger'};
stand(306,156);
wait(3100);
assert(stop.greeting && stop.age('bench')<1);
wait(3000);
stop.markSeated();
wait(300);
assert(stop.hand,'greeting time must not consume a serving');
wait(2300);
assert(!stop.hand);

// Draw against a blank hand to catch clipped outlines and a lost grip during
// the lift, bite and return. All pixels belong to the 32px traveller cell.
const snacks=run('snackArt');
const base={naturalWidth:32};
ctx.document.createElement=tag=>{
    assert.equal(tag,'canvas');
    const marks=new Map();
    const brush={
        translate(){}, scale(){},
        drawImage(source,sx,sy,w,h,dx,dy){
            if(!source.marks)return;
            for(const [key,color] of source.marks){
                const [x,y]=key.split(',').map(Number);
                if(x>=sx && x<sx+w && y>=sy && y<sy+h)
                    marks.set([dx+x-sx,dy+y-sy].join(','),color);
            }
        },
        fillRect(x,y,w,h){
            assert(x>=0 && x+w<=32 && y>=0 && y+h<=32);
            assert.match(this.fillStyle,/^#[0-9a-f]{6}$/i);
            marks.set(x+','+y,this.fillStyle);
        }
    };
    return {marks,getContext:()=>brush};
};
for (const dir of ['left','right','up','down']) {
    for (const age of [-1,3,4,4.4,5.1,5.5]) {
        const drawings=new Set();
        for (const id of ['oden','yakitori-wars','midnight-cola','junkissa-dive']) {
            const cell=snacks.held(base,dir,{id},age);
            assert.equal(cell.width,32);
            assert.equal(cell.height,32);
            assert([...cell.marks.values()].includes('#211c29'),id+' lost its outline');
            drawings.add(JSON.stringify([...cell.marks]));
        }
        assert.equal(drawings.size,4,dir+' at '+age);
    }
}

// When watching fish the head and hand dip by different amounts. The tip
// of each skewer should move with the hand in all three crouching frames.
ctx.playerSprites={stand:{up:base,down:base}};
for(const dir of ['up','down']){
    for(const id of ['oden','yakitori-wars']){
        stop.returnFromWork(id);
        const held=snacks.held(base,dir,stop.hand);
        const top=Math.min(...[...held.marks.keys()].map(k=>Number(k.split(',')[1])));
        for(const [i,age] of [1.2,1.4,1.7].entries()){
            let sprite;
            assert(snacks.watch({drawImage(cell){sprite=cell}},'fish',age,dir));
            for(const [key,color] of held.marks){
                const [x,y]=key.split(',').map(Number);
                if(y===top) assert.equal(sprite.marks.get(x+','+(y+i+1)),color,id+' tip '+dir);
            }
        }
    }
}

const map = {};
map.window=map;
vm.runInNewContext(read('data/station-plaza.js'),map);
const plaza=map.YUMANIWA_BUILD_STATION_PLAZA_SCENE();
const covers=(rects,x,y)=>rects.some(r=>x>=r.x && x<r.x+r.w && y>=r.y && y<r.y+r.h);
for(const [x,y] of [[14,18],[15,18],[16,18],[14,19],[15,19],[16,19],[17,19]]){
    assert(covers(plaza.passableRects,x,y) && !covers(plaza.blockedRects,x,y));
}
for(const [x,y] of [[17,18],[18,19],[17,20],[16,20]])assert(covers(plaza.blockedRects,x,y));
assert(!/Trial|snack-trial/.test(pixels+read('index.html')+JSON.stringify(plaza.spawnPoints)));
console.log('PASS station access, greeting, preview, work and article open, bench and motion');
