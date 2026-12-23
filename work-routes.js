// Routes refer to the town containing this script. Standalone works stay standalone.
(function () {
    'use strict';
    const root = new URL('./', document.currentScript.src);
    const publicRoot = new URL('https://yumaniwa.town/');
    const book = {
        "work": {
            "oden": "oden",
            "ambertime": "ambertime",
            "dotweather": "dotweather",
            "by-the-way": "bytheway",
            "pumpoko": "pumpoko",
            "orbit": "orbit",
            "diorama-calendar": "calendar",
            "coffee-factory": "coffee",
            "rojiura-masala": "masala",
            "steamclock": "steamclock",
            "junkissa-dive": "dive",
            "midnight-cola": "cola",
            "yakitori-wars": "yumado"
        },
        "outside": {
            "dreamstravaganza": "muso",
            "a-giants-amusement": "giant"
        },
        "place": {
            "leisure_catalog": "patavision",
            "tomogushi_alley_map": "tomogushi",
            "leisure_center_map": "leisure",
            "yumado_street_map": "yumado-street",
            "onsen_slope_map": "onsen",
            "recreation_road_map": "recreation",
            "tourist_desk": "kanko"
        }
    };
    const byPath = Object.fromEntries(Object.entries(book.work).map(([id,n])=>[n,id]));
    function pathWork(){
        const path=new URL(location.href).pathname;
        if (!path.startsWith(root.pathname)) return '';
        const n=path.slice(root.pathname.length).replace(/\/$/,'');
        return Object.hasOwn(byPath,n)?byPath[n]:'';
    }
    const idPattern = /^[a-z0-9-]+$/;
    function lookup(id) {
        if (!idPattern.test(id || '')) return null;
        const work = window.getWorkById?.(id);
        return work?.status === 'open' ? work : null;
    }
    function links(id, english = false) {
        if (!idPattern.test(id || '')) return null;
        const intro = (english ? 'en/' : '') + 'w/' + id + '/';
        return {
            play: new URL(Object.hasOwn(book.work,id)?book.work[id]:'?work='+id,root).href,
            introduction: new URL(intro, root).href,
            // Result links retain instant play. Catalogue shares use publicIntroduction.
            share: new URL(intro + '?open=1', publicRoot).href,
            publicIntroduction: new URL(intro, publicRoot).href
        };
    }
    function address(kind, value) {
        const url = new URL(location.href);
        for (const key of ['work','spot','place','dest','destination','open']) url.searchParams.delete(key);
        url.pathname=root.pathname;
        const slug=book[kind] && Object.hasOwn(book[kind],value) && book[kind][value];
        if(slug)url.pathname+=slug;
        else if (value && !(kind === 'place' && value === 'station_plaza')) url.searchParams.set(kind, value);
        return url;
    }
    function requested() {
        const q = new URLSearchParams(location.search);
        return (q.get('work') || q.get('spot') || pathWork()).trim();
    }
    // Only the outer document owns work visits. Forward replays an existing entry.
    let replaying = false, closing = false, pending = false;
    // After a full reload the preceding history entry belongs to another
    // document. Close in this one to retain the exact restored coordinates.
    let restoredDocument = false;
    function terminal() {
        if (!replaying && !window.isWorkPlayerOpen) setAddress(address('place','leisure_catalog'), null);
    }
    function setAddress(url, id, push = false, point = null) {
        try {
            const state = {...history.state, townVisit: id, townOrigin: point};
            if (push) history.pushState(state, '', url);
            else history.replaceState(state, '', url);
            return true;
        } catch (_) {
            // A restricted web view can still open and dismiss the player.
            return false;
        }
    }
    function scene() {
        if (replaying || window.isWorkPlayerOpen || !window.isTownScene?.(currentScene)) return;
        const url = address('place', currentScene);
        if (url.href !== location.href || history.state?.townVisit) setAddress(url, null);
        window.TownInstall?.show(null);
    }
    function opened(work, direct) {
        if (work.id === 'yumaniwa-tourist-desk') {
            setAddress(address('place', 'tourist_desk'), null);
            return;
        }
        if (!lookup(work.id)) return;
        const target = address('work', work.id);
        if (replaying) {
            setAddress(target, work.id, false, history.state?.townOrigin);
        } else {
            restoredDocument = false;
            if (!direct) {
                const place = window.isTownScene(currentScene) ? currentScene : currentDestinationId;
                setAddress(address('place', place), null);
                const point = {place, x:player.x, y:player.y, dir:player.dir, label:work.returnLabel,
                    street:isTownScene(place) ? null : townWindowReturnPoint};
                setAddress(target, work.id, true, point);
            } else {
                setAddress(target, null);
            }
        }
        window.TownInstall?.show(work);
    }
    function requestBack(id) {
        if (!id || history.state?.townVisit !== id || replaying || restoredDocument) return false;
        if (pending || closing) return true;
        pending = true;
        try { history.back(); return true; }
        catch (_) { pending = false; return false; }
    }
    function sceneAfterReplay() {
        const place = isTownScene(currentScene) ? currentScene : currentDestinationId;
        setAddress(address('place',place), null);
    }
    function replay() {
        pending = false;
        const work = lookup(requested());
        if (closing) return;
        replaying = true;
        try {
            if (window.isWorkPlayerOpen) {
                if (currentWorkId && currentWorkId !== work?.id) {
                    if (window.TownWindow?.guard(replay)) return;
                    closing = true;
                    window.closeWorkPlayer();
                }
            } else if (work) {
                if (!resume(work.id)) sceneAfterReplay();
            }
        } finally { replaying = false; }
    }
    function closed(id) {
        if(id==='yumaniwa-tourist-desk'){sceneAfterReplay();return;}
        restoredDocument = false;
        if (!lookup(id)) return;
        window.TownInstall?.show(null);
        if (closing) {
            closing = false;
            // The user may have pressed Forward while the fade was running.
            if (lookup(requested())) {
                queueMicrotask(replay);
                return;
            }
        }
        sceneAfterReplay();
    }
    // A refresh keeps this tab's origin. A copied URL has no history state.
    function resume(id) {
        const work = lookup(id);
        const point = history.state?.townOrigin;
        if (!work || !point || history.state.townVisit !== id) return false;
        const previous = replaying;
        replaying = true;
        try {
            if (currentScene !== point.place && !openTownPlaceFromRoute(point.place)) return false;
            const street = !isTownScene(point.place) && point.street;
            const pos = street || point;
            if ((street ? street.sceneId === activeTownSceneDef?.id : isTownScene(point.place)) &&
                Number.isFinite(pos.x) && Number.isFinite(pos.y) &&
                pos.x >= 0 && pos.y >= 0 && pos.x + player.w <= MAP_WIDTH*TILE_SIZE &&
                pos.y + player.h <= MAP_HEIGHT*TILE_SIZE && !checkCollision(pos.x,pos.y)) {
                if (street) townWindowReturnPoint = {...street};
                else Object.assign(player,{x:pos.x,y:pos.y,dir:pos.dir,isMoving:false});
            }
            window.launchWork({...work,returnLabel:point.label});
            return true;
        } finally { replaying = previous; }
    }
    function boot() {
        window.addEventListener('popstate', replay);
        window.addEventListener('pagehide', () => {
            try {
                const state = history.state, key = 'yumaniwa.reload:' + root.pathname;
                if (state?.townOrigin && state.townVisit === pathWork()) {
                    sessionStorage.setItem(key, JSON.stringify({
                        state: {townVisit:state.townVisit, townOrigin:state.townOrigin},
                        path:location.pathname, at:Date.now()
                    }));
                } else sessionStorage.removeItem(key);
            } catch (_) { /* Storage may be disabled. Direct play remains available. */ }
        });
        const params = new URLSearchParams(location.search);
        const place = params.get('place') || params.get('dest') || params.get('destination');
        if(!requested() && Object.hasOwn(book.place,place) && (currentScene===place||place==='tourist_desk'&&window.isWorkPlayerOpen))setAddress(address('place',place),null);
        if (requested() && !lookup(requested())) scene();
        if (history.state?.townVisit && requested() === history.state.townVisit && window.isWorkPlayerOpen) {
            restoredDocument = true;
        }
        if (!window.isWorkPlayerOpen) window.TownInstall?.show(null);
    }
    // Authored doorstep tiles. A changed map must never put the visitor inside a prop.
    const alley = 'tomogushi_alley_map', hall = 'leisure_center_map', road = 'recreation_road_map';
    const doors = new Map([
        ['oden', [alley,17,15]], ['rojiura-masala',[alley,2,8]],
        ['junkissa-dive',[alley,8,8]], ['midnight-cola',[alley,13,8]], ['yakitori-wars',[alley,18,8]],
        ['ambertime',['yumado_street_map',19,7]], ['pumpoko',[road,10,16,'left']], ['orbit',[road,14,4,'right']],
        ['steamclock',[hall,4,10]], ['dotweather',[hall,20,12]], ['coffee-factory',[hall,4,17]],
        ['diorama-calendar',[hall,20,18]], ['by-the-way',[hall,18,18,'down']]
    ]);
    function destination(id) { return doors.get(id)?.[0]; }
    function arrival(id) {
        const door = doors.get(id);
        if (!door || currentScene !== door[0] || !window.townPixel) return;
        let [, x, y, dir = 'up'] = door;
        if (id === 'oden') {
            const cart = triggers.find(t => t.workId === id);
            if (cart) x = Math.round(cart.area.x + 1);
        }
        const start = getPlayerTile();
        if (!isWalkableTile(x,y) || checkCollision(x*TILE_SIZE,y*TILE_SIZE) ||
            !findPath(start.x,start.y,x,y)) return;
        const before = {x:player.x,y:player.y,dir:player.dir};
        Object.assign(player, {x:x*TILE_SIZE, y:y*TILE_SIZE, dir});
        const t = getNearbyTrigger();
        if (!(t?.workId === id || (id === 'ambertime' && t?.id === 'yumado_still'))) {
            Object.assign(player,before);
            return;
        }
        player.isMoving = false;
        updateInteractionHint();
        updateCurrentArea();
        return true;
    }
    // Public addresses are distinct from navigation, previews and catalogue shares.
    const outside = new Map([
        ['dreamstravaganza', 'https://itch.io/embed-upload/20583219?color=242431'],
        ['a-giants-amusement', 'https://itch.io/embed-upload/21369048?color=242431']
    ]);
    function publicPlay(id) {
        if (typeof id !== 'string' || !idPattern.test(id)) return null;
        if (outside.has(id)) return new URL(book.outside[id], publicRoot).href;
        return lookup(id) ? new URL(book.work[id] || '?work='+id,publicRoot).href : null;
    }
    function publicPlace(id) {
        if (!Object.hasOwn(book.place,id)) return null;
        return new URL(book.place[id], publicRoot).href;
    }
    function idForEntry(url) {
        for (const [id, embed] of outside) if (url === embed) return id;
        return window.WORKS?.find(w => w.status === 'open' && w.entry &&
            new URL(w.entry, root).href === url)?.id || null;
    }

    // One bit per ID. Never turn opens, recent destinations or saved games into plays.
    // Keep the old, read-only list intact. Separate keys avoid cross-tab lost updates.
    const legacy = 'yumaniwa.patavision.played.v1';
    const prefix = 'yumaniwa.played.v1.';
    const volatile = new Set();
    function hasPlayed(id) {
        if (!publicPlay(id)) return false;
        if (volatile.has(id)) return true;
        try {
            if (localStorage.getItem(prefix + id) === '1') return true;
            const old = JSON.parse(localStorage.getItem(legacy) || '[]');
            return Array.isArray(old) && old.includes(id);
        } catch { return false; }
    }
    // One replaceable bookmark, independent of the cumulative stamps.
    const lastKey = 'yumaniwa.ledger.last.v1';
    let unsavedLast = null;
    function lastPlayed() {
        if (unsavedLast) return unsavedLast;
        try { return localStorage.getItem(lastKey); }
        catch { return null; }
    }
    function rememberPlay(id) {
        if (!publicPlay(id)) return;
        try {
            if (localStorage.getItem(prefix + id) !== '1') localStorage.setItem(prefix + id, '1');
            volatile.delete(id);
        } catch { volatile.add(id); }
        try {
            localStorage.setItem(lastKey, id);
            unsavedLast = null;
        } catch { unsavedLast = id; }
    }
    function record(id) {
        const url = publicPlay(id);
        return url ? Object.freeze({id, url, played:hasPlayed(id), external:outside.has(id)}) : null;
    }

    // New games can expose a synchronous, read-only adapter.hasPlayed() for this launch.
    function evidence(id, win, mode, adapter) {
        const doc = win.document, a = adapter || win.townWindowAdapter;
        if (typeof a?.hasPlayed === 'function') return a.hasPlayed() === true;
        const scene = () => win.SSE?.app?.current?.();
        const view = () => mode ?? a?.state?.();
        switch (id) {
            case 'oden': {
                const title = doc.getElementById('titleScreen');
                return !!(title?.hidden || title?.classList.contains('soaking'));
            }
            case 'ambertime': return doc.body.dataset.entry === 'false';
            case 'by-the-way': return ['intro','playing','choose','beat','loss','cut','ending','still','paused'].includes(doc.getElementById('act')?.dataset.mode);
            case 'dotweather': return view() === 'play';
            case 'steamclock': return view() === 'clock';
            case 'diorama-calendar': return ['clock','play'].includes(view());
            case 'pumpoko': return ['play','pause'].includes(view());
            case 'orbit': return scene() === 'drift';
            case 'coffee-factory': return ['prep','brew','finish'].includes(scene());
            case 'rojiura-masala': return ['briefing','play','makanaiLeadin','result'].includes(scene());
            case 'midnight-cola': case 'junkissa-dive': case 'yakitori-wars':
                return !!a?.canPause?.() || ['pause','end'].includes(view());
            default: return false;
        }
    }
    // Hosts start only after validating and revealing a document. A completed
    // visit is distinct from cumulative history, including on a repeat visit.
    function observe(id, frame, valid, onPlay, persist = true) {
        if (!publicPlay(id)) return;
        const remote = outside.has(id), host = frame.ownerDocument;
        const doc = remote ? null : frame.contentDocument;
        if (!remote && !doc) return;
        let timer, delay = 90, stopped = false, interacted = false, played = false;
        const events = ['pointerup','click','keydown'];
        // PUMPOKO can enter play while the first drag is still held.
        if (id === 'pumpoko') events.push('pointerdown');
        function sample(mode, adapter) {
            if (stopped || played || !valid()) return;
            try {
                if (remote) {
                    // Cross-origin proxy only: a transfer of focus into the embed.
                    if (host.hidden || host.activeElement !== frame) return;
                } else if (!interacted || frame.contentDocument !== doc ||
                           !evidence(id, frame.contentWindow, mode, adapter)) return;
                played = true;
                clearTimeout(timer);
                if (persist) rememberPlay(id);
                onPlay?.();
            } catch { /* Optional evidence must never block saving or leaving. */ }
        }
        function defer() {
            clearTimeout(timer);
            timer = setTimeout(sample, 0);
        }
        // Start animations may outlast the first sample. Only evidence from
        // this visit can earn a stamp, never elapsed time or focus alone.
        function check() {
            timer = undefined;
            sample();
            if (stopped || played || doc.hidden || !valid() || frame.contentDocument !== doc) return;
            delay = Math.min(delay * 2, 1000);
            timer = setTimeout(check, delay);
        }
        function visibility() {
            if (!interacted || stopped || played) return;
            clearTimeout(timer);
            if (doc.hidden) {
                timer = undefined;
                sample();
            } else check();
        }
        function leaving() { sample(); }
        function input(e) {
            if (!e.isTrusted || played || stopped || !valid()) return;
            if (e.type === 'pointerdown' && (!e.isPrimary || e.button !== 0)) return;
            if (e.type === 'keydown' && ['Tab','Escape','Shift','Control','Meta','Alt'].includes(e.key)) return;
            interacted = true;
            if (timer == null || delay > 90) {
                clearTimeout(timer);
                delay = 90;
                timer = setTimeout(check, delay);
            }
        }
        if (remote) host.defaultView.addEventListener('blur', defer);
        else {
            for (const type of events) doc.addEventListener(type, input, {capture:true, passive:true});
            doc.addEventListener('visibilitychange', visibility);
            doc.defaultView?.addEventListener('pagehide', leaving);
        }
        function stop() {
            if (stopped) return;
            stopped = true;
            clearTimeout(timer);
            if (remote) host.defaultView.removeEventListener('blur', defer);
            else {
                for (const type of events) doc.removeEventListener(type, input, true);
                doc.removeEventListener('visibilitychange', visibility);
                doc.defaultView?.removeEventListener('pagehide', leaving);
            }
        }
        function finish() {
            if (stopped) return null;
            sample();
            stop();
            return played && valid() ? record(id) : null;
        }
        return Object.freeze({sample, stop, finish});
    }
    window.TownRecords = Object.freeze({record, hasPlayed, lastPlayed, observe, idForEntry,
        embed: id => outside.get(id) || null});
    const routes = {terminal, publicPlay, publicPlace, resume, arrival, destination, lookup, links, requested, address, opened, closed, boot, requestBack, scene};
    window.TownRoutes = Object.freeze(routes);
})();
