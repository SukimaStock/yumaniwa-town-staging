import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';

const code = readFileSync(new URL('../v69/game.js', import.meta.url), 'utf8');
const start = code.indexOf('function scopedNotices(');
const end = code.indexOf('// run18/src/ambertime/notice-motion.mjs', start);
const queue = new Function('noticeText', code.slice(start,end) + ';return scopedNotices;')(rows => rows.map(r => r.text).join('・'));
function fixture() {
  const h = {time:0, room:'sales', month:50, safe:true, valid:new Set(), shown:[]};
  h.queue = queue({room:()=>h.room, month:()=>h.month, now:()=>h.time, safe:()=>h.safe,
    eventCurrent:e=>!e.target||h.valid.has(e.target), show:t=>h.shown.push(t), hide(){},
    setTimer:()=>1,clearTimer(){}});
  return h;
}
const item = (id,props={}) => ({id,text:id,kind:'message',...props});

test('a handled release never resurfaces after shop dialogue or two minutes away',()=>{
  const h=fixture(), q=h.queue;
  h.valid.add(12);
  q.push([item('shop:1',{kind:'shop',entry:{}})]);
  q.push([item('bottle:12',{freshness:'recent',target:12})]);
  h.valid.clear(); q.update();
  assert.equal(q.active,null);
  assert.deepEqual(q.inspect().pending,[]);
  q.push([item('manual-feedback')]);
  h.safe=false; q.update();
  h.room='warehouse';h.time+=120000;h.safe=true;q.update();
  assert.equal(q.active,null);
  assert.equal(h.shown.filter(t=>t==='manual-feedback').length,1);
});

test('one blocked operation drops, newer operations replace older ones, active aggregates shrink',()=>{
  const h=fixture(),q=h.queue;
  h.safe=false;q.push([item('no-stock')]);h.safe=true;q.update();
  assert.deepEqual(h.shown,[]);
  q.push([item('one')]);q.push([item('two')]);assert.equal(h.shown.at(-1),'two');
  q.invalidateOperations(); assert.equal(q.active,null);
  h.valid.add(1);h.valid.add(2);
  q.push([item('A',{target:1,freshness:'recent'}),item('B',{target:2,freshness:'recent'})]);
  h.valid.delete(1);q.update();assert.equal(h.shown.at(-1),'B');
  h.month++;q.update();assert.equal(q.active,null);
});

test('a hidden but unresolved offer survives, while resolved offers and old anniversary lines expire',()=>{
  const h=fixture(),q=h.queue;
  h.safe=false;h.valid.add(1);h.valid.add(2);
  q.push([item('accepted',{freshness:'offer',target:1}),item('open',{freshness:'offer',target:2})]);
  h.valid.delete(1);h.time+=120000;h.room='warehouse';h.safe=true;q.update();
  assert.equal(h.shown.at(-1),'open');
  q.clear();q.push([item('anniversary:20')]);h.safe=false;q.update();
  h.time+=120000;h.safe=true;q.update();assert.equal(q.active,null);
});

test('simultaneous offers expose only the destination named on screen',()=>{
  const h=fixture(),q=h.queue;
  q.push([item('department',{freshness:'offer'}),item('staff',{freshness:'offer'})]);
  assert.equal(h.shown.at(-1),'staff');
  assert.deepEqual(q.events.map(e=>e.id),['staff']);
});
