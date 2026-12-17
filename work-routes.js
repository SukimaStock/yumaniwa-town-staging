// Routes refer to the town containing this script. Standalone works stay standalone.
(function () {
    'use strict';
    const root = new URL('./', document.currentScript.src);
    const publicRoot = new URL('https://yumaniwa.town/');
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
            play: new URL('?work=' + id, root).href,
            introduction: new URL(intro, root).href,
            // A staging-only candidate has no public discovery page yet.
            share: new URL(intro + '?open=1', id === 'by-the-way' ? root : publicRoot).href,
            publicIntroduction: new URL(intro, publicRoot).href
        };
    }
    function address(kind, value) {
        const url = new URL(location.href);
        for (const key of ['work','spot','place','dest','destination','open']) url.searchParams.delete(key);
        if (value && !(kind === 'place' && value === 'station_plaza')) url.searchParams.set(kind, value);
        return url;
    }
    function requested() {
        const q = new URLSearchParams(location.search);
        return (q.get('work') || q.get('spot') || '').trim();
    }
    // Only the outer document owns work visits. Forward replays an existing entry.
    let replaying = false, closing = false, pending = false;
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
        if (!lookup(work.id)) return;
        const target = address('work', work.id);
        if (!replaying) {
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
        if (!id || history.state?.townVisit !== id || replaying) return false;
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
        if (requested() && !lookup(requested())) scene();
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
    const routes = {resume, arrival, destination, lookup, links, requested, address, opened, closed, boot, requestBack, scene};
    window.TownRoutes = Object.freeze(routes);
})();
