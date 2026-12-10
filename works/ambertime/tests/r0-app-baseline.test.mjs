import {caskSlotIndex} from '../canvas-layout.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {cutBrowser} from './v69-cut-browser.mjs';
import {verifyEconomyPublication} from './v69-economy-boundary-browser.mjs';
import {registerMonthlyEconomy} from './v69-month-economy-browser.mjs';
const BASE='8fab526aec22a83b73147225c99e88e48188586e';
const read=(file,base=false)=>base?execFileSync('git',['show',BASE+':works/ambertime/'+file],{encoding:'utf8',maxBuffer:4e6}):fs.readFileSync(new URL('../'+file,import.meta.url),'utf8');
function canvasTrace(source){let time=100,clears=0;const calls=[],attrs={},node={setAttribute:(k,v)=>{attrs[k]=v;}};
 const document={hidden:false,getElementById:()=>node},context={caskSlotIndex,document,performance:{now:()=>time}};vm.createContext(context);vm.runInContext(source.replace(/^import[^\n]*\n/gm,'').replace('export class CanvasScene','globalThis.Scene=class CanvasScene'),context);
 const scene=Object.create(context.Scene.prototype),worldCtx=new Proxy({},{get:(obj,key)=>key==='clearRect'?()=>clears++:(...args)=>calls.push([key,...args]),set:(obj,key,value)=>{calls.push(['set',key,value]);return true;}});
 Object.assign(scene,{worldCtx,root:{dataset:{}},view:{room:'warehouse',casks:[{id:1,selected:true}],products:[],timeStatus:'停止'},layout:{floorY:300,shelf:{x:30,y:60,w:300,h:120,rails:[90,150]},caskSlots:[],productSlots:[]},reducedMotion:{matches:false},arrival:{room:null,ids:[],staticIds:[]},fontSettled:true,suspended:false,frame:0,drawTimeBar(){calls.push(['timebar']);}});
 const out=[],sample=label=>out.push({label,clears,paint:createHash('sha256').update(JSON.stringify(calls)).digest('hex'),attrs:{...attrs},progress:scene.view.monthProgress??null});
 scene.drawWorld();sample('initial-warehouse');scene.drawWorld();sample('same-cache');time=1000;scene.drawWorld();sample('warehouse-no-blink');scene.view.room='sales';scene.view.products=[{id:1,selected:true}];scene.drawWorld();sample('sales-selection');time=1900;scene.drawWorld();sample('sales-blink');scene.view.products[0].selected=false;scene.drawWorld();sample('selection-cleared');scene.drawWorld();sample('same-cleared-cache');scene.reducedMotion.matches=true;scene.drawWorld();sample('reduced-motion');scene.layout.floorY=315;scene.drawWorld();sample('layout-change');scene.arrival={room:'sales',ids:[],staticIds:[1]};scene.drawWorld();sample('arrival-change');
 for(const [label,state] of [['visible',{}],['hidden',{hidden:true}],['suspended',{suspended:true}],['queued-frame',{frame:1}],['font-pending',{fontSettled:false}]]){document.hidden=false;Object.assign(scene,{suspended:false,frame:0,fontSettled:true});if('hidden'in state)document.hidden=state.hidden;else Object.assign(scene,state);scene.updateProgress(.25);sample(label);}
 return {out,clears};
}
test('Canvas cache invalidation and progress accessibility/hidden/frame behavior match R0 baseline, not source text',()=>{
 const current=canvasTrace(read('canvas-scene.mjs')),base=canvasTrace(read('canvas-scene.mjs',true));assert.deepEqual(current,base);
 const rows=current.out,at=label=>rows.find(r=>r.label===label);assert.equal(at('same-cache').clears,at('initial-warehouse').clears);assert.equal(at('warehouse-no-blink').clears,at('same-cache').clears);assert(at('sales-blink').clears>at('sales-selection').clears);assert.equal(at('same-cleared-cache').clears,at('selection-cleared').clears);assert.equal(at('hidden').paint,at('visible').paint);assert.equal(at('visible').attrs['aria-valuenow'],'25');assert.equal(at('font-pending').progress,.25);
});
// No.25 covers encoding/quota for these two routes. Here the same guards
// exercise a stale tab and refused readback as well as confirmed publication.
cutBrowser('H1-B2 generic and market actions publish only after saved success and roll back every failed write',
 (open, context) => verifyEconomyPublication(open, context, {modes:['ok','conflict','refuse']}),
 {engine:process.env.AMBER_ECONOMY_ENGINE ?? 'chromium', timeout:180000});
registerMonthlyEconomy('H1-B2 scheduled months preserve the last committed game and clock for every mode on write failure');
