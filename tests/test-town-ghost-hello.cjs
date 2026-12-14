// Run the shipped memory and dialogue scripts with isolated visitor storage.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const greeting = '……あ、見えてる？';
const letters = 'あの赤い箱、手紙を入れるものなんだね。';
function visit(storage, memory = true) {
    const window = { TOWN_SCENE_MAPS:{station_plaza:{}}, localStorage:storage };
    const ctx = vm.createContext({window});
    for (const file of ['data/ghost-dialogue.js','town-english.js','town-memory.js','town-ghost-npc.js']) {
        if (!memory && file === 'town-memory.js') continue;
        vm.runInContext(fs.readFileSync(path.join(__dirname,'..',file),'utf8'),ctx,{filename:file});
    }
    const talk = () => window.YUMANIWA_GHOST_NPC.prepareActivation({}).text;
    return {talk, m:window.YumaniwaMemory, en:window.YUMANIWA_EN};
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
