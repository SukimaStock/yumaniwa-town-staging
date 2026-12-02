import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';

const bundle=await readFile(new URL('../v69/game.js',import.meta.url),'utf8');
const start=bundle.indexOf('function successorLine('), end=bundle.indexOf('// Only the current session owns',start);
assert.ok(start>0 && end>start);
const {successorLine,inheritedTasteLine,committedHistoryLine}=new Function('GENERATIONS',
  bundle.slice(start,end)+';return {successorLine,inheritedTasteLine,committedHistoryLine};')({shopMonths:120,lateMonths:300});
const predecessor={id:2,startedMonth:310,endedMonth:610,lastStatus:'filled',lastCaskId:79};
const state={seed:1,core:{month:614,totals:{bottlesSold:0}},operations:[],releases:[],
  generations:{active:{id:3,startedMonth:610},completed:[predecessor]}};
const history={events:[{kind:'generation-start',generationNumber:1,month:0}],
  generations:[{id:2,coverage:{complete:true}}],caskOrigins:[{caskId:41,generationId:1},{caskId:79,generationId:2}]};

test('same evidence gives the same succession line; relationships require corresponding history',()=>{
  const choices=(s,h)=>Array.from({length:12},(_,seed)=>successorLine({...s,seed},h));
  assert.equal(successorLine(state,history),successorLine(structuredClone(state),structuredClone(history)));
  assert.ok(choices(state,{}).every(t=>t==='まさか自分がここに立つとはな。'));
  const unproven=choices(state,history).join('');
  assert.doesNotMatch(unproven,/届けてもらう|好きだった|一人で立つ/);
  const careers={...state,marketRules:{ledgers:{retail:{result:{sold:2}}}},operations:[{key:'regional-deliver'},{key:'hire-auto-supply-staff'}]};
  const proven=choices(careers,history).join('');
  for(const line of ['小さい頃は','届けてもらう','好きだった','一人で立つ'])assert.ok(proven.includes(line));
  assert.equal(successorLine({...state,generations:{completed:[{...predecessor,endedMonth:320}]}},history),'まさか自分がここに立つとはな。');
});
test('tasting distinguishes the previous, earlier, current and unknown cask owners',()=>{
  assert.equal(inheritedTasteLine(history,3,41),'まだ残っていたんだな。');
  assert.equal(inheritedTasteLine(history,3,79),'あの人が造ったお酒か。');
  for(const t of [inheritedTasteLine(history,2,79),inheritedTasteLine(history,3,81),inheritedTasteLine({},3,41)])
    assert.equal(t,'');
});
test('only fresh committed releases and deliveries with sufficient provenance produce a line',()=>{
  const release={id:17,caskId:79,brandId:2};
  const next={...state,operations:[{key:'bottle-counted-branded',value:{id:79}}],releases:[release]};
  assert.equal(committedHistoryLine(state,next,history),'どんな気持ちで造ったのかな。');
  const later={...next,releases:[{...release,caskId:41}]};
  const older={kind:'bottling',generationNumber:1,releaseId:1,brandId:2}, prior={...older,generationNumber:2,releaseId:8};
  assert.equal(committedHistoryLine(state,later,{...history,events:[prior]}),'この名前、残しておこう。');
  assert.equal(committedHistoryLine(state,later,{...history,events:[older,prior]}),'');
  assert.equal(committedHistoryLine(state,later,{}),'');
  assert.equal(committedHistoryLine(next,next,history),'');
  const delivery={...state,operations:[{key:'regional-deliver',value:{contractId:'a',partnerId:'b',receipt:{count:1}}}],
    regionalPartners:{contracts:[{id:'a',partnerId:'b',startedMonth:90}]}};
  assert.equal(committedHistoryLine(state,delivery,history),'長い付き合いなんだな。');
  delivery.regionalPartners.contracts[0].startedMonth=610;
  assert.equal(committedHistoryLine(state,delivery,history),'');
});
test('anniversaries require a verified founding month and the actual transition',()=>{
  for(const [month,line] of [[360,'いつの間にか、古い蒸留所になったな。'],[600,'昔から飲んでくれている人もいるんだろうな。'],
    [1200,'100年前も、ここでお酒を造っていたのか。'],[2400,'ここだけは、あまり変わらないな。']]){
    const before={...state,core:{month:month-1}};
    const next={...state,operations:[{key:'month'}],marketRules:{ledgers:{retail:{result:{sold:1}}}},core:{month,totals:{bottlesSold:12}}};
    assert.equal(committedHistoryLine(before,next,history),line);
    assert.equal(committedHistoryLine({...before,core:{month}},next,history),'');
    assert.equal(committedHistoryLine(before,next,{}),'');
  }
});

test('a hidden room pauses the two arrival lines and replacement of the session leaves no late update',()=>{
  const a=bundle.indexOf('let arrival = null'), b=bundle.indexOf('function rememberHistoryLine(',a);
  const setup=new Function(bundle.slice(a,b)+`
    let room="distill", modal=null, sessionActive=true,canSave=true,preview=false,runtimeHalted=false;
    const game={generations:{active:{id:3}},still:{phase:"ready"},decisions:[],trade:{}},historyRecord=null;
    const document={hidden:false,addEventListener(){}},m0={isOpen:false},countdown={active:false};
    const $2=()=>({hidden:true}),recallScenePlayer={isOpen:()=>false};
    let now=0,task=null; const performance={now:()=>now};
    const setTimeout=(fn,ms)=>{task={fn,at:now+ms};return 1},clearTimeout=()=>{task=null};
    const message=()=>{},successorLine=()=>"まさか自分がここに立つとはな。", render2=()=>arrivalThought();
    return {start:enterNextGeneration,read:render2,hide(v){document.hidden=v;return render2()},
      reset(){pauseArrival();arrival=null}, advance(ms){const end=now+ms;
        while(task && task.at<=end){now=task.at;const fn=task.fn;task=null;fn()} now=end}};
  `)();
  setup.start();assert.equal(setup.read(),'まさか自分がここに立つとはな。');
  setup.advance(2000);assert.equal(setup.hide(true),'');setup.advance(15000);
  assert.equal(setup.hide(false),'まさか自分がここに立つとはな。');
  setup.advance(1200);assert.equal(setup.read(),'さて、何から始めようかな。');
  setup.reset();setup.advance(15000);assert.equal(setup.read(),'');
});
