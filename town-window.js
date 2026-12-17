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
    const RIM_MS = 5000, FADE_MS = 360;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const backdrop = get('tw-backdrop');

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
                // A trigger can be at the foot of a building or below the visitor.
                // Keep both the miniature and the visitor visible under the sign.
                let anchor = area.y * TILE_SIZE;
                if (door.door?.scene) anchor = door.door.y - 1.5 * TILE_SIZE;
                else if (door.door) anchor -= 3 * TILE_SIZE;
                else if (door.workId === 'oden') anchor -= 1.5 * TILE_SIZE;
                const top = map.top + (Math.min(anchor, player.y - TILE_SIZE) - cam.cameraY)
                    / cam.viewH * map.height - box.top;
                return {x,y,top};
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
    function placeSign() {
        const v = visit;
        if (!v || !layer.classList.contains('tw-pending') || !sign.offsetWidth) return;
        const door = !v.direct && doorstep();
        const w = panel.clientWidth, h = panel.clientHeight;
        const margin = sign.offsetWidth / 2 + 10;
        const y = sign.offsetHeight / 2 + 10;
        const above = door && door.top - y;
        const x = door ? Math.max(margin,Math.min(w-margin,w/2+door.x)) : w/2;
        sign.style.setProperty('--sign-x',Math.round(x)+'px');
        sign.style.setProperty('--sign-y',Math.round(door ? Math.max(y,Math.min(h-y-76,above)) : h/2)+'px');
    }
    new ResizeObserver(placeSign).observe(sign);
    function failed() {
        if (!visit || !layer.classList.contains('tw-pending')) return;
        const label = get('work-player-loading-label');
        label.classList.add('tw-error');
        label.textContent = lang('読み込めませんでした','Could not load');
        frame.setAttribute('aria-busy','false');
    }

    // Loading, preview, play and return share a single viewport.
    function fit() {
        if (!layer.hasAttribute('data-window')) return;
        placeSign();
        const w = panel.clientWidth, h = panel.clientHeight;
        if (!w || !h) return;
        const cs = getComputedStyle(panel);
        const x = parseFloat(cs.paddingLeft), y = parseFloat(cs.paddingTop);
        const width = Math.max(1, w-x-parseFloat(cs.paddingRight));
        const height = Math.max(1, h-y-parseFloat(cs.paddingBottom));
        const ratio = Number(layer.dataset.playerWidth) / Number(layer.dataset.playerHeight);
        const fw = Math.floor(ratio ? Math.min(width,height*ratio) : width);
        layer.classList.toggle('tw-compact', fw < 340);
        const fh = Math.floor(ratio ? fw/ratio : height);
        for (const [key, value] of Object.entries({
            w:fw, h:fh, left:x+(width-fw)/2, top:y+(height-fh)/2
        })) layer.style.setProperty('--tw-'+key, value+'px');
    }
    new ResizeObserver(fit).observe(panel);
    window.addEventListener('resize', fit);

    function tick() {
        const v = visit;
        if (!v?.adapter || v.stateFailed || layer.inert || document.hidden || v.busy || dialog.open) return;
        try {
            const a = v.adapter;
            const state = a.state();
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
        layer.classList.remove('tw-ready','tw-compact','tw-visible','tw-leaving');
        delete layer.dataset.window;
        if (!v) return;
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
    function prepare(id, direct) {
        if (!id) return;
        if (visit) detach();
        const v = visit = {id, timed:false, keys:new AbortController(), href:location.href, history:history.state};
        v.direct = direct;
        get('tw-work-name').textContent = get('work-player-title').textContent;
        layer.dataset.window = id;
        panel.hidden = false;
        pause.ariaLabel = lang('一時停止','Pause');
        rest.querySelector('span').textContent = lang('ひとやすみ','Paused');
        get('tw-resume').textContent = id === 'pumpoko' ? lang('旅をつづける','Continue journey') : lang('つづける','Resume');
        installRim(v, v.keys.signal);
        fit();
    }
    function rim(v, show) {
        if (visit !== v || v.busy || dialog.open || layer.inert) return;
        clearTimeout(v.fade);
        v.timed = false;
        if (show && !v.show) window.prepareTownReturn?.();
        v.show = show;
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
            if (!v.show || !v.timed) return;
            clearTimeout(v.fade);
            v.timed = false;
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
        // Only a pointer reveal times out. Keyboard focus keeps the bar visible.
        const held = new Set();
        function expire() {
            if (visit !== v || !v.timed || v.busy || dialog.open || layer.inert) return;
            if (held.size) return; // Recheck after the last finger lifts.
            rim(v,false);
            // The fading sign still looks tappable. Catch the entire tap here
            // instead of passing its first pointerdown to the work underneath.
            panel.classList.add('tw-fading');
            v.shield = setTimeout(()=>panel.classList.remove('tw-fading'),FADE_MS);
        }
        v.arm = function() {
            v.timed = true;
            v.deadline = performance.now() + RIM_MS;
            clearTimeout(v.fade);
            v.fade = setTimeout(expire,RIM_MS);
        };
        panel.addEventListener('pointerdown',e=>held.add(e.pointerId),{capture:true,signal});
        function release(e) {
            if (!held.delete(e.pointerId) || held.size || !v.timed) return;
            if (performance.now() >= v.deadline) {
                // Finish the captured gesture before hiding the bar.
                clearTimeout(v.fade);
                v.fade = setTimeout(expire,100);
            }
        }
        for (const type of ['pointerup','pointercancel']) {
            document.addEventListener(type,release,{capture:true,signal});
        }
        // Suppress the browser fling that would consume the first confirmation tap.
        for (const target of [pads,close]) {
            target.addEventListener('touchstart',e=>{if(e.cancelable)e.preventDefault();},{passive:false,signal});
        }
        let start, drag;
        const cancel = () => { start = drag = null; close.style.translate = ""; };
        const options = {capture:true,passive:true,signal};
        function observe(doc) {
            doc.addEventListener('pointerdown',e=>{if (!e.isPrimary) cancel();},options);
            doc.addEventListener('touchstart',e=>{if(e.touches.length>1) cancel();},options);
        }
        observe(document);
        v.observe = observe;
        // Only the narrow edge regions own a tap. Never re-target a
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
            if (!v.show) {
                rim(v,true);
                v.arm();
            }
        },{signal});
        // A drag must start on the already revealed handle, never in the work.
        function distance(e) {
            const dy = e.clientY - drag.clientY;
            return dy > Math.abs(e.clientX - drag.clientX) ? dy : 0;
        }
        close.addEventListener('pointerdown',e=>{
            e.preventDefault();
            if (!e.isPrimary || e.button !== 0 || v.busy || dialog.open || layer.inert) return;
            drag = e;
            close.setPointerCapture(e.pointerId);
        },{signal});
        close.addEventListener('pointermove',e=>{
            if (drag?.pointerId !== e.pointerId) return;
            close.style.translate = '0 ' + Math.min(distance(e),96) + 'px';
        },{signal});
        close.addEventListener('pointerup',e=>{
            if (drag?.pointerId !== e.pointerId) return;
            const exit = distance(e) >= 72;
            cancel();
            if (exit && !v.busy && !dialog.open && !layer.inert) window.closeWorkPlayer();
        },{signal});
        for (const type of ['pointercancel','lostpointercapture'])
            close.addEventListener(type,cancel,{signal});
        signal.addEventListener('abort',cancel,{once:true});
        for (const el of [pads,backdrop,close]) {
            el.addEventListener('mousedown',e=>e.preventDefault(),{signal});
        }
        document.addEventListener('visibilitychange',()=>{
            cancel();
            held.clear();
            if (document.hidden && v.timed) rim(v,false);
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
            v.observe(doc);
        }
        if (!v.loaded) {
            if (opening(v, doc, frame.contentWindow.townWindowAdapter)) return;
            v.loaded = true;
            window.setWorkPlayerLoading(false);
            window.prepareTownReturn?.();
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
    // Keyboard and assistive activation have no pointer click count.
    close.onclick = e => { if (!e.detail) window.closeWorkPlayer(); };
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
        const timed = v.timed;
        if (timed) {
            clearTimeout(v.fade);
            v.timed = false;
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
                            v.arm();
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
    window.TownWindow = Object.freeze({prepare,attach,detach,guard,depart,failed});
})();
