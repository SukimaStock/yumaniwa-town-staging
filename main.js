// ==========================================
// 湯間庭町 / 本体エンジン
// 歩行・入力・描画・画面遷移を担当します。
// 日々の更新では原則として data/ 以下だけを編集してください。
// ==========================================

// ==========================================
// 2. 状態管理・初期化
// ==========================================
var canvas, ctx;
var bgImage = null;
var bgLoaded = false;
var bgError = false;

function townLoadTraceMark(name, meta, once) {
    var trace = window.YUMANIWA_LOAD_TRACE;
    if (!trace || !trace.enabled) return;
    if (once && typeof trace.markOnce === 'function') {
        trace.markOnce(name, meta);
        return;
    }
    if (typeof trace.mark === 'function') trace.mark(name, meta);
}

function townLoadTraceImageStart(kind, src) {
    var trace = window.YUMANIWA_LOAD_TRACE;
    if (trace && trace.enabled && typeof trace.imageStart === 'function') {
        trace.imageStart(kind, src);
    }
}

function townLoadTraceImageDone(kind, src, status) {
    var trace = window.YUMANIWA_LOAD_TRACE;
    if (trace && trace.enabled && typeof trace.imageDone === 'function') {
        trace.imageDone(kind, src, status);
    }
}

// スプライト番号: 1=下, 2=左, 3=上, 4=右
// 当たり判定は従来どおり player の 16×16 のまま使う。
var PLAYER_SPRITE_PATHS = {
    stand: {
        down: 'assets/stand-1.png',
        left: 'assets/stand-2.png',
        up: 'assets/stand-3.png',
        right: 'assets/stand-4.png'
    },
    walk: {
        down: 'assets/walk-1.png',
        left: 'assets/walk-2.png',
        up: 'assets/walk-3.png',
        right: 'assets/walk-4.png'
    }
};

var playerSprites = {
    stand: { down: null, left: null, up: null, right: null },
    walk: { down: null, left: null, up: null, right: null }
};

// スプライト画像の本来の縦横比を保ったまま描く。
// height を上げると、町の中での人物の存在感も上がる。
var PLAYER_SPRITE_DRAW = { height: 32 };

// 実際に何px歩いたら、stand / walk を切り替えるか。
// さらにゆっくり見せるため、1.5タイルぶん（24px）で切り替える。
var PLAYER_WALK_STEP_PX = 24;


var currentScene = 'station_plaza';

// Player coordinates are inert until a validated canonical scene is applied.
var player = {
    x: 0,
    y: 0,
    w: 16,
    h: 16,
    speed: 2,
    dir: 'down',
    isMoving: false,
    walkDistance: 0,
    walkFrame: 0,
    walkWasMoving: false
};
var isMessageOpen = false;
var pendingWarp = null;

// developer-access.js opts in on Staging or an explicit local preview.
var DEV_MODE_ENABLED = false;
var debugMode = false;
var keys = {};
var dpad = { up: false, down: false, left: false, right: false };

var isEditMode = false;
var editTarget = 'passableRects';
var editStep = 0;
var editStartX = 0;
var editStartY = 0;
var currentHoverTile = null;
var editingTriggerIndex = -1;

// 開発モード / 保存状態・アコーディオン
// editorHasUnsavedChanges = 現在のページ上に、正本へ未反映の変更がある。
// editorHasUncopiedChanges = その未反映変更のうち、最新状態をまだコピーしていない。
// コピーは正本反映ではないため、前者はコピー成功では解除しない。
Object.defineProperty(window, 'editorHasUnsavedChanges', {
    get: function () { return window.YUMANIWA_EDITOR_SESSION.isDirty(); }
});
var editorHasUncopiedChanges = false;
var editorPanelCollapsed = false;

// 開発モード / マップパーツ編集
var editingPartIndex = -1;
var partEditorMode = 'select'; // select | add
var partDragState = null;
var partEditorRatioLock = true;

// パーツ由来の当たり判定と、マップ固定の当たり判定を分離する。
// baseCollisionGrid は固定地形だけ、collisionGrid はパーツ分を重ねた実際の判定。
var baseCollisionGrid = [];

var collisionGrid = [];
var currentAreaId = null;
var areaTitleTimer = null;

var tapMarkerTimer = 0;
var tapMarkerPos = null;

var tapMarkerPos = null;

// 画面端タップで予約された出口方向。


//
// PC / モバイル共通の固定ゲーム画面。
// iPhone縦持ちに近い比率を基準にする。
// canvas内部は常にこのサイズで描画し、実画面には比率維持で拡大縮小して表示する。
var GAME_VIEW_W = 390;
var GAME_VIEW_H = 780;

// PCでは 390x780 固定。
// スマホでは横幅いっぱいの表示に合わせ、canvas内部の高さだけ可変にする。
// これにより、横に引き伸ばさずにスマホの横幅を使える。
var currentGameViewH = GAME_VIEW_H;
var MOBILE_FLUID_HEIGHT_MIN = 620;
var MOBILE_FLUID_HEIGHT_MAX = 860;

function isTownMobileFluidViewport() {
    var w = window.innerWidth || 0;
    var hasCoarsePointer = false;

    if (window.matchMedia) {
        hasCoarsePointer = window.matchMedia("(pointer: coarse)").matches;
    }

    var hasTouch = hasCoarsePointer || ((navigator.maxTouchPoints || 0) > 0);

    // iPhone / Android phone を主対象にする。
    // PCでブラウザ幅を狭めた時は、基本的には固定画面のまま扱う。
    return hasTouch && w > 0 && w <= 768;
}

function getCurrentGameViewH() {
    return currentGameViewH || GAME_VIEW_H;
}

function updateCurrentGameViewSizeFromScreen() {
    currentGameViewH = GAME_VIEW_H;

    if (!canvas || !isTownMobileFluidViewport()) {
        return;
    }

    var screen = document.getElementById("town-screen");
    if (!screen) return;

    var rect = screen.getBoundingClientRect();
    if (!rect || !rect.width || !rect.height) return;

    // 表示中の town-screen の比率を、canvas内部解像度へ反映する。
    // 横は 390 固定。高さだけ変えるので、絵は太らない。
    var nextH = Math.round(GAME_VIEW_W * (rect.height / rect.width));

    if (!isFinite(nextH) || nextH <= 0) {
        nextH = GAME_VIEW_H;
    }

    nextH = Math.max(MOBILE_FLUID_HEIGHT_MIN, Math.min(MOBILE_FLUID_HEIGHT_MAX, nextH));
    currentGameViewH = nextH;
}

// 現在の見え方の基準倍率。
// Pixel Snap 有効時は、最終的な物理画面上のドット境界を安定させるため、
// この値の近傍だけ微調整することがある。
var TOWN_DEFAULT_CAMERA_ZOOM = 2.5;
var TOWN_PHONE_CAMERA_ZOOM = 2.25;
var GAME_CAMERA_ZOOM = TOWN_DEFAULT_CAMERA_ZOOM;

function updateTownCameraZoomForViewport() {
    GAME_CAMERA_ZOOM = isTownMobileFluidViewport()
        ? TOWN_PHONE_CAMERA_ZOOM
        : TOWN_DEFAULT_CAMERA_ZOOM;
}

// Yumaniwa Pixel Snap v0.1
// Cleaner の「1 logical px = 1 world px」を、Town Engine の最終表示まで守る。
// 1) 可能なら 1 world px が整数個の物理画面pixelになるよう zoom を微調整。
// 2) camera origin を最終物理pixel gridへsnapし、歩行中のドット揺れを抑える。
// 比較用: URL に ?pixelSnap=0 を付けると無効化できる。
var YUMANIWA_PIXEL_SNAP_ENABLED = true;
var YUMANIWA_PIXEL_SNAP_MAX_ZOOM_CORRECTION = 0.08;

try {
    var yumaniwaPixelSnapParam = new URLSearchParams(window.location.search).get('pixelSnap');
    if (
        yumaniwaPixelSnapParam === '0' ||
        yumaniwaPixelSnapParam === 'off' ||
        yumaniwaPixelSnapParam === 'false'
    ) {
        YUMANIWA_PIXEL_SNAP_ENABLED = false;
    }
} catch (e) {
    // URLSearchParams が使えない環境でも通常描画は継続する。
}

function getTownPixelSnapSettings(baseZoom) {
    var settings = {
        enabled: false,
        integerScaleApplied: false,
        baseZoom: baseZoom,
        zoom: baseZoom,
        dpr: 1,
        displayPhysicalWidth: 0,
        physicalPixelsPerCanvasPx: 1,
        physicalPixelsPerWorld: baseZoom,
        zoomCorrection: 0
    };

    if (
        !YUMANIWA_PIXEL_SNAP_ENABLED ||
        !canvas ||
        !canvas.width ||
        !isFinite(baseZoom) ||
        baseZoom <= 0
    ) {
        return settings;
    }

    var rect = canvas.getBoundingClientRect();

    if (!rect || !rect.width) {
        return settings;
    }

    var dpr = window.devicePixelRatio || 1;
    if (!isFinite(dpr) || dpr <= 0) dpr = 1;

    // CSS px -> physical px の最終表示倍率。
    // width*dpr は実画面pixel数に寄せて整数化し、ブラウザの小数CSS幅で値が揺れにくくする。
    var displayPhysicalWidth = Math.max(1, Math.round(rect.width * dpr));
    var physicalPixelsPerCanvasPx = displayPhysicalWidth / canvas.width;
    var rawPhysicalPixelsPerWorld = baseZoom * physicalPixelsPerCanvasPx;

    settings.enabled = true;
    settings.dpr = dpr;
    settings.displayPhysicalWidth = displayPhysicalWidth;
    settings.physicalPixelsPerCanvasPx = physicalPixelsPerCanvasPx;
    settings.physicalPixelsPerWorld = rawPhysicalPixelsPerWorld;

    if (!isFinite(rawPhysicalPixelsPerWorld) || rawPhysicalPixelsPerWorld <= 0) {
        return settings;
    }

    // Keep a source dot on a whole number of display pixels in the native
    // map. The editor and the image fallback keep their original tolerance.
    var nativeMap = pixelDistrictReady(activeTownSceneDef?.id);
    var targetPhysicalPixelsPerWorld = Math.max(1, Math.round(rawPhysicalPixelsPerWorld));
    if (nativeMap) {
        settings.frame = rect;
        // At low resolutions rounding down can expose space beyond the map.
        targetPhysicalPixelsPerWorld = Math.max(targetPhysicalPixelsPerWorld,
            Math.ceil(rect.height * dpr / (MAP_HEIGHT * TILE_SIZE)));
    }
    var snappedZoom = targetPhysicalPixelsPerWorld / physicalPixelsPerCanvasPx;
    var zoomCorrection = Math.abs((snappedZoom / baseZoom) - 1);

    settings.zoomCorrection = zoomCorrection;

    if (
        isFinite(snappedZoom) &&
        snappedZoom > 0 &&
        (nativeMap || zoomCorrection <= YUMANIWA_PIXEL_SNAP_MAX_ZOOM_CORRECTION)
    ) {
        settings.zoom = snappedZoom;
        settings.physicalPixelsPerWorld = targetPhysicalPixelsPerWorld;
        settings.integerScaleApplied = true;
    }

    return settings;
}

function snapTownCameraCoordToPhysicalPixel(value, physicalPixelsPerWorld, minValue, maxValue) {
    if (
        !YUMANIWA_PIXEL_SNAP_ENABLED ||
        !isFinite(value) ||
        !isFinite(physicalPixelsPerWorld) ||
        physicalPixelsPerWorld <= 0
    ) {
        return value;
    }

    var snapped = Math.round(value * physicalPixelsPerWorld) / physicalPixelsPerWorld;

    if (isFinite(minValue) && snapped < minValue) {
        snapped = Math.ceil(minValue * physicalPixelsPerWorld) / physicalPixelsPerWorld;
    }

    if (isFinite(maxValue) && snapped > maxValue) {
        snapped = Math.floor(maxValue * physicalPixelsPerWorld) / physicalPixelsPerWorld;
    }

    if (isFinite(minValue) && snapped < minValue) snapped = minValue;
    if (isFinite(maxValue) && snapped > maxValue) snapped = maxValue;

    return snapped;
}

//
// PCではゲーム画面が大きくなりすぎないように最大表示倍率を制限する。
// スマホでは従来通り、画面幅・高さに合わせて自然にフィットさせる。
var GAME_DESKTOP_SCALE_BREAKPOINT_W = 700;
var GAME_DESKTOP_MAX_DISPLAY_SCALE = 1.22;

function getTownDisplayScale(rawScale, viewport) {
    var scale = rawScale;

    if (!isFinite(scale) || scale <= 0) {
        scale = 1;
    }

    // 横幅が広い画面だけ、拡大しすぎを止める。
    // 360px * 1.22 = 約439px。
    // PCでは少し見やすく、でも「ドン」と出すぎない大きさ。
    if (viewport && viewport.w >= GAME_DESKTOP_SCALE_BREAKPOINT_W) {
        scale = Math.min(scale, GAME_DESKTOP_MAX_DISPLAY_SCALE);
    }

    return scale;
}

//
// セリフ・メッセージ枠も、ブラウザ幅ではなく湯間庭町のゲーム画面幅に合わせる。
// PCでは少し小ぶりにして、「画面幅いっぱいのWeb UI」に見えないようにする。
var GAME_DIALOG_MOBILE_MARGIN_X = 14;
var GAME_DIALOG_DESKTOP_MARGIN_X = 24;
var GAME_DIALOG_DESKTOP_MAX_W = 390;
var GAME_DIALOG_BOTTOM_GAP = 18;

//
// 駅前案内図は、PCではスマホ幅そのものまでは絞らず、
// ただし 96vw / 1040px のように巨大化しないサイズに抑える。
var STATION_GUIDE_MAP_DESKTOP_MAX_W = 610;
var STATION_GUIDE_MAP_DESKTOP_SCALE_FROM_GAME = 1.38;
var STATION_GUIDE_MAP_MOBILE_MARGIN_X = 10;
var STATION_GUIDE_MAP_DESKTOP_MARGIN_X = 28;
var STATION_GUIDE_MAP_VERTICAL_MARGIN = 22;


var TOWN_DIALOG_SELECTOR = [
    "#message-window",
    "#dialogueBox",
    "#dialogBox",
    "#dialoguePanel",
    "#dialogPanel",
    "#messageBox",
    "#messagePanel",
    "#messageWindow",
    "#talkBox",
    "#talkPanel",
    "#speechBox",
    "#speechPanel",
    "#textBox",
    "#infoBox",
    "#noticeBox",
    "#dialogue",
    ".dialogue-box",
    ".dialog-box",
    ".dialogue-panel",
    ".dialog-panel",
    ".message-box",
    ".message-panel",
    ".message-window",
    ".talk-box",
    ".talk-panel",
    ".speech-box",
    ".speech-panel",
    ".text-box",
    ".info-box",
    ".notice-box",
    ".speech-bubble"
].join(",");


function ensureTownDialogFrameStyle() {
    // レイアウトは style.css の #town-screen / #message-window で管理する。
    // 以前の動的 style 注入は、CSS 管理と競合するため無効化。
}



function updateTownDialogFrameVars(vp, displayLeft, displayTop, displayW, displayH, scale) {
    // セリフ枠は #town-screen 内の absolute 配置に統一。
    // ここでは何もしない。
}


function updateStationGuideMapFrameVars(vp, displayLeft, displayTop, displayW, displayH, scale) {
    // 駅前案内図のサイズは style.css の .station-guide-map-window で管理する。
    // ここでは何もしない。
}





function getTownViewport() {
    var vv = window.visualViewport;

    if (vv) {
        return {
            w: vv.width,
            h: vv.height,
            offsetLeft: vv.offsetLeft || 0,
            offsetTop: vv.offsetTop || 0
        };
    }

    return {
        w: window.innerWidth,
        h: window.innerHeight,
        offsetLeft: 0,
        offsetTop: 0
    };
}

function applyTownPageFrameStyle() {
    // body / #game-container / #town-screen の見た目は style.css に集約。
    // JS から body や canvas の表示サイズを直接変更しない。
}


function applyCanvasDisplaySize() {
    if (!canvas) return;

    // canvas の内部解像度は resizeCanvas() で設定する。
    // PCは390x780固定、スマホは横幅優先で高さだけ可変。
    // 表示サイズ・中央配置・PC上限幅は style.css の #town-screen に任せる。
    canvas.style.removeProperty("position");
    canvas.style.removeProperty("left");
    canvas.style.removeProperty("top");
    canvas.style.removeProperty("width");
    canvas.style.removeProperty("height");
    canvas.style.removeProperty("box-shadow");

    canvas.style.imageRendering = "pixelated";
    canvas.style.touchAction = "none";
    canvas.style.webkitTouchCallout = "none";
    canvas.style.webkitUserSelect = "none";
    canvas.style.userSelect = "none";
}





function getCanvasPointerPoint(e) {
    if (!canvas) return null;

    var rect = canvas.getBoundingClientRect();

    if (!rect.width || !rect.height) {
        return null;
    }

    return {
        x: (e.clientX - rect.left) * (canvas.width / rect.width),
        y: (e.clientY - rect.top) * (canvas.height / rect.height)
    };
}

function getPointerTile(e) {
    var point = getCanvasPointerPoint(e);
    if (!point) return null;

    var cam = getCamera();
    var worldX = (point.x / cam.zoom) + cam.cameraX;
    var worldY = (point.y * cam.viewH / canvas.height) + cam.cameraY;
    var tileX = Math.floor(worldX / TILE_SIZE);
    var tileY = Math.floor(worldY / TILE_SIZE);

    if (tileX < 0 || tileX >= MAP_WIDTH || tileY < 0 || tileY >= MAP_HEIGHT) {
        return null;
    }

    return {
        x: tileX,
        y: tileY,
        worldX: worldX,
        worldY: worldY
    };
}




// ★ 新規追加: RPGメニュー用状態変数
var destinationViewMode = "intro"; // "intro" | "menu" | "message" | "note_rack"
var currentDestinationId = null;
var currentDestinationMessage = "";
var currentDestinationMessageTitle = "";

// PC向けRPGメニュー操作: キーボードだけで選択肢を選べるようにする。
// 表示上の ▶ カーソル位置をここで管理する。
var rpgMenuCursorIndex = 0;

// 町内コンテンツ用: 触れるらくがき・itch.ioゲームを iframe 内で開く共通プレイヤー
var isWorkPlayerOpen = false;
var currentWorkId = null;
// Local works can leave an item only once their own document has loaded.
// Ignore a cancelled request, a previous document, and the reader's iframe.
var displayedWork = null;
// Give each visit a fresh browsing context. Keep the DOM node and its listeners.
function visitWorkFrame(frame, source) {
    const parent = frame.parentNode, next = frame.nextSibling;
    frame.remove();
    frame.src = source;
    parent.insertBefore(frame, next);
}
function validWorkFrame(frame) {
    const layer = document.getElementById('work-player');
    if (!currentWorkId || !layer || layer.inert || !layer.classList.contains('visible')) return;
    const doc = frame.contentDocument;
    if (!doc || doc.URL === 'about:blank' || doc.readyState !== 'complete' ||
        !doc.body?.childElementCount || /^(404\b|Page not found\b)/i.test(doc.title) ||
        doc.defaultView?.performance?.getEntriesByType?.('navigation')[0]?.responseStatus >= 400) return;
    if (doc.URL.split('#')[0] !== frame.src.split('#')[0]) return;
    return true;
}
var workPlayerReturnDestinationId = null;

var workPlayerReturnDestinationId = null;

// 作品直リンクから町へ入ったかどうか。
// 直リンクで遊び終えた人にだけ、施設内の別作品を案内する。
var isDirectWorkVisit = false;
// A direct link has no saved walking position. Keep trying only until its
// authored doorstep is available, never reposition a walk-in or replay.
var pendingWorkArrival = null;
function prepareTownReturn() {
    if (!isWorkPlayerOpen || !currentWorkId || !isTownScene(currentScene)) return;
    if (usesPixelMap()) window.townPixel.prepareDistrict(currentScene);
    if (pendingWorkArrival === currentWorkId && window.TownRoutes?.arrival(currentWorkId)) {
        pendingWorkArrival = null;
    }
    // The covered town normally sleeps. Paint the correct camera before
    // clipping the work or computing the fold animation's destination.
    if (pixelDistrictReady(currentScene) || bgLoaded) draw();
    resumeTownLoop();
}

function trackYumaniwaEvent(name, props, options){
 try{
  var payload=props?{props:props}:{};
  if(options&&options.interactive===false) payload.interactive=false;
  if(typeof window.plausible!=="function") return false;
  window.plausible(name,payload);
  if(window.__YUMANIWA_ANALYTICS_DEBUG__) console.info("[Yumaniwa]",name,props||{},options||{});
  return true;
 }catch(e){
  if(window.__YUMANIWA_ANALYTICS_DEBUG__) console.warn(e);
  return false;
 }
}


// 施設メニューへ戻った直後に表示する案内。
var destinationReturnGuideText = "";

// 直前に遊んでいた作品。
var lastClosedWorkId = null;


var workPlayerReturnDestinationId = null;

// お店・看板などを開いた直前の町内位置
var townWindowReturnPoint = null;

function rememberTownWindowReturnPoint() {
    if (!isTownScene(currentScene)) return;

    townWindowReturnPoint = {
        sceneId: currentScene,
        x: player.x,
        y: player.y,
        dir: player.dir || "down"
    };
}

// Use the same walkable tile on approach and return, including direct visits.
function shinpoFront(trigger) {
    if (currentScene !== 'station_plaza' || trigger?.id !== 'shinpo_board_trigger' || !trigger.area) return null;
    const area = trigger.area;
    const y = Math.ceil(area.y + area.h);
    const mid = Math.floor(area.x + area.w / 2);
    const feet = getPlayerHitbox(0, 0);
    for (const x of [mid, mid - 1, mid + 1]) {
        if (!isWalkableTile(x, y)) continue;
        const px = (x + .5) * TILE_SIZE - feet.x - feet.w / 2;
        const py = (y + .5) * TILE_SIZE - feet.y - feet.h / 2;
        if (!checkCollision(px, py)) return {tile:{x,y}, x:px, y:py, dir:'up'};
    }
    return null;
}

function restoreTownWindowReturnPoint(fallbackSceneId) {
    const board = currentScene === 'shinpo_board';
    var point = board ? {sceneId:'station_plaza'} : townWindowReturnPoint;
    townWindowReturnPoint = null;

    if (!point || !isTownScene(point.sceneId)) {
        changeTownScene(fallbackSceneId || "station_plaza");
        return;
    }

    if (!changeTownScene(point.sceneId)) {
        return;
    }

    if (board) {
        point = shinpoFront(triggers.find(t => t.id === 'shinpo_board_trigger'));
        if (!point) return; // Keep the validated station spawn if the layout is blocked.
    }
    player.x = point.x;
    player.y = point.y;
    // A first play at the terminal can unlock a cabinet at the saved position.
    if (currentScene === 'leisure_center_map') window.townStillness?.avoidMiniCabinet?.();
    player.dir = point.dir || "down";
    player.isMoving = false;
    player.walkDistance = 0;
    player.walkFrame = 0;
    player.walkWasMoving = false;

    window.YUMANIWA_TOWN_INTERACTION.cancel();
    updateInteractionHint();
    updateCurrentArea();
    restoreTownHintFocus();
    // The town ticks slowly behind menus. Paint the final doorstep, not the
    // station's default spawn, under the very first frame of the pullback.
    if (board && (pixelDistrictReady(currentScene) || bgLoaded)) draw();
}


// 湯間庭フレームで表示中の元ページ。
// 現在はnote読書室だけが右上の「noteで開く」に使う。
var currentFrameSourceUrl = "";

// 湯間庭新報でカードを開いた履歴だけを、この端末内に保存する。
// 外部の閲覧履歴は使わず、「町の中で何を選んだか」だけでおすすめを作る。
var SHINPO_HISTORY_KEY = "yumaniwa:shinpo-open-history-v1";
var SHINPO_HISTORY_LIMIT = 24;

function getWorkPlayerSource(work) {
    if (!work) return "";

    if (work.launch === "itch_embed") {
        return work.embedUrl || "";
    }

    return work.entry || "";
}

function getWorkPlayerReturnLabel(work) {
    if (
        workPlayerReturnDestinationId &&
        DESTINATIONS &&
        DESTINATIONS[workPlayerReturnDestinationId] &&
        DESTINATIONS[workPlayerReturnDestinationId].title
    ) {
        return DESTINATIONS[workPlayerReturnDestinationId].title;
    }

    if (work && work.returnLabel) {
        return work.returnLabel;
    }

    if (work && work.venue === "tomogushi_alley") {
        return "灯串横丁";
    }

    if (work && work.venue === "leisure_center") {
        return "湯窓レジャーセンター";
    }

    return "町";
}

function getWorkPlayerFrameTitle(work) {
    if (work && work.frameTitle) {
        return work.frameTitle;
    }

    return (work && work.title) || "湯間庭町";
}

var STATION_GUIDE_MAP_IMAGE = "assets/station-guide-map.jpg?v=20261001-jpeg01";
var isStationGuideMapOpen = false;
var stationGuideMapEventsReady = false;

var townArrivalPending = false;

var activeTownSceneDef = null;

function cloneTownData(data) {
    return JSON.parse(JSON.stringify(data || []));
}

var TOWN_SCENE_REQUIRED_ARRAY_FIELDS = [
    'edgeWarps',
    'passableRects',
    'blockedRects',
    'blockedPoints',
    'areaZones',
    'triggers',
    'props',
    'groundRects',
    'decor'
];

var TOWN_SCENE_VALID_DIRECTIONS = {
    up: true,
    down: true,
    left: true,
    right: true
};

var TOWN_SCENE_VALID_WARP_SIDES = {
    up: true,
    down: true,
    left: true,
    right: true
};

var lastTownSceneValidationErrors = [];

function isFiniteTownNumber(value) {
    return typeof value === 'number' && isFinite(value);
}

function validateTownRect(rect, path, errors, mapWidth, mapHeight, requireBounds) {
    if (!rect || typeof rect !== 'object') {
        errors.push(path + ' must be an object');
        return;
    }

    var keys = ['x', 'y', 'w', 'h'];
    for (var i = 0; i < keys.length; i++) {
        if (!isFiniteTownNumber(rect[keys[i]])) {
            errors.push(path + '.' + keys[i] + ' must be a finite number');
        }
    }

    if (isFiniteTownNumber(rect.w) && rect.w <= 0) {
        errors.push(path + '.w must be > 0');
    }
    if (isFiniteTownNumber(rect.h) && rect.h <= 0) {
        errors.push(path + '.h must be > 0');
    }

    if (
        requireBounds &&
        isFiniteTownNumber(rect.x) &&
        isFiniteTownNumber(rect.y) &&
        isFiniteTownNumber(rect.w) &&
        isFiniteTownNumber(rect.h)
    ) {
        if (
            rect.x < 0 ||
            rect.y < 0 ||
            rect.x + rect.w > mapWidth ||
            rect.y + rect.h > mapHeight
        ) {
            errors.push(path + ' must stay inside the map bounds');
        }
    }
}

function validateTownSpawnPoint(spawn, path, errors, mapWidth, mapHeight) {
    if (!spawn || typeof spawn !== 'object') {
        errors.push(path + ' must be an object');
        return;
    }

    if (!isFiniteTownNumber(spawn.x) || !isFiniteTownNumber(spawn.y)) {
        errors.push(path + ' must have finite x/y');
        return;
    }

    if (
        spawn.x < 0 ||
        spawn.y < 0 ||
        spawn.x >= mapWidth ||
        spawn.y >= mapHeight
    ) {
        errors.push(path + ' must stay inside the map bounds');
    }

    if (!TOWN_SCENE_VALID_DIRECTIONS[String(spawn.dir || '')]) {
        errors.push(path + '.dir must be up/down/left/right');
    }
}

function validateTownSceneDefinition(sceneId, def, registry) {
    var errors = [];
    var id = String(sceneId || '');

    if (!def || typeof def !== 'object') {
        return { ok: false, errors: [id + ': scene definition is missing'] };
    }

    if (String(def.id || '') !== id) {
        errors.push(id + '.id must exactly match the registry key');
    }

    if (!String(def.title || '').trim()) {
        errors.push(id + '.title is required');
    }

    // Persisted-data validation is shared with Desk; runtime checks below
    // retain ownership of presentation, spawn and scene routing.
    errors = errors.concat(window.YUMANIWA_SCENE_VALIDATION.validateSceneData(
        def, window.YUMANIWA_WORLD_OBJECTS && window.YUMANIWA_WORLD_OBJECTS.objects
    ).errors);

    var mapWidth = isFiniteTownNumber(def.mapWidth) ? def.mapWidth : 0;
    var mapHeight = isFiniteTownNumber(def.mapHeight) ? def.mapHeight : 0;

    if (!String(def.backgroundStyle || '').trim()) {
        errors.push(id + '.backgroundStyle is required');
    }

    if (!String(def.backgroundImagePath || '').trim()) {
        errors.push(id + '.backgroundImagePath is required');
    }

    for (var f = 0; f < TOWN_SCENE_REQUIRED_ARRAY_FIELDS.length; f++) {
        var field = TOWN_SCENE_REQUIRED_ARRAY_FIELDS[f];
        if (['props', 'triggers', 'passableRects', 'blockedRects', 'blockedPoints', 'areaZones'].indexOf(field) !== -1) continue;
        if (!Array.isArray(def[field])) {
            errors.push(id + '.' + field + ' must be an array');
        }
    }

    if (!def.spawnPoints || typeof def.spawnPoints !== 'object' || Array.isArray(def.spawnPoints)) {
        errors.push(id + '.spawnPoints must be an object');
    } else {
        if (!Object.prototype.hasOwnProperty.call(def.spawnPoints, 'default')) {
            errors.push(id + '.spawnPoints.default is required');
        }

        for (var spawnKey in def.spawnPoints) {
            if (!Object.prototype.hasOwnProperty.call(def.spawnPoints, spawnKey)) continue;
            validateTownSpawnPoint(
                def.spawnPoints[spawnKey],
                id + '.spawnPoints.' + spawnKey,
                errors,
                mapWidth,
                mapHeight
            );
        }
    }

    var grounds = Array.isArray(def.groundRects) ? def.groundRects : [];
    for (var g = 0; g < grounds.length; g++) {
        validateTownRect(grounds[g], id + '.groundRects[' + g + ']', errors,
            mapWidth, mapHeight, true);
    }

    var warps = Array.isArray(def.edgeWarps) ? def.edgeWarps : [];
    for (var w = 0; w < warps.length; w++) {
        var warp = warps[w];
        var warpPath = id + '.edgeWarps[' + w + ']';

        if (!warp || typeof warp !== 'object') {
            errors.push(warpPath + ' must be an object');
            continue;
        }

        if (!TOWN_SCENE_VALID_WARP_SIDES[String(warp.side || '')]) {
            errors.push(warpPath + '.side must be up/down/left/right');
        }

        if (
            !isFiniteTownNumber(warp.min) ||
            !isFiniteTownNumber(warp.max) ||
            warp.max < warp.min
        ) {
            errors.push(warpPath + ' must have finite min/max with max >= min');
        }

        var targetId = String(warp.target || '').trim();
        if (!targetId) {
            errors.push(warpPath + '.target is required');
            continue;
        }

        if (registry && !registry[targetId]) {
            errors.push(warpPath + '.target does not exist: ' + targetId);
            continue;
        }

        var targetSpawn = String(warp.targetSpawn || '').trim();
        if (targetSpawn && registry && registry[targetId]) {
            var targetSpawns = registry[targetId].spawnPoints;
            if (!targetSpawns || !targetSpawns[targetSpawn]) {
                errors.push(
                    warpPath + '.targetSpawn does not exist on ' +
                    targetId + ': ' + targetSpawn
                );
            }
        }
    }

    return {
        ok: errors.length === 0,
        errors: errors
    };
}

function validateTownSceneRegistry() {
    var registry = window.TOWN_SCENE_MAPS;
    var errors = [];

    if (!registry || typeof registry !== 'object') {
        return {
            ok: false,
            errors: ['TOWN_SCENE_MAPS registry is missing']
        };
    }

    var count = 0;
    for (var sceneId in registry) {
        if (!Object.prototype.hasOwnProperty.call(registry, sceneId)) continue;
        count++;

        var result = validateTownSceneDefinition(
            sceneId,
            registry[sceneId],
            registry
        );

        if (!result.ok) {
            errors = errors.concat(result.errors);
        }
    }

    if (!count) {
        errors.push('TOWN_SCENE_MAPS registry is empty');
    }

    lastTownSceneValidationErrors = errors.slice();

    return {
        ok: errors.length === 0,
        errors: errors
    };
}

function validateTownSceneRequest(sceneId, spawnKey) {
    var registryResult = validateTownSceneRegistry();
    if (!registryResult.ok) return registryResult;

    var def = getTownSceneDefinition(sceneId);
    if (!def) {
        return {
            ok: false,
            errors: [String(sceneId || 'unknown') + ': scene definition is missing']
        };
    }

    var key = String(spawnKey || 'default');
    if (!def.spawnPoints[key]) {
        return {
            ok: false,
            errors: [
                String(sceneId) + '.spawnPoints.' + key + ' does not exist'
            ]
        };
    }

    return {
        ok: true,
        errors: [],
        def: def,
        spawnKey: key
    };
}

function isTownScene(sceneId) {
    return !!(window.TOWN_SCENE_MAPS && window.TOWN_SCENE_MAPS[sceneId]);
}

function getTownSceneDefinition(sceneId) {
    if (!window.TOWN_SCENE_MAPS) return null;
    return window.TOWN_SCENE_MAPS[sceneId] || null;
}

var townSceneBackgroundCache = {};
var townDeferredBackgroundQueue = [];
var townDeferredBackgroundScheduled = false;
var townDeferredBackgroundRunning = false;

// 初回到着が完了したことを、背景/PROPの遅延preloadへ共有する。
window.YUMANIWA_ARRIVAL_READY = false;

function flushTownSceneBackgroundCallbacks(entry) {
    if (!entry || !entry.callbacks) return;

    var callbacks = entry.callbacks.slice();
    entry.callbacks.length = 0;

    for (var i = 0; i < callbacks.length; i++) {
        if (typeof callbacks[i] === "function") {
            callbacks[i](entry);
        }
    }
}

function getTownBackgroundRetryDelay(entry) {
    var retryCount = Math.max(0, Number(entry && entry.retryCount) || 0);
    return Math.min(30000, 2000 * Math.pow(2, Math.max(0, retryCount - 1)));
}

function shouldRetryTownBackground(entry, options) {
    if (!entry || !entry.error) return false;

    var opts = options || {};
    if (!opts.retryOnError) return false;
    if (opts.forceRetry) return true;

    var errorAt = Math.max(0, Number(entry.errorAt) || 0);
    return Date.now() - errorAt >= getTownBackgroundRetryDelay(entry);
}

