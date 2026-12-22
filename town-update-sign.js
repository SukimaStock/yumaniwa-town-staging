// ==========================================
// 湯間庭町 / 更新履歴の立て看板
// 既存の TOWN_UPDATES を駅前の小さな看板から読めるようにする。
// prop / trigger の存在・配置は data/station-plaza.js だけを正本とする。
// この補助scriptは destination / menu behavior だけを提供する。
// ==========================================
(function () {
    'use strict';

    var maps = window.TOWN_SCENE_MAPS;
    var station = maps && maps.station_plaza;
    if (!station) return;

    var TRIGGER_ID = 'town_update_history_sign';
    var PROP_ID = 'station_update_history_signboard';
    var DESTINATION_ID = 'town_update_history';
    var PAGE_SIZE = 3;
    var listScrollTop = 0;

    function formatDate(date) {
        return String(date || '').replace(/-/g, '.');
    }

    function getUpdateSource() {
        // Date-only notices start at midnight in Japan. Explicit bounds need a zone.
        // Only ship public copy. This display window does not conceal a draft.
        var now = Date.now();
        function instant(value) {
            if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?(Z|[+-]\d{2}:\d{2})$/.test(value)) return NaN;
            var day = Date.parse(value.slice(0, 10));
            if (!Number.isFinite(day) || new Date(day).toISOString().slice(0, 10) !== value.slice(0, 10)) return NaN;
            return Date.parse(value);
        }
        return (Array.isArray(window.TOWN_UPDATES) ? window.TOWN_UPDATES : []).filter(function(entry) {
            if (!entry || entry.draft || !/^\d{4}-\d{2}-\d{2}$/.test(entry.date)) return false;
            var day = instant(entry.date + 'T00:00:00+09:00');
            var start = entry.publishAt == null ? day : instant(entry.publishAt);
            var end = entry.expiresAt == null ? Infinity : instant(entry.expiresAt);
            return day <= now && start <= now && now < end;
        }).sort(function(a,b) { return b.date.localeCompare(a.date); });
    }

    function getPageCount() {
        return Math.max(1, Math.ceil(getUpdateSource().length / PAGE_SIZE));
    }

    function clampPageIndex(pageIndex) {
        var pageCount = getPageCount();
        var next = Number(pageIndex);
        if (!isFinite(next)) next = 0;
        next = Math.floor(next);
        return Math.max(0, Math.min(next, pageCount - 1));
    }

    function buildUpdateMenuItems(pageIndex) {
        var source = getUpdateSource();
        var page = clampPageIndex(pageIndex);
        var start = page * PAGE_SIZE;
        var end = Math.min(start + PAGE_SIZE, source.length);
        var items = [];

        for (var i = start; i < end; i++) {
            var entry = source[i] || {};
            items.push({
                label: '<time>' + formatDate(entry.date) + '</time>' + (entry.title || '更新'),
                kind: 'message',
                text: entry.body || '記録だけが残っています。'
            });
        }

        if (source.length === 0) {
            items.push({
                label: 'まだ記録はありません',
                kind: 'message',
                text: '町は、静かに次の準備をしています。'
            });
        }

        items.push({ label: '', kind: 'update-nav' });
        items.push({ label: '駅前へ戻る', kind: 'back' });
        return items;
    }

    function getMenuTitle(pageIndex) {
        return 'どの記録を読みますか?';
    }

    function applyUpdatePage(pageIndex, shouldRender) {
        var dest = window.DESTINATIONS && window.DESTINATIONS[DESTINATION_ID];
        if (!dest) return;
        var page = clampPageIndex(pageIndex);
        listScrollTop = 0;
        dest.updatePageIndex = page;
        dest.menuTitle = getMenuTitle(page);
        dest.items = buildUpdateMenuItems(page);
        if (shouldRender && typeof window.renderDestination === 'function') {
            window.destinationViewMode = 'menu';
            window.renderDestination();
        }
    }

    function ensurePaginationStyle() {
        if (document.getElementById('town-update-pagination-style')) return;
        var style = document.createElement('style');
        style.id = 'town-update-pagination-style';
        style.textContent = `
body[data-mode=C] #scene-container:has(> .town-records) {
     flex-direction:column; align-items:center; justify-content:center;
    gap:38px; padding: max(22px,env(safe-area-inset-top)) 8px max(8px,env(safe-area-inset-bottom));
}
html body[data-mode=C] #scene-container .town-records.rpg-window {
    position:relative; touch-action:pan-y; overflow:visible!important; border-image:none!important; box-sizing:border-box; flex:none; margin:0;
    width:min(75vw,292px); height:366px; max-height:calc(100% - 90px)!important;
    border:none; padding:14px 17px 4px; color:#392e2e;
    background:linear-gradient(135deg,transparent 50%,#cbc1ac 51%) bottom right/19px 19px no-repeat,#f1ecdc;
    box-shadow:0 0 0 3px #493535,0 0 0 9px #705044,0 0 0 12px #281f2c,3px 17px #14152652;
}
html body[data-mode=C] #scene-container .town-records .post {
    position:absolute; top:-15px; bottom:-47px; left:-13px; width:11px; background:#68493e;
    box-shadow:inset 3px 3px #98715b,inset -3px -6px #49313a,0 0 0 3px #271e29; transform:skew(-1deg);
}
html body[data-mode=C] #scene-container .town-records .post:last-child {left:auto;right:-13px;transform:skew(1deg)}
html body[data-mode=C] #scene-container .town-records :is(.rpg-menu-title,.rpg-subtitle,.town-page-dots),
html body[data-mode=C] #scene-container .town-records button::before {display:none!important}
html body[data-mode=C] #scene-container .town-records .rpg-window-header {
    display:block; padding:0; margin:0; border:none; min-height:36px;
    background:linear-gradient(#664d43,#664d43) left top/6px 6px no-repeat,linear-gradient(#664d43,#664d43) right top/6px 6px no-repeat;
}
html body[data-mode=C] #scene-container .town-records :is(.rpg-title,.rpg-description,button.rpg-menu-item) {
    font:400 16px/1.48 TownMisaki,monospace; color:#392e2e; text-shadow:none;
    background:none; border:none; box-shadow:none; letter-spacing:0; white-space:pre-line;
    padding:6px; margin:0; text-align:center; width:auto; height:auto; overflow-wrap:anywhere;
}
html body[data-mode=C] #scene-container .town-records .rpg-description {text-align:left;line-height:1.8}
html body[data-mode=C] #scene-container .town-records .rpg-menu-list {margin:0!important;padding:0;gap:0}
html body[data-mode=C] #scene-container .town-records .town-update-entries {
    background:linear-gradient(#b6a38840 0 0) 0 0/13px 24px no-repeat,linear-gradient(#b6a3883a 0 0) 13px 4px/5px 14px no-repeat;
}
html body[data-mode=C] #scene-container .town-records .town-update-entries button.rpg-menu-item {
    display:block; text-align:left; padding:12px 4px 12px 8px; text-wrap:balance;
}
html body[data-mode=C] #scene-container .town-records .town-update-entries button:not(:last-child){border-bottom:1px solid #a99b8055}
html body[data-mode=C] #scene-container .town-records time {display:block;font:13px TownMisaki,monospace;color:#816451;margin-bottom:5px}
html body[data-mode=C] #scene-container .town-records .town-update-nav-row {display:flex;justify-content:space-between;align-items:center}
html body[data-mode=C] #scene-container .town-records button.town-update-nav-arrow {font-size:14px;min-height:44px;color:#695345}
html body[data-mode=C] #scene-container .town-records button:focus-visible {outline:2px solid #795335;outline-offset:-2px}
body[data-mode=C] #scene-container .town-records ~ button.town-exit {
    position:static; transform:none; background:none; border:none; color:#fff2ce; text-shadow:2px 2px #171524,0 0 5px #171524;
}
@media(max-height:450px){
    body[data-mode=C] #scene-container:has(> .town-records){gap:8px}
    #scene-container .town-records.rpg-window{max-height:calc(100% - 58px)!important;padding-top:6px}
    #scene-container .town-records .post{bottom:-23px}
}
`;
        document.head.appendChild(style);
    }

    function buildArrowButton(direction, targetPage) {
        var button = document.createElement('button');
        button.type = 'button';
        button.className = 'rpg-menu-item town-update-nav-arrow';
        var en = document.documentElement.lang === 'en';
        button.textContent = direction === 'prev' ? (en ? '◀ Newer' : '◀ 新しい方へ') :
            (en ? 'Older ▶' : '古い方へ ▶');
        button.setAttribute('aria-label', direction === 'prev' ? '前のページ' : '次のページ');
        window.TownLanguage?.render(button);
        button.addEventListener('click', function () {
            applyUpdatePage(targetPage, true);
        });
        return button;
    }

    function decorateUpdateHistoryMenu() {
        var sceneContainer = document.getElementById('scene-container');
        if (!sceneContainer) return;
        var isUpdateHistory =
            window.currentDestinationId === DESTINATION_ID &&
            window.destinationViewMode === 'menu';
        sceneContainer.classList.toggle('town-update-history', isUpdateHistory);
        if (!isUpdateHistory) return;

        var dest = window.DESTINATIONS && window.DESTINATIONS[DESTINATION_ID];
        var list = sceneContainer.querySelector('.rpg-menu-list');
        if (!list || !dest || list.querySelector('.town-update-nav-row')) return;

        var buttons = list.querySelectorAll(':scope > .rpg-menu-item');
        var navPlaceholder = null;
        for (var i = 0; i < buttons.length; i++) {
            if ((buttons[i].textContent || '').trim() === '') {
                navPlaceholder = buttons[i];
                break;
            }
        }
        if (!navPlaceholder) return;

        var page = clampPageIndex(dest.updatePageIndex || 0);
        var pageCount = getPageCount();
        var row = document.createElement('div');
        row.className = 'town-update-nav-row';

        if (page > 0) row.appendChild(buildArrowButton('prev', page - 1));
        else {
            var prevSpacer = document.createElement('div');
            prevSpacer.className = 'town-update-nav-spacer';
            row.appendChild(prevSpacer);
        }

        var pageLabel = document.createElement('div');
        pageLabel.className = 'town-update-nav-page';
        pageLabel.textContent = (page + 1) + ' / ' + pageCount;
        pageLabel.classList.add('town-spoken');
        row.appendChild(pageLabel);
        if (page < pageCount - 1) row.appendChild(buildArrowButton('next', page + 1));
        else {
            var nextSpacer = document.createElement('div');
            nextSpacer.className = 'town-update-nav-spacer';
            row.appendChild(nextSpacer);
        }
        // Scroll only the records. Paging and returning stay outside this area.
        var entries = document.createElement('div');
        entries.className = 'town-update-entries';
        while (list.firstElementChild !== navPlaceholder) entries.appendChild(list.firstElementChild);
        list.insertBefore(entries, navPlaceholder);
        navPlaceholder.replaceWith(row);
        entries.scrollTop = listScrollTop;
    }

    if (window.DESTINATIONS) {
        window.DESTINATIONS[DESTINATION_ID] = {
            id: DESTINATION_ID,
            title: '町の更新記録',
            subtitle: 'Town Updates',
            description: '駅前の小さな立て看板。町で起きたことが、新しい順に書き足されている。',
            flavor: '紙の端に、少しだけ雨染みが残っている。',
            menuTitle: getMenuTitle(0),
            returnScene: 'station_plaza',
            returnLabel: '駅前広場',
            updatePageIndex: 0,
            items: buildUpdateMenuItems(0)
        };
    }

    var originalOpenDestination = window.openDestination;
    if (typeof originalOpenDestination === 'function') {
        window.openDestination = function (destId) {
            if (destId === DESTINATION_ID) applyUpdatePage(0, false);
            return originalOpenDestination.apply(this, arguments);
        };
    }

    var originalRenderDestination = window.renderDestination;
    function bindPaperSwipe(board) {
        if (board.dataset.swipeBound) return;
        board.dataset.swipeBound = "true";
        var start;
        board.addEventListener('touchstart', function (event) {
            start = event.touches.length === 1 ? event.touches[0] : null;
        }, {passive:true});
        board.addEventListener('touchend', function (event) {
            if (!start || event.touches.length) return;
            var end = event.changedTouches[0];
            var dx = end.clientX - start.clientX;
            if (Math.abs(dx) < 44 || Math.abs(dx) < 1.4 * Math.abs(end.clientY - start.clientY)) return;
            if (event.cancelable) event.preventDefault();
            var dest = window.DESTINATIONS[DESTINATION_ID];
            var step = dx < 0 ? 1 : -1;
            var page = dest.updatePageIndex;
            if (window.destinationViewMode === 'menu') {
                if (page + step === clampPageIndex(page + step)) applyUpdatePage(page + step, true);
            } else if (window.destinationViewMode === 'message') {
                var index = dest.items.findIndex(function (item) {
                    return item.label === window.currentDestinationMessageTitle;
                });
                var target = page * PAGE_SIZE + index + step;
                if (index < 0 || target < 0 || target >= getUpdateSource().length) return;
                if (Math.floor(target / PAGE_SIZE) !== page) applyUpdatePage(Math.floor(target / PAGE_SIZE), false);
                window.handleDestinationMenuItem(DESTINATION_ID, target % PAGE_SIZE);
            }
        }, {passive:false});
    }

    if (typeof originalRenderDestination === 'function') {
        window.renderDestination = function () {
            var scene = document.getElementById('scene-container');
            var isUpdateSign = window.currentDestinationId === DESTINATION_ID;
            if (scene && isUpdateSign && window.destinationViewMode === 'message' &&
                scene.classList.contains('town-update-history')) {
                var entries = scene.querySelector('.town-update-entries');
                if (entries) listScrollTop = entries.scrollTop;
            }

            var result = originalRenderDestination.apply(this, arguments);
            decorateUpdateHistoryMenu();
            var board = scene && scene.querySelector('.town-records');
            if (board && !board.querySelector('.post')) {
                var en = document.documentElement.lang === 'en';
                var post = document.createElement('span');
                post.className = 'post';
                board.append(post, post.cloneNode());
                bindPaperSwipe(board);
                var title = board.querySelector(':scope > .rpg-window-header .rpg-title');
                if (title) title.textContent = en ? 'Town notices' : '町のおしらせ';
                var exit = scene.querySelector('.town-exit');
                if (exit) exit.textContent = en ? '← Station' : '← 駅前へ';
                if (!en) board.querySelectorAll('time').forEach(function (date) {
                    var text = date.nextSibling;
                    if (!text || text.nodeType !== Node.TEXT_NODE) return;
                    text.data = text.data.replace('観光協会をリニューアル', '観光協会が新しくなりました')
                        .replace('灯串横丁に『ODEN』を設置', '灯串横丁に\nおでん屋が開店しました')
                        .replace(/レジャーセンターに『(.+)』を設置/, 'レジャーセンターに\n『$1』が仲間入り');
                });
            }
            if (scene && isUpdateSign) {
                scene.scrollTop = 0;
            }
            return result;
        };
    }

    ensurePaginationStyle();

    // Placement is intentionally not created or repaired here.
    // If the canonical prop/trigger is removed from station-plaza.js,
    // it must remain removed after reload.
})();
