const assert = require("node:assert/strict");
const test = require("node:test");
const vm = require("node:vm");
const fs = require("node:fs");
const path = require("node:path");
const epoch = 1800000000000;
const series = (n, fn) => Array.from({length:n}, (_, i) => fn(i));
function forecast() {
  const n = epoch / 1000;
  return series(3, () => ({
    utc_offset_seconds: 0,
    current: {time:n, temperature_2m:7, apparent_temperature:6, wind_speed_10m:8, wind_direction_10m:90, is_day:1, weather_code:0},
    hourly: {time:series(48,i=>n+i*3600), temperature_2m:Array(48).fill(8), weather_code:Array(48).fill(0)},
    daily: {time:series(5,i=>n+i*86400), weather_code:Array(5).fill(0), temperature_2m_max:Array(5).fill(10), temperature_2m_min:Array(5).fill(3)}
  }));
}
function setup(responses, online = true) {
  const events = [], storage = new Map(), listeners = {};
  const listen = (type, fn) => { listeners[type] = fn; };
  const env = vm.createContext({
    now:epoch, calls:0, navigator:{onLine:online}, document:{visibilityState:"visible", addEventListener:listen},
    console, URLSearchParams, AbortController, addEventListener:listen,
    setTimeout(fn, ms) { env.expire = () => { env.now += ms; fn(); }; },
    clearTimeout() { env.expire = null; },
    async fetch() {
      env.calls++;
      const result = responses.shift();
      if (result instanceof Error) throw result;
      return result || Response.json(forecast());
    },
    SSE:{storage:{get:(key,d)=>storage.get(key) ?? d, set:(key,val)=>storage.set(key,val)},
      analytics:{track:name=>events.push(name)}, audio:{tone(){}}},
    DotWeatherWorld:class { setCity(){} update(){} },
  });
  vm.runInContext("window=globalThis; Date.now=()=>now", env);
  for (const file of ["dotweather-data.js","dotweather-ui.js"]) {
    vm.runInContext(fs.readFileSync(path.join(__dirname,"../works/dotweather",file),"utf8"), env, {filename:file});
  }
  const ui = new env.DotWeatherUI();
  ui.enter({});
  async function tick(ms) { env.now += ms; ui.update(0.01); await ui.weatherRequest; }
  return {ui, env, events, listeners, storage, tick};
}

test("cold network and 503 errors use deadlines, then slow down", async () => {
  const {ui,env,events,tick} = setup([Error(),Error(),new Response("",{status:503}),Error()]);
  await ui.weatherRequest;
  assert.equal(ui.getDisplayCity().description,"RETRYING");
  for (const delay of [2000,5000,15000,60000]) {
    const calls = env.calls;
    await tick(delay-1);
    assert.equal(env.calls,calls);
    await tick(1);
    assert.equal(env.calls,calls+1);
  }
  assert.equal(ui.getDisplayCity().temp,7);
  for (const name of ["Weather Initial Error","Weather Network","Weather Recovered"]) {
    assert.equal(events.filter(e=>e===name).length,1);
  }
  await tick(1800000);
  assert.equal(env.calls,6);
});

test("offline start and hidden resume do not fetch, foreground events coalesce", async () => {
  const {ui,env,listeners,tick} = setup([Error(),Error()],false);
  assert.equal(ui.getDisplayCity().description,"OFFLINE");
  await tick(65000);
  env.document.visibilityState="hidden";
  env.navigator.onLine=true;
  listeners.online();
  assert.equal(env.calls,0);
  env.document.visibilityState="visible";
  listeners.visibilitychange();
  listeners.pageshow();
  await ui.weatherRequest;
  assert.equal(env.calls,1);
  listeners.online();
  await ui.weatherRequest;
  listeners.pageshow();
  assert.equal(env.calls,2);
  await tick(5000);
  assert.equal(env.calls,3);
});

