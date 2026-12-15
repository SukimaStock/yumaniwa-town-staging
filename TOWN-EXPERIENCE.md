# 湯間庭町の散歩と仕草

町に何かを足すときは、まずその場所を通り過ぎ、次に立ち止まり、最後に自分から触れてみる。通り過ぎる人はそのまま歩けるか。立ち止まると何が見えるか。触れた人は用事を済ませて散歩に戻れるか。この三つを見比べる。

建物・入口・通路は [TOWN-BUILDING.md](TOWN-BUILDING.md)、人物の原画と足元は [YUMANIWA-PIXEL-STANDARD.md](YUMANIWA-PIXEL-STANDARD.md)、作品の登録と公開条件は [RELEASE-WORKFLOW.md](RELEASE-WORKFLOW.md) を参照する。変更範囲と承認は [AGENTS.md](AGENTS.md) に従う。

## 何を足すか迷ったら

以下は設計の目安。地区の用途を固定したり、すべての小物に反応を付けたりする必要はない。

| 場所 | 残したい体験 | 追加するときの着眼点 |
|---|---|---|
| 駅前広場 | 駅を出て方向を選ぶ。ベンチや手水鉢に寄れる | 到着位置から案内板と通り道が見えるか。初回案内が歩き始めを遮らないか |
| 灯串横丁 | 提灯や店先を見ながら一軒を選ぶ | 隣の店の入口と区別できるか。猫を眺めているだけで店に入らないか |
| 湯窓通り | 花壇と風鈴の間を抜けて観光協会や蒸留所へ行く | 建物が増えても風鈴の下で立ち止まれるか |
| 湯けむり坂 | 坂を上り、湯気や石灯籠に気づく | 湯気で足元や行き止まりの案内が隠れないか |
| 湯間庭レクリエーションロード | 駅から歩く途中で鯉や水面を眺める | 展示を増やす前に、何も開かず通れる区間を残せるか |
| 湯窓レジャーセンター | 展示を見て、気になった作品を開き、棚に戻る | 隣の展示やガイドと押す場所が重ならないか。戻った先で次を選べるか |

たとえばパン屋の軒先に焼き上がりの湯気を足すなら、まず湯気だけで試す。店に入れる場合は入口の既存操作を使う。湯気が消えるのを待たせたり、通るたびに説明を開いたりしない。文字やボタンを加える前に [表現監査](EXPRESSION-AUDIT.md) を確認する。

## 反応を足す場所

現行コードの読み方。秒数は既存の動きを比較するための目安で、新しい仕草の一律の待ち時間ではない。

| 変更したいこと | 先に読む箇所 | 既存の挙動 |
|---|---|---|
| 絵に触れたときの小さな反応 | `town-pixel.js` の `inspectPainting` と `touchTown` | 描画側で当たったものを判定し、町側で小物・入口・地面への操作を振り分ける |
| 立ち止まったときの案内 | `main.js` の `getNearbyTrigger`、`updateInteractionHint` と `town-pixel.js` の `townStillness.step`、`showEntry` | 対象の看板は約1.35秒、作品紹介は約1.5秒。待つ前から使える操作を保つ |
| 人物と周囲の連動 | `town-pixel.js` の `paintActor`、`townPauses`、`snackArt`、`paintRest` | 場所・向き・手荷物に応じて、風鈴を見上げる、手を洗う、ベンチで読むなどの姿勢を選ぶ |
| 作品や記事から戻った後 | `main.js` の `finishWorkClose`、`openNoteArticleFromRack` と `town-pixel.js` の `portable`、`returnFromWork` | 実際に表示された対象作品や、開けた記事だけが手荷物のきっかけになる。持ち物は一時的 |
| 会話と再訪 | `town-ghost-npc.js`、`town-memory.js`、`data/ghost-dialogue.js` | おばけに話しかけたときの会話と、近くで待ったときのつぶやきは別。後者は `town-pixel.js` の `murmur` を見る |

### 入力が先に来たら