function preloadTownSceneBackgroundAsset(path, callback, options) {
    if (!path) {
        if (typeof callback === "function") {
            window.setTimeout(function() {
                callback({ loaded: true, error: false, image: null, path: "" });
            }, 0);
        }
        return null;
    }

    var opts = options || {};
    var entry = townSceneBackgroundCache[path];
    var retryCount = 0;

    if (entry && shouldRetryTownBackground(entry, opts)) {
        retryCount = Math.max(0, Number(entry.retryCount) || 0) + 1;
        entry = null;
    }

    if (entry) {
        if (typeof callback === "function") {
            if (entry.loaded || entry.error) {
                window.setTimeout(function() {
                    callback(entry);
                }, 0);
            } else {
                entry.callbacks.push(callback);
            }
        }

        return entry;
    }

    var image = new Image();
    var priority = opts.priority || "auto";

    try {
        image.decoding = "async";
        if (priority && priority !== "auto") {
            image.fetchPriority = priority;
        }
    } catch (error) {
        // 未対応ブラウザでは通常のImage読込へフォールバックする。
    }

    entry = {
        path: path,
        image: image,
        loaded: false,
        error: false,
        errorAt: 0,
        retryCount: retryCount,
        callbacks: [],
        priority: priority
    };

    if (typeof callback === "function") {
        entry.callbacks.push(callback);
    }

    townSceneBackgroundCache[path] = entry;
    townLoadTraceImageStart('background', path);

    image.onload = function() {
        entry.loaded = true;
        entry.error = false;
        entry.errorAt = 0;
        townLoadTraceImageDone('background', path, 'loaded');
        flushTownSceneBackgroundCallbacks(entry);
    };

    image.onerror = function() {
        entry.loaded = false;
        entry.error = true;
        entry.errorAt = Date.now();
        townLoadTraceImageDone('background', path, 'error');
        flushTownSceneBackgroundCallbacks(entry);
    };

    image.src = path;

    return entry;
}

function collectDeferredTownSceneBackgrounds(currentPath) {
    var queue = [];
    var seen = {};

    if (!window.TOWN_SCENE_MAPS) return queue;

    for (var sceneId in window.TOWN_SCENE_MAPS) {
        if (!Object.prototype.hasOwnProperty.call(window.TOWN_SCENE_MAPS, sceneId)) continue;

        var def = window.TOWN_SCENE_MAPS[sceneId];
        var path = def && def.backgroundImagePath ? def.backgroundImagePath : "";

        if (!path || path === currentPath || seen[path]) continue;
        seen[path] = true;
        queue.push(path);
    }

    return queue;
}

// 起動時は「今いる場所」の背景だけを最優先で開始する。
// 他シーン背景は初回到着後、1枚ずつ低優先度で読む。
function preloadTownSceneBackgrounds() {
    if (!window.TOWN_SCENE_MAPS) return;

    var currentDef = getTownSceneDefinition(currentScene);
    var currentPath = currentDef && currentDef.backgroundImagePath
        ? currentDef.backgroundImagePath
        : "";

    townDeferredBackgroundQueue = collectDeferredTownSceneBackgrounds(currentPath);

    townLoadTraceMark('background_preload_current_start', {
        scene: currentScene || '',
        path: currentPath || ''
    }, true);

    townLoadTraceMark('background_deferred_queued', {
        count: townDeferredBackgroundQueue.length
    }, true);

    if (currentPath) {
        preloadTownSceneBackgroundAsset(currentPath, null, { priority: "high" });
    }
}

function scheduleTownBackgroundIdle(callback, delayMs) {
    window.setTimeout(function() {
        if (typeof window.requestIdleCallback === "function") {
            window.requestIdleCallback(function() {
                callback();
            }, { timeout: 2200 });
        } else {
            callback();
        }
    }, Math.max(0, Number(delayMs) || 0));
}

function pixelDistrictReady(id) {
    return !!(window.townPixel?.readyFor?.(id) && usesPixelMap());
}

function scheduleDeferredTownSceneBackgrounds() {
    if (townDeferredBackgroundScheduled) return;
    townDeferredBackgroundScheduled = true;

    if (!townDeferredBackgroundQueue.length) {
        var currentDef = getTownSceneDefinition(currentScene);
        var currentPath = currentDef && currentDef.backgroundImagePath
            ? currentDef.backgroundImagePath
            : "";
        townDeferredBackgroundQueue = collectDeferredTownSceneBackgrounds(currentPath);
    }

    var total = townDeferredBackgroundQueue.length;
    var completed = 0;

    townLoadTraceMark('background_deferred_start', {
        count: total
    }, true);

    function finishAll() {
        townDeferredBackgroundRunning = false;
        townLoadTraceMark('background_deferred_ready', {
            count: completed
        }, true);
    }

    function loadNext() {
        if (townDeferredBackgroundRunning) return;
        // The original image renderer still loads on demand for editing or fallback.
        if (pixelDistrictReady(activeTownSceneDef?.id)) townDeferredBackgroundQueue.length = 0;

        if (!townDeferredBackgroundQueue.length) {
            finishAll();
            return;
        }

        var path = townDeferredBackgroundQueue.shift();
        var existing = townSceneBackgroundCache[path];

        if (existing && existing.loaded) {
            completed += 1;
            scheduleTownBackgroundIdle(loadNext, 160);
            return;
        }

        townDeferredBackgroundRunning = true;
        townLoadTraceMark('background_deferred_item_start', {
            path: path,
            index: completed + 1,
            total: total
        });

        preloadTownSceneBackgroundAsset(path, function(entry) {
            completed += 1;
            townDeferredBackgroundRunning = false;

            townLoadTraceMark('background_deferred_item_done', {
                path: path,
                status: entry && entry.error ? 'error' : 'loaded',
                completed: completed,
                total: total
            });

            scheduleTownBackgroundIdle(loadNext, 160);
        }, {
            priority: "low",
            retryOnError: true,
            forceRetry: true
        });
    }

    // 現在地が描画された直後の操作・レイアウトを邪魔しないよう、少し間を置く。
    scheduleTownBackgroundIdle(loadNext, 700);
}

function announceTownArrivalReady() {
    if (window.YUMANIWA_ARRIVAL_READY) return;

    window.YUMANIWA_ARRIVAL_READY = true;
    townLoadTraceMark('arrival_ready', null, true);

    scheduleDeferredTownSceneBackgrounds();

    try {
        window.dispatchEvent(new Event('yumaniwa:arrival-ready'));
    } catch (error) {
        var event = document.createEvent('Event');
        event.initEvent('yumaniwa:arrival-ready', false, false);
        window.dispatchEvent(event);
    }
}

// The transition owns the timeout. This subscription only reports readiness;
// disposal makes an already queued image callback inert without cancelling the cache load.
function waitForTownSceneBackground(sceneId, done) {
    if (pixelDistrictReady(sceneId)) { done(); return; }
    var finished = false;
    function finish() {
        if (finished) return;
        finished = true;
        done();
    }
    var def = getTownSceneDefinition(sceneId);
    var path = def && def.backgroundImagePath;
    if (!path) finish();
    else {
        var entry = preloadTownSceneBackgroundAsset(path, finish, {
            priority: "high", retryOnError: true, forceRetry: true
        });
        if (!entry || entry.loaded || entry.error) finish();
    }
    return function() { finished = true; };
}


function loadTownSceneBackground(def) {
    activeTownSceneDef = def;
    bgLoaded = false;
    bgError = false;

    if (window.YUMANIWA_ARRIVAL_READY && pixelDistrictReady(def.id)) {
        bgImage = null;
        return;
    }
    var bgPath = def.backgroundImagePath;

    var entry = preloadTownSceneBackgroundAsset(bgPath, function(doneEntry) {
        var currentPath = activeTownSceneDef && activeTownSceneDef.backgroundImagePath
            ? activeTownSceneDef.backgroundImagePath
            : "";

        if (currentPath !== bgPath) return;

        bgLoaded = !!doneEntry.loaded;
        bgError = !!doneEntry.error;
        townLoadTraceMark('current_background_ready', {
            path: bgPath,
            status: doneEntry.error ? 'error' : 'loaded'
        }, true);

        if (doneEntry.image) {
            bgImage = doneEntry.image;
        }

        if (townArrivalPending) townClock.forceDraw = true;
    }, {
        priority: "high",
        retryOnError: true,
        forceRetry: true
    });

    if (entry && entry.image) {
        bgImage = entry.image;
    }

    if (entry && entry.loaded) {
        bgLoaded = true;
        bgError = false;
        townLoadTraceMark('current_background_ready', {
            path: bgPath,
            status: 'cached'
        }, true);
        if (townArrivalPending) townClock.forceDraw = true;
        return;
    }

    if (entry && entry.error) {
        bgLoaded = false;
        bgError = true;
        townLoadTraceMark('current_background_ready', {
            path: bgPath,
            status: 'error'
        }, true);
        if (townArrivalPending) townClock.forceDraw = true;
    }
}


function placePlayerAtTownSpawn(def, spawnKey) {
    var spawn = def.spawnPoints[spawnKey];

    player.x = spawn.x * TILE_SIZE;
    player.y = spawn.y * TILE_SIZE;
    player.dir = spawn.dir;
    player.isMoving = false;
    player.walkDistance = 0;
    player.walkFrame = 0;
    player.walkWasMoving = false;
}

function applyTownSceneDefinition(sceneId, spawnKey, transitionToken) {
    if (!window.YUMANIWA_TOWN_TRANSITION.acceptSceneChange(transitionToken)) return false;
    window.YUMANIWA_TOWN_INTERACTION.cancel();
    pendingWarp = null;
    var validation = validateTownSceneRequest(sceneId, spawnKey);
    if (!validation.ok) {
        lastTownSceneValidationErrors = validation.errors.slice();
        return false;
    }

    if (!canLeaveTownEditorSession(sceneId)) return false;
    finishPartEditorDrag();
    var session = window.YUMANIWA_EDITOR_SESSION.current();
    if (session && session.sceneId !== sceneId) {
        closeTownEditor();
        window.YUMANIWA_EDITOR_SESSION.end();
        resetTownEditorTransientState();
        session = null;
    }
    window.YUMANIWA_EDITOR_SESSION.freeze(validation.def);
    var def = session ? session.draft : cloneTownData(validation.def);
    var resolvedSpawnKey = validation.spawnKey;

    activeTownSceneDef = def;
    MAP_WIDTH = def.mapWidth;
    MAP_HEIGHT = def.mapHeight;
    passableRects = session ? [] : def.passableRects;
    blockedRects = session ? [] : def.blockedRects;
    blockedPoints = session ? [] : def.blockedPoints;
    triggers = def.triggers;
    areaZones = def.areaZones;

    var propApi = window.YUMANIWA_STATION_PLAZA_PROPS;
    if (usesPixelMap()) window.townPixel.prepareDistrict?.(sceneId);
    if (!pixelDistrictReady(sceneId) && propApi && typeof propApi.preloadSceneProps === 'function') {
        propApi.preloadSceneProps(def, {
            priority: 'high',
            retryOnError: true,
            forceRetry: true
        });
    }

    currentAreaId = null;
    pendingWarp = null;
    editingPartIndex = -1;
    partDragState = null;
    window.YUMANIWA_TOWN_INTERACTION.cancel();
    initGrid();
    loadTownSceneBackground(def);
    placePlayerAtTownSpawn(def, resolvedSpawnKey);
    updateUI();
    updateInteractionHint();
    setTimeout(function() { updateCurrentArea(); }, 10);
    return true;
}

function getTownSceneTitle(sceneId) {
    var def = getTownSceneDefinition(sceneId);
    return def ? def.title : sceneId;
}

function drawTownImage(image, x, y, w, h, objectId = '') {
    var lighting = window.YUMANIWA_TOWN_LIGHTING;
    if (lighting) lighting.drawImage(ctx, currentScene, image, objectId, x, y, w, h);
    else ctx.drawImage(image, x, y, w, h);
}

function drawTownSceneBackground(cam) {
    var def = activeTownSceneDef;

    if (def && def.backgroundImagePath) {
        var entry = preloadTownSceneBackgroundAsset(
            def.backgroundImagePath,
            null,
            { retryOnError: true }
        );

        if (entry && entry.loaded && entry.image) {
            drawTownImage(entry.image, 0, 0, cam.mapPixelW, cam.mapPixelH);
            return;
        }

        if (!entry || !entry.error) {
            // 背景アセットがまだ読めていない間は、仮矩形マップを描かない。
            // これにより、マップ遷移直後に開発中の仮画面が一瞬見えるのを防ぐ。
            ctx.fillStyle = "#050403";
            ctx.fillRect(0, 0, cam.mapPixelW, cam.mapPixelH);
            return;
        }

        // 読み込み失敗時だけ、下の仮描画へフォールバックする。
    }

    if (bgLoaded && bgImage) {
        drawTownImage(bgImage, 0, 0, cam.mapPixelW, cam.mapPixelH);
        return;
    }

    var baseColor = "#b7a385";
    if (def && def.backgroundStyle === "alley") baseColor = "#4f4033";
    if (def && def.backgroundStyle === "leisure") baseColor = "#57565d";
    if (def && def.backgroundStyle === "onsen") baseColor = "#c5b79f";
    if (def && def.backgroundStyle === "street") baseColor = "#d1c2a9";

    ctx.fillStyle = baseColor;
    ctx.fillRect(0, 0, cam.mapPixelW, cam.mapPixelH);

    var grounds = (def && def.groundRects) || [];
    for (var i = 0; i < grounds.length; i++) {
        var g = grounds[i];
        ctx.fillStyle = g.color || "#d9ccb3";
        ctx.fillRect(g.x * TILE_SIZE, g.y * TILE_SIZE, g.w * TILE_SIZE, g.h * TILE_SIZE);
    }

    ctx.strokeStyle = "rgba(105, 84, 60, 0.20)";
    ctx.lineWidth = 1;
    for (var gx = 0; gx <= cam.mapPixelW; gx += TILE_SIZE * 2) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, cam.mapPixelH);
        ctx.stroke();
    }
    for (var gy = 0; gy <= cam.mapPixelH; gy += TILE_SIZE * 2) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(cam.mapPixelW, gy);
        ctx.stroke();
    }

    var decor = (def && def.decor) || [];
    for (var d = 0; d < decor.length; d++) {
        var it = decor[d];
        var px = it.x * TILE_SIZE;
        var py = it.y * TILE_SIZE;
        var pw = it.w * TILE_SIZE;
        var ph = it.h * TILE_SIZE;

        ctx.fillStyle = it.fill || "#7a6650";
        ctx.fillRect(px, py, pw, ph);

        ctx.strokeStyle = it.stroke || "#2d241b";
        ctx.lineWidth = 2;
        ctx.strokeRect(px + 1, py + 1, Math.max(0, pw - 2), Math.max(0, ph - 2));

        if (it.label) {
            ctx.fillStyle = it.labelColor || "#ffffff";
            ctx.font = "bold 9px sans-serif";
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText(it.label, px + pw / 2, py + ph / 2);
            ctx.textAlign = "left";
            ctx.textBaseline = "alphabetic";
        }
    }
}



function carveTownEdgeWarpTiles(def) {
    if (!def || !def.edgeWarps || !collisionGrid || !collisionGrid.length) return;

    for (var i = 0; i < def.edgeWarps.length; i++) {
        var warp = def.edgeWarps[i];
        if (!warp) continue;

        var min = Math.max(0, Number(warp.min) || 0);
        var max = Math.min(
            (warp.side === 'left' || warp.side === 'right') ? MAP_HEIGHT - 1 : MAP_WIDTH - 1,
            Number(warp.max)
        );

        if (!isFinite(max)) max = min;

        // 出口は「画面端の1タイル」だけを基本として通行可能に戻す。
        // 以前は8タイル分を強制通行にしていたため、マップごとの当たり判定を大きく上書きしていた。
        // もっと奥まで出口を確保したい場合だけ、data/town-maps.js の edgeWarps に corridorDepth を指定する。
        var corridorDepth = Number(warp.corridorDepth);

        if (!isFinite(corridorDepth)) {
            corridorDepth = 1;
        }

        corridorDepth = Math.max(0, Math.min(8, Math.floor(corridorDepth)));
        for (var n = min; n <= max; n++) {
            for (var depth = 0; depth < corridorDepth; depth++) {
                var x = 0;
                var y = 0;

                if (warp.side === 'left') {
                    x = depth;
                    y = n;
                } else if (warp.side === 'right') {
                    x = MAP_WIDTH - 1 - depth;
                    y = n;
                } else if (warp.side === 'up') {
                    x = n;
                    y = depth;
                } else if (warp.side === 'down') {
                    x = n;
                    y = MAP_HEIGHT - 1 - depth;
                } else {
                    continue;
                }

                if (x >= 0 && x < MAP_WIDTH && y >= 0 && y < MAP_HEIGHT) {
                    collisionGrid[y][x] = 1;
                }
            }
        }
    }
}

function tryTownEdgeWarp(requestedSide) {
    if (!isTownScene(currentScene) || !activeTownSceneDef || !activeTownSceneDef.edgeWarps || isMessageOpen) return false;

    var tile = getPlayerTile();
    var warps = activeTownSceneDef.edgeWarps;

    for (var i = 0; i < warps.length; i++) {
        var warp = warps[i];
        if (!warp) continue;
        if (requestedSide && warp.side !== requestedSide) continue;

        var hit = false;
        if (warp.side === 'left' && tile.x <= 0 && tile.y >= warp.min && tile.y <= warp.max) hit = true;
        if (warp.side === 'right' && tile.x >= MAP_WIDTH - 1 && tile.y >= warp.min && tile.y <= warp.max) hit = true;
        if (warp.side === 'up' && tile.y <= 0 && tile.x >= warp.min && tile.x <= warp.max) hit = true;
        if (warp.side === 'down' && tile.y >= MAP_HEIGHT - 1 && tile.x >= warp.min && tile.x <= warp.max) hit = true;

        if (hit) {
            clearDpadInput();
            window.YUMANIWA_TOWN_INTERACTION.cancel();
            return changeSceneWithTownFade(warp.target, warp.targetSpawn || 'default');
        }
    }

    return false;
}


var STATION_GUIDE_MAP_HOTSPOTS = [
    {
        id: "shinpo",
        label: "掲示板",
        subLabel: "読みもの",
        kind: "place",
        target: "shinpo_board",
        rect: { left: 24.0, top: 18.0, width: 16.0, height: 20.0 },
        badge: { left: 27.0, top: 31.0 }
    },
    {
        id: "tomogushi",
        label: "灯串横丁",
        subLabel: "ゲーム",
        kind: "place",
        target: "tomogushi_alley_map",
        rect: { left: 3.0, top: 38.0, width: 28.0, height: 34.0 },
        badge: { left: 14.0, top: 57.0 }
    },
    {
        id: "yumado",
        label: "湯窓通り",
        subLabel: "通り",
        kind: "place",
        target: "yumado_street_map",
        rect: { left: 62.0, top: 18.0, width: 32.0, height: 38.0 },
        badge: { left: 82.0, top: 42.0 }
    },
    {
        id: "leisure_center",
        label: "レジャーセンター",
        subLabel: "展示",
        kind: "place",
        target: "leisure_center_map",
        rect: { left: 63.0, top: 56.0, width: 28.0, height: 32.0 },
        badge: { left: 78.0, top: 76.0 }
    },
    {
        id: "station",
        label: "湯間庭駅",
        kind: "message",
        text: "湯間庭駅。\n\nのんびりしたローカル線の小さな駅。",
        rect: { left: 30.0, top: 74.0, width: 31.0, height: 26.0 }
    },
    {
        id: "current",
        label: "現在地",
        kind: "close",
        rect: { left: 42.0, top: 43.0, width: 16.0, height: 17.0 },
        badge: { left: 50.0, top: 55.5 },
        current: true
    },
    {
        id: "onsen",
        label: "湯けむり坂",
        subLabel: "町の奥へ",
        kind: "place",
        target: "onsen_slope_map",
        rect: { left: 40.0, top: 0.0, width: 21.0, height: 25.0 },
        badge: { left: 50.0, top: 11.0 }
    }
]

function setupStationGuideMapEvents() {
    if (stationGuideMapEventsReady) return;
    stationGuideMapEventsReady = true;

    window.addEventListener("keydown", function(e) {
        if (!isStationGuideMapOpen) return;

        if (e.key === "Tab") {
            // Retargeting and the guide action are both available while the map is open.
            const layer = document.getElementById("station-guide-map-layer");
            const scope = layer.querySelector(layer.classList.contains("map-ready")
                    ? ".station-guide-map-window" : ".station-guide-map-loading");
            const buttons = [...scope.querySelectorAll("button:not(:disabled)")].filter(b=>!b.closest("[inert]") && b.getClientRects().length);
            e.preventDefault();
            const i = buttons.indexOf(document.activeElement);
            const next = i < 0 ? (e.shiftKey ? buttons.length - 1 : 0) : i + (e.shiftKey ? -1 : 1);
            buttons[(next + buttons.length) % buttons.length]?.focus({preventScroll:true});
        }
        if (e.key === "Escape") {
            e.preventDefault();
            if (window.pendingStationGuideMapSpot) clearStationGuideSelection();
            else closeStationGuideMap();
        }
    });
}

// The image belongs to the map, not to one opening. A pending request
// can finish offscreen; only a visible map is allowed to move focus.
function setGuideMapState(layer, state) {
    const ready = state === 'ready';
    const loading = layer.querySelector('.station-guide-map-loading');
    const map = layer.querySelector('.station-guide-map-window');
    const label = layer.querySelector('#station-guide-map-loading-label');
    const moveFocus = loading.contains(document.activeElement);
    for (const name of ['loading', 'ready', 'error']) {
        layer.classList.toggle('map-' + name, state === name);
    }
    map.inert = !ready;
    map.setAttribute('aria-busy', String(state === 'loading'));
    loading.hidden = ready;
    if (!ready) {
        label.textContent = state === 'error'
            ? '地図の紙が少し湿っているようです。\nもう一度開いてみてください。'
            : '読み込み中';
        window.TownLanguage?.render(label);
    }
    if (ready) fitStationGuideLabels(layer);
    if (ready && moveFocus && isStationGuideMapOpen && layer.classList.contains('visible')) {
        map.querySelector('.station-guide-map-close').focus({preventScroll:true});
    }
}

function prepareStationGuideMapOpening(layer) {
    hideStationGuideMapConfirm();
    if (layer.classList.contains('map-ready') || layer.classList.contains('map-loading')) return;

    // A fresh image also retries a failed request when the map is reopened.
    const old = layer.querySelector('.station-guide-map-image');
    const image = new Image();
    image.className = old.className;
    image.alt = old.alt;
    old.replaceWith(image);
    setGuideMapState(layer, 'loading');
    image.onload = async function() {
        try {
            if (image.decode) await image.decode();
        } catch (_) {
            // Some browsers reject decode() even for a displayable JPEG.
        }
        if (layer.contains(image)) setGuideMapState(layer, image.naturalWidth ? 'ready' : 'error');
    };
    image.onerror = function() {
        if (layer.contains(image)) setGuideMapState(layer, 'error');
    };
    image.src = STATION_GUIDE_MAP_IMAGE;
}

// The first painted district owns the reveal. Old background requests
// may finish before the pixel map, long after it, or in another district.
function showTownArrivalLoading() {
    townArrivalPending = true;
    townLoadTraceMark('arrival_loading_shown', null, true);
}

function finishTownArrivalLoading() {
    if (!townArrivalPending) return;
    townArrivalPending = false;
    const layer = document.getElementById('town-loading-layer');
    layer.classList.remove('visible');
    layer.setAttribute('aria-hidden','true');
    townLoadTraceMark('arrival_loading_hidden', {
        backgroundLoaded: !!bgLoaded,
        backgroundError: !!bgError
    }, true);
    announceTownArrivalReady();
}

function normalizeTownSceneErrors(errors) {
    return Array.isArray(errors) ? errors.filter(Boolean) : [];
}

function failTownSceneBoot(sceneId, errors) {
    var id = String(sceneId || "unknown");
    var details = normalizeTownSceneErrors(errors);

    townLoadTraceMark('town_scene_boot_failed', {
        scene: id,
        reason: 'invalid_scene_registry',
        errors: details
    }, true);

    if (window.console && typeof window.console.error === 'function') {
        window.console.error(
            '[Yumaniwa] Canonical town scene validation failed:',
            id,
            details
        );
    }

    // Do not hide the arrival layer or announce ready.
    // Invalid canonical scene data must never be repaired by runtime defaults.
    townArrivalPending = false;
    const layer = document.getElementById('town-loading-layer');
    const label = document.getElementById('town-loading-label');
    label.textContent = "町のデータを読み込めませんでした";
    window.TownLanguage?.render(label);
    label.parentElement.hidden = false;
    layer.classList.add('visible','failed');
    layer.setAttribute('aria-hidden','false');
}

function reportTownSceneTransitionFailure(sceneId, errors) {
    var id = String(sceneId || "unknown");
    var details = normalizeTownSceneErrors(errors);

    townLoadTraceMark('town_scene_transition_failed', {
        scene: id,
        reason: 'invalid_scene_registry',
        errors: details
    });

    if (window.console && typeof window.console.error === 'function') {
        window.console.error(
            '[Yumaniwa] Refused transition to invalid town scene:',
            id,
            details
        );
    }

    if (typeof showMessage === 'function') {
        showMessage("この道は、いま町のデータにつながっていないようです。");
    }
}

// One lifecycle for town and guide fades. Movement remains owned by interaction.
window.YUMANIWA_TOWN_TRANSITION = (function() {
    var generation = 0;
    var active = null;

    function current(token) { return !!active && active.generation === token; }
    function cancel() {
        var previous = active;
        active = null;
        generation += 1;
        if (previous) {
            previous.timers.forEach(function(id) { window.clearTimeout(id); });
            previous.frames.forEach(function(id) { window.cancelAnimationFrame(id); });
            if (previous.stopWaiting) previous.stopWaiting();
            if (previous.phase === 'dismiss') hideStationGuideMapConfirm();
            if (previous.fadeElement.parentNode) previous.fadeElement.remove();
        }
        updateControlVisibility();
    }
    function schedule(state, callback, delay) {
        var id = window.setTimeout(function() {
            if (!current(state.generation)) return;
            state.timers = state.timers.filter(function(item) { return item !== id; });
            callback();
        }, delay);
        state.timers.push(id);
        return id;
    }
    function frame(state, callback) {
        var id = window.requestAnimationFrame(function() {
            if (!current(state.generation)) return;
            state.frames = state.frames.filter(function(item) { return item !== id; });
            callback();
        });
        state.frames.push(id);
    }
    function request(commit, timing, waitForReady) {
        if (active) return false;
        const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
        var fade = document.createElement("div");
        var state = active = {
            generation: ++generation, phase: timing.fromGuide ? "dismiss" : "fadeOut", fadeElement: fade,
            timers: [], frames: [], stopWaiting: null
        };
        window.YUMANIWA_TOWN_INTERACTION.cancel();
        clearDpadInput();
        player.isMoving = false;
        updateControlVisibility();
        fade.id = "town-rpg-fade-transition";
        Object.assign(fade.style, {
            position: "fixed", left: "0", top: "0", right: "0", bottom: "0",
            zIndex: "12000", background: "#101b1d", opacity: reduced ? "1" : "0",
            pointerEvents: "auto", willChange: "opacity",
            transition: reduced ? "none" : "opacity " + timing.out + "ms cubic-bezier(.22,.8,.28,1)"
        });
        if (timing.fromGuide) fade.classList.add('from-guide');
        document.body.appendChild(fade);
        if (timing.fromGuide) {
            // Keep the landscape, pin and return sign in place until the whole
            // layer is transparent. The clear veil already intercepts taps.
            const layer = document.getElementById('station-guide-map-layer');
            isStationGuideMapOpen = false;
            releaseTownInput();
            if (layer) {
                layer.inert = true;
                layer.classList.remove('visible');
                layer.setAttribute('aria-hidden', 'true');
            }
            // CSS may start a frame later than the timer. Never mix the map
            // with an incoming area, including when the tab has been idle.
            schedule(state, function dismissed() {
                if (!reduced && layer?.isConnected && Number(getComputedStyle(layer).opacity) > 0) {
                    frame(state, dismissed);
                    return;
                }
                hideStationGuideMapConfirm();
                beginFade();
            }, reduced ? 0 : 215);
        } else beginFade();
        return true;

        function beginFade() {
            state.phase = 'fadeOut';
            if (!reduced) frame(state, function() { frame(state, function() { fade.style.opacity = "1"; }); });
            schedule(state, commitUnderCover, reduced ? 0 : timing.out + 40);
        }

        function reveal() {
            if (!current(state.generation) || state.phase !== "waiting") return;
            state.phase = "hold";
            if (state.stopWaiting) state.stopWaiting();
            // Present the destination on its next frame, with no extra timed hold.
            townClock.forceDraw = true;
            frame(state, function() {
                state.phase = "fadeIn";
                fade.classList.add("arriving");
                if (isTownScene(currentScene)) updateCurrentArea();
                if (reduced) { cancel(); return; }
                fade.style.transition = "opacity " + timing.in + "ms cubic-bezier(.22,.8,.28,1)";
                fade.style.opacity = "0";
                schedule(state, cancel, timing.in + 80);
            });
        }
        function commitUnderCover() {
            // Timers can beat a delayed animation frame on busy devices.
            // Never swap a live district until the veil has actually covered it.
            if (!reduced && fade.isConnected && Number(getComputedStyle(fade).opacity) < 1) {
                frame(state, commitUnderCover);
                return;
            }
            state.phase = "commit";
            try {
                if (commit(state.generation) === false) {
                    if (current(state.generation)) cancel();
                    return;
                }
                if (!current(state.generation)) return;
                state.phase = "waiting";
                if (waitForReady) {
                    var timeout = schedule(state, reveal, 2200);
                    state.stopWaiting = waitForReady(function() {
                        if (!current(state.generation)) return;
                        window.clearTimeout(timeout);
                        reveal();
                    });
                    // Readiness may be synchronous or may itself cause cancellation.
                    if ((!current(state.generation) || state.phase !== "waiting") && state.stopWaiting) {
                        state.stopWaiting();
                    }
                } else reveal();
            } catch (error) {
                if (current(state.generation)) cancel();
                throw error;
            }
        }
    }
    return {
        request: request, cancel: cancel,
        isActive: function() { return active !== null; },
        waitingForArrival: function() { return active && active.phase !== 'fadeIn'; },
        // Omitted token means a direct change, which takes precedence even if rejected later.
        acceptSceneChange: function(token) {
            if (token === undefined) { cancel(); return true; }
            return current(token) && active.phase === "commit";
        }
    };
})();

function canControlTownPlayer() {
    return isTownScene(currentScene) && !isEditMode && !isMessageOpen &&
        !isWorkPlayerOpen && !isStationGuideMapOpen &&
        !window.YUMANIWA_TOWN_TRANSITION.isActive();
}

function playTownRpgFadeTransition(callback, waitForReady, fromGuide = false) {
    return window.YUMANIWA_TOWN_TRANSITION.request(callback, {out:400, in:460, fromGuide}, waitForReady);
}


function changeSceneWithTownFade(sceneId, spawnKey) {
    if (window.YUMANIWA_TOWN_TRANSITION.isActive()) return false;
    window.YUMANIWA_TOWN_INTERACTION.cancel();
    pendingWarp = null;
    if (!canLeaveTownEditorSession(sceneId)) return false;
    var validation = validateTownSceneRequest(sceneId, spawnKey);
    if (!validation.ok) {
        reportTownSceneTransitionFailure(sceneId, validation.errors);
        return false;
    }

    if (usesPixelMap()) window.townPixel.prepareDistrict?.(sceneId);
    return playTownRpgFadeTransition(
        function(token) {
            return changeTownScene(sceneId, spawnKey, token);
        },
        function(reveal) {
            return waitForTownSceneBackground(sceneId, reveal);
        }
    );
}


function appendStationGuideMapLabels(layer) {
    if (!layer) return;

    var root = layer.querySelector(".station-guide-map-labels");
    if (!root) return;

    root.innerHTML = "";

    for (var i = 0; i < STATION_GUIDE_MAP_HOTSPOTS.length; i++) {
        var spot = STATION_GUIDE_MAP_HOTSPOTS[i];
        if (!spot || !spot.badge) continue;

        if (spot.current) {
            var marker = document.createElement("div");
            marker.className = "station-guide-current-marker";
            marker.style.left = spot.badge.left + "%";
            marker.style.top = spot.badge.top + "%";
            root.appendChild(marker);
            continue;
        }

        var badge = document.createElement("div");
        badge.className = "station-guide-map-label";
        badge.dataset.mapLabel = spot.id;
        badge.style.left = spot.badge.left + "%";
        badge.style.top = spot.badge.top + "%";
        // English labels can wrap to two lines. Center them inside their tap targets.
        badge.style.setProperty('--target-x', (spot.rect.left + spot.rect.width / 2) + '%');
        badge.style.setProperty('--target-y', (spot.rect.top + spot.rect.height / 2) + '%');
        badge.style.setProperty('--target-width', spot.rect.width + '%');

        var mainLabel = document.createElement("span");
        mainLabel.className = "station-guide-map-label-main";
        mainLabel.textContent = spot.label || "";
        badge.appendChild(mainLabel);

        if (spot.subLabel) {
            var subLabel = document.createElement("span");
            subLabel.className = "station-guide-map-label-sub";
            subLabel.textContent = spot.subLabel;
            badge.appendChild(subLabel);
        }

        root.appendChild(badge);
    }
}

