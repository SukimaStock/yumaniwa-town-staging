const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
function load() {
  const draws = [];
  const context = vm.createContext({
    DotWeatherPixel: { drawText: (label,x,y,options)=>draws.push(options) },
    addEventListener(){}, BEGAN:0, MOVING:1, ENDED:2, CANCELLED:3
  });
  context.window = context;
  for (const part of ['ui','menu']) vm.runInContext(fs.readFileSync(path.join(__dirname,'../dotweather-'+part+'.js'),'utf8'),context);
  const ui = Object.create(context.DotWeatherUI.prototype);
  return {ui, draws};
}
test('weather lettering keeps lows distinct from highs on bright and dark skies',()=>{
  const {ui, draws} = load();
  const city={temp:9,low:8,high:12};
  for (const timeOfDay of ['night','day']){
    const sky = timeOfDay==='night'?[18,27,63]:[145,181,204];
    Object.assign(ui,{getDisplayCity:()=>({...city,timeOfDay}),getTransitionView:()=>null,
      world:{getStyle:()=>({top:sky,bottom:sky}),draw(){}},drawHeader(){},drawDaily(){},drawHourly(){},drawFooter(){},drawDitherTransition(){}});
    ui.draw();
    const [current,low,high] = draws.splice(0);
    assert.notDeepEqual(low.color,high.color);
    assert.ok(current.alpha>high.alpha && high.alpha>low.alpha);
    assert.equal(current.color[0]>200,timeOfDay==='night');
  }
});
test('drag and tap reorder commit once, keeping the active id, cancellation discards',()=>{
  const {ui}=load(), saved=[];
  Object.assign(ui,{menuOpen:true,panelMode:'cities',cityIndex:1,cityIds:['a','b','c'],
    getCity(){return this.cities[this.cityIndex]},refreshCities(){this.cities=this.cityIds.map(id=>({id}))},
    saveCityState(id){saved.push(id)}});
  ui.refreshCities();
  const touch=(state,i)=>ui.touch({state,x:45,y:473-i*44});
  touch(0,0);touch(1,2);touch(3,2);
  assert.deepEqual(saved,[]);
  touch(0,0);touch(1,2);touch(2,2);
  assert.deepEqual(ui.cityIds,['b','c','a']);
  assert.equal(ui.getCity().id,'b');
  touch(0,2);touch(2,2);touch(0,0);touch(2,0);
  assert.deepEqual(ui.cityIds,['a','b','c']);
  assert.deepEqual(saved,['b','b']);
});
