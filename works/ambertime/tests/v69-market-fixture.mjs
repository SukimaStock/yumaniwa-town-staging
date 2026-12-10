import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const origin = 'https://sukimastock.github.io';
const scope = '/yumaniwa-town-staging/';
export const marketUrl = origin + scope + 'works/ambertime/?debug=1';
export const marketKey = 'sukimastock.local-ambertime.main.v69';

// Keep the staging debug checks intact. Only serve this checkout, never real saves.
export async function routeMarket(page) {
  await page.route('**/*', async route => {
    const requested = new URL(route.request().url());
    if (requested.origin !== origin || !requested.pathname.startsWith(scope)) return route.abort();
    const name = requested.pathname.slice(scope.length);
    if (name === 'works/ambertime/__seed__') return route.fulfill({contentType:'text/html; charset=utf-8',body:'<meta charset="utf-8">'});
    const file = path.resolve(root, name, name.endsWith('/') ? 'index.html' : '');
    if (!file.startsWith(root)) return route.abort();
    try {
      const script = ['.js','.mjs'].includes(path.extname(file));
      await route.fulfill({path:file, ...(script ? {contentType:'application/javascript; charset=utf-8'} : {})});
    }
    catch { await route.fulfill({status:404, body:''}); }
  });
}
