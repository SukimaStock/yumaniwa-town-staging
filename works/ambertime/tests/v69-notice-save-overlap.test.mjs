import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
const bundle = await readFile(new URL('../v69/game.js', import.meta.url),'utf8');
// Exercise actual bundled notice/save/navigation functions with a deterministic
// async storage transaction and browser-task queue. The renderer is a small
// harness of the real syncModal acknowledgement call, not a Safari claim.

function makeHarness(bundle) {
  const slice=(a,b)=>{
    const i=bundle.indexOf(a), j=bundle.indexOf(b,i);
    if(i<0||j<=i)throw Error("Missing source: "+a);
    return bundle.slice(i,j);
  };
  const notice=slice("function showGeneration()","function generationCauseText(");
  const saves=slice("async function saveCandidate(","function debugSkipMessage(");
  const select=slice("async function selectRoom(","var caskLabel =");
  const sync=slice("function syncModal()","function setTextWhenChanged(");
  const hook=sync.includes("  queueNoticeAcknowledgement();") ? "queueNoticeAcknowledgement();" :
    "acknowledgeStaffOpportunity(); acknowledgeDecisionNotice();";
  return new Function(notice+saves+select+`
    let game={operations:[],still:{phase:"ready"},generation:{id:1,phase:"review",needsNotice:true}};
    let modal=null, room="distill", preview=false, sessionActive=true, canSave=true, runtimeHalted=false;
    let lifecycleChecking=false, lifecycleParked=false, lifecycleCheckpoint=false, lifecycleEpoch=0, lifecycleRestored=false;
    let userPaused=false, elapsed=0, caskSlots=[], recentLedger={}, historyRecord={}, pendingRecall={}, recallRecord={}, recallPreview=null;
    let lastSavedText=JSON.stringify(game), committedSession={game}, lastSaveError=null;
    let disk=lastSavedText, release=null, conflicts=0, prepares=0, writes=[], tasks=[];
    const SAVE_KEY="main";
    const document={hidden:false,body:{}}; document.activeElement=document.body;
    const dialog={open:false,dataset:{},removeAttribute(){}};
    const status={textContent:""};
    const $2=id=>id==="action-dialog"?dialog:status;
    const setTimeout=fn=>{tasks.push(fn);return tasks.length;};
    const queueMicrotask=fn=>Promise.resolve().then(fn);
    const D={noticeGeneration:(s,id)=>({...s,operations:[...s.operations,"generation-notice:"+id],
      generation:{...s.generation,needsNotice:false}})};
    const generationState=()=>game.generation;
    const prepareRecall=()=>{prepares++;return {scenes:[]};};
    const recallScenePlayer={isOpen:()=>false};
    const marketUI={cancel:()=>queueMicrotask(render2)};
    const scene2={}, m0={isOpen:false,mode:"closed"}, countdown={cancel(){}};
    const offerPresentation={continue(){}};
    const prologueRooms=()=>["distill","warehouse","sales"], manualDistilling=()=>false, endTaste=async()=>true;
    let marketEditing=false, shownFillSpiritId=null, pointerInteraction=false;
    const stopClock=()=>{}, schedule=()=>{}, resetSalesStage=()=>{};
    const reconcileCaskSlots=()=>[], candidateLedger=()=>({}), candidateHistory=()=>({});
    const sessionText=next=>JSON.stringify(next);
    const noteDialogueCommit=()=>null, observeShadow=()=>{};
    const writeCandidate=(store,key,expected,value)=>store.setItem(key,value);
    const versionedStorage={pending:false,async commit(expected,write){
      if(this.pending||expected!==disk){conflicts++;throw Object.assign(Error("conflict"),{code:"conflict"});}
      this.pending=true;let next=disk;
      write({setItem(k,v){next=v;}});
      writes.push(JSON.parse(next).operations);
      try{await new Promise(resolve=>{release=resolve;});disk=next;}
      finally{this.pending=false;release=null;}
    }};
    function saveFailure(error){lastSaveError=error;canSave=false;game=committedSession.game;modal=null;}
    function restoreCommitted(){game=committedSession.game;}
    function acknowledgeStaffOpportunity(){}
    function render2(){
      if(!sessionActive||!canSave)return;
      if(!modal)showGeneration();
      if(modal){dialog.open=true;dialog.dataset.kind=modal.kind; `+hook+` }
    }
    return {selectRoom,render2,
      flush(){const ready=tasks;tasks=[];ready.forEach(fn=>fn());},
      finish(){if(!release)throw Error("No pending commit");release();},
      hidden(value){document.hidden=value;},
      stale(){disk="external record";},
      state(){return {conflicts,prepares,writes:JSON.parse(JSON.stringify(writes)),pending:versionedStorage.pending,operations:game.operations,
        disk,canSave,noticePending:modal?.noticePending,preparePending:modal?.preparePending};}
    };
  `)();
}
const drain=async()=>{for(let i=0;i<16;i++)await Promise.resolve();};
async function runRace(bundle) {
  const h=makeHarness(bundle), nav=h.selectRoom("sales");
  await drain();
  const start=h.state();
  h.flush();await drain();
  const during=h.state();
  if(during.pending)h.finish();
  await nav;await drain();
  h.flush();await drain();
  const afterNavigation=h.state();
  h.render2();h.render2();h.flush();await drain();
  if(h.state().pending)h.finish();
  await drain();h.flush();await drain();
  return {start,during,afterNavigation,final:h.state()};
}

