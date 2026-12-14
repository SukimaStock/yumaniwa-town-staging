const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ctx = {
  document: { addEventListener() {} }, addEventListener() {},
  SSE: {}, CodeaLite: { state: {} },
};
ctx.window = ctx;
vm.createContext(ctx);
for (const module of ['data', 'pixel', 'world', 'wind', 'ui', 'rain', 'showers', 'moon',
  'rainbow', 'clearclouds', 'viewmode', 'scenery', 'atmosphere']) {
  const filename = path.join(__dirname, '..', 'dotweather-' + module + '.js');
  vm.runInContext(fs.readFileSync(filename, 'utf8'), ctx, { filename });
}

const data = ctx.DotWeatherData;
const sky = ctx.DotWeatherAtmosphere;
function forecast(code, speed = 10) {
  const t = 1797206400;
  return data.normalizeForecastForTest(data.cityById('tokyo'), {
    current: { time: t, temperature_2m: 12, apparent_temperature: 11, weather_code: code,
      is_day: 1, wind_speed_10m: speed, wind_direction_10m: 240 },
    utc_offset_seconds: 32400,
    hourly: { time: Array.from({ length: 24 }, (_, i) => t + i * 3600),
      temperature_2m: Array(24).fill(12), weather_code: Array(24).fill(code) },
    daily: { time: Array.from({ length: 5 }, (_, i) => t + i * 86400),
      temperature_2m_min: Array(5).fill(7), temperature_2m_max: Array(5).fill(15),
      weather_code: Array(5).fill(code) },
  }, t * 1000);
}

function expectProfile(city, type, level = 0) {
  const actual = sky.profile(city);
  assert.deepEqual([actual.type, actual.level], [type, level], city.description);
}

test('all accepted forecast codes keep their visual category and strength when cached', () => {
  const cases = [
    [[0], 'clear'], [[1], 'fair'], [[2], 'part'], [[3], 'over'], [[45, 48], 'fog'],
    [[51], 'mist', 1], [[53, 55], 'mist', 2], [[56, 57], 'ice', 2],
    [[61], 'rain', 3], [[63], 'rain', 4], [[65], 'heavy', 5], [[66, 67], 'ice', 4],
    [[80], 'shower', 4], [[81, 82], 'shower', 5], [[71], 'snow', 1], [[73, 77], 'snow', 2],
    [[75], 'blizzard', 3], [[85, 86], 'flurry', 2], [[95, 96, 97, 99], 'storm', 5],
  ];
  for (const [codes, type, level] of cases) {
    for (const code of codes) {
      const city = forecast(code);
      expectProfile(city, type, level);
      expectProfile({ ...city, description: 'CACHED 42M AGO', weatherDescription: city.description }, type, level);
    }
  }
  for (const code of [0, 1]) expectProfile(forecast(code, 42), 'wind');
  expectProfile({ weather: 'cloudy', description: 'CLOUDY' }, 'cloud');
});

test('staging debug overrides take precedence over a cached description', () => {
  for (const [description, type, level] of [
    ['DRIZZLE', 'mist', 2], ['LIGHT RAIN', 'rain', 3], ['RAIN', 'rain', 4],
    ['HEAVY RAIN', 'heavy', 5], ['SHOWERS', 'shower', 4],
  ]) {
    expectProfile({ weather: 'rain', description: 'DEBUG ' + description,
      weatherDescription: 'FREEZING RAIN' }, type, level);
  }
});

test('grading leaves clear sky and shared palettes intact at every time of day', () => {
  for (const timeOfDay of ['dawn', 'day', 'dusk', 'night']) {
    const original = ctx.DotWeatherWorldStyles[timeOfDay];
    const before = JSON.stringify(original);
    const grade = code => sky.style({ ...forecast(code), timeOfDay }, original);
    assert.equal(grade(0), original);
    for (const code of [2, 3, 45, 61, 65, 71, 75, 95]) {
      const style = grade(code);
      assert.notDeepEqual(Array.from(style.top), Array.from(original.top));
      for (const v of [...style.top, ...style.bottom, ...style.haze]) {
        assert.ok(Number.isInteger(v) && v >= 0 && v <= 255);
      }
    }
    assert.equal(grade(3).starAlpha, 0);
    assert.equal(grade(3).moonAlpha, 0);
    assert.equal(JSON.stringify(original), before);
  }
});