function getOrCreateStationGuideMapLayer() {
    var existing = document.getElementById("station-guide-map-layer");
    if (existing) return existing;

    var layer = document.createElement("div");
    layer.id = "station-guide-map-layer";
    layer.setAttribute("aria-hidden", "true");

    layer.innerHTML =
        '<div class="station-guide-map-backdrop" aria-hidden="true"></div>' +
        '<div id="station-guide-map-loading" class="station-guide-map-loading" hidden>' +
        '<div class="station-guide-map-loading-card town-loading-sign" role="status" aria-live="polite">' +
        '<div class="town-loading-name">駅前案内図</div>' +
        '<div id="station-guide-map-loading-label" class="town-loading-caption"></div></div>' +
        '<button class="station-guide-map-loading-close" type="button">← 駅前へ</button></div>' +
        '<div class="station-guide-map-window" role="dialog" aria-modal="true" aria-label="駅前案内図" inert>' +
        '<div class="station-guide-map-toolbar">' +
        '<div class="station-guide-map-hint" role="status" aria-live="polite">行き先をタップ</div>' +
        '</div>' +
        '<div class="station-guide-map-image-wrap">' +
        '<img class="station-guide-map-image" alt="湯間庭町 駅前案内図">' +
        '<canvas class="station-guide-trail" width="192" height="162" aria-hidden="true"></canvas>' +
        '<div class="station-guide-map-hotspots" aria-label="行き先"></div>' +
        '<div class="station-guide-map-labels" aria-hidden="true"></div>' +
        '</div>' +
        '<div id="station-guide-map-confirm" class="station-guide-map-confirm" inert aria-hidden="true">' +
        '<div class="station-guide-map-confirm-card station-guide-map-confirm-actions">' +
        '<button type="button" data-action="cancel" aria-label="地図に戻る"><canvas class="station-guide-view" aria-hidden="true"></canvas></button>' +
        '<div class="station-guide-line" aria-live="polite" aria-atomic="true">' +
        '<span class="station-guide-emblem" aria-hidden="true"></span>' +
        '<span class="station-guide-map-confirm-title" id="guide-place"></span>' +
        '<span class="station-guide-map-confirm-body" id="guide-detail"></span></div>' +
        '<button type="button" data-action="confirm" aria-describedby="guide-place guide-detail"></button>' +
        '</div></div>' +
        '<button class="station-guide-map-close" type="button">← 駅前へ</button>' +
        '</div>';

    var container = document.getElementById("game-container") || document.body;
    container.appendChild(layer);

    layer.querySelector('.station-guide-map-loading-close').addEventListener('click', closeStationGuideMap);

    var closeButton = layer.querySelector(".station-guide-map-close");
    if (closeButton) {
        closeButton.addEventListener("click", function(e) {
            e.preventDefault();
            e.stopPropagation();
            closeStationGuideMap();
        });
    }

    var backdrop = layer.querySelector(".station-guide-map-backdrop");
    if (backdrop) {
        backdrop.addEventListener("pointerdown", function(e) {
            e.preventDefault();
            e.stopPropagation();
            closeStationGuideMap();
        });
    }

    var hotspotRoot = layer.querySelector(".station-guide-map-hotspots");
    if (hotspotRoot) {
        for (var i = 0; i < STATION_GUIDE_MAP_HOTSPOTS.length; i++) {
            (function(spot) {
                var btn = document.createElement("button");
                btn.type = "button";
                btn.className = "station-guide-map-hotspot";
                btn.setAttribute("aria-label", spot.label);
                btn.dataset.hotspotId = spot.id;

                btn.style.left = spot.rect.left + "%";
                btn.style.top = spot.rect.top + "%";
                btn.style.width = spot.rect.width + "%";
                btn.style.height = spot.rect.height + "%";

                btn.addEventListener("click", function(e) {
                    e.preventDefault();
                    e.stopPropagation();
                    handleStationGuideMapHotspot(spot);
                });

                hotspotRoot.appendChild(btn);
            })(STATION_GUIDE_MAP_HOTSPOTS[i]);
        }
    }

    appendStationGuideMapLabels(layer);
    setupStationGuidePreview(layer);
    window.TownLanguage?.render(layer);
    return layer;
}

function openStationGuideMap() {
    if (window.YUMANIWA_TOWN_TRANSITION.isActive()) return;
    setupStationGuideMapEvents();

    window.YUMANIWA_TOWN_INTERACTION.cancel();

    var layer = getOrCreateStationGuideMapLayer();
    if (!layer) return;

    isStationGuideMapOpen = true;
    window.townStillness?.mapOpened();
    void layer.offsetWidth;
    const hint=layer.querySelector('.station-guide-map-hint');
    if(hint)hint.textContent=window.TownLanguage?.text('行き先をタップ')||'行き先をタップ';
    prepareStationGuideMapOpening(layer);

    var params = new URLSearchParams(window.location.search || "");
    var debugAllowed = DEV_MODE_ENABLED && params.get("debugMap") === "1";

    layer.dataset.debugHotspots = debugAllowed ? "true" : "false";

    layer.inert = false;
    if (layer.classList.contains('map-ready')) fitStationGuideLabels(layer);
    layer.classList.add("visible");
    layer.setAttribute("aria-hidden", "false");

    releaseTownInput();
    updateControlVisibility();

    const target = layer.classList.contains('map-ready')
        ? '.station-guide-map-close' : '.station-guide-map-loading-close';
    layer.querySelector(target).focus({preventScroll:true});
}

function closeStationGuideMap() {
    var layer = document.getElementById("station-guide-map-layer");

    isStationGuideMapOpen = false;
    hideStationGuideMapConfirm();

    if (layer) {
        layer.inert = true;
        layer.classList.remove("visible");
        layer.setAttribute("aria-hidden", "true");
    }

    clearDpadInput();
    updateControlVisibility();
    restoreTownHintFocus();
}


// The map remains the only dialog. The landscape is also the way back to
// the unselected map. A second destination never requires a dismissal.
const stationGuideDetails = {
    tomogushi: ['おでん屋台と焼き鳥屋', 'Oden and yakitori', 'alley', [[91,78],[33,78]]],
    yumado: ['観光協会と蒸留所', 'Tourist office & distillery', 'street', [[101,78],[154,78],[154,66]]],
    leisure_center: ['パタビジョンと展示', 'Patavision and exhibits', 'hall', [[97,78],[97,121]]],
    onsen: ['この先の温泉は工事中', 'Baths under construction', 'slope', [[97,63],[97,42]]],
    shinpo: ['湯間庭新報', 'Yumaniwa Shinpo (JP)', 'station', [[91,78],[37,78],[37,57]]],
    station: ['ローカル線の小さな駅', 'A small local station', 'station', [[91,78],[48,78],[48,101]]]
};

function clearStationGuideSelection() {
    const spot = window.pendingStationGuideMapSpot;
    hideStationGuideMapConfirm();
    if (spot) document.querySelector('[data-hotspot-id="' + spot.id + '"]')?.focus({preventScroll:true});
}

function handleStationGuideMapHotspot(spot) {
    if (!spot || !isStationGuideMapOpen || window.YUMANIWA_TOWN_TRANSITION.isActive()) return;
    if (spot.kind === 'close') { closeStationGuideMap(); return; }
    if (window.pendingStationGuideMapSpot === spot) { clearStationGuideSelection(); return; }
    showStationGuideMapConfirm(spot);
}

let guideTrailFrame;
function drawGuideTrail(layer, points) {
    if (guideTrailFrame) cancelAnimationFrame(guideTrailFrame);
    const canvas = layer.querySelector('.station-guide-trail');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (!points) return;
    const dots = [];
    for (let i = 1; i < points.length; ++i) {
        const [x,y] = points[i-1], [u,v] = points[i];
        const steps = Math.max(1, Math.round(Math.hypot(u-x,v-y) / 6));
        for (let k = 0; k < steps; k++) {
            dots.push([Math.round(x+(u-x)*k/steps), Math.round(y+(v-y)*k/steps)]);
        }
    }
    dots.push(points[points.length-1]);
    const start = performance.now();
    let n = 0;
    function paint(time) {
        const limit = Math.ceil(dots.length * Math.min(1, (time-start)/210));
        while (n < limit) {
            const [x,y] = dots[n++];
            ctx.fillStyle = '#793928'; ctx.fillRect(x-1,y-1,3,3);
            ctx.fillStyle = '#ffe192'; ctx.fillRect(x,y,1,1);
        }
        guideTrailFrame = n < dots.length ? requestAnimationFrame(paint) : 0;
    }
    paint(matchMedia('(prefers-reduced-motion: reduce)').matches ? start+210 : start);
}

function refreshStationGuideView() {
    const spot = window.pendingStationGuideMapSpot;
    if (!spot || !isStationGuideMapOpen) return;
    const canvas = document.querySelector('.station-guide-view');
    if (!canvas) return;
    // Keep the itinerary and its action usable if art cannot be decoded.
    const failed = () => {
        if (window.pendingStationGuideMapSpot === spot) canvas.hidden = true;
    };
    try {
        if (!window.paintStationPreview) return failed();
        canvas.hidden = false;
        window.paintStationPreview(canvas, spot.id)?.catch(failed);
    } catch (_) { failed(); }
}

function fitStationGuideLabels(layer) {
    // Read all rectangles before applying the extra hit regions.
    const boxes = Array.from(layer.querySelectorAll('[data-map-label]'), label => {
        const button = layer.querySelector('[data-hotspot-id="' + label.dataset.mapLabel + '"]');
        return [button, button.getBoundingClientRect(), label.getBoundingClientRect()];
    });
    for (const [button, target, name] of boxes) {
        button.style.setProperty('--name-x', name.left - target.left + 'px');
        button.style.setProperty('--name-y', name.top - target.top + 'px');
        button.style.setProperty('--name-w', name.width + 'px');
        button.style.setProperty('--name-h', name.height + 'px');
    }
}

function setupStationGuidePreview(layer) {
    const panel = layer.querySelector('#station-guide-map-confirm');
    panel.querySelector('[data-action="confirm"]').addEventListener('click', confirmStationGuideMapMove);
    panel.querySelector('[data-action="cancel"]').addEventListener('click', clearStationGuideSelection);
    layer.querySelector('.station-guide-map-hotspots').addEventListener('click', e => {
        if (e.target === e.currentTarget) clearStationGuideSelection();
    });
    if (window.ResizeObserver) {
        const labels = new ResizeObserver(() => fitStationGuideLabels(layer));
        labels.observe(layer.querySelector('.station-guide-map-image-wrap'));
        layer.querySelectorAll('[data-map-label]').forEach(node => labels.observe(node));
        new ResizeObserver(refreshStationGuideView).observe(panel.querySelector('[data-action="cancel"]'));
    }
}

function showStationGuideMapConfirm(spot) {
    if (!spot || !isStationGuideMapOpen) return;
    const layer = document.getElementById('station-guide-map-layer');
    const panel = layer.querySelector('#station-guide-map-confirm');
    const en = window.TownLanguage?.current() === 'en';
    const detail = stationGuideDetails[spot.id];
    const move = spot.kind === 'place';
    window.pendingStationGuideMapSpot = spot;
    layer.classList.toggle('confirming', move);
    layer.classList.add('has-selection');
    layer.querySelectorAll('[data-map-label]').forEach(el => {
        el.classList.toggle('selected', el.dataset.mapLabel === spot.id);
    });
    layer.querySelectorAll('[data-hotspot-id]').forEach(el => {
        if (el.dataset.hotspotId !== 'current') el.setAttribute('aria-pressed', String(el.dataset.hotspotId === spot.id));
    });
    panel.querySelector('.station-guide-map-confirm-title').textContent = window.TownLanguage?.text(spot.label) || spot.label;
    const line = panel.querySelector('.station-guide-map-confirm-body');
    line.textContent = detail ? detail[en ? 1 : 0] : (window.TownLanguage?.text(spot.label) || spot.label);
    const action = panel.querySelector('[data-action="confirm"]');
    action.hidden = !move;
    action.textContent = spot.id === 'shinpo' ? (en ? 'Read' : '読む') : (en ? 'Go' : '行く');
    const symbol = panel.querySelector('.station-guide-emblem');
    symbol.replaceChildren();
    if (detail && window.townPixel?.emblem) symbol.appendChild(window.townPixel.emblem(detail[2]));
    panel.inert = false;
    panel.setAttribute('aria-hidden','false');
    panel.classList.add('visible');
    drawGuideTrail(layer, detail?.[3]);
    refreshStationGuideView();
    if (townKeyboardNavigation) {
        (move ? action : panel.querySelector('[data-action="cancel"]')).focus({preventScroll:true});
    }
}

function hideStationGuideMapConfirm() {
    window.pendingStationGuideMapSpot = null;
    const layer = document.getElementById('station-guide-map-layer');
    if (!layer) return;
    layer.classList.remove('confirming','has-selection');
    layer.querySelectorAll('[data-map-label].selected').forEach(el => el.classList.remove('selected'));
    layer.querySelectorAll('[aria-pressed="true"]').forEach(el => el.setAttribute('aria-pressed','false'));
    const panel = layer.querySelector('#station-guide-map-confirm');
    panel.classList.remove('visible');
    panel.inert = true;
    panel.setAttribute('aria-hidden','true');
    // Do not hand a stale guide sentence to the global language switch.
    panel.querySelector('#guide-detail').textContent = '';
    panel.querySelector('[data-action="confirm"]').textContent = '';
    drawGuideTrail(layer, null);
}

function confirmStationGuideMapMove() {
    if (window.YUMANIWA_TOWN_TRANSITION.isActive()) return false;
    var spot = window.pendingStationGuideMapSpot;
    if (!spot) return;

    if (spot.kind === "close") {
        closeStationGuideMap();
        return;
    }

    if (spot.kind === "message") {
        return;
    }

    if (spot.kind === "place" && spot.target) {
        var targetIsTownScene = isTownScene(spot.target);

        if (!targetIsTownScene && !DESTINATIONS[spot.target]) {
            closeStationGuideMap();
            showMessage("この場所は、まだ地図に描かれているだけのようです。");
            return;
        }

        if (targetIsTownScene && usesPixelMap()) window.townPixel.prepareDistrict?.(spot.target);
        return playTownRpgFadeTransition(function(token) {
            if (targetIsTownScene) {
                return changeTownScene(spot.target, undefined, token);
            }

            if (!changeScene(spot.target, undefined, token)) return false;

            // 専用画面へ移る場合だけ、施設説明より行き先一覧を先に見せる。
            // 湯間庭新報は既存仕様の新聞ラックをそのまま開く。
            if (spot.target !== "shinpo_board" && spot.target !== "leisure_catalog") {
                destinationViewMode = getDestinationListViewMode(spot.target);
                renderDestination();
            }
        }, targetIsTownScene ? reveal => waitForTownSceneBackground(spot.target, reveal) : null, true);
    }
}




// ==========================================
// 町内直リンク
// ?work=midnight-cola のように、外から来た人を
// 湯間庭フレーム付きで直接作品へ案内する。
//
// ?place=tomogushi_alley_map のように、施設メニューへ直接入ることもできる。
// ==========================================
function getRouteParam(names) {
    var params = new URLSearchParams(window.location.search || "");

    for (var i = 0; i < names.length; i++) {
        var value = params.get(names[i]);
        if (value) return value;
    }

    return "";
}

function getWorkVenueDestinationId(work) {
    if (!work) return "";

    // 将来、作品ごとに戻り先を細かく指定したくなった場合の逃げ道。
    if (work.destinationId && DESTINATIONS[work.destinationId]) {
        return work.destinationId;
    }

    if (work.venue === "tomogushi_alley") {
        return "tomogushi_alley_map";
    }

    if (work.venue === "leisure_center") {
        return "leisure_center_map";
    }

    return "";
}

function openTownPlaceFromRoute(placeId) {
    if (!placeId) return false;
    if (placeId === 'tourist_desk') {
        if(!changeTownScene('yumado_street_map')) return false;
        const t=window.townPixel.streetDoor('yumado_desk');
        if(!t || checkCollision(96,112))return false;
        Object.assign(player,{x:96,y:112,dir:'up',isMoving:false});
        return window.townPixel.openStreetDoor(t);
    }

    if (placeId === "station_plaza") {
        return changeTownScene("station_plaza");
    }

    if (!DESTINATIONS[placeId] && !isTownScene(placeId)) return false;

    if (isTownScene(placeId)) {
        if (!changeTownScene(placeId)) return false;
    } else {
        // 直リンクでは、施設が指定する戻り先を町内の入口にする。
        // 物理端末から開いた時の位置保存・復元は変更しない。
        var returnScene = DESTINATIONS[placeId].returnScene;
        if (isTownScene(returnScene) && !changeTownScene(returnScene)) return false;
        if (!changeScene(placeId)) return false;
    }

    if (!isTownScene(placeId) && placeId !== "shinpo_board" && placeId !== "leisure_catalog") {
        destinationViewMode = getDestinationListViewMode(placeId);
        renderDestination();
        // A direct visit opens the menu without firing the physical post trigger.
        if (placeId === 'town_feedback_box') window.YumaniwaMemory?.recordFlag('feedbackBoxSeen');
    }

    return true;
}

function openTownWorkFromRoute(workId) {
    if (!workId) return false;

    var work = getWorkById(workId);
    if (!work || work.status !== "open") return false;

    var destinationId = window.TownRoutes?.destination(workId) || getWorkVenueDestinationId(work);
    if (destinationId === 'yumado_street_map') work = {...work,returnLabel:'湯窓通り'};
    if (destinationId === 'recreation_road_map') work = {...work,returnLabel:'レクリエーションロード'};

    // 外部リンクから直接作品へ来たことを記録する。
    isDirectWorkVisit = true;
    destinationReturnGuideText = "";
    lastClosedWorkId = null;

    if (destinationId && (DESTINATIONS[destinationId] || isTownScene(destinationId))) {
        if (!changeScene(destinationId)) { isDirectWorkVisit = false; return false; }

        if (!isTownScene(destinationId) && destinationId !== "leisure_catalog") {
            destinationViewMode = getDestinationListViewMode(destinationId);
            renderDestination();
        }
    }

    launchWork(work);
    return true;
}


function openInitialTownRouteFromUrl() {
    var workId = window.TownRoutes?.requested() || getRouteParam(["work", "spot"]);
    if (workId && (window.TownRoutes?.resume(workId) || openTownWorkFromRoute(workId))) {
        return;
    }

    var placeId = getRouteParam(["place", "dest", "destination"]);
    if (placeId) {
        openTownPlaceFromRoute(placeId);
    }
}



// 作品ごとに、町のフレーム内での表示器を選ぶ。
// responsive : コンテンツ領域をそのまま使う（触れるらくがき向け）
// phone      : iPhone相当の縦長画面を中央に置く（縦長ゲーム向け）
function getWorkPlayerLayout(work) {
    return (work && work.playerLayout === "phone") ? "phone" : "responsive";
}

function setWorkPlayerLayout(work, playerLayer) {
    if (!playerLayer) return;

    var layout = getWorkPlayerLayout(work);
    // The street's tourist office is embedded locally, but is not a published work route.
    if (window.TownWindow && work?.id && work.entry && work.launch !== "itch_embed") {
        // Select one owner before the first layout pass. Phone dimensions
        // still describe the work, but must never start the old peek bar.
        playerLayer.dataset.playerLayout = "window";
        delete playerLayer.dataset.mobileFrame;
    } else {
        playerLayer.dataset.playerLayout = layout;
        playerLayer.dataset.mobileFrame = work && work.mobileFrame === "immersive" ? "immersive" : "knob";
    }

    // いったん前の作品の表示器設定を消す。
    playerLayer.style.removeProperty("--town-player-render-width");
    playerLayer.style.removeProperty("--town-player-render-height");
    delete playerLayer.dataset.playerWidth;
    delete playerLayer.dataset.playerHeight;

    if (layout !== "phone") return;

    // itch.ioで指定した本来の縦横サイズを基準にする。
    // 画面に収まらない時だけ、縦横比を保ったまま縮小する。
    var width = Number(work && work.playerWidth) || 390;
    var height = Number(work && work.playerHeight) || 844;

    playerLayer.dataset.playerWidth = String(width);
    playerLayer.dataset.playerHeight = String(height);
}

function updateWorkPlayerLayoutSize() {
    var playerLayer = document.getElementById("work-player");
    var content = document.getElementById("work-player-content");

    if (!playerLayer || !content || playerLayer.dataset.playerLayout !== "phone") return;

    var baseWidth = Number(playerLayer.dataset.playerWidth) || 390;
    var baseHeight = Number(playerLayer.dataset.playerHeight) || 844;
    var availableWidth = Math.max(0, content.clientWidth - 24);
    var availableHeight = Math.max(0, content.clientHeight - 24);

    if (!availableWidth || !availableHeight) return;

    var scale = Math.min(1, availableWidth / baseWidth, availableHeight / baseHeight);
    var renderWidth = Math.max(1, Math.floor(baseWidth * scale));
    var renderHeight = Math.max(1, Math.floor(baseHeight * scale));

    playerLayer.style.setProperty("--town-player-render-width", renderWidth + "px");
    playerLayer.style.setProperty("--town-player-render-height", renderHeight + "px");
}


// Native button activation may finish before the next simulation tick.
var dpadStep = null;
function clearDpadInput() {
    dpadStep = null;
    dpad.up = false;
    dpad.down = false;
    dpad.left = false;
    dpad.right = false;

    var ids = ["btn-up", "btn-down", "btn-left", "btn-right"];
    for (var i = 0; i < ids.length; i++) {
        var el = document.getElementById(ids[i]);
        if (el) el.classList.remove("pressed");
    }
}

function updateControlVisibility() {
    var controls = document.getElementById("mobile-controls");
    if (!controls) return;

    controls.inert = !canControlTownPlayer() || debugMode;
    if (controls.inert) {
        controls.classList.add("disabled");
    } else {
        controls.classList.remove("disabled");
    }
}



function applyDeveloperModeVisibility() {
    if (DEV_MODE_ENABLED) return;

    var panel = document.getElementById('editor-panel');
    var button = document.getElementById('btn-debug-toggle');
    var info = document.getElementById('debug-info');

    if (panel) panel.style.display = 'none';
    if (button) button.style.display = 'none';
    if (info) info.style.display = 'none';

    debugMode = false;
    isEditMode = false;
}

function setupTouchSelectionGuards() {
    // 町の操作領域だけ、iPhone Safari の長押し選択・虫眼鏡を抑止する。
    // scene-container は除外し、施設メニューの縦スクロールは残す。
    // 作品プレイヤーの「戻る」ボタンは、Safari の click を確実に受け取れるよう除外する。
    var gameTouchSelector =
        "#game-canvas, #mobile-controls, #interaction-hint, " +
        "#message-window, #message-backdrop, #work-player-frame, #work-player-loading";

    function isEditableTarget(target) {
        return (
            target instanceof HTMLInputElement ||
            target instanceof HTMLTextAreaElement ||
            target instanceof HTMLSelectElement ||
            (target && target.isContentEditable)
        );
    }

    function isInteractiveControl(target) {
        return !!(
            target &&
            target.closest &&
            target.closest("button, a, input, textarea, select, [role=button]")
        );
    }

    function isGameTouchTarget(target) {
        if (!target || isEditableTarget(target) || isInteractiveControl(target) || !target.closest) return false;
        return !!target.closest(gameTouchSelector);
    }

    function blockNativeGameTouch(e) {
        if (isGameTouchTarget(e.target)) {
            // Allow vertical swipes in the scrollable dialog, including on its text.
            if (e.touches && e.target.closest("#message-window")) return;
            e.preventDefault();
        }
    }

    document.addEventListener("selectstart", blockNativeGameTouch);
    document.addEventListener("dragstart", blockNativeGameTouch);
    document.addEventListener("contextmenu", blockNativeGameTouch);
    document.addEventListener("touchstart", blockNativeGameTouch, { passive: false });
    document.addEventListener("touchmove", blockNativeGameTouch, { passive: false });
}


window.onload = function() {
    townLoadTraceMark('town_onload_start', null, true);
    showTownArrivalLoading();

    canvas = document.getElementById('game-canvas');
    ctx = canvas.getContext('2d');
    applyDeveloperModeVisibility();
    setupTouchSelectionGuards();
    if (typeof refreshTownContent === 'function') refreshTownContent();
    window.addEventListener('resize', resizeCanvas);

    if (window.visualViewport) {
        window.visualViewport.addEventListener('resize', resizeCanvas);
        window.visualViewport.addEventListener('scroll', resizeCanvas);
    }

    resizeCanvas();

    var registryValidation = validateTownSceneRegistry();
    if (!registryValidation.ok) {
        failTownSceneBoot(currentScene, registryValidation.errors);
        return;
    }

    window.YUMANIWA_EDITOR_SESSION.freeze(window.TOWN_SCENE_MAPS);

    if (!applyTownSceneDefinition(currentScene, 'default')) {
        failTownSceneBoot(currentScene, lastTownSceneValidationErrors);
        return;
    }

    preloadTownSceneBackgrounds();
    loadPlayerSprites();

    setupEvents();
    setupCompactTownController();
    setupInteractionHintButton();
    setupEditorEvents();
    markEditorExportCopied();
    setupMessageLayerEvents();
    setupWorkPlayerEvents();

    // ?work=midnight-cola / ?place=tomogushi_alley_map などの直リンクを処理する。
    // setupWorkPlayerEvents の後に呼ぶことで、戻るボタンや iframe の準備完了後に開ける。
    openInitialTownRouteFromUrl();
    window.TownRoutes?.boot();

    startTownLoop();

    setTimeout(function() {
        updateCurrentArea();
        updateInteractionHint();
    }, 500);

    townLoadTraceMark('town_onload_end', null, true);
};

function resizeCanvas() {
    townClock.forceDraw = true;
    applyTownPageFrameStyle();
    updateTownCameraZoomForViewport();

    updateCurrentGameViewSizeFromScreen();

    if (canvas.width !== GAME_VIEW_W) canvas.width = GAME_VIEW_W;
    if (canvas.height !== getCurrentGameViewH()) canvas.height = getCurrentGameViewH();

    applyCanvasDisplaySize();

    if (ctx) {
        ctx.imageSmoothingEnabled = false;
    }

    if (typeof updateInteractionHint === "function") {
        updateInteractionHint();
    }
}



function loadPlayerSprites() {
    var poses = ['stand', 'walk'];
    var dirs = ['down', 'left', 'up', 'right'];

    for (var p = 0; p < poses.length; p++) {
        for (var d = 0; d < dirs.length; d++) {
            var pose = poses[p];
            var dir = dirs[d];
            var image = new Image();

            image.src = window.townPixel?.localAsset(PLAYER_SPRITE_PATHS[pose][dir]) || PLAYER_SPRITE_PATHS[pose][dir];
            playerSprites[pose][dir] = image;
        }
    }
}

function drawFallbackPlayer(px, py) {
    ctx.fillStyle = '#f4c2c2';
    ctx.fillRect(px + 2, py - 8, 12, 12);
    ctx.fillStyle = '#4a90e2';
    ctx.fillRect(px, py + 4, 16, 12);
    ctx.fillStyle = '#ffffff';

    if (player.dir === 'down') {
        ctx.fillRect(px + 3, py - 4, 3, 3);
        ctx.fillRect(px + 10, py - 4, 3, 3);
    } else if (player.dir === 'left') {
        ctx.fillRect(px + 1, py - 4, 3, 3);
    } else if (player.dir === 'right') {
        ctx.fillRect(px + 12, py - 4, 3, 3);
    }
}

function updatePlayerWalkAnimation(movedDistance) {
    if (!player.isMoving) {
        player.walkDistance = 0;
        player.walkFrame = 0;
        player.walkWasMoving = false;
        return;
    }

    // 動き始めた最初のフレームから walk を出す。
    if (!player.walkWasMoving) {
        player.walkWasMoving = true;
        player.walkPhase = 0;
        player.walkFrame = 1;
        player.walkDistance = 0;
        return;
    }

    player.walkDistance += Math.max(0, movedDistance || 0);

    while (player.walkDistance >= PLAYER_WALK_STEP_PX) {
        player.walkDistance -= PLAYER_WALK_STEP_PX;
        player.walkPhase = (player.walkPhase + 1) % 4;
        player.walkFrame = player.walkFrame === 0 ? 1 : 0;
    }
}

function getPlayerSpritePose() {
    if (!player.isMoving) return 'stand';
    return player.walkFrame === 1 ? 'walk' : 'stand';
}

function drawPlayerSprite(px, py) {
    var pose = getPlayerSpritePose();
    var sprite = window.townWalkingCell?.(player.dir) || (playerSprites[pose] && playerSprites[pose][player.dir]);

    if (!sprite || !sprite.complete || !sprite.naturalWidth) {
        drawFallbackPlayer(px, py);
        return;
    }

    // PNGの自然な縦横比を維持する。
    // 正方形PNGなら32×32、縦長PNGなら自然に縦長のまま描かれる。
    var drawH = PLAYER_SPRITE_DRAW.height;
    var sourceRatio = sprite.naturalWidth / sprite.naturalHeight;
    var drawW = Math.round(drawH * sourceRatio);

    // 足元を従来の16pxプレイヤー枠の下端に合わせる。
    var drawX = Math.round(px + (player.w - drawW) / 2);
    var drawY = Math.round(py + player.h - drawH);

    ctx.save();
    ctx.imageSmoothingEnabled = false;
    drawTownImage(sprite, drawX, drawY, drawW, drawH, '@player');
    ctx.restore();
}


function cloneCollisionGrid(source) {
    var copied = [];
    var grid = source || [];

    for (var y = 0; y < grid.length; y++) {
        copied.push(grid[y].slice());
    }

    return copied;
}

function initGrid() {
    var session = window.YUMANIWA_EDITOR_SESSION.current();
    baseCollisionGrid = session && activeTownSceneDef === session.draft
        ? session.draft.fixedCollisionGrid
        : window.YUMANIWA_EDITOR_SESSION.gridFromScene(activeTownSceneDef);
    rebuildCollisionGridFromBase();
}

function rebuildCollisionGridFromBase() {
    collisionGrid = cloneCollisionGrid(baseCollisionGrid);
    applyTownPartCollisionToGrid(collisionGrid);
    carveTownEdgeWarpTiles(activeTownSceneDef);
    window.townPixel?.refreshDetails();
}

function getPlayerTile() {
    var hitbox = getPlayerHitbox(player.x, player.y);
    var cx = hitbox.x + hitbox.w / 2;
    var cy = hitbox.y + hitbox.h / 2;
    return {
        x: Math.floor(cx / TILE_SIZE),
        y: Math.floor(cy / TILE_SIZE)
    };
}

function getTownDevTileText(tile) {
    if (!tile) return "-";
    return "x=" + tile.x + ", y=" + tile.y;
}

function updateTownDevInfo(tile) {
    if (!debugMode && !isEditMode) return;

    var coord = document.getElementById("coord-display");
    if (!coord) return;

    var playerTile = getPlayerTile();
    var sceneTitle = currentScene;
    var def = getTownSceneDefinition(currentScene);

    if (def && def.title) {
        sceneTitle = currentScene + " / " + def.title;
    }

    coord.innerText =
        "map: " + sceneTitle +
        " ｜ player: " + getTownDevTileText(playerTile) +
        " ｜ tile: " + getTownDevTileText(tile || currentHoverTile);
}

function drawTownDevGridLabels(cam) {
    ctx.save();

    ctx.font = "bold 7px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    for (var x = 0; x < MAP_WIDTH; x++) {
        if (x % 2 !== 0 && x !== MAP_WIDTH - 1) continue;

        ctx.fillStyle = "rgba(0,0,0,0.55)";
        ctx.fillRect(x * TILE_SIZE + 1, 1, TILE_SIZE - 2, 8);

        ctx.fillStyle = "rgba(255,255,255,0.88)";
        ctx.fillText(String(x), x * TILE_SIZE + TILE_SIZE / 2, 5);
    }

    ctx.textAlign = "left";

    for (var y = 0; y < MAP_HEIGHT; y++) {
        if (y % 2 !== 0 && y !== MAP_HEIGHT - 1) continue;

        ctx.fillStyle = "rgba(0,0,0,0.55)";
        ctx.fillRect(1, y * TILE_SIZE + 1, 12, TILE_SIZE - 2);

        ctx.fillStyle = "rgba(255,255,255,0.88)";
        ctx.fillText(String(y), 3, y * TILE_SIZE + TILE_SIZE / 2);
    }

    ctx.restore();
}

function drawTownDevTileCallout(tile) {
    if (!tile) return;

    var label = "x=" + tile.x + " y=" + tile.y;
    var px = tile.x * TILE_SIZE;
    var py = tile.y * TILE_SIZE;

    ctx.save();

    ctx.fillStyle = "rgba(255, 165, 0, 0.78)";
    ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);

    ctx.fillStyle = "rgba(0,0,0,0.78)";
    ctx.fillRect(px + 2, py - 12, Math.max(42, label.length * 6), 11);

    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 8px sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(label, px + 5, py - 6);

    ctx.restore();
}

function drawTownDevOverlay(cam) {
    ctx.strokeStyle = "rgba(255, 255, 255, 0.28)";
    ctx.lineWidth = 1;

    for (var gx = 0; gx <= cam.mapPixelW; gx += TILE_SIZE) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, cam.mapPixelH);
        ctx.stroke();
    }

    for (var gy = 0; gy <= cam.mapPixelH; gy += TILE_SIZE) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(cam.mapPixelW, gy);
        ctx.stroke();
    }

    // 通行可能エリア
    ctx.fillStyle = "rgba(0, 120, 255, 0.20)";
    for (var y1 = 0; y1 < MAP_HEIGHT; y1++) {
        for (var x1 = 0; x1 < MAP_WIDTH; x1++) {
            if (collisionGrid[y1][x1] === 1) {
                ctx.fillRect(x1 * TILE_SIZE, y1 * TILE_SIZE, TILE_SIZE, TILE_SIZE);
            }
        }
    }

    // 通行不可エリア
    ctx.fillStyle = "rgba(255, 0, 0, 0.28)";
    for (var y2 = 0; y2 < MAP_HEIGHT; y2++) {
        for (var x2 = 0; x2 < MAP_WIDTH; x2++) {
            if (collisionGrid[y2][x2] === 2) {
                ctx.fillRect(x2 * TILE_SIZE, y2 * TILE_SIZE, TILE_SIZE, TILE_SIZE);
            }
        }
    }

    // 調べる場所
    ctx.fillStyle = "rgba(255, 230, 0, 0.42)";
    for (var k = 0; k < triggers.length; k++) {
        var t = triggers[k];
        if (!t || !t.area) continue;

        ctx.fillRect(
            t.area.x * TILE_SIZE,
            t.area.y * TILE_SIZE,
            t.area.w * TILE_SIZE,
            t.area.h * TILE_SIZE
        );

        ctx.fillStyle = "rgba(0,0,0,0.70)";
        ctx.fillRect(t.area.x * TILE_SIZE + 1, t.area.y * TILE_SIZE + 1, Math.min(72, Math.max(28, String(t.label || t.id || "").length * 7)), 11);

        ctx.fillStyle = "#fff7b0";
        ctx.font = "bold 8px sans-serif";
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        ctx.fillText(String(t.label || t.id || "trigger"), t.area.x * TILE_SIZE + 4, t.area.y * TILE_SIZE + 6);

        ctx.fillStyle = "rgba(255, 230, 0, 0.42)";
    }

    // エリア名
    for (var a = 0; a < areaZones.length; a++) {
        var z = areaZones[a].area;
        ctx.fillStyle = "rgba(180, 80, 255, 0.16)";
        ctx.fillRect(z.x * TILE_SIZE, z.y * TILE_SIZE, z.w * TILE_SIZE, z.h * TILE_SIZE);

        ctx.fillStyle = "#ffffff";
        ctx.font = "10px sans-serif";
        ctx.textAlign = "left";
        ctx.textBaseline = "alphabetic";
        ctx.fillText(areaZones[a].title, z.x * TILE_SIZE + 2, z.y * TILE_SIZE + 10);
    }

    drawTownDevGridLabels(cam);
    if (window.YUMANIWA_CREATION_DRAFT && window.YUMANIWA_CREATION_DRAFT.activeMode()) window.YUMANIWA_CREATION_DRAFT.overlay();
    else drawTownPartEditorOverlay();

    if (isEditMode) {
        if (editStep === 1 && currentHoverTile) {
            var minX = Math.min(editStartX, currentHoverTile.x);
            var minY = Math.min(editStartY, currentHoverTile.y);
            var w = Math.max(editStartX, currentHoverTile.x) - minX + 1;
            var h = Math.max(editStartY, currentHoverTile.y) - minY + 1;

            ctx.fillStyle = "rgba(0, 255, 255, 0.36)";
            ctx.fillRect(minX * TILE_SIZE, minY * TILE_SIZE, w * TILE_SIZE, h * TILE_SIZE);
        }

        if (currentHoverTile && editStep === 0 && editTarget === "blockedPoints") {
            drawTownDevTileCallout(currentHoverTile);
        } else if (editStep === 1) {
            drawTownDevTileCallout({ x: editStartX, y: editStartY });
        }
    } else if (currentHoverTile) {
        drawTownDevTileCallout(currentHoverTile);
    }

    updateTownDevInfo(currentHoverTile);
}