for (const [status,header,ms] of [[429,"3600",3600000],[429,null,60000],[503,new Date(epoch+120000).toUTCString(),120000]]) {
  test("manual, resume and timer respect "+status+" "+header, async () => {
    const {ui,env,tick} = setup([new Response("",{status,headers:header?{"Retry-After":header}:{}})]);
    await ui.weatherRequest;
    await tick(ms-1);
    await ui.refreshWeather({force:true,reason:"manual"});
    ui.resumeWeather();
    assert.equal(env.calls,1);
    await tick(1);
    assert.equal(env.calls,2);
  });
}

test("hung JSON body times out and recovers", async () => {
  const {ui,env,events,tick} = setup([{ok:true,json:()=>new Promise(()=>{})}]);
  await Promise.resolve();
  env.expire();
  await ui.weatherRequest;
  assert.ok(events.includes("Weather Timeout"));
  await tick(2000);
  assert.equal(ui.getDisplayCity().temp,7);
});

test("partial series retain real current values without fake forecast or cache writes", async () => {
  const batch=forecast();
  delete batch[0].hourly;
  batch[0].daily.temperature_2m_max[0]=null;
  batch[1].current.temperature_2m=null;
  const {ui,env,storage,tick} = setup([Response.json(batch)]);
  await ui.weatherRequest;
  const city=ui.getDisplayCity();
  assert.equal(city.temp,7);
  assert.equal(city.hourly.length,0);
  assert.equal(city.daily[0].dayIndex,1);
  assert.equal(ui.formatTemperature(city.high),"--");
  assert.equal(env.DotWeatherData.cityDataState(ui.cities[1]),"unavailable");
  assert.deepEqual(Object.keys(storage.get("weatherCacheV1").forecasts),["new-york"]);
  await tick(60000);
  assert.equal(ui.weatherFailures,0);
  assert.equal(ui.getDisplayCity().daily.length,5);
});

test("last complete cache survives partial update and expires after 12 hours", async () => {
  const batch=forecast();
  delete batch[0].daily;
  batch[0].current.temperature_2m=12;
  const {ui,env,storage,tick} = setup([null,Response.json(batch)]);
  await ui.weatherRequest;
  await tick(1800000);
  assert.equal(ui.getDisplayCity().temp,12);
  assert.equal(storage.get("weatherCacheV1").forecasts.tokyo.temp,7);
  env.navigator.onLine=false;
  await tick(43200001);
  assert.ok(ui.getDisplayCity().weatherUnavailable);
});

test("invalid JSON and wrong city count never attach readings", async () => {
  const {ui,tick,events} = setup([new Response("<html>"),Response.json([forecast()[0]])]);
  await ui.weatherRequest;
  await tick(60000);
  assert.equal(ui.weatherFailures,2);
  assert.ok(events.includes("Weather Invalid Data"));
  assert.ok(ui.getDisplayCity().weatherUnavailable);
});

test("foreground can recover during extended backoff without a duplicate request", async () => {
  const {ui,env,tick,listeners} = setup([Error(),Error(),Error(),Error()]);
  await ui.weatherRequest;
  for (const ms of [2000,5000,15000]) await tick(ms);
  assert.equal(env.calls,4);
  listeners.pageshow();
  listeners.visibilitychange();
  await ui.refreshWeather({force:true,reason:"manual"});
  assert.equal(env.calls,5);
  assert.equal(ui.getDisplayCity().temp,7);
});

test("partial readings reach the normal 30 minute cache label without becoming demo data", async () => {
  const batch=forecast();
  delete batch[0].daily;
  const {ui,env,tick}=setup([Response.json(batch)]);
  await ui.weatherRequest;
  env.navigator.onLine=false;
  await tick(1800000);
  assert.equal(ui.getDisplayCity().description,"CACHED 30M AGO");
  assert.equal(ui.getDisplayCity().temp,7);
  assert.equal(ui.getDisplayCity().daily.length,0);
});
