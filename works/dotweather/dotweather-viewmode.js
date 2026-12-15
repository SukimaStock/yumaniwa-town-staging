// DotWeather — FORECAST / AMBIENT view modes.
// FORECAST keeps the full weather UI. AMBIENT leaves only city and condition
// so the weather scene can work as a quiet background rather than a data display.

(function (root) {
  "use strict";

  const UI = root.DotWeatherUI;
  if (!UI || !root.SSE || !root.DotWeatherPixel) return;

  const STORAGE_KEY = "viewMode";
  const FORECAST = "forecast";
  const AMBIENT = "ambient";
  const DUO = "duo";

  function normalizeMode(value) {
    return value === DUO || value === AMBIENT ? value : FORECAST;
  }

  function ensureMode(ui) {
    if (ui.viewMode !== FORECAST && ui.viewMode !== AMBIENT && ui.viewMode !== DUO) {
      ui.viewMode = normalizeMode(root.SSE.storage.get(STORAGE_KEY, FORECAST));
    }
    if (ui.viewMode === DUO && ui.cities?.length < 2) ui.viewMode = FORECAST;
    return ui.viewMode;
  }

  function trackAmbientOpen(ui, source) {
    if (ui.__ambientModeOpenTracked) return;
    ui.__ambientModeOpenTracked = true;
    root.SSE.analytics?.track?.("Ambient Mode Open", {
      source: source === "switch" ? "switch" : "saved",
    });
  }

  function setMode(ui, value) {
    const next = normalizeMode(value);
    const previous = ensureMode(ui);
    if (previous === next) return;

    ui.viewMode = next;
    ui.scrollX = 0;
    ui.scrollVelocity = 0;
    root.SSE.storage.set(STORAGE_KEY, next);
    root.SSE.analytics?.track?.("View Mode Change", { mode: next });

    if (next === AMBIENT) {
      trackAmbientOpen(ui, "switch");
    }

    root.SSE.audio?.tone?.({
      frequency: next === AMBIENT ? 390 : 470,
      endFrequency: next === AMBIENT ? 330 : 540,
      duration: 0.06,
      volume: 0.018,
    });
  }

  function toggleMode(ui) {
    const mode = ensureMode(ui);
    setMode(ui, mode === FORECAST ? AMBIENT : mode === AMBIENT && ui.cities?.length > 1 ? DUO : FORECAST);
  }

  const originalEnter = UI.prototype.enter;
  UI.prototype.enter = function enterWithViewMode(context) {
    this.__ambientModeOpenTracked = false;
    const mode = ensureMode(this);
    const result = originalEnter.call(this, context);

    if (mode === AMBIENT) {
      trackAmbientOpen(this, "saved");
    }

    return result;
  };

  const originalDrawCurrent = UI.prototype.drawCurrent;
  UI.prototype.drawCurrent = function drawCurrentWithViewMode(city, colors) {
    if (ensureMode(this) === AMBIENT) return;
    return originalDrawCurrent.call(this, city, colors);
  };

  const originalDrawHourly = UI.prototype.drawHourly;
  UI.prototype.drawHourly = function drawHourlyWithViewMode(city, colors) {
    if (ensureMode(this) === AMBIENT) return;
    return originalDrawHourly.call(this, city, colors);
  };

  const originalDrawDaily = UI.prototype.drawDaily;
  UI.prototype.drawDaily = function drawDailyWithViewMode(city, colors) {
    if (ensureMode(this) === AMBIENT) return;
    return originalDrawDaily.call(this, city, colors);
  };

  const originalDrawFooter = UI.prototype.drawFooter;
  UI.prototype.drawFooter = function drawFooterWithViewMode(city, colors) {
    if (ensureMode(this) === AMBIENT) return;
    return originalDrawFooter.call(this, city, colors);
  };

  UI.prototype.getViewModeRow = function getViewModeRow() {
    const frame = this.bounds.menuPanel;
    const top = frame.y + frame.h - 140;
    const y = top - 176;
    return {
      y,
      bounds: { x: frame.x + 12, y: y - 9, w: frame.w - 24, h: 30 },
    };
  };

  const originalDrawMenu = UI.prototype.drawMenu;
  UI.prototype.drawMenu = function drawMenuWithViewMode(city, colors) {
    originalDrawMenu.call(this, city, colors);

    const row = this.getViewModeRow();
    root.DotWeatherPixel.drawText("VIEW MODE", this.bounds.menuPanel.x + 18, row.y, {
      scale: 2,
      color: colors.main,
    });
    root.DotWeatherPixel.drawText(ensureMode(this).toUpperCase(), this.bounds.menuPanel.x + this.bounds.menuPanel.w - 18, row.y, {
      scale: 2,
      color: ensureMode(this) === AMBIENT ? colors.accent : colors.main,
      align: "right",
    });
  };

  const originalTouch = UI.prototype.touch;
  UI.prototype.touch = function touchWithViewMode(touch, context) {
    ensureMode(this);

    if (
      this.menuOpen &&
      this.panelMode === "menu" &&
      touch.state === ENDED &&
      root.SSE.ui.hit(touch, this.getViewModeRow().bounds)
    ) {
      toggleMode(this);
      return true;
    }

    return originalTouch.call(this, touch, context);
  };

  root.DotWeatherViewMode = {
    FORECAST,
    AMBIENT,
    DUO,
    get(ui) { return ensureMode(ui); },
    set(ui, value) { setMode(ui, value); },
    toggle(ui) { toggleMode(ui); },
  };
})(typeof window !== "undefined" ? window : globalThis);
