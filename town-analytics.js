/* ==========================================
   湯間庭町 / Plausible 行動計測

   production だけ Plausible へ送信する。
   staging では通信せず、Console にイベント内容だけ表示する。

   Events:
   - Map Open
   - District Enter: <scene-id>
   - After Work: <scene-id>
   - Shop Visit: <work-id>
   - Venue Open: <venue>
   - Work Open: <work-id>
   - Work Close: <work-id>
   - Share: <work-id>

   Starter プランでも作品別に見分けられるよう、作品ID・施設IDは
   Custom Properties ではなくイベント名そのものへ含める。
   ========================================== */
(function () {
    "use strict";

    if (window.__YUMANIWA_ANALYTICS_READY__) return;
    window.__YUMANIWA_ANALYTICS_READY__ = true;

    var IS_STAGING = window.location.origin !== "https://yumaniwa.town" || /\/yumaniwa-town-staging(?:\/|$)/.test(window.location.pathname || "");
    var PLAUSIBLE_SCRIPT = "https://plausible.io/js/pa-sYe-y0PqpZapFe6FJVlK2.js";
    var workOpenSource = "";
    var previousWorkId = "";
    var currentWorkSource = "";

    window.__YUMANIWA_ANALYTICS_DEBUG__ = IS_STAGING;

    function getWork(workId) {
        if (!workId || typeof window.getWorkById !== "function") return null;
        return window.getWorkById(String(workId));
    }

    function normalizeProps(name, props) {
        var source = props || {};
        var normalized = {};
        var key;

        for (key in source) {
            if (Object.prototype.hasOwnProperty.call(source, key)) {
                normalized[key] = source[key];
            }
        }

        if (name === "Work Open") {
            var workId = String(normalized.work || normalized.work_id || window.currentWorkId || "unknown");
            var work = getWork(workId);
            var fromWorkId = previousWorkId || "none";
            var openSource = workOpenSource || normalized.source || normalized.entry || "town";
            previousWorkId = workId;
            currentWorkSource = openSource;

            return {
                work: workId,
                from_work: fromWorkId,
                venue: (work && work.venue) || normalized.venue || "unknown",
                source: openSource,
                launch: normalized.launch || (work && work.launch) || "unknown"
            };
        }

        if (name === "Share") {
            var shareWorkId = String(normalized.work || normalized.work_id || window.currentWorkId || "unknown");
            var shareWork = getWork(shareWorkId);

            return {
                work: shareWorkId,
                venue: (shareWork && shareWork.venue) || normalized.venue || "unknown",
                method: normalized.method || "native"
            };
        }

        return normalized;
    }

    function getEventName(name, props) {
        var eventName = String(name || "Event");
        var normalized = props || {};

        if (name === "Work Open" || name === "Work Close" || name === "Share") {
            var workId = String(normalized.work || normalized.work_id || window.currentWorkId || "unknown");
            return eventName + ": " + workId;
        }

        if (name === "Venue Open") {
            var venueId = String(normalized.venue || "unknown");
            return eventName + ": " + venueId;
        }

        return eventName;
    }

    function logDebug(name, props, options) {
        if (!window.__YUMANIWA_ANALYTICS_DEBUG__ || !window.console) return;
        var interactive = !(options && options.interactive === false);
        window.console.info("[Yumaniwa Analytics]", name, props || {}, { interactive: interactive });
    }

    function track(name, props, options) {
        var normalized = normalizeProps(name, props);
        var eventName = getEventName(name, normalized);
        var eventOptions = options || {};

        if (IS_STAGING) {
            logDebug(eventName, normalized, eventOptions);
            return false;
        }

        try {
            if (typeof window.plausible !== "function") return false;
            var payload = { props: normalized };
            if (eventOptions.interactive === false) {
                payload.interactive = false;
            }
            window.plausible(eventName, payload);
            return true;
        } catch (error) {
            return false;
        }
    }

    // main.js に残っている Work Open フックも、この共通関数へ流す。
    window.trackYumaniwaEvent = track;

    // The terminal launches directly; keep the same temporary attribution scope as legacy guide menus.
    window.launchYumaniwaGuideWork = function (work) {
        if (typeof window.launchWork !== "function") return;
        var previousSource = workOpenSource;
        workOpenSource = "guide";
        try {
            return window.launchWork(work);
        } finally {
            workOpenSource = previousSource;
        }
    };

    function loadPlausible() {
        if (IS_STAGING) return;
        if (document.getElementById("yumaniwa-plausible-script")) return;

        window.plausible = window.plausible || function () {
            (window.plausible.q = window.plausible.q || []).push(arguments);
        };
        window.plausible.init = window.plausible.init || function (options) {
            window.plausible.o = options || {};
        };
        window.plausible.init();

        var script = document.createElement("script");
        script.id = "yumaniwa-plausible-script";
        script.async = true;
        script.src = PLAUSIBLE_SCRIPT;
        document.head.appendChild(script);
    }

    function wrapStationGuideMap() {
        var baseOpen = window.openStationGuideMap;
        if (typeof baseOpen !== "function" || baseOpen.__yumaniwaAnalyticsWrapped) return;

        function wrappedOpenStationGuideMap() {
            track("Map Open", {
                from_work: previousWorkId || "none",
                scene: String(window.currentScene || "unknown")
            });
            return baseOpen.apply(this, arguments);
        }

        wrappedOpenStationGuideMap.__yumaniwaAnalyticsWrapped = true;
        window.openStationGuideMap = wrappedOpenStationGuideMap;
    }

    // Only accepted physical shop triggers qualify. Route opens and cabinet plays bypass them.
    const alleyShops = new Set(['oden', 'yakitori-wars', 'midnight-cola', 'junkissa-dive', 'rojiura-masala']);
    window.YUMANIWA_TRIGGER_ANALYTICS = {
        onTriggerActivated: function (trigger, sceneId) {
            const shop = sceneId === 'tomogushi_alley_map' && trigger.type === 'work' && alleyShops.has(trigger.workId)
                ? trigger.workId
                : sceneId === 'yumado_street_map' && trigger.id === 'yumado_still' ? 'ambertime' : '';
            if (shop && window.isWorkPlayerOpen && window.currentWorkId === shop) {
                track('Shop Visit: ' + shop, { scene:sceneId }, { interactive:false });
            }
            var venueTargets = { tomogushi_game_board: 'tomogushi_alley', leisure_catalog: 'leisure_center' };
            if (trigger.type === 'menu' && venueTargets[trigger.target]) {
                track('Venue Open', {
                    venue: venueTargets[trigger.target], guide: String(trigger.target),
                    from_work: previousWorkId || 'none', scene: sceneId
                });
            }
        }
    };

    function wrapDestinationMenuSelection() {
        var baseHandle = window.handleDestinationMenuItem;
        if (typeof baseHandle !== "function" || baseHandle.__yumaniwaAnalyticsWrapped) return;

        function wrappedHandleDestinationMenuItem(destId, index) {
            var previousSource = workOpenSource;

            if (destId === "tomogushi_game_board" || destId === "leisure_catalog") {
                workOpenSource = "guide";
            } else {
                workOpenSource = "";
            }

            try {
                return baseHandle.apply(this, arguments);
            } finally {
                workOpenSource = previousSource;
            }
        }

        wrappedHandleDestinationMenuItem.__yumaniwaAnalyticsWrapped = true;
        window.handleDestinationMenuItem = wrappedHandleDestinationMenuItem;
    }

    // Keep the last physical district across menus, overlays and same-map restores.
    const districts = new Set(['station_plaza', 'tomogushi_alley_map', 'yumado_street_map',
        'onsen_slope_map', 'recreation_road_map', 'leisure_center_map']);
    let lastDistrict = '', afterWorkOrigin = '';
    function district(scene) {
        if (!districts.has(scene) || window.isWorkPlayerOpen || scene === lastDistrict) return;
        lastDistrict = scene;
        track('District Enter: ' + scene, {}, { interactive:false });
        if (afterWorkOrigin && scene !== afterWorkOrigin) {
            afterWorkOrigin = '';
            track('After Work: ' + scene, {}, { interactive:false });
        }
    }
    window.addEventListener?.('yumaniwa:arrival-ready', () => district(window.currentScene), { once:true });

    // A close is committed after the fade, not when the close button is tapped.
    // Only a document's initial work can start the direct funnel. The ledger
    // fragment is transient, never part of the printed address or stored data.
    let entryWork = '', directReady = '', returning = null, directWalk = null;
    try {
        const ledger = window.location.hash === '#ym-ledger';
        if (ledger) window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search);
        if (!ledger && !window.history.state?.townOrigin &&
            !['reload','back_forward'].includes(window.performance?.getEntriesByType?.('navigation')[0]?.type)) {
            entryWork = window.TownRoutes?.requested?.() || '';
        }
    } catch (_) {}
    window.addEventListener?.('yumaniwa:played-return', ({detail}) => {
        if (returning && detail?.source === 'direct' && detail.id === returning.work) returning.played = true;
    });

    const paperGoals = new Set(['Match Label Take','Match Label Copy','Ticket Take','Ticket Copy','Ledger Open','Ledger Copy','Ledger Visit']);
    const lastAction = new WeakMap();
    window.trackTownPaperGoal = function (name, control) {
        if (!paperGoals.has(name) || !control) return;
        const now = Date.now(), last = lastAction.get(control);
        if (last?.name === name && now - last.at < 600 && / Copy$| Visit$/.test(name)) return;
        lastAction.set(control, {name, at:now});
        track(name, {}, {interactive:false});
    };

    let exploringFrom = '', readyId = '', lastReady = '';
    window.TownVisits = Object.freeze({
        district,
        opened() { directReady = ''; directWalk = null; readyId = ''; exploringFrom = ''; afterWorkOrigin = ''; },
        loaded(id) {
            if (!getWork(id) || readyId === id) return;
            readyId = id;
            directReady = entryWork === id && currentWorkSource === 'direct' ? id : '';
            entryWork = '';
            if (directReady) track('Direct Work Ready', {work:id}, {interactive:false});
            track('Work Ready: ' + id, { work:id, source:currentWorkSource }, { interactive:false });
            if (lastReady && lastReady !== id) {
                track('Work Transition', { from_work:lastReady, work:id }, { interactive:false });
            }
            lastReady = id;
        },
        closed(id, direct) {
            if (!id) return;
            const work = getWork(id);
            track('Work Close', {
                work:id, venue:work?.venue || 'unknown',
                source:currentWorkSource || (direct ? 'direct' : 'town')
            });
            exploringFrom = readyId === id ? id : '';
            entryWork = '';
            if (direct && exploringFrom && directReady === id) {
                // main.js dispatches played-return synchronously just after closed().
                const visit = {work:id, played:false};
                returning = directWalk = visit;
                Promise.resolve().then(() => {
                    if (returning === visit) returning = null;
                    track('Direct Town Return', visit, {interactive:false});
                });
            }
            directReady = '';
            // A terminal's scene is a menu. Its underlying map is the departure point.
            const origin = window.activeTownSceneDef?.id;
            afterWorkOrigin = exploringFrom && districts.has(origin) ? origin : '';
            if (window.YUMANIWA_ARRIVAL_READY) district(window.currentScene);
            readyId = '';
            currentWorkSource = '';
        },
        moved(scene) {
            if (!exploringFrom) return;
            const work = exploringFrom;
            exploringFrom = '';
            if (directWalk?.work === work) {
                track('Direct Town Explore', directWalk, {interactive:false});
                directWalk = null;
            }
            track('Town Explore', { from_work:work, scene });
        }
    });

    // share-bridge.js は navigator.share() を呼ぶため、成功Promiseだけを後付けで計測する。
    // 共有キャンセルや失敗は Share に数えない。
    function wrapNativeShare() {
        if (!window.navigator || typeof window.navigator.share !== "function") return;
        if (window.navigator.share.__yumaniwaAnalyticsWrapped) return;

        var baseShare = window.navigator.share.bind(window.navigator);

        function wrappedShare(data) {
            var workId = String(window.currentWorkId || "");
            return Promise.resolve(baseShare(data)).then(function (result) {
                if (workId) {
                    track("Share", {
                        work: workId,
                        method: "native"
                    });
                }
                return result;
            });
        }

        wrappedShare.__yumaniwaAnalyticsWrapped = true;

        try {
            window.navigator.share = wrappedShare;
        } catch (error) {
            try {
                Object.defineProperty(window.navigator, "share", {
                    configurable: true,
                    writable: true,
                    value: wrappedShare
                });
            } catch (ignored) {
                // Web Share APIを上書きできない環境では、共有機能自体はそのまま使う。
            }
        }
    }

    loadPlausible();
    wrapStationGuideMap();
    wrapDestinationMenuSelection();

    wrapNativeShare();

    // main.js の初期ルート処理が先に走った環境では、既に開いている直リンク作品を補足する。
    if (window.isWorkPlayerOpen && window.currentWorkId) {
        var currentWork = getWork(window.currentWorkId);
        track("Work Open", {
            work_id: window.currentWorkId,
            launch: currentWork && currentWork.launch,
            entry: window.isDirectWorkVisit ? "direct" : "town"
        });
    }
})();
