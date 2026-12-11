# AmberTime回帰検査の運用

[AmberTime QA](../../../.github/workflows/ambertime-qa.yml) は、[検査一覧](../tests/ci/manifest.json)のケースをNodeテストランナーで実行する。ファイルと完全一致する検査名を指定し、期待した結果を各1件照合する。フォント復帰の子ケースも個別に必須。検査名が実行されない、結果が重複、スキップ、TODO、子プロセスの失敗、タイムアウトの場合は失敗する。過去の非公開v8見本は、通常の必須検査に含めず、既存の全回帰では条件付きスキップを維持する。

| Tier | 累計ファイル数 | 累計必須件数 | 差分件数 | 使いどころ |
| --- | ---: | ---: | ---: | --- |
| 1 | 22 | 46 | 46 | 作品のフォント・画像・明示的に範囲を限定できる資料変更。基本操作、資産、保存・復旧、画面の配信を確認。 |
| 2 | 39 | 179 | 133 | 本編・保存・モデル・テスト、共有依存、判定不能なパス。容量不足、競合、20状態、v8、100年、世代継承を追加。 |
| 3 | 57 | 314 | 135 | 公開候補。味わいの地図、地図と販売網、会話と返事、32年比較とLinux WebKitを追加。 |

件数にはMisakiの親検査と4つの障害注入の子検査を含む。Tier 2・3は下位Tierを含む。複数Tierで同じファイル・ブラウザを使う場合は一つの子プロセスにまとめる。エンジンごとの再確認は別に数える。正確な名前、目的、既存の見本、エンジン、基準所要秒数は一覧を参照。秒数は過去の検査実測を入力にした目安。実測は各回の結果JSONとActions Summaryに残る。

## 通常のPR

1. AmberTimeの変更を含むPRをStagingのmainに向けて作成する。
2. `AmberTime QA result` のSummaryに表示されたPR head SHA、選択Tier、件数を確認する。
3. 失敗時は初回の結果を保存し、ファイル名とケース名で手元でも再現する。時計やブラウザの初期化と、実際のゲームのアサーションを区別する。自動再試行は設定していない。
4. マージ前に既存のChange OSチェックとAmberTimeの検査結果を確認する。開発中に基準branchが進んだ場合は、検査済みの差分とマージ候補のtreeを照合し、必要なら統合後のSHAを再検査する。

PRイベントは全PRに軽い判定を行う。AmberTimeと独立した別作品内だけの変更は「対象外」と表示し、依存導入やブラウザ検査を省く。旧版依存と正式モデル保護で参照する `works/ambertime-flavor-lab-v02` の `model.mjs` と `bridge.mjs` はTier 2に含む。改名は削除側と追加側の両方を判定し、作品外の共有・ルート・依存パスはTier 2へ倒す。比較対象SHAや差分を取得できない場合はジョブを失敗させる。古いPRヘッドの実行は更新で取り消せる。

現行Rulesetの必須チェックは `plan-risk-gate`、`trusted-mechanical-evidence`。 `AmberTime QA result` を将来追加する場合は、対象外判定の挙動を確認したうえで同じRulesetにチェック名を登録する。戻すときは追加したチェック名を削除する。この設定は作者判断。現在はAmberTime固有の失敗による技術的なマージ停止を設定していない。

## ローカル

Node.js 24.24.0、Playwright Core 1.62.1を使用する。公開候補を調べる場合はChromiumとWebKitの両方をインストールする。Git履歴上の正式モデルや原文を読む検査があるため、対照コミットを含むcheckoutを使う。各検査のサーバーやルートはハーネスが起動し、閉じる。公開見本・生成見本は検査内の分離したストレージを使う。

```sh
runtime="$(mktemp -d)"
npm install --prefix "$runtime" --no-save --ignore-scripts playwright-core@1.62.1
export AMBER_BROWSER_MODULE="$runtime/node_modules/playwright-core/index.mjs"
node "$runtime/node_modules/playwright-core/cli.js" install chromium webkit
node works/ambertime/tests/ci/run.mjs list 3
node works/ambertime/tests/ci/run.mjs run 1 --sha "$(git rev-parse HEAD)" --out "$runtime/results"
# 保存・モデルは run 2、公開候補は run 3
```

