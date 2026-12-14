// DotWeather landscape renderer and per-city scenery picker.
(() => {
  "use strict";

  let activeUI;
  const U = DotWeatherUI.prototype,
    W = DotWeatherWorld.prototype,
    P = DotWeatherPixel;
  const types = ['city', 'field', 'wire', 'hill', 'sea'],
    titles = ['CITY', 'FIELDS', 'HOUSES', 'HILLS', 'SEA'];
  let prefs = Object.create(null),
    cached = new Map();
  function persist(ui) {
    SSE.storage.set('sceneryV1', {
      version: 1,
      byId: {
        ...prefs
      }
    });
    if (SSE.storage.info && !SSE.storage.info('sceneryV1').persistent) ui.sceneryNoticeUntil = Date.now() + 2700;
  }
  const leave = U.leave;
  U.leave = function (context) {
    if (this.preview) this.exitView(false);
    if (activeUI === this) activeUI = null;
    return leave.call(this, context);
  };
  const enter = U.enter;
  U.enter = function (ctx) {
    activeUI = this;
    prefs = Object.create(null);
    const v = SSE.storage.get('sceneryV1', null);
    if (v?.version === 1) for (const id of this.cityIds) if (types.slice(1).includes(v.byId?.[id])) prefs[id] = v.byId[id];
    return enter.call(this, ctx);
  };
  const remove = U.removeSelectedCity;
  U.removeSelectedCity = function () {
    const id = this.selectedCityId;
    remove.call(this);
    if (!this.cityIds.includes(id) && prefs[id]) {
      delete prefs[id];
      persist(this);
    }
  };
  // Independent deterministic stream. Window thresholds must not shift house or pole positions.
  const original = DotWeatherWorld.prototype.drawSkyline;
  function landscape(s, c, land = this.variant || prefs[c.id] || "city") {
    const hour = c.timeOfDay,
      wx = c.weather;
    if (land === 'city') return original.call(this, s, c);
    const key = [land, c.id, c.timeOfDay, c.weather, s.cityFar, s.cityNear].join('/');
    if (!cached.has(key)) {
      let seed = c.seed ^ 0x91ab35,
        rand = () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296,
        r = n => Math.floor(rand() * n);
      const ops = [],
        F = s.cityFar,
        N = s.cityNear,
        W = 'pixelWhite',
        Y = 'pixelYellow';
      const block = (x, y, a, h, col, alpha = 255) => {
        if (a > 0 && h > 0) ops.push([2 * x, 2 * y, 2 * a, 2 * h, col, alpha]);
      };
      const dot = (x, y, col, a) => block(x, y, 1, 1, col, a);
      const light = {
        day: .05,
        dusk: .4,
        dawn: .4,
        night: .85
      }[hour] + ({
        rain: .3,
        thunder: .3,
        fog: .15,
        cloudy: .15
      }[wx] || 0);
      function ridge(base, size, step, col, alpha) {
        let y = r(size),
          z = r(size);
        for (let x = 0; x < 180; x++) {
          if (x % step === 0) {
            y = z;
            z = r(size);
          }
          let h = base + Math.round(y + (z - y) * (x % step) / step);
          block(x, 0, 1, h - 3, col, alpha);
          for (let j = h - 3; j < h; j++) if ((x + j) % 3) dot(x, j, col, alpha);
        }
      }
      function tree(x, y, h, col) {
        block(x, y, 1, h, col);
        let t = y + h;
        for (let j = 0; j < 6; j++) {
          let a = [1, 2, 3, 3, 2, 1][j];
          block(x - a, t - 4 + j, a * 2 + 1, 1, col);
        }
      }
      function house(x, y, a, h, col) {
        block(x, y, a, h, col);
        let k = Math.min(5, Math.floor(a / 3));
        for (let j = 0; j < k; j++) block(x - 1 + j, y + h + j, a + 2 - 2 * j, 1, col);
        if (rand() < .3) block(x + a - 4, y + h, 1, k + 2, col);
        for (let j = 2; j < a - 1; j += 4) for (let l = h - 3; l > 0; l -= 5) {
          // Preserve Lab 04 dusk geometry for all times of day.
          const t = rand(),
            tone = t < .40 * .77 ? rand() : t;
          if (t < light * .77) block(x + j, y + l, 2, 1, tone < .21 ? Y : W, 195);
        }
      }
      if (land === 'field') {
        ridge(17, 15, 27, F, 155);
        ridge(12, 8, 17, F, 225);
        for (let x = 0; x < 180; x++) {
          let h = 9 + r(3);
          block(x, 0, 1, h, N);
          if (r(4) === 1) dot(x, h, N);
        }
        let x = r(2) ? 20 + r(28) : 112 + r(28);
        tree(x - 8, 10, 12, N);
        tree(x - 13, 10, 8, N);
        house(x, 9, 15, 6, N);
        house(x + 16, 9, 9, 4, N);
        for (let x = 0; x < 180; x++) {
          if (x < 84 || x > 92) dot(x, 7, F, 135);
          if (x < 62 || x > 105) dot(x, 3, F, 112);
          if (x % 2 === 0) dot(55 + Math.floor(x / 5), Math.floor(x / 26), F, 130);
        }
      } else if (land === 'wire') {
        ridge(15, 8, 22, F, 135);
        for (let x = -4; x < 180; x += 10 + r(6)) house(x, 6, 8 + r(6), 6 + r(9), F);
        block(0, 0, 180, 8, N);
        for (let x = -3; x < 180;) {
          let a = 11 + r(9);
          house(x, 5, a, 6 + r(8), N);
          x += a + 3 + r(7);
          if (x > 60 && x < 90) x += 13;
        }
        let p = 20 + r(24),
          q = 130 + r(30);
        for (let [x, h] of [[p, 46], [q, 36]]) {
          block(x, 0, 1, h, N);
          block(x - 3, h - 3, 7, 1, N);
          block(x - 2, h - 7, 5, 1, N);
          for (let dx of [-3, 3]) dot(x + dx, h - 2, N);
          block(x + 1, h - 13, 2, 4, N);
          block(x - 2, h - 8, 5, 1, N);
        }
        for (let x = 0; x < 180; x++) {
          let t = (x - p) / (q - p),
            y = x < p ? 44 - (p - x) * .21 : x > q ? 34 - (x - q) * .14 : 44 - 10 * t - 24 * t * (1 - t);
          dot(x, Math.round(y), N, 238);
          dot(x, Math.round(y - 5), N, 152);
        }
      } else if (land === 'hill') {
        ridge(25, 22, 34, F, 147);
        ridge(15, 21, 26, F, 221);
        ridge(7, 14, 22, N, 255);
      } else {
        let h = 15 + r(5);
        block(0, 0, 180, h, N);
        block(0, h, 180, 1, F, 200);
        for (let i = 0; i < 28; i++) block(r(179), r(h - 2) + 1, 2 + r(9), 1, F, 60 + r(80));
        for (let x = 0; x < 44; x++) block(x, h, 1, Math.round(9 - x * .22), F, 192);
        block(141, h, 24, 1, N);
        block(147, h, 3, 3, N);
        dot(148, h + 3, W, 160);
      }
      if (cached.size > 40) cached.clear();
      cached.set(key, ops);
    }
    for (let op of cached.get(key)) DotWeatherPixel.drawBlock(...op);
  }
  W.drawSkyline = landscape;
  // The temporary world never selects or persists a different observation point.
  const row = i => ({
      x: 45,
      y: 391 - i * 48,
      w: 270,
      h: 44
    }),
    back = {
      x: 45,
      y: 136,
      w: 123,
      h: 46
    },
    ok = {
      x: 192,
      y: 136,
      w: 123,
      h: 46
    };
  U.currentSceneryTitle = function () {
    return titles[types.indexOf(prefs[this.getCity().id] || "city")];
  };
  U.startView = function (id, fromEdit) {
    if (!this.cityIds.includes(id)) return;
    this.preview = {
      id,
      fromEdit,
      kind: prefs[id] || 'city',
      world: new DotWeatherWorld(360, 640)
    };
    this.menuOpen = true;
    this.panelMode = 'scenery';
    this.menuAlpha = 1;
    this.menuIdle = 0;
    this.dragging = false;
    this.press = null;
  };
  U.exitView = function (save) {
    const v = this.preview;
    if (!v) return;
    if (save && this.cityIds.includes(v.id)) {
      if (v.kind === 'city') delete prefs[v.id];
      else prefs[v.id] = v.kind;
      persist(this);
    }
    this.preview = null;
    this.press = null;
    this.menuOpen = !save && !!v.fromEdit;
    this.panelMode = this.menuOpen && v.fromEdit === true ? 'cityActions' : 'menu';
    this.menuIdle = 0;
  };
  function drawText(t, x, y, scale = 2, color = 'pixelWhite', align = 'center') {
    P.drawText(t, x, y, {
      align,
      scale,
      color,
      alpha: 255
    });
  }
  function box(f, selected) {
    noStroke();
    fill(SSE.theme.color(selected ? 'pixelMist' : 'pixelDeep', selected ? 250 : 225));
    rect(f.x, f.y, f.w, f.h);
  }
  const draw = U.draw,
    update = U.update;
  U.update = function (dt) {
    update.call(this, dt);
    if (this.preview) this.preview.world.update(dt, {
      lowPower: this.lowPower
    });
  };
  U.draw = function () {
    const v = this.preview;
    if (!v) return draw.call(this);
    const chosen = this.cities.find(x => x.id === v.id);
    if (!chosen) {
      this.exitView(false);
      return;
    }
    const temp = Object.create(this);
    temp.getCity = () => chosen;
    const c = temp.getDisplayCity(),
      w = v.world;
    w.variant = v.kind;
    w.draw(c, {
      lowPower: this.lowPower
    });
    const s = w.getStyle(c),
      ink = s.light === undefined ? this.getTextColors(c).main : window.DotWeatherAtmosphere.textColors(s).main;
    drawText(this.fitCityName(c.name, 19), 180, 588, 2, ink);
    drawText('SCENERY', 180, 553, 1, ink);
    for (let i = 0; i < 5; i++) {
      const f = row(i),
        on = v.kind === types[i];
      box(f, on);
      const col = on ? 'pixelNavy' : 'pixelWhite';
      drawText(titles[i], f.x + 24, f.y + 15, 2, col, 'left');
      if (on) drawText('>', f.x + 8, f.y + 19, 1, col);
      const x = 206,
        y = f.y + 6;
      const key = [c.id, c.timeOfDay, c.weather, s.bottom].join('/');
      if (v.key !== key) {
        v.key = key;
        v.thumbs = [];
      }
      if (!v.thumbs[i]) {
        const canvas = document.createElement('canvas');
        canvas.width = 198;
        canvas.height = 64;
        const runtime = CodeaLite.state,
          old = runtime.ctx,
          g = canvas.getContext('2d');
        try {
          runtime.ctx = g;
          g.setTransform(.55, 0, 0, .55, 0, 0);
          fill(...s.bottom, 255);
          rect(0, 0, 360, 118);
          landscape.call(w, s, c, types[i]);
          v.thumbs[i] = canvas;
        } finally {
          runtime.ctx = old;
        }
      }
      withCanvasContext(g => {
        g.imageSmoothingEnabled = false;
        g.drawImage(v.thumbs[i], x, y, 99, 32);
      });
    }
    box(back, false);
    box(ok, true);
    drawText('BACK', 106, 152);
    drawText('SET', 254, 152, 2, 'pixelNavy');
  };
  const touch = U.touch;
  function target(t) {
    for (let i = 0; i < 5; i++) if (SSE.ui.hit(t, row(i))) return types[i];
    return SSE.ui.hit(t, ok) ? 'ok' : SSE.ui.hit(t, back) ? 'back' : null;
  }
  U.touch = function (t, ctx) {
    if (t.state === CANCELLED) {
      this.dragging = false;
      this.wakeOnlyTouch = false;
      this.scrollVelocity = 0;
      this.press = null;
      if (this.preview) this.exitView(false);
      return true;
    }
    if (!this.preview) return touch.call(this, t, ctx);
    const k = target(t);
    if (t.state === BEGAN) this.press = k;
    if (t.state === MOVING && this.press !== k) this.press = null;
    if (t.state === ENDED) {
      const commit = this.press === k;
      this.press = null;
      if (commit && k) {
        if (types.includes(k)) this.preview.kind = k;
        else this.exitView(k === 'ok');
      }
    }
    return true;
  };
  function cancel() {
    if (activeUI?.preview) activeUI.exitView(false);
  }
  globalThis.document?.addEventListener?.('visibilitychange', () => {
    if (globalThis.document.hidden) cancel();
  });
  globalThis.addEventListener?.('pagehide', cancel);
  globalThis.document?.addEventListener?.('keydown', e => {
    if (e.key === 'Escape') cancel();
  });
})();
