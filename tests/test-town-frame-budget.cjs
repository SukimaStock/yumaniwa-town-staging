// Run the shipped scheduler with a controllable display and an empty walking lane.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const source = fs.readFileSync(path.join(__dirname, '../main.js'), 'utf8');

function town(hidden = false) {
    const handlers = {}, frames = new Map();
    let next = 0, paints = 0, updates = 0, now = 0;
    const noop = () => {};
    const listen = (name, fn) => (handlers[name] ??= []).push(fn);
    const layer = {classList:{contains:()=>true}, getAnimations:()=>[]};
    const c = {
        Image: function(){}, addEventListener:listen, MAP_WIDTH:24, MAP_HEIGHT:24, TILE_SIZE:16,
        YUMANIWA_WORLD_OBJECTS:{getAddableEditorDefinitions:()=>[]},
        TOWN_SCENE_MAPS:{station_plaza:{}},
        document:{hidden,addEventListener:listen,getElementById:id=>id==='work-player'?layer:null},
        requestAnimationFrame(fn) { frames.set(next,fn); return next++; },
        cancelAnimationFrame(id) { frames.delete(id); }
    };
    c.window = c;
    vm.runInNewContext(source, c, {filename:'main.js'});
    const update = c.update;
    Object.assign(c, {
        draw(){paints++;}, update(){updates++; update();},
        checkCollision:()=>false, tryTownEdgeWarp:()=>false, updateInteractionHint:noop,
        updateUI:noop, updateCurrentArea:noop,
        YUMANIWA_TOWN_INTERACTION:{update:noop, cancel:noop, isMoving:()=>false}
    });
    Object.assign(c.player,{x:32,y:128});
    function tick(ms) {
        now += ms;
        assert.equal(frames.size,1,'exactly one frame should be pending');
        const [id,fn] = frames.entries().next().value;
        frames.delete(id);
        fn(now);
    }
    function run(rate,seconds) {
        const before = paints;
        for(let i=0; i<rate*seconds; i++) tick(1000/rate);
        return paints-before;
    }
    c.startTownLoop();
    return {c,layer,tick,run,frames,updates:()=>updates,fire:name=>handlers[name].forEach(fn=>fn())};
}

for (const rate of [30,60,90,120]) {
    const {c,tick,run,updates} = town();
    tick(0);
    c.dpad.right = true;
    assert.equal(run(rate,1),Math.min(rate,60));
    assert.equal(c.player.x,152);
    assert.equal(updates(),60);
    tick(30000);
    assert.equal(c.player.x,162,'stall must be bounded to five single steps');
}
for (const rate of [60,120]) {
    const {c,tick,run} = town();
    tick(0);
    assert.equal(run(rate,1),30);
    run(rate,3);
    assert.equal(run(rate,1),20);
    c.isMessageOpen = true;
    assert.equal(run(rate,1),15);
    c.isMessageOpen = false;
    c.isStationGuideMapOpen = true;
    assert.equal(run(rate,1),12);
    c.isStationGuideMapOpen = false;
    c.keys.ArrowUp = true;
    assert.equal(run(rate,1),60);
}
{
    const {c,fire,tick,frames,updates,layer} = town(true);
    assert.equal(frames.size,0);
    c.document.hidden=false;
    fire('visibilitychange');
    fire('pageshow');
    tick(0);
    c.keys.w = c.dpad.right = true;
    c.document.hidden=true;
    fire('visibilitychange');
    fire('pagehide');
    c.document.hidden=false;
    fire('visibilitychange');
    assert.equal(frames.size,0);
    fire('pageshow');
    fire('pageshow');
    tick(60000);
    assert.equal(updates(),0);
    assert(!c.keys.w && !c.dpad.right);
    c.isWorkPlayerOpen=true;
    layer.getAnimations=()=>[{}];
    tick(17);
    layer.getAnimations=()=>[];
    tick(17);
    assert.equal(frames.size,0);
    layer.inert=true;
    c.resumeTownLoop();
    tick(60000);
    assert.equal(frames.size,1);
    assert.equal(updates(),1);
}
console.log('PASS fixed steps, idle and overlay budgets, hidden boot, resume, opaque work and fades');
