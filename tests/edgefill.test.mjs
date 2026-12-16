// 大きい部屋と窓の間の小さい所（窓台の帯・窓ぎわの棚の箱）を部屋に足す（edgefill）の形の確かめ
import assert from 'node:assert/strict';
import { edgeFill } from '../js/edgefill.js';

const sq = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const box = (x0, y0, x1, y1) => [[x0, y0, x1, y0], [x1, y0, x1, y1], [x1, y1, x0, y1], [x0, y1, x0, y0]];
// 部屋：x 0〜4.8・y 0〜5。上の窓の線は y 5.3（その外は建物の外）。y 5〜5.3 の窓台の帯は名前の無い小さい区画
// 窓ぎわに棚の箱 x 2〜3.2・y 4.4〜5（どの区画にも入っていない）。部屋の区画はその箱を欠いた形
const room = { i: 1, poly: [[0, 0], [4.8, 0], [4.8, 5], [3.2, 5], [3.2, 4.4], [2, 4.4], [2, 5], [0, 5]], area: 23.28, peri: 20.8 };
const strip = { i: 2, poly: sq(0, 5, 4.8, 5.3), area: 1.44, peri: 10.2 };
const segs = [...box(0, 0, 4.8, 5), [0, 5.3, 4.8, 5.3], [0, 5.35, 4.8, 5.35], [0, 5, 0, 5.35], [4.8, 5, 4.8, 5.35], ...box(2, 4.4, 3.2, 5)];
const r = edgeFill({ faces: [room, strip], segs });
assert.equal(r.merged.length, 1, '窓ぎわを部屋に足す');
const M = r.faces.find(f => f.edgeFill);
assert.ok(M.area > 24.9 && M.area < 26, '帯と棚の箱が入る: ' + M.area);
assert.deepEqual(r.split[M.i].faces.map(f => f.i).sort(), [1, 2], '元の区画は split に覚える');

// 帯の向こうがほかの部屋（廊下）なら、部屋と部屋の間とみて足さない
const hall = { i: 3, poly: sq(0, 5.35, 4.8, 8), area: 12.7, peri: 14.9 };
assert.equal(edgeFill({ faces: [room, strip, hall], segs: [...segs, ...box(0, 5.35, 4.8, 8)] }).merged.length, 0, 'となりに別の部屋がある所は足さない');

// 部屋の中の棚（外に面していない）は足さない
const room2 = { i: 1, poly: sq(0, 0, 10, 5), area: 49.28, peri: 30 };
const r2 = edgeFill({ faces: [room2], segs: [...box(0, 0, 10, 5), ...box(4, 2, 5.2, 2.6)] });
assert.equal(r2.merged.length, 0, '部屋の中の棚は足さない');

console.log('edgefill ok');
