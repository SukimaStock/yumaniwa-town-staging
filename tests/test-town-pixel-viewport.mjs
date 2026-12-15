// Serve the repository and run: node tests/test-town-pixel-viewport.mjs http://127.0.0.1:8000/
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
const page = await browser.newPage({
    viewport: { width: 390, height: 675 }, deviceScaleFactor: 3,
    isMobile: true, hasTouch: true, reducedMotion: 'reduce'
});
const errors = [];
page.on('pageerror', e => errors.push(e.message));

async function enter(id) {
    await page.evaluate(async id => {
        await document.getElementById('artwork').contentWindow.prepareDistrict(id);
        changeScene(id);
        draw();
    }, id);
    await page.waitForFunction(() => canControlTownPlayer());
}

async function checkPixels(x, walk) {
    const pose = await page.evaluate(({x, walk}) => {
        Object.assign(player, { x, y: 188, dir: 'down', isMoving: walk, walkFrame: Number(walk) });
        draw();
        const cam = getCamera(), rect = canvas.getBoundingClientRect();
        const dot = cam.pixelSnap.physicalPixelsPerWorld;
        const cx = rect.x + (x + 8 - cam.cameraX) * rect.width / cam.viewW;
        const cy = rect.y + (player.y - 1.5 + Number(walk) - cam.cameraY) * rect.height / cam.viewH;
        const tap = getPointerTile({clientX: cx, clientY: cy});
        const surface = document.querySelector('#outskirts canvas').getBoundingClientRect();
        return {
            dot, cx: Math.round(cx * devicePixelRatio), cy: Math.round(cy * devicePixelRatio),
            dx: tap.worldX - (x + 8), dy: tap.worldY - (player.y - 1.5 + Number(walk)),
            covers: surface.left <= 0.1 && surface.right >= innerWidth - 0.1 && rect.width === innerWidth
        };
    }, {x, walk});
    assert.equal(pose.dot, 7);
    assert.ok(Math.abs(pose.dx) < 0.01 && Math.abs(pose.dy) < 0.01 && pose.covers);
    // Sample the actual composited device pixels, including the old 5px side strips.
    const png = (await page.screenshot()).toString('base64');
    const result = await page.evaluate(async ({png, pose: {cx, cy, dot}}) => {
        const image = new Image();
        image.src = 'data:image/png;base64,' + png;
        await image.decode();
        const c = document.createElement('canvas');
        c.width = image.naturalWidth;
        c.height = image.naturalHeight;
        const g = c.getContext('2d');
        g.drawImage(image, 0, 0);
        const eyes = g.getImageData(cx - 4*dot, cy, 8*dot, 1).data;
        const widths = [];
        let run = 0;
        for (let i = 0; i < eyes.length; i += 4) {
            if (eyes[i] + eyes[i+1] + eyes[i+2] < 225) run++;
            else if (run) { widths.push(run); run = 0; }
        }
        const surface = document.querySelector('#outskirts canvas');
        const r = surface.getBoundingClientRect();
        const y = Math.floor(c.height * 0.42);
        const row = g.getImageData(0, y, c.width, 1).data;
        const sy = Math.floor((y - Math.round(r.top * devicePixelRatio)) / dot);
        const source = surface.getContext('2d').getImageData(0, sy, surface.width, 1).data;
        const mismatch = row.some((value, i) => {
            const x = Math.floor(i / 4);
            if (x >= 40 && x < c.width - 40) return false;
            const sx = Math.floor((x - Math.round(r.left * devicePixelRatio)) / dot);
            return source[4*sx + (i % 4)] !== value;
        });
        return {widths, mismatch};
    }, {png, pose});
    assert.deepEqual(result, {widths: [pose.dot, pose.dot], mismatch: false}, 'side strips and eyes at x=' + x);
}

