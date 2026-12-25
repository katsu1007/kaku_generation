// 部屋の境目にならない線（寸法線・家具の島）を形で見分けるテスト。作った線だけ（実図面は使わない）
import assert from 'node:assert/strict';
import { findDims, findIslands } from '../js/reader2/annot.js';

const G = [{ on: true }];
const L = (x0, y0, x1, y1) => [x0, y0, x1, y1, 0];
const rect = (x0, y0, x1, y1) => [L(x0, y0, x1, y0), L(x1, y0, x1, y1), L(x1, y1, x0, y1), L(x0, y1, x0, y0)];
/* 2本線の壁で囲んだ部屋（内のり 0..w × 0..h、厚み t） */
const room = (w, h, t = 0.15) => [...rect(0, 0, w, h), ...rect(-t, -t, w + t, h + t)];

/* 寸法線：両端に斜めの止め */
{
  const segs = [...room(7, 5), L(0, 3.5, 7, 3.5), L(-0.08, 3.42, 0.08, 3.58), L(6.92, 3.42, 7.08, 3.58)];
  const d = findDims(segs, G);
  assert.deepEqual(d.lines, [8]);
  assert.deepEqual(new Set(d.off), new Set([8, 9, 10]));
}
/* 寸法線：矢印と、端を通る補助線 */
{
  const segs = [...room(7, 5), L(0, -1, 7, -1), L(0, -1, 0.15, -0.96), L(0, -1, 0.15, -1.04), L(7, -1, 6.85, -0.96), L(7, -1, 6.85, -1.04), L(0, -0.25, 0, -1.2), L(7, -0.25, 7, -1.2)];
  const d = findDims(segs, G);
  assert.deepEqual(d.lines, [8]);
  assert.ok(d.off.includes(13) && d.off.includes(14), '補助線も外す');
}
/* 寸法線ではない：止めが片方だけ・壁の中の斜線（端に付くだけで、端をまたがない） */
{
  const segs = [...room(7, 5), L(0, 3.5, 7, 3.5), L(-0.08, 3.42, 0.08, 3.58)];
  assert.equal(findDims(segs, G).lines.length, 0);
  const hatch = [...room(7, 5), L(0, 0, -0.15, -0.15), L(7, 0, 7.15, -0.15), L(7, 5, 7.15, 5.15), L(0, 5, -0.15, 5.15)];
  assert.equal(findDims(hatch, G).lines.length, 0, '壁の角の斜線は止めではない');
}
/* 家具の島：机・椅子は外す。部屋の角にぴったり付いた棚（角が壁の線の端と重なる）は外さない */
{
  const segs = [...room(7, 5), ...rect(1, 1, 2.2, 1.7), ...rect(1.4, 0.4, 1.85, 0.85), ...rect(0, 4.6, 1.8, 5)];
  const r = findIslands(segs, G, []);
  assert.equal(r.rects, 2);
  assert.ok(!r.off.some(i => i < 8), '壁の線は外さない');
  assert.ok(!r.off.some(i => i >= 16), '角の棚は残す');
}
/* 壁の線が台の角で切れて描いてある時は、台を外さない（外すと壁の線の端がむき出しになる） */
{
  const segs = [L(0, 0, 2, 0), L(2.6, 0, 5, 0), ...rect(2, 0, 2.6, 0.6)];
  assert.equal(findIslands(segs, G, []).rects, 0);
}
/* 壁から壁まで続く机の列（隣どうしが辺を共有）も外す */
{
  const desks = []; for (let i = 0; i < 7; i++) desks.push(...rect(i, 3, i + 1, 3.7));
  const r = findIslands([...room(7, 5), ...desks], G, []);
  assert.equal(r.rects, 7);
}
/* 外さない：2本線の壁で囲まれた小部屋（PS）、中に小さい部屋の名前がある四角、細い四角（壁を四角で描いた物）、大きい四角 */
{
  const ps = [...rect(0, 0, 0.6, 0.6), ...rect(-0.12, -0.12, 0.72, 0.72)];
  assert.equal(findIslands(ps, G, []).rects, 0, 'PS');
  assert.equal(findIslands(rect(0, 0, 1.2, 1.5), G, [{ t: 'PS', x: 0.6, y: 0.7 }]).rects, 0, '名前のある小部屋');
  assert.equal(findIslands(rect(0, 0, 1.2, 1.5), G, [{ t: '事務室', x: 0.6, y: 0.7 }]).rects, 1, '部屋名が机の上にあっても家具');
  assert.equal(findIslands(rect(0, 0, 0.15, 2.5), G, []).rects, 0, '壁の四角');
  assert.equal(findIslands(rect(0, 0, 3, 2), G, []).rects, 0, '6㎡は部屋かもしれない');
}
/* 並んだ椅子（同じ長さの辺が 15cm おき）は壁の2本線と見ない */
{
  const chairs = []; for (let k = 0; k < 4; k++) chairs.push(...rect(k * 0.6, 0, k * 0.6 + 0.45, 0.45));
  const r = findIslands([...chairs, L(-0.2, 0.55, 2.6, 0.55)], G, []);
  assert.equal(r.rects, 4);
}
/* 使わないまとまりの線は見ない */
{
  const r = findIslands(rect(1, 1, 2.2, 1.7), [{ on: false }], []);
  assert.equal(r.rects, 0);
}
console.log('annot ok');