- 移動は `town-interaction-flow.js` に任せる。通れない地面は×印や拒否文を出さず、進行中の通常歩行を続ける。古い扉やエリア移動の予約は `missGroundTap` で取り消す。触れる小物への反応とは区別する。
- 立ち止まりの経過は `main.js` の `gameLoop` から届く時刻を使う。`townStillness` の候補を選ぶときは近くの操作対象を先に確認する。歩き出し、方向入力、メニュー、別地区への移動、ページ非表示で前の反応が残らないよう、`clearStop` と `resetAll` の経路を確認する。
- 初回案内は `data/notes.js` の `setupFirstStationVisitGuide` が到着準備と移動予約を確認する。読み込みからの固定秒数で遅れて案内を出すと、`showMessage` が始まったばかりの歩行を取り消す。初訪問・再訪・直リンクで確認する。
- 観光案内板は正面で上を向いて待つと地図が開く。閉じた直後はその場で再び開かない。地図内の駅は説明、現在地は閉じる操作、移動先や掲示板は確認画面。行き先を増やす際は `main.js` の `STATION_GUIDE_MAP_HOTSPOTS` と `handleStationGuideMapHotspot` を照合する。テストも、場所ごとに実際に起こる動きを判定する。

### 店先の紹介を足すとき

展示ガイドへの登録だけで、店先の紹介が自動で出るわけではない。町で立ち止まって紹介する場所を設ける場合に、次を照合する。

1. 目の前のトリガーから `workKey` が目的の作品IDを返すか。通常は `workId` を使う。湯窓通りの蒸留所は `yumado_still` から `ambertime` に対応する例。
2. `town-pixel.js` 末尾の `images` で対象IDと画像を、`data/work-guide-meta.js` で `guideLine` を確認する。通常の作品紹介は `ogp.jpg`、`icon.png`、文字のみの順に切り替わる。観光協会など作品以外の案内は同じファイル内の `notes` 側を見る。新報の記事を持つ `data/notes.js` とは別。
3. すぐ開く、待ってから開く、開かず離れる、閉じて次の場所へ歩く。紹介画像に独立したタップ操作を付けず、既存の操作から開けるようにする。

## 言語・見え方・動き

- 町の文言は `town-english.js` と `town-language.js` を照合する。日→英→日で同じ場面と選択先が保たれるかを確認する。作品内の文言や記事の原題は町の切り替え対象外。本番にだけある新報バックナンバーのリンクも公開候補で確認する。
- `?lang=ja` と `?lang=en` は共有リンクでの確認に使える。言語ボタンで選んだ設定が通常の再訪に残るかも試す。
- `#interaction-hint`、`#field-note`、`#response` は自動翻訳の対象外。表示側の `TownLanguage.text` や日英の組を確認する。ボタンの操作名、紹介の `aria-describedby`、道案内の読み上げ文が画面と合うかを見る。`TownLanguage.missing()` は辞書を通った文だけを拾う。
- 地区の背景は `town-pixel.js` の `paintTown` が端末の時分を渡し、描画側の `skyAt` が色を補間する。人物は `engine/town-lighting.js` の `@player` を通る。朝・昼・夕・夜を比べるときは端末またはテスト用ブラウザの時計を合わせる。`?lighting=` だけでは背景の時刻は変わらない。屋内は別に見る。
- 「視差効果を減らす」に相当する `prefers-reduced-motion: reduce` でも、案内・移動・作品の開閉が成立するかを見る。仕草や飾りを抑えたときに、操作できる手がかりまで消さない。

## 変更した部分の確かめ方

リポジトリのルートから、該当する行を選ぶ。下表は既存の検査を探すための索引。各ファイルは `tests/` 内にある。

| 触った箇所 | 関連テスト |
|---|---|
| 看板、立ち止まり紹介、仕草と手荷物 | `test-town-glimpse.cjs`、`test-town-shigusa.cjs` |
| 歩行、通行不可、重なり、地区間の移動 | `test-town-interaction.cjs`、`test-town-pixel-viewport.mjs`、`test-town-depth-input.mjs`、`test-town-transition.cjs` |
| 初回案内、日英、地図、狭い画面 | `test-town-language.mjs`、`test-town-mobile-overlays.mjs`、`test-town-window-fit.mjs` |
| おばけ、時間帯、待機・復帰 | `test-town-ghost-hello.cjs`、`test-town-lighting.cjs`、`test-town-frame-budget.cjs` |

`.cjs` は `node tests/test-town-shigusa.cjs` のように実行する。表の `.mjs` は Playwright と Chromium を用意し、町のルートをローカル配信して `node tests/test-town-language.mjs http://127.0.0.1:8000/` のように実際の配信URLを渡す。

最後にスマホ幅で、追加した場所の一つ手前から歩く。反応の途中で別の方向を押し、向こう側まで通り抜け、戻ってもう一度試す。自動検査で見られない仕草の間や目の見え方は、実寸とコマ割りを併用する。確認できた範囲と未確認の実機・読み上げ操作は既存のPRに書き分ける。
