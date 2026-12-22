// ==========================================
// 湯間庭町 / 更新履歴データ
// 新しい更新は、この配列の先頭に追加します。
// 作品追加の記録には workIds: ["<work-id>"] を必ず付け、Release Validatorから追跡できるようにします。
// ==========================================

var TOWN_UPDATES = [
    // [UPDATES:ADD_NEWEST_HERE]
    {
        date: "2026-12-24",
        publishAt: "2026-12-24T00:00:00+09:00",
        title: "湯間庭町に、新しい住所ができました。",
        body: "新しい住所は yumaniwa.town です。レジャーセンターのパタビジョンでは、15枚のカードをめくって作品を選べます。以前の町も「2026年冬版」として残しています。",
        tags: ["town", "move"]
    },
    {
        date: "2026-12-06",
        title: "観光協会をリニューアル",
        body: "町のジオラマや作品のミニチュアを展示しています。部屋の小物にも触れて遊べます。",
        tags: ["station-plaza", "open"]
    },
    {
        "date": "2026-11-27",
        "title": "レジャーセンターに『By the Way.』を設置",
        "body": "一枚のビラから、三つの物語へ。16×16ドットのワンボタンゲーム。",
        "tags": [
            "leisure-center",
            "game",
            "open"
        ],
        "workIds": [
            "by-the-way"
        ]
    },
    {
        date: "2026-11-27",
        title: "灯串横丁に『ODEN』を設置",
        body: "おでんの具を鍋に並べる落ちものパズル。横一列、出汁がしみたら出来上がり。",
        tags: ["tomogushi-alley", "game", "open"],
        workIds: ["oden"]
    },
    {
        "date": "2026-11-27",
        "title": "レジャーセンターに『AmberTime』を設置",
        "body": "ウイスキーを蒸留し、樽で育て、町の店へ届ける。何代にもわたって、一つの蒸留所の歴史を紡ぐゲームです。",
        "tags": [
            "leisure-center",
            "game",
            "open"
        ],
        "workIds": [
            "ambertime"
        ]
    },
    {
        "date": "2026-11-08",
        "title": "レジャーセンターに『あとだま』を設置",
        "body": "前に打った玉と協力するビリヤードパズルです。三球で全部の輪を光らせます。",
        "tags": [
            "leisure-center",
            "game",
            "open"
        ],
        "workIds": [
            "atodama"
        ]
    },
    {
        date: "2026-10-11",
        title: "レジャーセンターに『PUMPOKO』を設置",
        body: "地上を転がり、地下で跳ねる。カボチャとルタバガの小さな旅が始まりました。",
        tags: ["leisure-center", "game", "open"],
        workIds: ["pumpoko"]
    },
    {
        date: "2026-09-27",
        title: "レジャーセンターに『ORBIT』を設置",
        body: "帰る場所を手がかりに、静かな宇宙を漂い続ける探索ゲームです。",
        tags: ["leisure-center", "game", "open"],
        workIds: ["orbit"]
    },
    {
        date: "2026-09-18",
        title: "レジャーセンターに『Diorama Calendar』を設置",
        body: "季節の小さな景色を、傾けて眺めるカレンダーです。",
        tags: ["leisure-center", "app", "open"],
        workIds: ["diorama-calendar"]
    },
    {
        date: "2026-09-18",
        title: "レジャーセンターに『CoffeeFactory』を設置",
        body: "こびと達と一緒に、一杯を淹れるコーヒー抽出タイマーです。",
        tags: ["leisure-center", "app", "open"],
        workIds: ["coffee-factory"]
    },
    {
        date: "2026-09-14",
        title: "灯串横丁に『路地裏マサラ』が開店",
        body: "夜の路地を走って、冷める前にカレーを届ける店が開きました。",
        tags: ["tomogushi-alley", "game", "open"],
        workIds: ["rojiura-masala"]
    },
    {
        date: "2026-09-12",
        title: "レジャーセンターに『SteamClock』を設置",
        body: "歯車と蒸気が静かに動き続ける、スチームパンクの時計です。",
        tags: ["leisure-center", "app", "open"],
        workIds: ["steamclock"]
    },

    {
        date: "2026-08-17",
        title: "DotWeatherをアップデートしました。",
        body: "風や雲が、実際の風向きや強さに合わせて変化するようになりました。\n雨の降り方も調整し、月は月齢に合わせて形が変わります。\n\nそして、世界のどこかでは虹が出るようになりました！🌈\n雨が止みそうな午後の街…そんな気配がします。",
        tags: [],
        workIds: ["dotweather"]
    },

    {
        date: "2026-08-10",
        title: "灯串横丁に『純喫茶ダイヴ』が開店",
        body: "深夜だけ開く小さな純喫茶が、今夜から営業しています。",
        tags: ["tomogushi-alley", "game", "open"],
        workIds: ["junkissa-dive"]
    },
    {
        date: "2026-08-06",
        title: "レジャーセンターに『DotWeather』を設置",
        body: "世界の空を、静かなドットで眺められるようになりました。",
        tags: ["leisure-center", "app", "open"],
        workIds: ["dotweather"]
    },
    {
        date: "2026-07-06",
        title: "湯間庭町を公開",
        body: "駅前から、町を歩けるようになりました。",
        tags: ["station-plaza", "open"]
    },
    {
        date: "2026-07-06",
        title: "灯串横丁に二つの店が開店",
        body: "クラフトコーラ研究所と、やきとり屋　ゆまどが今夜から営業しています。",
        tags: ["tomogushi-alley", "open"],
        workIds: ["midnight-cola", "yakitori-wars"]
    },
    {
        date: "2026-07-05",
        title: "レジャーセンターに『雨の日の窓』を設置",
        body: "窓の雨粒を、指でなぞれるようになりました。",
        tags: ["leisure-center", "rakugaki", "open"],
        workIds: ["rainy-window"]
    },
    {
        date: "2026-06-16",
        title: "湯間庭新報を設置",
        body: "掲示板に、その日ごとに違う読みものが届くようになりました。",
        tags: ["shinpo"]
    },
    {
        date: "2026-06-15",
        title: "駅前広場を開放",
        body: "観光案内所、湯間庭新報、湯窓レジャーセンター、灯串横丁、湯窓通り入口を歩けるようになりました。",
        tags: ["station-plaza"]
    }
];

