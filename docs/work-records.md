# 08-16　作品住所と遊戯記録

## 使う側の約束

- 手元に残す住所は `TownRoutes.publicPlay(id)`。町内の公開作品は本番直行URL、外部2作品は itch.io の作品ページへ転送する町の短い住所。詳しくは short-addresses.md を参照。起動用の埋め込みURLや、集客経路のパラメータは印刷しない。町の内部移動と紹介ページには従来の `TownRoutes.links` を使う。
- パタビジョンは `TownRoutes.publicPlace('leisure_catalog')`、灯串横丁は `TownRoutes.publicPlace('tomogushi_alley_map')`。施設には遊戯記録をつけない。対象外なら null が返る。
- 観光協会は既存の掲載対象IDごとに `TownRecords.record(id)` を参照する。返り値は凍結した {id, url, played, external} または null。未遊戯でも住所を案内できる。掲載対象の選択は別に行う。別の同一オリジンの画面からは親の API を使う。コピー前には最新のレコードを再取得する。
- 店先は町側の `yumaniwa:played-return` を購読する。detail は上記のレコードに source（town または direct）が加わる。この通知は遊戯した回の終了が確定した時にだけ発生する。実際の店先があるか、次の移動・起動が始まっていないかを08-17で確認してから表示する。過去の played だけで名刺を出さない。
- 端末は同じ判定の finish() が返す今回のレコードで発券する。町の店先向けイベントは送らない。端末番号は絵柄と表示順に使い、リンク先は作品IDで決める。

## 新作の追加

1. 町内は data/works.js に従来どおり登録する。公開作品のIDと entry を一意にする。未公開の住所は生成しない。端末への収録は別判断。外部作品は work-routes.js の outside に公開ページのスラッグと起動用URLを登録する。現在は SukimaStock の itch.io が対象。
2. 新作の既存 townWindowAdapter に、今回の本編開始を示す同期関数 `hasPlayed: () => startedThisLaunch` を用意する。タイトルでは false、利用者が本編を始めたら true を保持する。過去セーブの有無は使わない。判定は表示後の信頼できる入力後と終了時。遷移途中で本編に入る作品では、開始フラグを終了まで保持する。
3. 既存13作は evidence 内の互換処理を共有。外部2作はブラウザの制約から埋め込みへのフォーカスを代用する。外部のゲーム内進行は保証できない。
4. 登録時にタイトルだけの復帰、遊戯後の復帰、取り消し、再入場と各言語の印刷住所を確認する。

## 保存と復旧

旧 yumaniwa.patavision.played.v1 の配列を読み取り、現在公開されているIDだけ参照する。旧配列に書き戻さない。新しい記録は localStorage の yumaniwa.played.v1.作品ID に文字列 1 を保存する。回数、日付、経路、半券、ゲームセーブは保存しない。町の既存の訪問記録と解析は独立。読み書きできない場合は、その画面のメモリを使用する。ドメイン、ブラウザ、端末をまたぐ同期はしない。新旧を併用する期間に旧版へ戻す場合、新しい記録は旧版では見えない。

## 検証

- `node --test tests/test-work-records.cjs` で住所、過去データ、入力条件、全13作の状態判定、外部フォーカス、保存拒否を検査。
- ローカルで staging 用パスに配信し、`node tests/test-work-records.mjs http://127.0.0.1:8826/yumaniwa-town-staging/` で ODEN の町経由と直行を確認。必要時は CHROMIUM_PATH を指定。
- 既存の test-work-routes、test-patavision-ticket、test-patavision-print 等を維持する。公開時には同じ版の work-routes.js と台帳が端末側からも配信されることを確認する。
