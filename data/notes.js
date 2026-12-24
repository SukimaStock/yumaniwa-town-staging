// ==========================================
// 湯間庭新報 / note記事データ
// 新しい記事は、配列の先頭に追加します。
// showInShinpo: true を付けると、湯間庭新報のカードラック候補になります。
// ==========================================

// ==========================================
// 湯間庭新報 / カードラック設定
// どの記事を町に出すか、どの役割で見せるかはこのファイルで管理します。
//
// 各記事の showInShinpo: true を付けたものだけが、ラックの候補になります。
// tags は「あなたへの一枚」の近さを判断する小さな目印です。
// ==========================================
var SHINPO_RACK = {
    slots: [
        // showInShinpo: true の中で、いちばん新しい記事。
        { label: "最新", mode: "latest" },

        // いま町に置きたい一枚。articleId を差し替えるだけで更新できます。
        {
            label: "今のピックアップ",
            mode: "fixed",
            articleId: "2c61e2a34d2540eaa1d74473329c573d",
            fallback: "random"
        },

        // showInShinpo: true の記事から、開くたびに一枚。
        { label: "ふらりと一枚", mode: "random" },

        // 町内で最近開いた記事と tags が近いものを選びます。
        {
            label: "あなたへの一枚",
            mode: "recommended",
            fallback: "random",
            fallbackLabel: "はじめましての一枚"
        }
    ]
};