function isWalkableTile(tx, ty) {
    if (tx < 0 || tx >= MAP_WIDTH || ty < 0 || ty >= MAP_HEIGHT) return false;
    return collisionGrid[ty][tx] === 1 && (!usesPixelMap() || !window.townPixel.blocked(tx,ty));
}

// A retained editor session owns rendering, hit testing and paths until it ends.
// The original runtime remains usable while the optional pixel layer loads.
function usesPixelMap() {
    return !!window.townPixel && !debugMode && !isEditMode &&
        !window.YUMANIWA_EDITOR_SESSION.current() && !window.townPixel.failed?.(activeTownSceneDef?.id);
}
function findPath(startX,startY,goalX,goalY) {
    const route = usesPixelMap() ? window.townPixel.path : tileRoute;
    return route(startX,startY,goalX,goalY);
}

function tileRoute(startX, startY, goalX, goalY) {
    if (!isWalkableTile(goalX, goalY)) return null;
    if (startX === goalX && startY === goalY) return [];

    var queue = [{ x: startX, y: startY, path: [] }];
    var visited = [];
    for (var y = 0; y < MAP_HEIGHT; y++) {
        var row = [];
        for (var x = 0; x < MAP_WIDTH; x++) row.push(false);
        visited.push(row);
    }
    visited[startY][startX] = true;

    var dirs = [{ dx: 0, dy: -1 }, { dx: 0, dy: 1 }, { dx: -1, dy: 0 }, { dx: 1, dy: 0 }];

    while (queue.length > 0) {
        var cur = queue.shift();
        
        if (cur.x === goalX && cur.y === goalY) {
            return cur.path;
        }

        for (var i = 0; i < dirs.length; i++) {
            var nx = cur.x + dirs[i].dx;
            var ny = cur.y + dirs[i].dy;

            if (isWalkableTile(nx, ny) && !visited[ny][nx] && (!usesPixelMap() || window.townPixel.detailEdge(cur.x,cur.y,nx,ny))) {
                visited[ny][nx] = true;
                var newPath = cur.path.slice();
                newPath.push({ x: nx, y: ny });
                queue.push({ x: nx, y: ny, path: newPath });
            }
        }
    }
    return null;
}

function isTileInsideRectWithPadding(tileX, tileY, rect, padding) {
    if (!rect) return false;

    var p = padding || 0;
    return (
        tileX >= rect.x - p &&
        tileX < rect.x + rect.w + p &&
        tileY >= rect.y - p &&
        tileY < rect.y + rect.h + p
    );
}

function getTriggerCenterTile(trigger) {
    var area = trigger && trigger.area ? trigger.area : { x: 0, y: 0, w: 1, h: 1 };

    return {
        x: area.x + area.w / 2,
        y: area.y + area.h / 2
    };
}

function getTileDistanceToTriggerCenter(tileX, tileY, trigger) {
    var center = getTriggerCenterTile(trigger);
    var dx = (tileX + 0.5) - center.x;
    var dy = (tileY + 0.5) - center.y;

    return Math.sqrt(dx * dx + dy * dy);
}

// The ghost can be walked through. Approach from one side, but allow
// conversation on the same tile when the player walks there manually.
function ghostTileDistance(x, y, area) {
    var dx = Math.max(area.x - x, x - (area.x + area.w - 1), 0);
    var dy = Math.max(area.y - y, y - (area.y + area.h - 1), 0);
    return dx + dy;
}

function findApproachTileForTrigger(trigger) {
    if(trigger?.door){
        const tile={x:trigger.area.x,y:7},at=getPlayerTile();
        const path=findPath(at.x,at.y,tile.x,tile.y);
        return path?{tile,path}:null;
    }
    if (!trigger || !trigger.area) return null;

    var startTile = getPlayerTile();
    if (trigger.id === 'shinpo_board_trigger') {
        const front = shinpoFront(trigger);
        if (front) {
            const path = findPath(startTile.x, startTile.y, front.tile.x, front.tile.y);
            if (path) return {tile:front.tile, path};
        }
    }
    var best = null;
    var bestScore = Infinity;

    // まずは対象のすぐ周囲。無理なら少しだけ広げる。
    for (var radius = 1; radius <= 3; radius++) {
        var minX = trigger.area.x - radius;
        var maxX = trigger.area.x + trigger.area.w + radius - 1;
        var minY = trigger.area.y - radius;
        var maxY = trigger.area.y + trigger.area.h + radius - 1;

        for (var y = minY; y <= maxY; y++) {
            for (var x = minX; x <= maxX; x++) {
                if (!isWalkableTile(x, y) || !isTileInsideRectWithPadding(x, y, trigger.area, 2)) continue;

                if (isDedicatedGhostTrigger(trigger) && ghostTileDistance(x, y, trigger.area) !== 1) continue;
                var path = findPath(startTile.x, startTile.y, x, y);
                if (!path) continue;

                var distanceToTrigger = getTileDistanceToTriggerCenter(x, y, trigger);
                var pathLength = path.length;

                // 近くて、移動距離も短い場所を選ぶ。
                var score = pathLength * 10 + distanceToTrigger;

                if (score < bestScore) {
                    bestScore = score;
                    best = {
                        tile: { x: x, y: y },
                        path: path
                    };
                }
            }
        }

        if (best) return best;
    }

    return null;
}

function faceTrigger(trigger) {
    if(trigger?.door){player.dir='up';return;}
    if (!trigger || !trigger.area) return;

    var playerTile = getPlayerTile();
    var px = playerTile.x + 0.5;
    var py = playerTile.y + 0.5;

    var left = trigger.area.x;
    var right = trigger.area.x + trigger.area.w;
    var top = trigger.area.y;
    var bottom = trigger.area.y + trigger.area.h;

    var dx = 0;
    var dy = 0;

    // 対象の横幅・縦幅の内側にいる場合は、その軸の差分を0にする。
    // これで掲示板のような横長オブジェクトの下に立った時、横ではなく上を向きやすくなる。
    if (px < left) {
        dx = left - px;
    } else if (px > right) {
        dx = right - px;
    }

    if (py < top) {
        dy = top - py;
    } else if (py > bottom) {
        dy = bottom - py;
    }

    if (Math.abs(dx) > Math.abs(dy)) {
        player.dir = dx > 0 ? "right" : "left";
    } else if (Math.abs(dy) > 0.01) {
        player.dir = dy > 0 ? "down" : "up";
    } else {
        // 完全に重なっているような特殊ケースでは、従来どおり中心を見る。
        var center = getTriggerCenterTile(trigger);
        var cdx = center.x - px;
        var cdy = center.y - py;

        if (Math.abs(cdx) > Math.abs(cdy)) {
            player.dir = cdx > 0 ? "right" : "left";
        } else if (Math.abs(cdy) > 0.01) {
            player.dir = cdy > 0 ? "down" : "up";
        }
    }

    player.isMoving = false;
    player.walkFrame = 0;
    player.walkDistance = 0;
    player.walkWasMoving = false;
}


function isPlayerNearTrigger(trigger) {
    if(trigger?.door)return window.townPixel.atDoor(trigger.door);
    if (!trigger || !trigger.area) return false;

    var tile = getPlayerTile();
    if (isDedicatedGhostTrigger(trigger)) return ghostTileDistance(tile.x, tile.y, trigger.area) <= 1;
    return isTileInsideRectWithPadding(tile.x, tile.y, trigger.area, 2);
}

// ==========================================
// 3. カメラ計算
// ==========================================
function getCamera() {
    var pixelSnap = getTownPixelSnapSettings(GAME_CAMERA_ZOOM);
    var zoom = pixelSnap.zoom;
    var viewW = GAME_VIEW_W / zoom;
    var viewH = pixelSnap.frame
        ? pixelSnap.frame.height * pixelSnap.dpr / pixelSnap.physicalPixelsPerWorld
        : getCurrentGameViewH() / zoom;
    var mapPixelW = MAP_WIDTH * TILE_SIZE;
    var mapPixelH = MAP_HEIGHT * TILE_SIZE;

    var cameraX = (player.x + player.w / 2) - (viewW / 2);
    var cameraY = (player.y + player.h / 2) - (viewH / 2);

    if (viewW > mapPixelW) {
        cameraX = -(viewW - mapPixelW) / 2;
    } else {
        if (cameraX < 0) cameraX = 0;
        if (cameraX > mapPixelW - viewW) cameraX = mapPixelW - viewW;
    }

    if (viewH > mapPixelH) {
        cameraY = -(viewH - mapPixelH) / 2;
    } else {
        if (cameraY < 0) cameraY = 0;
        if (cameraY > mapPixelH - viewH) cameraY = mapPixelH - viewH;
    }

    // 最終物理pixel上で camera origin を整数位置へ固定する。
    // これにより、歩行・斜め移動時に同じWORLD OBJECTの1px線が
    // 2px/3pxなどへフレームごとに揺れる現象を抑える。
    if (pixelSnap.enabled) {
        if (viewW > mapPixelW) {
            cameraX = snapTownCameraCoordToPhysicalPixel(
                cameraX,
                pixelSnap.physicalPixelsPerWorld
            );
        } else {
            cameraX = snapTownCameraCoordToPhysicalPixel(
                cameraX,
                pixelSnap.physicalPixelsPerWorld,
                0,
                mapPixelW - viewW
            );
        }

        if (viewH > mapPixelH) {
            cameraY = snapTownCameraCoordToPhysicalPixel(
                cameraY,
                pixelSnap.physicalPixelsPerWorld
            );
        } else {
            cameraY = snapTownCameraCoordToPhysicalPixel(
                cameraY,
                pixelSnap.physicalPixelsPerWorld,
                0,
                mapPixelH - viewH
            );
        }
    }

    // 開発時に Console から現在の最終pixel倍率を確認できる。
    window.YUMANIWA_PIXEL_SNAP_STATE = {
        enabled: pixelSnap.enabled,
        integerScaleApplied: pixelSnap.integerScaleApplied,
        baseZoom: pixelSnap.baseZoom,
        zoom: zoom,
        dpr: pixelSnap.dpr,
        displayPhysicalWidth: pixelSnap.displayPhysicalWidth,
        physicalPixelsPerCanvasPx: pixelSnap.physicalPixelsPerCanvasPx,
        physicalPixelsPerWorld: pixelSnap.physicalPixelsPerWorld,
        zoomCorrection: pixelSnap.zoomCorrection,
        cameraX: cameraX,
        cameraY: cameraY
    };

    return {
        zoom: zoom,
        viewW: viewW,
        viewH: viewH,
        cameraX: cameraX,
        cameraY: cameraY,
        mapPixelW: mapPixelW,
        mapPixelH: mapPixelH,
        pixelSnap: pixelSnap
    };
}



// ==========================================
// 4-A. PC向けRPGメニュー操作
// ==========================================
function isDestinationSceneOpen() {
    var sceneContainer = document.getElementById('scene-container');
    return !!(
        sceneContainer &&
        sceneContainer.style.display !== 'none' &&
        !isTownScene(currentScene) &&
        !isWorkPlayerOpen &&
        !isStationGuideMapOpen
    );
}

function getRpgMenuButtons() {
    var sceneContainer = document.getElementById('scene-container');
    if (!sceneContainer || sceneContainer.style.display === 'none') return [];

    var nodes = sceneContainer.querySelectorAll('.rpg-menu-item');
    var buttons = [];

    for (var i = 0; i < nodes.length; i++) {
        var el = nodes[i];
        if (!el.disabled && el.offsetParent !== null) {
            buttons.push(el);
        }
    }

    return buttons;
}

function setRpgMenuCursorIndex(nextIndex, shouldFocus) {
    var buttons = getRpgMenuButtons();
    if (buttons.length === 0) {
        rpgMenuCursorIndex = 0;
        return;
    }

    if (!isFinite(nextIndex)) nextIndex = 0;

    while (nextIndex < 0) nextIndex += buttons.length;
    nextIndex = nextIndex % buttons.length;
    rpgMenuCursorIndex = nextIndex;

    for (var i = 0; i < buttons.length; i++) {
        var selected = i === rpgMenuCursorIndex;
        buttons[i].classList.toggle('rpg-menu-selected', selected);
        buttons[i].setAttribute('aria-selected', selected ? 'true' : 'false');
        buttons[i].setAttribute('tabindex', selected ? '0' : '-1');
    }

    if (shouldFocus && buttons[rpgMenuCursorIndex]) {
        try {
            buttons[rpgMenuCursorIndex].focus({ preventScroll: true });
        } catch (err) {
            buttons[rpgMenuCursorIndex].focus();
        }

        if (buttons[rpgMenuCursorIndex].scrollIntoView) {
            buttons[rpgMenuCursorIndex].scrollIntoView({ block: 'nearest' });
        }
    }
}

function resetRpgMenuCursor() {
    rpgMenuCursorIndex = 0;
    window.requestAnimationFrame(function() {
        setRpgMenuCursorIndex(0, townKeyboardNavigation && isDestinationSceneOpen() &&
            destinationViewMode !== 'note_rack');
    });
}

function moveRpgMenuCursor(delta) {
    setRpgMenuCursorIndex(rpgMenuCursorIndex + delta, true);
}

function activateRpgMenuCursor() {
    var buttons = getRpgMenuButtons();
    if (buttons.length === 0) return;
    var index = Math.max(0, Math.min(rpgMenuCursorIndex, buttons.length - 1));
    buttons[index].click();
}

function backFromRpgMenu() {
    if (destinationViewMode === 'message') {
        returnDestinationMenu();
        return;
    }

    backToDestinationReturnScene(currentDestinationId);
}

function handleRpgMenuKeyboard(e) {
    if (!isDestinationSceneOpen() || isEditMode || debugMode) return false;

    var key = e.key;

    if (
        currentDestinationId === "leisure_catalog" &&
        destinationViewMode === "work_guide" &&
        window.YUMANIWA_WORK_GUIDE &&
        typeof window.YUMANIWA_WORK_GUIDE.handleKeyboard === "function" &&
        window.YUMANIWA_WORK_GUIDE.handleKeyboard(e)
    ) {
        return true;
    }

    // 新報は紙面、目録、掲示板の順に閉じ、駅前の掲示板正面へ戻す
    if (destinationViewMode === 'note_rack') {
        if (key === 'Escape' || key === 'Backspace' || key === 'ArrowLeft') {
            e.preventDefault();
            e.stopPropagation();
            const board = document.querySelector('#scene-container iframe[data-articles]');
            if (board?.closest('[inert]') || !board?.contentWindow?.closeShinpoLayer?.()) backToDestinationReturnScene(currentDestinationId);
            return true;
        }
        return false;
    }

    if (key === 'ArrowUp' || key === 'w' || key === 'W' || key === 'k' || key === 'K') {
        e.preventDefault();
        e.stopPropagation();
        moveRpgMenuCursor(-1);
        return true;
    }

    if (key === 'ArrowDown' || key === 's' || key === 'S' || key === 'j' || key === 'J') {
        e.preventDefault();
        e.stopPropagation();
        moveRpgMenuCursor(1);
        return true;
    }

    if (key === 'Enter' || key === ' ' || key === 'z' || key === 'Z' || key === 'ArrowRight') {
        e.preventDefault();
        e.stopPropagation();
        activateRpgMenuCursor();
        return true;
    }

    if (key === 'Escape' || key === 'Backspace' || key === 'x' || key === 'X' || key === 'ArrowLeft') {
        e.preventDefault();
        e.stopPropagation();
        backFromRpgMenu();
        return true;
    }

    return false;
}


function setupRpgMenuPointerSelection(sceneContainer) {
    if (!sceneContainer || sceneContainer.dataset.rpgCursorReady === 'true') return;
    sceneContainer.dataset.rpgCursorReady = 'true';

    function selectFromPointer(e) {
        var target = e.target;
        if (!target || !target.closest) return;

        var button = target.closest('.rpg-menu-item');
        if (!button || !sceneContainer.contains(button)) return;

        var buttons = getRpgMenuButtons();
        for (var i = 0; i < buttons.length; i++) {
            if (buttons[i] === button) {
                setRpgMenuCursorIndex(i, false);
                break;
            }
        }
    }

    sceneContainer.addEventListener('pointermove', selectFromPointer);
    sceneContainer.addEventListener('focusin', selectFromPointer);
}

// ==========================================
// 4. 入力イベント
// ==========================================

function setupInteractionHintButton() {
    var hint = document.getElementById("interaction-hint");

    if (!hint || hint.dataset.buttonReady === "true") {
        return;
    }

    hint.dataset.buttonReady = "true";
    hint.setAttribute("role", "button");
    hint.setAttribute("tabindex", "0");

    var pointerPressed = false;
    var activePointerId = null;
    var lastActionTime = 0;

    function canUseHint() {
        return (
            hint.classList.contains("visible") &&
            !isMessageOpen &&
            !isEditMode &&
            !debugMode &&
            isTownScene(currentScene)
        );
    }

    function activateHint(e) {
        if (!canUseHint()) return;

        if (e) {
            e.preventDefault();
            e.stopPropagation();
        }

        var now = Date.now();
        if (now - lastActionTime < 350) {
            return;
        }
        lastActionTime = now;


        window.YUMANIWA_TOWN_INTERACTION.handleAction();
    }

    function beginPress(e) {
        if (!canUseHint()) return;

        e.preventDefault();
        e.stopPropagation();

        pointerPressed = true;
        activePointerId = e.pointerId;
        hint.classList.add("hint-pressed");

        if (
            hint.setPointerCapture &&
            e.pointerId !== undefined
        ) {
            try {
                hint.setPointerCapture(e.pointerId);
            } catch (err) {}
        }
    }

    function finishPress(e) {
        if (
            activePointerId !== null &&
            e.pointerId !== undefined &&
            e.pointerId !== activePointerId
        ) {
            return;
        }

        var shouldActivate = pointerPressed && canUseHint();

        pointerPressed = false;
        activePointerId = null;
        hint.classList.remove("hint-pressed");

        if (shouldActivate) {
            activateHint(e);
        }
    }

    function cancelPress(e) {
        pointerPressed = false;
        activePointerId = null;
        hint.classList.remove("hint-pressed");

        if (e) {
            e.preventDefault();
            e.stopPropagation();
        }
    }

    townPressResets.push(cancelPress);
    hint.addEventListener(
        "pointerdown",
        beginPress,
        { passive: false }
    );

    hint.addEventListener(
        "pointerup",
        finishPress,
        { passive: false }
    );

    hint.addEventListener(
        "pointercancel",
        cancelPress,
        { passive: false }
    );

    hint.addEventListener(
        "lostpointercapture",
        cancelPress,
        { passive: false }
    );

    // pointerイベントに対応しない環境向けの保険。
    // pointerup直後のclickはactivateHint内の時間判定で二重実行を防ぐ。
    hint.addEventListener("click", function(e) {
        activateHint(e);
    });

    hint.addEventListener("keydown", function(e) {
        if (e.key !== "Enter" && e.key !== " ") {
            return;
        }

        activateHint(e);
    });
}


function setupCompactTownController() {
    var actionButton = document.getElementById("btn-action");
    var actionButtons = document.getElementById("action-btns");

    // 独立アクションボタンは使わない。
    // 操作は、十字キーの上に表示される案内そのものへ集約する。
    if (actionButton) {
        actionButton.disabled = true;
        actionButton.classList.remove("compact-action-button");
        actionButton.classList.remove("action-ready");
        actionButton.setAttribute("aria-hidden", "true");
        actionButton.setAttribute("tabindex", "-1");
    }

    if (actionButtons) {
        actionButtons.setAttribute("aria-hidden", "true");
    }
}

var townKeyboardNavigation = false;
function restoreTownHintFocus() {
    if (!townKeyboardNavigation || !canControlTownPlayer()) return;
    const hint = document.getElementById('interaction-hint');
    if (hint?.classList.contains('visible') && !hint.inert) hint.focus({preventScroll:true});
}

function setupEvents() {
    document.addEventListener('keydown', () => { townKeyboardNavigation = true; }, true);
    document.addEventListener('pointerdown', () => { townKeyboardNavigation = false; }, true);
    window.addEventListener('keydown', function(e) {
        if (e.defaultPrevented || isStationGuideMapOpen || window.YUMANIWA_TOWN_TRANSITION.isActive()) return;
        const activate = e.key === 'Enter' || e.key === ' ';
        // Native activation belongs to the focused control, never the street behind it.
        if (activate && e.target.closest?.('button,a,input,textarea,select,[contenteditable]')) return;
        if (handleRpgMenuKeyboard(e)) return;
        if (window.YUMANIWA_CREATION_DRAFT && window.YUMANIWA_CREATION_DRAFT.handleKeyboard(e)) return;
        if (
            isEditMode &&
            editTarget === 'props' &&
            handlePartEditorKeyboard(e)
        ) {
            return;
        }

        keys[e.key] = true;
        if (['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','w','W','a','A','s','S','d','D'].indexOf(e.key) !== -1) {
            window.YUMANIWA_TOWN_INTERACTION.cancel();
        }

        if (
            DEV_MODE_ENABLED &&
            (
                e.key === 'g' ||
                e.key === 'G' ||
                e.key === 'd' ||
                e.key === 'D'
            )
        ) {
            toggleDebugMode();
        }

        if (e.key === 'Escape') {
            if (isWorkPlayerOpen) {
                closeWorkPlayer();
                return;
            }

            closeMessage();

            if (!isTownScene(currentScene)) {
                changeScene('station_plaza');
            }

            pendingWarp = null;
        }

        if (activate && window.YUMANIWA_TOWN_INTERACTION.handleAction()) {
            // The action may already have moved focus onto a new button.
            e.preventDefault();
        }
    });

    window.addEventListener(
        'keyup',
        function(e) {
            keys[e.key] = false;
        }
    );

    window.addEventListener("blur", releaseTownInput);

    function stopProp(e) {
        e.stopPropagation();
    }

    function bindDpadButton(id, dir) {
        var el = document.getElementById(id);
        if (!el) return;

        function press(e) {
            e.preventDefault();
            e.stopPropagation();

            if (
                isMessageOpen ||
                isEditMode ||
                debugMode ||
                !isTownScene(currentScene)
            ) {
                return;
            }

            window.YUMANIWA_TOWN_INTERACTION.cancel();
            // A short press can end before the next animation frame.
            if (canControlTownPlayer() && tryTownEdgeWarp(dir)) return;
            dpad[dir] = true;
            el.classList.add("pressed");

            if (
                el.setPointerCapture &&
                e.pointerId !== undefined
            ) {
                try {
                    el.setPointerCapture(e.pointerId);
                } catch (err) {}
            }
        }

        function release(e) {
            if (e) {
                e.preventDefault();
                e.stopPropagation();
            }

            dpad[dir] = false;
            el.classList.remove("pressed");

            if (
                el.releasePointerCapture &&
                e &&
                e.pointerId !== undefined
            ) {
                try {
                    el.releasePointerCapture(e.pointerId);
                } catch (err) {}
            }
        }

        el.addEventListener("click", function(e) {
            if (e.detail !== 0 || !canControlTownPlayer() || debugMode) return;
            window.YUMANIWA_TOWN_INTERACTION.cancel();
            if (!tryTownEdgeWarp(dir)) dpadStep = dir;
        });

        el.addEventListener(
            "pointerdown",
            press,
            { passive: false }
        );

        el.addEventListener(
            "pointerup",
            release,
            { passive: false }
        );

        el.addEventListener(
            "pointercancel",
            release,
            { passive: false }
        );

        el.addEventListener(
            "lostpointercapture",
            release,
            { passive: false }
        );
    }

    bindDpadButton("btn-up", "up");
    bindDpadButton("btn-down", "down");
    bindDpadButton("btn-left", "left");
    bindDpadButton("btn-right", "right");

    // Keep the four direction buttons exclusive. In the transparent gaps
    // and outer thumb rest, allow a direct hit on an exhibit, never a walk.
    const pad = document.getElementById("dpad");
    pad.addEventListener("pointerdown", function(e) {
        if (e.target !== pad || !usesPixelMap() || !canControlTownPlayer()) return;
        e.preventDefault();
        const tile = getPointerTile(e);
        if (tile) window.townPixel.touchTown(tile, { objectsOnly: true });
    }, { passive: false });

    var actionButton =
        document.getElementById("btn-action");

    if (actionButton) {
        var lastActionButtonTime = 0;

        function activateActionButton(e) {
            if (e) {
                e.preventDefault();
                e.stopPropagation();
            }

            // pointerupの直後にclickも発生した場合の二重実行を防ぐ。
            var now = Date.now();

            if (now - lastActionButtonTime < 350) {
                return;
            }

            lastActionButtonTime = now;


            window.YUMANIWA_TOWN_INTERACTION.handleAction();
        }

        actionButton.addEventListener(
            "pointerup",
            activateActionButton,
            { passive: false }
        );

        // PCや古いブラウザ向けの保険。
        actionButton.addEventListener(
            "click",
            activateActionButton
        );
    }

    function suppressCanvasNativeGesture(e) {
        e.preventDefault();
    }

    function applyNativeGestureSuppression(el) {
        if (!el) return;

        el.addEventListener(
            'selectstart',
            suppressCanvasNativeGesture,
            { passive: false }
        );

        el.addEventListener(
            'dragstart',
            suppressCanvasNativeGesture,
            { passive: false }
        );

        el.addEventListener(
            'contextmenu',
            suppressCanvasNativeGesture,
            { passive: false }
        );

        el.addEventListener(
            'touchstart',
            suppressCanvasNativeGesture,
            { passive: false }
        );

        el.addEventListener(
            'touchmove',
            suppressCanvasNativeGesture,
            { passive: false }
        );

        el.addEventListener(
            'gesturestart',
            suppressCanvasNativeGesture,
            { passive: false }
        );

        el.addEventListener(
            'gesturechange',
            suppressCanvasNativeGesture,
            { passive: false }
        );

        el.addEventListener(
            'gestureend',
            suppressCanvasNativeGesture,
            { passive: false }
        );
    }

    applyNativeGestureSuppression(canvas);
    applyNativeGestureSuppression(
        document.getElementById('mobile-controls')
    );
    applyNativeGestureSuppression(
        document.getElementById('dpad')
    );
    applyNativeGestureSuppression(
        document.getElementById('btn-action')
    );

    var dpadButtons =
        document.querySelectorAll('.dpad-btn');

    dpadButtons.forEach(function(btn) {
        applyNativeGestureSuppression(btn);
    });

    canvas.addEventListener(
        'pointerdown',
        function(e) {
            e.preventDefault();

            if (
                isMessageOpen ||
                !isTownScene(currentScene)
            ) {
                return;
            }

            if (window.YUMANIWA_CREATION_DRAFT && window.YUMANIWA_CREATION_DRAFT.pointerDown(e)) return;

            if (
                isEditMode &&
                editTarget === 'props'
            ) {
                handlePartEditorPointerDown(e);
                return;
            }

            var tappedTile = getPointerTile(e);
            if (!tappedTile) return;

            var tileX = tappedTile.x;
            var tileY = tappedTile.y;

            if (isEditMode) {
                document
                    .getElementById('clicked-coord')
                    .innerText =
                    "タップ: x=" +
                    tileX +
                    ", y=" +
                    tileY;

                currentHoverTile = {
                    x: tileX,
                    y: tileY
                };

                updateTownDevInfo(currentHoverTile);
                handleEditorTap(tileX, tileY);
                return;
            }

            if (debugMode) {
                document
                    .getElementById('clicked-coord')
                    .innerText =
                    "タップ: x=" +
                    tileX +
                    ", y=" +
                    tileY;

                currentHoverTile = {
                    x: tileX,
                    y: tileY
                };

                updateTownDevInfo(currentHoverTile);
                return;
            }

            if (usesPixelMap()) window.townPixel.touchTown(tappedTile);
            else window.YUMANIWA_TOWN_INTERACTION.requestTap(tileX, tileY);
        }
    );

    canvas.addEventListener(
        'pointermove',
        function(e) {
            e.preventDefault();

            if (window.YUMANIWA_CREATION_DRAFT && window.YUMANIWA_CREATION_DRAFT.pointerMove(e)) return;

            if (!debugMode && !isEditMode) {
                return;
            }

            if (
                isEditMode &&
                editTarget === 'props' &&
                partDragState
            ) {
                handlePartEditorPointerMove(e);
                return;
            }

            var hoverTile = getPointerTile(e);
            if (!hoverTile) return;

            currentHoverTile = {
                x: hoverTile.x,
                y: hoverTile.y
            };

            updateTownDevInfo(currentHoverTile);
        }
    );

    canvas.addEventListener(
        'pointerup',
        function () { finishPartEditorDrag(); if (window.YUMANIWA_CREATION_DRAFT) window.YUMANIWA_CREATION_DRAFT.finish(); }
    );

    canvas.addEventListener(
        'pointercancel',
        function () { finishPartEditorDrag(); if (window.YUMANIWA_CREATION_DRAFT) window.YUMANIWA_CREATION_DRAFT.finish(); }
    );

    canvas.addEventListener(
        'lostpointercapture',
        function () { finishPartEditorDrag(); if (window.YUMANIWA_CREATION_DRAFT) window.YUMANIWA_CREATION_DRAFT.finish(); }
    );
}



function setupMessageLayerEvents() {
    var msgWin = document.getElementById('message-window');
    var backdrop = document.getElementById('message-backdrop');

    function handleMessageTap(e) {
        e.preventDefault();
        e.stopPropagation();

        window.YUMANIWA_TOWN_INTERACTION.handleAction();
    }

    if (msgWin) {
        // The click following a hint tap can land on the newly opened dialog.
        var pressedInMessage = false;
        townPressResets.push(function() { pressedInMessage = false; });
        msgWin.addEventListener('pointerdown', function() { pressedInMessage = true; });
        msgWin.addEventListener('pointercancel', function() { pressedInMessage = false; });
        msgWin.addEventListener('pointerleave', function(e) {
            // Touch pointers also leave after a successful lift, before click.
            if (e.buttons) pressedInMessage = false;
        });
        msgWin.addEventListener('click', function(e) {
            var accept = pressedInMessage || e.detail === 0;
            pressedInMessage = false;
            if (accept) handleMessageTap(e);
        });
    }

    if (backdrop) {
        backdrop.addEventListener('pointerdown', handleMessageTap);
    }
}


function resetTownEditorTransientState() {
    if (window.YUMANIWA_CREATION_UI) window.YUMANIWA_CREATION_UI.refresh();
    editingPartIndex = -1;
    editingTriggerIndex = -1;
    editStep = 0;
    currentHoverTile = null;
    partDragState = null;
    editorHasUncopiedChanges = false;
    if (window.YUMANIWA_SPATIAL_EDITOR) window.YUMANIWA_SPATIAL_EDITOR.onTargetChanged();
}

function bindTownEditorDraft() {
    var session = window.YUMANIWA_EDITOR_SESSION.current();
    activeTownSceneDef = session.draft;
    triggers = session.draft.triggers;
    areaZones = session.draft.areaZones;
    baseCollisionGrid = session.draft.fixedCollisionGrid;
    // Rectangles are export representations, never a second editable owner.
    passableRects = []; blockedRects = []; blockedPoints = [];
    refreshTownPartDerivedData();
    currentAreaId = null;
}

function closeTownEditor() {
    finishPartEditorDrag();
    if (window.YUMANIWA_CREATION_DRAFT) window.YUMANIWA_CREATION_DRAFT.finish();
    window.YUMANIWA_TOWN_INTERACTION.cancel();
    pendingWarp = null;
    document.getElementById('editor-panel').style.display = 'none';
    var button = document.getElementById('btn-debug-toggle');
    if (button) button.style.display = DEV_MODE_ENABLED ? 'block' : 'none';
    isEditMode = false; debugMode = false;
    document.getElementById('debug-info').style.display = 'none';
    editStep = 0; currentHoverTile = null;
    editingPartIndex = -1;
    partDragState = null;
    refreshTownPartDerivedData();
    updatePartEditorSelectionUi();
    updateInteractionHint();
    updateControlVisibility();
    if (window.YUMANIWA_CREATION_UI) window.YUMANIWA_CREATION_UI.refresh();
}

function openTownEditorSession() {
    var existing = window.YUMANIWA_EDITOR_SESSION.current();
    window.YUMANIWA_EDITOR_SESSION.open(currentScene);
    if (!existing) resetTownEditorTransientState();
    window.YUMANIWA_TOWN_INTERACTION.cancel();
    pendingWarp = null;
    bindTownEditorDraft();
}

function discardTownEditorChanges() {
    if (!window.YUMANIWA_EDITOR_SESSION.current()) return;
    window.YUMANIWA_EDITOR_SESSION.discard();
    resetTownEditorTransientState();
    window.YUMANIWA_TOWN_INTERACTION.cancel();
    pendingWarp = null;
    bindTownEditorDraft();
    updatePartEditorSelectionUi();
    updateEditorStatus('変更を破棄し、正本基準に戻しました');
}

function canLeaveTownEditorSession(sceneId) {
    if (window.YUMANIWA_EDITOR_SESSION.canLeave(sceneId)) return true;
    window.YUMANIWA_TOWN_INTERACTION.cancel();
    pendingWarp = null;
    updateEditorStatus('未反映の変更があります。別の町へ移動する前に変更を破棄してください');
    window.alert('この町に未反映の編集があります。Editorで変更を書き出し、必要ならDeskへ反映して再読込してください。移動するには「変更を破棄」を選んでください。');
    return false;
}

function toggleDebugMode() {
    if (!DEV_MODE_ENABLED) return;

    var panel = document.getElementById('editor-panel');
    var btn = document.getElementById('btn-debug-toggle');
    if (panel.style.display === 'none') {
        openTownEditorSession();
        panel.style.display = 'flex'; btn.style.display = 'none';
        setEditorPanelCollapsed(false);
        debugMode = true; isEditMode = true;
        document.getElementById('debug-info').style.display = 'inline-block';
        ensurePartEditorFields();
        setPartEditorVisible(editTarget === 'props');
        updatePartEditorSelectionUi();
        updateEditorStatus("編集対象を選んでタップしてください");
        if (window.YUMANIWA_CREATION_UI) { window.YUMANIWA_CREATION_UI.install(); window.YUMANIWA_CREATION_UI.refresh(); }
        document.getElementById('interaction-hint').classList.remove('visible');
        document.getElementById('area-title').classList.remove('visible');
        clearDpadInput();
        updateControlVisibility();
    }
}

