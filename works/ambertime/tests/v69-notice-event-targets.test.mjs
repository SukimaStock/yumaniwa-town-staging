import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
const src = readFileSync(new URL('../v69/game.js', import.meta.url),'utf8');
const slice = (a,b) => src.slice(src.indexOf(a),src.indexOf(b,src.indexOf(a)));
const D = {staffOpportunities:s => s.opportunities ?? []};
const events = new Function('selectedTownEvents','D','SHOPS4','STORE_CANDIDATES','tradingPartner','jobName',
  slice('function automaticEvents(', 'function noticeText(')+'return automaticEvents;')(
    ()=>[],D,[],[{id:'corner',name:'酒店'}],()=>null,k=>k);
const inventory = new Function('placementMode','storeMarketMode','regionalDeliveryMode',
  slice('function placementInventory(', 'var placementMode,')+'return placementInventory;')(s=>!!s.placement,()=>false,()=>false);
const current = new Function('placementInventory','D',
  slice('function noticeEventCurrent(', 'var automaticNews =')+'return noticeEventCurrent;')(inventory,D);
const text = new Function(slice('function noticeText(', '// Local v59: prologue')+'return noticeText;')();
const before = {core:{month:10,casks:[],products:[]},releases:[],freeAging:{version:1},usual:{reservation:{status:'active'}}};

test('manual releases stay silent; aggregate only current automated releases, once',()=>{
 const after = structuredClone(before);
 after.core.month++;
 after.releases = [{id:10,productId:1},{id:11,productId:2}];
 after.core.products = [{id:1,stock:8,sold:0},{id:2,stock:6,sold:0}];
 after.automation = {lastBottlings:after.core.products.map(p=>({productId:p.id,month:11,count:p.stock}))};
 after.core.casks = [{id:2,litres:77}];
 assert.deepEqual(events(before,after),[]);
 const all = events(before,after,undefined,undefined,true);
 const bottles = all.filter(e=>e.kind==='bottled');
 assert.equal(text(bottles),'ビン詰め完了 14本');
 after.placement = {retailByProduct:{1:8}};
 const eligible = () => bottles.filter(e=>current(e,after));
 assert.equal(text(eligible()),'ビン詰め完了 6本');
 after.core.products[1].sold++;
 assert.deepEqual(eligible(),[]);
 const filled = all.find(e=>e.kind==='filled');
 assert.ok(current(filled,after));
 after.core.casks[0].litres = 60;
 assert.equal(current(filled,after),false);
 after.core.casks = [];
 assert.equal(current(filled,after),false);
});
test('resolved, replaced and hired invitations lose their specific target',()=>{
 const state = {...before,shop:{offer:{shopId:'department',id:4}},opportunities:[{kind:'supply'}],
   regionalPartners:{offers:[{id:9,partnerId:'port',status:'pending'}]},
   localDistribution:{offers:[{id:3,storeId:'corner',status:'pending'}]}};
 const notices = events(before,state);
 assert.equal(notices.length,4);
 assert.ok(notices.every(e=>current(e,state)));
 state.shop.offer.id++;
 state.opportunities = [];
 state.regionalPartners.offers[0].status='declined';
 state.localDistribution.offers[0].status='accepted';
 assert.ok(notices.every(e=>!current(e,state)));
});