Linuxのパッケージ不足はPlaywrightの案内に従って環境側で用意する。既存のChromiumを使用する場合は `AMBER_BROWSER_EXECUTABLE` に絶対パスを指定できる。Nodeは最大4、Chromiumは最大2、WebKitは1プロセス。Chromium終了後にWebKitを開始する。通常結果はJSON、失敗時は対象子プロセスのJSONLも保存する。GitHubの成果物は7日保持し、認証情報や個人の保存データを検査へ渡さない。

仮想時計の月次検査は、指定時刻を固定して停止を確定してから通常の時計動作に戻す。1.25秒の遅延を入れた診断では従来の失敗を再現し、修正版は実月次の判定まで通過した。Chromium No.44・98の過去のレンダラー終了は直列・2並列の比較で再現せず、原因は未特定。Linux WebKitのたる詳細は2並列で描画判定の失敗を再現したため直列化した。No.47は比較実行で通過したが、過去の時間切れは原因未特定。

初回のGitHub Tier 3はChromium 151の担当者提案で、画面内に収まるかの判定が1件失敗した。ブラウザの寸法が変わってからゲームがその寸法を適用するまでの遅延を隔離環境で再現した。担当者検査の待機に既存のシーン寸法を加え、寸法、スクロール領域、操作欄、肖像の判定条件は維持した。[初回実行](https://github.com/SukimaStock/yumaniwa-town-staging/actions/runs/48725984815)

次のGitHub実行で、百貨店取引と後日の返信の準備操作が時間切れになった。隔離したChromium・WebKitで、販売室のボタンへのタッチ開始・終了が届いてもクリックが発火しない条件を再現した。負荷をかけたChromiumでは、画面に「保存済み」が残っていても次の保存が進行中で、既存の入力制御によりクリックが止まる条件も確認した。両検査では検査用レスポンスで入力可能状態を読み取り、画面と保存が準備できた同じブラウザタスクで実際の販売室ボタンを一度起動する。ゲームと描画の両方で販売室になってから操作を進める。納品、売り切り、保存障害、帳面及び返信の判定は維持する。地図の実タッチ・操作領域の検査は別の必須ケースで実行する。[時間切れを記録した実行](https://github.com/SukimaStock/yumaniwa-town-staging/actions/runs/48728422196)

## 公開候補

Stagingのmain上で **Actions → AmberTime QA → Run workflow** を選択し、対象mainの完全なSHAを `sha` に入れる。実行時のref、checkout、指定SHAが一致して初めてTier 3を開始する。マージ前は同一リポジトリの `ambertime/release-candidate/*` ブランチからPRを開いて、head SHAのTier 3を実行できる。Release Validatorは公開構成を別に検査する。Tier 3の結果に加え、実際の公開候補のtreeまたはSHA、旧形式の保証範囲、iPhone Safari実機確認を照合する。

Linux WebKitはiPhone実機とは別。既存の検査専用オリジンとSafariプロファイルを使い、レバー、味わいの地図、たる、販売、担当者、地図、通知、フォント、バックグラウンド復帰と正式保存を実機で確認する。[保存・実機検査の分離](qa-save-compatibility-2026-12-11.md)

## 検査の更新

検査の既存入口を維持し、検査一覧に目的、Tier、ファイル名、完全一致のケース名、使用エンジン、見本、基準秒数を記録する。削除・移動・名前変更時は対応する保護目的と実行結果をPRで確認する。旧VMや研究の検査は全回帰に残す。残存失敗、代替済みの保存判定、公開前に追加確認したい境界は個別表を参照。[残存99件の分類](qa-ci-backlog.md)

既存の `pull_request_target` とTrusted Staticは従来のbase主体の確認を続ける。AmberTime QAは候補コードを `pull_request` の読み取り専用ジョブで実行し、checkout認証を永続化しない。成果物は診断・記録専用で、既存の信頼済みゲートや配信処理へ渡さない。
