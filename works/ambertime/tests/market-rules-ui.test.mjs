import test from 'node:test';
import assert from 'node:assert/strict';
import {checkDelivery} from './v69-delivery.mjs';
import {commitMarketRulesUpdate} from '../market-ui.mjs';
function storage(){const data=new Map([['formal','old-exact-envelope']]);return {data,getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};}
test('explicit sales update keeps exact prior envelope and only then writes formal candidate',()=>{const s=storage(),order=[];const write=s.setItem;s.setItem=(k,v)=>{order.push(k);write(k,v);};const r=commitMarketRulesUpdate(s,'formal','old-exact-envelope','new-envelope');assert.equal(s.getItem(r.backupKey),'old-exact-envelope');assert.equal(s.getItem('formal'),'new-envelope');assert.deepEqual(order,[r.backupKey,'formal']);});
test('backup exception/refused backup leaves the formal record untouched',()=>{for(const kind of ['throw','refuse']){const s=storage();s.setItem=()=>{if(kind==='throw')throw Error('quota');};assert.throws(()=>commitMarketRulesUpdate(s,'formal','old-exact-envelope','new-envelope'));assert.equal(s.getItem('formal'),'old-exact-envelope');}});
test('concurrent save before or during backup cannot be overwritten',()=>{const s=storage();assert.throws(()=>commitMarketRulesUpdate(s,'formal','stale','new'));assert.equal(s.getItem('formal'),'old-exact-envelope');const write=s.setItem;s.setItem=(k,v)=>{write(k,v);write('formal','other-tab');};assert.throws(()=>commitMarketRulesUpdate(s,'formal','old-exact-envelope','new'));assert.equal(s.getItem('formal'),'other-tab');});
test('formal write failure retains durable pre-boundary backup',()=>{const s=storage(),write=s.setItem;s.setItem=(k,v)=>{if(k==='formal')throw Error('quota');write(k,v);};assert.throws(()=>commitMarketRulesUpdate(s,'formal','old-exact-envelope','new'));assert.equal(s.getItem('formal'),'old-exact-envelope');assert.equal([...s.data].filter(([k])=>k.includes('before-market-rules')).length,1);});
test('main entry and all main projection readers refresh the new rules closure',()=>{
  checkDelivery(['normalShopOrders','createMarketUI','commitMarketRulesUpdate','enableMarketRules',
    'nearbyComparisonFacts','generationSummaryView','recentLedgerView','buildReleaseLedger'],
    ['#market-board','.market-hand-list']);
});
