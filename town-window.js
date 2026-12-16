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
      <button id="tw-backdrop" type="button" hidden></button>
      <div class="tw-sign tw-head">
        <div><span id="tw-place"></span><strong id="tw-title"></strong></div>
        <button id="tw-close" type="button">×</button>
      </div>
      <div class="tw-sign tw-tools">
        <button type="button" id="tw-share"><svg viewBox="0 0 24 24"><path d="M12 15V2M7 7L12 2L17 7M6 10H4V21H20V10H18"/></svg><span></span></button>
        <button type="button" id="tw-copy"><svg viewBox="0 0 24 24"><path d="M8 8H21V21H8ZM4 16H3V3H16V4"/></svg><span></span></button>
        <a id="tw-open" target="_blank" rel="noopener"><svg viewBox="0 0 24 24"><path d="M10 5H4V20H19V14M11 13L21 3M14 3H21V10"/></svg><span></span></a>
      </div>
      <div id="tw-edge" aria-hidden="true"><i></i><i></i><i></i></div>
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
    const OPEN_MS = 1000;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const backdrop = get('tw-backdrop');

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
        layer.classList.toggle('tw-compact', fw < 340);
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
            const paused = state === 'pause' && !!a.resume;
            pause.hidden = v.show || !a.pause || !a.canPause();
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
        layer.classList.remove('tw-ready','tw-compact');
        delete layer.dataset.window;
        if (!visit) return;
        visit.keys.abort();
        backdrop.hidden = true;
        layer.classList.remove('tw-preview','tw-links');
        get('tw-close').textContent='×';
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
    function rim(v, show, links = false) {
        if (visit !== v || v.busy || dialog.open || layer.inert) return;
        clearTimeout(v.fade);
        v.show = show;
        layer.classList.remove('tw-preview');
        layer.classList.toggle('tw-visible', show);
        layer.classList.toggle('tw-links', show && links);
        backdrop.hidden = !show;
        tick();
    }
    function installRim(v, signal) {
        const close = get('tw-close'), menu = get('tw-menu');
        close.textContent = close.ariaLabel = lang('町へ戻る','Back to town');
        backdrop.ariaLabel = lang('作品を続ける','Continue');
        menu.textContent = lang('町のメニュー','Town menu');
        menu.addEventListener('click', () => {
            rim(v,true,true);
            close.focus({preventScroll:true});
        }, {signal});
        const resume = () => {
            rim(v,false);
            if (!frame.inert) frame.contentWindow.focus();
            else if (!rest.hidden) get('tw-resume').focus({preventScroll:true});
        };
        backdrop.addEventListener('click',resume,{signal});
        panel.addEventListener('keydown', e => {
            if (e.key === 'Escape' && v.show && !dialog.open) {
                e.stopPropagation();
                resume();
            }
        },{signal});
        const pads = get('tw-edge');
        // Suppress native flings from a rejected edge swipe, which can eat the next tap.
        pads.addEventListener('touchstart',e=>{if(e.cancelable)e.preventDefault();},{passive:false,signal});
        let start;
        const cancel = () => { start = null; };
        const options = {capture:true,passive:true,signal};
        for (const doc of [document,frame.contentDocument]) {
            doc.addEventListener('pointerdown',e=>{if (!e.isPrimary) cancel();},options);
            doc.addEventListener('touchstart',e=>{if(e.touches.length>1) cancel();},options);
        }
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
            if (!v.show) rim(v,true);
            else if (from.target===pads.firstElementChild) rim(v,true,!layer.classList.contains('tw-links'));
            else resume();
        },{signal});
        for (const el of [pads,backdrop,close]) {
            el.addEventListener('mousedown',e=>e.preventDefault(),{signal});
        }
        document.addEventListener('visibilitychange',cancel,{signal});
        window.addEventListener('resize',cancel,{signal});
        layer.classList.add('tw-preview');
        v.fade=setTimeout(()=>layer.classList.remove('tw-preview'),OPEN_MS);
    }
    function attach(id) {
        if (window.displayedWork !== id || !window.isWorkPlayerOpen) return;
        const adapter = frame.contentWindow.townWindowAdapter;
        if (visit && visit.adapter === adapter) return;
        if (visit) detach();
        if (layer.dataset.window !== id) prepare(id);
        // A cached child without lifecycle events keeps this same window open.
        if (layer.dataset.window !== id || typeof adapter?.state !== 'function') return;
        visit = {id, adapter, show:false, href:location.href, history:history.state,
            link:TownRoutes.links(id, document.documentElement.lang === 'en').share};
        layer.classList.add('tw-ready');
        fit();
        const v = visit;
        v.keys = new AbortController();
        installRim(v,v.keys.signal);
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
                    if (!await ask(v,message,true)) {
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
                        }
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
