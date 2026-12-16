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
      <div class="tw-sign tw-head">
        <div><span id="tw-place"></span><strong id="tw-title"></strong></div>
        <button id="tw-close" type="button">×</button>
      </div>
      <div class="tw-sign tw-tools">
        <button type="button" id="tw-share"><svg viewBox="0 0 24 24"><path d="M12 15V2M7 7L12 2L17 7M6 10H4V21H20V10H18"/></svg><span></span></button>
        <button type="button" id="tw-copy"><svg viewBox="0 0 24 24"><path d="M8 8H21V21H8ZM4 16H3V3H16V4"/></svg><span></span></button>
        <a id="tw-open" target="_blank" rel="noopener"><svg viewBox="0 0 24 24"><path d="M10 5H4V20H19V14M11 13L21 3M14 3H21V10"/></svg><span></span></a>
      </div>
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
    const temporary = v => v.opening || v.state === 'clock' || v.state === 'intro';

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
        if (!visit || reduced.matches || !frame.animate || !visit.show) return false;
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
            const first = !v.started && (state === 'title' || state === 'intro');
            // Some works report play during bootstrap. Wait for the first
            // actual title. Never time out end screens or a returning title.
            if (first) {
                v.started = true;
                v.opening = true;
                v.until = now + OPEN_MS;
                v.deadline = setTimeout(tick, OPEN_MS);
            } else if (state !== v.state || a.revealAt !== v.revealAt) {
                v.opening = false;
                if (state !== 'play') v.started = true;
                v.until = now + REVEAL_MS;
            }
            v.state = state;
            v.revealAt = a.revealAt;
            const focused = panel.contains(document.activeElement) && document.activeElement.matches(':focus-visible');
            const show = temporary(v) ? focused || v.holding || now < v.until : state !== 'play';
            const paused = state === 'pause' && !!a.resume;
            if (v.show !== show) {
                layer.classList.toggle('tw-visible', show);
                v.show = show;
                if (first && !reduced.matches && frame.animate) {
                    v.motion = frame.animate([
                        {transform:folded(),opacity:0},
                        {transform:'translateY(var(--tw-dy)) scale(var(--tw-scale))',opacity:1}
                    ],{duration:320,easing:'cubic-bezier(.2,.76,.29,1)'});
                }
                if (!show) v.motion?.cancel();
            }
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
        clearInterval(visit.timer);
        clearTimeout(visit.deadline);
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
    function attach(id) {
        if (window.displayedWork !== id || !window.isWorkPlayerOpen) return;
        const adapter = frame.contentWindow.townWindowAdapter;
        if (visit && visit.adapter === adapter) return;
        if (visit) detach();
        if (layer.dataset.window !== id) prepare(id);
        // A cached child without lifecycle events keeps this same window open.
        if (layer.dataset.window !== id || typeof adapter?.state !== 'function') return;
        visit = {id, adapter, href:location.href, history:history.state,
            link:TownRoutes.links(id, document.documentElement.lang === 'en').share};
        layer.classList.add('tw-ready');
        fit();
        // The canvas has no focusable target for a tap on the clock or month.
        // Tab reveals the toolbar, and normal tab order continues from there.
        const v = visit;
        v.keys = new AbortController();
        const reveal = event => {
            if (event.key !== 'Tab' || event.altKey || event.ctrlKey || event.metaKey ||
                visit !== v || v.show || !temporary(v) || dialog.open) return;
            event.preventDefault();
            v.until = performance.now()+REVEAL_MS;
            tick();
            get(event.shiftKey ? 'tw-open' : 'tw-close').focus({preventScroll:true});
        };
        for (const doc of [document,frame.contentDocument]) {
            doc.addEventListener('keydown',reveal,{capture:true,signal:v.keys.signal});
        }
        const signal = v.keys.signal;
        // A title or setup screen may have no pause action. Let a single
        // pull from its top edge recall the frame without capturing taps.
        let start;
        for (const doc of [document,frame.contentDocument]) {
            const options = {capture:true,passive:true,signal};
            doc.addEventListener('touchstart', event => {
                const t = event.touches[0];
                start = v.opening && !v.show && event.touches.length === 1 && t.clientY <= 60
                    ? t : null;
            },options);
            doc.addEventListener('touchcancel', () => { start = null; },options);
            doc.addEventListener('touchend', event => {
                const from = start, to = event.changedTouches[0];
                start = null;
                if (!from || !to || to.identifier !== from.identifier || !v.opening ||
                    v.show || dialog.open || to.clientY-from.clientY < 68 ||
                    Math.abs(to.clientX-from.clientX) > 38) return;
                v.until = performance.now() + REVEAL_MS;
                tick();
            },options);
        }
        // Never move a pressed target out from under a finger.
        panel.addEventListener('pointerdown', () => { v.holding = true; }, {signal});
        const release = () => {
            if (!v.holding) return;
            v.holding = false;
            v.until = performance.now() + REVEAL_MS;
        };
        for (const key of ['pointerup','pointercancel','blur']) {
            window.addEventListener(key,release,{signal});
        }
        const entered = event => {
            if (!v.opening || event.key === 'Tab') return;
            v.until = 0;
            tick();
        };
        for (const key of ['click','keydown']) {
            frame.contentDocument.addEventListener(key,entered,{capture:true,signal});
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
            v.until = performance.now()+REVEAL_MS;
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
