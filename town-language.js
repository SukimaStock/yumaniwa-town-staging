// Localize town presentation only. Scene IDs, editor data and iframe documents stay intact.
(function () {
    'use strict';
    const button = document.getElementById('town-language');
    const dictionary = window.YUMANIWA_EN;
    if (!button || !dictionary) return;

    const storageKey = 'yumaniwa:language:' + location.pathname.replace(/index\.html$/, '');
    const isLanguage = value => value === 'ja' || value === 'en';
    const override = new URLSearchParams(location.search).get('lang');
    let saved;
    try { saved = localStorage.getItem(storageKey); } catch (_) { /* Private browsing */ }
    let language = isLanguage(override) ? override : isLanguage(saved) ? saved :
        /^ja(?:-|$)/i.test(navigator.language || 'ja') ? 'ja' : 'en';

    const originalTitle = document.title;
    const missing = new Set();
    const originals = new WeakMap();
    const japanese = /[ぁ-んァ-ヺー一-龯々？]/u;

    function line(value) {
        const key = value.trim().normalize('NFC');
        if (Object.hasOwn(dictionary, key)) return dictionary[key];
        if (!japanese.test(key)) return value;
        // Only these town templates contain variable text. Preserve article titles verbatim.
        let m;
        if ((m = key.match(/^(.+)を(?:湯間庭新報で読む|noteで開く)$/))) return 'Read in Japanese: ' + m[1];
        if ((m = key.match(/^(.+) の紹介$/))) return 'Japanese article: ' + m[1];
        if ((m = key.match(/^(\d{4}\.\d{2}\.\d{2})　(.+)$/))) return m[1] + '  ' + line(m[2]);
        if ((m = key.match(/^(.+)へ戻る$/))) return 'Back to ' + line(m[1]);
        if ((m = key.match(/^(.+)へ移動しますか？$/))) return 'Go to ' + line(m[1]) + '?';
        if ((m = key.match(/^\(もう一度「(.+)」で開く\)$/))) return '(Press “' + line(m[1]) + '” again to open.)';
        if ((m = key.match(/^(.+)の画像$/))) return line(m[1]) + ' preview';
        missing.add(key);
        return value;
    }

    function text(source) {
        if (!source) return source;
        // Older town signs store kana and their voicing marks separately.
        // Misaki has the precomposed glyphs, but no combining dakuten.
        if (language !== 'en') return /[\u3099\u309a]/u.test(source) ? source.normalize('NFC') : source;
        return source.split('\n').map(line).join('\n');
    }

    // Remember the original per node, so switching back never needs a reverse dictionary
    // or a second call to a random dialogue / newspaper selection function.
    function update(node, field, current, write) {
        const fields = originals.get(node);
        const last = fields?.[field];
        const source = last && current === last.output ? last.source : current;
        // The narrow frame has room for “Back”. Its button names the full destination.
        const output = language === 'en' && node.parentElement?.id === 'work-player-return-label'
            ? 'Back' : text(source);
        if (output !== current) write(output);
        if (source !== output) {
            const record = fields || Object.create(null);
            record[field] = { source, output };
            if (!fields) originals.set(node, record);
        } else if (last) {
            delete fields[field];
        }
    }

    function render(root) {
        if (!root) return;
        if (root.nodeType === Node.TEXT_NODE) {
            if (root.data.trim()) update(root, 'text', root.data, value => { root.data = value; });
            return;
        }
        if (root.nodeType !== Node.ELEMENT_NODE) return;
        if (root === button || root.id === 'debug-info' || root.id === 'interaction-hint' || root.id === 'field-note' || root.id === 'response') return;
        if (root.matches('.shinpo-archive-headline,.note-rack-fallback-title')) {
            root.lang = 'ja';
            return;
        }
        for (const name of ['aria-label', 'alt', 'title']) {
            if (!root.hasAttribute(name)) continue;
            if (name === 'title' && root.id === 'work-player-frame' && root.closest('[data-frame-mode="reader"]')) continue;
            update(root, name, root.getAttribute(name), value => root.setAttribute(name, value));
        }
        for (const child of root.childNodes) render(child);
    }

    function apply() {
        document.documentElement.lang = language;
        document.title = language === 'en' ? 'Yumaniwa Town | Browser games and interactive art | SukimaStock' : originalTitle;
        button.setAttribute('aria-label', language === 'en' ? '日本語に切り替え' : 'Switch to English');
        button.lang = language === 'en' ? 'ja' : 'en';
        button.hidden = false;
        document.querySelectorAll('.work-search-links, #town-screen, #work-player, #station-guide-map-layer, #town-loading-layer').forEach(render);
        for (const link of document.querySelectorAll('.work-search-links a')) {
            const path = link.getAttribute('href').replace(/^\.\/(en\/)?w\//, './w/');
            link.setAttribute('href', language === 'en' ? path.replace('./w/', './en/w/') : path);
        }
        const hint = document.getElementById('interaction-hint');
        hint.setAttribute('aria-label', text('近くを調べる'));
        window.updateInteractionHint?.();
        window.townPixel?.fitSpeech();
        window.TownInstall?.show(window.TownRoutes?.lookup(window.currentWorkId));
    }

    // The share bridge updates these notices asynchronously after the frame opens.
    document.addEventListener('DOMContentLoaded', () => {
        const message = document.getElementById('yumaniwa-share-message');
        if (message) new MutationObserver(() => render(message)).observe(message, { childList: true });
    });

    button.addEventListener('keydown', event => {
        if (event.key === 'Enter' || event.key === ' ') {
            event.stopPropagation();
            if (event.repeat) event.preventDefault();
        } else if (/^(Arrow(Up|Down|Right|Left)|[wasd])$/i.test(event.key)) {
            button.blur();
        }
    });
    button.addEventListener('click', event => {
        event.stopPropagation();
        if (event.detail) button.blur();
        language = language === 'en' ? 'ja' : 'en';
        try { localStorage.setItem(storageKey, language); } catch (_) { /* Use in memory */ }
        try {
            const url = new URL(location.href);
            if (url.searchParams.has('lang')) {
                url.searchParams.set('lang', language);
                history.replaceState(history.state, '', url);
            }
        } catch (_) { /* Embedded pages may restrict history. */ }
        apply();
    });

    window.TownLanguage = Object.freeze({ text, render, missing: () => Array.from(missing) });
    apply();
})();
