import test from 'node:test';
import {checkDelivery} from './v69-delivery.mjs';
test('cut entry and changed drawing dependencies use versioned reachable module identities',()=>{
  checkDelivery(['distillToolsView','drawDistillTools','manualCompletedRuns','drawCutBar','glassColor2'],['#scene-canvas','#scene-controls button.scene-hit']);
});
