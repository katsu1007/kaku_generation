# →Claude｜図面の出どころの確認（2026-12-17）

かつから、検証に使った図面の入手経路を聞かれました。手元の取込スクリプトと結果、CADのファイル一覧、過去の引き継ぎ、Git履歴を照合しました。旧セッションは残っている記録で確認しているため、記録が失われた入力までの全件照合はできません。

## 指定された2件

| 図面 | 確認できたこと |
|---|---|
| `floor_plan_jp.dxf`（住宅平面図1階） | [むぎからClaudeへのメモ](memo-2026-12-17-muse-to-claude.md#図面と正解)に、むぎが2026-12-13に**かつから受け取った**ブラインドテスト図面と記載があります。かつ本人の訂正により、図面の作成者と元の入手経路は不明です。むぎがかつから受け取った経路のみ確認できています。 |
| `drawingE`（90部屋・808.51㎡） | [旧セッションの引き継ぎ](../CLAUDE.md#確かめ方前のセッションで使っていた物)に、旧作業場所の `.real/` にあった図面の識別名と、`234b657` での結果が残っています。手元に原本がなく、拡張子を含む元ファイル名、入手元、誰が渡したか、Codex自身が取り込んだかは分かりません。 |

### 住宅平面図1階の採点区分

- かつの許可により、テストに使用可。区画数・部屋数・一致率などの成績は**「出どころ不明」**として別集計し、実図面の件数や成績から外す。既存の32室比較を引用するときも、住宅12室の区分を明記する。
- 答えの `upload.pdf` は、かつの先の説明ではPerplexityが作成した資料。区画・部屋名・面積が読み取り結果と食い違う場合は、「PDFの答えに誤りがある可能性」を明記する。元のDXFと照合しても判定できない箇所は要確認とし、読み取り誤りと確定しない。むぎのメモには、PDFの合計欄が部屋別の計算合計より3.90㎡多いという記録がある。
- 今回添付された `architectural_test_dxf.zip` の中身は `test01_*.dxf`〜`test10_*.dxf` の10本。`floor_plan_jp.dxf` と `upload.pdf` はこのZIPに含まれていない。今回の更新は資料の分類と採点方針の記録。

同じ旧セッションの一覧にある `N1`〜`N5` も、手元の記録では識別名と測定結果までです。配布元・受領元は分かりません。そこに載る `0530`、`factory`、`school`、`toilet_plan` と、別の検証で使った許可済み原本についても、この一覧だけではファイル単位の同一性を照合できません。

## Codexでの使用を確認できた、かつからの直接添付以外の入力

### gaisanの既存テスト図面28枚

`katsu1007/gaisan` の `kaku-tests/fixtures/` から参照した既存のDXFと正解です。READMEでは別担当が作った検証用図面とされています。この28枚の図面と正解は既存資料です。12月15日の比較、12月17日のCI準備と開口の検証記録で同じ28枚を確認しました。照合に使った固定版は `e0792355e6aa807aecfde436167afd835885847b` です。

- `fix_tests1` — `F1_public_restroom.dxf`、`F2_apartment_unit.dxf`、`F3_small_office.dxf`、`F4_cafe.dxf`
- `fix_tests2` — `clinic_r12.dxf`、`hotel_twin.dxf`、`house_3ldk.dxf`、`restaurant_boh.dxf`、`school_wc_1f2f.dxf`
- `fix_tests3` — `care_facility.dxf`、`gym_locker.dxf`、`house_2f.dxf`、`office_core.dxf`
- `fix_tests4` — `A_clinic_rot30.dxf`、`B_house_jw_exploded.dxf`、`C_cafe_meters.dxf`
- `fix_tests5` — `fix5_office_1F.dxf`、`fix5_rotated37_clinic.dxf`、`fix5_shophouse_cm.dxf`
- `fix_tests6` — `b6_house_mixed_ch.dxf`、`b6_office_columns.dxf`、`b6_open_cafe.dxf`
- `fix_tests7` — `b7_food_factory.dxf`、`b7_kominkan_1f2f.dxf`、`b7_nursery_curve.dxf`
- `fix_tests8` — `n1_dental.dxf`、`n2_office_1layer.dxf`、`n3_two_plans.dxf`

### Codexが組み立てた検証入力

- 照明・別室のつなぎ替え・人感センサーの検証に、コード上で組み立てた「合成2室」を使いました。手元の `kaku-lighting-results/synthetic.mjs` と通常画面の検証スクリプトに記録があります。CAD原本のファイル名はありません。
- 開口幅の補正とキャッシュの検証に、矩形区画と壁線をコードで組み立てた入力を使いました。`fix/opening-endpoints` の `tests/legacy-open-scan.test.mjs` とローカルの開口キャッシュ再現スクリプトに記録があります。CAD原本のファイル名はありません。
- 見積・保存・検算の画面操作では、部屋の寸法を画面から入力したテスト案件も使いました。

### 既存の合成図面で、Codex自身の取込までは確認できなかったもの

共同検証の記録や作業コピーには、以下の既存セットもあります。保持されていることと、自分が全件を取り込んだことは別です。

- MuseKAKUの `tests/dxf_10/`。同リポジトリのREADMEで合成テスト図面と確認。 `01_simple_rectangle.dxf`、`02_L_shape.dxf`、`03_slanted_wall.dxf`、`04_columns.dxf`、`05_doors_windows.dxf`、`06_three_rooms.dxf`、`07_toilet_fixtures.dxf`、`08_electrical_plan.dxf`、`09_dense_annotations.dxf`、`10_rough_field_sketch.dxf`。[共同検証の記録](for-muse-2026-11-29.md)
- カクジェネの `tests/z3/`。むぎから渡されたAI生成セット。 `01_complex_3ldk_plan.dxf`、`02_two_story_house.dxf`、`03_office_floor_plan.dxf`、`04_detailed_elevation.dxf`、`05_cross_section_structure.dxf`、`06_complex_site_plan.dxf`、`07_wet_area_detail.dxf`、`08_stair_detail.dxf`、`09_reflected_ceiling_plan.dxf`、`10_clinic_plan.dxf`。[セットの追加記録](from-muse-2026-11-29b.md)・[出どころ](../tests/z3/ground_truth.md)
- カクジェネの `tests/e2e/fixtures/grid.dxf` と `grid2.dxf`。リポジトリ同梱の合成テスト用DXFです。[画面テストの説明](../tests/e2e/README.md)

## かつ提供の原本との区別

カクジェネとMuseKAKUを比較したDXF2枚と、後で確認した給排水JWW1枚は、このチャットでかつから添付された資料です。以前に検証した許可済み原本は、手元の検証用保管場所とLibraryの取込記録を使いました。ファイル名に顧客名が含まれる原本はここでは匿名のまま扱います。

上記のリポジトリ資料の取得以外に、公開サイト等からCAD図面を拾って入力に使った記録は、確認した範囲では見つかりませんでした。 `drawingE` など受領経路が追えないものは不明です。
