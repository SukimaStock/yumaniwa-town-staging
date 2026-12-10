import {once} from 'node:events';
import {readFile} from 'node:fs/promises';
import {extname, join, resolve, sep} from 'node:path';

const mimeTypes = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.css': 'text/css',
  '.ttf': 'font/ttf',
};

export async function serveComponentFile(root, pathname, response) {
  const decoded = decodeURIComponent(pathname);
  const absolute = resolve(root, '.' + decoded);
  const filename = decoded.endsWith('/') ? join(absolute, 'index.html') : absolute;
  if (!filename.startsWith(root + sep)) throw new Error('Path outside test root');
  const bytes = await readFile(filename);
  response.setHeader('Content-Type', mimeTypes[extname(filename)] ?? 'application/octet-stream');
  response.end(bytes);
}

export async function withComponentBrowser(test, server, check) {
  let browser, browserClose, serverClose;
  let phase = 'starting the loopback server';
  let closing = false;

  function closeBrowser() {
    closing = true;
    if (browser) browserClose ??= browser.close();
    return browserClose;
  }

  function closeServer() {
    if (!serverClose && server?.listening) {
      serverClose = new Promise((resolve, reject) => {
        server.close(error => error ? reject(error) : resolve());
        server.closeAllConnections();
      });
    }
    return serverClose;
  }

  function abort() {
    closeBrowser()?.catch(error => test.diagnostic('Browser shutdown: ' + error.message));
    closeServer()?.catch(error => test.diagnostic('Server shutdown: ' + error.message));
  }

  test.signal.addEventListener('abort', abort, {once:true});
  try {
    if (server) {
      const listening = once(server, 'listening');
      server.listen(0, '127.0.0.1');
      await listening;
    }
    test.signal.throwIfAborted();
    phase = 'launching Chromium';
    const {chromium} = await import(process.env.AMBER_BROWSER_MODULE);
    browser = await chromium.launch({
      executablePath: process.env.AMBER_BROWSER_EXECUTABLE,
      headless: true,
      // Repeated isolated contexts require separate renderer processes.
      args: ['--no-sandbox', '--disable-dev-shm-usage', '--no-zygote', '--disable-gpu'],
    });
    const version = browser.version();
    browser.on('disconnected', () => {
      if (!closing) test.diagnostic(`Chromium ${version} disconnected while ${phase}. Set DEBUG=pw:browser for process logs.`);
    });
    test.signal.throwIfAborted();

    const origin = server ? 'http://127.0.0.1:' + server.address().port : null;
    await check(origin, async (label, options, verify) => {
      phase = 'opening context for ' + label;
      const context = await browser.newContext(options);
      const errors = [];
      try {
        phase = 'opening page for ' + label;
        const page = await context.newPage();
        page.on('pageerror', error => errors.push(error.message));
        page.on('crash', () => test.diagnostic('Chromium page crashed: ' + label));
        phase = 'checking ' + label;
        await verify(page, errors);
      } catch (error) {
        if (errors.length) test.diagnostic('Page errors: ' + errors.join(' | '));
        throw error;
      } finally {
        await context.close();
      }
    });
  } catch (error) {
    test.diagnostic(`Browser check stopped while ${phase}. Set DEBUG=pw:browser for process logs.`);
    throw error;
  } finally {
    test.signal.removeEventListener('abort', abort);
    try {
      await closeBrowser();
    } finally {
      await closeServer();
    }
  }
}
