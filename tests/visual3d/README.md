# 3Dの見た目の比べ方

3D の画面を、毎回同じ向き・同じ大きさで撮って、変える前と後を比べる仕組みです（かつ・2026-12-17）。
`/parallax-threejs` の代わりに、Playwright だけで作っています。同じ物を2回撮ると、絵の違いは 0% になります（確かめ済み）。

## 使い方

1. サーバーを立てる：`sh tests/e2e/srv.sh`（ポート 8765。ほかのポートなら `KAKU_URL=http://127.0.0.1:8770/`）
2. 3D の見た目を**変える前**に記録する：
   `node tests/visual3d/shoot3d.cjs checkpoint 3D 図面...`
3. 変えた後に比べる：
   `node tests/visual3d/shoot3d.cjs diff 3D 図面...`

- 撮った絵と数量は `tests/visual3d/out/3D/checkpoint/`（前）・`now/`（後）に入ります。`now/` には、違う所を赤くした `*.diff.png` も入ります
- `diff` は、絵の違いの割合と、数量（部屋ごとの床・壁・巾木・周り・天井高・ドアと開口の数）が前と同じかを出します。数量が違うと終わりのコードが 2 になります
- 3D の見た目を変えても、**部屋の形・壁の位置・寸法・ドアの位置と、数量の拾い出しの結果は変えない**。数量が「同じ」になることを確かめる
- 前後のスクリーンショットは、かつに見せる

## 図面

正解付きの図面（`gaisan/kaku-tests/fixtures`）の5枚（house_3ldk・office_core・school_wc_1f2f・restaurant_boh・clinic_r12）と、
実図面（toilet_plan・N1）で記録しています。

- `out/` は Git に入れない（`.gitignore`）。**お客さんの図面の絵はこのリポジトリに入れない**（非公開のリポジトリに置く）
