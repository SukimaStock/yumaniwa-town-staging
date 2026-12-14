// Run the shipped memory and dialogue scripts with isolated visitor storage.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const greeting = '……あ、見えてる？';
const letters = 'あの赤い箱、手紙を入れるものなんだね。';
function visit(storage, memory = true, globals = {}) {
    const window = { TOWN_SCENE_MAPS:{station_plaza:{}}, localStorage:storage };
    const ctx = vm.createContext({window, ...globals});
    for (const file of ['data/ghost-dialogue.js','town-english.js','town-memory.js','town-ghost-npc.js']) {
        if (!memory && file === 'town-memory.js') continue;
        vm.runInContext(fs.readFileSync(path.join(__dirname,'..',file),'utf8'),ctx,{filename:file});
    }
    const talk = () => window.YUMANIWA_GHOST_NPC.prepareActivation({}).text;
    return {talk, lines:window.GHOST_DIALOGUE, m:window.YumaniwaMemory, en:window.YUMANIWA_EN};
}
for (const postFirst of [true,false]) {
    const store = new Map();
    const storage = {getItem:key=>store.get(key),setItem:(key,v)=>store.set(key,v)};
    const post = {id:'town_feedback_box_trigger'};
    const a = visit(storage);
    if (postFirst) a.m.onTriggerActivated(post);
    assert.equal(a.talk(),greeting);
    assert.equal(a.m.isNpcEventConsumed('ghost','feedbackBoxSeen'),false);
    assert.equal(a.en[greeting],'...Oh, you can see me?');
    if (!postFirst) {
        assert.notEqual(a.talk(),letters);
        a.m.onTriggerActivated(post);
    }
    const b = visit(storage);
    assert.equal(b.talk(),letters);
    assert.equal(b.en[letters],'Oh, so that red box is for letters.');
    assert.equal(b.m.isNpcEventConsumed('ghost','feedbackBoxSeen'),true);
    const c = visit(storage);
    c.m.onTriggerActivated(post);
    assert(![greeting,letters].includes(c.talk()));
    assert.equal(c.m.getNpcSnapshot('ghost').metDays,1);
}
assert.equal(visit(null,false).talk(),greeting);
const ephemeral=visit(null);
assert.equal(ephemeral.talk(),greeting);
assert.notEqual(ephemeral.talk(),greeting);
console.log('PASS first encounter, both discovery orders, reloads, repeat visits, English and fallback');

function day(storage, date, hour = 12, rolls = []) {
    class Clock extends Date {
        constructor(...args) { super(...(args.length ? args : [2026, date[0]-1, date[1], hour])); }
    }
    const math = Object.create(Math);
    math.random = () => rolls.shift() ?? 0;
    return visit(storage, true, {Date:Clock, Math:math});
}
function isolated() {
    const store = new Map();
    return {getItem:key=>store.get(key),setItem:(key,v)=>store.set(key,v)};
}
const history = isolated();
const start = day(history,[12,1]);
assert.equal(start.talk(),greeting);
start.m.recordWorkOpen('oden');
const oden = start.lines.works.oden;
for (const [n,allowed] of [[2,true],[3,false],[4,false],[5,true]]) {
    const visitor = day(history,[12,n]);
    assert.equal(oden.includes(visitor.talk()),allowed);
}
const other = day(history,[12,7]);
other.m.recordWorkOpen('ambertime');
assert(other.lines.works.ambertime.includes(day(history,[12,8]).talk()));
assert(start.lines.longAbsence.includes(day(history,[12,16]).talk()));
for (const id of ['oden','by-the-way','ambertime']) {
    const lines = start.lines.works[id];
    assert.equal(new Set(lines).size,4);
    for (const line of lines) assert(start.en[line]);
}
for (const [month,hour,period,season] of [[2,4,'late','winter'],[3,5,'morning','spring'],
    [6,9,'day','summer'],[9,16,'evening','autumn'],[11,19,'night','autumn'],[12,22,'late','winter']]) {
    for (const [roll,key] of [[0,period],[0.9,season]]) {
        const v = day(isolated(),[month,1],hour,[0.9,0.9,0,roll,0,0.9,0.9,0,roll]);
        assert.equal(v.talk(),greeting);
        const remark = v.talk();
        assert.equal(remark,v.lines.calendar[key]);
        assert(v.en[remark]);
        assert.notEqual(v.talk(),remark);
    }
}
console.log('PASS work cooldown and rotation, absence, local hours, seasons and translations');
