# Yumaniwa Pixel Standard v0.3

制定: 2026-09-25

v0.3（2026-12-15）では通常の散歩画面、登録画像、主人公の描画を分けて整理した。Cleaner の形式と保存仕様は従来通り。

v0.2.1更新: CONTENT_BOUNDSのaspect-safe化、Leisure Center / Onsen検証、WORLD OBJECT正本分離を反映。

湯間庭町の画像アセットを、生成元・端末・保存倍率に左右されず、同じ「町のピクセル密度」で扱うための基準。

この文書は WORLD OBJECT パイプラインの正本とする。

### 何を描き直すか

| 対象 | 先に見るところ |
| --- | --- |
| いつもの散歩画面に出る建物・植木・柵 | [通常表示のドット絵](#通常表示のドット絵) と [建物と入口](TOWN-BUILDING.md) |
| 登録PNGの新規制作・置き換え | 以下の §1〜10 と §16。既存例と移行時の数値は §11〜13 |
| 主人公の歩行・仕草 | [§15 主人公](#15-character-assets) と [散歩と仕草](TOWN-EXPERIENCE.md) |

### 通常表示のドット絵

通常の散歩画面では [town-pixel.js](town-pixel.js) の `decode` が地区別の圧縮データ `atlas` を展開し、地区固有の描き足しを重ねる。湯窓通りの建物は `installYumadoLots`、湯けむり坂の石灯籠は `paintStoneLanterns` を見る。圧縮された元絵、描き足し、登録PNGのどれが画面の対象を描くか、先に確かめる。登録PNGだけを変えても普段の景色に反映されない場合がある。

1. 隣の建物や柵を同じ倍率で並べる。人物との高さ、輪郭の太さ、明るい面と影の向きを比べる。例として `tilePainter` の矩形やドット列は整数の論理座標に描く。色数やキャンバス寸法を別の素材に無条件で移さない。
2. 原寸で扉や足元を読める形にしてから、拡大して輪郭の欠け、点の孤立、透け、タイルの継ぎ目を直す。木や柵の向こうを歩けるなら、人物が隠れる部分と見える部分を往復で確認する。
3. 編集・描画失敗時にも使う素材、残る影、通行判定を区別する。登録PNGを変更するときは従来の規約を適用する。コードで描く部分だけの変更で、同じものを登録PNGや保存配置にもう一つ作る必要はない。

## 1. Core Rule

**1 logical asset pixel = 1 Yumaniwa world pixel.**

町での大きさを決める基準は、PNGファイルの物理ピクセル数ではなく logical canvas である。

例:

```text
Cleaner logical canvas : 32x32
Codea physical PNG     : 96x96
filePixelRatio         : 3
Town logical size      : 32x32 world px
```

96x96のファイルを96x96 world pxとして扱わない。

## 2. Terminology

### Logical Canvas

Cleaner上で編集・確定する町基準のキャンバス。

`logicalCanvasPx` がWORLD OBJECTの実寸の正本。


### Content Bounds

logical canvas内で、その物体が占める**意図した描画エンベロープ**。

`contentBounds = { x, y, w, h }` は左上原点・0-basedで記録する。

これは必ずしも透明画素を除いたtight alpha bboxではない。屋根・軒・床・看板などを含め、町で成立させたい見た目の大きさを表すレイアウト領域である。

同じ `SHOP_S 96x96` でも、店舗ごとの見た目サイズはcontent boundsで変えてよい。Town側の`w/h`を縮めて帳尻を合わせない。

**v0.2.1 rule:** `CONTENT_BOUNDS` は「強制変形先の矩形」ではなく**配置可能なエンベロープ**として扱う。

Cleanerは透明部分を除いたvisible alpha bodyを検出し、元の縦横比を保ったままcontentBounds内へ最大FITする。横方向は中央寄せ、縦方向は`groundAnchorY`へ可能な限り寄せる。

したがって、64x64のsourceを54x28のboundsへ**54x28に直接変形してはならない**。

実際に比率維持で配置された範囲は監査用に:

```text
contentFitMode
contentFitBounds
```

として記録する。

### Ground Anchor

`groundAnchorY` はlogical canvas上の床基準となる最終ピクセル行（0-based）。

96x96のSHOP_Sで最下段を床基準とする場合:

```text
groundAnchorY = 95
```

店舗の屋根高や透明余白が違っても、床基準とlogical canvasを分離して管理する。

### Physical File

Codea等が実際に保存したPNGファイルの寸法。

Retina / device scale により logical canvas の2倍・3倍で保存されることがある。

### File Pixel Ratio

```text
filePixelRatioX = physical width  / logical width
filePixelRatioY = physical height / logical height
```

X/Yが同じ整数倍率なら device-scale file として扱える。

### Town Canonical Asset

Townが直接使用するアセット。

原則として **logical 1x PNG** を採用する。

```text
32x32 logical
96x96 physical delivery / 3x
        ↓ verified normalization
32x32 Town canonical PNG
```

## 3. Cleaner Contract

WORLD OBJECTでは以下を必須とする。

- source import は CLEAN BLOCK 1 から始め、早期に情報を潰さない
- TARGET確定後に TOWN CANVAS を構築する
- TOWN CANVASは exact final logical canvas とする
- 編集単位は1 logical px
- SAVE FINAL OBJECTでPNGとobject JSONを同時に出す
- physical PNGの実寸を保存後に検査する
- `logicalCanvasPx`
- `fileCanvasPx`
- `filePixelRatio`
- `physicalFileVerified`
- `physicalFileStatus`
- `exportContract`
- `contentBounds`（必要な場合）
- `groundAnchorY`
- `contentMode`
- `contentFitMode`（CONTENT_BOUNDS時）
- `contentFitBounds`（CONTENT_BOUNDS時の実配置範囲）

をMETAに記録する。

現在の契約名:

```text
yumaniwa-logical-canvas-physical-file/0.1
```

## 4. TARGET Selection

TARGETは**元画像の縦横比・画像サイズ・見た目の形だけでは決めない**。

**町の中で、その物体が何world pxの大きさで存在すべきか**を基準に選ぶ。

立て看板では、縦長形状だけを見て PROP_T 32x56 を選ぶと町で大きすぎた。
PROP_M 32x32 に変更すると、町で自然な実寸になった。

したがって:

> TARGET = Town size class

であり、

> TARGET != source image shape class

である。

## 5. TARGET Presets

Cleaner CANONICAL v0.2.1時点:

| Target | Logical Canvas | 用途 |
|---|---:|---|
| CHARA | 16x24 | Cleanerの人物候補枠。現行主人公には §15 を使う |
| PROP_S | 24x24 | 小型小物 |
| PROP_M | 32x32 | 標準小物 |
| PROP_W | 48x40 | 横広小物 |
| PROP_T | 32x56 | 細身の縦物 |
| PROP_L | 56x56 | 大型小物 |
| FACILITY_S | 64x64 | 小型施設・情報物 |
| FACILITY_M | 96x96 | 中型施設・情報物 |
| FACILITY_L | 128x128 | 大型施設・建物 |
| SHOP_S | 96x96 | 小型店舗候補 |
| SHOP_L | 128x128 | 大型店舗候補 |

Presetは固定的な物体分類ではない。実際のTown scaleを優先する。

`FACILITY_L` は駅舎の検証開始に合わせて追加した128x128の大型施設クラス。既存の `SHOP_L` と寸法は同じだが、TARGET名を物体の役割と矛盾させないため分離する。

## 6. Manual TARGET Lock

自動推薦は初期値にすぎない。

ユーザーがTARGETを手動変更した場合、その判断を現在のWORLD OBJECTについて優先する。

画像再読み込みや再解析によって自動推薦へ勝手に戻してはならない。

新しいWORLD METAを貼り付けたときのみ、TARGET LOCKをリセットしてよい。

## 7. Content Modes

WORLD OBJECTのcontent layoutは、目的を混同しないため次の3モードを区別する。

### DIRECT_CANONICAL

logical canvasそのものが完成形。

```text
64x64 logical canvas
    ↓
64x64 canonical layout
```

追加のcontentBounds変形を行わない。元のキャンバス内にすでに正しい余白と実体比率がある場合はこちらを使う。

### CONTENT_BOUNDS

logical canvas内に配置エンベロープを指定する。

Cleaner CANONICAL v0.2.1以降は:

1. sourceのvisible alpha bodyを検出
2. aspect ratioを維持
3. contentBounds内へcontain
4. 横中央へ配置
5. groundAnchorYへ可能な限り寄せる
6. logical nearestで確定

とする。

`contentBounds` 自体は「意図した配置エンベロープ」、`contentFitBounds` は「実際に本体が収まった範囲」である。

### LEGACY_RENDER_BAKE

Townで過去に承認された縮小表示をcanonicalization段階へ一度だけ移すための移行モード。

```text
96x96 source canonical
    ↓ LEGACY_RENDER_BAKE
96x96 logical canvas
  └─ approved smaller visual envelope
    ↓
Town draw 96x96 world px (1:1)
```

`LEGACY_RENDER_BAKE` はdevice-scaleのlossless collapseとは別物であり、非可逆の見た目正規化として明示的に記録する。

移行中の既存アセットに限りruntime canonicalization bridgeを許可したが、persistent canonical PNGへ置換後はbridgeを撤去する。

焼き鳥屋・路地裏マサラではこの移行を完了済みで、現在は保存済み96x96 canonicalをTownがそのまま1:1描画する。

Cleaner v0.2系ではWORLD OBJECTの最終ラスタライズを `EXPLICIT_LOGICAL_NEAREST` に統一する。`pixelSafe: true` は、logical nearest確定に加えてphysical PNGのinteger uniform scale検証もPASSした場合のみ記録する。

## 8. Physical Delivery → Town Canonical Normalization

physical PNGをlogical 1xへ正規化してよい条件:

1. METAでlogical sizeとphysical sizeが明示されている
2. X/YのfilePixelRatioが同一
3. filePixelRatioが整数
4. physical PNGが各 N x N ブロックで完全同一ピクセル
5. logicalへ縮約後、nearest-neighborでN倍すると元画像とpixel-for-pixelで一致する

この条件を満たす場合のみ:

```text
LOSSLESS_INTEGER_DEVICE_SCALE_COLLAPSE
```

としてTown canonical 1xへ変換できる。

条件を満たさない場合、**推測で縮小しない**。原因を確認する。

## 9. WORLD OBJECT Identity and Placement

Asset identity と placement は分離する。

```text
WORLD OBJECT
  objectId
  category
  type
  canonical src
  finalization metadata

PLACEMENT
  id
  objectId
  x / y
  w / h
  footY
  collision
  interaction
  tap
```

`placementSnapshot` は受け渡し・監査用であり、live placementの正本ではない。

保存配置の正本はsceneごとに分ける。既存のおばけの例外を含む [保存元の対応](tools/SCENE-DATA-CONTRACT.md#sourceとbefore) に従う。

- 駅前広場: `data/station-plaza.js`
- その他のTown scene: `data/town-maps.js`

`data/world-objects.js` はasset identity / canonical src / finalization metadataの正本であり、配置座標の正本にはしない。

runtime fixへ同じ配置や同じasset差し替えを二重登録しない。

反映前には必ずmainの最新値を取得する。

## 10. Placement Preservation Rule

アセットのlogical sizeを変更するときは、見た目だけでなく既存ゲームロジックを保つ。

原則:

- `footY` を維持
- 必要に応じてcenterを維持
- collisionの**absolute world rectangle**を維持
- interactionの**absolute world rectangle**を維持
- tapの**absolute world rectangle**を維持

relative値は新しいw/hに合わせて再計算してよい。

## 11. Validated References

2026-09-25 時点の実地検証済みReference:

| Object | Type | Target | Logical |
|---|---|---|---:|
| planter_01 | greenery / planter | PROP_M | 32x32 |
| post_box_01 | street_furniture / post_box | PROP_M | 32x32 |
| standing_sign_01 | sign / standing_sign | PROP_M | 32x32 |
| street_lamp_01 | light / street_lamp | PROP_T | 32x56 |
| bench_wood_01 | furniture / bench | PROP_L | 56x56 |
| tourist_map_01 | sign / tourist_map | FACILITY_S | 64x64 |
| notice_board_01 | sign / notice_board | FACILITY_M | 96x96 |
| station_building_01 | facility / station_building | FACILITY_L | 128x128 |
| yakitori_shop_01 | shop / yakitori_shop | SHOP_S | 96x96 |
| craft_cola_shop_01 | shop / craft_cola_shop | SHOP_S | 96x96 |
| kissaten_shop_01 | shop / kissaten_shop | SHOP_S | 96x96 |
| curry_shop_01 | shop / curry_shop | SHOP_S | 96x96 |
| leisure_counter_01 | facility / information_counter | FACILITY_M | 96x96 |
| leisure_pickup_shelf_01 | facility / pickup_shelf | FACILITY_M | 96x96 |
| leisure_exhibit_steamclock_01 | exhibit / steamclock_exhibit | PROP_L | 56x56 |
| leisure_exhibit_dotweather_01 | exhibit / dotweather_exhibit | PROP_L | 56x56 |
| leisure_exhibit_coffeefactory_01 | exhibit / coffee_factory_exhibit | FACILITY_S | 64x64 |
| leisure_exhibit_diorama_calendar_01 | exhibit / diorama_calendar_exhibit | PROP_L | 56x56 |
| leisure_catalog_terminal_01 | facility / catalog_terminal | PROP_L | 56x56 |
| onsen_no_entry_barrier_01 | sign / road_closure_barrier | FACILITY_S | 64x64 |

温泉バリアはlogical 64x64に対しphysical deliveryが192x192の3xファイルである。physical file sizeをTown scaleとして解釈しないことを再確認したReferenceでもある。

これは「物体タイプ→絶対サイズ」の表ではない。

**Town scaleを判断するReference集**として使う。

## 12. Station Plaza Status

以下の §12〜13 は v0.2.1 時点の登録画像の検証記録。現在の配置や数は、対象コミットの台帳と地区データで確認する。

当時の駅前広場の有効PROPは13インスタンス。

WORLD OBJECT化済み: **13 / 13**

WORLD OBJECT種類: **8**

内訳:

- bench x2
- street lamp x4
- planter x2
- tourist map x1
- notice board x1
- post box x1
- standing sign x1
- station building x1

有効・未WORLD OBJECT化: **なし**

無効・未対応:

- `station_direction_sign_candidate`

駅舎で `FACILITY_L 128x128` も実地検証済みとなり、小物から大型施設まで同じ logical pixel rule で扱えることを確認した。

### Leisure Center / Onsen validation

湯窓レジャーセンターでは家具3系統と作品展示4種を同じWORLD OBJECT規約で配置し、asset identityとlive placementを分離した。

温泉坂では `onsen_no_entry_barrier_01` をWORLD OBJECT化し、横長物体の検証から `CONTENT_BOUNDS` の非等方スケール問題を発見した。Cleaner CANONICAL v0.2.1でaspect-preserving fitへ修正した。

この検証により:

- 正方形logical canvas内の横長物体
- 1x physical canonical
- 3x physical delivery
- DIRECT_CANONICAL
- CONTENT_BOUNDS
- WORLD OBJECT src resolution

を同じStandard上で扱えることを確認した。

## 13. Current Migration State

v0.2.1 時点の移行内訳を以下に残す。

WORLD OBJECT registryへ正式登録済み:

- 駅前広場の当時のWORLD OBJECT
- 灯串横丁4店舗
- 湯窓レジャーセンター7種
- onsen_no_entry_barrier_01

Town canonical 1x化済み:

- notice_board_01
- post_box_01
- standing_sign_01
- station_building_01
- yakitori_shop_01
- craft_cola_shop_01
- kissaten_shop_01
- curry_shop_01

logical sizeは正しいが、repo内ファイルが旧3x physicalのままのもの:

- bench_wood_01
- street_lamp_01
- planter_01
- tourist_map_01

これらは表示上は成立しているため、急いで書き換えない。

移行する場合は本Standardのlossless normalization条件を満たすことを確認し、一つずつ行う。

焼き鳥屋 `yakitori_shop_01` で、Map Factory → Cleaner → WORLD OBJECT → Town の店舗パイプラインを初めて実地検証した。続いて `craft_cola_shop_01`、`kissaten_shop_01`、`curry_shop_01` も96x96 canonicalとして灯串横丁へ配置した。v0.2では4店舗を正式に `SHOP_S 96x96` とし、Cleaner CANONICAL v0.2.1はMETAの `target.profile` を優先する。旧Cleanerで記録された `FACILITY_M` は96x96寸法が同じだった時代の履歴としてのみ残す。焼き鳥屋は `contentBounds {x:7,y:14,w:82,h:82}`、路地裏マサラは `{x:6,y:12,w:84,h:84}` を採用し、旧Town縮小表示の見た目をlogical canvas内へ移した。焼き鳥屋と路地裏マサラは、Cleaner出力の288x288 physical PNGについて全96x96論理セルの3x3ブロック一致を確認し、lossless 3→1 collapseした96x96 persistent canonicalへ置換済み。両店舗ともruntime canonicalizationは不要となり、灯串横丁の4店舗はすべてTown側で96x96 logical canvasを1:1描画する。純喫茶とクラフトコーラはfull 96x96 envelopeのまま。4店舗は横一列の配置・collision・trigger・作品起動までStagingで実地確認済み。live placementは `data/town-maps.js` を正本とし、runtime fixで店舗位置を二重管理しない。

## 14. Display Layer

`imageSmoothingEnabled = false` と pixelated表示を維持する。

Pixel Snapはカメラ/CSS/端末物理ピクセル間の揺れを減らすための表示レイヤーであり、**高解像度ソースをTown logical assetへ変換する代替ではない**。

表示スナップとアセット正規化は別問題として扱う。

## 15. Character Assets

### 主人公の基準（Motion 02）

[main.js](main.js) が移動距離を数え、[town-pixel.js](town-pixel.js) の `townMotionCells` が歩行と一部の仕草の原画を持つ。現在の主人公を直すときはこの組を見本にする。NPCの寸法やすべての仕草の枚数まで固定しない。

| 対象 | 現行の基準 | 確認方法 |
| --- | --- | --- |
| 大きさと位置 | 原画は32×32。16×16の人物枠の下辺中央が基準点。歩行の当たりは `getPlayerHitbox` の10×6 | 基準点を揃えて各コマを重ね、接地側の靴、影、扉の前の位置を確認。透明余白まで当たりに含めない |
| 歩行 | 4方向、各4コマで一巡。歩き出しは `walkPhase` の0。実際に24px進むたびに次のコマへ | 右足と左足を交互に出し、腕は反対側の脚と連動。正面・背面で鞄や肩紐を左右反転させない。停止、壁、方向転換、再出発も見る |
| 立ち姿と補助画像 | `townWalkingCell` が使えないときは `playerSprites` へ戻る。`walkFrame` は従来の2状態 | `walkFrame` だけを切り替える検査では4コマを確認できない。実際に歩き、停止時の顔と服も見比べる |
| お辞儀・手洗い・風鈴 | `townPauses` で姿勢と向きを選び、`paintActor` が描く | お辞儀は肩と顔を一緒に動かす。手洗いは肘と指先を鉢に合わせる。風鈴は前髪の輪郭と目を保ち、見上げてから目を閉じる |

原画を描き直すときは、髪・顔を機械的に回転して生じる穴、袖と鞄の重なり、靴の描き残しをコマ割りで確認する。歩調を変えるときは絵の差と区別できるよう、まず同じ道・速さ・向きで見比べる。

色の比較では照明前の原画と、`@player` の照明を通した実際の町を分ける。影を二度焼き込まない。朝の顔、夜の輪郭、左右の向き、手荷物があるとき、動きを減らしたときも変更に応じて見る。検査例は [散歩と仕草の索引](TOWN-EXPERIENCE.md#変更した部分の確かめ方) にまとめた。

## 16. Acceptance Checklist

新しいWORLD OBJECTをTownへ入れる前に確認する。

- [ ] objectId / category / type がある
- [ ] sourceはBLOCK 1から開始
- [ ] TARGETはTown scaleで選んだ
- [ ] TOWN CANVASがlogical exact final
- [ ] physical file sizeを検査した
- [ ] integer uniform device scaleか確認した
- [ ] 必要ならlossless normalizationした
- [ ] Town canonical representation size = logical size
- [ ] contentBounds / groundAnchorY が必要ならMETAに明示されている
- [ ] CONTENT_BOUNDS時にsourceのaspect ratioが維持されている
- [ ] contentFitBoundsが意図した位置・サイズになっている
- [ ] Townへの最終描画で 1 logical canonical px = 1 world px
- [ ] sceneの正本（station-plaza.js / town-maps.js）から現在placementを取得した
- [ ] objectIdがworld-objects.jsに正式登録されている
- [ ] runtime fixに同じasset/placementの二重定義がない
- [ ] footYを意図なく変えていない
- [ ] collision / interaction / tapのabsolute geometryを保った
- [ ] Stagingで実寸を目視確認した
- [ ] 「大きい/小さい」をコード側のw/hだけで帳尻合わせしていない

## 17. Anti-Patterns

禁止または避ける:

- physical PNGサイズをそのままTown sizeと解釈する
- METAを無視して「たぶん3倍」と推測する
- source画像の縦横比だけでTARGETを決める
- Cleanerで選んだTARGETを自動推薦が後から上書きする
- Town側だけ縮小してlogical standardのズレを隠す
- contentBoundsをtight alpha bboxと誤解する
- contentBoundsのw/hへsource全体を非等方スケールする
- LEGACY_RENDER_BAKEとLOSSLESS_INTEGER_DEVICE_SCALE_COLLAPSEを同一視する
- placementSnapshotをlive placementの正本として上書きする
- world-objects.jsとruntime fixで同じasset差し替えを二重管理する
- 非整数・非uniformな画像を無検証で縮小する
- 問題を後段の手作業補正で隠す

## 18. Principle

このStandardの目的は、全画像を同じファイルサイズにすることではない。

**「湯間庭町では1ドットが同じ意味を持つ」状態を作ること。**

生成元や端末解像度が違っても、Townへ入った瞬間には同じpixel languageで扱えることを目標とする。
