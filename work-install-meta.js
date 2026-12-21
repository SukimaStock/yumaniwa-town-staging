// Defer until data/works.js has registered the town catalogue. Only manage our own links.
(function () {
    'use strict';
    const params = new URLSearchParams(window.location.search);
    const id = String(params.get('work') || params.get('spot') || '').trim();
    const app = document.querySelector?.('meta[name="apple-mobile-web-app-title"]');
    const owned = [];
    let current;
    function link(rel, href) {
        const el = document.createElement('link');
        el.rel = rel;
        el.href = href;
        document.head.appendChild(el);
        owned.push(el);
    }
    function show(work) {
        const key = work?.id || '';
        const english = document.documentElement?.lang === 'en';
        const town = english ? 'Yumaniwa Town' : '湯間庭町';
        if (app) app.content = work?.title || town;
        const district = !key && window.currentScene !== 'station_plaza' && window.activeTownSceneDef?.title;
        const prefix = work?.title || (district && (window.TownLanguage?.text(district) || district));
        document.title = prefix ? prefix + (english ? ' | ' : '｜') + town : town + (english ? ' | ' : '｜') + 'SukimaStock';
        if (current === key) return;
        current = key;
        while (owned.length) owned.pop().remove();
        if (!key) {
            link('apple-touch-icon', './apple-touch-icon.png');
            link('manifest', './manifest.webmanifest');
            return;
        }
        const rev = key === 'steamclock' ? '?v=20261003-steamclock-icon' : '';
        link('apple-touch-icon', './assets/works/' + key + '/icon.png' + rev);
        link('manifest', './w/' + key + '/manifest.webmanifest');
    }
    window.TownInstall = Object.freeze({show});
    const initial = window.TownRoutes ? window.TownRoutes.lookup(id)
        : (/^[a-z0-9-]+$/.test(id) ? {id} : null);
    show(initial);
})();
