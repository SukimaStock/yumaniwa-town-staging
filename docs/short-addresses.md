# 08-21　正式住所

印刷とコピーは TownRoutes.publicPlay / publicPlace の本番URL。staging の確認には同じ末尾を staging のルートにつける。本番昇格前は新しい印刷先は未公開。作品ID・セーブ・訪問履歴、紹介ページ、ホーム画面の既存起動URLを変えない。

work-routes.js の book と各ディレクトリの index.html で一つの入口を構成する。新規登録時は既存名の再利用を避け、tests/test-short-addresses.cjs の台帳も更新する。公開中で住所のない作品の従来の ?work= 形式は維持する。英語・流入パラメータは来訪中のみ保持する。

GitHub Pages が末尾スラッシュを補った後、静的入口から既存の起動処理へ引き渡す。読み込み中には内部のクエリが一時的に見えることがある。表示後は replaceState で短い住所に統一する。外部2件は固定の itch.io 作品ページへ移動し、クエリは引き渡さない。店の移転時にも公開済みの番地は維持する。

町内の13作品は /oden /ambertime /dotweather /bytheway /pumpoko /orbit /calendar /coffee /masala /steamclock /dive /cola /yumado。町外は /muso /giant。駅前は /。地区と施設は /tomogushi /leisure /yumado-street /onsen /recreation /kanko /patavision。

町内で起動した作品を再読み込みすると、末尾スラッシュ補完時に history.state が消えるブラウザがある。pagehide 時に同じタブの sessionStorage に作品ID・帰還地点・パス・時刻を一時退避し、同じ住所への再読み込み時のみ60秒以内のものを使用する。新規リンクは復元対象外。保存を拒否した場合は通常の直行動作に戻る。
