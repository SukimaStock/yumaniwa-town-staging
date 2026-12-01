import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';

async function run(bundle,html,assert) {
  const extract=(start,end)=>{const a=bundle.indexOf(start),b=bundle.indexOf(end,a);assert(a>=0&&b>a,start);return bundle.slice(a,b);};
  const eq=(a,b,msg)=>assert(Object.is(a,b),msg+': '+a+' != '+b);
  const results=[];
  const check=async(name,fn)=>{await fn();results.push(name);};
  const geometry=extract('var pointerCss = TOOL_GEOMETRY.pointerCss;','var DistillToolInput = class');
  const input=extract('var DistillToolInput = class','\n};')+'\n};';
  const pointerCss=new Function('return '+bundle.match(/pointerCss:\s*(\{[^}]+\})/)[1])();
  const Tool=new Function('TOOL_GEOMETRY',geometry+input+'\nreturn DistillToolInput;')({pointerCss,travel:100});
  function fixture(mode){
    let view={visible:true,glassEnabled:true,glassMode:mode,glassPosition:mode==='start'?1:0,glassTravel:100,leverEnabled:true,leverDown:false};
    const actions=[],frames=[];let resolve;
    const node={addEventListener(){},removeEventListener(){},setPointerCapture(){},hasPointerCapture(){return true;},releasePointerCapture(){}};
    const tool=new Tool({root:node,lever:node,glass:node,read:()=>view,onAction:kind=>{actions.push(kind);return new Promise(r=>resolve=r);},onChange:v=>frames.push(v)});
    const event=(x,y=0)=>({pointerId:1,isPrimary:true,button:0,clientX:x,clientY:y,preventDefault(){}});
    return {tool,node,actions,frames,event,resolve:async(success=true)=>{resolve(success);await Promise.resolve();await Promise.resolve();},setView:v=>{view={...view,...v};tool.update(view);}};
  }
  for(const mode of ['start','stop']) await check('glass '+mode+': short gesture commits once and holds until save',async()=>{
    const f=fixture(mode),sign=mode==='start'?-1:1;
    f.tool.down('glass',f.node,f.event(100));f.tool.move(f.event(100+sign*9));
    eq(f.actions.length,1,'intent');eq(f.frames.at(-1).glassOffset,sign*9,'hold offset');
    f.tool.up(f.event(100+sign*11));f.tool.commit('glass');eq(f.actions.length,1,'no duplicate');
    f.setView({glassPosition:mode==='start'?0:1,glassMode:mode==='start'?'stop':'start'});
    eq(f.frames.at(-1).glassOffset,sign*9,'no pre-save rollback');
    await f.resolve();eq(f.frames.at(-1).glassOffset,null,'end offset');eq(f.tool.glassCommitPending,false,'pending cleared');f.tool.destroy();
  });
  await check('wrong direction, vertical, cancelled gestures do not commit',()=>{
    for(const [x,y,cancel] of [[109,0,false],[100,8,false],[97,0,true]]){
      const f=fixture('start');f.tool.down('glass',f.node,f.event(100));f.tool.move(f.event(x,y));
      if(cancel)f.tool.cancel();else f.tool.up(f.event(x,y));
      eq(f.actions.length,0,'invalid drag');eq(f.frames.at(-1).glassOffset,null,'reset');f.tool.destroy();
    }
  });
  await check('tap and retry after failed save',async()=>{
    const f=fixture('start');f.tool.down('glass',f.node,f.event(100));f.tool.up(f.event(100));
    eq(f.actions.length,1,'tap');await f.resolve(false);eq(f.tool.glassCommitPending,false,'retry available');f.tool.commit('glass');eq(f.actions.length,2,'retry');await f.resolve();f.tool.destroy();
  });
  await check('lever still requires full downward movement',()=>{
    const f=fixture('start');f.tool.down('lever',f.node,f.event(100));f.tool.up(f.event(100,20));eq(f.actions.length,0,'short');
    f.tool.down('lever',f.node,f.event(100));f.tool.up(f.event(100,40));eq(f.actions[0],'lever','full');f.tool.destroy();
  });
  await check('staff: unlocked without proposal is hidden; pending/seen/hired remain accessible',()=>{
    const access=extract('function roomStaffAccess(room2,','// run18/src/ambertime/staff-encounter-view.mjs');
    const gate=extract('function staffOfferNoticed(s, job)','function showStaffOpportunity(');
    const game={staffProgression:{distill:{noticed:false},bottling:{noticed:false}},autoSupply:{opportunityNoticed:false},eligible:[]};
    const statuses={distill:{unlocked:true,hired:false},bottling:{unlocked:true,hired:false},supply:{unlocked:true,hired:false}};
    const D={staffOpportunities:s=>s.eligible.map(kind=>({kind}))};
    const api=new Function('D','game','jobStatus',access+gate+'return {staffOfferAvailable,staffOfferNoticed,roomStaffAccessForGame,staffOfferModal};')(D,game,job=>statuses[job]);
    for(const [room,job] of [['distill','distill'],['warehouse','bottling'],['sales','supply']]){
      eq(api.roomStaffAccessForGame(room,statuses),null,'early UI '+job);eq(api.staffOfferModal(job),null,'early modal');
      game.eligible=[job];eq(api.roomStaffAccessForGame(room,statuses).job,job,'proposal');eq(api.staffOfferModal(job).noticePending,true,'pending');
      game.eligible=[];if(job==='supply')game.autoSupply.opportunityNoticed=true;else game.staffProgression[job].noticed=true;
      eq(api.staffOfferModal(job).noticePending,false,'seen');statuses[job].hired=true;eq(api.roomStaffAccessForGame(room,statuses).job,job,'hired');eq(api.staffOfferModal(job),null,'no duplicate');
    }
  });
  await check('department: single confirmation, no preview mutation, insufficient stock blocks',()=>{
    const source=extract('function departmentOfferCandidate(s, productId)','function departmentDestination(');
    const game={releases:[{id:1,productId:2,age:36}],core:{products:[{id:2,stock:6}]},productsById:{2:{listed:false}}},modal={};
    let observed=0;
    const native={listBottles:(s,id)=>({...s,productsById:{...s.productsById,[id]:{listed:true}}})};
    const D={listBottles:(s,id)=>{observed++;return native.listBottles(s,id);},shopOfferQuote:(s,id)=>({ok:s.productsById[id].listed&&s.core.products[0].stock>=5,reason:'5本以上の在庫が必要です。',selectionId:'one'}),storeMarketMode:()=>false};
    const button=(label,action)=>'<button data-action="'+action+'">'+label+'</button>';
    const f=new Function('D','partner_orders_exports','game','modal','button','esc12','releaseTag','ageLabel','offerTarget','displayReason',source+'return {departmentOfferCandidate,departmentOfferInventory};')(D,native,game,modal,button,String,String,String,()=>'',String);
    const offer={sourceReleaseId:1};let markup=f.departmentOfferInventory(offer);
    eq((markup.match(/shop-accept-deliver/g)||[]).length,1,'one confirm');assert(!markup.includes('shop-start-sale'),'no separate list');
    eq(game.productsById[2].listed,false,'no mutation');eq(observed,0,'quote not observed');eq(f.departmentOfferCandidate(game,2).productsById[2].listed,true,'candidate');eq(observed,1,'confirmed operation observed');
    game.productsById[2].listed=true;eq(f.departmentOfferCandidate(game,2),game,'listed unchanged');game.core.products[0].stock=4;
    markup=f.departmentOfferInventory(offer);assert(!markup.includes('shop-accept-deliver'),'blocked');assert(markup.includes('shop-offer-sales'),'recovery');
    assert(bundle.includes('D.acceptShopDelivery(departmentOfferCandidate(s, id3), id3, n, target.shopId, target.offerId)'),'atomic path');
  });
  await check('CSS outline, switch and short label',()=>{
    assert(!html.includes('box-shadow:inset 0 0 0 var(--pixel) var(--at-selected)'),'single outline');
    assert(html.includes('min-width:calc(48px + 12px + 3em + 24px + 2 * var(--pixel));max-width:100%;text-align:left;white-space:nowrap'),'compact switch');
    assert(html.includes('.delegation-switch>span:last-child{min-width:3em;white-space:nowrap;overflow-wrap:normal;word-break:keep-all;writing-mode:horizontal-tb}'),'nowrap label');
    assert(!bundle.includes('["グラスで受ける範囲",'),'short labels');
  });
  return results;
}

test('v69 follow-up controls: bundle excerpts with isolated dependencies', async()=>{
  const bundle=await readFile(new URL('../v69/game.js',import.meta.url),'utf8');
  const html=await readFile(new URL('../index.html',import.meta.url),'utf8');
  assert.equal((await run(bundle,html,assert)).length,8);
});