var NOTE_ARTICLES = [
    // [NOTES:ADD_NEWEST_HERE]
    {
        id: "note-n21f2389ac91d",
        archivePage: "./shinpo/pumpkin-jam/",
        archiveThumbnail: "./assets/shinpo/pumpkin-jam/cover.png",
        title: "ゲームジャムでカボチャを転がした",
        url: "https://note.com/hamamah/n/n21f2389ac91d",
        publishedAt: "2026-10-17",
        featured: false
    },

    {
        id: "note-20261009-n308001a6a00a",
        archivePage: "./shinpo/orbit-remaking/",
        archiveThumbnail: "./assets/shinpo/orbit-remaking/cover.png",
        title: "昔の自分ともう一度ゲームを作る",
        url: "https://note.com/hamamah/n/n308001a6a00a",
        publishedAt: "2026-10-09",
        featured: false
    },

    {
        id: "note-20261002-b65558a3",
        title: "「自分らしさ」は、たぶん自分で決められない",
        url: "https://note.com/hamamah/n/n6ff53bd959cf",
        publishedAt: "2026-10-02",
        featured: false
    },

    {
        id: "note-20260925-e665741c",
        title: "まだ知らない「欲しくなるもの」に出会いに",
        url: "https://note.com/hamamah/n/nfe5abc30d0a9",
        publishedAt: "2026-09-25",
        featured: false
    },

    {
        id: "note-20260917-c12ade65",
        archivePage: "./shinpo/curry-delivery/",
        archiveThumbnail: "./assets/shinpo/curry-delivery/cover.png",
        title: "ゲームジャムで、カレーを配達した",
        url: "https://note.com/hamamah/n/na42fdcfeabf2",
        publishedAt: "2026-09-17",
        featured: false
    },

    {
        id: "note-20260904-ddca9fa0",
        archiveThumbnail: "./assets/shinpo/first-public-app/cover.jpg",
        archivePage: "./shinpo/first-public-app/",
        title: "自分専用だったアプリを、初めて外に出した",
        url: "https://note.com/hamamah/n/n4e18da793516",
        publishedAt: "2026-09-04",
        featured: false
    },

    {
        id: "note-20260828-6e67294e",
        title: "真夜中コーラを、仕込み直した",
        url: "https://note.com/hamamah/n/nc453c399654a",
        publishedAt: "2026-08-28",
        featured: false
    },

    {
        id: "note-20260821-6eec2e6b",
        title: "ゲームジャムで、トッピングを投げてみた",
        url: "https://note.com/hamamah/n/n756cfe72b4c2",
        publishedAt: "2026-08-21",
        featured: false
    },

    {
        id: "note-20260814-4fd937ca",
        title: "私が小説になった",
        url: "https://note.com/hamamah/n/n92689b85a39f",
        publishedAt: "2026-08-14",
        featured: false
    },

    {
        id: "note-20260807-n845da26b1b0b",
        archivePage: "./shinpo/no-right-answer/",
        archiveThumbnail: "./assets/shinpo/no-right-answer/cover.jpg",
        title: "正解のないゲームを探していた",
        url: "https://note.com/hamamah/n/n845da26b1b0b",
        publish_date: "2026-08-07",
        showInShinpo: true,
        tags: ["game", "making", "thoughts"]
    },
    {
        id: "note-20260731-n6565e030d711",
        archivePage: "./shinpo/making-like-craft/",
        archiveThumbnail: "./assets/shinpo/making-like-craft/cover.jpg",
        title: "アプリを作っていたはずが、工作の時間に戻っていた",
        url: "https://note.com/hamamah/n/n6565e030d711",
        publish_date: "2026-07-31",
        showInShinpo: true,
        tags: ["app", "making", "thoughts"]
    },

    {
        id: "note-20260723-e2edff63",
        title: "世の中のアプリはだいたい優秀だった",
        url: "https://note.com/hamamah/n/nf9e2d84e9429",
        publishedAt: "2026-07-23",
        featured: false
    },

    {
        id: "note-20260717-153a44e0",
        title: "作品を並べるより、住める場所を作りたかった",
        url: "https://note.com/hamamah/n/nad06ba5e60a2",
        archivePage: "./shinpo/town-beginning/",
        archiveThumbnail: "./assets/shinpo/town-beginning/cover.png",
        publishedAt: "2026-07-17",
        featured: false
    },

    {
        id: "3fbab1d8a9b14123bfdb1461a94e8098",
        archivePage: "./shinpo/touch-doodles/",
        archiveThumbnail: "./assets/shinpo/touch-doodles/cover.png",
        title: "ひねる、積む、なぞる。触れるらくがきの話",
        url: "https://note.com/hamamah/n/nca6b0ef9db94",
        publish_date: "2026-07-02",
        showInShinpo: true,
        tags: ["rakugaki", "making", "thoughts"]
    },
    {
        id: "db3cc8a5eab74e718453c2a25ae19f07",
        title: "コードを書く前に、手触りがある",
        url: "https://note.com/hamamah/n/n227910eaec3a?sub_rt=share_b",
        publish_date: "2026-06-26",
        showInShinpo: true,
        tags: ["making", "rakugaki", "thoughts"]
    },
    {
        id: "ea784083edc146d298ba5b7c33a1b7f1",
        archivePage: "./shinpo/yakitori-remake/",
        archiveThumbnail: "./assets/shinpo/yakitori-remake/cover.png",
        title: "ゲームの中の焼き鳥を、焼き直した",
        url: "https://note.com/hamamah/n/n8a34c550580a",
        publish_date: "2026-06-19",
        showInShinpo: true,
        tags: ["game", "making", "yakitori"]
    },
    // {
    //     id: "unique-note-id",
    //     title: "記事タイトル",
    //     url: "https://note.com/...",
    //     publishedAt: "2026-07-04",
    //     showInShinpo: true,
    //     tags: ["app", "making"]
    // },
    {
        id: "2fb03b60589b4691b13c967a8b4e3563",
        title: "公開予定もないアプリを21個作っていた話",
        url: "https://note.com/hamamah/n/nb376b9a8c54d",
        publish_date: "2026-02-04",
        showInShinpo: true,
        tags: ["app", "making", "thoughts"]
    },
    {
        id: "1876c14202c5440789baa49e0d46bc65",
        title: "グラスの泡はすぐにあふれてしまう",
        url: "https://note.com/hamamah/n/n472b459f12cf",
        publish_date: "2026-03-17"
    },
    {
        id: "bf79ff3d74d44bb28004f875ba9debfc",
        title: "「予定を書かないカレンダー」毎日使うアプリを自分専用に作る",
        url: "https://note.com/hamamah/n/n3e720e82c744",
        publish_date: "2026-03-10"
    },
    {
        id: "bbcf187ae744449c81d9a2b62143bf77",
        title: "描く前に、書く前に、頭を整理するための自作アプリ",
        url: "https://note.com/hamamah/n/n38637b89aad0",
        publish_date: "2026-03-06"
    },
    {
        id: "a7fcb822af62450cb9a46d463bc21e44",
        title: "歯車の仕組みが少し見えてきた",
        url: "https://note.com/hamamah/n/nd470320454fd",
        publish_date: "2026-03-19"
    },
    {
        id: "f9ba30f8110642bfb09793ce4a6efea2",
        title: "時間を「確認」しないために作った、SteamClockという時計（自作アプリ）",
        url: "https://note.com/hamamah/n/n55f12e684c13",
        publish_date: "2026-02-05"
    },
    {
        id: "1951c6aa3a48495e85eef3b6352ad560",
        title: "塗り絵の前の色作り「IroMix」（自作アプリ）",
        url: "https://note.com/hamamah/n/n56034020d77b",
        publish_date: "2026-02-17"
    },
    {
        id: "d6139193e12e40e9adbbab80bf9219e1",
        title: "AI生成のドット絵「風」を整える「DotCleaner」（自作アプリ）",
        url: "https://note.com/hamamah/n/n91bbf97d02f7",
        publish_date: "2026-02-20"
    },
    {
        id: "c1fa369f4d3149a2a88d3da596c79f45",
        title: "ただ「気持ちいい」を磨く夜。目的のない自作アプリ",
        url: "https://note.com/hamamah/n/n419616ae3a94",
        publish_date: "2026-03-13",
        showInShinpo: true,
        tags: ["app", "rakugaki", "making"]
    },
    {
        id: "71b1ee79602a4757889f1f2e093d245a",
        title: "音楽知識ゼロ。コード進行で漂う音の宇宙「ChordDrift」（自作アプリ）",
        url: "https://note.com/hamamah/n/n7eb02ffd7581",
        publish_date: "2026-02-27"
    },
    {
        id: "fdf21ee42e0646d39d5164717d637bfb",
        title: "効率よりも手触り。自分専用アプリを作る時間",
        url: "https://note.com/hamamah/n/n9885a19fe14c",
        publish_date: "2026-02-27"
    },
    {
        id: "9c511d3731994686b4026e1a8d164019",
        title: "樽の中で時間を育てる、正解のない経営ゲーム「AmberTime」（自作アプリ）",
        url: "https://note.com/hamamah/n/n2123726a637c",
        publish_date: "2026-02-13",
        showInShinpo: true,
        tags: ["game", "making", "thoughts"]
    },
    {
        id: "a6e80d044f734d4693d0926541fcba22",
        archiveThumbnail: "./assets/shinpo/coffee-factory/cover.png",
        archivePage: "./shinpo/coffee-factory/",
        title: "コーヒーが落ちるまでの、静かな時間「CoffeeFactory」（自作アプリ）",
        url: "https://note.com/hamamah/n/ndd00e6f70f55",
        publish_date: "2026-02-09",
        showInShinpo: true,
        tags: ["app", "making", "quiet"]
    },
    {
        id: "d761c2d720d54bd6b7fc3f595ea6120e",
        title: "指で隠れない、ゲーム機感覚のベクターツール「VectorBoy」（自作アプリ）",
        url: "https://note.com/hamamah/n/n85260d622984",
        publish_date: "2026-02-23"
    },
    {
        id: "edf0e5f28dfc4f26bc2b31a27c33d259",
        title: "機械と植物の組み合わせにときめいている",
        url: "https://note.com/hamamah/n/nc9ff3f987c93",
        publish_date: "2026-03-24",
        showInShinpo: true,
        tags: ["making", "thoughts", "quiet"]
    },
    {
        id: "cee35d30dc324a9e8f7cb846efb8acfa",
        title: "どうしても保存できない思い出がある",
        url: "https://note.com/hamamah/n/nd9c9a6fd9233",
        publish_date: "2026-03-26"
    },
    {
        id: "261119a7239f45288ced36b5b12fb81e",
        title: "誰に何を売るか考えている",
        url: "https://note.com/hamamah/n/nfcaa7634b41e",
        publish_date: "2026-03-27"
    },
    {
        id: "5b5f9715572b4d8a894c06b220c9139c",
        archivePage: "./shinpo/weather-air/",
        archiveThumbnail: "./assets/shinpo/weather-air/cover.png",
        title: "正確な天気よりも外の空気が知りたい",
        url: "https://note.com/hamamah/n/n165c5c836b4a",
        publish_date: "2026-03-28"
    },
    {
        id: "41975cf05c7c4f9aa672fe09b344b6ed",
        title: "言葉がずっと回っている夜に",
        url: "https://note.com/hamamah/n/n0d370010316b",
        publish_date: "2026-03-29"
    },
    {
        id: "2c61e2a34d2540eaa1d74473329c573d",
        title: "自分専用アプリを21個つくって、最後に残ったもの。―正解を出さない時間",
        url: "https://note.com/hamamah/n/n05dba4e45d7b",
        publish_date: "2026-04-03",
        showInShinpo: true,
        tags: ["app", "making", "thoughts"]
    },
    {
        id: "219cf80c5d544ba0be86c053e28f8589",
        title: "AIに読ませたら、全部バレていた",
        url: "https://note.com/hamamah/n/n61d6591776bc",
        publish_date: "2026-04-07"
    },
    {
        id: "034a36b272674131b69145cb511272d3",
        title: "自分しか使わないのに、UIが気になる",
        url: "https://note.com/hamamah/n/na30ffdaf8f23",
        publish_date: "2026-04-10",
        showInShinpo: true,
        tags: ["app", "making", "ui"]
    },
    {
        id: "802bce9ec2f24c76b04e31c20a50348e",
        title: "アプリを作り始めたのに、ゲームになっていた",
        url: "https://note.com/hamamah/n/n2b62c102f13c",
        publish_date: "2026-04-14"
    },
    {
        id: "19fab0ad6cc44093b9d0301223bb9723",
        title: "公開するつもりもなく、なんとなく触っていた",
        url: "https://note.com/hamamah/n/n5bc807adf374",
        publish_date: "2026-04-17"
    },
    {
        id: "d2b3e1e412d04844a015c5bc30cce2c4",
        title: "公開しようとした瞬間、手が止まる",
        url: "https://note.com/hamamah/n/n58211bf9bdda",
        publish_date: "2026-04-21"
    },
    {
        id: "5b4f8c700516484bb87a64b6087ef6e5",
        title: "AIとの距離感を少しだけ",
        url: "https://note.com/hamamah/n/n803875bdf18a",
        publish_date: "2026-04-24"
    },
    {
        id: "fac8492827054dd8a3922c8b8396198a",
        archiveThumbnail: "./assets/shinpo/leftover-details/cover.webp",
        archivePage: "./shinpo/leftover-details/",
        title: "どうでもいい部分が、なぜか残る",
        url: "https://note.com/hamamah/n/n1c68d15e4d91",
        publish_date: "2026-04-28"
    },
    {
        id: "6e8ef699f4064249b01ab075e01c2279",
        title: "正しく動いていたのに触らなくなったもの",
        url: "https://note.com/hamamah/n/n3fb4aa385539",
        publish_date: "2026-05-01"
    },
    {
        id: "76c618e675164dd69317efd98f9aeca7",
        title: "タイトルは説明ではなく、入口なのかもしれない",
        url: "https://note.com/hamamah/n/nae5667f1c6ba",
        publish_date: "2026-05-04"
    },
    {
        id: "7aecde8afdfc4c30b8a4b9e5317c1c35",
        title: "そばにいるだけの道具",
        url: "https://note.com/hamamah/n/n52982f29b9cf",
        publish_date: "2026-05-08"
    },
    {
        id: "9bd60ef0ed0642438900bca1a2a52b9f",
        title: "削るほど、残るものがある",
        url: "https://note.com/hamamah/n/nd285947c017c",
        publish_date: "2026-05-15"
    },
    {
        id: "95d48e6613ce4037907364809ee3359f",
        title: "「ボードゲームの作り方」が分からなかったので、アプリで再現してみた",
        url: "https://note.com/hamamah/n/n0ca130319cac",
        archivePage: "./shinpo/board-game-making/",
        archiveThumbnail: "./assets/shinpo/backnumber/board-game-cover.png",
        publish_date: "2026-05-22",
        showInShinpo: true,
        tags: ["game", "making", "app"]
    },
    {
        id: "f8d60508184548129de83e6af79bd6a2",
        title: "iPhoneだけでアプリを作る｜Codea入門",
        url: "https://note.com/hamamah/n/nf466b33a95ec",
        publish_date: "2026-05-29",
        showInShinpo: true,
        tags: ["app", "making", "code"]
    },
    {
        id: "757c2ac5e1ca409eaee94225f3e2af59",
        title: "自作時計アプリ「SteamClock」を壊してみた｜Codea実験",
        url: "https://note.com/hamamah/n/nfa03567df1da",
        publish_date: "2026-06-05",
        showInShinpo: true,
        tags: ["app", "time", "code"]
    },
    {
        id: "31beb527cad14b72a2afdc57f4b986b4",
        title: "ゲーム未満、アプリ未満の心地よさ",
        url: "https://note.com/hamamah/n/n16f7a42c0b6a",
        archivePage: "./shinpo/game-app-in-between/",
        archiveThumbnail: "./assets/shinpo/backnumber/game-app-cover.png",
        publish_date: "2026-06-12",
        showInShinpo: true,
        tags: ["game", "app", "making", "rakugaki"]
    }
];