function setupDeveloperToggleButton() {
    var button = document.getElementById('btn-debug-toggle');
    if (!button || button.dataset.yumaniwaDevBound === '1') return;

    button.dataset.yumaniwaDevBound = '1';
    button.style.touchAction = 'manipulation';

    var lastActivation = 0;

    function activate(e) {
        var now = Date.now();

        if (now - lastActivation < 800) {
            if (e) {
                e.preventDefault();
                e.stopPropagation();
            }
            return;
        }

        lastActivation = now;

        if (e) {
            e.preventDefault();
            e.stopPropagation();
        }

        toggleDebugMode();
    }

    button.addEventListener('touchstart', activate, { passive: false });
    button.addEventListener('click', activate);
}


// ==========================================
// 5. エディタ機能
// ==========================================

function ensureEditorSafetyUI() {
    var panel = document.getElementById("editor-panel");
    if (!panel || panel.dataset.safetyUiReady === "true") return;

    panel.dataset.safetyUiReady = "true";

    var header = panel.querySelector(".editor-header");
    var content = panel.querySelector(".editor-content");
    var closeButton = document.getElementById("btn-close-editor");

    if (!header || !content) return;

    var title = header.querySelector("strong");
    var status = document.createElement("span");
    status.id = "editor-save-state";
    status.setAttribute("aria-live", "polite");
    status.style.display = "inline-flex";
    status.style.alignItems = "center";
    status.style.marginLeft = "8px";
    status.style.padding = "3px 8px";
    status.style.borderRadius = "999px";
    status.style.fontSize = "11px";
    status.style.fontWeight = "800";
    status.style.whiteSpace = "nowrap";

    var collapseButton = document.createElement("button");
    collapseButton.id = "btn-toggle-editor-collapse";
    collapseButton.type = "button";
    collapseButton.setAttribute("aria-expanded", "true");
    collapseButton.setAttribute("aria-label", "開発ウィンドウを折りたたむ");
    collapseButton.innerText = "−";
    collapseButton.style.marginLeft = "auto";
    collapseButton.style.minWidth = "34px";

    if (title && title.parentNode === header) {
        title.insertAdjacentElement("afterend", status);
    } else {
        header.insertBefore(status, header.firstChild);
    }

    if (closeButton && closeButton.parentNode === header) {
        header.insertBefore(collapseButton, closeButton);
    } else {
        header.appendChild(collapseButton);
    }

    collapseButton.addEventListener("click", function(e) {
        e.preventDefault();
        e.stopPropagation();
        setEditorPanelCollapsed(!editorPanelCollapsed);
    });

    header.addEventListener("dblclick", function(e) {
        if (e.target && e.target.closest && e.target.closest("button")) return;
        setEditorPanelCollapsed(!editorPanelCollapsed);
    });

    var discard = document.createElement('button');
    discard.id = 'btn-editor-discard';
    discard.textContent = '変更を破棄';
    discard.addEventListener('click', function () {
        if (window.confirm('この町の未反映の編集を破棄しますか？')) discardTownEditorChanges();
    });
    header.appendChild(discard);
    updateEditorSaveStateUI();
    setEditorPanelCollapsed(false);
}

function setEditorPanelCollapsed(collapsed) {
    var panel = document.getElementById("editor-panel");
    var content = panel ? panel.querySelector(".editor-content") : null;
    var button = document.getElementById("btn-toggle-editor-collapse");

    editorPanelCollapsed = !!collapsed;

    if (panel) {
        panel.classList.toggle("editor-collapsed", editorPanelCollapsed);
        panel.style.height = editorPanelCollapsed ? "auto" : "";
        panel.style.maxHeight = editorPanelCollapsed ? "none" : "";
    }

    if (content) {
        content.style.display = editorPanelCollapsed ? "none" : "";
    }

    if (button) {
        button.innerText = editorPanelCollapsed ? "＋" : "−";
        button.setAttribute("aria-expanded", editorPanelCollapsed ? "false" : "true");
        button.setAttribute(
            "aria-label",
            editorPanelCollapsed
                ? "開発ウィンドウを開く"
                : "開発ウィンドウを折りたたむ"
        );
    }
}

function updateEditorSaveStateUI() {
    var status = document.getElementById("editor-save-state");
    if (!status) return;

    if (!editorHasUnsavedChanges) {
        status.innerText = "✓ 正本基準";
        status.style.background = "rgba(51, 111, 73, .92)";
        status.style.color = "#f3fff6";
        status.title = "このページでは、正本読込後の未反映変更はありません";
        return;
    }

    if (editorHasUncopiedChanges) {
        status.innerText = "● 未コピー";
        status.style.background = "rgba(165, 64, 48, .92)";
        status.style.color = "#fff7ed";
        status.title = "正本へ未反映の変更があり、最新差分もまだコピーしていません";
        return;
    }

    status.innerText = "◐ コピー済み / 未反映";
    status.style.background = "rgba(151, 112, 42, .94)";
    status.style.color = "#fff9e8";
    status.title = "差分はコピー済みですが、正本へ反映されたとは判定していません。Desk反映後はページを再読込してください";
}

function markEditorDirty() {
    editorHasUncopiedChanges = true;
    updateEditorSaveStateUI();
}

function markEditorExportCopied() {
    // Clipboard copy is not a persistence event.
    // Keep the canonical baseline and unapplied-change flag untouched.
    editorHasUncopiedChanges = false;
    updateEditorSaveStateUI();
}

function setupEditorUnsavedGuard() {
    if (window.__yumaniwaEditorUnsavedGuardReady) return;
    window.__yumaniwaEditorUnsavedGuardReady = true;

    window.addEventListener("beforeunload", function(e) {
        // Copying a diff does not prove that YumaniwaDesk applied it.
        // Keep warning while this page contains changes relative to its
        // canonical baseline. Reload after Desk application to clear it.
        if (!editorHasUnsavedChanges) return;

        e.preventDefault();
        e.returnValue = "";
        return "";
    });
}

function setupEditorEvents() {
    setupDeveloperToggleButton();
    ensureEditorSafetyUI();
    setupEditorUnsavedGuard();
    ensureTriggerEditorExtraFields();
    ensurePartEditorFields();

    if (
        window.YUMANIWA_SPATIAL_EDITOR &&
        typeof window.YUMANIWA_SPATIAL_EDITOR.ensure === 'function'
    ) {
        window.YUMANIWA_SPATIAL_EDITOR.ensure();
    }

    document.getElementById('btn-close-editor').addEventListener('click', closeTownEditor);

    document.getElementById('edit-target').addEventListener('change', function(e) {
        finishPartEditorDrag();
        editTarget = e.target.value;
        editStep = 0;
        currentHoverTile = null;
        editingTriggerIndex = -1;
        partDragState = null;

        document.getElementById('trigger-form').style.display = (editTarget === 'triggers') ? 'block' : 'none';
        setPartEditorVisible(editTarget === 'props');

        if (editTarget === 'triggers') ensureTriggerEditorExtraFields();

        if (editTarget === 'props') {
            updatePartEditorSelectionUi();
            updateEditorStatus("パーツをタップして選択、または「追加」に切り替えて配置します");
        } else {
            editingPartIndex = -1;
            updateEditorStatus(editTarget + " を編集します");
        }

        if (
            window.YUMANIWA_SPATIAL_EDITOR &&
            typeof window.YUMANIWA_SPATIAL_EDITOR.onTargetChanged === 'function'
        ) {
            window.YUMANIWA_SPATIAL_EDITOR.onTargetChanged(editTarget);
        }
    });

    document.getElementById('btn-editor-undo').addEventListener('click', function() {
        if (window.YUMANIWA_CREATION_DRAFT && window.YUMANIWA_CREATION_DRAFT.activeMode()) { updateEditorStatus('下書きUndoを使ってください'); return; }
        finishPartEditorDrag();
        if (!window.YUMANIWA_EDITOR_SESSION.undo()) {
            updateEditorStatus("Undoする履歴がありません"); return;
        }
        // Restore only the session draft; these globals are its derived views.
        partDragState = null;
        editingTriggerIndex = -1;
        editingPartIndex = -1;
        editStep = 0; currentHoverTile = null;
        bindTownEditorDraft();
        updatePartEditorSelectionUi();
        if (window.YUMANIWA_SPATIAL_EDITOR) window.YUMANIWA_SPATIAL_EDITOR.onUndo();
        updateInteractionHint();
        markEditorDirty();
        updateEditorStatus("直前の編集を取り消しました");
    });

    document.getElementById('btn-editor-export').addEventListener('click', function() {
        if (typeof window.showExportModal === 'function') {
            window.showExportModal();
            return;
        }
        updateEditorStatus("変更差分の書き出しモジュールを読み込めません");
    });
    document.getElementById('btn-close-export').addEventListener('click', function() { document.getElementById('export-modal').style.display = 'none'; });
    var btnCopy = document.getElementById('btn-copy-export');
    btnCopy.addEventListener('click', function() {
        var textarea = document.getElementById('export-textarea');
        var code = textarea ? textarea.value : "";

        function copied() {
            markEditorExportCopied();
            btnCopy.innerText = "コピー完了!";
            setTimeout(function() {
                btnCopy.innerText = "変更差分をコピー";
            }, 2000);
        }

        function failed() {
            btnCopy.innerText = "コピー失敗";
            setTimeout(function() {
                btnCopy.innerText = "変更差分をコピー";
            }, 2000);
        }

        if (navigator.clipboard && window.isSecureContext) {
            navigator.clipboard.writeText(code).then(copied).catch(function() {
                if (!textarea) {
                    failed();
                    return;
                }

                textarea.focus();
                textarea.select();

                try {
                    if (document.execCommand("copy")) copied();
                    else failed();
                } catch (err) {
                    failed();
                }
            });
            return;
        }

        if (!textarea) {
            failed();
            return;
        }

        textarea.focus();
        textarea.select();

        try {
            if (document.execCommand("copy")) copied();
            else failed();
        } catch (err) {
            failed();
        }
    });
}

function ensureTriggerEditorExtraFields() {
    var form = document.getElementById("trigger-form");
    if (!form || form.dataset.extraTriggerFieldsReady === "true") return;

    form.dataset.extraTriggerFieldsReady = "true";

    function makeLabel(text, input) {
        var label = document.createElement("label");
        label.appendChild(document.createTextNode(text + " "));
        label.appendChild(input);
        return label;
    }

    var labelInput = document.createElement("input");
    labelInput.id = "trigger-label";
    labelInput.type = "text";
    labelInput.value = "新規トリガー";

    var actionInput = document.createElement("input");
    actionInput.id = "trigger-action-label";
    actionInput.type = "text";
    actionInput.value = "調べる";

    var updateButton = document.createElement("button");
    updateButton.id = "btn-update-trigger";
    updateButton.type = "button";
    updateButton.innerText = "選択中トリガーを更新";

    updateButton.addEventListener("click", function(e) {
        e.preventDefault();
        e.stopPropagation();
        updateSelectedTriggerFromForm();
    });

    var deleteButton = document.createElement("button");
    deleteButton.id = "btn-delete-trigger";
    deleteButton.type = "button";
    deleteButton.innerText = "選択中トリガーを削除";
    deleteButton.style.background = "#7f2f2f";
    deleteButton.style.color = "#ffffff";
    deleteButton.style.borderColor = "#b85b5b";

    deleteButton.addEventListener("click", function(e) {
        e.preventDefault();
        e.stopPropagation();
        deleteSelectedTrigger();
    });

    form.insertBefore(makeLabel("表示名", labelInput), form.firstChild);
    form.insertBefore(makeLabel("動作名", actionInput), form.children[1] || null);
    form.appendChild(updateButton);
    form.appendChild(deleteButton);
}


// ==========================================
// 5-B. マップパーツ編集
// ==========================================
// Compatibility view only; all asset defaults are owned by WORLD OBJECTS.
var TOWN_PART_CATALOG = window.YUMANIWA_WORLD_OBJECTS.getAddableEditorDefinitions().map(function (definition) {
    return {
        key: definition.catalogKey,
        label: definition.label,
        objectId: definition.objectId,
        idStem: definition.idStem,
        file: '',
        w: definition.defaults.w,
        h: definition.defaults.h,
        collision: definition.defaults.collision
    };
}).concat([
    // Non-asset fallbacks for existing placements. These are not addable assets.
    {
        key: 'worldObjectFacility',
        label: '施設 WORLD OBJECT',
        file: '',
        w: 1,
        h: 1,
        addable: false,
        collision: { enabled: false, x: 0, y: 0, w: 0.001, h: 0.001 }
    },
    {
        key: 'worldObjectExhibit',
        label: '展示 WORLD OBJECT',
        file: '',
        w: 1,
        h: 1,
        addable: false,
        collision: { enabled: false, x: 0, y: 0, w: 0.001, h: 0.001 }
    },
    {
        // Existing WORLD OBJECT shops are selectable/movable, but are not added
        // from the legacy station-plaza asset picker.
        key: 'worldObjectShop',
        label: '店舗 WORLD OBJECT',
        file: '',
        w: 1,
        h: 1,
        addable: false,
        collision: { enabled: false, x: 0, y: 0, w: 0.001, h: 0.001 }
    }
]);

function getActiveTownParts() {
    if (!activeTownSceneDef) return [];

    if (!Array.isArray(activeTownSceneDef.props)) throw new Error('Active scene props are missing');

    return activeTownSceneDef.props;
}

function cloneTownPart(part) {
    return JSON.parse(JSON.stringify(part || {}));
}

function syncTownPartPublicReference(parts) {
    if (
        currentScene === 'station_plaza' &&
        window.YUMANIWA_STATION_PLAZA_PROPS
    ) {
        window.YUMANIWA_STATION_PLAZA_PROPS.props = parts;
    }
}

function getPartCatalogEntry(key) {
    for (var i = 0; i < TOWN_PART_CATALOG.length; i++) {
        if (TOWN_PART_CATALOG[i].key === key) {
            return TOWN_PART_CATALOG[i];
        }
    }

    return TOWN_PART_CATALOG[0];
}

function inferTownPartCatalogKey(part) {
    var id = String((part && part.id) || '').toLowerCase();
    var objectId = String((part && part.objectId) || '').toLowerCase();

    var definition = window.YUMANIWA_WORLD_OBJECTS.getEditorDefinition(objectId);
    // Preserve historical inference: the five former upgrade additions did not
    // infer a catalogKey for existing placements that omitted one.
    if (definition && definition.inferFromObjectId) return definition.catalogKey;

    if (objectId.indexOf('_shop_') !== -1 || id.slice(-5) === '_shop') {
        return 'worldObjectShop';
    }
    if (objectId.indexOf('leisure_exhibit_') === 0) {
        return 'worldObjectExhibit';
    }

    return objectId ? 'worldObjectFacility' : 'bench';
}

function cloneRelativePartRect(rect) {
    var source = rect || {};
    return {
        enabled: source.enabled !== false,
        x: Number(source.x) || 0,
        y: Number(source.y) || 0,
        w: Math.max(0.001, Number(source.w) || 0.001),
        h: Math.max(0.001, Number(source.h) || 0.001)
    };
}

function getDefaultTownPartInteraction(part, catalogKey) {
    var id = String((part && part.id) || '');

    if (id === 'station_notice_board') {
        return {
            enabled: true,
            triggerId: 'shinpo_board_trigger',
            x: 0.05,
            y: 0.45,
            w: 0.95,
            h: 0.55
        };
    }

    if (id === 'station_tourist_map') {
        return {
            enabled: true,
            triggerId: 'tourist_map',
            x: 0.22,
            y: 0.92,
            w: 0.56,
            h: 0.10
        };
    }

    return {
        enabled: false,
        triggerId: '',
        x: 0,
        y: 0.60,
        w: 1,
        h: 0.40
    };
}

function getTownPartMetadataView(part) {
    if (!part) return part;
    // Derived view only: metadata defaults must not flow back into a draft.
    var view = cloneTownPart(part);
    var key = part.catalogKey || inferTownPartCatalogKey(part);
    if (!view.collision) view.collision = cloneRelativePartRect(getPartCatalogEntry(key).collision);
    if (!view.interaction) view.interaction = getDefaultTownPartInteraction(part, key);
    if (!isFinite(Number(view.footY))) view.footY = getTownPartBottomY(part);
    return view;
}

function getPartRelativeRectPixels(part, spec) {
    var rect = getPartRectPixels(part);
    var relative = spec || {};

    return {
        x: rect.x + Number(relative.x || 0) * rect.w,
        y: rect.y + Number(relative.y || 0) * rect.h,
        w: Math.max(1, Number(relative.w || 0) * rect.w),
        h: Math.max(1, Number(relative.h || 0) * rect.h)
    };
}

function getTownPartCollisionRectPixels(part) {
    if (!part || !part.collision || part.collision.enabled === false) return null;
    return getPartRelativeRectPixels(part, part.collision);
}

function getTownPartInteractionRectPixels(part) {
    if (!part || !part.interaction || part.interaction.enabled === false || !part.interaction.triggerId) return null;
    var trigger = findTownPartTrigger(part.interaction.triggerId);
    if (trigger && trigger.area) {
        var area = trigger.area;
        return { x: area.x * TILE_SIZE, y: area.y * TILE_SIZE, w: area.w * TILE_SIZE, h: area.h * TILE_SIZE };
    }
    return getPartRelativeRectPixels(part, part.interaction);
}

function getTilesCoveredByPixelRect(rect) {
    if (!rect) return [];

    var tiles = [];
    var minX = Math.max(0, Math.floor(rect.x / TILE_SIZE));
    var maxX = Math.min(MAP_WIDTH - 1, Math.ceil((rect.x + rect.w) / TILE_SIZE) - 1);
    var minY = Math.max(0, Math.floor(rect.y / TILE_SIZE));
    var maxY = Math.min(MAP_HEIGHT - 1, Math.ceil((rect.y + rect.h) / TILE_SIZE) - 1);

    for (var y = minY; y <= maxY; y++) {
        for (var x = minX; x <= maxX; x++) {
            var centerX = x * TILE_SIZE + TILE_SIZE / 2;
            var centerY = y * TILE_SIZE + TILE_SIZE / 2;

            if (
                centerX >= rect.x &&
                centerX <= rect.x + rect.w &&
                centerY >= rect.y &&
                centerY <= rect.y + rect.h
            ) {
                tiles.push({ x: x, y: y });
            }
        }
    }

    // 細い街灯などで中心点が入らない場合も、中心の1タイルは必ず塞ぐ。
    if (!tiles.length) {
        var fallbackX = Math.floor((rect.x + rect.w / 2) / TILE_SIZE);
        var fallbackY = Math.floor((rect.y + rect.h / 2) / TILE_SIZE);

        if (fallbackX >= 0 && fallbackX < MAP_WIDTH && fallbackY >= 0 && fallbackY < MAP_HEIGHT) {
            tiles.push({ x: fallbackX, y: fallbackY });
        }
    }

    return tiles;
}

function applyTownPartCollisionToGrid(targetGrid) {
    if (!targetGrid || !targetGrid.length) return;

    var parts = getActiveTownParts();

    for (var i = 0; i < parts.length; i++) {
        var part = getTownPartMetadataView(parts[i]);
        if (!part || part.enabled === false || !part.collision || part.collision.enabled === false) continue;

        var tiles = getTilesCoveredByPixelRect(getTownPartCollisionRectPixels(part));

        for (var t = 0; t < tiles.length; t++) {
            var tile = tiles[t];
            if (targetGrid[tile.y]) {
                targetGrid[tile.y][tile.x] = 2;
            }
        }
    }
}

function findTownPartTrigger(id) {
    for (var i = 0; i < triggers.length; i++) if (triggers[i] && triggers[i].id === id) return triggers[i];
    return null;
}

function putTownPartTrigger(trigger) {
    var index = triggers.findIndex(function (item) { return item.id === trigger.id; });
    if (index < 0) triggers.push(trigger);
    else triggers[index] = trigger;
}

function removeUnlinkedTownPartTrigger(id) {
    if (!id || getActiveTownParts().some(function (part) {
        return part.interaction && part.interaction.enabled !== false && part.interaction.triggerId === id;
    })) return;
    var index = triggers.findIndex(function (item) { return item.id === id; });
    if (index >= 0) triggers.splice(index, 1);
}

function makeUniqueTownPartTriggerId(base) {
    var stem = String(base || 'part_trigger').replace(/[^a-zA-Z0-9_-]/g, '_');
    var candidate = stem;
    var suffix = 2;

    function exists(id) {
        for (var i = 0; i < triggers.length; i++) {
            if (triggers[i] && triggers[i].id === id) return true;
        }
        return false;
    }

    while (exists(candidate)) {
        candidate = stem + '_' + suffix;
        suffix++;
    }

    return candidate;
}

function normalizeTownPartTriggerArea(area) {
    if (!area) return null;

    var x = Math.max(0, Math.floor(Number(area.x) || 0));
    var y = Math.max(0, Math.floor(Number(area.y) || 0));
    var w = Math.max(1, Math.floor(Number(area.w) || 1));
    var h = Math.max(1, Math.floor(Number(area.h) || 1));

    if (x >= MAP_WIDTH || y >= MAP_HEIGHT) return null;

    w = Math.max(1, Math.min(w, MAP_WIDTH - x));
    h = Math.max(1, Math.min(h, MAP_HEIGHT - y));

    return { x: x, y: y, w: w, h: h };
}

function getTownPartTriggerArea(part) {
    var link = part && part.interaction;
    var trigger = link && link.triggerId ? findTownPartTrigger(link.triggerId) : null;
    if (trigger && trigger.area) return cloneTownData(trigger.area);

    var rect = getTownPartInteractionRectPixels(part);
    if (!rect) return null;

    var x = Math.max(0, Math.floor(rect.x / TILE_SIZE + 0.0001));
    var y = Math.max(0, Math.floor(rect.y / TILE_SIZE + 0.0001));
    var right = Math.min(MAP_WIDTH, Math.ceil((rect.x + rect.w) / TILE_SIZE - 0.0001));
    var bottom = Math.min(MAP_HEIGHT, Math.ceil((rect.y + rect.h) / TILE_SIZE - 0.0001));

    return normalizeTownPartTriggerArea({
        x: x,
        y: y,
        w: Math.max(1, right - x),
        h: Math.max(1, bottom - y)
    });
}

function refreshTownPartDerivedData() {
    var parts = getActiveTownParts();
    syncTownPartPublicReference(parts);
    rebuildCollisionGridFromBase();
}

function getPartEditorWorldPoint(e) {
    var point = getCanvasPointerPoint(e);
    if (!point) return null;

    var cam = getCamera();

    return {
        x: point.x / cam.zoom + cam.cameraX,
        y: point.y / cam.zoom + cam.cameraY
    };
}

function getPartRectPixels(part) {
    return {
        x: Number(part.x || 0) * TILE_SIZE,
        y: Number(part.y || 0) * TILE_SIZE,
        w: Math.max(1, Number(part.w || 1) * TILE_SIZE),
        h: Math.max(1, Number(part.h || 1) * TILE_SIZE)
    };
}

function getPartIndexAtWorldPoint(worldX, worldY) {
    var parts = getActiveTownParts();
    var candidates = [];

    for (var i = 0; i < parts.length; i++) {
        var part = parts[i];
        if (!part || part.enabled === false) continue;

        var rect = getPartRectPixels(part);

        if (
            worldX >= rect.x &&
            worldX <= rect.x + rect.w &&
            worldY >= rect.y &&
            worldY <= rect.y + rect.h
        ) {
            candidates.push({
                index: i,
                footY: getTownPartFootY(part) * TILE_SIZE
            });
        }
    }

    if (!candidates.length) return -1;

    candidates.sort(function(a, b) {
        if (a.footY !== b.footY) return a.footY - b.footY;
        return a.index - b.index;
    });

    return candidates[candidates.length - 1].index;
}

function getTownPartBottomY(part) {
    if (!part) return 0;
    return Number(part.y || 0) + Number(part.h || 0);
}

function getTownPartFootY(part) {
    if (!part) return 0;

    var value = Number(part.footY);
    return isFinite(value) ? value : getTownPartBottomY(part);
}

function getTownPartFootOffset(part) {
    if (!part) return 0;
    return getTownPartFootY(part) - getTownPartBottomY(part);
}

function ensureTownPartFootY(part) {
    if (!part) return;
    var value = Number(part.footY);
    if (!isFinite(value)) {
        part.footY = getTownPartBottomY(part);
    }
}

function syncTownPartFootY(part, footOffset) {
    if (!part) return;
    var offset = Number(footOffset);
    part.footY = getTownPartBottomY(part) + (isFinite(offset) ? offset : 0);
}

function clampPartToMap(part, footOffset) {
    var maxX = Math.max(0, MAP_WIDTH - Number(part.w || 0));
    var maxY = Math.max(0, MAP_HEIGHT - Number(part.h || 0));

    part.x = Math.max(0, Math.min(maxX, Number(part.x || 0)));
    part.y = Math.max(0, Math.min(maxY, Number(part.y || 0)));

    if (arguments.length >= 2) {
        syncTownPartFootY(part, footOffset);
    } else {
        ensureTownPartFootY(part);
    }
}

function makeUniquePartId(base) {
    var parts = getActiveTownParts();
    var stem = String(base || 'part').replace(/[^a-zA-Z0-9_-]/g, '_');
    var index = parts.length + 1;
    var id = stem + '_' + index;

    function exists(candidate) {
        for (var i = 0; i < parts.length; i++) {
            if (parts[i] && parts[i].id === candidate) return true;
        }
        return false;
    }

    while (exists(id)) {
        index++;
        id = stem + '_' + index;
    }

    return id;
}

function createTownPartFromCatalog(key, worldX, worldY) {
    var catalog = getPartCatalogEntry(key);
    var objectId = String(catalog.objectId || '');

    if (!objectId) {
        updateEditorStatus("WORLD OBJECT未登録のパーツは追加できません");
        return null;
    }

    var part = {
        id: makeUniquePartId(catalog.idStem || ('station_' + catalog.key)),
        objectId: objectId,
        x: (worldX / TILE_SIZE) - catalog.w / 2,
        y: (worldY / TILE_SIZE) - catalog.h,
        w: catalog.w,
        h: catalog.h,
        enabled: true,
        catalogKey: catalog.key,
        collision: cloneRelativePartRect(catalog.collision),
        interaction: getDefaultTownPartInteraction(null, catalog.key)
    };

    clampPartToMap(part);
    return part;
}

function setPartEditorMode(mode) {
    partEditorMode = mode === 'add' ? 'add' : 'select';

    var selectButton = document.getElementById('btn-part-mode-select');
    var addButton = document.getElementById('btn-part-mode-add');

    if (selectButton) {
        selectButton.classList.toggle('active', partEditorMode === 'select');
    }

    if (addButton) {
        addButton.classList.toggle('active', partEditorMode === 'add');
    }

    updateEditorStatus(
        partEditorMode === 'add'
            ? "追加するパーツを選び、マップ上の置きたい場所をタップしてください"
            : "パーツをタップして選択し、そのままドラッグできます"
    );
}

function setPartEditorVisible(visible) {
    var form = document.getElementById('part-form');
    if (form) form.style.display = visible ? 'block' : 'none';
}

function ensurePartEditorStyles() {
    if (document.getElementById('town-part-editor-style')) return;

    var style = document.createElement('style');
    style.id = 'town-part-editor-style';
    style.textContent =
        '#part-form{margin-top:10px;padding-top:10px;border-top:1px solid rgba(255,255,255,.22);}' +
        '#part-form .part-editor-row{display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin:6px 0;}' +
        '#part-form button,#part-form select,#part-form input{font:inherit;}' +
        '#part-form button{min-height:32px;padding:5px 9px;border-radius:8px;}' +
        '#part-form button.active{background:#f4dec0;color:#2d2118;font-weight:800;}' +
        '#part-form .part-editor-number{width:66px;box-sizing:border-box;}' +
        '#part-form .part-editor-selected{font-weight:800;color:#fff0c8;word-break:break-all;}' +
        '#part-form .part-editor-danger{background:#6f2e2e;color:#fff;border-color:#b97070;}' +
        '#part-form .part-editor-grow{flex:1;min-width:120px;}' +
        '#part-form .part-editor-section{width:100%;margin-top:5px;padding-top:6px;border-top:1px dashed rgba(255,255,255,.18);font-weight:800;color:#f4dec0;}' +
        '#part-form .part-editor-note{font-size:11px;line-height:1.4;opacity:.75;}';

    document.head.appendChild(style);
}

function ensurePartEditorFields() {
    ensurePartEditorStyles();

    var targetSelect = document.getElementById('edit-target');
    if (targetSelect && !targetSelect.querySelector('option[value="props"]')) {
        var option = document.createElement('option');
        option.value = 'props';
        option.textContent = 'パーツ';
        targetSelect.appendChild(option);
    }

    if (document.getElementById('part-form')) {
        if (window.YUMANIWA_EDITOR_ACTION_UI) window.YUMANIWA_EDITOR_ACTION_UI.ensureFields();
        return;
    }

    var editorContent = document.querySelector('#editor-panel .editor-content');
    if (!editorContent) return;

    var form = document.createElement('div');
    form.id = 'part-form';
    form.style.display = 'none';

    var catalogOptions = '';
    for (var i = 0; i < TOWN_PART_CATALOG.length; i++) {
        if (TOWN_PART_CATALOG[i].addable === false) continue;
        var catalogLabel = TOWN_PART_CATALOG[i].label;
        if (TOWN_PART_CATALOG[i].legacy === true) {
            catalogLabel += '（LEGACY）';
        }
        catalogOptions +=
            '<option value="' + TOWN_PART_CATALOG[i].key + '">' +
            catalogLabel +
            '</option>';
    }

    form.innerHTML =
        '<div class="part-editor-row">' +
        '<button id="btn-part-mode-select" type="button">選択・移動</button>' +
        '<button id="btn-part-mode-add" type="button">追加</button>' +
        '</div>' +
        '<div class="part-editor-row">' +
        '<label class="part-editor-grow">追加するパーツ ' +
        '<select id="part-asset-select">' + catalogOptions + '</select></label>' +
        '</div>' +
        '<div class="part-editor-row">選択中: <span id="part-selected-label" class="part-editor-selected">なし</span></div>' +
        '<div class="part-editor-row">' +
        '<label>X <input id="part-x-input" class="part-editor-number" type="number" step="1"></label>' +
        '<label>Y <input id="part-y-input" class="part-editor-number" type="number" step="1"></label>' +
        '</div>' +
        '<div class="part-editor-row">' +
        '<label>幅 <input id="part-w-input" class="part-editor-number" type="number" min="1" step="1"></label>' +
        '<label>高さ <input id="part-h-input" class="part-editor-number" type="number" min="1" step="1"></label>' +
        '<label>足元Y <input id="part-foot-y-input" class="part-editor-number" type="number" step="1"></label>' +
        '</div>' +
        '<div class="part-editor-row">' +
        '<label><input id="part-ratio-lock" type="checkbox" checked> 縦横比固定</label>' +
        '</div>' +
        '<div class="part-editor-row">' +
        '<button type="button" data-part-nudge-x="-1">← 1px</button>' +
        '<button type="button" data-part-nudge-y="-1">↑ 1px</button>' +
        '<button type="button" data-part-nudge-y="1">↓ 1px</button>' +
        '<button type="button" data-part-nudge-x="1">→ 1px</button>' +
        '</div>' +
        '<div class="part-editor-section">当たり判定</div>' +
        '<div class="part-editor-row">' +
        '<label><input id="part-collision-enabled" type="checkbox"> パーツと一緒に移動</label>' +
        '</div>' +
        '<div class="part-editor-row">' +
        '<label>相対X <input id="part-collision-x" class="part-editor-number" type="number" step="1"></label>' +
        '<label>相対Y <input id="part-collision-y" class="part-editor-number" type="number" step="1"></label>' +
        '</div>' +
        '<div class="part-editor-row">' +
        '<label>幅 <input id="part-collision-w" class="part-editor-number" type="number" min="1" step="1"></label>' +
        '<label>高さ <input id="part-collision-h" class="part-editor-number" type="number" min="1" step="1"></label>' +
        '</div>' +
        '<div class="part-editor-section">調べる範囲</div>' +
        '<div class="part-editor-row">' +
        '<label><input id="part-trigger-enabled" type="checkbox"> 調べる範囲を使う</label>' +
        '</div>' +
        '<div class="part-editor-row">' +
        '<label class="part-editor-grow">トリガーID <input id="part-trigger-id" type="text" style="width:100%;box-sizing:border-box"></label>' +
        '</div>' +
        '<div class="part-editor-row">' +
        '<button id="btn-part-smaller" type="button">縮小</button>' +
        '<button id="btn-part-larger" type="button">拡大</button>' +
        '<button id="btn-part-duplicate" type="button">複製</button>' +
        '<button id="btn-part-delete" class="part-editor-danger" type="button" style="flex:1 1 100%">選択中パーツを削除</button>' +
        '</div>' +
        '<div class="part-editor-note">ドラッグ・数値変更・拡大縮小に、当たり判定と調べる範囲が追従します。赤が当たり判定、黄が調べる範囲です。</div>';

    var status = document.getElementById('editor-status');
    editorContent.insertBefore(form, status || null);

    document.getElementById('btn-part-mode-select').addEventListener('click', function() {
        setPartEditorMode('select');
    });

    document.getElementById('btn-part-mode-add').addEventListener('click', function() {
        setPartEditorMode('add');
    });

    document.getElementById('part-ratio-lock').addEventListener('change', function(e) {
        partEditorRatioLock = !!e.target.checked;
    });

    var nudgeButtons = form.querySelectorAll('[data-part-nudge-x],[data-part-nudge-y]');
    for (var n = 0; n < nudgeButtons.length; n++) {
        nudgeButtons[n].addEventListener('click', function() {
            nudgeSelectedPart(
                Number(this.getAttribute('data-part-nudge-x') || 0),
                Number(this.getAttribute('data-part-nudge-y') || 0)
            );
        });
    }

    document.getElementById('btn-part-smaller').addEventListener('click', function() {
        resizeSelectedPart(-1);
    });

    document.getElementById('btn-part-larger').addEventListener('click', function() {
        resizeSelectedPart(1);
    });

    document.getElementById('btn-part-duplicate').addEventListener('click', duplicateSelectedPart);
    document.getElementById('btn-part-delete').addEventListener('click', deleteSelectedPart);

    document.getElementById('part-x-input').addEventListener('change', function() {
        applyPartNumberInputs('x');
    });

    document.getElementById('part-y-input').addEventListener('change', function() {
        applyPartNumberInputs('y');
    });

    document.getElementById('part-w-input').addEventListener('change', function() {
        applyPartNumberInputs('w');
    });

    document.getElementById('part-h-input').addEventListener('change', function() {
        applyPartNumberInputs('h');
    });

    document.getElementById('part-foot-y-input').addEventListener('change', applyPartFootYInput);

    var collisionInputIds = [
        'part-collision-enabled',
        'part-collision-x',
        'part-collision-y',
        'part-collision-w',
        'part-collision-h'
    ];
    for (var c = 0; c < collisionInputIds.length; c++) {
        document.getElementById(collisionInputIds[c]).addEventListener('change', applyPartCollisionInputs);
    }

    document.getElementById('part-trigger-enabled').addEventListener('change', applyPartInteractionInputs);
    document.getElementById('part-trigger-id').addEventListener('change', applyPartInteractionInputs);

    if (window.YUMANIWA_EDITOR_ACTION_UI) window.YUMANIWA_EDITOR_ACTION_UI.ensureFields();
    setPartEditorMode('select');
    updatePartEditorSelectionUi();
}

