const test = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const src = require("node:fs").readFileSync(__dirname + "/../sketch.js","utf8");
function setup() {
  const data = new Map(), fail = new Set();
  const storage = {
    getItem(k){ if(fail.has("read")) throw Error(); return data.get(k) ?? null; },
    setItem(k,v){ if(fail.has(k)) throw Error(); data.set(k,v); },
    removeItem(k){ if(fail.has(k)) throw Error(); data.delete(k); }
  };
  const context = {window:{localStorage:storage}, SAVE_TUNE:{key:"h",knowledgeKey:"m",schema:3,knowledgeSchema:1},ORBIT_SAVE_NAMESPACE:"t"};
  vm.runInNewContext(src.slice(src.indexOf("  // Pair storage"),src.indexOf("  class DriftWorld"))+";this.api=orbitStore",context);
  const old=['{"schema":3,"resources":{"data":2}}','{"schema":1,"data":2}'];
  const next=old.map(s=>s.replace('":2','":0'));
  return {store:context.api,old,next,data,fail};
}
test("partial write or delete restores both originals",()=>{
  for(const erase of [true,false])for(const key of ["h","m"]){
    const {store,old,next,fail}=setup(); store.bind(store.inspect());
    store.commit(old); fail.add(key);
    assert.throws(()=>store.commit(erase?[null,null]:next));
    assert.deepEqual(Array.from(store.inspect().raw),old);
  }
});
test("unknown version, read error and stale tabs cannot write",()=>{
  const {store,old,next,data,fail}=setup();store.bind(store.inspect());store.commit(old);
  data.set("h",'{"schema":4}');assert.throws(()=>store.commit(next));
  assert.equal(store.inspect().state,"blocked");
  fail.add("read");assert.equal(store.inspect().state,"blocked");
});
test("malformed HOME preserves MEMORY and keeps original backup",()=>{
  const {store,old,data}=setup();data.set("h","{");data.set("m",old[1]);
  const view=store.inspect();assert.equal(view.state,"recover");assert.equal(view.parts[1].data,2);
  store.bind(view);store.commit(old);assert.ok([...data.values()].some(v=>v.includes('"{"')));
});
test("empty and both corrupt never have the same meaning",()=>{
  const {store,data}=setup();assert.equal(store.inspect().state,"empty");
  data.set("h","");data.set("m","bad");assert.equal(store.inspect().state,"blocked");
});
test("restart undoes a torn pair, accepts a fully persisted pair",()=>{
  for(const erase of [true,false])for(const complete of [true,false]){
    const {store,old,next,data}=setup();
    const after=erase?[null,null]:next;
    data.set("t.pending.v1",JSON.stringify({before:old,after}));
    if(!erase)data.set("h",next[0]);
    if(!complete)data.set("m",old[1]);
    else if(!erase)data.set("m",next[1]);
    assert.deepEqual(Array.from(store.inspect().raw),complete?after:old);
    assert.equal(data.has("t.pending.v1"),false);
  }
});
test("a later write in another tab cancels confirmed reset",()=>{
  const {store,old,next,data}=setup();
  store.bind(store.inspect());store.commit(old);
  const prompt=store.inspect();data.set("m",next[1]);
  assert.throws(()=>store.bind(prompt));
  assert.throws(()=>store.commit([null,null]));
  assert.equal(data.get("m"),next[1]);
});
test("failed backup cannot start recovery; full storage preserves original pair",()=>{
  const {store,old,next,data,fail}=setup();
  store.bind(store.inspect());store.commit(old);fail.add("t.pending.v1");
  assert.throws(()=>store.commit(next));assert.deepEqual(Array.from(store.inspect().raw),old);
  data.set("h","{");fail.add("t.damaged.v1");
  assert.throws(()=>store.bind(store.inspect()));assert.equal(data.get("h"),"{");
});
