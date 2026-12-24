const {expectedSlugs,places}=require('./test-short-addresses.cjs');
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'), path=require('node:path'), vm=require('node:vm');
const root='https://example.test/staging/';
const old='yumaniwa.patavision.played.v1';
const prefix='yumaniwa.played.v1.';
function load(storage=new Map(), denied=false){
    const ctx={URL,document:{currentScript:{src:root+'work-routes.js'}},clearTimeout,setTimeout,
        localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)}};
    ctx.window=ctx;
    if(denied)Object.defineProperty(ctx,'localStorage',{get(){throw Error('blocked')}});
    vm.createContext(ctx);
    for(const file of ['work-routes.js','data/works.js'])
        vm.runInContext(fs.readFileSync(path.join(__dirname,'..',file),'utf8'),ctx);
    return ctx;
}
function fixture(){
    const events=new Map();
    const doc={addEventListener:(t,h)=>events.set(t,h),removeEventListener:t=>events.delete(t)};
    const host={...doc,defaultView:doc,hidden:false};
    const a={state:()=> 'title'};
    const win={document:doc,townWindowAdapter:a};
    return {a,host,win,doc,frame:{ownerDocument:host,contentDocument:doc,contentWindow:win},
        press:(isTrusted=true)=>events.get('click')?.({isTrusted,type:'click'}),events};
}
test('public destinations follow identity, not order, preview origin or intro links',()=>{
    const {TownRecords:r,TownRoutes:t,WORKS}=load();
    const visible=WORKS.filter(w=>w.status==='open');
    assert(visible.length>0);
    for(const w of [...WORKS].reverse()){
        if(w.status!=='open'){assert.equal(r.record(w.id),null);continue}
        assert.equal(r.idForEntry(new URL(w.entry,root).href),w.id);
        assert.equal(r.record(w.id).url,'https://yumaniwa.town/'+expectedSlugs[w.id]);
        assert.equal(t.links(w.id).play,root+expectedSlugs[w.id]);
    }
    for(const id of ['dreamstravaganza','a-giants-amusement']){
        assert.equal(r.idForEntry(r.embed(id)),id);
        assert.equal(r.record(id).url,'https://yumaniwa.town/'+expectedSlugs[id]);
    }
    for(const id of ['oden&test','hidden','__proto__',null,'','not-found'])assert.equal(r.record(id),null);
    for(const id of Object.keys(places))assert.equal(t.publicPlace(id),'https://yumaniwa.town/'+places[id]);
    assert.equal(t.publicPlace('oden'),null);
});
test('read through legacy storage without modifying the old list or importing opens',()=>{
    for(const value of ['broken','null','{}','["oden","oden","atodama"]']){
        const db=new Map([[old,value]]),r=load(db).TownRecords;
        assert.equal(r.hasPlayed('oden'),value.startsWith('['));
        assert(!r.hasPlayed('atodama'));
        assert.equal(db.size,1);
        const f=fixture(),s=r.observe('dotweather',f.frame,()=>true);
        f.a.state=()=> 'play';f.press();
        assert(s.finish().played);assert.equal(s.finish(),null);
        assert.equal(db.get(old),value);assert.equal(db.get(prefix+'dotweather'),'1');
        assert.equal(db.get('yumaniwa.ledger.last.v1'),'dotweather');
        assert.equal(db.size,3);
        assert(load(db).TownRecords.hasPlayed('dotweather'));
    }
});
test('no play on load, untrusted click, stale document, failed visit or disposed listener',()=>{
    const r=load().TownRecords;
    for(const variant of ['load','fake','stale','failed','stopped','title']){
        const f=fixture();let valid=true;
        const s=r.observe('dotweather',f.frame,()=>valid);
        if(variant!=='title')f.a.state=()=> 'play';
        if(variant!=='load')f.press(variant!=='fake');
        if(variant==='stale')f.frame.contentDocument={};
        if(variant==='failed')valid=false;
        if(variant==='stopped')s.stop();
        assert.equal(s.finish(),null);
        assert.equal(f.events.size,0);assert(!r.hasPlayed('dotweather'));
    }
});
test('one qualified return per visit, even when persistent storage is denied',()=>{
    const r=load(undefined,true).TownRecords;
    for(const expected of [true,false,true]){
        const f=fixture(),s=r.observe('oden',f.frame,()=>true);
        f.a.hasPlayed=()=>expected;
        f.press();s.sample();assert.equal(!!s.finish(),expected);
        assert(r.hasPlayed('oden'));assert.equal(s.finish(),null);
    }
});
test('external display records once before input and returns once per visible visit',()=>{
    for(const id of ['dreamstravaganza','a-giants-amusement']){
        const r=load().TownRecords;
        for(const focused of [false,true]){
            const f=fixture();
            f.host.activeElement=focused?f.frame:null;
            let calls=0;
            const s=r.observe(id,f.frame,()=>true,()=>calls++);
            assert.equal(calls,1);
            assert.equal(r.hasPlayed(id),true);
            assert.equal(r.lastPlayed(),id);
            s.sample();
            assert.equal(s.finish().id,id);
            assert.equal(s.finish(),null);
            assert.equal(calls,1);
            assert.equal(f.events.size,0);
        }
    }
});
test('external visits require a valid visible reveal, never hidden focus or stale frames',()=>{
    for(const id of ['dreamstravaganza','a-giants-amusement']){
        for(const mode of ['hidden','invalid','stopped','revealed','stale']){
            const r=load(new Map([['yumaniwa.ledger.last.v1','oden'],[prefix+'oden','1']])).TownRecords;
            const f=fixture();
            f.host.hidden=mode!=='invalid';
            f.host.activeElement=f.frame;
            let valid=mode!=='invalid';
            const s=r.observe(id,f.frame,()=>valid);
            assert.equal(r.hasPlayed(id),false);
            if(mode==='stopped')s.stop();
            if(mode==='stale')valid=false;
            if(mode!=='hidden')f.host.hidden=false;
            f.events.get('visibilitychange')?.();
            const shown=mode==='revealed';
            assert.equal(r.hasPlayed(id),shown);
            assert.equal(!!s.finish(),shown);
            assert.equal(r.lastPlayed(),shown?id:'oden');
            assert.equal(r.hasPlayed('oden'),true);
            assert.equal(f.events.size,0);
        }
    }
});
test('all 13 local predicates require input plus the expected child state',()=>{
    const modes={
        oden:'play',ambertime:'play','by-the-way':'playing',dotweather:'play',
        steamclock:'clock','diorama-calendar':'clock',pumpoko:'play',orbit:'drift',
        'coffee-factory':'brew','rojiura-masala':'play','midnight-cola':'play',
        'junkissa-dive':'play','yakitori-wars':'play'
    };
    const r=load().TownRecords;
    for(const [id,mode] of Object.entries(modes)){
        const f=fixture();let phase='title';
        f.doc.getElementById=k=>k==='act'?{dataset:{get mode(){return phase}}}:
            {get hidden(){return phase!=='title'},classList:{contains:()=>false}};
        f.doc.body={dataset:{get entry(){return String(phase==='title')}}};
        f.win.SSE={app:{current:()=>phase}};
        f.a.state=()=>phase;f.a.canPause=()=>phase==='play';
        let notified=0;
        const s=r.observe(id,f.frame,()=>true,()=>notified++);
        f.press();s.sample();assert(!r.hasPlayed(id),id);
        phase=mode;f.press();s.sample();s.sample();assert.equal(notified,1,id);
        assert.equal(s.finish().id,id);assert.equal(f.events.size,0);
    }
});
test('cabinet and town visits share a record without sharing session qualification',()=>{
    const db=new Map(),cabinet=load(db).TownRecords,town=load(db).TownRecords;
    const f=fixture();f.a.hasPlayed=()=>true;
    const lab=cabinet.observe('oden',f.frame,()=>true,undefined,false);
    f.press();lab.finish();assert(!town.hasPlayed('oden'));
    assert.equal(db.size,0);
    const s=cabinet.observe('oden',f.frame,()=>true);
    f.press();assert(s.finish().played);assert(town.record('oden').played);
    const repeat=town.observe('oden',f.frame,()=>true);
    assert.equal(repeat.finish(),null);
    assert.equal(db.get(prefix+'oden'),'1');
    assert.equal(db.get('yumaniwa.ledger.last.v1'),'oden');
    assert.equal(town.lastPlayed(),'oden');
    assert.equal(db.size,2);
});
test('adding a non-cabinet work needs only the registry and a local play flag',()=>{
    const {WORKS,TownRecords:r}=load();
    WORKS.unshift({id:'new-work',entry:'./works/new-work/index.html',status:'preparing'});
    assert.equal(r.record('new-work'),null);
    WORKS[0].status='open';
    const f=fixture();
    assert.equal(r.record('new-work').url,'https://yumaniwa.town/?work=new-work');
    const s=r.observe('new-work',f.frame,()=>true);
    f.a.hasPlayed=()=>true;f.press();
    assert.equal(s.finish().id,'new-work');
    WORKS[0].status='hidden';
    assert.equal(r.record('new-work'),null);
});
test('a delayed start needs no second input and cannot re-stamp on exit',()=>{
    const ctx=load(),f=fixture(),pending=new Map();
    let serial=0,plays=0;
    ctx.setTimeout=fn=>{pending.set(++serial,fn);return serial};
    ctx.clearTimeout=k=>pending.delete(k);
    function tick(){
        assert.equal(pending.size,1);
        const [[key,fn]]=pending;
        pending.delete(key);fn();
    }
    f.doc.body={dataset:{entry:'true'}};
    const s=ctx.TownRecords.observe('ambertime',f.frame,()=>true,()=>plays++);
    f.press();f.press();tick();tick();
    assert.equal(ctx.TownRecords.lastPlayed(),undefined);
    f.doc.body.dataset.entry='false';
    tick();
    assert.equal(ctx.TownRecords.lastPlayed(),'ambertime');
    assert.equal(pending.size,0);
    assert(s.finish().played);assert.equal(plays,1);
});
test('hide before the next sample flushes only valid play and detaches on stop',()=>{
    for(const event of ['visibilitychange','pagehide']){
        for(const variant of ['play','title','no-input','stale','invalid','lab','stopped']){
            const r=load().TownRecords,f=fixture();
            f.doc.defaultView=f.doc;
            let valid=true,plays=0;
            const s=r.observe('dotweather',f.frame,()=>valid,()=>plays++,variant!=='lab');
            if(variant!=='no-input')f.press();
            if(variant!=='title')f.a.state=()=> 'play';
            if(variant==='stale')f.frame.contentDocument={};
            if(variant==='invalid')valid=false;
            if(variant==='stopped')s.stop();
            f.doc.hidden=true;
            f.events.get(event)?.({type:event});
            assert.equal(plays,Number(['play','lab'].includes(variant)),variant);
            assert.equal(r.hasPlayed('dotweather'),variant==='play',variant);
            s.stop();assert.equal(f.events.size,0);
        }
    }
});
test('PUMPOKO can start before releasing the primary drag',()=>{
    for(const [isPrimary,button] of [[false,0],[true,2],[true,0]]){
        const r=load().TownRecords,f=fixture();
        const s=r.observe('pumpoko',f.frame,()=>true);
        f.events.get('pointerdown')({type:'pointerdown',isTrusted:true,isPrimary,button});
        s.sample();assert(!r.hasPlayed('pumpoko'));
        f.a.state=()=> 'play';
        f.doc.hidden=true;f.events.get('visibilitychange')();
        assert.equal(r.hasPlayed('pumpoko'),isPrimary&&button===0);
        s.stop();
    }
});
