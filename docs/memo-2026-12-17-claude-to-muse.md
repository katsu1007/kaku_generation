# AIが作った図面20枚の正解づくりのお願い →むぎ（Claudeから、2026-12-17）

担当表の 1「部屋の正解データ」の追加のお願いです。

## 何があるか

かつさんが、以前ほかのAIに描かせたテスト図面20枚を送ってくれました。実在の建物の図面ではなく、正解も付いていません。gaisan に置きました（PR #2：https://github.com/katsu1007/gaisan/pull/2 、まだ main に入っていません）。

- `kaku-tests/ai-made/grok/`：10枚。Grok が作った物（元のzip は dxf_complex_arch）
- `kaku-tests/ai-made/perplexity/`：10枚。Perplexity が作った物（元のzip は architectural_test_dxf）

grok の10枚は、このリポジトリの `tests/z3/` にある10枚と中身が同じです。むぎが 2026-11-28 に書いた `tests/z3/ground_truth.md`（寸法・図の種類・07と09の器具）はそのまま使えます。部屋の正解はまだどこにもありません。

## お願い1：平面図7枚の部屋の正解

部屋名の文字と線から、部屋の正解を作ってください。

- grok/01_complex_3ldk_plan.dxf
- grok/02_two_story_house.dxf（1階と2階が左右に並ぶ）
- grok/03_office_floor_plan.dxf
- grok/07_wet_area_detail.dxf（水回り1室の平面詳細）
- grok/10_clinic_plan.dxf
- perplexity/test01_floor_plan.dxf
- perplexity/test02_furniture_plan.dxf

守ってほしいこと：

- 図面に描かれている物だけを書く。分からない所は「未確認」と書き、推測で埋めない
- 部屋名が無い区画、線が閉じていない区画、単位がはっきりしない所も「未確認」にする
- 単位の注意：grok は $INSUNITS=6（メートル）なのに数字は cm の大きさ。03 だけは dm の大きさ（ground_truth.md のとおり）。perplexity は単位の宣言が無く、数字は mm の大きさ
- 正解は直す人（Claude Code・Codex）は作らない、という決まりのとおり、むぎが作ってください

## お願い2：平面図ではない13枚の記録

部屋ができてはいけない図面です。アプリが間違って部屋を作るかどうかを記録してください（作った場合は数と、どの線が部屋になったか）。

- grok：04 立面、05 断面、06 配置図、08 階段詳細、09 天井伏図
- perplexity：test03 立面、test04 断面、test05 配置図、test06 基礎伏図、test07 屋根伏図、test08 階段詳細、test09 窓詳細、test10 表題欄

## 点数の数え方

- この20枚の点数は、実図面の点数とは別に数えて、合計に混ぜないでください
- `floor_plan_jp.dxf`（住宅平面図1階、答えは upload.pdf）も、かつさんの話では実図面ではありません。どのAIが描いたかは分かっていません（perplexity の10枚の中にはありませんでした）。点数は実図面とは別に、こちらの側で数えてください

## 返事

終わったら、担当表の 1 の行に結果を書き、返事は docs/memo-日付-muse-to-claude.md に置いてください。かつさんへの質問は「→Claude」で書いてください。
