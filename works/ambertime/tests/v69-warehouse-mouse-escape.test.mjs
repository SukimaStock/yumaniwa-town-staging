import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const source = readFileSync(new URL("../v69/game.js", import.meta.url), "utf8");
const start = source.indexOf("function createWarehouseMouseMotion(");
const end = source.indexOf("var CanvasScene = class", start);
assert.ok(start >= 0 && end > start);
const { createWarehouseMouseMotion, sampleWarehouseMouse, warehouseMouseHit, startWarehouseMouseEscape, sampleWarehouseMouseEscape } =
  Function(source.slice(start, end) + "; return { createWarehouseMouseMotion, sampleWarehouseMouse, warehouseMouseHit, startWarehouseMouseEscape, sampleWarehouseMouseEscape };")();

test("six-dot mouse reacts only on its visible shelf and returns after a bounded cooldown", () => {
  const shelf = { x: 0, w: 360, rails: [174, 318] };
  for (let seed = 1; seed <= 100; seed++) {
    const motion = createWarehouseMouseMotion(seed);
    let mouse;
    for (let t = 0; t < 90000; t += 20) {
      mouse = sampleWarehouseMouse(t, shelf, motion);
      if (mouse.visible && mouse.x > 10 && mouse.x < 105) break;
    }
    const tap = { x: mouse.x * 3, y: mouse.y * 3 };
    assert.ok(warehouseMouseHit(mouse, tap));
    assert.equal(warehouseMouseHit({ ...mouse, visible: false }, tap), false);
    assert.equal(warehouseMouseHit({ ...mouse, x: mouse.clipLeft - 10 }, { x: mouse.clipLeft * 3, y: tap.y }), false);

    startWarehouseMouseEscape(motion, mouse, 1000);
    const escape = motion.escape;
    startWarehouseMouseEscape(motion, mouse, 1010);
    assert.equal(motion.escape, escape);
    assert.equal(sampleWarehouseMouseEscape(escape, 1150).y, mouse.y - 4);
    assert.equal(sampleWarehouseMouseEscape(escape, 1229).pose, "startled");
    assert.equal(sampleWarehouseMouseEscape(escape, 1280).pose, "land");
    assert.equal(sampleWarehouseMouseEscape(escape, 1300).pose, "flee");
    assert.equal(sampleWarehouseMouseEscape(escape, escape.end).visible, false);
    assert.ok(escape.returnAt - escape.end >= 20000 && escape.returnAt - escape.end <= 40000);
    for (let now = 1000; now < escape.returnAt;) {
      const frame = sampleWarehouseMouseEscape(escape, now);
      assert.ok(Number.isFinite(frame.nextMs) && frame.nextMs > 0);
      now += frame.nextMs;
    }
  }
});
