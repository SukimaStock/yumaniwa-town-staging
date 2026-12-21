// Translate the town and expose its current locale to bilingual works at startup.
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
        if (root.id === 'town-language' || root.id === 'debug-info' || root.id === 'interaction-hint' || root.id === 'field-note' || root.id === 'response') return;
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

    // Back/Forward can restore an older explicit link in this same document.
    // Keep the current choice without turning a temporary link into a preference.
    function syncLinkLanguage() {
        try {
            const url = new URL(location.href);
            if (url.searchParams.has('lang') && url.searchParams.get('lang') !== language) {
                url.searchParams.set('lang', language);
                history.replaceState(history.state, '', url);
            }
        } catch (_) { /* Embedded pages may restrict history. */ }
    }
    window.addEventListener('popstate', syncLinkLanguage);

    function selectLanguage(next) {
        language = next;
        try { localStorage.setItem(storageKey, language); } catch (_) { /* Use in memory */ }
        syncLinkLanguage();
        apply();
    }
    const style=document.createElement("style");
    style.textContent = `
#town-language{width:44px;height:44px;isolation:isolate;top:max(6px,env(safe-area-inset-top));left:max(6px,env(safe-area-inset-left))}
#town-language.expanded{width:100px}
#town-language:before{content:'';position:absolute;top:11px;left:4px;width:36px;height:22px;clip-path:polygon(2px 0,calc(100% - 2px) 0,calc(100% - 2px) 2px,100% 2px,100% calc(100% - 2px),calc(100% - 2px) calc(100% - 2px),calc(100% - 2px) 100%,2px 100%,2px calc(100% - 2px),0 calc(100% - 2px),0 2px,2px 2px);background:#132526bd;transition:width .23s ease,background .2s}
#town-language.expanded:before{width:92px;background:#132526fa}
#town-language button{position:absolute;inset:0 auto auto 0;width:44px;height:44px;background:none;border:none;color:inherit;display:grid;place-items:center;padding:0;transition:transform .23s ease,opacity .12s;opacity:0;pointer-events:none;touch-action:manipulation}
#town-language button.active,#town-language.expanded button{opacity:1;pointer-events:auto}
#town-language.expanded button:not(.active){transform:translateX(56px)}
#town-language.expanded:after{content:'';position:absolute;left:49px;top:16px;height:12px;width:2px;background:#688075}
#town-language button svg{width:16.5px;height:13.5px;opacity:.88;translate:0 1px}
#town-language.expanded button svg{width:22px;height:18px;opacity:1}
#town-language:not(.expanded) rect{display:none}
#town-language button:focus-visible{outline:2px solid wheat}
@media(prefers-reduced-motion:reduce){#town-language button,#town-language:before{transition:none}}
`;
    document.head.append(style);
    const picker=document.createElement('div');
    picker.id='town-language';
    button.removeAttribute('id');
    button.replaceWith(picker);
    picker.setAttribute('role','group');
    const keys=['ja','en'];
    const choices=keys.map(key=>{
        const b=document.createElement('button');
        b.type='button';b.dataset.key=key;b.lang=key;
        const svg=button.querySelector('svg').cloneNode(false);
        svg.setAttribute('viewBox','0 0 11 9');
        svg.setAttribute('width',22);svg.setAttribute('height',18);
        const glyph=button.querySelector('[data-lang='+key+']').cloneNode(true);
        glyph.removeAttribute('transform');svg.append(glyph);b.append(svg);picker.append(b);
        b.onclick=e=>{e.stopPropagation();if(!expanded){toggle(true);return}
          selectLanguage(key);toggle(false);if(!e.detail)b.focus();else b.blur()};
        return b
    });
    let expanded=false;
    function toggle(open){
        picker.setAttribute('aria-label',language==='en'?'Language':'言語');
        expanded=open;picker.classList.toggle('expanded',open);
        choices.forEach((b,i)=>{
            const current=keys[i]===language;
            b.classList.toggle('active',current);
            b.tabIndex=open||current?0:-1;
            b.setAttribute('aria-hidden',String(!open&&!current));
            b.setAttribute('aria-label',open?(i?'English':'日本語'):(i?'Choose language':'言語を選ぶ'));
            b.setAttribute('aria-expanded',String(open));
            b.setAttribute('aria-pressed',String(current));
        });
    }
    toggle(false);
    picker.addEventListener('keydown', e => {
        if (/^(Arrow(Up|Down|Right|Left)|[wasd])$/i.test(e.key)) {
            toggle(false);
            e.target.blur();
            return;
        }
        e.stopPropagation();
        if (e.repeat && (e.key === 'Enter' || e.key === ' ')) e.preventDefault();
        if (e.key === 'Escape') {
            toggle(false);
            picker.querySelector('.active').focus();
        }
    });
    document.addEventListener('pointerdown',e=>{if(expanded&&!picker.contains(e.target))toggle(false)},true);
    picker.addEventListener('focusout',e=>{if(e.relatedTarget&&!picker.contains(e.relatedTarget))toggle(false)});

    window.TownLanguage = Object.freeze({ text, render, current: () => language, missing: () => Array.from(missing) });
    apply();
})();
