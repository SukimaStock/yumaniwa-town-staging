// Pure clock/adapter cases. The actual paper and hit targets need a browser.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'), vm=require('node:vm');
const code=fs.readFileSync(require.resolve('../town-window.js'),'utf8');
function harness(blocked=false) {
    const source=code.slice(code.indexOf('    const peekDelay ='),code.indexOf('    function tick()'));
    let time=0;
    const store=new Map(), steps=[], doc={};
    const ctx={
        performance:{now:()=>time}, document:{hasFocus:()=>true}, frame:{contentDocument:doc},
        localStorage:{getItem:k=>{if(blocked)throw Error();return store.get(k)},setItem:(k,v)=>{if(blocked)throw Error();store.set(k,v)}},
        window:{TownRoutes:{lookup:()=>true}},reduced:{matches:false}, clearTimeout,backdrop:{style:{}},
        beginPeel:(v,edge,at)=>steps.push([edge,at]), settle:(v,n)=>steps.push(n),clearPaper:()=>{}
    };
    vm.runInNewContext(source+';this.testPeek=checkPeek;this.finish=finishPlay;',ctx);
    function visit(id) {
        return ctx.visit={id,doc,direct:true,loaded:true,paper:true,playedHere:true,pressed:new Set(),
            adapter:{freshResult:()=>true,canPause:()=>false,mustConfirmClose:()=>false}};
    }
    return {ctx,visit,steps,store,tick:(state,ms=0)=>{time+=ms;ctx.testPeek(ctx.visit,state)}};
}
for(const [id,delay] of Object.entries({oden:2400,'by-the-way':3500,'coffee-factory':3000,
    'rojiura-masala':3000,'junkissa-dive':3000,'midnight-cola':3000,'yakitori-wars':2400,pumpoko:3000,orbit:4000})) {
    test(id+' waits for actual play and a stable break',()=>{
        const {visit,tick,steps}=harness();
        const v=visit(id), state=id==='orbit'?'saved':id==='pumpoko'?'title':'end';
        v.playedHere=false;tick(state);tick(state,10000);
        v.playedHere=true;
        if(id==='orbit'||id==='pumpoko'){tick(state);tick(state,9000)}
        if(id==='midnight-cola'){v.adapter.freshResult=()=>false;tick(state);tick(state,6000);v.adapter.freshResult=()=>true}
        v.adapter.canPause=v.adapter.mustConfirmClose=()=>true;
        tick('play');tick('pause',6000);tick(state);tick(state,delay-1);
        assert.deepEqual(steps,[]);
        tick(state,1);tick(state,6000);
        assert.deepEqual(steps,[['left',.52],.215]);
    });
}
test('other works, town entries, motion, pressed finger and interrupted results stay quiet',()=>{
    const {ctx,visit,tick,steps}=harness();
    for(const id of ['ambertime','dotweather','diorama-calendar','steamclock','giant','muso']){
        visit(id);tick('end');tick('end',8000);
    }
    const v=visit('oden');
    v.direct=false;tick('end');tick('end',8000);
    v.direct=true;ctx.reduced.matches=true;tick('end');tick('end',8000);
    ctx.reduced.matches=false;v.pressed.add(1);tick('end');tick('end',8000);
    v.pressed.clear();tick('end');tick('play',2300);tick('end',2000);tick('end',500);
    assert.deepEqual(steps,[]);
});
test('daily suppression and confirmed manual return are independent',()=>{
    for(const denied of [false,true]){
        const {ctx,visit,tick,steps,store}=harness(denied);
        visit('oden');tick('end');tick('end',3000);ctx.finish();
        visit('by-the-way');tick('end');tick('end',6000);
        assert.equal(steps.length,2);
        if(!denied){
            store.set('yumaniwa.paper.peek.v1','yesterday');
            visit('oden');tick('end');tick('end',3000);
            assert.equal(steps.length,4);
        }
        const v=visit('steamclock');v.manualReturn=true;ctx.finish();
        store.clear();
        visit('oden');tick('end');tick('end',3000);
        assert.equal(steps.length,denied?2:4);
    }
});
