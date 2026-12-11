import assert from 'node:assert/strict';

// Expose only the production input gate in the isolated test response.
// A previous save can still be displayed as saved while a new one is pending.
export function observeInputReadiness(bundle) {
  const readiness = '!versionedStorage.pending && !lifecycleChecking && !lifecycleParked';
  assert.equal(bundle.split(`if (${readiness}) return;`).length, 2, 'formal input gate');
  const marker = 'if (placementEnabled) document.body.dataset.placement = "1";';
  assert.equal(bundle.split(marker).length, 2, 'input readiness probe location');
  return bundle.replace(marker, `window.qaInputReady = () => ${readiness};\n${marker}`);
}

export async function enterSalesRoom(page) {
  await page.waitForFunction(() => {
    const scene = document.querySelector('#scene-root');
    const button = document.querySelector('#room-nav [data-room="sales"][data-scene-visible="true"]');
    if (!window.qaInputReady?.() || !scene || scene.inert || document.querySelector('dialog[open]') ||
        !document.getElementById('storage-notice').hidden || !document.getElementById('recovery').hidden ||
        document.documentElement.dataset.fontState !== 'ready' || document.body.dataset.room !== scene.dataset.room ||
        !button?.isConnected || button.disabled || button.getBoundingClientRect().width === 0) return false;
    // Check and activate in one browser task so a save cannot start between them.
    button.click();
    return true;
  });
  await page.waitForFunction(() => document.body.dataset.room === 'sales' &&
    document.querySelector('#scene-root').dataset.room === 'sales');
}
