// Serve the repository, then run: node tests/test-town-tree-layers.mjs http://127.0.0.1:8000/
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
const page = await browser.newPage({
    viewport: { width: 390, height: 797 }, deviceScaleFactor: 3,
    isMobile: true, hasTouch: true, reducedMotion: 'reduce', timezoneId: 'UTC'
});
const errors = [];
page.on('pageerror', e => errors.push(e.message));

try {
    // 11:40 is the neutral colour stop. Reduced motion keeps foliage on its source pixels.
    await page.clock.setFixedTime(new Date('2026-06-01T11:40:00Z'));
    await page.goto(new URL(process.argv[2]).href);
    await page.waitForFunction(() => document.body.dataset.art === '1' && window.YUMANIWA_ARRIVAL_READY);
    await page.evaluate(() => { if (isMessageOpen) closeMessage(); });

    for (const [id, key, fences, roots = []] of [
        ['station_plaza', 'station', [1,2], [[8,78],[62,70],[331,72],[382,78],[382,88]]],
        ['tomogushi_alley_map', 'alley', [1], [[361,113]]],
        ['yumado_street_map', 'street', [1], [[70,31],[147,31],[246,31],[364,31]]],
        ['onsen_slope_map', 'slope', []],
        ['recreation_road_map', 'road', []],
        ['station_plaza', 'station', [1,2], [[8,78],[62,70],[331,72],[382,78],[382,88]]]
    ]) {
        const results = await page.evaluate(async ({id, key, fences, roots}) => {
            const art = document.getElementById('artwork').contentWindow;
            await art.prepareDistrict(id);
            // Decode independently of the runtime, so missing editor-only metadata
            // in the compact records cannot silently skip the check.
            const bytes = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
            const stream = new Blob([bytes(window.atlas[key])]).stream().pipeThrough(new DecompressionStream('gzip'));
            const {trees, masks, props} = await new Response(stream).json();

            changeScene(id);
            Object.assign(player, {x: 184, y: 134, isMoving: false});
            draw();
            if (!art.showingDistrict(id) || getCamera().cameraY !== 0) throw Error('wrong scene or camera');

            const surface = document.querySelector('#outskirts canvas');
            const width = art.borderFloor.width;
            const pad = (surface.height - width) / 2;
            if (pad < 2) throw Error('expected a visible margin');
            const read = (c,y=0,h=width) => new Uint32Array(c.getContext('2d').getImageData(0,y,width,h).data.buffer);
            const frame = read(surface, pad), ground = read(art.borderFloor);

            // Street furniture and shop fronts can legitimately cover a wall.
            const objects = props.map(({x,y,art}) => ({x,y,w:art.w,h:art.h,rgba:bytes(art.pix)}));
            const walls = fences.map(number => {
                const suffix = 'fence:' + String(number).padStart(3,'0');
                const m = masks.find(r => r.id.endsWith(suffix)), rgba = bytes(m.data);
                let count = 0, leaks = 0;
                for (let i=0; i<m.width*m.height; i++) {
                    if (rgba[i*4+3] < 128) continue;
                    const x = m.x + i % m.width, y = m.y + Math.floor(i / m.width);
                    if (objects.some(o => x >= o.x && x < o.x+o.w && y >= o.y && y < o.y+o.h &&
                        o.rgba[4*((y-o.y)*o.w+x-o.x)+3])) continue;
                    const n = y * width + x;
                    count++;
                    if (ground[n] !== frame[n]) leaks++;
                }
                return {count, leaks};
            });
            // Recompose only the rows above y=0 from the actual tree art.
            const expected = document.createElement('canvas');
            expected.width = width;
            expected.height = pad;
            const g = expected.getContext('2d');
            for (const tree of trees.sort((a,b) => a.foot-b.foot || a.order-b.order)) {
                if (tree.y >= 0) continue;
                const {w,h,pix} = tree.art;
                const sprite = document.createElement('canvas');
                sprite.width = w;
                sprite.height = h;
                sprite.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(bytes(pix)),w,h),0,0);
                g.drawImage(sprite, tree.x, tree.y + pad);
            }
            const rgba = g.getImageData(0,0,width,pad).data;
            const source = new Uint32Array(rgba.buffer);
            const top = read(surface,0,pad);
            let count = 0, mismatch = 0;
            for (let i=0; i<source.length; i++) {
                if (rgba[i*4+3] !== 255) continue;
                count++;
                if (source[i] !== top[i]) mismatch++;
            }
            const hiddenHits = roots.filter(([x,y]) => art.inspectPainting(x,y)?.kind === 'tree');
            return {walls, count, mismatch, hiddenHits};
        }, {id, key, fences, roots});
        console.log(id, JSON.stringify(results));
        assert.deepEqual(results.hiddenHits, [], id + ' taps on hidden roots');
        for (const wall of results.walls) {
            assert.ok(wall.count > 0);
            assert.equal(wall.leaks, 0, id + ' fence');
        }
        if (key !== 'alley') assert.ok(results.count > 0, id + ' canopy fixture');
        assert.equal(results.mismatch, 0, id + ' canopy');
    }
    assert.deepEqual(errors, []);
} finally {
    await browser.close();
}
