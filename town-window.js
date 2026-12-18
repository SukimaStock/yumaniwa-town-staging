// Town owns navigation. Same-origin works own their timing, input and storage.
(() => {
    'use strict';
    const get = id => document.getElementById(id);
    const layer = get('work-player'), frame = get('work-player-frame');
    const lang = (ja, en) => document.documentElement.lang === 'en' ? en : ja;
    if (!layer || !frame || get('town-window')) return;
    let visit;
    const panel = document.createElement('div');
    panel.id = 'town-window';
    panel.hidden = true;
    panel.innerHTML = `
      <canvas id="tw-line" aria-hidden="true" hidden></canvas>
      <button id="tw-menu" type="button"></button>
      <button id="tw-backdrop" type="button" hidden></button>
      <button id="tw-close" type="button"></button>
      <div id="tw-edge" aria-hidden="true"><i></i><i></i><i></i></div>
      <button type="button" id="tw-pause" hidden><span aria-hidden="true">Ⅱ</span></button>
      <div id="tw-rest" hidden><div><span></span><button type="button" id="tw-resume"></button></div></div>
      <div role="status" id="tw-status" hidden></div>
      <dialog id="tw-dialog" aria-labelledby="tw-note">
        <p id="tw-note"></p>
        <button type="button" id="tw-cancel"></button><button type="button" id="tw-ok"></button>
      </dialog>`;
    layer.append(panel);
    const close = get('tw-close'), menu = get('tw-menu');
    const pause = get('tw-pause'), rest = get('tw-rest'), dialog = get('tw-dialog');
    const status = get('tw-status');
    const buttons = [get('tw-cancel'), get('tw-ok')];
    const OPEN_MS = 1000;
    const EDGE_GAP_MS = 500, RIM_MS = 5000, FADE_MS = 360;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const backdrop = get('tw-backdrop');

    // The rim is one CSS pixel throughout. Both halves start on the lower
    // edge, rest at the turns, meet above and withdraw towards the side taps.
    const line = get('tw-line');
    const lightPaper = new Set(['oden','pumpoko','diorama-calendar','coffee-factory']);
    const firstCue = {start:1180, join:1780, release:2020, finish:2240};
    const shortCue = {start:620, join:1000, release:1160, finish:1370};
    function drawLine(v, t) {
        const still = t === undefined;
        const q = v.cue || firstCue;
        if (!still && t < q.start) return;
        const g = line.getContext('2d');
        if (!g) return;
        line.hidden = false;
        const w = line.clientWidth, h = line.clientHeight;
        if (line.width !== w) line.width = w;
        if (line.height !== h) line.height = h;
        g.clearRect(0,0,w,h);
        const pad = Math.max(1, Math.round(5 * Math.min(1,w/390,h/693)));
        const W = w-2*pad, H = h-2*pad;
        if (W < 2 || H < 3) return;
        const bottom = Math.ceil(W/2), side = H-2, top = bottom+side, length = top+bottom;
        let tail = 0, end = length;
        if (!still) {
            const p = Math.min(1,(t-q.start)/(q.join-q.start));
            const ease = x => .61*x + .39*x*x*(3-2*x);
            const pos = p < .145 ? ease(p/.145)*bottom : p < .17 ? bottom :
                p < .83 ? bottom+side*ease((p-.17)/.66) : p < .855 ? top : top+bottom*ease((p-.855)/.145);
            const f = Math.max(0,Math.min(1,(t-q.release)/(q.finish-q.release)));
            tail = Math.round(length/2*f*f*(3-2*f));
            end = Math.min(Math.max(1,Math.round(pos)), length-tail);
        }
        const joined = still || t >= q.join;
        const ink = lightPaper.has(v.id) ? (joined ? '#173f39' : '#b24029') : (joined ? '#fff7e5' : '#ffdfad');
        // A daytime sky can sit above a dark foreground. The two cities
        // in DotWeather may be on opposite sides of sunset.
        const horizon = Math.round(h*.82);
        function stroke(x,y,width,height,bright) {
            const sky = bright ? Math.max(0, Math.min(height, horizon-y)) : 0;
            if (sky) {
                g.fillStyle = joined ? '#102d33' : '#173f39';
                g.fillRect(x,y,width,sky);
            }
            g.fillStyle = ink;
            g.fillRect(x,y+sky,width,height-sky);
        }
        function mirror(x,y,width,height) {
            stroke(pad+x,pad+y,width,height,v.skyLeft);
            stroke(pad+W-x-width,pad+y,width,height,v.skyRight);
        }
        const low = Math.min(bottom,end);
        if (low > tail) mirror(bottom-low,H-1,low-tail,1);
        const a = Math.max(bottom,tail), b = Math.min(end,top);
        if (b > a) mirror(0,H-1-(b-bottom),1,b-a);
        if (end > top) mirror(0,0,end-top,1);
    }

    function liftSign(v) {
        clearTimeout(v.waiting);
        layer.classList.remove('tw-waiting');
        v.logo?.discard();
        v.logo = null;
        cancelAnimationFrame(v.paint);
        clearTimeout(v.cutoff);
        if (!v.show) {
            line.hidden = true;
            line.width = line.height = 0;
        }
    }
    function startSign(v) {
        const logo = v.logo;
        if (!logo || document.hidden) return liftSign(v);
        const memory = window.YumaniwaMemory;
        const fast = memory?.hasFlag('yunowaWorkOpeningSeen');
        if (!fast) memory?.recordFlag('yunowaWorkOpeningSeen');
        v.cue = fast ? shortCue : firstCue;
        const still = reduced.matches || !logo.station;
        let hasStation;
        const now = performance.now();
        const start = now - Math.min(now-logo.shown, still ? 100 : fast ? 72 : 200);
        const duration = still ? 360 : v.cue.finish;
        const signEnd = still ? 360 : fast ? 850 : 1600;
        const paper = {oden:'#e4e0d7','midnight-cola':'#17110f',dotweather:'#131d3c'}[v.id] ||
            layer.style.getPropertyValue('--tw-surface');
        logo.measure();
        function paint() {
            if (visit !== v) return;
            const t = performance.now() - start;
            if (document.hidden || t >= duration || (!still && reduced.matches)) return liftSign(v);
            if (v.logo && t >= signEnd) {
                logo.discard();
                v.logo = null;
            }
            if (v.logo) {
                if (v.resizeLogo) { logo.measure(); v.resizeLogo = false; }
                // No late pop-in. Missing art fades as a still on the same
                // schedule, and the line keeps its independent deadline.
                if (!still && hasStation === undefined && (logo.station.naturalWidth || t >= (fast ? 72 : 280))) {
                    hasStation = !!logo.station.naturalWidth;
                }
                if (!still && !hasStation) logo.draw(360*t/signEnd,fast,true);
                else logo.draw(t,fast,still,paper);
            }
            if (!still) drawLine(v,t);
            v.paint = requestAnimationFrame(paint);
        }
        v.cutoff = setTimeout(() => liftSign(v), duration-(now-start));
        paint();
    }

    // Use the nearby exhibit when walking. A shelf or an off-screen
    // destination has no physical point in the current view.
    function doorstep() {
        const door = window.isTownScene?.(window.currentScene) && window.getNearbyTrigger?.();
        const area = door?.area;
        if (area && (door.windowId || door.workId) === visit.id) {
            const cam = window.getCamera(), map = get('game-canvas').getBoundingClientRect();
            const box = layer.getBoundingClientRect();
            const px = ((area.x + area.w / 2) * TILE_SIZE - cam.cameraX) / cam.viewW;
            const py = ((area.y + area.h / 2) * TILE_SIZE - cam.cameraY) / cam.viewH;
            if (px >= 0 && px <= 1 && py >= 0 && py <= 1) {
                const x = map.left + map.width * px - box.left - box.width / 2;
                const y = map.top + map.height * py - box.top - box.height / 2;
                return {x,y};
            }
        }
        return null;
    }
    function folded() {
        const {x,y} = doorstep() || {x:0,y:0};
        return 'translate(' + x + 'px,' + y + 'px) scale(.06)';
    }

    function depart(done) {
        if (!visit?.loaded || reduced.matches || !frame.animate) return false;
        liftSign(visit);
        visit.motion?.cancel();
        const from = getComputedStyle(frame).transform;
        layer.classList.add('tw-leaving');
        const motion = frame.animate([{transform:from,opacity:1},
            {transform:folded(),opacity:0}], {duration:430,easing:'cubic-bezier(.42,.03,.42,1)',fill:'forwards'});
        visit.motion = motion;
        motion.finished.then(done, done);
        return true;
    }

    const sign = layer.querySelector('.work-player-loading-card');
    // Capture before townStillness.reset() collapses the illustrated prompt.
    function promptPosition(id) {
        const hint = get('interaction-hint');
        if (!id || !hint || !window.isTownScene?.(window.currentScene)) return null;
        const door = window.getNearbyTrigger?.();
        if ((door?.windowId || door?.workId) !== id) return null;
        const rect = hint.getBoundingClientRect();
        const bounds = layer.parentElement.getBoundingClientRect();
        if (!rect.width || !rect.height || !bounds.width || !bounds.height) return null;
        return {
            x:(rect.left + rect.width/2 - bounds.left) / bounds.width,
            y:(rect.top + rect.height/2 - bounds.top) / bounds.height
        };
    }
    function placeSign() {
        const v = visit;
        if (!v || !layer.classList.contains('tw-pending') || !sign.offsetWidth) return;
        const w = panel.clientWidth, h = panel.clientHeight;
        const margin = sign.offsetWidth / 2 + 10;
        const y = sign.offsetHeight / 2 + 10;
        const at = v.prompt;
        const cx = at ? Math.max(margin,Math.min(w-margin,w*at.x)) : w/2;
        const cy = at ? Math.max(y,Math.min(h-y-76,h*at.y)) : h/2;
        sign.style.setProperty('--sign-x',Math.round(cx)+'px');
        sign.style.setProperty('--sign-y',Math.round(cy)+'px');
    }
    new ResizeObserver(placeSign).observe(sign);
    function failed() {
        if (!visit || !layer.classList.contains('tw-pending')) return;
        liftSign(visit);
        const label = get('work-player-loading-label');
        label.classList.add('tw-error');
        label.textContent = lang('読み込めませんでした','Could not load');
        frame.setAttribute('aria-busy','false');
    }

    // The iframe always owns the whole safe rectangle. The work fits its
    // controls and logical playfield just once, in that same coordinate space.
    new ResizeObserver(placeSign).observe(panel);
    window.addEventListener('resize', placeSign);

    // Carry the current paper or scene colour under the notch and home
    // indicator. Leave those strips outside the work's input space.
    function syncSurface(doc, backdrop) {
        const surface = backdrop || [doc.body, doc.documentElement].filter(Boolean)
            .map(el => getComputedStyle(el).backgroundColor)
            .find(color => color !== 'rgba(0, 0, 0, 0)');
        layer.style.setProperty('--tw-surface', surface || '#080a0d');
        if (visit.id === 'dotweather') {
            const skies = (surface || '').matchAll(/linear-gradient\(rgb\((\d+),\s*(\d+),\s*(\d+)\)/g);
            const bright = Array.from(skies, ([,r,g,b]) => .2126*r + .7152*g + .0722*b > 125);
            visit.skyLeft = bright[0];
            visit.skyRight = bright.at(-1);
            if (visit.show && layer.dataset.yunowa === 'direct') drawLine(visit);
        }
    }

    function tick() {
        const v = visit;
        if (!v?.adapter || v.stateFailed || layer.inert || document.hidden || v.busy || dialog.open) return;
        try {
            const a = v.adapter;
            const state = a.state();
            // A city change may repaint the sky without changing the game
            // state. Read the work's inline paint without a layout flush.
            const backdrop = v.doc.body?.style.getPropertyValue('--tw-surface');
            if (state !== v.surfaceState || backdrop !== v.backdrop) {
                v.surfaceState = state;
                v.backdrop = backdrop;
                syncSurface(v.doc, backdrop);
            }
            const paused = state === 'pause' && !!a.resume;
            pause.hidden = v.show || !a.pause || !a.canPause();
            if (rest.hidden === paused) {
                rest.hidden = !paused;
                frame.inert = paused;
                if (paused) get('tw-resume').focus({preventScroll:true});
            }
        } catch (error) {
            // A broken child must not mount a different window or disable
            // the return target. Preserve beforeClose even if state() fails.
            console.warn('Work state unavailable',error);
            clearInterval(v.timer);
            v.stateFailed = true;
            rest.hidden = pause.hidden = true;
            frame.inert = false;
        }
    }
    function detach() {
        const v = visit;
        visit = null;
        panel.hidden = true;
        panel.classList.remove('tw-fading');
        layer.classList.remove('tw-ready','tw-preview','tw-visible','tw-leaving');
        delete layer.dataset.window;
        delete layer.dataset.yunowa;
        layer.style.removeProperty('--tw-surface');
        if (!v) return;
        v.show = false;
        liftSign(v);
        v.keys.abort();
        v.entryObserver?.disconnect();
        clearInterval(v.timer);
        clearTimeout(v.fade);
        clearTimeout(v.notice);
        clearTimeout(v.shield);
        v.motion?.cancel();
        if (dialog.open) dialog.close();
        backdrop.hidden = status.hidden = rest.hidden = pause.hidden = true;
        frame.inert = false;
    }
    function prepare(id, direct, prompt) {
        if (!id) return;
        if (visit) detach();
        const v = visit = {id, lastEdge:null, keys:new AbortController(), href:location.href, history:history.state};
        v.prompt = direct ? null : prompt;
        get('tw-work-name').textContent = get('work-player-title').textContent;
        layer.dataset.window = id;
        // A work opened on foot also has a ?work URL by now. Only the original
        // route knows whether the visitor entered directly or came from town.
        if (window.TownRoutes?.lookup(id)) layer.dataset.yunowa = direct ? 'direct' : 'town';
        if (layer.dataset.yunowa === 'direct') {
            const logo = window.YunowaWorkSign;
            if (logo?.target === id) {
                logo.claim(get('work-player-content'));
                v.logo = logo;
                v.waiting = setTimeout(() => {
                    if (visit === v && !v.loaded && v.logo) layer.classList.add('tw-waiting');
                }, 800);
            }
            const size = new ResizeObserver(() => {
                if (v !== visit) return;
                if (v.logo && !v.loaded) {
                    v.logo.measure();
                    v.logo.draw(0,false,true);
                } else if (v.logo) v.resizeLogo = true;
                if (v.show) drawLine(v);
            });
            size.observe(panel);
            v.keys.signal.addEventListener('abort', () => size.disconnect());
        }
        panel.hidden = false;
        pause.ariaLabel = lang('一時停止','Pause');
        rest.querySelector('span').textContent = lang('ひとやすみ','Paused');
        get('tw-resume').textContent = id === 'pumpoko' ? lang('旅をつづける','Continue journey') : lang('つづける','Resume');
        installRim(v, v.keys.signal);
        placeSign();
    }
    function rim(v, show) {
        if (visit !== v || v.busy || dialog.open || layer.inert) return;
        clearTimeout(v.fade);
        v.lastEdge = null;
        if (show && !v.show) window.prepareTownReturn?.();
        v.show = show;
        liftSign(v);
        if (show && layer.dataset.yunowa === 'direct') drawLine(v);
        layer.classList.remove('tw-preview');
        layer.classList.toggle('tw-visible', show);
        menu.hidden = show;
        backdrop.hidden = !show;
        tick();
    }
    function installRim(v, signal) {
        close.textContent = close.ariaLabel = lang('町へ戻る','Back to town');
        backdrop.ariaLabel = lang('作品を続ける','Continue');
        menu.hidden = false;
        menu.textContent = lang('町の縁を開く','Show town rim');
        menu.addEventListener('click', () => {
            rim(v,true);
            close.focus({preventScroll:true});
        }, {signal});
        const resume = () => {
            rim(v,false);
            if (!frame.inert) frame.contentWindow.focus();
            else if (!rest.hidden) get('tw-resume').focus({preventScroll:true});
        };
        backdrop.addEventListener('click',resume,{signal});
        // Keyboard users may take over a rim opened with a pointer.
        function keepFocusedRim() {
            if (!v.show || v.lastEdge === null) return;
            clearTimeout(v.fade);
            v.lastEdge = null;
        }
        panel.addEventListener('focusin',e=>{
            if (e.target.matches(':focus-visible')) keepFocusedRim();
        },{signal});
        panel.addEventListener('keydown', e => {
            if (e.key === 'Tab') keepFocusedRim();
            if (e.key === 'Escape' && v.show && !dialog.open) {
                e.stopPropagation();
                resume();
            }
        },{signal});
        const pads = get('tw-edge');
        // Only a rim opened by a real edge tap has a deadline. Keyboard focus
        // and the automatic opening preview must never arm a return.
        const held = new Set();
        function expire() {
            if (visit !== v || v.lastEdge === null || v.busy || dialog.open || layer.inert) return;
            if (held.size) return; // Recheck after the last finger lifts.
            rim(v,false);
            // The fading sign still looks tappable. Catch the entire tap here
            // instead of passing its first pointerdown to the work underneath.
            panel.classList.add('tw-fading');
            v.shield = setTimeout(()=>panel.classList.remove('tw-fading'),FADE_MS);
        }
        v.arm = function(released) {
            v.lastEdge = released;
            v.edgeEnd = released + RIM_MS;
            v.deadline = performance.now() + RIM_MS;
            clearTimeout(v.fade);
            v.fade = setTimeout(expire,RIM_MS);
        };
        panel.addEventListener('pointerdown',e=>held.add(e.pointerId),{capture:true,signal});
        function release(e) {
            if (!held.delete(e.pointerId) || held.size || v.lastEdge === null) return;
            if (performance.now() >= v.deadline) {
                // Let the close button receive its native click first.
                clearTimeout(v.fade);
                v.fade = setTimeout(expire,100);
            }
        }
        for (const type of ['pointerup','pointercancel']) {
            document.addEventListener(type,release,{capture:true,signal});
        }
        // Suppress native flings from a rejected edge swipe, which can eat the next tap.
        pads.addEventListener('touchstart',e=>{if(e.cancelable)e.preventDefault();},{passive:false,signal});
        let start;
        const cancel = () => { start = null; };
        const options = {capture:true,passive:true,signal};
        // Capture in both documents without consuming the first gesture.
        function liftSeal() {
            if (visit === v) liftSign(v);
        }
        function observe(doc) {
            if (layer.dataset.yunowa === 'direct') {
                for (const type of ['pointerdown','keydown','wheel']) {
                    doc.addEventListener(type, liftSeal, {...options,once:true});
                }
            }
            doc.addEventListener('pointerdown',e=>{if (!e.isPrimary) cancel();},options);
            doc.addEventListener('touchstart',e=>{if(e.touches.length>1) cancel();},options);
        }
        window.addEventListener('pagehide', liftSeal, {signal});
        window.addEventListener('popstate', liftSeal, {signal});
        observe(document);
        v.observe = observe;
        // Only the three narrow edge regions own a tap. Never re-target a
        // gesture begun on the work, or transfer focus on a cancelled swipe.
        pads.addEventListener('pointerdown',e=>{
            e.preventDefault();
            start = e.isPrimary && e.button===0 ? e : null;
            if (start) e.target.setPointerCapture(e.pointerId);
        },{signal});
        pads.addEventListener('pointermove',e=>{
            if (start && Math.hypot(e.clientX-start.clientX,e.clientY-start.clientY)>13) cancel();
        },{signal});
        pads.addEventListener('pointercancel',cancel,{signal});
        pads.addEventListener('pointerup',e=>{
            const from = start;
            cancel();
            if (!from || from.pointerId!==e.pointerId || e.timeStamp-from.timeStamp>550 ||
                Math.hypot(e.clientX-from.clientX,e.clientY-from.clientY)>13) return;
            if (v.busy || dialog.open || layer.inert || visit !== v) return;
            if (v.lastEdge === null) {
                rim(v,true);
                v.arm(e.timeStamp);
                return;
            }
            // Measure the quiet interval, excluding the duration of this tap.
            // Every ignored tap starts the gap again without extending the rim.
            const gap = from.timeStamp - v.lastEdge;
            v.lastEdge = e.timeStamp;
            if (gap >= EDGE_GAP_MS && from.timeStamp < v.edgeEnd) window.closeWorkPlayer();
        },{signal});
        for (const el of [pads,backdrop,close]) {
            el.addEventListener('mousedown',e=>e.preventDefault(),{signal});
        }
        document.addEventListener('visibilitychange',()=>{
            cancel();
            held.clear();
            if (document.hidden) liftSeal();
            if (document.hidden && v.lastEdge !== null) rim(v,false);
        },{signal});
        window.addEventListener('resize',cancel,{signal});
    }
    // Ordinary works reveal at document load. The calendar signals its first
    // painted month. AmberTime installs its adapter after a dynamic import,
    // then enables entry (or shows recovery) after checking local storage.
    function opening(v, doc, adapter) {
        if (v.id === 'diorama-calendar' && adapter?.opening) return true;
        if (v.id !== 'ambertime') return false;
        const start = doc.getElementById('entry-new');
        if (!start) return false;
        if (!adapter) return true;
        if (!v.entryObserver) {
            const check = () => {
                if (v !== visit || v.doc !== doc || frame.contentDocument !== doc || v.loaded || v.entryObserver !== observer) return;
                if (start.disabled && doc.getElementById('entry-recheck')?.hidden &&
                    doc.body.dataset.entry !== 'false') return;
                observer.disconnect();
                v.entrySettled = true;
                attach(v.id);
            };
            const observer = v.entryObserver = new MutationObserver(check);
            observer.observe(start.closest('.entry-panel') || doc.body,
                {subtree:true,attributes:true,attributeFilter:['disabled','hidden']});
            queueMicrotask(check);
        }
        return !v.entrySettled;
    }
    function attach(id) {
        const v = visit;
        if (!v || v.id !== id || window.displayedWork !== id ||
            !window.isWorkPlayerOpen || layer.inert) return;
        const doc = frame.contentDocument;
        if (!doc) return;
        if (v.doc !== doc) {
            if (v.doc) {
                liftSign(v);
                // In-frame reload: do not retain pause/save hooks from the old document.
                clearInterval(v.timer);
                v.entryObserver?.disconnect();
                v.entryObserver = null;
                v.entrySettled = false;
                v.adapter = null;
                layer.classList.remove('tw-ready');
                pause.hidden = rest.hidden = true;
                frame.inert = false;
            }
            v.doc = doc;
            v.surfaceState = null;
            syncSurface(doc);
            v.observe(doc);
        }
        if (!v.loaded) {
            if (opening(v, doc, frame.contentWindow.townWindowAdapter)) return;
            v.loaded = true;
            clearTimeout(v.waiting);
            layer.classList.remove('tw-waiting');
            window.setWorkPlayerLoading(false);
            window.prepareTownReturn?.();
            if (!v.show) {
                layer.classList.add('tw-preview');
                v.fade = setTimeout(()=>layer.classList.remove('tw-preview'), OPEN_MS);
                if (v.logo) startSign(v);
            }
        }
        const adapter = frame.contentWindow.townWindowAdapter;
        if (v.adapter === adapter || typeof adapter?.state !== 'function') return;
        v.adapter = adapter;
        v.stateFailed = false;
        layer.classList.add('tw-ready');
        clearInterval(v.timer);
        v.timer = setInterval(tick,100);
        tick();
    }
    function notice(v, message) {
        if (v !== visit) return;
        clearTimeout(v.notice);
        status.textContent = message;
        status.hidden = false;
        v.notice = setTimeout(()=>{status.hidden=true},2200);
    }
    function ask(v, message) {
        if (dialog.open || visit !== v) return Promise.resolve(false);
        get('tw-note').textContent = message;
        buttons[0].textContent = lang('作品に戻る','Stay');
        buttons[1].textContent = lang('町へ戻る','Back to town');
        dialog.returnValue = '';
        dialog.showModal();
        buttons[0].focus();
        return new Promise(resolve => dialog.addEventListener('close',
            ()=>resolve(dialog.returnValue === 'ok'),{once:true}));
    }
    buttons[0].onclick = () => dialog.close();
    buttons[1].onclick = () => dialog.close('ok');
    dialog.onkeydown = event => event.stopPropagation();
    pause.onmousedown = e => e.preventDefault();
    pause.onclick = () => {
        const a = visit?.adapter;
        if (!a?.canPause()) return;
        a.pause();
        tick();
    };
    get('tw-resume').onclick = () => {
        frame.inert = false;
        frame.contentWindow.focus();
        visit.adapter.resume();
        tick();
    };
    close.onclick = () => window.closeWorkPlayer();
    // Keep asynchronous save validation outside the dissolve. One approval
    // covers both the close button and its resulting history traversal.
    function guard(proceed) {
        const v = visit;
        if (!v?.adapter || v.allowed) return false;
        if (v.busy) return true;
        const a = v.adapter;
        let state = 'pause';
        if (!v.stateFailed) {
            try { state = a.state(); }
            catch { v.stateFailed = true; }
        }
        const traversing = TownRoutes.requested() !== v.id;
        const warn = state === 'pause' || (state === 'play' && (a.canPause?.() || a.mustConfirmClose?.()));
        if (dialog.open) {
            dialog.close();
            if (traversing) history.pushState(v.history,'',v.href);
            return true;
        }
        if (!warn && !a.beforeClose) return false;
        // A cancelled or failed close must not leave a previously armed exit.
        const timed = v.lastEdge !== null;
        if (timed) {
            clearTimeout(v.fade);
            v.lastEdge = null;
        }
        v.busy = true;
        (async () => {
            let ok = false;
            try {
                if (warn) {
                    if (state === 'play') {
                        if (a.canPause?.()) a.pause();
                        else a.prepareClose?.();
                    }
                    const message = v.id==='orbit' ? lang('最後の保存以降の航行と鉱石は失われます。','Flight progress and ore since the last save will be lost.') :
                        v.id==='coffee-factory' ? lang('抽出タイマーを終了しますか？','End the brew timer?') :
                        lang('今のプレイを終了しますか？','End this session?');
                    if (!await ask(v,message)) {
                        if (visit===v) v.dismissAfterCancel=true;
                        return;
                    }
                }
                if (visit !== v) return;
                if (a.beforeClose) {
                    frame.inert = true;
                    notice(v,lang('記録を確認中…','Checking save…'));
                    if (!await a.beforeClose()) throw Error('Save not confirmed');
                }
                // Forward may have reversed Back during a save or a prompt.
                ok = !traversing || TownRoutes.requested() !== v.id;
            } catch (error) {
                console.warn('Work close cancelled', error);
                notice(v,lang('保存を確認できませんでした','Could not verify the save'));
            } finally {
                if (v === visit) {
                    v.busy = false;
                    if (ok) { v.allowed = true; proceed(); }
                    else {
                        if (ok === false && traversing && TownRoutes.requested() === v.id) status.hidden = true;
                        if (v.dismissAfterCancel) {
                            v.dismissAfterCancel=false;
                            rim(v,false);
                        } else if (timed && v.show) {
                            v.arm(performance.now());
                        }
                        a.cancelClose?.();
                        frame.inert = !v.stateFailed && a.state()==='pause' && !!a.resume;
                        if (TownRoutes.requested()!==v.id) history.pushState(v.history,'',v.href);
                        tick();
                    }
                }
            }
        })();
        return true;
    }
    window.TownWindow = Object.freeze({promptPosition,prepare,attach,detach,guard,depart,failed});
})();
