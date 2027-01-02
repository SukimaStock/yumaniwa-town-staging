"use strict";
const { files, names, cats, data } = {
  files: {
    22: {"name": "Yumaniwa-Walk-ODEN.mp4", "url": "Yumaniwa-Walk-ODEN.mp4", "size": "5.9 MB", "dim": "1080 \u00d7 1920 / 20.7 s"},
    21: {"name": "21-Postcards.png", "url": "images/21-Postcards.png", "size": "12 KB", "dim": "420 \u00d7 420"},
    20: {"name": "20-Office.png", "url": "images/20-Office.png", "size": "40 KB", "dim": "1170 \u00d7 1170"},
    1: {
      name: "01-July.png",
      url: "images/01-July.png",
      size: "731 KB",
      dim: "1280 × 670",
    },
    2: {
      name: "02-December.png",
      url: "images/02-December.png",
      size: "291 KB",
      dim: "1920 × 1920",
    },
    3: {
      name: "03-Dusk.png",
      url: "images/03-Dusk.png",
      size: "296 KB",
      dim: "1920 × 1920",
    },
    4: {
      name: "04-Night.png",
      url: "images/04-Night.png",
      size: "304 KB",
      dim: "1920 × 1920",
    },
    5: {
      name: "05-Tomogushi.png",
      url: "images/05-Tomogushi.png",
      size: "282 KB",
      dim: "1920 × 1920",
    },
    6: {
      name: "06-Yumado.png",
      url: "images/06-Yumado.png",
      size: "301 KB",
      dim: "1920 × 1920",
    },
    7: {
      name: "07-Noticeboard.png",
      url: "images/07-Noticeboard.png",
      size: "826 KB",
      dim: "1170 × 2370",
    },
    8: {
      name: "08-Hall.png",
      url: "images/08-Hall.png",
      size: "185 KB",
      dim: "1920 × 1920",
    },
    9: {
      name: "09-Patavision.png",
      url: "images/09-Patavision.png",
      size: "1.5 MB",
      dim: "1170 × 2370",
    },
    10: {
      name: "10-ODEN.png",
      url: "images/10-ODEN.png",
      size: "309 KB",
      dim: "1170 × 2370",
    },
    11: {
      name: "11-AmberTime.png",
      url: "images/11-AmberTime.png",
      size: "15 KB",
      dim: "1170 × 2370",
    },
    12: {
      name: "12-Town.png",
      url: "images/12-Town.png",
      size: "1.6 MB",
      dim: "2400 × 1260",
    },
    13: {
      name: "13-DotWeather.png",
      url: "images/13-DotWeather.png",
      size: "70 KB",
      dim: "1170 × 2370",
    },
    14: {
      name: "14-DotWeather-Duo.png",
      url: "images/14-DotWeather-Duo.png",
      size: "214 KB",
      dim: "1170 × 2370",
    },
    15: {
      name: "15-DotWeather-Ambient.png",
      url: "images/15-DotWeather-Ambient.png",
      size: "51 KB",
      dim: "1170 × 2370",
    },
    16: {
      name: "Yumaniwa-July-December.png",
      url: "Yumaniwa-July-December.png",
      size: "1.1 MB",
      dim: "2720 × 1170",
    },
    17: {
      name: "Yunowa.png",
      url: "logo/Yunowa.png",
      size: "5 KB",
      dim: "800 × 800",
    },
    18: {
      name: "Yumaniwa.png",
      url: "logo/Yumaniwa.png",
      size: "6 KB",
      dim: "2016 × 456",
    },
    19: {
      name: "Yumaniwa-30s.mp4",
      url: "Yumaniwa-30s.mp4",
      size: "2.5 MB",
      dim: "1080 × 1080 / 30秒",
    },
    pdfB: { name: "B.pdf", url: "B.pdf?v=4", size: "715 KB", dim: "" },
    pdfC: { name: "C.pdf", url: "C.pdf", size: "676 KB", dim: "" },
    txtB: { name: "B.txt", url: "text/B.txt?v=4", size: "3 KB", dim: "" },
    txtC: { name: "C.txt", url: "text/C.txt", size: "3 KB", dim: "" },
    pdfA: { name: "A.pdf", url: "A.pdf?v=4", size: "982 KB", dim: "" },
    read: { name: "README.txt", url: "README.txt?v=7", size: "4 KB", dim: "" },
    txtA: { name: "A.txt", url: "text/A.txt?v=4", size: "3 KB", dim: "" },
    "18s": {
      name: "Yumaniwa.svg",
      url: "logo/Yumaniwa.svg",
      size: "9 KB",
      dim: "",
    },
    "17s": {
      name: "Yunowa.svg",
      url: "logo/Yunowa.svg",
      size: "4 KB",
      dim: "",
    },
  },
  names: [
    "",
    "7月の駅前",
    "駅前広場・昼",
    "駅前広場・夕暮れ",
    "駅前広場・夜",
    "灯串横丁",
    "湯窓通り",
    "観光協会の掲示板",
    "レジャーセンター",
    "パタビジョン",
    "ODEN",
    "AmberTime",
    "町の紹介画像",
    "DotWeather・予報",
    "DotWeather・2都市",
    "DotWeather・Ambient",
    "駅前の移り変わり",
    "町章「ゆの輪」",
    "町名ロゴ",
    "町の紹介映像",
    "観光協会の室内",
    "報道資料室の絵はがき",
    "駅前からおでん屋へ",

  ],
  cats: {
    全素材: [20,21,22,12, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 14, 15, 1, 16, 17, 18, 19],
    町並み: [20,21,12, 2, 3, 4, 5, 6, 7, 8],
    作品: [9, 10, 11, 13, 14, 15],
    町の歩み: [1, 2, 16],
    ロゴ: [17, 18],
    映像: [22,19],
  },
  data: {
    caps: {
      1: "2026年7月の駅前。出典は、はままぁ「作品を並べるより、住める場所を作りたかった」（7月17日、note）の見出し画像。",
      2: "2026年12月の駅前広場。手前左に湯間庭駅、中央に案内板。",
      3: "夕暮れの駅前広場。",
      4: "夜の駅前広場。",
      5: "夜の灯串横丁。通りにおでんの屋台が出ている。",
      6: "湯窓通りの公園と蒸留所。",
      7: "観光協会の掲示板と『湯間庭新報』の過去号。",
      8: "レジャーセンター館内。中央の展示端末がパタビジョン。",
      9: "パタビジョンで『ODEN』を選んだ場面。",
      10: "おでんの具材を使った落ちものパズル『ODEN』のプレイ画面。",
      11: "ウイスキー蒸留所経営ゲーム『AmberTime』のタイトル画面。",
      12: "左から駅前広場、灯串横丁、湯窓通り。見出し用の合成画像（2400×1260）。",
      13: "DotWeatherの天気予報画面。東京の空と気温。",
      14: "DotWeatherの2都市表示。東京とロンドンの空を並べた画面。",
      15: "DotWeatherのAmbientモード。都市名と天気を残し、予報を隠した画面。",
      16: "2026年7月と12月の駅前。右は広場の一部を抜粋。",
      17: "湯間庭町の町章「ゆの輪」。透過PNGとSVG。",
      18: "起動画面で使用している町名ロゴ。透過PNGとSVG。",
      20: "玄関マットの近くに、二つのラックが並びます。",
      21: "「PRESS」と書かれた絵はがきのラック。室内の一部を拡大。",
      22: "昼の広場、夜の横丁、ODENの煮込みモードをつないだ無音の紹介映像。場面転換は編集によるものです。",
      19: "町の風景や作品を紹介する30秒のスライドショー。音声なし。",
    },
    releases: {
      "A": {
        "title": "年末年始、ちょっと温泉街へ。\nスマホで歩ける『湯間庭町』がリニューアル",
        "article": "個人でゲームやWebアプリを制作するSukimaStockは、2026年12月24日（木）、架空の温泉街『湯間庭町（ゆまにわちょう）』をyumaniwa.townでリニューアル公開しました。町並みを新しくし、お店で遊んだ後はそのまま散策を続けられるようにしました。スマートフォンのブラウザから無料で楽しめます。\n\nhttps://yumaniwa.town/\n\n目的地は特にありません\n\n湯間庭駅を出ると、広場に鳩が集まっています。中央の案内板で町の地図を確かめてもいいですし、そのまま気になる路地に入ってもかまいません。\n\n横丁のおでん屋で遊べるのは、落ちものパズル『ODEN』。蒸留所には、ウイスキーを樽で何年も熟成させる経営ゲーム『AmberTime』があります。\n\n帰省先と、いつもの町の空を並べてみる\n\nレジャーセンターの展示端末「パタビジョン」では、天気をドット絵で眺めるアプリ『DotWeather』も選べます。二つの都市を並べて、帰省先と自宅のある町の空を見比べてみてください。\n\n同じ道を、夜にもう一度\n\n日が暮れると、横丁に提灯の明かりがともります。昼間に掲示板のそばで見かけた猫も、夜にはおでん屋の前にいるかもしれません。\n\n観光協会の掲示板には、作品づくりの様子をつづった町の新聞『湯間庭新報』が貼ってあります。以前の記事は、足元の「過去号」と書かれた木箱から読めます。\n\n帰省の途中や、こたつで過ごすひとときに、どうぞお立ち寄りください。"
      },
      "B": {
        "title": "おでん屋に入ると、落ちものパズルが始まる。\n『湯間庭町』に15作品を収録した展示端末が登場",
        "article": "SukimaStockは2026年12月24日（木）、ドット絵の温泉街『湯間庭町（ゆまにわちょう）』をリニューアル公開しました。町内のレジャーセンターには、ゲームやWebアプリ計15作品を収録した展示端末「パタビジョン」を新設しました。\n\nhttps://yumaniwa.town/\n\n横丁でひと遊びしたら、また町へ\n\n灯串横丁（ともぐしよこちょう）のおでん屋に入ると、具材が上から落ちてくるパズル『ODEN』が始まります。遊び終えて店を出ると、そこはさっきの横丁。隣の店をのぞいたり、通りを抜けて蒸留所に向かったり、散策の続きを楽しめます。\n\n作品を探すときは、レジャーセンターへ\n\nパタビジョンのボタンを押すと、紹介カードがパタパタと回り、ブラウン管の映像が切り替わります。気になる作品があれば、その場で「あそぶ」を押して起動できます。\n\n収録作品の一部\n\n『ODEN』　おでんの具材を使った落ちものパズル。\n『DotWeather』　世界の都市の空模様をドット絵で眺める天気アプリ。\n『AmberTime』　原酒を造り、樽で熟成させて販売する蒸留所経営ゲーム。\n『By the Way.』　押す、押し続ける、離す。ボタンひとつで遊ぶ10種類のミニゲーム。\n『A Giant’s Amusement』　空に浮かぶ島に巨人が小石を放つ、3Dのブラウザ作品。"
      },
      "C": {
        "title": "作品を並べるより、住める場所を作りたかった。\n個人制作の温泉街『湯間庭町』がリニューアル",
        "article": "個人でゲームやWebアプリを制作するSukimaStockは、2026年12月24日（木）、ドット絵で描いた架空の温泉街『湯間庭町（ゆまにわちょう）』をリニューアルし、yumaniwa.townで公開しました。\n\nhttps://yumaniwa.town/\n\n最初は、自分の作品を紹介するページを作るつもりでした\n\n自作アプリの記事を、最初はnoteのマガジンにまとめました。次にガラケー風のサイトも作りました。小さな画面にアイコンが並ぶ様子は気に入っていたのですが、更新は続きませんでした。\n\nふと思い浮かんだのが、好きな温泉街を歩いているときのことです。この店はまだやっているんだろうか、と看板を読みながら歩く。自分の作品も、そんな場所に置いてみたいと思いました。\n\n自分用の天気アプリを公開してみたら\n\n町に置いた『DotWeather』は、もともと自分のiPhoneで使っていた天気アプリです。公開すると「雑談配信で置いておきたい」という声をいただきました。\n\nそれなら、天気予報もいらないかもしれない。そう思って、予報を隠し、空と街の景色を背景に流しておける「Ambient」モードを加えました。\n\n7月には、まだ駅前しかありませんでした\n\nゲームは横丁のお店に。制作の記録は町の新聞『湯間庭新報』にして、観光協会の掲示板に貼りました。過去号を入れる木箱もあります。\n\nレジャーセンターには、昔の博覧会から譲り受けたという設定の展示端末「パタビジョン」を置きました。古い機械なので、架空のメーカーの旧社章まで作ってしまいました。\n\n「まだ駅前しかないこの場所で、これから少しずつ、私だけの町おこしを始めていく。」\n― SukimaStockが「はままぁ」名義で執筆したnote「作品を並べるより、住める場所を作りたかった」（7月17日）\n\nあれから5か月。次の作品ができたら、また町を歩いて、置き場所を探そうと思います。"
      }
    },
  },
};
const q = (s) => document.querySelector(s),
  dlg = q("dialog");
