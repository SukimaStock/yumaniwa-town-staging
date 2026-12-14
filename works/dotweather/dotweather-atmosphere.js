// DotWeather weather palettes, cloud banks and precipitation.
(function (root) {
  'use strict';

  const wrap = (x, n) => (x % n + n) % n;
  const timeKeys = ['dawn', 'day', 'dusk', 'night'];
  const blend = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
  const hex = t => [0, 2, 4].map(i => parseInt(t.slice(i, i + 2), 16)),
    pixel = n => 2 * Math.round(n / 2);

  // Keep the provider's existing categories. Never infer severity from temperature.
  function profile(city) {
    return { level: 0, ...classify(city) };
  }
  function classify(city) {
    const text = String((city.description?.startsWith('CACHED') ? city.weatherDescription : city.description) || '').toUpperCase().replace(/^DEBUG /, '');
    switch (city.weather) {
      case 'clear':
        return {
          type: text === 'MAINLY CLEAR' ? 'fair' : 'clear'
        };
      case 'cloudy':
        return {
          type: text === 'PARTLY CLOUDY' ? 'part' : text === 'OVERCAST' ? 'over' : 'cloud'
        };
      case 'windy':
        return {
          type: 'wind'
        };
      case 'fog':
        return {
          type: 'fog'
        };
      case 'thunder':
        return {
          type: 'storm',
          level: 5
        };
      case 'snow':
        if (text === 'LIGHT SNOW') return {
          type: 'snow',
          level: 1
        };
        if (text === 'HEAVY SNOW') return {
          type: 'blizzard',
          level: 3
        };
        return {
          type: text === 'SNOW SHOWERS' ? 'flurry' : 'snow',
          level: 2
        };
      case 'rain':
        if (city.showerMode || text.includes('SHOWERS')) return {
          type: 'shower',
          level: text.includes('HEAVY') ? 5 : 4
        };
        if (text.startsWith('FREEZING')) return {
          type: 'ice',
          level: text.includes('DRIZZLE') ? 2 : 4
        };
        if (text.includes('DRIZZLE')) return {
          type: 'mist',
          level: text.startsWith('LIGHT') ? 1 : 2
        };
        if (text === 'HEAVY RAIN') return {
          type: 'heavy',
          level: 5
        };
        return {
          type: 'rain',
          level: text === 'LIGHT RAIN' ? 3 : 4
        };
      default:
        return {
          type: 'clear'
        };
    }
  }
  function style(city, base) {
    const e = profile(city);
    return e.type === 'clear' ? base : grade({
      ...city,
      e
    }, base);
  }
  function textColors(s) {
    return s.top[1] * .65 + s.bottom[1] * .35 < 122 ? {
      main: 'pixelWhite',
      accent: 'pixelMist',
      sub: 'pixelMist'
    } : {
      main: 'pixelNavy',
      accent: 'pixelNavy',
      sub: 'pixelNavy'
    };
  }
  // Top and horizon tones in dawn, day, dusk, night order. Preserve the warm
  // horizon at sunrise/sunset even under a rain front.
  const grades = {
    over: '545c78 b5a1a3 73899e c6cfce 5b587c b88c8b 1d2846 42465b',
    rain: '394566 9c8392 435d7d 99adbc 473e67 996e83 111832 2a3455',
    storm: '282c4b 796579 303854 79859a 342c53 795674 0d122a 26213e',
    snow: '727e98 dcc5c2 819ab6 d6e1e6 796f94 deb9b9 273956 68758d',
    fog: '777f97 c4aca9 90a5b7 c8d3d5 797697 c8a5aa 304161 626880',
    wind: '495d7a c99389 548ab3 b8d4df 54477a cd8290 152144 232a4d'
  };
  for (const k in grades) grades[k] = grades[k].split(' ').map(hex);
  const spec = {
    clear: ['over', 0, 1, 1],
    fair: ['over', 0, .95, 1],
    part: ['over', .17, .72, .98],
    cloud: ['over', .65, .22, .50],
    over: ['over', 1, 0, 0],
    fog: ['fog', 1, 0, .16],
    wind: ['wind', .35, .72, 1],
    mist: ['over', .90, 0, 0],
    ice: ['snow', .6, 0, 0],
    rain: ['rain', 1, 0, 0],
    heavy: ['storm', .79, 0, 0],
    shower: ['rain', .62, .08, .24],
    snow: ['snow', 1, 0, 0],
    blizzard: ['snow', 1, 0, 0],
    flurry: ['snow', .74, .10, .25],
    storm: ['storm', 1, 0, 0]
  };
  function grade(c, o) {
    const {
      type: t,
      level: k
    } = c.e;
    const [mode, amt, stars, light] = spec[t],
      cols = grades[mode],
      a = timeKeys.indexOf(c.timeOfDay) * 2;
    const s = {
      ...o,
      top: blend(o.top, cols[a], amt),
      bottom: blend(o.bottom, cols[a + 1], amt),
      starAlpha: o.starAlpha * stars,
      moonAlpha: o.moonAlpha * light,
      light
    };
    if (t === 'rain' && k === 3) {
      s.top = blend(s.top, grades.over[a], .5);
      s.bottom = blend(s.bottom, grades.over[a + 1], .5);
    }
    if (t === 'mist' || t === 'ice') {
      const wet = t === 'ice' ? .32 : k === 1 ? .09 : .20;
      s.top = blend(s.top, grades.rain[a], wet);
      s.bottom = blend(s.bottom, grades.rain[a + 1], wet);
    }
    if (t === 'snow' && k === 1) {
      s.top = blend(s.top, o.top, .24);
      s.bottom = blend(s.bottom, o.bottom, .22);
    }
    if (t === 'blizzard') {
      s.top = blend(s.top, s.bottom, .22);
    }
    s.haze = blend(o.haze, s.bottom, amt);
    return s;
  }
  const css = (v, a) => 'rgba(' + v.join(',') + ',' + a + ')';
  function brush(v, a = 1) {
    CodeaLite.state.ctx.fillStyle = css(v, a);
  }
  function block(x, y, w, h) {
    CodeaLite.state.ctx.fillRect(pixel(x), pixel(y), pixel(w), pixel(h));
  }
  function cloudColor(s, z) {
    return blend(s.bottom, s.top, Math.max(0, Math.min(1, z / 640)));
  }
  // Pixel contour silhouettes. Intervals describe shelves, shoulders and offset peaks.
  const shapes = [[[0, 4, 2], [4, 9, 4], [9, 12, 7], [12, 16, 10], [16, 23, 11], [23, 25, 9], [25, 27, 7], [27, 32, 8], [32, 36, 6], [36, 39, 3], [39, 44, 2]], [[0, 5, 1], [5, 7, 3], [7, 14, 5], [14, 18, 4], [18, 21, 7], [21, 24, 9], [24, 29, 10], [29, 32, 8], [32, 35, 5], [35, 40, 4], [40, 45, 2]], [[0, 9, 1], [9, 15, 3], [15, 24, 4], [24, 26, 6], [26, 30, 7], [30, 38, 5], [38, 41, 3], [41, 47, 2], [47, 50, 1]], [[0, 4, 1], [4, 9, 3], [9, 14, 5], [14, 18, 8], [18, 20, 10], [20, 24, 15], [24, 31, 16], [31, 35, 14], [35, 38, 10], [38, 43, 11], [43, 47, 8], [47, 49, 4], [49, 55, 2]]];
  function puff(cx, y, id, scaleX, scaleY, base, top, shade) {
    const spans = shapes[id],
      width = spans[spans.length - 1][1];
    const x = pixel(cx - width * scaleX),
      L = i => pixel(x + 2 * i * scaleX);
    y = pixel(y);
    for (const [l, r, height] of spans) {
      const h = Math.max(2, pixel(2 * height * scaleY)),
        left = L(l),
        n = L(r) - left;
      if (!n) continue;
      brush(base);
      block(left, y, n, h);
      if (h >= 6) {
        brush(top);
        block(left, y + h - 2, n, 2);
      }
      if (h >= 8) {
        brush(shade);
        block(left, y, n, height > 7 ? 4 : 2);
      }
    }
    brush(shade);
    block(L(6), y - 2, L(width - 9) - L(6), 2);
    if (scaleX > .85) {
      block(L(width - 7), y - 2, 6, 2);
      block(L(3), y, 6, 2);
    }
  }
  function clouds(w, c, s, tm, info) {
    const t = c.e.type,
      h = c.timeOfDay;
    if (t === 'fog') return;
    const partial = ['fair', 'part', 'wind'].includes(t),
      broken = t === 'flurry' || t === 'shower';
    const speed = t === 'wind' ? 3.2 : 1,
      night = h === 'night';
    const wind = w.getWindState(c),
      time = tm * speed * (wind.hasData ? wind.cloudScale / (t === 'wind' ? 2.68 : .91) : 1),
      dir = wind.screenX;
    const pale = night ? [121, 135, 173] : h === 'day' ? [250, 245, 233] : h === 'dawn' ? [255, 199, 161] : [255, 186, 151];
    const dark = night ? [12, 17, 41] : h === 'day' ? [47, 63, 93] : [31, 33, 62];
    const tint = t === 'snow' || t === 'blizzard' || t === 'flurry';
    const seed = w.seed % 29;
    function group(x, y, id, a, b, depth, slow = false) {
      const shift = (slow ? 1.4 : 3.3) * time * dir;
      const cycle = 360 + 2 * (55 * a + 6),
        xx = wrap(x + shift + cycle / 2 - 180, cycle) - cycle / 2 + 180;
      const bg = cloudColor(s, y),
        mid = partial || broken ? blend(bg, pale, depth) : blend(bg, dark, depth);
      const edge = blend(mid, pale, partial ? .36 : broken ? .23 : tint ? .11 : .05);
      const bottom = blend(mid, dark, partial ? .13 : .23);
      puff(xx, y, id, a, b, mid, edge, bottom);
    }
    if (t === 'fair' || t === 'part') {
      group(255 + seed, 434, 0, t === 'part' ? .87 : .55, t === 'part' ? 1 : .56, .59, true);
      group(51, 321, 2, .5, .62, .29, true);
      if (t === 'part') {
        group(87, 350, 1, 1.06, .97, .62);
        group(296, 255, 2, .76, .68, .26, true);
        group(168, 496, 2, .55, .42, .25, true);
        group(-4, 228, 0, .88, .72, .29);
      }
      return;
    }
    if (t === 'wind') {
      for (let [x, y, a] of [[44, 443, 1.26], [272, 378, 1.53], [122, 283, .76], [23, 200, .89], [320, 518, 1.1]]) group(x, y, 2, a, .45, .34);
      return;
    }
    if (broken) {
      group(26, 445, 3, 1.56, 1.45, .28, true);
      group(222, 376, 0, 1.15, .92, .21);
      group(338, 428, 1, 1.88, 1.33, .36);
      group(116, 304, 2, .7, .63, .22);
    }
    const storm = t === 'storm',
      heavy = t === 'heavy' || storm,
      thin = t === 'mist' || t === 'ice';
    // High banks with a stepped lower edge. Wind scrolls each layer independently.
    if (!broken) {
      const st = t === 'cloud' ? 0 : thin ? .36 : heavy ? 1 : tint ? .22 : .63;
      if (st) {
        for (let row = 0; row < 2; row++) {
          const col = blend(s.top, dark, (row ? .29 : .43) * st);
          brush(col);
          for (let j = 0; j < 180; j++) {
            const x = j * 2;
            const a = (x - pixel(time * dir * (row ? 1.8 : 2.55))) / 360 * Math.PI * 2;
            const y = (row ? 497 : 550) + (heavy ? -25 : tint ? 44 : 15);
            const irregular = 14 * Math.sin(a * 2 + row) + 15 * Math.cos(a * 3 + 2 * row) + 5 * Math.sin(a * 7 + row) + 4 * Math.cos(a * 12);
            const edge = y + Math.round(irregular * st / 6) * 6;
            block(x, edge, 2, 642 - edge);
          }
        }
      }
      // Lift the snow deck; keep open space below. Mist has only very thin layers.
      if (tint) {
        group(27, 496, 0, 1.95, 1.10, .095, true);
        group(178, 464, 2, 1.92, .96, .10, true);
        group(328, 412, 1, 1.45, .80, .13);
        group(97, 385, 2, 1.01, .57, .08);
        return;
      }
      if (thin) {
        group(50, 470, 2, 2.05, .69, .19, true);
        group(238, 404, 2, 1.72, .72, .16, true);
        group(348, 378, 1, 1.15, .6, .10);
        group(77, 291, 2, 1.3, .42, .09);
        return;
      }
      const m = heavy ? .61 : .32;
      group(22, 401, 0, 1.8, 1.05, m * .64, true);
      group(298, 428, 3, 2.13, 1.52, m * .84, true);
      group(126, 369, 1, 1.38, .8, m * .62, true);
      group(226, 320, 2, 1.45, .84, m * .52, true);
      group(305, 292, 1, 1.41, .87, m * .61);
      group(16, 247, 2, 1.2, .74, m * .49);
      if (!thin && t !== 'cloud') {
        group(65, 440, 1, 2.03, 1.57, m);
        group(210, 412, 0, 1.76, 1.74, m * .95);
        group(351, 383, 1, 1.5, 1.06, m * .77);
      }
      if (heavy) {
        group(113, 330, 3, 1.98, 1.43, .45);
        group(46, 302, 2, 1.8, .86, .25);
      }
    }
    if (storm) {
      // A short, local fork. No screen-filling flash.
      const k = wrap(time, 7.8),
        fade = Math.max(0, 1 - Math.abs(k - 1.3) / .93);
      const strike = blend(s.bottom, [255, 232, 192], .76);
      const lx = info === 'forecast' ? 67 : 249,
        ly = info === 'forecast' ? 479 : 408;
      // Only the cloud local to the bolt catches the light.
      puff(lx - 8, ly + 2, 1, 1.16, .70, blend(s.top, strike, .09 + .15 * fade), blend(s.top, strike, .08 + .14 * fade), blend(s.top, strike, .11 + .31 * fade));
      const bolt = [[0, 0], [-12, -18], [-4, -18], [-20, -40], [-9, -40], [-25, -63]];
      function chain(path, amount) {
        brush(strike, amount);
        for (let i = 1; i < path.length; i++) {
          const [x, y] = path[i - 1],
            [X, Y] = path[i],
            steps = Math.ceil(Math.max(Math.abs(X - x), Math.abs(Y - y)) / 2);
          for (let j = 0; j < steps; j++) block(lx + (x + (X - x) * j / steps), ly + (y + (Y - y) * j / steps), 2, 2);
        }
      }
      chain(bolt, .42 + fade * .46);
      chain([[-17, -37], [-29, -40], [-37, -54]], .18 + .37 * fade);
    }
  }
  // Wind and precipitation use the original seed and particle positions.
  function precipitation(w, c, s, tm, low) {
    const {
        type: t,
        level: l
      } = c.e,
      night = c.timeOfDay === 'night';
    const wind = w.getWindState(c),
      vx = wind.screenX,
      sky = blend(s.bottom, s.top, .45);
    const shower = root.DotWeatherShowers.cycle(tm, c),
      rate = low ? .63 : 1;
    if (t === 'wind') {
      const g = CodeaLite.state.ctx;
      g.save();
      if (vx < 0) {
        g.translate(360, 0);
        g.scale(-1, 1);
      }
      const ink = blend(sky, night ? [176, 190, 223] : [248, 247, 238], .7);
      for (let i = 0; i < (low ? 5 : 9); i++) {
        const x = pixel(wrap((33 + i % 3 * 6) * tm * Math.abs(vx) + i * 173, 510) - 94),
          y = pixel(159 + i * 46 + Math.sin(tm * .9 + i) * 7);
        const n = 24 + i % 4 * 12;
        brush(ink, .72);
        block(x, y, n, 2);
        brush(ink, .38);
        block(x - 12, y, 8, 2);
        if (i % 3 === 1) {
          brush(ink, .68);
          for (const [dx, dy, len] of [[0, 2, 6], [6, 4, 4], [10, 6, 2], [12, 8, 2], [12, 10, 2], [10, 12, 2], [6, 14, 4], [4, 12, 2]]) block(x + n + dx - 2, y + dy, len, 2);
          brush(ink, .42);
          block(x + 14, y - 6, n * .6, 2);
        } else if (i % 2 === 0) block(x + 8, y + 6, n * .45, 2);
      }
      g.restore();
      return;
    }
    if (c.weather === 'rain' || t === 'storm') {
      const scale = t === 'shower' ? .37 + .84 * shower : 1;
      const n = Math.min(w.weatherParticles.length, Math.round([0, 25, 39, 43, 64, 95][l] * scale * rate));
      const length = [0, 1, 1, 2, 4, 6][l];
      const head = blend(sky, [240, 248, 255], night ? .73 : .91),
        tail = blend(head, sky, .4);
      for (let i = 0; i < n; i++) {
        const p = w.atmoOrigins[i],
          v = (p.speed + 52) * (.42 + .21 * l);
        const y = pixel(wrap(p.y - v * tm, 670) - 20),
          x = pixel(wrap(p.x + wind.particleDrift * tm * 2, 388) - 12);
        const count = Math.max(1, Math.round((length + i % (l > 3 ? 4 : 2)) * scale));
        const alpha = (i % 3 === 2 ? .59 : .87) * (l < 3 ? .85 : 1);
        for (let j = count - 1; j >= 0; j--) {
          brush(j === 0 ? head : tail, alpha * (1 - j / (count + .5)));
          block(x - j * (l < 3 ? .44 : .79) * vx, y + j * 2, 2, 2);
        }
      }
      return;
    }
    if (c.weather === 'snow') {
      const n = Math.round([0, 24, 55, 98][l] * (t === 'flurry' ? .34 + 1.25 * shower : 1) * rate);
      for (let i = 0; i < n; i++) {
        const p = w.atmoOrigins[i],
          near = i % 5 === 0;
        const y = pixel(wrap(p.y - tm * (p.speed * .21 + 9) * (near ? 1.22 : .8), 664) - 12);
        const x = pixel(wrap(p.x + Math.sin(p.phase + tm * (near ? 1.1 : .8)) * (near ? 10 : 6) + wind.particleDrift * .85 * tm + 14, 388) - 14);
        brush([252, 249, 243], near ? .96 : i % 2 ? .8 : .58);
        if (i % 15 === 0) {
          block(x - 2, y, 6, 2);
          block(x, y - 2, 2, 6);
        } else {
          const size = near || i % 11 === 2 ? 4 : 2;
          block(x, y, size, size);
        }
      }
    }
  }
  function mist(c, s, tm) {
    const fog = c.e.type === 'fog',
      light = blend(s.bottom, [255, 248, 231], c.timeOfDay === 'night' ? .10 : .22);
    for (let k = 0; k < (fog ? 4 : 2); k++) {
      const y0 = (fog ? [84, 125, 170, 223] : [83, 167])[k];
      brush(light, (fog ? .135 : .075) * (1 - k * .13));
      for (let j = 0; j < 180; j++) {
        const v = j / 180 * Math.PI * 2 + 1.67 * k - tm * .026;
        const y = pixel(y0 + 14 * Math.sin(v) + 8 * Math.cos(v * 3) + 3 * Math.cos(v * 9));
        block(j * 2, 0, 2, y);
      }
    }
  }
  const paper = (w, c, s, fog, low) => {
    const haze = c.e.type === 'fog' ? .84 : c.e.type === 'blizzard' ? .55 : c.e.type === 'mist' ? .39 : c.e.type === 'storm' ? .25 : .13;
    const tone = (key, amount) => {
      const v = SSE.theme.color(key, 255);
      return blend([v.r, v.g, v.b], s.bottom, amount);
    };
    w.drawSkyline({
      ...s,
      cityFar: tone(s.cityFar, haze),
      cityNear: tone(s.cityNear, haze * (fog ? .34 : .15))
    }, c);
    if (fog) {
      const amount = c.e.type === 'fog' ? .18 : .095;
      for (let y = 0; y < 112; y += 8) {
        brush(s.bottom, amount * Math.min(1, (112 - y) / 42));
        block(0, y, 360, 8);
      }
    }
  };
  function draw(w, city, s, pos, opts) {
    const e = profile(city);
    if (e.type === 'clear') return false;
    const c = {
        ...city,
        e
      },
      low = opts.lowPower,
      tm = low ? 1.3 : w.time;
    if (s.light > 0) {
      if (c.timeOfDay === 'day' || c.timeOfDay === 'dusk') {
        if (c.weather !== 'rain' && c.weather !== 'snow') {
          withCanvasContext(ctx => {
            ctx.globalAlpha = s.light;
            w.drawSun(s, pos);
          });
        }
      } else w.drawMoon(s, c, pos);
    }
    clouds(w, c, s, tm, opts.forecast ? 'forecast' : 'ambient');
    root.DotWeatherRainbow.render(w, c, root.DotWeatherDebug?.state?.rainbowMode === 'force');
    if (['fair', 'part', 'cloud'].includes(e.type)) w.drawSkyLife(c, low);
    const fog = ['fog', 'mist', 'blizzard'].includes(e.type);
    if (fog) mist(c, s, tm);
    precipitation(w, c, s, tm, low);
    paper(w, c, s, fog, low);
    return true;
  }
  root.DotWeatherAtmosphere = {
    profile,
    style,
    draw,
    textColors
  };
})(window);