function getNotePublishDate(article) {
    return String((article && (article.publishedAt || article.publish_date)) || "");
}

function getVisibleNoteArticles() {
    var articles = [];
    var seenUrls = {};

    for (var i = 0; i < NOTE_ARTICLES.length; i++) {
        var article = NOTE_ARTICLES[i];
        if (!article || !article.title || !article.url) continue;
        var date = getNotePublishDate(article);
        var start = Date.parse(date + 'T00:00:00+09:00');
        if (article.draft || !Number.isFinite(start) || start > Date.now() ||
            new Date(start + 32400000).toISOString().slice(0, 10) !== date) continue;
        if (seenUrls[article.url]) continue;
        seenUrls[article.url] = true;
        articles.push(article);
    }

    return articles;
}

// 初回来訪時だけ駅前広場の案内を表示する。
(function setupFirstStationVisitGuide() {
    var repoPath = (window.location.pathname.split("/")[1] || "root");
    var storageKey = "yumaniwa:first-station-guide-v1:" + repoPath;
    var shownThisPage = false;
    var hookInstalled = false;

    function hasSeen() {
        if (shownThisPage) return true;
        try {
            return window.localStorage.getItem(storageKey) === "1";
        } catch (err) {
            return false;
        }
    }

    function markSeen() {
        shownThisPage = true;
        try {
            window.localStorage.setItem(storageKey, "1");
        } catch (err) {
            // 保存できなくても、このページ内では一度だけ表示する。
        }
    }

    // The full text stays in the DOM for translation and screen readers.
    // Only the visible portion advances. Other messages keep their own input.
    function stationDialogue() {
        showMessage(
            '<span>次の電車まで、少し時間がある。</span>' +
            '<span>どんな町なんだろう。</span>', true
        );
        const dialog = document.getElementById('message-window');
        const speech = document.getElementById('speech');
        const arrow = document.getElementById('next-page');
        const rows = Array.from(speech.children);
        const motion = matchMedia('(prefers-reduced-motion: reduce)');
        const probe = document.createElement('canvas').getContext('2d');
        let start, frame, done = false;
        const active = () => isMessageOpen && rows[0].parentNode === speech;
        for (const row of rows) {
            row.style.cssText = 'display:block;width:max-content;white-space:pre;letter-spacing:0';
        }
        function fit() {
            if (!active() || !speech.clientWidth) return;
            probe.font = '16px TownMisaki, monospace';
            const width = Math.max(...rows.map(row => probe.measureText(row.textContent).width));
            const size = Math.max(1, Math.min(16, Math.floor(16 * speech.clientWidth / width)));
            for (const row of rows) row.style.fontSize = size + 'px';
        }
        function finish() {
            if (done) return;
            done = true;
            cancelAnimationFrame(frame);
            for (const row of rows) row.style.clipPath = '';
            arrow.style.visibility = '';
            delete speech.dataset.typing;
        }
        function cleanup() {
            finish();
            observer.disconnect();
            window.removeEventListener('resize', fit);
            if (window.finishStationLine === skip) delete window.finishStationLine;
        }
        function skip() {
            if (done || !active()) return false;
            finish();
            return true;
        }
        function tick(now) {
            if (!active()) return cleanup();
            if (motion.matches) return finish();
            if (!document.getElementById('town-opening')) {
                if (start === undefined) start = now;
                let elapsed = now - start;
                const pace = document.documentElement.lang === 'en' ? 36 : 70;
                for (const row of rows) {
                    const length = row.textContent.length;
                    const count = Math.max(0, Math.floor(elapsed / pace) + 1);
                    row.style.clipPath = 'inset(0 ' + Math.max(0, 100 - count * 100 / length) + '% 0 0)';
                    elapsed -= pace * length + 375;
                }
                if (elapsed >= -375 - pace) return finish();
            }
            frame = requestAnimationFrame(tick);
        }
        const observer = new MutationObserver(() => {
            if (!active()) return cleanup();
            fit();
            if (start !== undefined) finish();
        });
        observer.observe(dialog, { attributes: true, attributeFilter: ['style'] });
        observer.observe(speech, { childList: true, characterData: true, subtree: true });
        window.addEventListener('resize', fit);
        window.finishStationLine = skip;
        fit();
        document.fonts?.ready.then(fit);
        if (motion.matches) return finish();
        speech.dataset.typing = 'true';
        arrow.style.visibility = 'hidden';
        for (const row of rows) row.style.clipPath = 'inset(0 100% 0 0)';
        frame = requestAnimationFrame(tick);
    }

    function showIfReady() {
        if (hasSeen() || !window.YUMANIWA_ARRIVAL_READY) return false;
        // A queued destination belongs to the visitor, even before the first step.
        if (window.player?.isMoving || window.YUMANIWA_TOWN_INTERACTION?.getRequest?.()) return false;
        if (typeof currentScene === "undefined" || currentScene !== "station_plaza") return false;
        if (typeof isWorkPlayerOpen !== "undefined" && isWorkPlayerOpen) return false;
        if (typeof isMessageOpen !== "undefined" && isMessageOpen) return false;
        if (typeof isStationGuideMapOpen !== "undefined" && isStationGuideMapOpen) return false;
        if (typeof showMessage !== "function") return false;

        markSeen();
        stationDialogue();
        return true;
    }

    function installSceneHook() {
        if (hookInstalled || typeof window.changeScene !== "function") return;
        var baseChangeScene = window.changeScene;
        hookInstalled = true;

        window.changeScene = function(sceneId, spawnKey) {
            var result = baseChangeScene.apply(this, arguments);
            if (sceneId === "station_plaza") {
                window.setTimeout(showIfReady, 0);
            }
            return result;
        };
    }

    window.addEventListener("load", function() {
        installSceneHook();
        // Let the initial URL route finish in the current load task.
        function onArrival() { window.setTimeout(showIfReady, 0); }
        if (window.YUMANIWA_ARRIVAL_READY) onArrival();
        else window.addEventListener('yumaniwa:arrival-ready', onArrival, { once: true });
    });
})();