function getPublicTownUpdates() {
    // Date-only notices start at midnight in Japan. Explicit bounds need a zone.
    // Only ship public copy. This display window does not conceal a draft.
    var now = Date.now();
    function instant(value) {
        if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?(Z|[+-]\d{2}:\d{2})$/.test(value)) return NaN;
        var day = Date.parse(value.slice(0, 10));
        if (!Number.isFinite(day) || new Date(day).toISOString().slice(0, 10) !== value.slice(0, 10)) return NaN;
        return Date.parse(value);
    }
    return (Array.isArray(TOWN_UPDATES) ? TOWN_UPDATES : []).filter(function(entry) {
        if (!entry || entry.draft || !/^\d{4}-\d{2}-\d{2}$/.test(entry.date)) return false;
        var day = instant(entry.date + 'T00:00:00+09:00');
        var start = entry.publishAt == null ? day : instant(entry.publishAt);
        var end = entry.expiresAt == null ? Infinity : instant(entry.expiresAt);
        return day <= now && start <= now && now < end;
    }).sort(function(a,b) { return b.date.localeCompare(a.date); });
}

function buildTownUpdateHistoryText(limit) {
    var maxCount = typeof limit === "number" ? limit : 6;
    var entries = getPublicTownUpdates().slice(0, maxCount);

    if (entries.length === 0) {
        return "まだ更新履歴はありません。町は、静かに次の準備をしています。";
    }

    var lines = [];
    for (var i = 0; i < entries.length; i++) {
        var entry = entries[i];
        var date = String(entry.date || "").replace(/-/g, ".");
        lines.push(date + "　" + (entry.title || "更新"));
        if (entry.body) lines.push("　" + entry.body);
        if (i < entries.length - 1) lines.push("");
    }
    return lines.join("\n");
}
