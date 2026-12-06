# 観光協会のPlausible接続

旧版と同じsite tracker・イベント名を維持する。Productionの正確なhost/pathだけでSDKを読み込み、Staging・localhost・他ページでは読み込まず送信しない。SDKの自動pageviewを使用する。

| 計測 | 意味 |
| --- | --- |
| pageview | 観光協会への訪問。SDK標準計測 |
| Tourist Desk Touch | 部屋の有効な小物タップまたは電話ドラッグ。1ページにつき1回 |
| Tourist Desk to Town | 駅前広場へ戻る操作、6地区への移動、11作品の紹介ページへのリンククリック。到着完了とは別 |

ピンチ・空白のタップ・描画フレームでは送信しない。画面遷移を待機させず、計測失敗でも部屋は動く。旧来の町トップ・2作品へのルートの識別は互換性のため残す。外部Goalの変更・Productionの実送信とdashboard受信は未確認。
