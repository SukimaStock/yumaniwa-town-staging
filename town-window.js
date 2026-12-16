// Town owns navigation. Same-origin works own their timing, input and storage.
(() => {
    'use strict';
    const get = id => document.getElementById(id);
    const layer = get('work-player'), frame = get('work-player-frame');
    const lang = (ja, en) => document.documentElement.lang === 'en' ? en : ja;
    const place = {
        tomogushi_alley_map: ['灯串横丁', 'Tomogushi Alley'],
        leisure_center_map: ['レジャーセンター', 'Leisure Center'],
        yumado_street_map: ['湯窓通り', 'Yumado Street'],
        recreation_road_map: ['レクリエーションロード', 'Recreation Road']
    };
    let visit;
    const panel = document.createElement('div');
    panel.id = 'town-window';
    panel.hidden = true;
    panel.innerHTML = `
      <button id="tw-menu" type="button"></button>
      <div class="tw-sign tw-head">
        <div><span id="tw-place"></span><strong id="tw-title"></strong></div>
        <button id="tw-close" type="button">×</button>
      </div>
      <div class="tw-sign tw-tools">
        <button type="button" id="tw-share"><svg viewBox="0 0 24 24"><path d="M12 15V2M7 7L12 2L17 7M6 10H4V21H20V10H18"/></svg><span></span></button>
        <button type="button" id="tw-copy"><svg viewBox="0 0 24 24"><path d="M8 8H21V21H8ZM4 16H3V3H16V4"/></svg><span></span></button>
        <a id="tw-open" target="_blank" rel="noopener"><svg viewBox="0 0 24 24"><path d="M10 5H4V20H19V14M11 13L21 3M14 3H21V10"/></svg><span></span></a>
      </div>
      <div id="tw-edge" hidden></div>
      <button type="button" id="tw-pull" hidden></button>
      <button type="button" id="tw-pause" hidden><span aria-hidden="true">Ⅱ</span></button>
      <div id="tw-rest" hidden><div><span></span><button type="button" id="tw-resume"></button></div></div>
      <div role="status" id="tw-status" hidden></div>
      <dialog id="tw-dialog" aria-labelledby="tw-note">
        <p id="tw-note"></p><input readonly id="tw-url" aria-label="URL" hidden>
        <button type="button" id="tw-cancel"></button><button type="button" id="tw-ok"></button>
      </dialog>`;
    layer.append(panel);
    const top = panel.querySelector('.tw-head'), bottom = panel.querySelector('.tw-tools');
    const pause = get('tw-pause'), rest = get('tw-rest'), dialog = get('tw-dialog');
    const status = get('tw-status'), url = get('tw-url');
    const buttons = [get('tw-cancel'), get('tw-ok')];
    const OPEN_MS = 1000, REVEAL_MS = 4200;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const pull = get('tw-pull');

    // Use the nearby exhibit when walking. A shelf or an off-screen
    // destination has no physical point in the current view.
    function folded() {
        let x = 0, y = 0;
        const door = window.isTownScene?.(window.currentScene) && window.getNearbyTrigger?.();
        const area = door?.area;
        if (area && (door.workId === visit.id || (visit.id === 'ambertime' && door.id === 'yumado_still'))) {
            const cam = window.getCamera(), map = get('game-canvas').getBoundingClientRect();
            const box = layer.getBoundingClientRect();
            const px = ((area.x + area.w / 2) * TILE_SIZE - cam.cameraX) / cam.viewW;
            const py = ((area.y + area.h / 2) * TILE_SIZE - cam.cameraY) / cam.viewH;
            if (px >= 0 && px <= 1 && py >= 0 && py <= 1) {
                x = map.left + map.width * px - box.left - box.width / 2;
                y = map.top + map.height * py - box.top - box.height / 2;
            }
        }
        return 'translate(' + x + 'px,' + y + 'px) scale(.06)';
    }

    function depart(done) {
        if (!visit || reduced.matches || !frame.animate) return false;
        visit.motion?.cancel();
        const from = getComputedStyle(frame).transform;
        layer.classList.add('tw-leaving');
        const motion = frame.animate([{transform:from,opacity:1},
            {transform:folded(),opacity:0}], {duration:430,easing:'cubic-bezier(.42,.03,.42,1)',fill:'forwards'});
        visit.motion = motion;
        motion.finished.then(done, done);
        return true;
    }

    // Change the visual scale only. Reflowing the canvas on pause cancels
    // gestures, resets some clocks and can discard an in-progress drag.
    function fit() {
        if (!layer.hasAttribute('data-window')) return;
        const w = panel.clientWidth, h = panel.clientHeight;
        if (!w || !h) return;
        const cs = getComputedStyle(panel);
        const x = parseFloat(cs.paddingLeft), y = parseFloat(cs.paddingTop);
        const width = Math.max(1, w-x-parseFloat(cs.paddingRight));
        const height = Math.max(1, h-y-parseFloat(cs.paddingBottom));
        const ratio = Number(layer.dataset.playerWidth) / Number(layer.dataset.playerHeight);
        const fw = Math.floor(ratio ? Math.min(width,height*ratio) : width);
        const fh = Math.floor(ratio ? fw/ratio : height);
        const t = top.offsetTop + top.offsetHeight + 14;
        // Cached children only have the close header. Use the space below it.
        const b = visit ? bottom.offsetTop - 14 : y + height - 8;
        const zoom = Math.max(.1, Math.min(visit ? .86 : 1, (b-t)/fh, (width-(visit ? 20 : 0))/fw));
        for (const [key, value] of Object.entries({
            w:fw, h:fh, left:x+(width-fw)/2, top:y+(height-fh)/2,
            dy:(b+t)/2-(y+height/2)
        })) layer.style.setProperty('--tw-'+key, value+'px');
        layer.style.setProperty('--tw-scale', zoom);
    }
    new ResizeObserver(fit).observe(panel);
    window.addEventListener('resize', fit);

    function tick() {
        const v = visit;
        if (!v || layer.inert || document.hidden || v.busy || dialog.open) return;
        try {
            const a = v.adapter;
            const state = a.state();
            const now = performance.now();
            const focused = panel.querySelector('.tw-sign :focus-visible');
            const show = !!(focused || v.holding || now < v.until);
            const paused = state === 'pause' && !!a.resume;
            layer.classList.toggle('tw-visible', show);
            v.show = show;
            if (show) pull.hidden = true;
            pause.hidden = show || !a.pause || !a.canPause();
            if (rest.hidden === paused) {
                rest.hidden = !paused;
                frame.inert = paused;
                if (paused) get('tw-resume').focus({preventScroll:true});
            }
        } catch (error) {
            console.warn('Town window unavailable',error);
            detach();
            prepare(v.id);
        }
    }
    function detach() {
        panel.hidden = true;
        layer.classList.remove('tw-ready');
        delete layer.dataset.window;
        if (!visit) return;
        visit.keys.abort();
        pull.hidden = true;
        clearInterval(visit.timer);
        clearTimeout(visit.fade);
        visit.motion?.cancel();
        layer.classList.remove('tw-leaving');
        clearTimeout(visit.notice);
        visit = null;
        if (dialog.open) dialog.close();
        panel.hidden = status.hidden = rest.hidden = pause.hidden = true;
        frame.inert = false;
        layer.classList.remove('tw-visible');
    }
    // Select the shell before iframe navigation, even on a slow first visit.
    function prepare(id) {
        const work = window.TownRoutes?.lookup(id);
        const area = work && place[TownRoutes.destination(id)];
        if (!area) return;
        delete layer.dataset.mobileFrame;
        layer.dataset.playerLayout = 'window';
        get('tw-place').textContent = lang('湯間庭町','Yumaniwa Town') + '  ›  ' + lang(...area);
        get('tw-title').textContent = get('work-player-title').textContent;
        get('tw-close').ariaLabel = lang('作品を閉じる','Close work');
        pause.ariaLabel = lang('一時停止','Pause');
        rest.querySelector('span').textContent = lang('ひとやすみ','Paused');
        get('tw-resume').textContent = id === 'pumpoko' ? lang('旅をつづける','Continue journey') : lang('つづける','Resume');
        get('tw-share').querySelector('span').textContent = lang('共有','Share');
        get('tw-copy').querySelector('span').textContent = lang('URLコピー','Copy URL');
        get('tw-open').querySelector('span').textContent = lang('単体で開く','Open alone');
        get('tw-open').href = work.entry;
        layer.dataset.window = id;
        panel.hidden = false;
        fit();
    }
    function installPull(v, signal) {
        let tap, drag;
        // These two works act on every tap, including the top center.
        const edgePad = get('tw-edge');
        // Leaving the iframe can pause a game even on a cancelled pull.
        // Keep focus in the work for pointer gestures, not keyboard activation.
        for (const target of [edgePad,pull]) {
            for (const name of ['pointerdown','mousedown']) {
                target.addEventListener(name, e => e.preventDefault(), {signal});
            }
        }
        edgePad.hidden = !['by-the-way','steamclock'].includes(v.id);
        signal.addEventListener('abort',()=>{edgePad.hidden=true;},{once:true});
        const active = () => visit === v && !v.busy && !dialog.open && !layer.inert &&
            !document.hidden && !layer.classList.contains('tw-leaving');
        const edge = () => parseFloat(getComputedStyle(panel).paddingTop);
        const hide = () => {
            clearTimeout(v.fade);
            pull.hidden = true;
            pull.classList.remove('preview');
        };
        const arm = (preview = false) => {
            hide();
            pull.hidden = false;
            pull.classList.toggle('preview',preview);
            v.fade = setTimeout(hide,preview ? OPEN_MS : 2600);
        };
        pull.ariaLabel = lang('下に引いて閉じる・タップでメニュー','Pull down to close or tap for menu');
        // Observe both documents without intercepting the work's original stream.
        // Coordinates in a letterboxed iframe start below the viewport edge.
        const observe = {capture:true,passive:true,signal};
        function reset() {
            tap = drag = null;
            frame.style.removeProperty('transform');
            frame.style.removeProperty('transition');
            layer.classList.remove('tw-drag');
            hide();
        }
        for (const doc of [document,frame.contentDocument]) {
            doc.addEventListener('pointerdown', e => {
                tap = null;
                if (!e.isPrimary || e.button !== 0) { if (drag) reset(); return; }
                if (!active() || v.show || e.target === pull || e.target.closest?.('button,a,input,select,textarea,[contenteditable]')) return;
                const r = (doc === document ? panel : frame).getBoundingClientRect();
                const box = panel.getBoundingClientRect();
                const y = e.clientY + r.top - box.top;
                if (!edgePad.hidden && e.target !== edgePad) return;
                if (Math.abs(e.clientX+r.left-box.left-box.width/2) <= 48 && y <= edge()+36)
                    tap = e;
            },observe);
            doc.addEventListener('pointermove', e => {
                if (tap && Math.hypot(e.clientX-tap.clientX,e.clientY-tap.clientY)>9) tap=null;
            },observe);
            doc.addEventListener('pointercancel', () => {tap=null;},observe);
            doc.addEventListener('pointerup', e => {
                const start = tap;
                tap = null;
                if (start && active() && !v.show && e.pointerId === start.pointerId &&
                    e.timeStamp-start.timeStamp < 380 && Math.hypot(e.clientX-start.clientX,e.clientY-start.clientY)<=9) arm();
            },observe);
            doc.addEventListener('touchstart', e => { if (e.touches.length>1) reset(); },observe);
        }
        pull.addEventListener('pointerdown', e => {
            if (!active() || !e.isPrimary || e.button !== 0 || drag) return;
            clearTimeout(v.fade);
            drag = e;
            pull.setPointerCapture(e.pointerId);
        },{signal});
        pull.addEventListener('pointermove', e => {
            if (drag?.pointerId !== e.pointerId) return;
            const y = e.clientY-drag.clientY;
            if (Math.abs(e.clientX-drag.clientX)>36 || y < -10) return reset();
            if (y<9 && !layer.classList.contains('tw-drag')) return;
            layer.classList.add('tw-drag');
            if (!reduced.matches) {
                const d = Math.max(0,y);
                frame.style.transition='none';
                frame.style.transform='translateY('+d+'px) scale('+Math.max(.72,1-d/700)+')';
            }
        },{signal});
        pull.addEventListener('pointerup', e => {
            if (drag?.pointerId !== e.pointerId) return;
            const y = e.clientY-drag.clientY, x = Math.abs(e.clientX-drag.clientX);
            const menu = !layer.classList.contains('tw-drag') && Math.hypot(x,y)<9;
            reset();
            if (!active()) return;
            if (y >= Math.min(105,panel.clientHeight*.16) && x <= 36) window.closeWorkPlayer();
            else if (menu) { v.until=performance.now()+REVEAL_MS; tick(); }
            else arm();
        },{signal});
        for (const name of ['lostpointercapture','pointercancel'])
            pull.addEventListener(name, () => { if (drag) reset(); }, {signal});
        pull.addEventListener('click', e => {
            if (!e.detail && !pull.hidden && active()) { v.until=performance.now()+REVEAL_MS; tick(); }
        },{signal});
        document.addEventListener('visibilitychange',reset,{signal});
        window.addEventListener('resize',reset,{signal});
        signal.addEventListener('abort',reset,{once:true});
        arm(true);
    }
    function attach(id) {
        if (window.displayedWork !== id || !window.isWorkPlayerOpen) return;
        const adapter = frame.contentWindow.townWindowAdapter;
        if (visit && visit.adapter === adapter) return;
        if (visit) detach();
        if (layer.dataset.window !== id) prepare(id);
        // A cached child without lifecycle events keeps this same window open.
        if (layer.dataset.window !== id || typeof adapter?.state !== 'function') return;
        visit = {id, adapter, until:0, href:location.href, history:history.state,
            link:TownRoutes.links(id, document.documentElement.lang === 'en').share};
        layer.classList.add('tw-ready');
        fit();
        const v = visit;
        v.keys = new AbortController();
        // Leave Tab navigation, including modal focus handling, to the child.
        const menu = get('tw-menu');
        menu.textContent = lang('町のメニュー','Town menu');
        menu.addEventListener('click', () => {
            if (v.busy || dialog.open || layer.inert) return;
            v.until = performance.now()+REVEAL_MS;
            tick();
            get('tw-close').focus({preventScroll:true});
        }, {signal:v.keys.signal});
        const signal = v.keys.signal;
        installPull(v, signal);
        // Never move a pressed target out from under a finger.
        panel.addEventListener('pointerdown', e => { v.holding = !!e.target.closest('.tw-sign'); }, {signal});
        const release = () => {
            if (!v.holding) return;
            v.holding = false;
            v.until = performance.now() + REVEAL_MS;
        };
        for (const key of ['pointerup','pointercancel','blur']) {
            window.addEventListener(key,release,{signal});
        }
        visit.timer = setInterval(tick,100);
        tick();
    }
    function notice(v, message) {
        if (v !== visit) return;
        clearTimeout(v.notice);
        status.textContent = message;
        status.hidden = false;
        v.notice = setTimeout(()=>{status.hidden=true},2200);
    }
    function ask(v, message, confirm, link) {
        if (dialog.open || visit !== v) return Promise.resolve(false);
        get('tw-note').textContent = message;
        url.hidden = !link;
        url.value = link || '';
        buttons[0].textContent = confirm ? lang('作品に戻る','Stay') : lang('閉じる','Close');
        buttons[1].hidden = !confirm;
        buttons[1].textContent = lang('作品を閉じる','Close work');
        dialog.returnValue = '';
        dialog.showModal();
        if (link) { url.focus(); url.select(); }
        else buttons[0].focus();
        return new Promise(resolve => dialog.addEventListener('close',()=>{
            if (v.show) v.until = performance.now()+REVEAL_MS;
            resolve(dialog.returnValue === 'ok');
        },{once:true}));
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
    get('tw-close').onclick = () => window.closeWorkPlayer();
    get('tw-open').onclick = () => window.trackYumaniwaEvent?.('Work Standalone',{work:visit.id});
    get('tw-copy').onclick = async () => {
        const v = visit;
        try {
            await navigator.clipboard.writeText(v.link);
            notice(v,lang('URLをコピーしました','URL copied'));
            window.trackYumaniwaEvent?.('Share',{work:v.id,method:'copy'});
        } catch {
            await ask(v,lang('URLを選択してコピーしてください','Select and copy the URL'),false,v.link);
        }
    };
    get('tw-share').onclick = async () => {
        const v = visit;
        try {
            await navigator.share({title:get('tw-title').textContent,url:v.link});
        } catch (error) {
            if (error.name !== 'AbortError') await ask(v,lang('作品のURL','Work URL'),false,v.link);
        }
    };
    // Keep asynchronous save validation outside the dissolve. One approval
    // covers both the close button and its resulting history traversal.
    function guard(proceed) {
        const v = visit;
        if (!v || v.allowed) return false;
        if (v.busy) return true;
        const a = v.adapter, state = a.state();
        const traversing = TownRoutes.requested() !== v.id;
        const warn = state === 'pause' || (state === 'play' && (a.canPause?.() || a.mustConfirmClose?.()));
        if (dialog.open) {
            dialog.close();
            if (traversing) history.pushState(v.history,'',v.href);
            return true;
        }
        if (!warn && !a.beforeClose) return false;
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
                    if (!await ask(v,message,true)) return;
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
                        a.cancelClose?.();
                        frame.inert = a.state()==='pause' && !!a.resume;
                        if (TownRoutes.requested()!==v.id) history.pushState(v.history,'',v.href);
                        tick();
                    }
                }
            }
        })();
        return true;
    }
    window.TownWindow = Object.freeze({prepare,attach,detach,guard,depart});
})();
