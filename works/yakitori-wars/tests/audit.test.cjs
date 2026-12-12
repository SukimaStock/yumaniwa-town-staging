const assert = require("node:assert/strict");
const test = require("node:test");
const vm = require("node:vm");
const src = require("node:fs").readFileSync(__dirname + "/../main.js", "utf8");
function game(blocked = false) {
    const context = {
        performance, console, Audio:class {addEventListener(){} load(){}}, window: {innerWidth:390, innerHeight:844, addEventListener(){}},
        localStorage: {
            getItem(){ if(blocked) throw Error("denied"); return "false"; },
            setItem(){ throw Error("quota"); }
        }
    };
    vm.runInNewContext(src + '\nthis.sound=SoundManager; this.board=()=>state;', context);
    return context;
}

for (const mode of ["pvp","ai"]) test(mode + " settlement matches splash, zero and retry",()=>{
    const g=game();
    for(let stage=1; stage<=5; stage++) {
        for(const [a,b] of [[0,0],[0,-1],[-1,0],[0,1],[1,0],[-5,-5],[10,10]]) {
            g.startGame(mode);
            const s=g.board();
            if(mode==="ai") g.setupAIForStage(stage);
            s.currentStage=stage;
            s.round=s.maxRounds;
            Object.assign(s.players[0],{servedScore:a===0?-5:a, resources:a===0?5:0});
            Object.assign(s.players[1],{servedScore:b,resources:0});
            g.finishEndRound();
            const label=a===b?"DRAW":a>b?(mode==="pvp"?"P1 WIN":stage===5?"SURVIVAL CLEAR":"STAGE CLEAR"):
                (mode==="pvp"?"P2":s.enemyName)+" WIN";
            assert.equal(s.endSplashText,label);
            for(let i=0;i<55;i++)g.updateGameEndWait();
            if(mode==="ai"&&a===b){
                assert.equal(g.board().screen,"game");
                assert.equal(g.board().currentStage,stage);
            } else {
                assert.equal(g.board().winnerText,label);
                assert.equal(g.board().screen,mode==="ai"&&a>b?(stage===5?"clear":"stage_clear"):"gameover");
            }
        }
    }
});

test("second fan burns a medium skewer at 3; AI and sign agree",()=>{
    const g=game();g.startGame("pvp");
    const s=g.board(),lane=s.lanes[1],labels=[];
    Object.assign(lane,{built:true,cookState:3,uchiwaBoost:1,owner:2});
    s.buildModeStartTime=-1000;
    g.drawLaneHint({save(){},restore(){},fillRect(){},fillText(v){labels.push(v)}},lane,1,"uchiwa",1,1);
    assert.equal(labels.at(-1),"BURN");
    const valid=id=>g.isActionValidForAI(s,{type:"uchiwa",nodeId:lane.id},id,"reader",{allowUchiwa:true});
    assert.equal(valid(1),true);assert.equal(valid(2),false);
});

test("162 heat combinations, including fresh placement and reset",()=>{
    const g=game();
    for(const [type,heat] of [["weak",1],["medium",2],["strong",3]])
    for(let cv=0;cv<=8;cv++)for(let gust=0;gust<=2;gust++)for(const fresh of [false,true]){
        g.startGame("pvp");
        const lane=g.board().lanes.find(l=>l.type===type);
        Object.assign(lane,{built:true,cookState:cv,justPlaced:fresh,uchiwaBoost:gust});
        const expected=fresh?cv:Math.min(8,cv+heat+gust);
        assert.equal(g.predictCookState(lane),expected);
        if(gust)assert.equal(g.predictCookState({...lane,uchiwaBoost:gust-1},1),expected);
        g.advanceAllSkewersAtRoundEnd();
        assert.equal(lane.cookState,expected);assert.equal(lane.uchiwaBoost,0);assert.equal(lane.justPlaced,false);
    }
});
test("sound preference survives denied reads and writes in-session",()=>{
    for(const blocked of [false,true]){
        const g=game(blocked);
        assert.equal(g.sound.enabled,blocked);
        g.sound.setEnabled(!blocked);
        assert.equal(g.sound.enabled,!blocked);
    }
});
