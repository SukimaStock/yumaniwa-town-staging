const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const source = require('node:fs').readFileSync(__dirname + '/../sketch.js', 'utf8');
const key = 'cola-roll-recent-bottles-v4';
function setup(raw = '[]') {
    const data = new Map([[key, raw]]);
    const storage = {
        getItem: k => data.get(k) ?? null,
        setItem: (k, v) => data.set(k, v)
    };
    const ctx = vm.createContext({storage, gameState: {}, localStorage: storage});
    const run = code => vm.runInContext(code, ctx);
    function part(start, end) {
        const a = source.indexOf(start), b = source.indexOf(end, a);
        assert.ok(a >= 0 && b > a);
        run(source.slice(a, b));
    }
    part('let colaGuideSeenThisPage', 'function startAddingIngredient');
    part('const COLA_HISTORY_KEY =', '/*\n * ------------------------------------------------------------\n * ROAST SYRUP');
    part('function colaRollMigrateLegacyIngredientId(', 'function colaRollNormalizeRoastSyrupData(');
    part('function colaHistoryRecord()', 'function colaHistoryTitleRect()');
    run(`function repairColaRollRecentBottleGarnishTitles() {}
        function getResultBottleLabelDesign(){return {}}
        function colaHistoryCopyText(language){return {name:language,description:""}}
        function bottle(i) {
            gameState={resultData:{serial:i}};
            colaHistoryRecord();
            return gameState.recentBottleSaved;
        }`);
    return {run, data};
}

for (const mode of ['denied', 'quota']) {
    test(mode + ': first-use feedback once, bottles survive restart', () => {
        const {run, data} = setup();
        run(mode === 'denied'
            ? 'Object.defineProperty(globalThis,"localStorage",{get(){throw Error("blocked")}})'
            : 'storage.setItem=()=>{throw Error("quota")}');
        for (const n of [14, 8]) {
            assert.equal(run('colaRollStartCapBubbleFeedback({centerX:50,capSize:20,launchY:40},0,1);gameState.capBubbleFeedback.particles.length'), n);
        }
        assert.equal(run('bottle(1)'), false);
        assert.equal(run('gameState={};colaHistoryEntries().length'), 1);
        assert.equal(data.get(key), '[]');
        for (const lang of ['ja','en']) {
            assert.ok(run(`gameState.language="${lang}";colaHistoryWords("temporary")`));
        }
    });
}
test('13 bottles, newest 12 only, idempotent record', () => {
    const {run, data} = setup();
    for (let i=1;i<=13;i++) assert.equal(run('bottle('+i+')'),true);
    run('colaHistoryRecord()');
    assert.deepEqual(JSON.parse(data.get(key)).map(e=>e.result.serial),Array.from({length:12},(_,i)=>13-i));
});
test('corrupt neighbors and a legacy bottle: read only, backup before save', () => {
    const raw = JSON.stringify([{},null,{text:{ja:{name:'瓶'}},result:{ingredientIds:['thick_syrup']}}]);
    const {run,data} = setup(raw);
    assert.equal(run('colaHistoryEntries().length'),1);
    assert.equal(run('colaHistoryEntries()[0].text.en.name'),'瓶');
    assert.equal(run('colaHistoryEntries()[0].result.ingredientIds[0]'),'roast_syrup');
    assert.equal(data.get(key),raw);
    assert.equal(data.size,1);
    assert.equal(run('bottle(1)'),true);
    assert.equal(data.get(key+'-recovery'),raw);
});
test('never overwrite a previous recovery or a changed shelf', () => {
    const {run,data} = setup('bad JSON');
    data.set(key+'-recovery','old');
    assert.equal(run('bottle(2)'),false);
    assert.equal(data.get(key),'bad JSON');
    assert.equal(data.get(key+'-recovery'),'old');
    const other=setup();
    other.run('colaHistoryEntries()');
    other.data.set(key,'[{}]');
    assert.equal(other.run('bottle(3)'),false);
    assert.equal(other.data.get(key),'[{}]');
});
