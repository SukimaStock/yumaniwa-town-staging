// DotWeather compact menus and city reorder. Install after view mode and scenery.
(() => {
  "use strict";
  const U = DotWeatherUI.prototype,
    P = DotWeatherPixel;
  function enhance(key, fn) {
    U[key] = fn;
  }
  let picked = null,
    drag = null;
  const resetPick = () => {
    picked = drag = null;
  };
  for (const type of ["blur", "pagehide", "visibilitychange"]) window.addEventListener(type, resetPick, true);
  const white = [255, 250, 242],
    mist = [194, 211, 232],
    blue = [151, 219, 251],
    ink = [10, 22, 49],
    rule = [60, 81, 117];
  const text = (t, x, y, color = white, align = "left", scale = 2) =>
    P.drawText(t, x, y, { color, align, scale, spacing: scale === 2 ? 2 : 1 });
  function box(x, y, w, h, col) {
    noStroke();
    fill(...col);
    rect(x, y, w, h);
  }
  function panel(x, y, w, h) {
    box(0, 0, 360, 640, [5, 11, 28, 176]);
    box(x, y, w, h, rule);
    box(x + 2, y + 2, w - 4, h - 4, [18, 30, 58]);
  }
  enhance("drawPanelBackdrop", function (c, f) {
    panel(f.x, f.y, f.w, f.h);
  });
  enhance("getTextColors", () => ({ main: white, sub: mist, accent: blue, panel: ink, edge: rule }));
  const rows = [
    ["cities", "CITIES", 464],
    ["scenery", "SCENERY", 414],
    ["view", "VIEW MODE", 350],
    ["temperature", "UNIT", 300],
    ["power", "LOW POWER", 250],
    ["update", "UPDATE NOW", 186],
  ];
  enhance("drawMenu", function (c) {
    panel(30, 115, 300, 448);
    text(this.fitCityName(c.name, 16), 50, 524);
    text("DONE", 310, 524, blue, "right");
    for (const y of [502, 389, 225]) box(50, y, 260, 1, rule);
    const kind = scenes[c.id];
    const state = DotWeatherData.cityDataState(this.getCity());
    const vals = [
      this.cities.length + "  >",
      ({ wire: "HOUSES", field: "FIELDS", hill: "HILLS", sea: "SEA" }[kind] || "CITY") + "  >",
      DotWeatherViewMode.get(this).toUpperCase(),
      "°" + this.temperatureUnit,
      this.lowPower ? "ON" : "OFF",
      this.getUpdateValue(),
    ];
    rows.forEach(([, label, y], i) => {
      text(label, 50, y);
      text(vals[i], 310, y, blue, "right");
    });
    text(
      state === "cached"
        ? "CACHED OPEN-METEO DATA"
        : state === "live"
          ? "WEATHER DATA: OPEN-METEO"
          : this.weatherStatus === "loading" ? "CONNECTING TO OPEN-METEO" : "WEATHER DATA: UNAVAILABLE",
      180,
      142,
      mist,
      "center",
      1.5,
    );
  });
  const indexAt = (u, t) => {
    const i = Math.round((473 - t.y) / 44);
    return t.x >= 21 && t.x <= 339 && i >= 0 && i < u.cities.length ? i : -1;
  };
  enhance("drawCitiesPanel", function () {
    panel(18, 76, 324, 498);
    text("CITIES", 36, 537);
    text("DONE", 324, 537, blue, "right");
    text(picked != null ? "TAP DESTINATION" : "DRAG TO REORDER", 36, 508, mist, "left", 1.5);
    text(this.cities.length + "/8", 324, 508, mist, "right", 1.5);
    let list = this.cities.slice();
    if (drag?.moved && drag.x < 280 && picked === null && drag.to >= 0)
      list.splice(drag.to, 0, list.splice(drag.from, 1)[0]);
    list.forEach((c, i) => {
      const y = 466 - i * 44,
        hot = c === this.cities[drag?.from ?? picked],
        active = c.id === this.getCity().id;
      if (hot || active) box(23, y - 14, 314, 42, hot ? [50, 84, 125] : [28, 48, 83]);
      for (let j = 0; j < 3; j++) box(37, y + j * 5 + 1, 16, 2, hot ? white : mist);
      text(this.fitCityName(c.name, 15), 70, y, active ? blue : white);
      text(c.countryCode || "", 271, y + 1, mist, "right", 1.5);
      text("EDIT", 325, y + 1, blue, "right", 1.5);
    });
    box(36, 142, 288, 1, rule);
    text(list.length < 8 ? "+ ADD CITY" : "8 / 8", 180, 104, list.length < 8 ? blue : mist, "center");
  });

  let scenes = {};
  const enter = U.enter;
  U.enter = function (ctx) {
    scenes = { ...SSE.storage.get("sceneryV1", null)?.byId };
    resetPick();
    return enter.call(this, ctx);
  };
  const remove = U.removeSelectedCity;
  U.removeSelectedCity = function () {
    const id = this.selectedCityId;
    remove.call(this);
    if (!this.cityIds.includes(id)) delete scenes[id];
  };
  const exitScene = U.exitView;
  U.exitView = function (save) {
    const edit = this.preview?.fromEdit === true;
    if (save && this.preview) scenes[this.preview.id] = this.preview.kind;
    exitScene.call(this, save);
    if (edit && save) {
      this.menuOpen = true;
      this.panelMode = "cities";
    }
  };
  enhance("drawCityActionsPanel", function () {
    const c = this.cities.find((v) => v.id === this.selectedCityId);
    if (!c) return;
    const kind = scenes[c.id];
    panel(28, 216, 304, 208);
    text(this.fitCityName(c.name, 16), 48, 385);
    text("BACK", 312, 385, blue, "right");
    text(this.getLocationDetail(c).slice(0, 28), 48, 360, mist, "left", 1.5);
    box(48, 343, 264, 1, rule);
    text("SCENERY", 48, 307);
    text(
      ({ wire: "HOUSES", field: "FIELDS", hill: "HILLS", sea: "SEA" }[kind] || "CITY") + " >",
      312,
      307,
      blue,
      "right",
    );
    box(48, 283, 264, 1, rule);
    text(
      this.confirmRemove ? "REMOVE?" : "REMOVE",
      48,
      243,
      this.cities.length > 1 ? [255, 178, 166] : [129, 143, 164],
    );
    if (this.confirmRemove) text("YES", 312, 243, white, "right");
  });
  const oldTouch = U.touch;

  function move(u, from, to) {
    if (to < 0 || from === to) return;
    const id = u.getCity().id;
    u.cityIds.splice(to, 0, u.cityIds.splice(from, 1)[0]);
    u.refreshCities();
    u.cityIndex = u.cityIds.indexOf(id);
    u.saveCityState(id);
  }
  enhance("touch", function (t, ctx) {
    if (this.menuOpen && !this.preview && this.panelMode === "cityActions") {
      const { x, y } = t;
      const key =
        x < 28 || x > 332 || y < 216 || y > 424 || y > 343
          ? "back"
          : y > 283
            ? "scene"
            : this.confirmRemove
              ? x >= 238
                ? "yes"
                : "cancel"
              : "remove";
      if (t.state === BEGAN) this.actionPress = key;
      if (t.state === CANCELLED || this.actionPress !== key) this.actionPress = null;
      if (t.state === ENDED && this.actionPress === key) {
        this.actionPress = null;
        this.confirmRemove = false;
        if (key === "back") this.panelMode = "cities";
        if (key === "scene") this.startView(this.selectedCityId, true);
        if (key === "remove" && this.cities.length > 1) this.confirmRemove = true;
        if (key === "yes" && this.cities.length > 1) this.removeSelectedCity();
      }
      return true;
    }
    if (
      !this.menuOpen ||
      this.preview ||
      this.transitioning ||
      this.wakeOnlyTouch ||
      !["menu", "cities"].includes(this.panelMode)
    )
      return oldTouch.call(this, t, ctx);
    if (t.state === CANCELLED) {
      resetPick();
      return true;
    }
    const { x, y } = t;
    if (this.panelMode === "menu") {
      if (t.state !== ENDED) return true;
      if (x < 30 || x > 330 || y < 115 || y > 563 || (y > 502 && x > 238)) {
        this.menuOpen = false;
        return true;
      }
      switch (rows.find((r) => Math.abs(y - r[2] - 7) < 25)?.[0]) {
        case "cities":
          this.panelMode = "cities";
          break;
        case "scenery":
          this.startView(this.getCity().id, "menu");
          break;
        case "view":
          DotWeatherViewMode.toggle(this);
          break;
        case "temperature":
          this.toggleTemperatureUnit();
          break;
        case "power":
          this.lowPower = !this.lowPower;
          SSE.storage.set("lowPower", this.lowPower);
          break;
        case "update":
          this.refreshWeather({ force: true, reason: "manual" });
          break;
      }
      return true;
    }
    let i = indexAt(this, t);
    if (t.state === BEGAN) {
      drag = i >= 0 ? { from: i, x, y, to: i, moved: false } : null;
      return true;
    }
    if (drag) {
      const d = drag;
      d.to = i;
      d.moved ||= Math.hypot(x - d.x, y - d.y) > 9;
      if (t.state !== ENDED) return true;
      drag = null;
      if (d.moved) {
        if (d.x < 280 && picked === null) move(this, d.from, i);
        resetPick();
        return true;
      }
      if (i !== d.from) {
        resetPick();
        return true;
      }
      if (picked !== null) {
        move(this, picked, i);
        resetPick();
      } else if (d.x < 67) picked = i;
      else if (d.x >= 280) {
        this.confirmRemove = false;
        this.selectedCityId = this.cityIds[i];
        this.panelMode = "cityActions";
      } else this.transitionToCity(i, ctx);
      return true;
    }
    if (t.state === ENDED) {
      resetPick();
      if (x < 18 || x > 342 || y < 76 || y > 574) this.panelMode = "menu";
      else if (y >= 506 && x >= 245) {
        this.menuOpen = false;
        this.panelMode = "menu";
      } else if (y < 142 && this.cities.length < 8) {
        this.panelMode = "addCity";
        this.openCitySearch();
      }
    }
    return true;
  });
})();