function isDedicatedGhostTownPart(part) {
    return !!part && String(part.id || '') === 'station_ghost_npc';
}

function isDedicatedGhostTrigger(trigger) {
    return !!trigger && String(trigger.id || '') === 'station_ghost_npc_trigger';
}

function getSelectedTownPart() {
    var parts = getActiveTownParts();

    if (editingPartIndex < 0 || editingPartIndex >= parts.length) {
        return null;
    }

    return parts[editingPartIndex];
}

function selectTownPart(index) {
    finishPartEditorDrag();
    var parts = getActiveTownParts();

    if (index < 0 || index >= parts.length) {
        editingPartIndex = -1;
    } else {
        editingPartIndex = index;
    }

    updatePartEditorSelectionUi();
}

function updatePartEditorSelectionUi() {
    if (window.YUMANIWA_EDITOR_ACTION_UI) window.YUMANIWA_EDITOR_ACTION_UI.updateSelection();
    var part = getSelectedTownPart();
    var label = document.getElementById('part-selected-label');
    var xInput = document.getElementById('part-x-input');
    var yInput = document.getElementById('part-y-input');
    var wInput = document.getElementById('part-w-input');
    var hInput = document.getElementById('part-h-input');
    var footYInput = document.getElementById('part-foot-y-input');
    var collisionEnabled = document.getElementById('part-collision-enabled');
    var collisionX = document.getElementById('part-collision-x');
    var collisionY = document.getElementById('part-collision-y');
    var collisionW = document.getElementById('part-collision-w');
    var collisionH = document.getElementById('part-collision-h');
    var triggerEnabled = document.getElementById('part-trigger-enabled');
    var triggerId = document.getElementById('part-trigger-id');

    if (part) part = getTownPartMetadataView(part);

    if (label) {
        label.textContent = part ? (part.id || '名称なし') : 'なし';
    }

    var disabled = !part;
    var ghostLocked = isDedicatedGhostTownPart(part);
    var inputs = [
        xInput, yInput, wInput, hInput, footYInput,
        collisionEnabled, collisionX, collisionY, collisionW, collisionH
    ];

    for (var i = 0; i < inputs.length; i++) {
        if (inputs[i]) inputs[i].disabled = disabled;
    }

    if (triggerEnabled) triggerEnabled.disabled = disabled || ghostLocked;
    if (triggerId) triggerId.disabled = disabled || ghostLocked;

    var actionIds = [
        'btn-part-smaller',
        'btn-part-larger'
    ];

    for (var a = 0; a < actionIds.length; a++) {
        var action = document.getElementById(actionIds[a]);
        if (action) action.disabled = disabled;
    }

    var duplicateButton = document.getElementById('btn-part-duplicate');
    var deleteButton = document.getElementById('btn-part-delete');
    if (duplicateButton) duplicateButton.disabled = disabled || ghostLocked;
    if (deleteButton) deleteButton.disabled = disabled || ghostLocked;

    if (!part) {
        if (xInput) xInput.value = '';
        if (yInput) yInput.value = '';
        if (wInput) wInput.value = '';
        if (hInput) hInput.value = '';
        if (footYInput) footYInput.value = '';
        if (collisionEnabled) collisionEnabled.checked = false;
        if (collisionX) collisionX.value = '';
        if (collisionY) collisionY.value = '';
        if (collisionW) collisionW.value = '';
        if (collisionH) collisionH.value = '';
        if (triggerEnabled) triggerEnabled.checked = false;
        if (triggerId) triggerId.value = '';
        return;
    }

    var rect = getPartRectPixels(part);
    var collision = part.collision || {};

    if (xInput) xInput.value = Math.round(rect.x);
    if (yInput) yInput.value = Math.round(rect.y);
    if (wInput) wInput.value = Math.round(rect.w);
    if (hInput) hInput.value = Math.round(rect.h);
    if (footYInput) footYInput.value = Math.round(getTownPartFootY(part) * TILE_SIZE);

    if (collisionEnabled) collisionEnabled.checked = collision.enabled !== false;
    if (collisionX) collisionX.value = Math.round(Number(collision.x || 0) * rect.w);
    if (collisionY) collisionY.value = Math.round(Number(collision.y || 0) * rect.h);
    if (collisionW) collisionW.value = Math.max(1, Math.round(Number(collision.w || 0) * rect.w));
    if (collisionH) collisionH.value = Math.max(1, Math.round(Number(collision.h || 0) * rect.h));

    if (triggerEnabled) triggerEnabled.checked = !!(part.interaction && part.interaction.enabled !== false && part.interaction.triggerId);
    if (triggerId) triggerId.value = part.interaction ? String(part.interaction.triggerId || '') : '';
}

function applyPartCollisionInputs() {
    var part = getSelectedTownPart();
    if (!part) return;


    var rect = getPartRectPixels(part);
    var enabled = document.getElementById('part-collision-enabled');
    var xInput = document.getElementById('part-collision-x');
    var yInput = document.getElementById('part-collision-y');
    var wInput = document.getElementById('part-collision-w');
    var hInput = document.getElementById('part-collision-h');

    var xPx = Number(xInput && xInput.value);
    var yPx = Number(yInput && yInput.value);
    var wPx = Number(wInput && wInput.value);
    var hPx = Number(hInput && hInput.value);

    if (![xPx, yPx, wPx, hPx].every(isFinite)) {
        updatePartEditorSelectionUi();
        return;
    }

    recordTownEditorHistory();

    part.collision = Object.assign({}, part.collision, {
        enabled: !!(enabled && enabled.checked),
        x: xPx / rect.w,
        y: yPx / rect.h,
        w: Math.max(1, wPx) / rect.w,
        h: Math.max(1, hPx) / rect.h
    });

    refreshTownPartDerivedData();
    updatePartEditorSelectionUi();
    updateEditorStatus('当たり判定を更新しました');
}

function applyPartInteractionInputs() {
    var part = getSelectedTownPart();
    if (!part) return;


    var enabled = document.getElementById('part-trigger-enabled');
    var idInput = document.getElementById('part-trigger-id');
    var nextId = String((idInput && idInput.value) || '').trim();

    recordTownEditorHistory();

    var oldId = part.interaction && part.interaction.triggerId;
    if (!part.interaction) part.interaction = getDefaultTownPartInteraction(part);
    part.interaction.enabled = !!(enabled && enabled.checked && nextId);
    part.interaction.triggerId = nextId;
    if (part.interaction.enabled && !findTownPartTrigger(nextId)) {
        putTownPartTrigger({ id: nextId, label: part.id, actionLabel: '調べる', type: 'inspect',
            text: '町に置かれたパーツです。', area: getTownPartTriggerArea(part), tapPadding: 1 });
    }
    removeUnlinkedTownPartTrigger(oldId);

    refreshTownPartDerivedData();
    updatePartEditorSelectionUi();
    updateEditorStatus('調べる範囲の連動を更新しました');
}

function recordTownEditorHistory(before) {
    if (!before) finishPartEditorDrag();
    window.YUMANIWA_EDITOR_SESSION.recordHistory(before);
    markEditorDirty();
}

function applyPartFootYInput() {
    var part = getSelectedTownPart();
    if (!part) return;

    var input = document.getElementById('part-foot-y-input');
    var footYPx = Number(input && input.value);

    if (!isFinite(footYPx)) {
        updatePartEditorSelectionUi();
        return;
    }

    recordTownEditorHistory();
    part.footY = footYPx / TILE_SIZE;

    refreshTownPartDerivedData();
    updatePartEditorSelectionUi();
    updateEditorStatus("足元位置を更新しました");
}

function applyPartNumberInputs(changedKey) {
    var part = getSelectedTownPart();
    if (!part) return;

    var xInput = document.getElementById('part-x-input');
    var yInput = document.getElementById('part-y-input');
    var wInput = document.getElementById('part-w-input');
    var hInput = document.getElementById('part-h-input');

    var xPx = Number(xInput && xInput.value);
    var yPx = Number(yInput && yInput.value);
    var wPx = Number(wInput && wInput.value);
    var hPx = Number(hInput && hInput.value);

    if (![xPx, yPx, wPx, hPx].every(isFinite)) {
        updatePartEditorSelectionUi();
        return;
    }

    recordTownEditorHistory();

    var footOffset = getTownPartFootOffset(part);
    var oldWPx = Math.max(1, part.w * TILE_SIZE);
    var oldHPx = Math.max(1, part.h * TILE_SIZE);
    var ratio = oldWPx / oldHPx;

    part.x = xPx / TILE_SIZE;
    part.y = yPx / TILE_SIZE;

    if (changedKey === 'w' && partEditorRatioLock) {
        part.w = Math.max(1, wPx) / TILE_SIZE;
        part.h = Math.max(1, Math.round(wPx / ratio)) / TILE_SIZE;
    } else if (changedKey === 'h' && partEditorRatioLock) {
        part.h = Math.max(1, hPx) / TILE_SIZE;
        part.w = Math.max(1, Math.round(hPx * ratio)) / TILE_SIZE;
    } else {
        part.w = Math.max(1, wPx) / TILE_SIZE;
        part.h = Math.max(1, hPx) / TILE_SIZE;
    }

    clampPartToMap(part, footOffset);
    refreshTownPartDerivedData();
    updatePartEditorSelectionUi();
    updateEditorStatus("パーツの数値を更新しました");
}

function nudgeSelectedPart(dxPx, dyPx) {
    var part = getSelectedTownPart();
    if (!part) {
        updateEditorStatus("先にパーツを選択してください");
        return;
    }

    recordTownEditorHistory();
    var footOffset = getTownPartFootOffset(part);
    part.x += dxPx / TILE_SIZE;
    part.y += dyPx / TILE_SIZE;
    clampPartToMap(part, footOffset);
    refreshTownPartDerivedData();
    updatePartEditorSelectionUi();
    updateEditorStatus("1px移動しました");
}

function resizeSelectedPart(deltaPx) {
    var part = getSelectedTownPart();
    if (!part) {
        updateEditorStatus("先にパーツを選択してください");
        return;
    }

    var oldWPx = Math.max(1, part.w * TILE_SIZE);
    var oldHPx = Math.max(1, part.h * TILE_SIZE);
    var newWPx = Math.max(1, oldWPx + deltaPx);
    var newHPx = partEditorRatioLock
        ? Math.max(1, Math.round(oldHPx * (newWPx / oldWPx)))
        : Math.max(1, oldHPx + deltaPx);

    recordTownEditorHistory();

    var footOffset = getTownPartFootOffset(part);

    // 画像下端を維持しつつ、カスタム足元位置の下端オフセットも保つ。
    var centerXPx = (part.x + part.w / 2) * TILE_SIZE;
    var bottomYPx = getTownPartBottomY(part) * TILE_SIZE;

    part.w = newWPx / TILE_SIZE;
    part.h = newHPx / TILE_SIZE;
    part.x = centerXPx / TILE_SIZE - part.w / 2;
    part.y = bottomYPx / TILE_SIZE - part.h;

    clampPartToMap(part, footOffset);
    refreshTownPartDerivedData();
    updatePartEditorSelectionUi();
    updateEditorStatus(deltaPx > 0 ? "パーツを拡大しました" : "パーツを縮小しました");
}

function duplicateSelectedPart() {
    var part = getSelectedTownPart();
    if (!part) {
        updateEditorStatus("複製するパーツを選択してください");
        return;
    }

    if (isDedicatedGhostTownPart(part)) {
        updateEditorStatus("おばけNPCは専用機能のため複製できません");
        return;
    }

    recordTownEditorHistory();

    var copy = cloneTownPart(part);
    var copyFootOffset = getTownPartFootOffset(copy);
    copy.id = makeUniquePartId((part.id || 'part') + '_copy');
    copy.x += 8 / TILE_SIZE;
    copy.y += 8 / TILE_SIZE;

    if (copy.interaction && copy.interaction.enabled && copy.interaction.triggerId) {
        var originalTrigger = findTownPartTrigger(copy.interaction.triggerId);
        copy.interaction.triggerId = makeUniqueTownPartTriggerId(copy.id + '_trigger');
        if (originalTrigger) {
            var copiedTrigger = cloneTrigger(originalTrigger);
            copiedTrigger.id = copy.interaction.triggerId;
            putTownPartTrigger(copiedTrigger);
        }
    }

    clampPartToMap(copy, copyFootOffset);

    var parts = getActiveTownParts();
    parts.push(copy);
    editingPartIndex = parts.length - 1;
    refreshTownPartDerivedData();
    updatePartEditorSelectionUi();
    updateEditorStatus("パーツを複製しました");
}

function deleteSelectedPart() {
    var part = getSelectedTownPart();
    if (!part) {
        updateEditorStatus("削除するパーツを選択してください");
        return;
    }

    if (isDedicatedGhostTownPart(part)) {
        updateEditorStatus("おばけNPCは専用機能のため削除できません");
        return;
    }

    var confirmed = window.confirm("「" + (part.id || "選択中のパーツ") + "」を削除しますか？");
    if (!confirmed) return;

    recordTownEditorHistory();

    var parts = getActiveTownParts();
    parts.splice(editingPartIndex, 1);
    removeUnlinkedTownPartTrigger(part.interaction && part.interaction.triggerId);
    editingPartIndex = -1;
    refreshTownPartDerivedData();
    updatePartEditorSelectionUi();
    updateEditorStatus("パーツを削除しました");
}

function handlePartEditorPointerDown(e) {
    var world = getPartEditorWorldPoint(e);
    if (!world) return;

    if (partEditorMode === 'add') {
        var select = document.getElementById('part-asset-select');
        var key = select ? select.value : TOWN_PART_CATALOG[0].key;
        var added = createTownPartFromCatalog(key, world.x, world.y);
        if (!added) return;

        recordTownEditorHistory();

        var parts = getActiveTownParts();
        parts.push(added);
        editingPartIndex = parts.length - 1;
        refreshTownPartDerivedData();
        setPartEditorMode('select');
        updatePartEditorSelectionUi();
        updateEditorStatus("パーツを追加しました。ドラッグで調整できます");
        return;
    }

    var hitIndex = getPartIndexAtWorldPoint(world.x, world.y);

    if (hitIndex < 0) {
        selectTownPart(-1);
        updateEditorStatus("パーツがない場所です");
        return;
    }

    selectTownPart(hitIndex);

    var part = getSelectedTownPart();
    var rect = getPartRectPixels(part);

    partDragState = {
        pointerId: e.pointerId,
        offsetX: world.x - rect.x,
        offsetY: world.y - rect.y,
        footOffset: getTownPartFootOffset(part),
        prev: window.YUMANIWA_EDITOR_SESSION.captureHistory(),
        moved: false
    };

    if (canvas.setPointerCapture && e.pointerId !== undefined) {
        try {
            canvas.setPointerCapture(e.pointerId);
        } catch (err) {}
    }

    updateEditorStatus("選択中: " + (part.id || "part") + " / ドラッグで移動");
}

function handlePartEditorPointerMove(e) {
    if (!partDragState) return;
    if (
        partDragState.pointerId !== undefined &&
        e.pointerId !== undefined &&
        partDragState.pointerId !== e.pointerId
    ) {
        return;
    }

    var part = getSelectedTownPart();
    var world = getPartEditorWorldPoint(e);
    if (!part || !world) return;

    var nextX = (world.x - partDragState.offsetX) / TILE_SIZE;
    var nextY = (world.y - partDragState.offsetY) / TILE_SIZE;

    if (
        Math.abs(nextX - part.x) > 0.0001 ||
        Math.abs(nextY - part.y) > 0.0001
    ) {
        partDragState.moved = true;
    }

    part.x = nextX;
    part.y = nextY;
    clampPartToMap(part, partDragState.footOffset);
    refreshTownPartDerivedData();
    updatePartEditorSelectionUi();
}

function finishPartEditorDrag(e) {
    if (!partDragState) return;

    if (
        e &&
        partDragState.pointerId !== undefined &&
        e.pointerId !== undefined &&
        partDragState.pointerId !== e.pointerId
    ) {
        return;
    }

    var moved = partDragState.moved;
    var prev = partDragState.prev;
    var pointerId = partDragState.pointerId;
    partDragState = null;

    if (moved) {
        recordTownEditorHistory(prev);
        updateEditorStatus("パーツを移動しました");
    }

    if (canvas.releasePointerCapture && pointerId !== undefined) {
        try {
            canvas.releasePointerCapture(pointerId);
        } catch (err) {}
    }
}

function handlePartEditorKeyboard(e) {
    var target = e.target;

    if (
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement
    ) {
        return false;
    }

    var step = e.shiftKey ? 4 : 1;

    if (e.key === 'ArrowLeft') {
        e.preventDefault();
        nudgeSelectedPart(-step, 0);
        return true;
    }

    if (e.key === 'ArrowRight') {
        e.preventDefault();
        nudgeSelectedPart(step, 0);
        return true;
    }

    if (e.key === 'ArrowUp') {
        e.preventDefault();
        nudgeSelectedPart(0, -step);
        return true;
    }

    if (e.key === 'ArrowDown') {
        e.preventDefault();
        nudgeSelectedPart(0, step);
        return true;
    }

    if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        resizeSelectedPart(step);
        return true;
    }

    if (e.key === '-' || e.key === '_') {
        e.preventDefault();
        resizeSelectedPart(-step);
        return true;
    }

    if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        deleteSelectedPart();
        return true;
    }

    return false;
}

function drawTownPartEditorOverlay() {
    if (!isEditMode || editTarget !== 'props') return;

    var parts = getActiveTownParts();

    ctx.save();
    ctx.lineWidth = 1;

    for (var i = 0; i < parts.length; i++) {
        var part = parts[i];
        if (!part || part.enabled === false) continue;

        var rect = getPartRectPixels(part);
        var selected = i === editingPartIndex;

        ctx.fillStyle = selected
            ? 'rgba(0,255,255,0.13)'
            : 'rgba(255,255,255,0.035)';

        ctx.strokeStyle = selected
            ? 'rgba(0,255,255,0.98)'
            : 'rgba(255,255,255,0.38)';

        ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
        ctx.strokeRect(
            Math.round(rect.x) + 0.5,
            Math.round(rect.y) + 0.5,
            Math.max(1, Math.round(rect.w) - 1),
            Math.max(1, Math.round(rect.h) - 1)
        );

        if (selected) {
            var footY = getTownPartFootY(part) * TILE_SIZE;
            var footX = (part.x + part.w / 2) * TILE_SIZE;

            ctx.fillStyle = '#00ffff';
            ctx.fillRect(Math.round(footX) - 2, Math.round(footY) - 2, 5, 5);

            var collisionRect = getTownPartCollisionRectPixels(part);
            if (collisionRect) {
                ctx.fillStyle = 'rgba(255,45,45,0.28)';
                ctx.strokeStyle = 'rgba(255,90,90,0.98)';
                ctx.fillRect(collisionRect.x, collisionRect.y, collisionRect.w, collisionRect.h);
                ctx.strokeRect(collisionRect.x + 0.5, collisionRect.y + 0.5, collisionRect.w, collisionRect.h);

                var collisionTiles = getTilesCoveredByPixelRect(collisionRect);
                for (var ct = 0; ct < collisionTiles.length; ct++) {
                    ctx.fillStyle = 'rgba(255,0,0,0.16)';
                    ctx.fillRect(
                        collisionTiles[ct].x * TILE_SIZE,
                        collisionTiles[ct].y * TILE_SIZE,
                        TILE_SIZE,
                        TILE_SIZE
                    );
                }
            }

            var interactionRect = getTownPartInteractionRectPixels(part);
            if (interactionRect) {
                ctx.fillStyle = 'rgba(255,220,0,0.16)';
                ctx.strokeStyle = 'rgba(255,230,70,0.98)';
                ctx.fillRect(interactionRect.x, interactionRect.y, interactionRect.w, interactionRect.h);
                ctx.strokeRect(interactionRect.x + 0.5, interactionRect.y + 0.5, interactionRect.w, interactionRect.h);
            }

            var label = String(part.id || 'part');
            ctx.font = 'bold 8px sans-serif';
            ctx.textAlign = 'left';
            ctx.textBaseline = 'bottom';

            var labelWidth = Math.max(42, Math.min(150, ctx.measureText(label).width + 8));
            var labelY = Math.max(11, rect.y - 2);

            ctx.fillStyle = 'rgba(0,0,0,0.78)';
            ctx.fillRect(rect.x, labelY - 11, labelWidth, 11);

            ctx.fillStyle = '#dfffff';
            ctx.fillText(label, rect.x + 4, labelY - 1);
        }
    }

    ctx.restore();
}

function cloneTrigger(trigger) { return cloneTownData(trigger); }

function getTriggerIndexAtTile(tx, ty) {
    for (var i = triggers.length - 1; i >= 0; i--) {
        var t = triggers[i];
        if (!t || !t.area) continue;

        if (
            tx >= t.area.x &&
            tx < t.area.x + t.area.w &&
            ty >= t.area.y &&
            ty < t.area.y + t.area.h
        ) {
            return i;
        }
    }

    return -1;
}

function getTriggerFormValues(area) {
    var idInput = document.getElementById("trigger-id");
    var labelInput = document.getElementById("trigger-label");
    var actionInput = document.getElementById("trigger-action-label");
    var typeInput = document.getElementById("trigger-type");
    var targetInput = document.getElementById("trigger-target");
    var textInput = document.getElementById("trigger-text");

    return {
        id: idInput ? idInput.value : "new_trigger",
        label: labelInput ? labelInput.value : "新規トリガー",
        actionLabel: actionInput ? actionInput.value : "調べる",
        area: area,
        type: typeInput ? typeInput.value : "inspect",
        target: targetInput ? targetInput.value : "",
        text: textInput ? textInput.value : ""
    };
}

function setTriggerFormValues(trigger) {
    if (!trigger) return;

    ensureTriggerEditorExtraFields();

    var idInput = document.getElementById("trigger-id");
    var labelInput = document.getElementById("trigger-label");
    var actionInput = document.getElementById("trigger-action-label");
    var typeInput = document.getElementById("trigger-type");
    var targetInput = document.getElementById("trigger-target");
    var textInput = document.getElementById("trigger-text");

    var dedicatedGhost = isDedicatedGhostTrigger(trigger);

    if (idInput) {
        idInput.value = trigger.id || "";
        idInput.disabled = dedicatedGhost;
    }
    if (labelInput) {
        labelInput.value = trigger.label || "";
        labelInput.disabled = dedicatedGhost;
    }
    if (actionInput) {
        actionInput.value = trigger.actionLabel || "";
        actionInput.disabled = dedicatedGhost;
    }
    if (typeInput) {
        typeInput.value = trigger.type || "inspect";
        typeInput.disabled = dedicatedGhost;
    }
    if (targetInput) {
        targetInput.value = trigger.target || "";
        targetInput.disabled = dedicatedGhost;
    }
    if (textInput) {
        textInput.value = trigger.text || "";
        textInput.disabled = dedicatedGhost;
    }

    var updateButton = document.getElementById("btn-update-trigger");
    if (updateButton) updateButton.disabled = dedicatedGhost;
}

function syncEditedTriggerToLinkedPartState(previousId, trigger) {
    if (!trigger || !trigger.id) return;
    getActiveTownParts().forEach(function (part) {
        if (part.interaction && part.interaction.triggerId === previousId) part.interaction.triggerId = trigger.id;
    });
}

function applyTriggerValues(index, values) {
    if (index < 0 || index >= triggers.length || !values) return false;

    var current = triggers[index] || {};
    var previousId = String(current.id || '');
    var next = cloneTrigger(current);

    if (isDedicatedGhostTrigger(current)) {
        next.area = Object.assign({}, current.area, values.area);
    } else {
        next.id = values.id || "trigger";
        next.label = values.label || "トリガー";
        next.actionLabel = values.actionLabel || "調べる";
        next.area = Object.assign({}, current.area, values.area);
        next.type = values.type || "inspect";
        next.target = values.target || "";
        next.text = values.text || "";
    }

    triggers[index] = next;
    syncEditedTriggerToLinkedPartState(previousId, next);

    return true;
}

function selectExistingTriggerForEdit(index) {
    if (index < 0 || index >= triggers.length) return false;

    var trigger = triggers[index];
    if (!trigger || !trigger.area) return false;

    editingTriggerIndex = index;
    editStep = 1;
    editStartX = trigger.area.x;
    editStartY = trigger.area.y;
    currentHoverTile = {
        x: trigger.area.x + trigger.area.w - 1,
        y: trigger.area.y + trigger.area.h - 1
    };

    setTriggerFormValues(trigger);

    updateEditorStatus(
        "既存トリガーを選択中: " +
        (trigger.label || trigger.id || "trigger") +
        " / 内容変更後に「選択中トリガーを更新」、または終点タップで範囲変更"
    );

    if (
        window.YUMANIWA_SPATIAL_EDITOR &&
        typeof window.YUMANIWA_SPATIAL_EDITOR.onTriggerSelectionChanged === 'function'
    ) {
        window.YUMANIWA_SPATIAL_EDITOR.onTriggerSelectionChanged();
    }

    return true;
}

function updateSelectedTriggerFromForm() {
    if (editingTriggerIndex < 0 || editingTriggerIndex >= triggers.length) {
        updateEditorStatus("更新する既存トリガーが選択されていません");
        return;
    }

    var current = triggers[editingTriggerIndex];
    if (!current || !current.area) {
        updateEditorStatus("選択中トリガーが見つかりません");
        editingTriggerIndex = -1;
        return;
    }

    recordTownEditorHistory();

    applyTriggerValues(editingTriggerIndex, getTriggerFormValues({
        x: current.area.x,
        y: current.area.y,
        w: current.area.w,
        h: current.area.h
    }));

    editStep = 0;
    currentHoverTile = null;
    editingTriggerIndex = -1;

    if (
        window.YUMANIWA_SPATIAL_EDITOR &&
        typeof window.YUMANIWA_SPATIAL_EDITOR.onTriggerSelectionChanged === 'function'
    ) {
        window.YUMANIWA_SPATIAL_EDITOR.onTriggerSelectionChanged();
    }

    updateEditorStatus("既存トリガーの内容を更新しました");
}


function deleteSelectedTrigger() {
    if (editingTriggerIndex < 0 || editingTriggerIndex >= triggers.length) {
        updateEditorStatus("削除する既存トリガーが選択されていません");
        return;
    }

    var current = triggers[editingTriggerIndex];

    if (isDedicatedGhostTrigger(current)) {
        updateEditorStatus("おばけNPCの会話トリガーは専用機能のため削除できません");
        return;
    }

    var triggerName = current
        ? (current.label || current.id || "トリガー")
        : "トリガー";

    if (!window.confirm("「" + triggerName + "」を削除しますか？")) {
        updateEditorStatus("トリガーの削除を取り消しました");
        return;
    }

    recordTownEditorHistory();

    var deletedTriggerId = String((current && current.id) || '');
    triggers.splice(editingTriggerIndex, 1);

    if (deletedTriggerId) {

        var parts = getActiveTownParts();
        for (var i = 0; i < parts.length; i++) {
            var part = parts[i];
            if (
                part &&
                part.interaction &&
                String(part.interaction.triggerId || '') === deletedTriggerId
            ) {
                part.interaction.enabled = false;
                part.interaction.triggerId = '';
            }
        }
    }

    editStep = 0;
    currentHoverTile = null;
    editingTriggerIndex = -1;

    if (
        window.YUMANIWA_SPATIAL_EDITOR &&
        typeof window.YUMANIWA_SPATIAL_EDITOR.onTriggerSelectionChanged === 'function'
    ) {
        window.YUMANIWA_SPATIAL_EDITOR.onTriggerSelectionChanged();
    }

    updateEditorStatus("トリガーを削除しました。Undoで元に戻せます");
}



function updateEditorStatus(msg) { document.getElementById('editor-status').innerText = msg; updateEditorSaveStateUI(); }
function getEditorBaseCollisionGrid() {
    if (!Array.isArray(baseCollisionGrid) || baseCollisionGrid.length !== MAP_HEIGHT) {
        throw new Error("Editor base collision grid is not initialized");
    }

    for (var y = 0; y < MAP_HEIGHT; y++) {
        if (!Array.isArray(baseCollisionGrid[y]) || baseCollisionGrid[y].length !== MAP_WIDTH) {
            throw new Error("Editor base collision grid has an invalid row");
        }
    }

    return baseCollisionGrid;
}


function collisionGridToRects(targetValue, sourceGrid) {
    var grid = sourceGrid;
    var MAP_HEIGHT = grid.length;
    var MAP_WIDTH = grid[0] ? grid[0].length : 0;
    var rects = [];
    var visited = [];

    for (var y = 0; y < MAP_HEIGHT; y++) {
        var row = [];
        for (var x = 0; x < MAP_WIDTH; x++) row.push(false);
        visited.push(row);
    }

    for (var gy = 0; gy < MAP_HEIGHT; gy++) {
        for (var gx = 0; gx < MAP_WIDTH; gx++) {
            if (!grid[gy] || grid[gy][gx] !== targetValue || visited[gy][gx]) continue;

            var w = 0;
            while (
                gx + w < MAP_WIDTH &&
                grid[gy][gx + w] === targetValue &&
                !visited[gy][gx + w]
            ) {
                w++;
            }

            var h = 1;
            var canExpand = true;

            while (gy + h < MAP_HEIGHT && canExpand) {
                for (var i = 0; i < w; i++) {
                    if (
                        !grid[gy + h] ||
                        grid[gy + h][gx + i] !== targetValue ||
                        visited[gy + h][gx + i]
                    ) {
                        canExpand = false;
                        break;
                    }
                }
                if (canExpand) h++;
            }

            for (var dy = 0; dy < h; dy++) {
                for (var dx = 0; dx < w; dx++) {
                    visited[gy + dy][gx + dx] = true;
                }
            }

            rects.push({ x: gx, y: gy, w: w, h: h });
        }
    }

    return rects;
}

function getEditorCollisionData(sourceGrid) {
    // Fixed terrain only. Town-part collision remains owned by prop.collision.
    var grid = sourceGrid || getEditorBaseCollisionGrid();

    var passable = collisionGridToRects(1, grid);
    var blockedAll = collisionGridToRects(2, grid);
    var blockedRectsResult = [];
    var blockedPointsResult = [];

    for (var i = 0; i < blockedAll.length; i++) {
        var rect = blockedAll[i];

        if (rect.w === 1 && rect.h === 1) {
            blockedPointsResult.push({ x: rect.x, y: rect.y });
        } else {
            blockedRectsResult.push(rect);
        }
    }

    return {
        passableRects: passable,
        blockedRects: blockedRectsResult,
        blockedPoints: blockedPointsResult
    };
}

function handleEditorTap(tx, ty) {
    if (editTarget === 'props') {
        return;
    }

    if (editTarget === 'areaZones') {
        if (
            window.YUMANIWA_SPATIAL_EDITOR &&
            typeof window.YUMANIWA_SPATIAL_EDITOR.handleAreaZoneTap === 'function'
        ) {
            window.YUMANIWA_SPATIAL_EDITOR.handleAreaZoneTap(tx, ty);
        } else {
            updateEditorStatus("エリア編集モジュールを読み込めません");
        }
        return;
    }

    if (editTarget === 'blockedPoints') {
        recordTownEditorHistory();
        if (baseCollisionGrid[ty]) baseCollisionGrid[ty][tx] = 2;
        rebuildCollisionGridFromBase();
        updateEditorStatus("Point追加: (" + tx + ", " + ty + ")");
        return;
    }

    if (editStep === 0) {
        if (editTarget === 'triggers') {
            ensureTriggerEditorExtraFields();

            var hitIndex = getTriggerIndexAtTile(tx, ty);
            if (hitIndex >= 0) {
                selectExistingTriggerForEdit(hitIndex);
                return;
            }

            editingTriggerIndex = -1;
        }

        editStartX = tx;
        editStartY = ty;
        editStep = 1;
        currentHoverTile = { x: tx, y: ty };

        if (editTarget === 'triggers') {
            updateEditorStatus("新規トリガー範囲の終点をタップしてください");
        } else {
            updateEditorStatus("終点をタップしてください");
        }

        return;
    }

    if (editStep === 1) {
        var minX = Math.min(editStartX, tx);
        var minY = Math.min(editStartY, ty);
        var w = Math.max(editStartX, tx) - minX + 1;
        var h = Math.max(editStartY, ty) - minY + 1;
        var newRect = { x: minX, y: minY, w: w, h: h };

        if (editTarget === 'passableRects' || editTarget === 'blockedRects') {
            recordTownEditorHistory();
            var val = (editTarget === 'passableRects') ? 1 : 2;

            for (var cy = minY; cy < minY + h; cy++) {
                for (var cx = minX; cx < minX + w; cx++) {
                    if (cx >= 0 && cx < MAP_WIDTH && cy >= 0 && cy < MAP_HEIGHT) {
                        if (baseCollisionGrid[cy]) baseCollisionGrid[cy][cx] = val;
                    }
                }
            }

            rebuildCollisionGridFromBase();
            editStep = 0;
            currentHoverTile = null;
            updateEditorStatus("追加完了。次の始点をタップ");
            return;
        }

        if (editTarget === 'triggers') {
            ensureTriggerEditorExtraFields();
            recordTownEditorHistory();

            if (editingTriggerIndex >= 0 && editingTriggerIndex < triggers.length) {
                applyTriggerValues(editingTriggerIndex, getTriggerFormValues(newRect));
                updateEditorStatus("既存トリガーの範囲と内容を更新しました");
            } else {
                var values = getTriggerFormValues(newRect);
                triggers.push({
                    id: values.id || "new_trigger",
                    label: values.label || "新規トリガー",
                    actionLabel: values.actionLabel || "調べる",
                    area: values.area,
                    type: values.type || "inspect",
                    target: values.target || "",
                    text: values.text || ""
                });
                updateEditorStatus("新規トリガーを追加しました");
            }

            editStep = 0;
            currentHoverTile = null;
            editingTriggerIndex = -1;

            if (
                window.YUMANIWA_SPATIAL_EDITOR &&
                typeof window.YUMANIWA_SPATIAL_EDITOR.onTriggerSelectionChanged === 'function'
            ) {
                window.YUMANIWA_SPATIAL_EDITOR.onTriggerSelectionChanged();
            }
            return;
        }

        editStep = 0;
        currentHoverTile = null;
        updateEditorStatus("追加完了。次の始点をタップ");
    }
}


