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
    const townCover = document.createElement('div');
    townCover.id = 'tw-street-base';
    townCover.setAttribute('aria-hidden','true');
    townCover.hidden = true;
    townCover.innerHTML = '<div><canvas id="tw-street"></canvas></div>';
    get('work-player-content').insertBefore(townCover,get('work-player-loading'));
    const close = get('tw-close'), menu = get('tw-menu');
    const pause = get('tw-pause'), rest = get('tw-rest'), dialog = get('tw-dialog');
    const status = get('tw-status');
    const buttons = [get('tw-cancel'), get('tw-ok')];
    const OPEN_MS = 1000;
    const EDGE_GAP_MS = 500, RIM_MS = 5000, FADE_MS = 360;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const backdrop = get('tw-backdrop');

    // Coordinates run along the touched edge (x), then inward (y). Keep
    // the iframe at its native size and give it the same stairs as the ink.
    const townPaper = (() => {
        const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
        const smooth = (a, b, t) => {
            const k = clamp((t - a) / (b - a), 0, 1);
            return k * k * (3 - 2 * k);
        };
        const cast = [[7,'#14142017'], [3,'#14142036']];
        const bands = [[1.09,'#15102121'], [1.03,'#1510214a'], [1,'#ae9674'],
            [.96,'#f6e9cc'], [.23,'#e2ccaa'], [.07,'#bda984']];
        const clip = points => 'polygon(' + points.map(([x,y]) => x + 'px ' + y + 'px').join(',') + ')';
        const ink = night => night ? '#ffdfad' : '#af3b24';

        function taper(t, at) {
            const span = t < 0 ? at : 1 - at;
            return .11 + 1.62 * Math.max(0, 1 - Math.abs(t) / (.22 + .62 * span));
        }

        // Coalesce adjacent strips unless the contour actually steps.
        function stairs(rows, end) {
            const points = [];
            let prev;
            for (const {x,y} of rows) {
                if (prev === y) continue;
                if (prev !== undefined) points.push([x,prev]);
                points.push([x,y]);
                prev = y;
            }
            points.push([end,prev]);
            return points;
        }

        function paintEdge(g, rows, end, rise, night, landing) {
            const points = stairs(rows,end);
            // Shadow outside, paper inside. Nothing tints the rest of the work.
            for (const [size,color] of cast) {
                const d = Math.round(size * rise);
                if (!d) continue;
                g.beginPath();
                for (let i=0; i<points.length-1; i+=2) {
                    const [x,y] = points[i];
                    g.rect(x, y-d, points[i+1][0]-x, d);
                }
                g.fillStyle = color;
                g.fill();
            }
            for (const [k,color] of bands) {
                g.beginPath();
                for (let i=0; i<rows.length; i++) {
                    const {x,y,raw,width} = rows[i];
                    const span = Math.round(raw + width*k) - y;
                    if (span > 0) g.rect(x, y, Math.min(2,end-x), span);
                }
                g.fillStyle = color;
                g.fill();
            }
            g.fillStyle = ink(night);
            for (let i=0; i<points.length-1; i+=2) {
                const [x,y] = points[i];
                if (!landing || y > 0) g.fillRect(x, y, points[i+1][0]-x, 1);
                if (i) {
                    const prev = points[i-1][1];
                    g.fillRect(x, Math.min(y,prev), 1, Math.abs(prev-y)+1);
                }
            }
            return points;
        }

        function drawUnfold(g,w,h,a,u,night) {
            g.clearRect(0,0,w,h);
            if (u <= 0 || w < 1 || h < 2) return 'none';
            if (u >= 1) return 'inset(50%)';
            const ax = clamp(Math.round(a.x),0,w), y0 = clamp(Math.round(a.y),1,h-1);
            const at = clamp(ax/w,.035,.965), length = Math.min(w,h/1.7);
            const span = Math.max(1, Math.round(Math.max(ax,w-ax)*smooth(0,.255,u)));
            const x0 = Math.max(0,ax-span), x1 = Math.min(w,ax+span);
            const top = [], bottom = [];
            // A short fold at the real door opens down first. The last
            // raised point of the upper flap settles over the same door.
            for (let x=x0; x<x1; x+=2) {
                const t = Math.abs(x/w-at), grip = Math.exp(-t*t*18);
                const lower = smooth(.078+.105*t, .774-.046*t, u);
                const upper = smooth(.14+.125*t, .915+.085*grip, u);
                const ht = y0*upper, hb = (h-y0)*lower;
                const lift = Math.sin(Math.PI*upper), drop = Math.sin(Math.PI*lower);
                const bend = length*(Math.sqrt(.07+t*t)-.2646)*.23;
                const yt = Math.round(clamp(y0-ht-bend*lift*(upper*2-1),0,y0));
                const yb = Math.max(0,h-1-Math.round(clamp(y0+hb+.36*bend*drop*(lower*2-1),y0,h)));
                const weight = taper(x/w-at,at);
                top.push({x,y:yt,raw:yt,width:Math.min(ht*.77,length*.081*lift*weight)});
                bottom.push({x,y:yb,raw:yb,width:Math.min(hb*.66,length*.029*drop*weight)});
            }
            const rise = smooth(0,.18,u) * (1-smooth(.78,1,u));
            g.save();
            g.transform(1,0,0,-1,0,h);
            const low = paintEdge(g,bottom,x1,rise,night,true);
            g.restore();
            const high = paintEdge(g,top,x1,rise,night,true);
            const hole = high.concat(low.reverse().map(([x,y]) => [x,h-y]), [high[0]]);
            const path = hole.map(([x,y]) => x+'px '+y+'px').join(',');
            return 'polygon(evenodd,0 0,100% 0,100% 100%,0 100%,0 0,'+path+')';
        }

        function lip(length, across, at, x, p) {
            const t = (x-at*across)/across;
            const reach = Math.min(length,across) * Math.sin(Math.PI*p);
            return p*length + (at-.5)*t*reach*.24 - reach*(Math.sqrt(.07+t*t)-.2646)*.32;
        }

        function onTownSide(w,h,edge,at,p,x,y) {
            if (edge === 'top') return y < lip(h,w,at,x,p);
            return (edge === 'right' ? w-x : x) < lip(w,h,at,y,p);
        }

        function drawPeel(g,w,h,edge,at,p,night) {
            g.clearRect(0,0,w,h);
            if (p <= 0) return {clip:'none', dx:0, dy:0};
            if (p >= 1 || w < 1 || h < 1) return {clip:'inset(50%)', dx:0, dy:0};
            const top = edge === 'top', right = edge === 'right';
            const length = top ? h : w, across = top ? w : h;
            const rows = [], pull = 1-Math.exp(-9*p);
            let shift = Math.round(p*.765*length);
            for (let x=0; x<=across; x=Math.min(x+2,across)) {
                const raw = lip(length,across,at,x,p), y = Math.round(raw);
                // Overlap every strip, including the unsupported far corner.
                shift = Math.min(shift, y-1);
                if (x === across) break;
                const t = x/across-at;
                const width = Math.min(Math.min(w,h)*.095,Math.max(0,raw)*.58) * pull *
                    (1-Math.abs(t)*.49) * Math.pow(1-p,.48) * taper(t,at);
                rows.push({x,y,raw,width});
            }
            shift = Math.max(0,shift);
            g.save();
            if (!top) g.transform(0,1,right?-1:1,0,right?w:0,0);
            const points = paintEdge(g,rows,across,Math.min(1,p*9),night,false);
            g.restore();
            points.push([across,length],[0,length]);
            const outline = top ? points : points.map(([x,y]) => [right?w-y:y,x]);
            return {clip:clip(outline), dx:top?0:right?-shift:shift, dy:top?shift:0};
        }

        return {drawUnfold,drawPeel,onTownSide};
    })();

    const line = get('tw-line'), content = get('work-player-content');
    const street = get('tw-street'), map = get('game-canvas');
    const limit = (n,lo,hi) => Math.max(lo,Math.min(hi,n));
    function nightAtDoor() {
        const mode = new URL(location.href).searchParams.get('lighting');
        const hour = new Date().getHours();
        return mode && mode !== 'auto' ? mode === 'night' : hour >= 20 || hour < 5;
    }
    function canvasSize(w,h) {
        if (line.width !== w) line.width = w;
        if (line.height !== h) line.height = h;
        line.hidden = false;
        return line.getContext('2d');
    }
    function clearInk() {
        line.hidden = true;
        if (line.width) line.width = line.height = 0;
    }
    function liftSign(v) {
        v.logo?.discard();
        v.logo = null;
        cancelAnimationFrame(v.paint);
        clearTimeout(v.cutoff);
        if (!v.entering) return;
        v.entering = false;
        townCover.hidden = true;
        townCover.style.clipPath = '';
        street.width = street.height = 0;
        clearInk();
        layer.classList.remove('tw-entering');
    }

    // The same camera sits under the opening, the work and the peeled edge.
    // Keep even the very first pointer aimed at the live document. The mask
    // here belongs to a pointer-transparent copy of the town, not the iframe.
    function measureDoor(v) {
        const rect = map.getBoundingClientRect(), box = layer.getBoundingClientRect();
        const cam = window.getCamera(), d = rect.width/cam.viewW;
        const x = rect.left-box.left, y = rect.top-box.top;
        const actor = {x:x+(player.x+8-cam.cameraX)*d,
            y:y+(player.y+1-cam.cameraY)*rect.height/cam.viewH, d};
        const center = doorstep();
        const gate = center ? {x:box.width/2+center.x, y:box.height/2+center.y} : actor;
        const w = layer.clientWidth, h = layer.clientHeight;
        // The input canvas is transparent in a pixel district. Copy the
        // actual projection, including its overdraw and soft phone margins.
        const host = get('outskirts');
        const source = host && !host.hidden ? host.firstElementChild : map;
        const view = street.parentElement;
        if (source === map) {
            view.style.cssText = 'inset:0';
            Object.assign(street.style,{left:x+'px',top:y+'px',width:rect.width+'px',height:rect.height+'px',transform:''});
        } else {
            view.style.cssText = host.style.cssText;
            street.style.cssText = source.style.cssText;
        }
        street.width = source.width;
        street.height = source.height;
        v.logo?.measure();
        return {actor,gate,w,h,source};
    }
    function startSign(v) {
        const logo = v.logo;
        if (!v.paper || document.hidden) return liftSign(v);
        const direct = !!logo;
        const memory = window.YumaniwaMemory;
        const seen = !!memory?.hasFlag('yunowaWorkOpeningSeen');
        if (direct && !seen) memory?.recordFlag('yunowaWorkOpeningSeen');
        const still = reduced.matches || !window.isTownScene?.(window.currentScene) ||
            !window.getCamera || !map.width || !CSS.supports('clip-path','polygon(evenodd,0 0,1px 0,0 1px)');
        if (still && !direct) return;
        const skip = () => { if (v.entering && visit===v) liftSign(v); };
        for (const doc of [document, v.doc]) {
            for (const type of ['pointerdown','keydown','wheel']) {
                doc.addEventListener(type,skip,{capture:true, passive:true, once:true, signal:v.keys.signal});
            }
        }
        const start = performance.now(), credit = direct ? logo.loadingCredit(start, still) : 0;
        // Every direct visit leaves the same beat at the shop after the sign.
        // A walk-in has no sign and keeps its existing unfold speed.
        const lift = direct ? logo.duration + 220 : 0;
        const unfold = !direct && seen ? 320 : 510;
        const duration = still ? 360 : lift + unfold;
        v.entering = true;
        layer.classList.add('tw-entering');
        let scene;
        function paint() {
            if (visit!==v || !v.entering) return;
            const t = performance.now()-start+credit;
            if (document.hidden || t>=duration || (!still && reduced.matches)) return liftSign(v);
            if (still) {
                if (v.resizeLogo) { logo.measure(); v.resizeLogo=false; }
                logo.paintStill(t);
            } else {
                if (!scene || v.resizeLogo) { scene=measureDoor(v); v.resizeLogo=false; }
                const {actor,gate,w,h,source}=scene;
                if (!w || !h || !map.width || !map.height) return liftSign(v);
                const ctx = street.getContext('2d');
                if (!ctx) return liftSign(v);
                ctx.drawImage(source,0,0,street.width,street.height);
                townCover.hidden = false;
                if (v.logo) {
                    if (t<logo.duration) logo.draw(t,actor);
                    else {logo.discard(); v.logo=null;}
                }
                if (t>=lift) {
                    const g=canvasSize(w,h);
                    if (!g) return liftSign(v);
                    const clip=townPaper.drawUnfold(g,w,h,gate,(t-lift)/(duration-lift),v.night);
                    townCover.style.clipPath=clip;
                }
            }
            v.paint=requestAnimationFrame(paint);
        }
        v.cutoff=setTimeout(skip,duration-credit);
        paint();
    }

    // Use the nearby exhibit when walking. A shelf or an off-screen
    // destination has no physical point in the current view.
    function doorstep() {
        const door = window.isTownScene?.(window.currentScene) && window.getNearbyTrigger?.();
        const area = door?.area;
        if (area && ((door.windowId || door.workId) === visit.id ||
            (visit.id==='ambertime' && door.id==='yumado_still'))) {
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

    // The live work never changes size. Only its printed face slides under
    // the fold. The original document, game coordinates and save hooks stay.
    function clearPaper(v) {
        cancelAnimationFrame(v.spring);
        v.peel = null;
        layer.classList.remove('tw-peeling','tw-hand');
        if (!v.show) layer.classList.remove('tw-visible');
        content.style.clipPath = '';
        frame.style.translate = '';
        if (!v.entering) clearInk();
        if (!v.show) backdrop.hidden = true;
    }
    function paintPeel(v) {
        const p=v.peel;
        if (!p) return;
        const w=layer.clientWidth, h=layer.clientHeight;
        if (!w || !h) return;
        const g=canvasSize(w,h);
        if (!g) return;
        const {clip,dx,dy}=townPaper.drawPeel(g,w,h,p.edge,p.at,p.value,v.night);
        if (v.peeking) backdrop.style.clipPath='inset(0 '+Math.max(0,w-Math.ceil(p.value*w+9))+'px 0 0)';
        content.style.clipPath=clip;
        frame.style.translate=dx+'px '+dy+'px';
    }
    function beginPeel(v,edge,at) {
        if (v.peel) return;
        liftSign(v);
        window.prepareTownReturn?.();
        v.peel={edge,at,value:0};
        layer.classList.add('tw-peeling');
        backdrop.hidden=false;
    }
    function settle(v,target,speed=0,done) {
        const p=v.peel;
        if (!p) return;
        cancelAnimationFrame(v.spring);
        p.returning=target===0;
        const initial=p.value, distance=Math.abs(initial-target);
        const ms=done ? limit(255+distance*205,240,460) : limit(215+distance*205,205,410);
        const velocity=limit(speed*ms,-.8,.8);
        const start=performance.now();
        function move(now) {
            if (visit!==v || v.peel!==p) return;
            const k=reduced.matches || document.hidden || distance<.0001 ? 1 : limit((now-start)/ms,0,1);
            const y=(1-(1+7*k)*Math.exp(-7*k))/(1-8*Math.exp(-7));
            p.value=k===1 ? target : limit(initial+(target-initial)*y+velocity*k*(1-k)**3,0,.996);
            if (!target && k===1) clearPaper(v);
            else paintPeel(v);
            if (k<1) v.spring=requestAnimationFrame(move);
            else if (done) done();
        }
        move(start);
    }
    function depart(done) {
        const v=visit;
        if (!v?.loaded || reduced.matches) return false;
        liftSign(v);
        if (v.paper) {
            beginPeel(v,'top',.52);
            layer.classList.add('tw-leaving');
            settle(v,1,v.releaseSpeed||0,done);
            return true;
        }
        if (!frame.animate) return false;
        v.motion?.cancel();
        const from = getComputedStyle(frame).transform;
        layer.classList.add('tw-leaving');
        const motion = frame.animate([{transform:from,opacity:1},
            {transform:folded(),opacity:0}], {duration:430,easing:'cubic-bezier(.42,.03,.42,1)',fill:'forwards'});
        v.motion = motion;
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
    const retry = get('tw-retry');
    retry.onclick = () => {
        const v = visit;
        if (!v?.failed || v.busy || layer.inert) return;
        const restart = () => {
            if (visit !== v || !v.failed) return;
            prepare(v.id, v.direct, v.prompt);
            window.setWorkPlayerLoading(true);
            window.visitWorkFrame(frame, frame.src);
        };
        if (!guard(restart)) restart();
    };
    function failed() {
        if (!visit || !layer.classList.contains('tw-pending')) return;
        clearTimeout(visit.probe);
        visit.failed = true;
        liftSign(visit);
        retry.textContent = lang('再試行','Try again');
        retry.hidden = false;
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
    }

    // C2 uses the same spring and painted fold as a hand. Only a completed
    // manual return teaches the route; a glimpse is just a local-day limit.
    const peekDelay = new Map([
        ['oden',2400], ['by-the-way',3500], ['coffee-factory',3000],
        ['rojiura-masala',3000], ['junkissa-dive',3000], ['midnight-cola',3000],
        ['yakitori-wars',2400], ['pumpoko',3000], ['orbit',4000]
    ]);
    const knownKey='yumaniwa.paper.returned.v1', dayKey='yumaniwa.paper.peek.v1';
    const paperMemory = new Map();
    function readPaper(key) {
        try { return localStorage.getItem(key) ?? paperMemory.get(key); }
        catch { return paperMemory.get(key); }
    }
    function writePaper(key,value) {
        paperMemory.set(key,value);
        try { localStorage.setItem(key,value); } catch { /* this document only */ }
    }
    function atBreak(v,state) {
        if (!v.playedHere) return false;
        if (v.id==='pumpoko') {
            // The story only goes back to title after the ending, never on a fall.
            if (state==='play') v.journey=true;
            return !!v.journey && state==='title';
        }
        if (v.id==='orbit') {
            // Flight or a landing away from home, not boot/load at base.
            if (state==='play' && v.adapter.canPause() && v.adapter.mustConfirmClose()) v.away=true;
            return !!v.away && state==='saved';
        }
        if (v.id==='midnight-cola' && !v.adapter.freshResult?.()) return false;
        return state==='end';
    }
    function stopPeek(v) {
        v.due=null;
        if (!v.peeking) return;
        v.peeking=false;
        clearTimeout(v.hold);
        backdrop.style.clipPath='';
        clearPaper(v);
    }
    function checkPeek(v,state) {
        if (!v.direct || !v.paper || !peekDelay.has(v.id)) return;
        if (v.peeking) {
            if (!v.pressed.size && (reduced.matches || !atBreak(v,state))) stopPeek(v);
            return;
        }
        if (v.skipPeek) return;
        if (!atBreak(v,state)) { v.due=null; return; }
        if (reduced.matches || v.entering || v.peel || v.show || v.pressed.size ||
            v.doc!==frame.contentDocument || !document.hasFocus()) { v.due=null; return; }
        const now=performance.now();
        v.due ??= now+peekDelay.get(v.id);
        if (now<v.due) return;
        v.skipPeek=true;
        const today=new Date().toDateString();
        if (readPaper(knownKey) || readPaper(dayKey)===today) return;
        writePaper(dayKey,today);
        v.peeking=true;
        beginPeel(v,'left',.52);
        settle(v,.215,0,()=>{
            v.hold=setTimeout(()=>{
                if (v===visit && v.peeking) settle(v,0,0,()=>stopPeek(v));
            },620);
        });
    }
    function finishPlay() {
        if (visit?.manualReturn && visit.loaded && !visit.failed && window.TownRoutes?.lookup(visit.id))
            writePaper(knownKey,'1');
        return visit?.playSession?.finish();
    }

    function tick() {
        const v = visit;
        if (!v?.adapter || v.stateFailed || layer.inert || document.hidden || v.busy || dialog.open) return;
        try {
            const a = v.adapter;
            const state = a.state();
            // An optional hint must never disable an adapter or a save hook.
            try { checkPeek(v,state); }
            catch { v.skipPeek=true; stopPeek(v); }
            // A city change may repaint the sky without changing the game
            // state. Read the work's inline paint without a layout flush.
            const backdrop = v.doc.body?.style.getPropertyValue('--tw-surface');
            if (state !== v.surfaceState || backdrop !== v.backdrop) {
                v.surfaceState = state;
                v.backdrop = backdrop;
                syncSurface(v.doc, backdrop);
            }
            const paused = state === 'pause' && !!a.resume;
            pause.hidden = v.show || !!v.peel || !a.pause || !a.canPause();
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
        if (v) stopPeek(v);
        v?.playSession?.stop();
        visit = null;
        retry.hidden = true;
        clearTimeout(v?.probe);
        panel.hidden = true;
        panel.classList.remove('tw-fading');
        layer.classList.remove('tw-ready','tw-preview','tw-visible','tw-leaving');
        delete layer.dataset.window;
        delete layer.dataset.yunowa;
        layer.style.removeProperty('--tw-surface');
        if (!v) return;
        v.show = false;
        liftSign(v);
        clearPaper(v);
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
        v.direct = direct;
        v.pressed = new Set();
        v.prompt = direct ? null : prompt;
        get('tw-work-name').textContent = get('work-player-title').textContent;
        layer.dataset.window = id;
        // A work opened on foot also has a ?work URL by now. Only the original
        // route knows whether the visitor entered directly or came from town.
        // The tourist desk is a street door without a public work route.
        if (id === 'yumaniwa-tourist-desk') layer.dataset.yunowa = 'town';
        else if (window.TownRoutes?.lookup(id)) layer.dataset.yunowa = direct ? 'direct' : 'town';
        v.paper = !!layer.dataset.yunowa && !!line.getContext('2d') &&
            CSS.supports('clip-path','polygon(0 0,100% 0,0 100%)');
        v.night = nightAtDoor();
        if (v.paper) {
            const logo = window.YunowaWorkSign;
            if (direct && logo?.target === id) {
                logo.claim(get('work-player-content'));
                v.logo = logo;
            }
            const size = new ResizeObserver(() => {
                if (v !== visit) return;
                if (v.logo && !v.loaded) {
                    v.logo.measure();
                    v.logo.paintStill();
                } else if (v.entering) v.resizeLogo = true;
                if (v.peel) paintPeel(v);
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
        if (show) v.skipPeek=true;
        stopPeek(v);
        if (show && !v.show) window.prepareTownReturn?.();
        v.show = show;
        liftSign(v);
        if (v.peel) {
            if (show) clearPaper(v);
            else settle(v,0);
        }
        layer.classList.remove('tw-preview');
        layer.classList.toggle('tw-visible', show);
        menu.hidden = show;
        backdrop.hidden = !show && !v.peel;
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
        backdrop.addEventListener('click',e=>{
            if (!v.paper || !e.detail || (!v.peel && v.show)) resume();
        },{signal});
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
            if (e.key === 'Escape' && (v.show || v.peel) && !dialog.open) {
                e.stopPropagation();
                resume();
            }
        },{signal});
        const pads = get('tw-edge');
        // Only an explicit edge tap has a deadline. Keyboard focus
        // and a hand-held fold must never arm a return.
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
        const cancel = () => {
            const a=start;
            start=null;
            if (a?.preview && v.peel) return settle(v,0);
            if (v.peel && a?.moved && !layer.inert) {
                if (a.open) v.peel.at=a.previousAt;
                settle(v,a.orig);
            }
        };
        const options = {capture:true,passive:true,signal};
        function liftSeal() {
            if (visit === v && v.loaded) liftSign(v);
        }
        function interrupt() {
            if (!v.pressed.size && (v.due!=null || v.peeking)) stopPeek(v);
        }
        function observe(doc) {
            if (doc!==document && v.direct && peekDelay.has(v.id)) {
                // Never move a share/replay target between down and click.
                doc.addEventListener('pointerdown',e=>{
                    v.pressed.add(e.pointerId);
                    v.due=null;
                    if (v.peeking) {
                        cancelAnimationFrame(v.spring);
                        clearTimeout(v.hold);
                    }
                },options);
                for (const type of ['pointerup','pointercancel','lostpointercapture'])
                    doc.addEventListener(type,e=>{
                        if (!v.pressed.delete(e.pointerId) || v.pressed.size || !v.peeking) return;
                        v.hold=setTimeout(()=>{
                            if (visit===v && v.peeking && !v.pressed.size) stopPeek(v);
                        },100);
                    },options);
                for (const type of ['keydown','wheel'])
                    doc.addEventListener(type,interrupt,options);
            }
            doc.addEventListener('pointerdown',e=>{if (!e.isPrimary) cancel();},options);
            doc.addEventListener('touchstart',e=>{if(e.touches.length>1) cancel();},options);
        }
        window.addEventListener('pagehide', liftSeal, {signal});
        window.addEventListener('popstate', liftSeal, {signal});
        window.addEventListener('blur',()=>{if(!document.hasFocus()){v.pressed.clear();interrupt();}},{signal});
        document.addEventListener('visibilitychange',()=>{if(document.hidden){v.pressed.clear();interrupt();}},{signal});
        reduced.addEventListener?.('change',interrupt,{signal});
        observe(document);
        v.observe = observe;
        // Only a gesture that started on the three safe strips can peel a
        // fresh sheet. Once held halfway, the fold itself can be picked up.
        const supportsPaper = () => v.paper && v.loaded && !v.busy && !dialog.open &&
            !layer.inert && visit===v && !panel.classList.contains('tw-fading');
        const padEdge = el => el===pads.firstElementChild ? 'top' : el===pads.lastElementChild ? 'right' : 'left';
        function position(e,edge) {
            const box=layer.getBoundingClientRect(), x=e.clientX-box.left, y=e.clientY-box.top;
            const top=edge==='top', length=top?box.height:box.width;
            return {x,y,length,u:top?y:edge==='left'?x:box.width-x,
                at:limit(top?x/box.width:y/box.height,.035,.965)};
        }
        function startPull(e) {
            if (!supportsPaper() || !e.isPrimary || e.button!==0 || start) return;
            if (e.currentTarget===backdrop && !v.peel) return;
            e.preventDefault();
            v.skipPeek=true;
            const preview=v.peeking && (e.currentTarget!==pads || padEdge(e.target)==='left');
            if (preview) {
                clearTimeout(v.hold);
                cancelAnimationFrame(v.spring);
                v.peeking=false;
                backdrop.style.clipPath='';
                v.peel.returning=false;
            } else stopPeek(v);
            if (v.peel?.returning) {
                if (e.currentTarget!==pads) return;
                clearPaper(v);
            }
            const edge=v.peel?.edge || padEdge(e.target);
            const a=position(e,edge);
            const orig=v.peel?.value || 0;
            start={...a,edge,orig,preview,id:e.pointerId,t:e.timeStamp,last:e.timeStamp,lastP:orig,
                previousAt:v.peel?.at,open:!!v.peel,moved:false,vel:0,rail:e.currentTarget===pads,
                town:v.peel && townPaper.onTownSide(layer.clientWidth,layer.clientHeight,edge,v.peel.at,orig,a.x,a.y)};
            e.target.setPointerCapture(e.pointerId);
        }
        function movePull(e) {
            const a=start;
            if (!a || a.id!==e.pointerId || !supportsPaper()) return;
            const b=position(e,a.edge);
            if (!a.moved && Math.hypot(b.x-a.x,b.y-a.y)<=6) return;
            if (a.rail && v.show) { a.ignored=true; return; }
            if (!a.moved) {
                a.moved=true;
                cancelAnimationFrame(v.spring);
                if (v.show) {
                    clearTimeout(v.fade);v.lastEdge=null;
                    v.show=false;menu.hidden=false;layer.classList.remove('tw-visible');
                }
                beginPeel(v,a.edge,b.at);
                // The exposed town keeps its own low-rate animation loop.
                // A hand-held fold needs no menu or five-second timer.
                layer.classList.add('tw-hand','tw-visible');
                window.resumeTownLoop?.();
            }
            const dx=(b.u-a.u)/a.length;
            let pos=a.orig+dx+(a.open?0:.042);
            if (pos>.82) pos=.82+.18*(1-Math.exp(-(pos-.82)/.215));
            pos=limit(pos,0,.996);
            a.vel=.4*a.vel+.6*(pos-a.lastP)/Math.max(9,e.timeStamp-a.last);
            a.last=e.timeStamp;a.lastP=pos;
            const p=v.peel;
            p.value=pos;
            p.at=a.open ? p.at+(b.at-p.at)*Math.min(1,Math.abs(dx)*1.9) : b.at;
            paintPeel(v);
        }
        function returnByHand() {
            v.manualReturn=true;
            window.closeWorkPlayer();
        }
        function endPull(e) {
            const a=start;
            if (!a || a.id!==e.pointerId) return;
            start=null;
            if (!supportsPaper() || a.ignored) return;
            if (!a.moved) {
                if (a.preview) {
                    rim(v,true);
                    beginPeel(v,a.edge,a.at);
                    settle(v,.66);
                    v.arm(e.timeStamp);
                    return;
                }
                if (e.timeStamp-a.t>550) return;
                if (a.rail && v.show) {
                    if (v.lastEdge!==null) {
                        const gap=a.t-v.lastEdge;
                        v.lastEdge=e.timeStamp;
                        if (gap>=EDGE_GAP_MS && a.t<v.edgeEnd) returnByHand();
                    }
                } else if (v.show) {
                    if (a.town && v.lastEdge!==null && a.t-v.lastEdge>=EDGE_GAP_MS) returnByHand();
                    else resume();
                } else if (a.open) {
                    if (a.town) returnByHand();
                    else settle(v,0);
                } else {
                    rim(v,true);
                    beginPeel(v,a.edge,a.at);
                    settle(v,.66);
                    v.arm(e.timeStamp);
                }
                return;
            }
            const vel=e.timeStamp-a.last<85?a.vel:0;
            const x=v.peel.value+limit(vel*48,-.08,.08);
            if (x>=(a.open?Math.max(.60,Math.min(.90,a.orig+.13)):.60)) {
                v.releaseSpeed=vel;
                returnByHand();
            } else if (x<.105 || (a.open && x<a.orig-.15)) settle(v,0,vel);
            else settle(v,limit(Math.round(x*100)/100,.12,.78),vel);
        }
        if (v.paper) {
            for (const zone of [pads,backdrop]) {
                zone.addEventListener('pointerdown',startPull,{signal});
                zone.addEventListener('pointermove',movePull,{signal});
                zone.addEventListener('pointerup',endPull,{signal});
                zone.addEventListener('lostpointercapture',e=>{if(start?.id===e.pointerId)cancel();},{signal});
                zone.addEventListener('pointercancel',cancel,{signal});
            }
        }
        // Pending and non-work windows keep the original tap behaviour.
        // Never re-target a gesture begun on the work.
        pads.addEventListener('pointerdown',e=>{
            if (v.paper) return;
            e.preventDefault();
            if (v.logo && !v.loaded) return cancel();
            start = e.isPrimary && e.button===0 ? e : null;
            if (start) e.target.setPointerCapture(e.pointerId);
        },{signal});
        pads.addEventListener('pointermove',e=>{
            if (v.paper) return;
            if (start && Math.hypot(e.clientX-start.clientX,e.clientY-start.clientY)>13) cancel();
        },{signal});
        pads.addEventListener('pointercancel',cancel,{signal});
        pads.addEventListener('pointerup',e=>{
            if (v.paper) return;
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
            if (document.hidden && (v.lastEdge !== null || v.peel) && !layer.inert) rim(v,false);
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
    function attach(id, validatedDoc) {
        const v = visit;
        if (!v || v.id !== id || v.failed ||
            !window.isWorkPlayerOpen || layer.inert) return;
        const doc = frame.contentDocument;
        // Early callbacks from child scripts cannot certify a navigation.
        if (!doc || (v.doc !== doc && doc !== validatedDoc)) return;
        clearTimeout(v.probe);
        if (v.doc !== doc) {
            v.waitUntil = Date.now() + 8000;
            if (v.doc) {
                stopPeek(v);
                v.pressed.clear();
                v.playedHere=v.away=v.journey=v.manualReturn=false;
                if (v.loaded) {liftSign(v);clearPaper(v);}
                // In-frame reload: do not retain pause/save hooks from the old document.
                clearInterval(v.timer);
                v.entryObserver?.disconnect();
                v.entryObserver = null;
                v.entrySettled = false;
                v.adapter = null;
                v.playSession?.stop();
                v.loaded = false;
                window.setWorkPlayerLoading(true);
                layer.classList.remove('tw-ready');
                pause.hidden = rest.hidden = true;
                frame.inert = false;
            }
            v.doc = doc;
            v.surfaceState = null;
            syncSurface(doc);
            v.observe(doc);
        }
        const adapter = frame.contentWindow.townWindowAdapter;
        if (!v.loaded) {
            const published = window.TownRoutes?.lookup(id);
            if (published) {
                if (typeof adapter?.state !== 'function') {
                    if (Date.now() >= v.waitUntil) return failed();
                    v.probe = setTimeout(() => {
                        if (visit === v && frame.contentDocument === doc) attach(id);
                    }, 100);
                    return;
                }
                if (opening(v, doc, adapter)) return;
                try {
                    if (!adapter.state()) return failed();
                } catch { return failed(); }
            }
            v.loaded = true;
            if (published) {
                v.playSession = window.TownRecords?.observe(id, frame,
                    () => visit === v && v.loaded && !v.failed && v.doc === doc && frame.contentDocument === doc,
                    () => { v.playedHere=true; });
            }
            if (!v.recorded) {
                v.recorded = true;
                window.displayedWork = id;
                window.TownVisits?.loaded(id);
                if (published) window.YumaniwaMemory?.recordWorkOpen(id);
            }
            window.setWorkPlayerLoading(false);
            window.prepareTownReturn?.();
            if (!v.show) {
                layer.classList.add('tw-preview');
                v.fade = setTimeout(()=>layer.classList.remove('tw-preview'), OPEN_MS);
                if (v.paper) startSign(v);
            }
        }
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
    close.onclick = () => {
        if (visit?.peel && !visit.peeking) visit.manualReturn=true;
        window.closeWorkPlayer();
    };
    // Keep asynchronous save validation outside the dissolve. One approval
    // covers both the close button and its resulting history traversal.
    function guard(proceed) {
        const v = visit;
        if (!v || v.allowed) return false;
        stopPeek(v);
        if (v.busy) return true;
        // A save hook may appear during entry validation or after a timeout.
        const pending = !v.loaded && v.doc && v.doc === frame.contentDocument &&
            frame.contentWindow.townWindowAdapter;
        const a = v.adapter || (pending?.beforeClose && pending);
        if (!a) return false;
        let state = 'pause';
        if (!v.stateFailed) {
            try { state = a.state(); }
            catch { v.stateFailed = true; }
        }
        v.playSession?.sample(state, a);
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
                        v.manualReturn=false;
                        v.releaseSpeed=0;
                        if (v.peel && !v.show) settle(v,0);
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
    window.TownWindow = Object.freeze({finishPlay, promptPosition,prepare,attach,detach,guard,depart,failed});
})();
