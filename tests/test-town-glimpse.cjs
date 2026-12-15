'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const source = read('town-pixel.js');
const html = read('index.html');
const frame = JSON.parse(source.split('document.getElementById("artwork").srcdoc=')[1].split('.join("\\n");')[0]).join('\n');
for (const script of frame.matchAll(/<script>([\s\S]*?)<\/script>/gi)) new vm.Script(script[1]);
for (const id of ['field-note','peek-art','peek-note','aside-ghost']) assert(html.includes('id="'+id+'"'));
const elements = {};
function element() {
    const classes = new Set();
    return {hidden:true, dataset:{}, children:[], append(...items){this.children.push(...items)},
        replaceChildren(...items){this.children=items}, setAttribute(){}, removeAttribute(){},
        querySelector(selector){return elements[selector] ||= element()},
        classList:{contains:k=>classes.has(k),add:k=>classes.add(k),remove:(...keys)=>keys.forEach(k=>classes.delete(k)),
            toggle:(k,on)=>on?classes.add(k):classes.delete(k)}};
}
let target, opens=0, time=0;
const ctx = {
    document:{getElementById:id=>elements[id] ||= element(),createElement:element,
        documentElement:{lang:'ja'},addEventListener(){}},
    matchMedia:()=>({matches:false}),addEventListener(){},
    YUMANIWA_TOWN_INTERACTION:{isMoving:()=>false},YUMANIWA_ARRIVAL_READY:true,
    currentScene:'station_plaza',player:{x:160,y:272,dir:'left'},keys:{},dpad:{},TILE_SIZE:16,
    pixelDistrictReady:()=>true,canControlTownPlayer:()=>true,getNearbyTrigger:()=>target,
    townPixel:{emblem:element},TownLanguage:{text:t=>t},triggers:[],
    openStationGuideMap(){opens++;ctx.townStillness.mapOpened()}
};
ctx.window=ctx;
vm.createContext(ctx);
vm.runInContext(read('data/work-guide-meta.js'),ctx);
vm.runInContext(source.slice(source.indexOf('// Stationary observations')),ctx);
function wait(ms) {
    ctx.townStillness.step(time);
    for(let i=0;i<ms;i+=50)ctx.townStillness.step(time+=50);
}
target={id:'station_notice'};
wait(1300);
assert(elements['field-note'].hidden);
wait(100);
assert.equal(elements['field-note'].dataset.kind,'station');
ctx.player.isMoving=true;
wait(100);
assert(elements['field-note'].hidden);
ctx.player.isMoving=false;
target={id:'tourist_map',area:{x:13,y:10,w:3,h:1}};
Object.assign(ctx.player,{x:224,y:172,dir:'up'});
ctx.triggers=[target];
wait(5000);
assert.equal(opens,1);
ctx.currentScene='leisure_center_map';
target={id:'leisure_work_steamclock',workId:'steamclock'};
wait(1550);
assert(elements['interaction-hint'].classList.contains('peek'));
assert.equal(elements.img.src,'./assets/works/steamclock/ogp.jpg');
ctx.document.hidden=true;
wait(100);
assert(!elements['interaction-hint'].classList.contains('peek'));
console.log('PASS town glimpse');
