/* AmberTime uses the existing Yumaniwa/Plausible event naming contract. */
(function () {
  "use strict";
  try {
    if (window.AmberTimeAnalytics) return;
    const production = location.origin === "https://sukimastock.github.io" &&
      /^\/yumaniwa-town\/works\/ambertime\/(?:index\.html)?$/.test(location.pathname);
    const staging = location.origin === "https://sukimastock.github.io" &&
      /^\/yumaniwa-town-staging\/works\/ambertime\/(?:index\.html)?$/.test(location.pathname);
    const query = new URLSearchParams(location.search);
    if ((!production && !staging) || query.has("debug") || query.has("preview")) return;
    const embedded = window.parent !== window;
    let started = false;
    const emit = (event) => {
      try {
        if (staging) console.info("[AmberTime Analytics]", event);
        else if (embedded) window.parent.trackYumaniwaEvent(event, { work: "ambertime" });
        else window.plausible(event);
      } catch (_) { /* Analytics must never interrupt gameplay. */ }
    };
    const milestone = (operation) => {
      const key = operation?.key;
      if (key === "stop" || key === "complete-usual") return "First Distillation";
      if (["bottle", "bottle-branded", "bottle-counted-branded"].includes(key)) return "First Bottling";
      if ((["local-shelf", "store-assign", "regional-assign"].includes(key) && operation.value?.count > 0) ||
          ["regional-deliver", "stockist-deliver", "stockist-accept-delivery", "accept-shop-delivery", "deliver-shop"].includes(key)) return "First Delivery";
      if (["staff-reserve", "staff-repeat-reserve", "reserve-usual", "bottling-delegate", "bottling-reserve"].includes(key) ||
          (key === "set-auto-supply" && operation.value?.enabled === true)) return "First Delegation";
      return null;
    };
    window.AmberTimeAnalytics = Object.freeze({
      gameStart() {
        if (started) return;
        started = true;
        emit("Game Start: ambertime");
      },
      committed(before, after) {
        try {
          const previous = before?.operations, next = after?.operations;
          if (!Array.isArray(previous) || !Array.isArray(next) || next.length <= previous.length) return;
          const emitted = new Set();
          for (let i = previous.length; i < next.length; i++) {
            const operation = next[i];
            if (operation?.key === "generation-handover") {
              emit("AmberTime: Succession");
              continue;
            }
            const name = milestone(operation);
            if (!name || emitted.has(name)) continue;
            emitted.add(name);
            if (!previous.some(old => milestone(old) === name)) emit("AmberTime: " + name);
          }
        } catch (_) { /* Never affect saving, including unexpected old records. */ }
      }
    });
    // The town already counts Work Open for its embedded player; only standalone needs this.
    if (embedded) return;
    if (production) {
      window.plausible = window.plausible || function () {
        (window.plausible.q = window.plausible.q || []).push(arguments);
      };
      window.plausible.init = window.plausible.init || function (options) {
        window.plausible.o = options || {};
      };
      window.plausible.init();
      const script = document.createElement("script");
      script.async = true;
      script.src = "https://plausible.io/js/pa-sYe-y0PqpZapFe6FJVlK2.js";
      document.head.appendChild(script);
    }
    emit("Work Open: ambertime");
  } catch (_) { /* Fail open even when script loading or storage is restricted. */ }
})();