try {
    // Step the simulation explicitly so the same foot positions and walk poses are tested each run.
    await page.addInitScript(() => {
        if (window !== top) return;
        const raf = window.requestAnimationFrame.bind(window);
        window.requestAnimationFrame = fn => fn.name === 'gameLoop' ? 0 : raf(fn);
    });
    await page.goto(new URL(process.argv[2]).href);
    await page.waitForFunction(() => document.body.dataset.art === '1' && window.YUMANIWA_ARRIVAL_READY);
    await page.waitForFunction(() => !document.getElementById('town-loading-layer').classList.contains('visible'));
    await page.evaluate(() => { if (isMessageOpen) closeMessage(); });

    for (const [scene, boxes] of [
        ['station_plaza', [[260,240,384,264]]],
        ['yumado_street_map', [[47,9,384,33]]],
        ['tomogushi_alley_map', [[285,262,384,286]]]
    ]) {
        await enter(scene);
        const leak = await page.evaluate(boxes => {
            // The 10 x 6 foot rectangle begins at (player.x + 3, player.y + 10).
            for (const [l,t,r,b] of boxes) {
                for (let i = l - 9; i < r; i++) for (let j = t - 5; j < b; j++) {
                    if (!checkCollision(i - 3, j - 10)) return [i,j];
                }
            }
            return null;
        }, boxes);
        assert.equal(leak, null, scene + ' fence');
    }
    const trip = await page.evaluate(() => {
        const flow = YUMANIWA_TOWN_INTERACTION;
        function walk(x,y) {
            if (!flow.requestGroundMove(x,y)) throw Error('unreachable destination');
            for (let n = 0; n < 200 && flow.isMoving(); n++) update();
            return getPlayerTile();
        }
        const start = walk(17,15);
        for (const [key, steps] of [['ArrowRight',7],['ArrowDown',12]]) {
            keys[key] = true;
            for (let n = 0; n < steps; n++) update();
            keys[key] = false;
            update();
        }
        const stopped = player.x === 286 && player.y + 16 <= 262 && checkCollision(286,259);
        return {start, stopped, back: walk(20,12)};
    });
    assert.deepEqual(trip, {start:{x:17,y:15}, stopped:true, back:{x:20,y:12}});
    console.log('PASS walk up to the fence by the cat and route back to the street');

    for (const height of [675,844,675]) {
        await page.setViewportSize({width:390, height});
        await page.evaluate(() => resizeCanvas());
        for (const [x,walk] of [[26,false],[47,true],[128,false],[352,true]]) await checkPixels(x, walk);
        console.log('PASS continuous edges, input and one-dot eyes at 390 x', height);
    }
    // The 600px viewport has a taller input backing store. Project two
    // unreachable points through that surface and check the actual tap path.
    await page.setViewportSize({width:390, height:600});
    await enter('station_plaza');
    const points = await page.evaluate(() => {
        resizeCanvas();
        Object.assign(player, {x:192, y:240, dir:'down', isMoving:false});
        YUMANIWA_TOWN_INTERACTION.cancel();
        tapMarkerTimer = 0;
        draw();
        const cam = getCamera(), rect = canvas.getBoundingClientRect();
        return [[248,275],[270,261],[200,232]].map(([x,y])=>{
            const clientX = rect.left + (x-cam.cameraX)*rect.width/cam.viewW;
            const clientY = rect.top + (y-cam.cameraY)*rect.height/cam.viewH;
            const tile = getPointerTile({clientX,clientY});
            if(Math.abs(tile.worldX-x)>.05 || Math.abs(tile.worldY-y)>.05) throw Error('input projection');
            return {clientX,clientY,walkable:isWalkableTile(tile.x,tile.y)};
        });
    });
    assert.deepEqual(points.map(p=>p.walkable),[false,false,true]);
    for (const point of points.slice(0,2)) {
        await page.touchscreen.tap(point.clientX, point.clientY);
        const result = await page.evaluate(() => {
            draw();
            const rgba=ctx.getImageData(0,0,canvas.width,canvas.height).data;
            return [YUMANIWA_TOWN_INTERACTION.getRequest(), tapMarkerTimer,
                document.getElementById('response').textContent, rgba.some((v,i)=>i%4===3 && v>0)];
        });
        assert.deepEqual(result,[null,0,'',false]);
    }
    await page.touchscreen.tap(points[2].clientX,points[2].clientY);
    assert.ok(await page.evaluate(()=>YUMANIWA_TOWN_INTERACTION.isMoving() && tapMarkerTimer>0));
    const walk = await page.evaluate(()=>YUMANIWA_TOWN_INTERACTION.getRequest());
    for (const p of points.slice(0,2)) {
        await page.touchscreen.tap(p.clientX, p.clientY);
        assert.deepEqual(await page.evaluate(()=>YUMANIWA_TOWN_INTERACTION.getRequest()), walk);
    }
    console.log('PASS quiet blocked taps, valid marker and input projection at 390 x 600');
    await page.setViewportSize({width: 667, height:375});
    assert.ok(await page.evaluate(() => {
        resizeCanvas();
        draw();
        const frame = document.getElementById('outskirts').getBoundingClientRect();
        const tap = canvas.getBoundingClientRect();
        return Math.abs(frame.left-tap.left)<0.1 && Math.abs(frame.right-tap.right)<0.1;
    }), 'landscape must not show untappable side panels');
    assert.deepEqual(errors, []);
} finally {
    await browser.close();
}