let time = 3,
  old = false;
const ext = (url, label) =>
  '<a target=_blank rel=noopener href="' + url + '">' + label + " ↗</a>";
const save = (id, label) =>
  '<a download="' +
  files[id].name +
  '" href="' +
  files[id].url +
  '">' +
  label +
  "</a>";
function selectCat(i) {
  const key = Object.keys(cats)[i];
  document
    .querySelectorAll("[data-group]")
    .forEach((t) => t.setAttribute("aria-pressed", t.dataset.group === key));
  document
    .querySelectorAll(".gallery .card")
    .forEach((el) => (el.hidden = !cats[key].includes(Number(el.dataset.id))));
  q("#s1").scrollIntoView();
}
function changeImage(i) {
  const el = q(".pano>img");
  el.src = "thumbs/" + files[i].name.replace(".png", ".webp");
  el.alt = names[i];
}
function flip() {
  old = !old;
  changeImage(old ? 1 : time);
  let f = q(".frame");
  f.classList.toggle("old", old);
  q(".caption output").textContent = old
    ? "七月の駅前広場"
    : "十二月の駅前広場";
  q(".caption button").textContent = old
    ? "12月の駅前に戻る ↻"
    : "7月の駅前を見る ↻";
  f.classList.remove("flip");
  void f.offsetWidth;
  f.classList.add("flip");
  q(".caption button").focus({ preventScroll: true });
}
function popup(title, html) {
  q(".dbar strong").textContent = title;
  q(".content").innerHTML = html;
  if (!dlg.open) dlg.showModal();
  dlg.scrollTop = 0;
}
function article(key = "A") {
  const release = data.releases[key];
  if (!release) return;
  popup(
    "報道発表　2026年12月24日",
    "<h2>" +
      release.title.replace("\n", "<br>") +
      "</h2><div class=article>" +
      release.article.replace(
        "https://yumaniwa.town/",
        ext("https://yumaniwa.town/", "https://yumaniwa.town/"),
      ) +
      "</div><div class=actions>" +
      save("pdf" + key, "↓ PDF") +
      save("txt" + key, "↓ テキスト") +
      "</div>",
  );
}
function preview(i) {
  let f = files[i],
    m =
      [19,22].includes(i)
        ? '<video class=media playsinline controls src="' + f.url + '"></video>'
        : '<img class=media src="' + f.url + '" alt="' + names[i] + '">';
  popup(
    names[i],
    m +
      "<h3>" +
      names[i] +
      "</h3><p>" +
      data.caps[i] +
      ([13, 14, 15].includes(i)
        ? " 気象データはOpen-Meteo。撮影時の表示例です。"
        : "") +
      "</p><div class=meta>" +
      f.dim +
      " · " +
      f.size +
      "　© SukimaStock</div><div class=actions>" +
      save(i, [19,22].includes(i) ? "↓ MP4を保存" : "↓ PNGを保存") +
      ([17, 18].includes(i) ? save(i + "s", "↓ SVGを保存") : "") +
      "</div>",
  );
}
async function copyText(b) {
  try {
    await navigator.clipboard.writeText("© SukimaStock");
    b.textContent = "コピーしました";
  } catch {
    const r = document.createRange();
    r.selectNodeContents(q(".links b"));
    getSelection().removeAllRanges();
    getSelection().addRange(r);
    b.textContent = "選択中";
  }
}
dlg.onclose = () => q(".content").replaceChildren();

document.querySelectorAll("[data-hour]").forEach((el) =>
  el.addEventListener("click", () => {
    time = Number(el.dataset.hour);
    changeImage(time);
    document
      .querySelectorAll("[data-hour]")
      .forEach((b) => b.setAttribute("aria-pressed", b === el));
  }),
);
document.addEventListener("click", (ev) => {
  const link = ev.target.closest("a[download]");
  if (link)
    window.trackYumaniwaEvent?.("Press Download", { file: link.download });
});

// Only the walk link carries campaign attribution. Keep the static fallback.
(function carryPressCampaign() {
  const walk = document.querySelector('.mast .out a[href="../"]');
  if (!walk) return;
  const params = new URLSearchParams(window.location.search);
  const tags = new URLSearchParams();
  for (const key of ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term"]) {
    const value = params.get(key);
    if (value) tags.set(key, value);
  }
  if (tags.size) walk.setAttribute("href", "../?" + tags.toString());
})();