test('room transition and first-generation review never issue concurrent saves', async()=>{
  const {start,during,afterNavigation,final}=await runRace(bundle);
  assert.deepEqual(start.writes,[[]]);
  assert.deepEqual(during.writes,[[]]);
  assert.equal(during.conflicts,0);
  assert.deepEqual(afterNavigation.writes,[[],['generation-notice:1']]);
  assert.deepEqual(final.operations,['generation-notice:1']);
  assert.deepEqual(final.writes,[[],['generation-notice:1']]);
  assert.equal(final.conflicts,0);
  assert.equal(final.prepares,1);
  assert.equal(final.canSave,true);
  assert.equal(final.pending,false);
});
test('hidden notice waits; resume acknowledges and prepares recall only once', async()=>{
  const h=makeHarness(bundle);
  h.render2();h.hidden(true);h.flush();await drain();
  assert.equal(h.state().writes.length,0);
  h.hidden(false);h.render2();h.flush();await drain();
  h.finish();await drain();h.flush();await drain();
  assert.deepEqual(h.state().operations,['generation-notice:1']);
  assert.equal(h.state().prepares,1);
  assert.equal(h.state().conflicts,0);
});
test('actual stale storage is still rejected instead of overwritten',async()=>{
  const h=makeHarness(bundle);
  h.stale();h.render2();h.flush();await drain();
  assert.equal(h.state().conflicts,1);
  assert.equal(h.state().disk,'external record');
  assert.equal(h.state().canSave,false);
});

test('final-batch lines use committed era evidence and preserve the author’s five phrases', () => {
  const start = bundle.indexOf('function finalBatchLine(');
  const end = bundle.indexOf('// Only the two transient lines', start);
  assert.ok(start >= 0 && end > start);
  const choose = new Function('GENERATIONS', bundle.slice(start, end) + ';return finalBatchLine;')(
    {lateMonths:300, hardMonths:360, matureMonths:36});
  const founder = {id:1, tenureMonths:360};
  assert.equal(choose(founder, [], 0), '長いけど、あっという間だった。');
  assert.equal(choose(founder, [], 3), 'いろんな人と出会えたな。');
  assert.equal(choose(founder, [{kind:'bottling',age:36,generationNumber:1}], 3), 'ずっと待つのも悪くなかったな。');
  assert.equal(choose({...founder,tenureMonths:312}, [], 0), 'もう少し造っていたかったな。');
  assert.equal(choose({...founder,id:2}, [{kind:'bottling',age:72,generationNumber:1}], 0),
    'あの人から受け継いだものを大事にしていこう');
});

test('missing, automatic-only, unfinished and mismatched casks use the dark entrance', () => {
  const start = bundle.indexOf('function finalCaskPortraits(');
  const end = bundle.indexOf('function finalBatchLine(', start);
  const identify = new Function('verifiedTimeline', bundle.slice(start,end) + ';return finalCaskPortraits;')(
    s => ({fillByIndex:new Map(s.operations.map((r,i)=>[i,r]))}));
  const old = {generationId:1,caskId:1,batchId:1}, first = {generationId:2,caskId:5,batchId:4},
    last = {generationId:2,caskId:12,batchId:11};
  const era = {id:2,lastCaskId:12,lastBatchId:11,lastStatus:'filled',phase:'review'};
  const state = {operations:[old,first,last]};
  const history = {generations:[{id:2,coverage:{complete:true},totals:{filled:2}}]};
  assert.deepEqual(identify(state,history,era), {first,last});
  for (const partial of [null, {generations:[]}, {generations:[{id:2,coverage:{complete:false},totals:{filled:2}}]},
    {generations:[{id:2,coverage:{complete:true},totals:{filled:3}}]}])
    assert.equal(identify(state,partial,era), null);
  for (const change of [{lastStatus:'unfinished'}, {lastStatus:'not-made'}, {lastBatchId:91}])
    assert.equal(identify(state,history,{...era,...change}), null);
});

test('a last-batch thought resumes its remaining time after a room, dialog or tab interruption', () => {
  const start = bundle.indexOf('let lastThoughtEra'), end = bundle.indexOf('function openGenerationRecall()',start);
  const h = new Function(bundle.slice(start,end) + `
    const era={id:1,phase:"last-batch",lastBatchId:null}, game={still:{phase:"ready"},decisions:[],trade:{}};
    const countdown={active:false},sessionActive=true,canSave=true,preview=false,m0={isOpen:false},sessionEpoch=1;
    let room="distill", modal=null, historyRecord=null, task=null, now=0;
    const document={hidden:false}, $2=()=>({hidden:true}), generationState=()=>era;
    const generationNewStores=()=>[], finalBatchLine=()=>"長いけど、あっという間だった。";
    const performance={now:()=>now}, clearTimeout=()=>{task=null},setTimeout=(fn,ms)=>{task={fn,at:now+ms};return 1};
    const render2=()=>finalBatchThought(era);
    return {read:render2, room(v){room=v;return render2()},modal(v){modal=v;return render2()},
      hidden(v){document.hidden=v;return render2()},started(){era.lastBatchId=9;return render2()},
      time(n){const end=now+n;while(task && task.at<=end){now=task.at;const f=task.fn;task=null;f()}now=end}};
  `)();
  const first = '長いけど、あっという間だった。', second = 'さて、最後の仕込みか。';
  assert.equal(h.read(),first);h.time(1000);
  assert.equal(h.room('sales'),'');h.time(5000);assert.equal(h.room('distill'),first);
  h.time(1000);assert.equal(h.modal({}),'');h.time(9000);assert.equal(h.modal(null),first);
  h.time(999);assert.equal(h.read(),first);h.time(1);assert.equal(h.read(),second);
  h.time(1000);assert.equal(h.hidden(true),'');h.time(10000);assert.equal(h.hidden(false),second);
  h.time(1599);assert.equal(h.read(),second);h.time(1);assert.equal(h.read(),'');
  assert.equal(h.started(),'');
});
