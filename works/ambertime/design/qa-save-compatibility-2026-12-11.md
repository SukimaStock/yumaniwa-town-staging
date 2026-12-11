# AmberTime v69 第3-E段階 保存・世代交代・互換性

基準のStaging mainは `5826e63da3334d74c77587c26205b2b23e222c05`。監査原典の「個別監査一覧」とPR #1074〜#1079を照合した。監査で共通原因が「旧VMの変数・関数不足」の41件と「旧VMで import.meta」の21件が、当初の62件に当たる。

## 残存28件と既存保護

旧検査のファイルはすべて [tests](../tests/) 配下。Aは現行用の移植、Bは現行検査の拡張、Cは現行検査で保護済み、Dは旧形式専用、Eは役割・保証範囲の判断待ちを表す。BのNo.15・105は現行ブラウザで保護を拡張し、旧VMの登録テストは維持した。

| 監査No. | 旧ファイルと検査名 | 元の目的・維持する条件 | 監査時の失敗地点 | 分類・保護先 | 実行結果 |
| --- | --- | --- | --- | --- | --- |
| 15 | [bar-model.test.mjs](../tests/bar-model.test.mjs) · install migration exposes recovery on save failure and publishes the bar only after commit | 旧保存のバー解放を保存後に限り反映し失敗なら復旧可能にする | installSessionからstartNewまでのVM抽出がshop-app.mjs:1637のimport.metaを含み構文エラー。game.js:25688は保存成功を待つ | B · [market-rules-browser.test.mjs](../tests/market-rules-browser.test.mjs)。barと保存済み状態の公開境界。容量拒否、未保存表示、復旧導線、時計停止、復帰後の操作1件。 | 旧VMは失敗を維持。現行の確定境界はChromium 5/5 |
| 27 | [h1-b2-app.test.mjs](../tests/h1-b2-app.test.mjs) · old-format migration gate cannot be bypassed by save, retry candidate, or generic action | 旧記録の移行前に通常保存・再試行・操作で上書き不可 | 旧VMのsaveでsessionActive欠落。migrationPending想定。現行saveCandidateはcanSave・versionedStorage.pendingも判定 | A · [h1-b2-app.test.mjs](../tests/h1-b2-app.test.mjs)。タイトル・移行中の保存及び一般操作の遮断。 | 旧VMの失敗を解消。Chromium 5/5、Linux WebKit通過 |
| 28 | [h1-b2-app.test.mjs](../tests/h1-b2-app.test.mjs) · pending legacy migration closes gameplay dialogs so backup controls remain reachable | 移行待ち・書込禁止時もバックアップ操作を妨げない | 抜粋したsyncModalのinstallSceneryMotionが未定義。現行game.js:23506も描画初期化後にrecoveryAccess | A · [h1-b2-app.test.mjs](../tests/h1-b2-app.test.mjs)。操作ダイアログの終了と復旧導線。 | 旧VMの失敗を解消。Chromium 5/5、Linux WebKit通過 |
| 29 | [h1-b2-app.test.mjs](../tests/h1-b2-app.test.mjs) · action pause and elapsed metadata are saved before live publication and remain unchanged on failure | 一時停止と経過時間を操作と一体保存し、失敗時は両方戻す | 旧VMのactでsessionActive欠落。現行はgame.js:22612でpausedとtimeを同一候補に渡す | A · [h1-b2-app.test.mjs](../tests/h1-b2-app.test.mjs)。操作、停止、時計を同じ保存にまとめ、失敗時の資産・時計・保存を比較。 | 旧VMの失敗を解消。Chromium 5/5、Linux WebKit通過 |
| 30 | [h1-b2-app.test.mjs](../tests/h1-b2-app.test.mjs) · recovery closes the modal and exposes export without changing the committed game | 復旧時にモーダルを閉じ確定済み原文を変更せず書き出す | 旧recoveryAccessのprotectedRecordExports未注入。現行game.js:22125は既設のexportボタンを切り替える | A · [h1-b2-app.test.mjs](../tests/h1-b2-app.test.mjs)。本物の復旧画面と書き出し。 | 旧VMの失敗を解消。Chromium 5/5、Linux WebKit通過 |
| 78 | [s2-app.test.mjs](../tests/s2-app.test.mjs) · boot-upgraded display facts cannot become the starting point of a second candidate transition | 起動時の表示用更新を再び保存の起点にして二重集計しない | 旧shop-app.mjsの切出しVMにsessionActiveなし。v69のcandidateLedgerはcommittedSessionを参照。 | A · [s2-app.test.mjs](../tests/s2-app.test.mjs)。起動移行の候補を失敗させ、次の候補が確定済み帳面を基準にすることを確認。 | 旧VMの失敗を解消。Chromium 5/5、Linux WebKit通過 |
| 79 | [s3-app.test.mjs](../tests/s3-app.test.mjs) · unsupported/corrupt boot preserves original and permits confirmed restart: {broken | 破損JSONの原文を起動時に保持し、確認後だけ新規開始 | 旧shop-app.mjs:1637のimport.metaを非モジュールVMで構文解析し停止。v69のreadableSessionVersionは8・9、inspectStartRecordは読込不可を区別。 | A · [s3-app.test.mjs](../tests/s3-app.test.mjs)。現行v69のタイトル・正式保存・開発時読込みを使用。 | 旧VMの失敗を解消。Chromium 5/5、Linux WebKit通過 |
| 80 | [s3-app.test.mjs](../tests/s3-app.test.mjs) · unsupported/corrupt boot preserves original and permits confirmed restart: {"version":7} | v7の原文を起動時に保持し、確認後だけ新規開始 | 旧shop-app.mjs:1637のimport.metaを非モジュールVMで構文解析し停止。v69のreadableSessionVersionは8・9、inspectStartRecordは読込不可を区別。 | A · [s3-app.test.mjs](../tests/s3-app.test.mjs)。現行v69のタイトル・正式保存・開発時読込みを使用。 | 旧VMの失敗を解消。Chromium 5/5、Linux WebKit通過 |
| 81 | [s3-app.test.mjs](../tests/s3-app.test.mjs) · unsupported/corrupt boot preserves original and permits confirmed restart: {"version":6} | v6の原文を起動時に保持し、確認後だけ新規開始 | 旧shop-app.mjs:1637のimport.metaを非モジュールVMで構文解析し停止。v69のreadableSessionVersionは8・9、inspectStartRecordは読込不可を区別。 | A · [s3-app.test.mjs](../tests/s3-app.test.mjs)。現行v69のタイトル・正式保存・開発時読込みを使用。 | 旧VMの失敗を解消。Chromium 5/5、Linux WebKit通過 |
| 82 | [s3-app.test.mjs](../tests/s3-app.test.mjs) · unsupported/corrupt boot preserves original and permits confirmed restart: {"version":5} | v5の原文を起動時に保持し、確認後だけ新規開始 | 旧shop-app.mjs:1637のimport.metaを非モジュールVMで構文解析し停止。v69のreadableSessionVersionは8・9、inspectStartRecordは読込不可を区別。 | A · [s3-app.test.mjs](../tests/s3-app.test.mjs)。現行v69のタイトル・正式保存・開発時読込みを使用。 | 旧VMの失敗を解消。Chromium 5/5、Linux WebKit通過 |
| 83 | [s3-app.test.mjs](../tests/s3-app.test.mjs) · unsupported/corrupt boot preserves original and permits confirmed restart: {"version":4} | v4の原文を起動時に保持し、確認後だけ新規開始 | 旧shop-app.mjs:1637のimport.metaを非モジュールVMで構文解析し停止。v69のreadableSessionVersionは8・9、inspectStartRecordは読込不可を区別。 | A · [s3-app.test.mjs](../tests/s3-app.test.mjs)。現行v69のタイトル・正式保存・開発時読込みを使用。 | 旧VMの失敗を解消。Chromium 5/5、Linux WebKit通過 |
| 84 | [s3-app.test.mjs](../tests/s3-app.test.mjs) · unsupported/corrupt boot preserves original and permits confirmed restart: {"version":3} | v3の原文を起動時に保持し、確認後だけ新規開始 | 旧shop-app.mjs:1637のimport.metaを非モジュールVMで構文解析し停止。v69のreadableSessionVersionは8・9、inspectStartRecordは読込不可を区別。 | A · [s3-app.test.mjs](../tests/s3-app.test.mjs)。現行v69のタイトル・正式保存・開発時読込みを使用。 | 旧VMの失敗を解消。Chromium 5/5、Linux WebKit通過 |
| 85 | [s3-app.test.mjs](../tests/s3-app.test.mjs) · unsupported/corrupt boot preserves original and permits confirmed restart: {"version":2} | v2の原文を起動時に保持し、確認後だけ新規開始 | 旧shop-app.mjs:1637のimport.metaを非モジュールVMで構文解析し停止。v69のreadableSessionVersionは8・9、inspectStartRecordは読込不可を区別。 | A · [s3-app.test.mjs](../tests/s3-app.test.mjs)。現行v69のタイトル・正式保存・開発時読込みを使用。 | 旧VMの失敗を解消。Chromium 5/5、Linux WebKit通過 |
| 86 | [s3-app.test.mjs](../tests/s3-app.test.mjs) · new game autosaves and a cold boot restores exact state, slots, ledger and clock | 新規自動保存と再起動時の進行・停止・時計・帳面・履歴の一致 | 旧shop-app.mjs:1637のimport.metaを非モジュールVMで構文解析し停止。v69はタイトルで選択後にinstallSession。 | A · [s3-app.test.mjs](../tests/s3-app.test.mjs)。現行v69のタイトル・正式保存・開発時読込みを使用。 | 旧VMの失敗を解消。Chromium 5/5、Linux WebKit通過 |
| 87 | [s3-app.test.mjs](../tests/s3-app.test.mjs) · cancel restart makes no changes even when saving is blocked | 保存不能時の新規開始取消で既存記録を維持 | 旧shop-app.mjs:1637のimport.metaを非モジュールVMで構文解析し停止。v69はstartNew→confirm→cancelEntry。 | A · [s3-app.test.mjs](../tests/s3-app.test.mjs)。現行v69のタイトル・正式保存・開発時読込みを使用。 | 旧VMの失敗を解消。Chromium 5/5、Linux WebKit通過 |
| 88 | [s3-app.test.mjs](../tests/s3-app.test.mjs) · quota failure preserves committed game; confirmed restart succeeds once storage is available | 容量不足時も確定済みゲームを維持し、復旧後に新規開始可能 | 旧shop-app.mjs:1637のimport.metaを非モジュールVMで構文解析し停止。v69はsaveFailureとcreateSessionEntryの失敗を分離。 | A · [s3-app.test.mjs](../tests/s3-app.test.mjs)。現行v69のタイトル・正式保存・開発時読込みを使用。 | 旧VMの失敗を解消。Chromium 5/5、Linux WebKit通過 |
| 89 | [s3-app.test.mjs](../tests/s3-app.test.mjs) · quota failure from corrupt boot does not erase original or claim success | 破損した保存の置換に失敗しても原文を消さず成功扱いしない | 旧shop-app.mjs:1637のimport.metaを非モジュールVMで構文解析し停止。v69はentryViewがerrorで停止。 | A · [s3-app.test.mjs](../tests/s3-app.test.mjs)。現行v69のタイトル・正式保存・開発時読込みを使用。 | 旧VMの失敗を解消。Chromium 5/5、Linux WebKit通過 |
| 90 | [s3-app.test.mjs](../tests/s3-app.test.mjs) · restart never overwrites another tab after this tab observed its save | 開始確認後の他タブ更新を上書きしない | 旧shop-app.mjs:1637のimport.metaを非モジュールVMで構文解析し停止。v69はformal-storage.mjs:133–155で改訂番号を比較。 | A · [s3-app.test.mjs](../tests/s3-app.test.mjs)。現行v69のタイトル・正式保存・開発時読込みを使用。 | 旧VMの失敗を解消。Chromium 5/5、Linux WebKit通過 |
| 91 | [s3-app.test.mjs](../tests/s3-app.test.mjs) · invalid debug import leaves a healthy game usable: broken | デバッグ読込で不正JSONを拒否しても正常な進行を維持 | 旧shop-app.mjs:1637のimport.metaを非モジュールVMで構文解析し停止。v69のimportRecord:26260で確認前に検証。 | A · [s3-app.test.mjs](../tests/s3-app.test.mjs)。現行v69のタイトル・正式保存・開発時読込みを使用。 | 旧VMの失敗を解消。Chromium 5/5、Linux WebKit通過 |
| 92 | [s3-app.test.mjs](../tests/s3-app.test.mjs) · invalid debug import leaves a healthy game usable: {"version":5} | デバッグ読込で非対応v5を拒否しても正常な進行を維持 | 旧shop-app.mjs:1637のimport.metaを非モジュールVMで構文解析し停止。v69のimportRecord:26260で確認前に検証。 | A · [s3-app.test.mjs](../tests/s3-app.test.mjs)。現行v69のタイトル・正式保存・開発時読込みを使用。 | 旧VMの失敗を解消。Chromium 5/5、Linux WebKit通過 |
| 93 | [s3-app.test.mjs](../tests/s3-app.test.mjs) · debug import is inaccessible outside debug mode | 通常配信でデバッグ読込を許さずファイル自体を読まない | 旧shop-app.mjs:1637のimport.metaを非モジュールVMで構文解析し停止。v69/game.js:20047–53、26260–89はStaging・debug・稼働中に制限。 | A · [s3-app.test.mjs](../tests/s3-app.test.mjs)。現行v69のタイトル・正式保存・開発時読込みを使用。 | 旧VMの失敗を解消。Chromium 5/5、Linux WebKit通過 |
| 94 | [s3-app.test.mjs](../tests/s3-app.test.mjs) · legacy key is exportable, never auto-converted or deleted: sukimastock.ambertime.placement-trial.v1 | 旧placement-trial.v1の原文を保持し、書出と別枠での新規開始を可能にする | 旧shop-app.mjs:1637のimport.metaを非モジュールVMで構文解析し停止。v69のLEGACY_SAVE_KEYSはlocal-ambertime名前空間。旧テストはambertime。 | D · [s3-app.test.mjs](../tests/s3-app.test.mjs)。Stagingの旧Web版書き出し入口を実行し、現行v69の同名旧形式キーと区別。 | 旧VMの失敗を解消。Chromium 5/5、Linux WebKit通過 |
| 95 | [s3-app.test.mjs](../tests/s3-app.test.mjs) · legacy key is exportable, never auto-converted or deleted: sukimastock.ambertime.wholesale.v20 | 旧wholesale.v20の原文を保持し、書出と別枠での新規開始を可能にする | 旧shop-app.mjs:1637のimport.metaを非モジュールVMで構文解析し停止。v69のLEGACY_SAVE_KEYSはlocal-ambertime名前空間。旧テストはambertime。 | D · [s3-app.test.mjs](../tests/s3-app.test.mjs)。Stagingの旧Web版書き出し入口を実行し、現行v69の同名旧形式キーと区別。 | 旧VMの失敗を解消。Chromium 5/5、Linux WebKit通過 |
| 96 | [s3-app.test.mjs](../tests/s3-app.test.mjs) · legacy-key concurrent change prevents confirmed replacement | 旧別キーの他タブ変更時に正式枠を新規作成しない | 旧shop-app.mjs:1637のimport.metaを非モジュールVMで構文解析し停止。v69はassertStartRecordとIDB改訂番号で競合を判定。 | A · [s3-app.test.mjs](../tests/s3-app.test.mjs)。現行の共有IndexedDBで競合。旧Web版のlocalStorageについても変更後の置換拒否を維持。 | 旧VMの失敗を解消。Chromium 5/5、Linux WebKit通過 |
| 97 | [s4-app.test.mjs](../tests/s4-app.test.mjs) · history is published only after the same candidate write as game and notebook | 歩み・回想を本体・帳面と同時保存し確定後だけ公開 | 旧shop-app.mjsの切出しVMにsessionActiveなし。v69/game.js:22184–22202は履歴を含めてcommit。 | A · [s4-app.test.mjs](../tests/s4-app.test.mjs)。操作中の実IndexedDB書込みを観測し、ゲーム・帳面・歩みを同じ確定境界で比較。 | 旧VMの失敗を解消。Chromium 5/5、Linux WebKit通過 |
| 101 | [save-menu-ui.test.mjs](../tests/save-menu-ui.test.mjs) · save menu distinguishes a validated record, no record, storage failure and preview | 保存済み・未保存・保存不能・試遊を誤認させない | 旧設定分岐のVMにdebugSkipJobなし。v69のsettingsはデバッグ用。保存失敗はsaveFailureとrecoveryに分離。 | A · [save-menu-ui.test.mjs](../tests/save-menu-ui.test.mjs)。現行のタイトル、正式ゲーム、試遊、保存障害の画面を比較。 | 旧VMの失敗を解消。Chromium 5/5、Linux WebKit通過 |
| 102 | [save-menu-ui.test.mjs](../tests/save-menu-ui.test.mjs) · export and reset are separate, while actionable transition stays outside archived options | 書出とリセットの誤操作を防ぎ、対象者のみ移行・元記録保護へ誘導 | 旧設定分岐のVMにdebugSkipJobなし。v69はpaintEntry、startNewとprotectedRecordExportsに分割。 | A · [save-menu-ui.test.mjs](../tests/save-menu-ui.test.mjs)。書き出しと新規開始の分離。 | 旧VMの失敗を解消。Chromium 5/5、Linux WebKit通過 |
| 105 | [shop-dialogue-s2.test.mjs](../tests/shop-dialogue-s2.test.mjs) · install publishes S2 only after save, leaves old policy and recovery on failure | 旧保存の店舗会話v2移行を一度だけ確定し、書込失敗時に従来進行を保持 | 旧installSessionからstartNewまでをVMで切り出し、shop-app.mjs:1637のimport.metaで構文エラー。現行game.js:25701は保存を待ってから採用 | B · [market-rules-browser.test.mjs](../tests/market-rules-browser.test.mjs)。既存の会話方針・履歴を容量拒否中に維持し、保存成功後に一度だけ移行。 | 旧VMは失敗を維持。現行の確定境界はChromium 5/5 |

第3-Aでは正式保存後の公開と回復を `v69-save-distill-browser.test.mjs`、`v69-notice-save-overlap.test.mjs`、`v69-formal-storage-browser.test.mjs` などが検証する。第3-Bでは倉庫への復元とビン詰め、Cでは納品・帳面・担当者の保存確定、Dでは通知の既読や地図経由の納品と再読み込み、32年間の正式保存原文・乱数一致を検証する。今回のファイルは、タイトルの破損セーブ選択、旧キーごとの取り出し、起動移行の候補境界、世代交代に続く競合と障害の組合せを補う。

### 当初62件

| 段階 | 監査No. | 件数 |
| --- | --- | ---: |
| 第3-A | 19、20、21、76、98 | 5 |
| 第3-B | 1–6、48–52、69–71、75、77、99、100、109、110 | 20 |
| 第3-C | 25、26、31、43、44、107 | 6 |
| 第3-D | 37、46、47 | 3 |
| 第3-E | 個別表の28件 | 28 |
| 合計 | | 62 |

## 保存の互換性と保証判断

| 形式・保存領域 | 保持 | 書き出し | 現行への直接読込み |
| --- | --- | --- | --- |
| 現行v9エンベロープ（作品の版はv69） | `sukimastock.ambertime:<正規化したパス>` のIndexedDB、`records` の `sukimastock.local-ambertime.main.v69` と `@revision` | 検証済みの現行記録を既存の書き出し導線で取得 | タイトルの「続きから」。正式保存は原文検証後、改訂番号を伴うトランザクションで確定 |
| 対応済みv8エンベロープ | 同一保存領域の候補、既存の移行用原文。Stagingの旧正式キー `sukimastock.local-ambertime.main.v1` は主キーがないときの候補 | 対応するJSONを既存導線で取得 | 対応済みのエンベロープ・内部操作を検証して読込み。配信済み14件を現行リプレイと照合 |
| 現行名前空間の `placement-trial.v1`、`wholesale.v20` | `sukimastock.local-ambertime.*` の保護対象。Stagingの旧localStorageから同一領域へ取込み | 検査で保護済みの記録を原文で書き出す | 旧キーを保持するだけでは現行の正式スロットへ採用されない。JSON読込み可否は記録の内容に従う |
| 旧Web版の同名キー | `sukimastock.ambertime.*`。旧Web版の単一枠は `sukimastock.ambertime.main.v1` | Stagingに残る旧Web版書き出し入口の既存機能 | 旧キーから現行スロットへの自動変換は対象外 |
| v2〜v7、破損記録 | 現行スロットに存在する原文は失敗・確認取り消し時に保持 | 既存の復旧導線による原文取得 | 現行入口の対応バージョン外 |
| 独立HTML・試作・Lab | 各作品のオリジン・保存仕様に従う | 既存機能がある場合はその導線を使用 | 開発資料には個別の互換根拠が必要。新規保証は作者判断 |
| 非公開v8 | 当該原文は未提供 | 提供元の書き出し | 下記の個別検査は未確認 |

旧Web版の書き出し入口の追加と公開ビルドの分離は、コミット `ec9453f2` と `9aac3018` が根拠。現行の書き込み・読込み・旧localStorageの対象は [正式ストレージ](../v69/formal-storage.mjs)、形式判定とJSONの読込みは [v69本編](../v69/game.js) の `readableSessionVersion`、`inspectStartRecord`、`importRecord` を参照。v69の検査だけで過去の試作版まで保証を広げる根拠は得られない。過去20状態、配信済みv8の14例、100年プレイの操作記録、現行の移行経路を継続して保護することを保証範囲案とする。

非公開見本の検査名は [provided private v8 can be replaced and cold continued in isolated test storage](../tests/single-slot-start.test.mjs)。実物が提供された場合は次を検査専用の作業環境で実行する。

```sh
AMBER_PRIVATE_START_SAVE=/absolute/authorized-private-v8.json \
  node --test --test-name-pattern='provided private v8' works/ambertime/tests/single-slot-start.test.mjs
```

公開可能な正式操作だけで生成した約900 KBのv8を使う同ファイルの兄弟ケースは、旧回想と3バックアップの存在下で保存枠を置換し、冷復元まで照合する。非公開原文特有の操作・回想構成は別途確認が必要。公開判定の通常CIには公開・再現可能な検査を採用し、非公開原文は作者が当該記録の保証を必要とする場合に隔離環境で実行する案とする。既存の条件付きスキップを維持する。

実機は検査専用のオリジンと新しいSafariプロファイルを使用する。二つのタブには同じ検査用オリジンを開き、公開見本から作った記録で正式保存、再読込み、競合、継承、回想を確認する。本来のプレイ用オリジンや保存データはこの確認に使わない。

## 第4段階のCI候補

| 実行区分 | 検査 | 重要度・入力 | 実行条件 |
| --- | --- | --- | --- |
| 通常PR | `formal-idb-storage.test.mjs`、`formal-idb-commit-boundary.test.mjs`、`distill-cut-main-integration.test.mjs` の38モデル・20原文・20独立復元、`v69-formal-storage-browser.test.mjs` | P1。リポジトリ内の固定証拠、同梱の正式ストレージ | NodeとChromium。正式ストレージの独立検査はローカルの空きポートを自動使用 |
| 通常PR | `v69-save-distill-browser.test.mjs` のたる詰め容量不足、`v69-handover-resilience.test.mjs` の正常系 | P1。正式モデル生成の在庫・原酒、配信済みv8 `national-handover` | Chromium。対象名を指定して独立実行。配信パスへのローカルルーティング |
| 保存・モデル関連PR | `entry-diagnostic-apply.test.mjs`、`v69-save-distill-browser.test.mjs`、`v69-save-shadow-browser.test.mjs`、`v69-notice-save-overlap.test.mjs`、`v69-handover-resilience.test.mjs` | P1。配信済みv8と正式操作から作成した一時セーブ | Chromium。容量不足・中断・読戻し・候補適用・別タブ・観測。ケース内だけページで保存領域を共有 |
| 保存・モデル関連PR | `s3-app.test.mjs`、`h1-b2-app.test.mjs`、`save-menu-ui.test.mjs`、`s2-app.test.mjs`、`s4-app.test.mjs`、`market-rules-browser.test.mjs` | P1。破損・旧エンベロープ、配信済みv8、旧キーの取り出し用に作る一時データ | 改訂した検査名で絞り込み可能。全回帰では同じファイル内の旧検査も実行 |
| 保存・モデル関連PR、公開候補 | `v69-playtest2-long-compat.test.mjs`、`generation-history.test.mjs`、`v69-succession-narrative.test.mjs` | P1。配信済みv8 14件、100年操作、世代の記録 | Node。長期ケースは独立ジョブ候補 |
| 公開候補 | #1074〜#1079の回帰群、`notice-traffic-preservation.test.mjs` の32年比較、現行v69の保存・復元WebKit確認 | P1。通常運用の保存・資産と演出の分離 | Node・Chromium・Linux WebKit。実機Safariと分けて記録 |

```sh
# リポジトリのルートから。NodeとPlaywright Coreのテスト専用インストールを使用
export AMBER_BROWSER_MODULE=/absolute/playwright-core/index.mjs
export AMBER_BROWSER_EXECUTABLE=/absolute/chromium
node --test --test-concurrency=1 works/ambertime/tests/{formal-idb-storage,formal-idb-commit-boundary,distill-cut-main-integration,v69-formal-storage-browser}.test.mjs
node --test --test-concurrency=1 works/ambertime/tests/{entry-diagnostic-apply,v69-save-distill-browser,v69-save-shadow-browser,v69-notice-save-overlap,v69-handover-resilience}.test.mjs
node --test --test-concurrency=1 works/ambertime/tests/{v69-playtest2-long-compat,notice-traffic-preservation}.test.mjs
env -u AMBER_BROWSER_EXECUTABLE AMBER_HANDOVER_ENGINE=webkit \
  node --test works/ambertime/tests/v69-handover-resilience.test.mjs
```

履歴互換の検査に必要な過去のGitオブジェクトをチェックアウト環境から取得できるようにする。ブラウザケースは独立したコンテキストと一時保存領域を使う。No.44のレンダラー終了、WebKitのたる詳細スイッチとNo.47は既知の変動として、エラーと初回成績を保存する。原因未特定の条件について必須チェックに採用する判断は、第4段階で同じ並列条件を計測してから行う。

## 世代交代の正常系と障害順

[新規検査](../tests/v69-handover-resilience.test.mjs) は配信済みv8 `national-handover` を通常の「続きから」で開き、最後のたる詰めを終えた初代の回想を実際に送り、最後の「次の代へ」で確定する。起動に必要な互換処理と世代通知を終えた時点を交代前の比較基準とする。

| 項目 | 正常な交代前 | 正常な交代後 |
| --- | --- | --- |
| seed・時計・経営用乱数 | 3・360か月・3832413906 | 同値 |
| 世代・改訂・操作数 | 1・6・493 | 2・7・494 |
| 正式原文 | 284,987バイト、SHA-256 `838c9aff036c8b4f014c9b033f353f663842e1c4240a00e03f93da4b3268ba60` | 229,319バイト、SHA-256 `1f54ef09d1439942de1deb7260b35bbb4ad69cd60a5c256b1d01ac08ba52c39e` |
| 継承 | £892.64、32 Lの樽1つ、商品2種6本／3本、近所3店、地域契約2件 | 基準と一致。担当者は雇用前で、解放状態・委任記録は維持 |
| 帳面・歩み・回想 | 初代の経営記録 | 操作の末尾に `generation-handover` が1件。初代の歩み・6場面の回想・記念額を冷復元後も再表示 |

v9の町の投影は、保存時に圧縮識別子を持つ。正式原文・改訂は別トランザクションから取得し、画面のゲーム状態とは、保存原文の町の圧縮識別子を確認したうえで比較する。実際の正式読込みを経た冷復元では町の投影を含む全ゲーム状態を比較する。

単独の容量不足は通知確定候補（G1）と世代交代候補（G2）の正式 `records` 主キーへの `put` で注入する。G3/G4は二つのページで同じ原文・改訂を確認し、一方が交代を先に確定した後、他方の古い候補が改訂番号の照合で拒否されるところを観測する。G4ではAの容量不足後、最新の交代前チェックポイントをBで開く。補足の隔離診断では、A・Bが容量不足の前から同じ改訂6を読み、Aの容量不足、Bの改訂7確定、Aの復旧ボタンでの改訂競合の順でも同じ保護を確認した。G5は競合拒否の後、正式な復旧画面から勝った改訂を読み、その後の本物の書込みで容量不足を注入する。競合した古い候補は主キーの書込みには到達しない。各系統は、復旧または冷復元後に回想と記念額を開き直してからゲーム内時計を再開し、確定した交代数と原文・改訂を照合する（G6〜G8）。

雇用済みの両担当者の継承は [staff-unlocks-economy.test.mjs](../tests/staff-unlocks-economy.test.mjs) と [staff.test.mjs](../tests/staff.test.mjs) の既存モデル検査が、遊休給料・重複雇用費用・レシピの継続を含めて保護する。恒久ブラウザ見本は雇用前。隔離診断では正式な雇用操作で二人を雇った見本でも、容量不足→複数タブ競合→冷復元を実行し、両担当者の雇用が保たれることを確認した。

容量不足は検査用DOMExceptionを正式なIndexedDB操作へ注入する。複数タブは同一オリジンの一つのコンテキストを使う。競合検査は別タブの通知を受け取れない状況を作り、正式ストレージの改訂比較を通す。試験用領域だけを使用する。

## 検査の妥当性

隔離コピーの診断では次の差し替えを行い、通常のコミット候補からは除外した。

| 意図した不整合 | 検出箇所 |
| --- | --- |
| 完了世代を二重登録 | 歩みの保存検証が候補を拒否し、正常な世代交代を要求する検査が失敗 |
| 共有IndexedDBの改訂比較を取り除く | 正常系は通過。古い世代の書込みを拒否する検査が失敗 |
| 継承時に資金を£1変更 | 正式保存後の継承資産比較が失敗 |
| 読込み時に経過時間をゼロへ変更（No.86） | 冷復元後の時計比較が失敗 |
| 操作候補の経過時間を200から400へ変更（No.29） | 正式候補の時計比較が失敗 |
| 移行連続候補の帳面入力を正式確定前の表示状態へ変更（No.78） | 候補生成時の入力検証が失敗 |
| 帳面の更新に連動する歩み・回想を保存前に公開（No.97） | IndexedDBの確定前に取得した歩みの比較が失敗 |

検査の失敗記録は通常系の失敗件数に含めない。変更前後で本編、モデル、保存見本・操作記録を含む対象4,538ファイルのSHA-256一覧は一致した。一覧自体のSHA-256は `6e4500f4b6b82b9c888f84c2c9ec6e31d527cf065718af8366a93a3193f6b4ca`。

## 集計の読み方

第3-Eの28件は、現行用の移植24件、旧形式専用の現行化2件、現行検査の拡張による保護2件。旧VM入口で失敗するNo.15・105は、既存の登録と失敗結果を残した。現行側では、No.15のバー解放とNo.105の会話方針採用が、容量拒否後に公開されず、正常復帰後に一度だけ保存されることを同じ検査で補強した。

| 当初62件の状態 | 件数 | 今後の扱い |
| --- | ---: | --- |
| 第3-A〜Dと今回の現行v69移植 | 58 | 現行の必須回帰候補 |
| 既存の現行検査を拡張して保護 | 2 | 現行を保護。旧VMの2失敗は第5段階の管理判断 |
| 旧形式専用として保護 | 2 | Stagingの旧Web版からの取り出しを保護 |
| 既存検査のみで代替 | 0 | |
| 移植も代替も未解決 | 0 | |
| 合計 | 62 | |

当初62件のうち、実行上の旧VM依存が残るのはNo.15・105の2件。両方の保護目的は上記の現行検査で確認する。互換性の正式保証範囲と非公開見本のリリース判定への採否は作者判断。今回の分類とは独立した旧研究・旧表示などの残存失敗は第5段階で扱う。

## 実行環境と再現条件

Node.js 24.24.0、Playwright Core 1.62.1、Chromium 131.0.6778.0、Linux WebKit WPE 26.5。Chromium全回帰は変更前と変更後の独立した作業ツリーで、ブラウザ2、通常Node 4、Git参照を含む検査1の各並列枠を使用した。外側の監視上限は通常300秒、100年互換性・旧パートナー検査720秒。WebKitはヘッドレスWPEを使用し、未導入のGTK向け事前検査を省略した。実機iPhoneとは区別する。

| 検査群 | Chromiumでの個別反復 | 連続実行・WebKit |
| --- | --- | --- |
| No.79〜96 | 全18件を5回、各回全件通過 | タイトル・正式保存を含む連続21/21、約77秒。WPE 18/18、約148秒 |
| No.27〜30・101〜102 | 6件を各5回、全件通過 | H1の既存3件を含む9/9、約170秒。WPE 6/6 |
| No.78、97 | 各5回、全件通過 | 既存15件を含む連続17/17、約175秒。WPE 2/2 |
| No.15・105の現行境界 | 1検査内の両条件が5/5 | Chromium |
| 世代交代 | 正常、G1、G2、容量不足→競合、競合→容量不足 | Chromium連続5/5、約234秒。WPE連続5/5、約256秒 |
| 既存の蒸留・たる詰め中の障害 | 全回帰に含む | WPE 6/6、約47秒 |

WebKitの旧Web版の初回実行は、操作を溜めたまま旧版の時計が進んで原文比較が失敗した。旧画面の通常操作で保存済みの停止状態を確認してから比較するよう修正し、対象3件、全18件とも通った。診断・開発途中・通常の初回回帰の結果はそれぞれ保持する。

前回記録は412ファイルで2,516成功・124失敗・1スキップ。今回の変更前初回は同じSHAで2,515成功・125失敗・1スキップ、未判定0、16分51秒。増分のNo.98は `#open-ledger` の待機中にChromiumレンダラーが終了した。同名ケースは候補で通過したが、改修成果には数えない。

変更後初回には、既存の「actual monthly, fill and placement failures retain the last committed state」で `clock.pauseAt: Cannot fast-forward to the past` が出た。既存の仮想時計ハーネスは、時計の設定から1秒後の固定時刻を停止先に指定する。変更前の同じテストで設定後に1.25秒の遅延を入れると、保存経路に達する前に同じエラーが再現した。通常の単独実行では変更前・変更後とも通過した。初回の失敗は集計に維持し、このタイミング条件とNo.98のレンダラー終了を第4段階の調査項目とする。

候補の長期互換性2件は約323秒、既存32年間比較は約114秒、正式モデル・保存原文・独立復元を含む `distill-cut-main-integration.test.mjs` 10件は約61秒。毎PRの短時間ジョブでは正式モデル・原文・独立復元の名前を指定できる。検査と無関係な時計失敗が出た場合も、自動再試行で初回結果を置き換える運用は採用しない。

| 全回帰の初回 | ファイル | 成功 | 失敗 | スキップ | 未判定 | 実測 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 変更前 `5826e63d` | 412 | 2,515 | 125 | 1 | 0 | 16分51秒 |
| 変更後の検査コード `047fcfbf` | 413 | 2,546 | 99 | 1 | 0 | 15分55秒 |

26件の既存失敗を現行化で解消し、新設5件は初回全回帰でも通過した。検査名で突合すると、変動は変更前だけ失敗したNo.98と変更後だけ失敗した既存の仮想時計ケース。差分に起因する新規失敗は0件。単独確認は初回集計に反映していない。既知のNo.44とNo.47はChromiumの初回で通過。既存WebKitのたる詳細スイッチ及びNo.47のWebKit同時実行条件は今回の対象外。

世代交代の5ケースは個別検査各7/7。全回帰の同5ケースは116秒。現行の正式ストレージ2件、本番用入口のブラウザ検査、38正式モデルの固定保護、20保存原文、20独立復元、配信v8 14件、100年互換性、32年間の比較を再確認した。本編の新規不具合は今回の検査範囲で確認されなかった。
