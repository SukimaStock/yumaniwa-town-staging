// DotWeather v1.0 — SukimaStock Engine edition.
// Live weather and city search are provided by Open-Meteo.

(function () {
  "use strict";

  function defineStorageSchemas() {
    SSE.storage.define("sceneryV1", {
      version: 1,
      fallback: null,
      validate(value) {
        return value === null || !!(value && value.version === 1 && value.byId &&
          typeof value.byId === "object" && !Array.isArray(value.byId));
      },
    });

    SSE.storage.define("cityState", {
      version: 1,
      fallback: null,
      validate(value) {
        return value === null || !!(
          value &&
          typeof value === "object" &&
          value.version === 1 &&
          Array.isArray(value.ids) &&
          value.ids.every((id) => typeof id === "string") &&
          (value.activeId === undefined || typeof value.activeId === "string")
        );
      },
    });

    // Legacy compatibility key. Existing installs may still need this once
    // before cityState becomes authoritative.
    SSE.storage.define("activeCity", {
      version: 1,
      fallback: "",
      validate(value) {
        return typeof value === "string";
      },
    });

    SSE.storage.define("temperatureUnit", {
      version: 1,
      fallback: "C",
      validate(value) {
        return value === "C" || value === "F";
      },
    });

    SSE.storage.define("lowPower", {
      version: 1,
      fallback: false,
      validate(value) {
        return typeof value === "boolean";
      },
    });

    SSE.storage.define("viewMode", {
      version: 1,
      fallback: "forecast",
      validate(value) {
        return value === "forecast" || value === "ambient" || value === "duo";
      },
    });

    SSE.storage.define("customCitiesV1", {
      version: 1,
      fallback: null,
      validate(value) {
        return value === null || !!(
          value &&
          typeof value === "object" &&
          value.version === 1 &&
          Array.isArray(value.cities)
        );
      },
    });

    SSE.storage.define("weatherCacheV1", {
      version: 1,
      fallback: null,
      validate(value) {
        return value === null || !!(
          value &&
          typeof value === "object" &&
          value.version === 1 &&
          Number.isFinite(Number(value.updatedAt)) &&
          value.forecasts &&
          typeof value.forecasts === "object" &&
          !Array.isArray(value.forecasts)
        );
      },
    });
  }

  // Keep buildings at their native pixel size. The scenery tiles have
  // independent drawing state and never include forecast text or controls.
  const margins = [];
  function scenery(index, view, city, source, options) {
    if (!margins[index]) {
      const world = new DotWeatherWorld(360, 640);
      world.drawSun = world.drawMoon = world.drawGrain = () => {};
      const canvas = document.createElement("canvas");
      canvas.width = world.width;
      canvas.height = world.height;
      margins[index] = { world, canvas };
    }
    const tile = margins[index];
    const { world, canvas } = tile;
    world.variant = view.preview?.kind;
    // Only static scenes can be reused. Include each city's saved scenery,
    // including the one on the right of a DUO pair.
    const still = city.weatherUnavailable && !city.description?.startsWith("DEBUG ") && !options.transition?.active;
    const key = still ? [city.id, city.seed, city.timeOfDay, city.weather,
      world.variant || view.currentSceneryTitle()].join("/") : null;
    if (key && tile.key === key) return canvas;
    world.time = source.time;
    const runtime = CodeaLite.state;
    const old = runtime.ctx;
    try {
      runtime.ctx = canvas.getContext("2d");
      world.draw(city, options);
    } finally {
      runtime.ctx = old;
    }
    tile.key = key;
    return canvas;
  }

  // SSE clears before update, then clips draw to the logical forecast.
  // Only the background continues through the margins.
  function drawMargins(ui) {
    const v = SSE.viewport;
    const embedded = !!window.townWindowAdapter;
    if (!embedded && v.offsetX < 0.01 && v.offsetY < 0.01) return;
    const duo = ui.viewMode === "duo" && ui.cities.length > 1 && !ui.menuOpen && !ui.preview && ui.duo;
    const views = [ui];
    if (ui.preview) {
      const chosen = ui.cities.find(c => c.id === ui.preview.id);
      if (!chosen) return;
      views[0] = Object.create(ui);
      views[0].getCity = () => chosen;
    } else if (duo) {
      const other = Object.create(ui);
      other.cityIndex = (ui.cityIndex + 1) % ui.cities.length;
      views.push(other);
    }
    const tr = ui.getTransitionView();
    const edges = [];
    withCanvasContext(ctx => {
      ctx.imageSmoothingEnabled = false;
      views.forEach((view, i) => {
        const transition = ui.preview ? null : i ? { ...tr, oldSky: duo.oldRight } : tr;
        const city = view.getDisplayCity();
        const ground = SSE.theme.color(ui.world.getStyle(city).cityNear);
        const base = "rgb(" + [ground.r, ground.g, ground.b].join(",") + ")";
        const sky = "rgb(" + ui.world.getSkyColorAt(city, transition, v.logicalHeight - 8).join(",") + ")";
        if (embedded) {
          // The notch and home indicator are outside the canvas. Continue
          // the current city's sky and ground there, including in DUO.
          const horizon = "rgb(" + ui.world.getSkyColorAt(city, transition, 96).join(",") + ")";
          const paint = `linear-gradient(${sky} 6%, ${horizon} 81%, ${base} 90%)`;
          edges.push(duo ? paint + (i ? " right" : " left") + " / 50% 100% no-repeat" : paint);
        }
        if (v.offsetY > 0.01) {
          const x = i * WIDTH / views.length;
          const width = WIDTH / views.length;
          ctx.fillStyle = base;
          ctx.fillRect(x, 0, width, v.offsetY + 1);
          if (duo && duo.width === v.logicalWidth / 2 && duo.key) {
            if (!i) ctx.drawImage(duo.sky, 360 - duo.width, v.logicalHeight - 1, v.logicalWidth, 1,
              0, HEIGHT - v.offsetY - 1, WIDTH, v.offsetY + 1);
          } else {
            ctx.fillStyle = sky;
            ctx.fillRect(x, HEIGHT - v.offsetY - 1, width, v.offsetY + 1);
          }
        } else if (v.offsetX > 0.01) {
          const source = duo ? duo.worlds[i] : ui.preview?.world || ui.world;
          const tile = scenery(i, view, city, source, {
            transition, lowPower: ui.lowPower, forecast: !duo && !ui.preview && ui.viewMode !== "ambient"
          });
          const width = tile.width * v.scale;
          for (let x = 0; x < v.offsetX; x += width) {
            // Overlap underneath the clipped centre by one CSS pixel so
            // fractional viewport offsets never expose the dark clear colour.
            if (!i) ctx.drawImage(tile, v.offsetX - x - width, 0, width + 1, HEIGHT);
            if (!duo || i) ctx.drawImage(tile, WIDTH - v.offsetX + x - 1, 0, width + 1, HEIGHT);
          }
        }
      });
      if (ui.menuOpen && !ui.preview) {
        edges.unshift("linear-gradient(rgba(5,11,28,.69),rgba(5,11,28,.69))");
        ctx.fillStyle = "rgba(5,11,28,0.69)";
        ctx.fillRect(0, 0, WIDTH, HEIGHT);
      }
    });
    if (embedded) {
      const paint = edges.join(",");
      if (ui.marginPaint !== paint) {
        document.body.style.setProperty("--tw-surface", paint);
        ui.marginPaint = paint;
      }
    }
  }

  const weatherScene = {
    opaque: true,
    ui: null,

    enter(context) {
      if (!this.ui) this.ui = new DotWeatherUI();
      this.ui.enter(context);
      try {
        if (window.parent !== window && window.parent.TownWindow) {
          const ui = this.ui;
          let opening = true;
          window.addEventListener("pointerup", () => { opening = false; }, { once: true });
          window.townWindowAdapter = {
            state() {
              if (ui.preview) return "play";
              if (ui.menuOpen) return ui.panelMode === "menu" ? "menu" : "play";
              return opening ? "intro" : "play";
            }
          };
        }
      } catch (_) { /* Independent embed. */ }
    },

    leave(context) {
      if (this.ui) this.ui.leave(context);
    },

    update(dt) {
      if (!this.ui) return;
      this.ui.update(dt);
      drawMargins(this.ui);
    },

    draw() {
      if (this.ui) this.ui.draw();
    },

    touch(touch, context) {
      if (!this.ui) return true;
      return this.ui.touch(touch, context);
    },
  };

  SSE.createApp({
    id: "dotweather",
    logicalWidth: 360,
    logicalHeight: 640,
    frameRate: 30,
    initialScene: "weather",
    outerBackground: "pixelDeep",
    sceneBackground: "pixelNight",
    debug: false,

    theme: {
      colors: {
        pixelDeep: [7, 10, 23],
        pixelNight: [16, 24, 57],
        pixelNavy: [29, 43, 83],
        pixelIndigo: [116, 105, 145],
        pixelMauve: [151, 128, 158],
        pixelMist: [205, 220, 233],
        pixelGray: [200, 202, 207],
        pixelWhite: [255, 244, 236],
        pixelYellow: [224, 211, 72],
        pixelBlue: [41, 173, 255],
        pixelNightPanel: [26, 34, 70],
        pixelDayPanel: [210, 226, 238],
        pixelText: [255, 241, 232],
        pixelSub: [194, 195, 199],
      },
      motion: {
        quick: 0.14,
        card: 0.22,
        read: 0.82,
        scene: 0.52,
      },
    },

    analytics: {
      enabled: true,
    },

    setup() {
      defineStorageSchemas();
    },

    scenes: {
      weather: weatherScene,
    },
  });
})();