// Full-file Town Editor export was retired.
 // town-editor-safe-export.js owns the single session diff-v1 export.
 
// ==========================================
// 6. メインループと更新・判定
// ==========================================
// Keep movement, collisions and interaction timers in their original 60 Hz units.
// The browser may deliver 30, 60 or 120 frames per second. Never replay a long stall.
const TOWN_STEP_MS = 1000 / 60;
const townClock = {
    started: false, away: false, frame: null, last: null, remainder: 0,
    sinceDraw: 0, lastActive: 0, forceDraw: true
};

const townPressResets = [];
function releaseTownInput() {
    keys = {};
    clearDpadInput();
    for (const reset of townPressResets) reset();
}

function pauseTownLoop() {
    window.townStillness?.reset();
    if (townClock.frame !== null) cancelAnimationFrame(townClock.frame);
    townClock.frame = null;
    townClock.last = null;
    releaseTownInput();
    window.YUMANIWA_TOWN_INTERACTION.cancel();
    tapMarkerTimer = 0;
    player.isMoving = false;
    updatePlayerWalkAnimation(0);
}

function resumeTownLoop() {
    if (!townClock.started || townClock.away || document.hidden || townClock.frame !== null) return;
    townClock.last = null;
    townClock.remainder = 0;
    townClock.forceDraw = true;
    townClock.frame = requestAnimationFrame(gameLoop);
}

function startTownLoop() {
    if (townClock.started) return;
    townClock.started = true;
    document.addEventListener('visibilitychange', function() {
        if (document.hidden) pauseTownLoop();
        else resumeTownLoop();
    });
    window.addEventListener('pagehide', function() {
        townClock.away = true;
        pauseTownLoop();
    });
    window.addEventListener('pageshow', function() {
        townClock.away = false;
        resumeTownLoop();
    });
    resumeTownLoop();
}

function townDrawInterval(now, moving) {
    if (isEditMode || debugMode || isWorkPlayerOpen || window.YUMANIWA_TOWN_TRANSITION.isActive()) return 1;
    if (isStationGuideMapOpen || !isTownScene(currentScene)) return 5;
    if (isMessageOpen) return 4;
    if (moving || player.isMoving || tapMarkerTimer > 0) {
        townClock.lastActive = now;
        return 1;
    }
    return now - townClock.lastActive < 3000 ? 2 : 3;
}

function gameLoop(now) {
    townClock.frame = null;
    // The terminal owns its own animation loop. Resume for the first peel frame.
    if (currentScene === 'leisure_catalog' && window.patavisionHall?.covered?.()) return;
    if (document.hidden || townClock.away) return;

    // Both work fades need a live town. The opaque work sleeps until close.
    const layer = isWorkPlayerOpen && document.getElementById('work-player');
    const rimVisible = layer && !layer.inert && layer.matches?.('.tw-pending,.tw-preview,.tw-visible');
    if (layer && !layer.inert && !rimVisible && layer.classList.contains('visible') &&
        layer.getAnimations && !layer.getAnimations().length) {
        player.isMoving = false;
        updatePlayerWalkAnimation(0);
        return;
    }

    if (townClock.last === null) townClock.lastActive = now;
    const elapsed = Math.max(0, now - (townClock.last ?? now));
    townClock.last = now;
    townClock.remainder += Math.min(elapsed, 5 * TOWN_STEP_MS);
    // Small tolerance for fractional and precision-reduced frame timestamps.
    const steps = Math.floor((townClock.remainder + 0.5) / TOWN_STEP_MS);
    townClock.remainder -= steps * TOWN_STEP_MS;
    const moving = player.isMoving;
    for (let i = 0; i < steps; i++) {
        update();
        if (!canControlTownPlayer()) break;
    }

    townClock.sinceDraw += steps;
    // The narrow strip needs only 15 fps. Departure keeps the full frame rate.
    const interval = rimVisible ? 4 : townDrawInterval(now, moving);
    if (townClock.forceDraw || townClock.sinceDraw >= interval) {
        townClock.sinceDraw %= interval;
        window.townStillness?.step(now);
        townClock.forceDraw = false;
        draw();
    }
    townClock.frame = requestAnimationFrame(gameLoop);
}

function update() {
    if (!canControlTownPlayer()) {
        player.isMoving = false;
        updatePlayerWalkAnimation(0);
        return;
    }

    var dx = 0; var dy = 0;
    var manualInput = false;
    var movedDistance = 0;

    if (keys['ArrowUp'] || keys['w'] || keys['W'] || dpad.up || dpadStep === 'up') { dy -= player.speed; manualInput = true; }
    if (keys['ArrowDown'] || keys['s'] || keys['S'] || dpad.down || dpadStep === 'down') { dy += player.speed; manualInput = true; }
    if (keys['ArrowLeft'] || keys['a'] || keys['A'] || dpad.left || dpadStep === 'left') { dx -= player.speed; manualInput = true; }
    if (keys['ArrowRight'] || keys['d'] || keys['D'] || dpad.right || dpadStep === 'right') { dx += player.speed; manualInput = true; }

    dpadStep = null;
    if (manualInput) {
        var beforeManualX = player.x;
        var beforeManualY = player.y;

        window.YUMANIWA_TOWN_INTERACTION.cancel();
        
        if (dx !== 0 && dy !== 0) {
            dx *= 0.7071;
            dy *= 0.7071;
        }

        player.dir = (Math.abs(dx) > Math.abs(dy)) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');

        if (!checkCollision(player.x + dx, player.y)) player.x += dx;
        if (!checkCollision(player.x, player.y + dy)) player.y += dy;

        if (player.x < 0) player.x = 0;
        if (player.x + player.w > MAP_WIDTH * TILE_SIZE) player.x = MAP_WIDTH * TILE_SIZE - player.w;
        if (player.y < 0) player.y = 0;
        if (player.y + player.h > MAP_HEIGHT * TILE_SIZE) player.y = MAP_HEIGHT * TILE_SIZE - player.h;

        var manualMovedX = player.x - beforeManualX;
        var manualMovedY = player.y - beforeManualY;

        movedDistance = Math.sqrt(
            manualMovedX * manualMovedX +
            manualMovedY * manualMovedY
        );

        // 壁に当たって動いていない時は、足踏みしない。
        player.isMoving = movedDistance > 0.01;
        
        updateUI();
        updateInteractionHint();
        updateCurrentArea();

        // At a clamped map limit the player can press outward without moving.
        // Use net input, and still require the matching exit tile in tryTownEdgeWarp.
        if ((dx || dy) && tryTownEdgeWarp(player.dir)) return;
    } else {
        // 経路の最初・最後の短い一歩も含め、タップ移動中は歩行アニメを維持する。
        var tapPathWasActive = window.YUMANIWA_TOWN_INTERACTION.isMoving();
        var tapSceneId = currentScene;
        var beforeTapX = player.x;
        var beforeTapY = player.y;
        var moved = window.YUMANIWA_TOWN_INTERACTION.update();
        // Arrival may open an overlay or apply another scene/spawn.
        if (tapSceneId !== currentScene || isMessageOpen || isWorkPlayerOpen || isStationGuideMapOpen) {
            player.isMoving = false;
            updatePlayerWalkAnimation(0);
            return;
        }

        var tapMovedX = player.x - beforeTapX;
        var tapMovedY = player.y - beforeTapY;

        movedDistance = Math.sqrt(
            tapMovedX * tapMovedX +
            tapMovedY * tapMovedY
        );

        var movedThisFrame = movedDistance > 0.01;

        // 経路が続いている間は、タップ移動の歩行ポーズを保つ。
        player.isMoving =
            movedThisFrame ||
            tapPathWasActive ||
            window.YUMANIWA_TOWN_INTERACTION.isMoving();

        if (moved) {
            updateUI();
            updateInteractionHint();
            updateCurrentArea();
        }
    }

    if (movedDistance > 0.01 && window.TownVisits) window.TownVisits.moved(currentScene);
    updatePlayerWalkAnimation(movedDistance);

    if (tapMarkerTimer > 0) {
        tapMarkerTimer--;
    }
}


function getPlayerHitbox(x, y) { return { x: x + 3, y: y + 10, w: 10, h: 6 }; }

function checkCollision(x, y) {
    var rect = getPlayerHitbox(x, y);
    if (usesPixelMap() && window.townPixel.touchesDetail(rect.x,rect.y,rect.w,rect.h)) return true;
    var points = [
        { x: rect.x, y: rect.y }, { x: rect.x + rect.w - 1, y: rect.y },
        { x: rect.x, y: rect.y + rect.h - 1 }, { x: rect.x + rect.w - 1, y: rect.y + rect.h - 1 }
    ];
    for (var i = 0; i < points.length; i++) {
        var tx = Math.floor(points[i].x / TILE_SIZE); var ty = Math.floor(points[i].y / TILE_SIZE);
        if (tx < 0 || tx >= MAP_WIDTH || ty < 0 || ty >= MAP_HEIGHT) return true;
        var val = collisionGrid[ty][tx];
        if (val === 0 || val === 2) return true;
    }
    return false;
}

function isColliding(r1, r2) { return r1.x < r2.x + r2.w && r1.x + r1.w > r2.x && r1.y < r2.y + r2.h && r1.y + r1.h > r2.y; }

function getNearbyTrigger() {
    const door=window.townPixel?.streetDoor();if(door)return door;
    var checkX = player.x;
    var checkY = player.y;
    var checkSize = TILE_SIZE;

    if (player.dir === 'up') checkY -= checkSize;
    if (player.dir === 'down') checkY += checkSize;
    if (player.dir === 'left') checkX -= checkSize;
    if (player.dir === 'right') checkX += checkSize;

    var targetRect = getPlayerHitbox(checkX, checkY);
    var pRect = getPlayerHitbox(player.x, player.y);

    for (var i = 0; i < triggers.length; i++) {
        var t = triggers[i];
        if (!t || !t.area || t.enabled === false) continue;
        var tr = {
            x: t.area.x * TILE_SIZE,
            y: t.area.y * TILE_SIZE,
            w: t.area.w * TILE_SIZE,
            h: t.area.h * TILE_SIZE
        };

        if (isDedicatedGhostTrigger(t) ? isPlayerNearTrigger(t) :
            isColliding(targetRect, tr) || isColliding(pRect, tr)) {
            return t;
        }
    }

    return null;
}



var interactionHintLayoutFrame = 0;

function getElementOuterWidth(el) {
    if (!el) return 0;

    var style = window.getComputedStyle(el);
    var marginLeft = parseFloat(style.marginLeft) || 0;
    var marginRight = parseFloat(style.marginRight) || 0;

    return el.scrollWidth + marginLeft + marginRight;
}

function refreshInteractionHintTextLayout(hintEl) {
    if (!hintEl) return;

    if (interactionHintLayoutFrame) {
        window.cancelAnimationFrame(interactionHintLayoutFrame);
        interactionHintLayoutFrame = 0;
    }

    hintEl.classList.remove("hint-compact");
    hintEl.classList.remove("hint-tight");

    interactionHintLayoutFrame = window.requestAnimationFrame(function() {
        interactionHintLayoutFrame = 0;

        if (!hintEl.classList.contains("visible")) return;

        var labelEl = document.getElementById("interaction-label");
        var actionEl = document.getElementById("interaction-action");
        var screenEl = document.getElementById("town-screen");
        var screenWidth = screenEl ? screenEl.clientWidth : window.innerWidth;
        var maxWidth = Math.max(180, screenWidth - 28);

        function requiredWidth() {
            var style = window.getComputedStyle(hintEl);
            var gap = parseFloat(style.columnGap || style.gap) || 0;
            var padding =
                (parseFloat(style.paddingLeft) || 0) +
                (parseFloat(style.paddingRight) || 0);
            var border =
                (parseFloat(style.borderLeftWidth) || 0) +
                (parseFloat(style.borderRightWidth) || 0);

            return (
                getElementOuterWidth(labelEl) +
                getElementOuterWidth(actionEl) +
                gap +
                padding +
                border
            );
        }

        if (requiredWidth() > maxWidth) {
            hintEl.classList.add("hint-compact");
        }

        if (requiredWidth() > maxWidth) {
            hintEl.classList.add("hint-tight");
        }
    });
}

function getAreaTitleLines(zone) {
    if (!zone) return [""];

    if (Array.isArray(zone.titleLines)) {
        var explicitLines = zone.titleLines
            .map(function(line) { return String(line || "").trim(); })
            .filter(function(line) { return !!line; })
            .slice(0, 2);

        if (explicitLines.length) {
            return explicitLines;
        }
    }

    var title = String(zone.title || "").trim();
    if (!title) return [""];

    if (title.indexOf("\n") >= 0) {
        var writtenLines = title
            .split(/\n+/)
            .map(function(line) { return line.trim(); })
            .filter(function(line) { return !!line; })
            .slice(0, 2);

        if (writtenLines.length) {
            return writtenLines;
        }
    }

    var chars = Array.from(title);

    // 画面幅に十分収まる短い名称は、むやみに分割しない。
    if (chars.length <= 8) {
        return [title];
    }

    // 施設名でよく使う語尾を優先し、意味の切れ目で改行する。
    var preferredSuffixes = [
        "センター",
        "研究所",
        "案内所",
        "資料館",
        "美術館",
        "博物館",
        "商店街"
    ];

    for (var i = 0; i < preferredSuffixes.length; i++) {
        var suffix = preferredSuffixes[i];

        if (
            title.endsWith(suffix) &&
            title.length > suffix.length + 2
        ) {
            var prefix = title.slice(0, -suffix.length).trim();

            if (prefix) {
                return [prefix, suffix];
            }
        }
    }

    // 空白がある名称は、中央に近い空白を候補にする。
    var spaces = [];
    for (var n = 0; n < chars.length; n++) {
        if (/\s/.test(chars[n])) spaces.push(n);
    }

    if (spaces.length) {
        var middle = chars.length / 2;
        spaces.sort(function(a, b) {
            return Math.abs(a - middle) - Math.abs(b - middle);
        });

        var splitAtSpace = spaces[0];
        var first = chars.slice(0, splitAtSpace).join("").trim();
        var second = chars.slice(splitAtSpace + 1).join("").trim();

        if (first && second) {
            return [first, second];
        }
    }

    // 最後の保険として、極端に片方が短くならない位置で2行に均等化する。
    var splitAt = Math.ceil(chars.length / 2);
    splitAt = Math.max(3, Math.min(chars.length - 3, splitAt));

    return [
        chars.slice(0, splitAt).join(""),
        chars.slice(splitAt).join("")
    ];
}

function updateInteractionHint() {
    var hintEl = document.getElementById("interaction-hint");

    if (!hintEl) {
        return;
    }

    if (
        isEditMode ||
        !isTownScene(currentScene)
    ) {
        hintEl.classList.remove("visible");
        hintEl.classList.remove("hint-pressed");
        hintEl.classList.remove("hint-compact");
        hintEl.classList.remove("hint-tight");
        hintEl.setAttribute("aria-hidden", "true");
        return;
    }

    var t = getNearbyTrigger();
    if (window.townStillness?.skipButton(t) || window.townStillness?.atSign()) t = null;
    hintEl.inert = !t;
    hintEl.tabIndex = t ? 0 : -1;

    if (t) {
        var label = t.id === "shinpo_board_trigger" ? "掲示板" : t.label || "";
        var actionLabel = t.actionLabel || "調べる";
        var labelEl = document.getElementById("interaction-label");
        var actionEl = document.getElementById("interaction-action");

        if (window.TownLanguage) {
            label = window.TownLanguage.text(label);
            actionLabel = window.TownLanguage.text(actionLabel);
        }
        if (labelEl) labelEl.innerText = label;
        if (actionEl) actionEl.innerText = actionLabel;

        hintEl.classList.add("visible");
        hintEl.setAttribute("aria-hidden", "false");
        hintEl.setAttribute(
            "aria-label",
            !label ? actionLabel : document.documentElement?.lang === "en" ? actionLabel + ": " + label : label + (actionLabel === "入る" ? "に" : "を") + actionLabel
        );

        refreshInteractionHintTextLayout(hintEl);
    } else {
        hintEl.classList.remove("visible");
        hintEl.classList.remove("hint-pressed");
        hintEl.classList.remove("hint-compact");
        hintEl.classList.remove("hint-tight");
        hintEl.setAttribute("aria-hidden", "true");
    }
}

function updateCurrentArea() {
    // Start the full title lifetime with the incoming scene, never behind the veil.
    if (!isTownScene(currentScene) || window.YUMANIWA_TOWN_TRANSITION.waitingForArrival()) return;

    var pRect = getPlayerHitbox(player.x, player.y);
    var centerX = pRect.x + pRect.w / 2;
    var centerY = pRect.y + pRect.h / 2;
    var tileX = Math.floor(centerX / TILE_SIZE);
    var tileY = Math.floor(centerY / TILE_SIZE);

    var foundZone = null;
    for (var i = 0; i < areaZones.length; i++) {
        var z = areaZones[i];
        if (tileX >= z.area.x && tileX < z.area.x + z.area.w && tileY >= z.area.y && tileY < z.area.y + z.area.h) {
            foundZone = z;
            break;
        }
    }

    if (foundZone && foundZone.id !== currentAreaId) {
        currentAreaId = foundZone.id;
        showAreaTitle(foundZone);
    }
}

var areaRevealTimer;
function showAreaTitle(zone) {
    if (isEditMode) return;

    var titleEl = document.getElementById("area-title");
    var mainEl = document.getElementById("area-title-main");
    var subEl = document.getElementById("area-title-sub");

    if (!titleEl || !mainEl || !subEl) return;

    var titleLines = getAreaTitleLines(zone);

    mainEl.textContent = titleLines.join("\n");
    subEl.textContent = zone.subtitle || "";
    titleEl.classList.toggle("multi-line", titleLines.length > 1);
    window.townPixel?.setDistrict(currentScene,true);

    titleEl.classList.remove("visible");
    clearTimeout(areaRevealTimer);
    areaRevealTimer=setTimeout(function() {
        if(isTownScene(currentScene))titleEl.classList.add("visible");
    }, 50);

    if (areaTitleTimer) clearTimeout(areaTitleTimer);
    areaTitleTimer = setTimeout(function() {
        titleEl.classList.remove("visible");
    }, 2200);
}

// ==========================================
// 7. UI・シーン・RPGメニュー管理
// ==========================================
function updateUI() {
    var tileX = Math.floor((player.x + player.w/2) / TILE_SIZE);
    var tileY = Math.floor((player.y + player.h/2) / TILE_SIZE);
    var sceneName = currentScene;
    if (isTownScene(currentScene)) sceneName = getTownSceneTitle(currentScene);
    else if (DESTINATIONS[currentScene]) sceneName = DESTINATIONS[currentScene].title;
    if (window.townPixel) window.townPixel.setDistrict(currentScene);
    else document.getElementById('scene-name').innerText = sceneName;
    if (debugMode) document.getElementById('coord-display').innerText = "現在座標: (" + tileX + ", " + tileY + ")";
}

// ★ 追加: テキストフォーマットの共通化
function formatText(text) {
    return String(text || "").replace(/\n/g, "<br>");
}

function showMessage(text, dialogue = false) {
    pendingWarp = null;
    window.YUMANIWA_TOWN_INTERACTION.cancel();
    var msg = formatText(text);
    var msgWin = document.getElementById('message-window');
    var backdrop = document.getElementById('message-backdrop');

    msgWin.classList.toggle('town-dialogue', dialogue === true);
    const speech=document.getElementById('speech');
    if(isMessageOpen)window.townPixel?.dissolve(speech,true,195);
    speech.innerHTML=msg;
    window.TownLanguage?.render(speech);
    msgWin.inert=false;
    msgWin.style.display='block';
    speech.scrollTop=0;
    msgWin.scrollTop=0;

    if (backdrop) {
        backdrop.style.display = 'block';
    }

    isMessageOpen = true;
    window.townPixel?.fitSpeech();
    clearDpadInput();
    updateControlVisibility();
}


function closeMessage() { 
    pendingWarp = null;
    var msgWin = document.getElementById('message-window');
    var backdrop = document.getElementById('message-backdrop');

    msgWin.inert=true;
    msgWin.style.display = 'none';

    if (backdrop) {
        backdrop.style.display = 'none';
    }

    isMessageOpen = false; 
    updateControlVisibility();

    if (typeof updateInteractionHint === "function") {
        updateInteractionHint();
    }
}


function resetDestinationState() {
    currentDestinationId = null;
    destinationViewMode = "intro";
    currentDestinationMessage = "";
    currentDestinationMessageTitle = "";
}

function getDestinationListViewMode(destId) {
    if (destId === "shinpo_board") return "note_rack";

    return destId === "leisure_catalog"
        ? "work_guide"
        : "menu";
}

function getDestinationInitialViewMode(destId) {
    if (destId === "shinpo_board") return "note_rack";
    if (destId === "leisure_catalog") return "work_guide";
    return "intro";
}

function getDestinationReturnSceneId(destOrId) {
    var dest = (typeof destOrId === "string") ? DESTINATIONS[destOrId] : destOrId;

    if (dest && dest.returnScene && isTownScene(dest.returnScene)) {
        return dest.returnScene;
    }

    return "station_plaza";
}

function getDestinationReturnLabel(destOrId) {
    var dest = (typeof destOrId === "string") ? DESTINATIONS[destOrId] : destOrId;

    if (dest && dest.returnLabel) {
        return dest.returnLabel;
    }

    return "駅前";
}

window.backToDestinationReturnScene = function(destId) {
    restoreTownWindowReturnPoint(
        getDestinationReturnSceneId(destId || currentDestinationId)
    );
};


function prepareSceneUiForChange() {
    var sceneContainer = document.getElementById('scene-container');
    var areaTitle = document.getElementById('area-title');
    var interactionHint = document.getElementById('interaction-hint');

    clearTimeout(areaRevealTimer);
    if (areaTitle) areaTitle.classList.remove('visible');
    if (interactionHint) {
        interactionHint.classList.remove('visible');
        interactionHint.inert = true;
    }

    var btnAction = document.getElementById('btn-action');
    if (btnAction) {
        btnAction.innerText = "調べる";
        window.TownLanguage?.render(btnAction);
    }

    return sceneContainer;
}

function changeTownScene(sceneId, spawnKey, transitionToken) {
    if (!window.YUMANIWA_TOWN_TRANSITION.acceptSceneChange(transitionToken)) return false;
    window.YUMANIWA_TOWN_INTERACTION.cancel();
    pendingWarp = null;
    if (!canLeaveTownEditorSession(sceneId)) return false;
    var validation = validateTownSceneRequest(sceneId, spawnKey);
    if (!validation.ok) {
        reportTownSceneTransitionFailure(sceneId, validation.errors);
        return false;
    }

    prepareSceneUiForChange();
    currentScene = sceneId;
    window.patavisionHall?.visit?.(sceneId === 'leisure_center_map');
    if (window.YUMANIWA_CREATION_UI) window.YUMANIWA_CREATION_UI.refresh();
    resetDestinationState();
    closeDestinationScene();

    if (!applyTownSceneDefinition(sceneId, spawnKey || 'default', transitionToken)) {
        reportTownSceneTransitionFailure(
            sceneId,
            lastTownSceneValidationErrors
        );
        return false;
    }

    clearDpadInput();
    updateControlVisibility();
    if (window.YUMANIWA_ARRIVAL_READY && !isDirectWorkVisit) window.TownRoutes?.scene();
    if (window.YUMANIWA_ARRIVAL_READY && !isDirectWorkVisit) window.TownVisits?.district?.(sceneId);
    return true;
}

// ★ RPG共通メニューの生成と遷移
window.changeScene = function(sceneId, spawnKey, transitionToken) {
    if (!window.YUMANIWA_TOWN_TRANSITION.acceptSceneChange(transitionToken)) return false;
    window.YUMANIWA_TOWN_INTERACTION.cancel();
    pendingWarp = null;
    if (isTownScene(sceneId)) {
        return changeTownScene(sceneId, spawnKey, transitionToken);
    }

    // 町内から、お店・看板などの専用画面へ移る直前に位置を保存
    if (isTownScene(currentScene)) {
        rememberTownWindowReturnPoint();
    }

    prepareSceneUiForChange();
    currentScene = sceneId;
    if (window.YUMANIWA_CREATION_UI) window.YUMANIWA_CREATION_UI.refresh();

    updateUI();
    openDestination(sceneId);
    clearDpadInput();
    updateControlVisibility();
    return true;
};



window.openDestination = function(destId) {
    currentDestinationId = destId;
    if (destId === 'leisure_catalog') window.TownRoutes?.terminal?.();

    if (
        destId === "leisure_catalog" &&
        window.YUMANIWA_WORK_GUIDE &&
        typeof window.YUMANIWA_WORK_GUIDE.enter === "function"
    ) {
        window.YUMANIWA_WORK_GUIDE.enter();
    }

    // 新報は新聞ラック、展示ガイドは専用端末を直接開く。
    // どちらも不要な「つづける」画面を挟まない。
    destinationViewMode = getDestinationInitialViewMode(destId);
    currentDestinationMessage = "";
    currentDestinationMessageTitle = "";
    renderDestination();
};

window.renderDestination = function() {
    var dest = DESTINATIONS[currentDestinationId];
    if (!dest) return;

    var html = "";
    if (destinationViewMode === "intro") {
        html = renderDestinationIntro(dest);
    } else if (destinationViewMode === "menu") {
        html = renderDestinationMenu(dest);
    } else if (destinationViewMode === "message") {
        html = renderDestinationMessage(dest, currentDestinationMessageTitle, currentDestinationMessage);
    } else if (destinationViewMode === "note_rack") {
        html = renderNoteCardRack(dest);
    } else if (
        destinationViewMode === "work_guide" &&
        window.YUMANIWA_WORK_GUIDE &&
        typeof window.YUMANIWA_WORK_GUIDE.render === "function"
    ) {
        html = window.YUMANIWA_WORK_GUIDE.render(dest);
    }

    var sceneContainer = document.getElementById('scene-container');
    if (window.townPixel) window.townPixel.menuEnter(sceneContainer,html,destinationViewMode === "note_rack",currentDestinationId);
    else {
        sceneContainer.classList.toggle('newspaper-rack', destinationViewMode === 'note_rack');
        sceneContainer.innerHTML = html;
        sceneContainer.style.display = 'block';
    }
    // The reader shell survives page changes. Keep only its current exit,
    // outside the scrolling choices, with the original handler and keyboard order.
    sceneContainer.querySelector(':scope > .town-exit')?.remove();
    const exit = sceneContainer.querySelector('.rpg-window .rpg-back:not([data-guide-action]), [data-guide-action="exit"]');
    if (exit && destinationViewMode !== 'note_rack') {
        exit.classList.add('town-exit');
        exit.textContent = '町へ戻る';
        sceneContainer.append(exit);
    }
    window.TownLanguage?.render(sceneContainer);

    if (
        destinationViewMode === "work_guide" &&
        window.YUMANIWA_WORK_GUIDE &&
        typeof window.YUMANIWA_WORK_GUIDE.bind === "function"
    ) {
        window.YUMANIWA_WORK_GUIDE.bind(sceneContainer, dest);
    }

    if (destinationViewMode !== "note_rack") {
        resetRpgMenuCursor();
    }
};

window.renderDestinationIntro = function(dest) {
    var html = '<div class="rpg-window">';
    html += '<div class="rpg-window-header">';
    html += '<div class="rpg-title">' + dest.title + '</div>';
    if (dest.subtitle) html += '<div class="rpg-subtitle">' + dest.subtitle + '</div>';
    html += '</div>';

    if (dest.description) html += '<p class="rpg-description">' + formatText(dest.description) + '</p>';
    if (dest.flavor) html += '<p class="rpg-flavor">' + formatText(dest.flavor) + '</p>';

    html += '<div class="rpg-menu-list">';
    html += '<button class="rpg-menu-item town-decide" onclick="returnDestinationMenu()">つづける</button>';
    html += '<button class="rpg-menu-item rpg-back" onclick="backToDestinationReturnScene(\'' + dest.id + '\')">' + getDestinationReturnLabel(dest) + 'へ戻る</button>';
    html += '</div></div>';

    return html;
};

// 施設メニュー内の作品一覧は、DESTINATIONSに固定で書かず WORKS から組み立てる。
// 既存の最初の作品項目を「差し込み位置」として使うため、
// 作品を追加・公開しただけで同じ施設の一覧に自動で反映される。
function getDestinationMenuItems(dest) {
    var baseItems = (dest && dest.items) ? dest.items : [];
    var result = [];
    var insertedVenues = {};

    for (var i = 0; i < baseItems.length; i++) {
        var item = baseItems[i];
        var work = item && item.workId ? getWorkById(item.workId) : null;
        var venue = work && work.venue ? work.venue : "";

        if (venue) {
            if (!insertedVenues[venue]) {
                var visibleWorks = buildWorkMenuItems(venue);
                for (var w = 0; w < visibleWorks.length; w++) {
                    result.push(visibleWorks[w]);
                }
                insertedVenues[venue] = true;
            }
            // 古い個別の作品項目は、上で生成した一覧に置き換える。
            continue;
        }

        result.push(item);
    }

    return result;
}

// The menu and its reading pane use the same frame at these two stops.
function townReaderClass(dest) {
    if (dest.id === 'town_update_history') return ' town-reader town-records';
    if (dest.id === 'town_feedback_box') return ' town-reader town-post';
    return '';
}

window.renderDestinationMenu = function(dest) {
    if (!document.getElementById("destination-work-shelf-style")) {
        var style = document.createElement("style");
        style.id = "destination-work-shelf-style";

        style.textContent =
            ".rpg-menu-item.rpg-work-shelf-item{" +
                "display:block;" +
                "position:relative;" +
                "width:100%;" +
                "box-sizing:border-box;" +
                "text-align:left;" +
                "padding:13px 14px 12px 27px;" +
                "line-height:1.45;" +
            "}" +

            // 既存の選択カーソルがカード左端に出ても、
            // 文字に重ならないよう本文側の余白を確保する。
            ".rpg-menu-item.rpg-work-shelf-item.rpg-menu-selected{" +
                "padding-left:38px;" +
            "}" +

            ".rpg-work-shelf-category{" +
                "display:block;" +
                "margin-bottom:4px;" +
                "font-size:10px;" +
                "font-weight:800;" +
                "letter-spacing:.12em;" +
                "opacity:.68;" +
            "}" +

            ".rpg-work-shelf-title{" +
                "display:block;" +
                "font-size:15px;" +
                "font-weight:800;" +
                "line-height:1.5;" +
            "}" +

            ".rpg-work-shelf-description{" +
                "display:block;" +
                "margin-top:5px;" +
                "font-size:12px;" +
                "font-weight:500;" +
                "line-height:1.55;" +
                "opacity:.78;" +
            "}" +

            ".rpg-work-shelf-played{" +
                "display:inline-block;" +
                "margin-top:7px;" +
                "padding:2px 7px;" +
                "border-radius:999px;" +
                "font-size:10px;" +
                "font-weight:800;" +
                "letter-spacing:.04em;" +
                "background:rgba(255,244,223,.12);" +
                "opacity:.82;" +
            "}" +

            ".rpg-work-shelf-return-guide{" +
                "box-sizing:border-box;" +
                "margin:0 0 16px;" +
                "padding:11px 13px;" +
                "border:2px solid rgba(255,239,200,.34);" +
                "border-radius:12px;" +
                "background:rgba(255,244,223,.07);" +
                "font-size:13px;" +
                "line-height:1.7;" +
                "opacity:.9;" +
            "}" +

            "@media (max-width:720px){" +
                ".rpg-menu-item.rpg-work-shelf-item{" +
                    "padding:12px 12px 11px 27px;" +
                "}" +

                ".rpg-menu-item.rpg-work-shelf-item.rpg-menu-selected{" +
                    "padding-left:38px;" +
                "}" +

                ".rpg-work-shelf-title{" +
                    "font-size:14px;" +
                "}" +

                ".rpg-work-shelf-description{" +
                    "font-size:11px;" +
                "}" +
            "}";

        document.head.appendChild(style);
    }

    var html = '<div class="rpg-window' + townReaderClass(dest) + '">';

    html += '<div class="rpg-window-header">';
    html += '<div class="rpg-title">' + dest.title + '</div>';

    if (dest.subtitle) {
        html += '<div class="rpg-subtitle">' + dest.subtitle + '</div>';
    }

    html += '</div>';

    if (
        typeof destinationReturnGuideText !== "undefined" &&
        destinationReturnGuideText
    ) {
        html += '<div class="rpg-work-shelf-return-guide">';
        html += formatText(destinationReturnGuideText);
        html += '</div>';
    }

    if (dest.menuTitle) {
        html += '<div class="rpg-menu-title">' + dest.menuTitle + '</div>';
    }

    html += '<div class="rpg-menu-list">';

    var menuItems = getDestinationMenuItems(dest);

    for (var i = 0; i < menuItems.length; i++) {
        var item = menuItems[i];
        if (!item) continue;

        if (item.kind === "back") {
            html +=
                '<button type="button" class="rpg-menu-item rpg-back" ' +
                'onclick="backToDestinationReturnScene(\'' +
                dest.id +
                '\')">' +
                item.label +
                '</button>';

            continue;
        }

        var isWorkItem = !!item.workId;
        var buttonClass = "rpg-menu-item";

        if (isWorkItem) {
            buttonClass += " rpg-work-shelf-item";
        }

        html +=
            '<button type="button" class="' +
            buttonClass +
            '" onclick="handleDestinationMenuItem(\'' +
            dest.id +
            "', " +
            i +
            ')">';

        if (isWorkItem) {
            if (item.menuCategory) {
                html +=
                    '<span class="rpg-work-shelf-category">' +
                    item.menuCategory +
                    '</span>';
            }

            html +=
                '<span class="rpg-work-shelf-title">' +
                item.label +
                '</span>';

            if (item.menuDescription) {
                html +=
                    '<span class="rpg-work-shelf-description">' +
                    item.menuDescription +
                    '</span>';
            }

            if (
                typeof lastClosedWorkId !== "undefined" &&
                lastClosedWorkId &&
                item.workId === lastClosedWorkId
            ) {
                html +=
                    '<span class="rpg-work-shelf-played">' +
                    "さっき遊びました" +
                    '</span>';
            }
        } else {
            html += item.label;
        }

        html += '</button>';
    }

    html += '</div>';
    html += '</div>';

    return html;
};





window.renderDestinationMessage = function(dest, title, text) {
    var reader = townReaderClass(dest);
    var html = '<div class="rpg-window' + reader + '">';
    if (reader) html += '<div class="town-reader-text" tabindex="0">';
    html += '<div class="rpg-window-header">';
    html += '<div class="rpg-title">' + title + '</div>';
    html += '</div>';

    html += '<p class="rpg-description">' + formatText(text) + '</p>';
    if (reader) html += '</div>';

    html += '<div class="rpg-menu-list" style="margin-top: 20px;">';
    html += '<button class="rpg-menu-item" onclick="returnDestinationMenu()">選択肢へ戻る</button>';
    html += '<button class="rpg-menu-item rpg-back" onclick="backToDestinationReturnScene(\'' + dest.id + '\')">' + getDestinationReturnLabel(dest) + 'へ戻る</button>';
    html += '</div></div>';

    return html;
};

window.showDestinationMessage = function(title, text) {
    destinationViewMode = "message";
    currentDestinationMessageTitle = title;
    currentDestinationMessage = text;
    renderDestination();
};

window.returnDestinationMenu = function() {
    destinationViewMode = "menu";
    currentDestinationMessage = "";
    currentDestinationMessageTitle = "";
    renderDestination();
};

function closeDestinationScene() {
    var sceneContainer = document.getElementById('scene-container');
    if (window.townPixel) window.townPixel.menuExit(sceneContainer);
    else {
        sceneContainer.classList.remove('newspaper-rack');
        sceneContainer.style.display = 'none';
        sceneContainer.innerHTML = '';
    }
    rpgMenuCursorIndex = 0;
    updateInteractionHint();
    updateCurrentArea();
}


// ==========================================
// 湯間庭新報 / note読書室
// noteは通常ページを直接iframeへ入れず、note公式の埋め込みURLを使う。
// 記事URLの /n/ 以降から埋め込みURLを組み立てるため、日々の更新ではnotes.jsに
// 通常のurlだけ追加すればよい。
function getNoteArticleByUrl(url) {
    var target = String(url || "").split("?")[0].replace(/\/+$/, "");
    if (!target) return null;

    var source = (typeof getVisibleNoteArticles === "function")
        ? getVisibleNoteArticles()
        : (typeof NOTE_ARTICLES !== "undefined" ? NOTE_ARTICLES : []);

    for (var i = 0; i < source.length; i++) {
        var article = source[i];
        var articleUrl = String((article && article.url) || "").split("?")[0].replace(/\/+$/, "");
        if (articleUrl === target) return article;
    }
    return null;
}

function getNoteEmbedUrl(article) {
    if (!article) return "";

    // 将来、note側で専用URLが必要になった場合も、notes.jsの embedUrl を優先できる。
    if (article.embedUrl) return article.embedUrl;

    var url = String(article.url || "");
    var match = url.match(/\/n\/(n[a-z0-9]+)(?:[/?#]|$)/i);
    if (!match) return "";

    return "https://note.com/embed/notes/" + match[1];
}


// 湯間庭新報 / noteカードラック
// すべての記事を棚に並べず、開くたびに四つの役割で選んで見せる。
// 最新は町の現在地、ピックアップとふらりとは毎回入れ替わり、
// おすすめは町内で開いたカードだけを手がかりに決める。
function getSortedNoteArticlesForRack() {
    var source = (typeof getVisibleNoteArticles === "function")
        ? getVisibleNoteArticles()
        : (typeof NOTE_ARTICLES !== "undefined" ? NOTE_ARTICLES : []);

    var articles = [];
    for (var i = 0; i < source.length; i++) {
        if (source[i] && source[i].title && source[i].url) {
            articles.push(source[i]);
        }
    }

    // notes.js の並びに依存せず、新しい記事から見せる。
    articles.sort(function(a, b) {
        var aDate = (typeof getNotePublishDate === "function") ? getNotePublishDate(a) : "";
        var bDate = (typeof getNotePublishDate === "function") ? getNotePublishDate(b) : "";
        return String(bDate).localeCompare(String(aDate));
    });

    return articles;
}

function getNoteRackArticleId(article) {
    return String((article && (article.id || article.url)) || "");
}

function getNoteArticleById(articleId) {
    var id = String(articleId || "");
    if (!id) return null;

    var articles = getSortedNoteArticlesForRack();
    for (var i = 0; i < articles.length; i++) {
        if (getNoteRackArticleId(articles[i]) === id) return articles[i];
    }
    return null;
}

function escapeNoteRackHtml(value) {
    return String(value || "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/\"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

function escapeNoteRackJsString(value) {
    return String(value || "")
        .replace(/\\/g, "\\\\")
        .replace(/'/g, "\\'")
        .replace(/\r/g, "")
        .replace(/\n/g, "");
}

function readShinpoOpenHistory() {
    try {
        var raw = window.localStorage.getItem(SHINPO_HISTORY_KEY);
        var parsed = raw ? JSON.parse(raw) : [];
        return Array.isArray(parsed) ? parsed : [];
    } catch (err) {
        return [];
    }
}

function writeShinpoOpenHistory(history) {
    try {
        window.localStorage.setItem(
            SHINPO_HISTORY_KEY,
            JSON.stringify((history || []).slice(0, SHINPO_HISTORY_LIMIT))
        );
    } catch (err) {
        // プライベートブラウズ等で保存できない場合でも、ラック自体は使える。
    }
}

function recordShinpoArticleOpen(article) {
    var id = getNoteRackArticleId(article);
    if (!id) return;

    var history = readShinpoOpenHistory();
    var next = [{ id: id, openedAt: Date.now() }];

    for (var i = 0; i < history.length; i++) {
        if (history[i] && history[i].id && history[i].id !== id) {
            next.push(history[i]);
        }
    }

    writeShinpoOpenHistory(next);
}

function getNoteArticleThemes(article) {
    if (article && Array.isArray(article.themes) && article.themes.length) {
        return article.themes.slice();
    }

    if (Array.isArray(article?.tags) && article.tags.length) return article.tags.slice();
    // 日々の更新時にタグ入力を必須にしないため、まずはタイトルから軽く推定する。
    // 将来 notes.js に themes: ["game", "making"] を付ければ、そちらを優先できる。
    var text = String((article && article.title) || "").toLowerCase();
    var themes = [];

    function addTheme(name, words) {
        for (var i = 0; i < words.length; i++) {
            if (text.indexOf(String(words[i]).toLowerCase()) !== -1) {
                if (themes.indexOf(name) === -1) themes.push(name);
                return;
            }
        }
    }

    addTheme("game", ["ゲーム", "ボード", "焼き鳥", "すごろく"]);
    addTheme("app", ["アプリ", "ui", "steamclock", "coffeefactory", "chorddrift", "vectoboy", "vectorboy", "iromix", "dotcleaner"]);
    addTheme("making", ["自作", "作っ", "つく", "作る", "描く", "コード"]);
    addTheme("ai", ["ai", "生成"]);
    addTheme("rakugaki", ["らくがき", "触る", "気持ちいい"]);
    addTheme("time", ["時間", "時計", "カレンダー"]);
    addTheme("thoughts", ["夜", "思い出", "距離感", "残る", "売る", "保存"]);

    if (!themes.length) themes.push("thoughts");
    return themes;
}

function hasCommonNoteTheme(a, b) {
    for (var i = 0; i < a.length; i++) {
        if (b.indexOf(a[i]) !== -1) return true;
    }
    return false;
}

function getUnusedNoteRackArticles(articles, usedIds) {
    var result = [];
    for (var i = 0; i < articles.length; i++) {
        var article = articles[i];
        if (article && !usedIds[getNoteRackArticleId(article)]) {
            result.push(article);
        }
    }
    return result;
}

function pickRandomNoteRackArticle(articles, usedIds) {
    var candidates = getUnusedNoteRackArticles(articles, usedIds || {});
    if (!candidates.length) return null;
    return candidates[Math.floor(Math.random() * candidates.length)];
}

function pickRecommendedNoteRackArticle(articles, usedIds) {
    var history = readShinpoOpenHistory();
    if (!history.length) return null;

    var candidates = getUnusedNoteRackArticles(articles, usedIds || {});
    var best = null;
    var bestScore = 0;

    for (var i = 0; i < candidates.length; i++) {
        var candidate = candidates[i];
        var candidateThemes = getNoteArticleThemes(candidate);
        var score = 0;

        for (var h = 0; h < history.length && h < 8; h++) {
            var pastArticle = getNoteArticleById(history[h] && history[h].id);
            if (!pastArticle) continue;

            var weight = 8 - h;
            if (hasCommonNoteTheme(candidateThemes, getNoteArticleThemes(pastArticle))) {
                score += weight * 10;
            }
        }

        // ごく小さな揺らぎを入れ、同点なら毎回同じ一枚に張り付かないようにする。
        score += Math.random() * 0.01;

        if (score > bestScore) {
            bestScore = score;
            best = candidate;
        }
    }

    return bestScore > 0 ? best : null;
}

function buildNoteRackSelection() {
    // The archive keeps all public issues. Only opted-in issues enter the rack.
    var articles = getSortedNoteArticlesForRack().filter(function(article) {
        return typeof SHINPO_RACK === "undefined" ? article.showInShinpo !== false : article.showInShinpo === true;
    });
    var slots = [];
    var usedIds = {};

    function add(article, label, kind) {
        if (!article) return false;
        var id = getNoteRackArticleId(article);
        if (!id || usedIds[id]) return false;

        usedIds[id] = true;
        slots.push({ article: article, label: label, kind: kind });
        return true;
    }

    if (!articles.length) return slots;

    // 1. 町の現在地。
    add(articles[0], "最新", "latest");

    // 2. 未選択の町内紙面から一枚。なければ従来のfeatured / pickup・直近記事へ戻る。
    var localPool = [];
    var featuredPool = [];
    for (var i = 1; i < articles.length; i++) {
        if (articles[i].archivePage && !usedIds[getNoteRackArticleId(articles[i])]) {
            localPool.push(articles[i]);
        }
        if (articles[i].featured === true || articles[i].pickup === true) {
            featuredPool.push(articles[i]);
        }
    }
    var fixedId = typeof SHINPO_RACK !== "undefined" && SHINPO_RACK.slots?.find(slot => slot.mode === "fixed")?.articleId;
    var fixed = articles.find(article => fixedId && article.id === fixedId && !usedIds[fixedId]);
    if (fixed) localPool = [fixed];
    var recentPool = articles.slice(1, Math.min(articles.length, 10));
    add(pickRandomNoteRackArticle(localPool.length ? localPool : (featuredPool.length ? featuredPool : recentPool), usedIds), "今のピックアップ", "pickup");

    // 3. 古い紙面も含め、毎回ふらりと違う一枚。
    add(pickRandomNoteRackArticle(articles, usedIds), "ふらりと一枚", "random");

    // 4. 町内で開いたカードの傾向から選ぶ。履歴がまだなければ、初めての人向けの一枚。
    var recommended = pickRecommendedNoteRackArticle(articles, usedIds);
    if (recommended) {
        add(recommended, "あなたへの一枚", "recommended");
    } else {
        add(pickRandomNoteRackArticle(articles, usedIds), "はじめましての一枚", "welcome");
    }

    return slots;
}

window.openNoteArticleFromRack = function(articleId) {
    var article = getNoteArticleById(articleId);
    if (!article || !article.url) return;

    // 保存版だけは町の紙面を開く。それ以外は従来どおりnoteへ進む。
    var target = article.archivePage ? new URL(article.archivePage, window.location.href).href : article.url;
    const opened = window.open(target, "_blank");
    if (opened) {
        recordShinpoArticleOpen(article);
        window.townStillness?.returnFromWork('newspaper');
    }
};

function renderNoteRackCard(slot) {
    var article = slot.article;
    var embedUrl = getNoteEmbedUrl(article);
    var title = escapeNoteRackHtml(article.title);
    var date = (typeof getNotePublishDate === "function") ? getNotePublishDate(article) : "";
    var articleId = escapeNoteRackJsString(getNoteRackArticleId(article));
    var slotLabel = escapeNoteRackHtml(slot.label);
    var slotKind = escapeNoteRackHtml(slot.kind || "");
    var html = '';

    // 選ばれた移植済み記事は、noteの埋め込みではなく新聞の切り抜きにする。
    if (article.archivePage) {
        html += '<article class="note-rack-card shinpo-archive-card" data-rack-kind="' + slotKind + '">';
        html += '<div class="shinpo-archive-paper"><div class="shinpo-archive-meta">';
        html += '<span class="shinpo-archive-mast">湯間庭新報</span>';
        html += '<span class="shinpo-archive-date">' + escapeNoteRackHtml(date) + '</span></div>';
        html += '<div class="shinpo-archive-content' + (article.archiveThumbnail ? ' has-thumbnail' : '') + '">';
        html += '<div class="shinpo-archive-headline">' + title + '</div>';
        if (article.archiveThumbnail) {
            html += '<img class="shinpo-archive-thumbnail" src="' + escapeNoteRackHtml(article.archiveThumbnail) + '" width="1280" height="670" alt="" loading="lazy" onerror="this.parentNode.classList.remove(\'has-thumbnail\');this.remove()">';
        }
        html += '</div></div>';
        html += '<div class="note-rack-card-footer"><span class="note-rack-card-slot">' + slotLabel + '</span><span class="note-rack-card-cta">新聞を広げる ↗</span></div>';
        html += '<button class="note-rack-card-open" type="button" aria-label="' + title + 'を湯間庭新報で読む" onclick="openNoteArticleFromRack(\'' + articleId + '\')"></button>';
        html += '</article>';
        return html;
    }

    // URL形式が例外的な記事だけは、棚の中でタイトル札として残す。
    if (!embedUrl) {
        html += '<article class="note-rack-card note-rack-card-fallback" data-rack-kind="' + slotKind + '">';
        html += '<div class="note-rack-fallback-title">' + title + '</div>';
        if (date) html += '<div class="note-rack-fallback-date">' + escapeNoteRackHtml(date) + '</div>';
        html += '<div class="note-rack-card-footer"><span class="note-rack-card-slot">' + slotLabel + '</span><span class="note-rack-card-cta">noteで読む <span aria-hidden="true">↗</span></span></div>';
        html += '<button class="note-rack-card-open" type="button" aria-label="' + title + 'をnoteで開く" onclick="openNoteArticleFromRack(\'' + articleId + '\')"></button>';
        html += '</article>';
        return html;
    }

    html += '<article class="note-rack-card" data-rack-kind="' + slotKind + '">';
    html += '<iframe class="note-rack-card-frame" title="' + title + ' の紹介" src="' + escapeNoteRackHtml(embedUrl) + '" loading="lazy" scrolling="no" tabindex="-1" aria-hidden="true"></iframe>';
    html += '<div class="note-rack-card-footer"><span class="note-rack-card-slot">' + slotLabel + '</span><span class="note-rack-card-cta">noteで読む <span aria-hidden="true">↗</span></span></div>';
    html += '<button class="note-rack-card-open" type="button" aria-label="' + title + 'をnoteで開く" onclick="openNoteArticleFromRack(\'' + articleId + '\')"></button>';
    html += '</article>';
    return html;
}

window.renderNoteCardRack = function(dest) {
    var slots = buildNoteRackSelection();
    if (slots.length) {
        const ids = slots.map(slot => getNoteRackArticleId(slot.article));
        return `<div style="position:absolute;inset:0;display:grid;grid-template:minmax(0,1fr) / minmax(0,1fr);background:#142b2a;--board-bottom:env(safe-area-inset-bottom,0px);padding:env(safe-area-inset-top) env(safe-area-inset-right) 0 env(safe-area-inset-left)">
            <iframe title="湯間庭新報" data-articles="${escapeNoteRackHtml(JSON.stringify(ids))}"
                src="./shinpo/board.html?v=11" style="grid-area:1/1;width:100%;height:100%;min-height:0;min-width:0;border:0"></iframe>
        </div>`;
    }
    var html = '<div class="shinpo-rack">';

    html += '<div class="shinpo-rack-header">';
    html += '<div class="shinpo-rack-heading">';
    html += '<div class="shinpo-rack-title">' + escapeNoteRackHtml(dest.title || "湯間庭新報") + '</div>';
    if (dest.subtitle) {
        html += '<div class="shinpo-rack-subtitle">' + escapeNoteRackHtml(dest.subtitle) + '</div>';
    }
    html += '</div>';

    // 空の掲示板からも同じ正面へ戻る
    html += '<button class="shinpo-rack-back" type="button" onclick="backToDestinationReturnScene(\'shinpo_board\')">元の場所へ戻る</button>';
    html += '</div>';

    html += '<p class="shinpo-rack-lead">今日の棚には、少しずつ違う紙面が届いています。</p>';

    if (slots.length === 0) {
        html += '<div class="shinpo-rack-empty">今日はまだ、新しい紙面が届いていません。</div>';
    } else {
        html += '<div class="note-card-rack-list">';
        for (var i = 0; i < slots.length; i++) {
            html += renderNoteRackCard(slots[i]);
        }
        html += '</div>';
    }

    html += '<p style="margin:16px 0 0;text-align:right"><a href="./shinpo/" style="color:inherit;font:13px/1.6 sans-serif;text-underline-offset:3px">バックナンバー</a></p>';
    html += '</div>';
    return html;
};


// The reader shares the work layer. Never let a previous fade tear down a new reader.
let readerAfterClose = null;
window.openNoteReader = function(article) {
    if (isWorkPlayerOpen && document.getElementById('work-player')?.inert) {
        readerAfterClose = article;
        return;
    }
    var embedUrl = getNoteEmbedUrl(article);

    if (!article || !embedUrl) {
        showDestinationMessage(
            article && article.title ? article.title : "読書室",
            "この記事は、まだ読書室に並べる準備中です。"
        );
        return;
    }

    var playerLayer = document.getElementById("work-player");
    var frame = document.getElementById("work-player-frame");
    var title = document.getElementById("work-player-title");
    var returnLabel = document.getElementById("work-player-return-label");
    var sourceButton = document.getElementById("btn-open-frame-source");

    if (!playerLayer || !frame || !title) return;

    window.YUMANIWA_TOWN_INTERACTION.cancel();

    window.TownWindow?.detach();
    playerLayer.dataset.playerLayout = "responsive";
    displayedWork = null;
    currentWorkId = null;
    currentFrameSourceUrl = article.url || "";
    workPlayerReturnDestinationId = currentDestinationId;
    isWorkPlayerOpen = true;

    // 読書室は白い紙面に近い背景を使い、ゲームやらくがきとは見せ方を分ける。
    playerLayer.dataset.frameMode = "reader";
    delete playerLayer.dataset.mobileFrame;

    title.innerText = "読書室";
    frame.title = article.title || "湯間庭新報";
    frame.setAttribute("allow", "");
    frame.removeAttribute("allowfullscreen");
    frame.allowFullscreen = false;
    frame.setAttribute("scrolling", "yes");

    if (returnLabel) {
        returnLabel.innerText = "湯間庭新報";
        document.getElementById("btn-close-work")?.setAttribute("aria-label", "湯間庭新報へ戻る");
    }

    if (sourceButton) {
        sourceButton.hidden = false;
        sourceButton.setAttribute("aria-label", "noteで全文を開く");
    }

    setWorkPlayerLoading(true);
    window.TownLanguage?.render(playerLayer);
    visitWorkFrame(frame, embedUrl);

    playerLayer.classList.add("visible");
    playerLayer.setAttribute("aria-hidden", "false");

    clearDpadInput();
    updateControlVisibility();
};

function setWorkPlayerLoading(isLoading) {
    var playerLayer = document.getElementById("work-player");
    var loading = document.getElementById("work-player-loading");
    var loadingLabel = document.getElementById("work-player-loading-label");

    if (playerLayer) {
        playerLayer.classList.toggle("is-loading", !!isLoading);
        playerLayer.classList.toggle("tw-pending", !!isLoading && playerLayer.hasAttribute("data-window"));
        document.getElementById("work-player-frame")?.setAttribute("aria-busy", String(!!isLoading));
    }

    if (!loading) return;

    if (isLoading && loadingLabel) {
        if (!playerLayer?.hasAttribute('data-window')) {
            const name = document.getElementById('tw-work-name');
            name.textContent = playerLayer?.dataset.frameMode === 'reader'
                ? '湯間庭新報' : document.getElementById('work-player-title').textContent;
            window.TownLanguage?.render(name);
        }
        loadingLabel.classList.remove('tw-error');
        loadingLabel.textContent = '読み込み中';
        window.TownLanguage?.render(loadingLabel);
    }

    loading.classList.toggle("visible", !!isLoading);
    loading.setAttribute("aria-hidden", isLoading ? "false" : "true");
}


function setupWorkPlayerEvents() {
    var closeButton = document.getElementById("btn-close-work");
    var sourceButton = document.getElementById("btn-open-frame-source");
    var frame = document.getElementById("work-player-frame");

    if (closeButton) {
        // Keep the return control mounted until the native activation completes.
        // Closing on pointerup lets the following touch click hit the shelf below.
        closeButton.addEventListener("click", function(e) {
            e.preventDefault();
            e.stopPropagation();
            closeWorkPlayer();
        });
    }

    if (sourceButton) {
        sourceButton.addEventListener("click", function(e) {
            e.preventDefault();
            e.stopPropagation();

            if (currentFrameSourceUrl) {
                window.open(currentFrameSourceUrl, "_blank");
            }
        });
    }

    if (frame) {
        frame.addEventListener("error", function() {
            displayedWork = null;
            window.TownWindow?.failed();
        });
        frame.addEventListener("load", function() {
            if (!isWorkPlayerOpen) return;
            const valid = validWorkFrame(frame);
            // Only a validated document belonging to this visit can reveal a window.
            if (currentWorkId && document.getElementById("work-player").dataset.window === currentWorkId) {
                if (valid) window.TownWindow.attach(currentWorkId, frame.contentDocument);
                else if (frame.contentDocument?.URL !== 'about:blank') window.TownWindow.failed();
                return;
            }
            if (valid) {
                displayedWork = currentWorkId;
                window.TownVisits?.loaded(currentWorkId);
            }
            // about:blank ではなく、指定した作品が読み込まれた時だけローディングを閉じる。
            const requested = frame.src;
            if (requested && requested !== "about:blank" && frame.contentDocument?.URL !== 'about:blank') {
                setWorkPlayerLoading(false);
            }
        });
    }

    window.addEventListener("message", function(e) {
        var frame = document.getElementById("work-player-frame");
        if (!isWorkPlayerOpen || !frame || e.source !== frame.contentWindow) return;

        if (e.data && e.data.type === "yumaniwa:close-work") {
            closeWorkPlayer();
        }
    });
}

window.openWorkPlayer = function(work) {
    const prompt = !isDirectWorkVisit && window.TownWindow?.promptPosition?.(work?.id);
    window.townStillness?.reset();
    var source = getWorkPlayerSource(work);

    if (!work || !source) {
        showDestinationMessage(
            work && work.title ? work.title : "作品",
            work && work.emptyText
                ? work.emptyText
                : "この作品は、まだ準備中です。"
        );
        return;
    }

    var playerLayer = document.getElementById("work-player");
    var frame = document.getElementById("work-player-frame");
    var title = document.getElementById("work-player-title");
    var closeButton = document.getElementById("btn-close-work");
    var returnLabel = document.getElementById("work-player-return-label");
    var sourceButton = document.getElementById("btn-open-frame-source");

    if (!playerLayer || !frame || !title) return;

    window.YUMANIWA_TOWN_INTERACTION.cancel();

    // 施設メニューから別作品を選んだ時点で、
    // 前の作品についての案内表示は終了する。
    if (!isDirectWorkVisit) {
        destinationReturnGuideText = "";
        lastClosedWorkId = null;
    }

    displayedWork = null;
    currentWorkId = work.id || null;
    currentFrameSourceUrl = "";

    workPlayerReturnDestinationId = (
        !isTownScene(currentScene) &&
        currentDestinationId &&
        DESTINATIONS[currentDestinationId]
    )
        ? currentDestinationId
        : null;

    isWorkPlayerOpen = true;

    playerLayer.dataset.frameMode = work.frameMode || "standard";
    setWorkPlayerLayout(work, playerLayer);

    title.innerText = getWorkPlayerFrameTitle(work);
    frame.title = work.title || "町内コンテンツ";

    frame.setAttribute("allow", "autoplay; fullscreen; gamepad");
    frame.setAttribute("allowfullscreen", "");
    frame.allowFullscreen = true;
    frame.setAttribute("scrolling", "no");

    if (sourceButton) {
        sourceButton.hidden = true;
    }

    var destinationLabel = getWorkPlayerReturnLabel(work);

    if (returnLabel) {
        returnLabel.innerText = destinationLabel;
    }

    if (closeButton) {
        closeButton.setAttribute(
            "aria-label",
            destinationLabel + "へ戻る"
        );
    }

    window.TownLanguage?.render(playerLayer);
    window.TownVisits?.opened();
    window.TownRoutes?.opened(work, isDirectWorkVisit);
    window.TownWindow?.detach();
    if (playerLayer.dataset.playerLayout === "window") window.TownWindow.prepare(currentWorkId, isDirectWorkVisit, prompt);
    pendingWorkArrival = isDirectWorkVisit ? currentWorkId : null;
    if (pendingWorkArrival) prepareTownReturn();
    setWorkPlayerLoading(true);
    visitWorkFrame(frame, source);

    playerLayer.classList.add("visible");
    playerLayer.setAttribute("aria-hidden", "false");

    window.requestAnimationFrame(updateWorkPlayerLayoutSize);

    clearDpadInput();
    updateControlVisibility();
};


window.closeWorkPlayer = function() {
    if(!isWorkPlayerOpen)return;
    if (window.TownWindow?.guard(window.closeWorkPlayer)) return;
    if (window.TownRoutes?.requestBack(currentWorkId)) return;
    if (!window.townPixel) return finishWorkClose();
    const layer=document.getElementById('work-player');
    if(layer.inert)return;
    // Covers history, programmatic and reduced-motion exits without a rim.
    prepareTownReturn();
    layer.inert=true;
    resumeTownLoop();
    const done = () => { layer.inert = false; finishWorkClose(); };
    if (!window.TownWindow?.depart(done)) window.townPixel.dissolve(layer,false,215,done);
};
function finishWorkClose(){
    if (!isWorkPlayerOpen) return;

    const returnedPlay = window.TownWindow?.finishPlay?.();
    window.TownWindow?.detach();
    var closedWorkId = currentWorkId;
    if (closedWorkId && displayedWork === closedWorkId) {
        window.townStillness?.returnFromWork(closedWorkId);
        if (closedWorkId === 'yumaniwa-tourist-desk') window.trackYumaniwaEvent?.('Tourist Desk to Town');
    }
    pendingWorkArrival = null;
    if (closedWorkId) window.townStillness?.suppressReturnPreview?.(closedWorkId);
    displayedWork = null;
    if (closedWorkId && currentScene==='leisure_center_map') {
        const exhibit=triggers.find(t=>t.workId===closedWorkId);
        if (usesPixelMap()) window.townPixel.wake(exhibit?.id);
    }

    var playerLayer = document.getElementById("work-player");
    var frame = document.getElementById("work-player-frame");

    setWorkPlayerLoading(false);

    if (frame) {
        visitWorkFrame(frame, "about:blank");
    }

    var closeButton = document.getElementById("btn-close-work");
    var returnLabel = document.getElementById("work-player-return-label");
    var title = document.getElementById("work-player-title");
    var sourceButton = document.getElementById("btn-open-frame-source");

    if (returnLabel) {
        returnLabel.innerText = "町";
    }

    if (closeButton) {
        closeButton.setAttribute("aria-label", "町へ戻る");
    }

    if (title) {
        title.innerText = "";
    }

    if (sourceButton) {
        sourceButton.hidden = true;
    }

    if (playerLayer) {
        playerLayer.dataset.frameMode = "standard";
        playerLayer.dataset.playerLayout = "responsive";
        delete playerLayer.dataset.mobileFrame;
        playerLayer.style.removeProperty("--town-player-render-width");
        playerLayer.style.removeProperty("--town-player-render-height");
        delete playerLayer.dataset.playerWidth;
        delete playerLayer.dataset.playerHeight;
        playerLayer.classList.remove("visible");
        playerLayer.setAttribute("aria-hidden", "true");
    }

    isWorkPlayerOpen = false;
    resumeTownLoop();
    currentWorkId = null;
    currentFrameSourceUrl = "";

    if (
        isDirectWorkVisit &&
        closedWorkId &&
        workPlayerReturnDestinationId
    ) {
        lastClosedWorkId = returnedPlay?.id === closedWorkId ? closedWorkId : null;

        destinationReturnGuideText =
            "店先に戻ってきました。\n" +
            "ここには、ほかの遊びも並んでいるようです。";
    }

    if (
        workPlayerReturnDestinationId &&
        DESTINATIONS[workPlayerReturnDestinationId]
    ) {
        currentDestinationId = workPlayerReturnDestinationId;
        destinationViewMode = getDestinationListViewMode(workPlayerReturnDestinationId);
        currentDestinationMessage = "";
        currentDestinationMessageTitle = "";
        renderDestination();
    }

    // 直リンク専用案内は、最初の作品を閉じた時だけ。
    window.TownVisits?.closed(closedWorkId, isDirectWorkVisit);
    window.TownRoutes?.closed(closedWorkId);
    if (returnedPlay && returnedPlay.id === closedWorkId) {
        window.dispatchEvent(new CustomEvent("yumaniwa:played-return", {
            detail: Object.freeze({...returnedPlay, source: isDirectWorkVisit ? "direct" : "town"})
        }));
    }
    isDirectWorkVisit = false;
    workPlayerReturnDestinationId = null;

    clearDpadInput();
    updateControlVisibility();
    restoreTownHintFocus();
    if (readerAfterClose) {
        const article = readerAfterClose;
        readerAfterClose = null;
        queueMicrotask(() => { if (!isWorkPlayerOpen) window.openNoteReader(article); });
    }
};


window.launchWork = function(work) {
    if (!work) {
        showDestinationMessage("作品", "作品データが見つかりませんでした。");
        return;
    }

    if (work.status !== "open") {
        showDestinationMessage(
            work.title,
            work.emptyText || "この作品は、まだ準備中です。"
        );
        return;
    }

    var launch = work.launch || (work.url ? "external" : "embedded");

    trackYumaniwaEvent("Work Open", {
        work_id: work.id || "unknown",
        launch: launch,
        entry: isDirectWorkVisit ? "direct" : "town"
    });

    if (launch === "embedded" || launch === "itch_embed") {
        openWorkPlayer(work);
        return;
    }

    if (launch === "external" && work.url) {
        window.open(work.url, "_blank");
        return;
    }

    showDestinationMessage(
        work.title,
        work.emptyText || "この作品は、まだ準備中です。"
    );
};

function openDestinationExternalItem(destId, item) {
    if (!item) return;

    if (!item.url || item.url === "") {
        showDestinationMessage(
            item.label,
            item.emptyText || "まだ準備中です。"
        );
        return;
    }

    if (item.analyticsEvent && typeof trackYumaniwaEvent === 'function') {
        trackYumaniwaEvent(
            item.analyticsEvent,
            item.analyticsProps || {
                destination_id: destId,
                item_label: item.label || ""
            }
        );
    }

    window.open(item.url, '_blank');
}

window.handleDestinationMenuItem = function(destId, index) {
    var dest = DESTINATIONS[destId];
    if (!dest) return;

    var menuItems = getDestinationMenuItems(dest);
    var item = menuItems[index];
    if (!item) return;

    if (item.kind === 'message') {
        showDestinationMessage(item.label, item.text);
        return;
    }

    if (item.workId) {
        launchWork(getWorkById(item.workId));
        return;
    }

    if (item.kind === 'external') {
        openDestinationExternalItem(destId, item);
        return;
    }

    if (item.kind === 'back') {
        backToDestinationReturnScene(destId);
    }
};

window.handleDestinationItem = function(destId, index) {
    var dest = DESTINATIONS[destId];
    if (!dest) return;

    var item = dest.items[index];
    if (!item) return;

    if (item.kind === 'message') {
        showDestinationMessage(item.label, item.text);
        return;
    }

    if (item.workId) {
        launchWork(getWorkById(item.workId));
        return;
    }

    if (item.kind === 'external') {
        openDestinationExternalItem(destId, item);
        return;
    }

    if (item.kind === 'back') {
        backToDestinationReturnScene(destId);
        return;
    }
};


// ==========================================
// 8. 描画処理 (Canvas)
// ==========================================
var townOverlayDirty = true;
function draw() {
    // Measure the input frame after switching map modes, including when
    // returning from the editor on a phone with the browser bars visible.
    const edge = document.getElementById('outskirts');
    if (edge && edge.hidden === pixelDistrictReady(activeTownSceneDef?.id)) {
        edge.hidden = !edge.hidden;
        resizeCanvas();
    }
    // In pixel districts the map is on its own surface. Only clear this
    // transparent input canvas after editor or legacy rendering.
    if (townOverlayDirty) ctx.clearRect(0, 0, canvas.width, canvas.height);
    var cam = getCamera();
    if (usesPixelMap() && window.townPixel.paintTown(cam)) {
        townOverlayDirty = false;
        if (townArrivalPending) finishTownArrivalLoading();
        return;
    }
    townOverlayDirty = true;

    ctx.save();
    // The backing canvas may be taller than the phone's input frame.
    // Keep editor overlays aligned with the projected map.
    ctx.scale(cam.zoom, cam.pixelSnap.frame ? canvas.height / cam.viewH : cam.zoom);
    ctx.translate(-cam.cameraX, -cam.cameraY);

    // Staging tools keep their live placement and draft layers.
    // Never leave the last pixel district in the margins of a legacy scene.
    if (edge && !edge.hidden) edge.hidden = true;
    drawTownSceneBackground(cam);

    // The marker and every footY-sorted actor must stay above light on the ground.
    var propApi = window.YUMANIWA_STATION_PLAZA_PROPS;
    var lighting = window.YUMANIWA_TOWN_LIGHTING;
    if (lighting && lighting.active(currentScene) && propApi && propApi.drawGroundLighting) {
        // Wide or tall viewports can show the margin beyond the station's southern wall.
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 0, cam.mapPixelW, cam.mapPixelH);
        ctx.clip();
        propApi.drawGroundLighting(lighting, currentScene);
        ctx.restore();
    }

    if (tapMarkerTimer > 0 && tapMarkerPos && !isEditMode && !debugMode) {
        ctx.beginPath();
        ctx.arc(tapMarkerPos.x * TILE_SIZE + TILE_SIZE / 2, tapMarkerPos.y * TILE_SIZE + TILE_SIZE / 2, 4, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(255, 255, 255, " + (tapMarkerTimer / 60) + ")";
        ctx.fill();
    }

    if (isTownScene(currentScene)) {
        var px = player.x;
        var py = player.y;

        if (propApi && typeof propApi.drawTownActorsAndProps === 'function') {
            propApi.drawTownActorsAndProps();
        } else {
            drawPlayerSprite(px, py);
        }
    }

    if (debugMode || isEditMode) {
        drawTownDevOverlay(cam);
    }

    if (isTownScene(currentScene) && (debugMode || isEditMode)) {
        var hitbox = getPlayerHitbox(player.x, player.y);
        ctx.strokeStyle = '#00ff66';
        ctx.lineWidth = 1;
        ctx.strokeRect(hitbox.x, hitbox.y, hitbox.w, hitbox.h);
    }

    ctx.restore();
    if (townArrivalPending && (bgLoaded || bgError || !activeTownSceneDef?.backgroundImagePath)) {
        finishTownArrivalLoading();
    }
}
