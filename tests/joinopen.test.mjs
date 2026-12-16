// 線の無い所でくっついた小さい区画のまとめ（edgefill.js の joinOpen）の確かめ
import assert from 'node:assert/strict';
import { joinOpen } from '../js/edgefill.js';

const sq = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const room = { i: 1, poly: sq(0, 0, 6, 5), area: 30, peri: 22, cx: 3, cy: 2.5, edgeFill: { from: [1], add: 0.5, a0: 29.5 } };
const small = { i: 2, poly: sq(6, 0, 8, 3), area: 6, peri: 10, cx: 7, cy: 1.5 };
const walls = [[0, 0, 8, 0], [8, 0, 8, 3], [8, 3, 6, 3], [6, 3, 6, 5], [6, 5, 0, 5], [0, 5, 0, 0]];

// 間の線が 1m だけ（残り 2m は線が無い）→ まとめる
let r = joinOpen({ faces: [room, small], segs: [...walls, [6, 2, 6, 3]] });
assert.equal(r.merged.length, 1, 'まとめる');
const f = r.faces.find(x => x.i === r.merged[0].i);
assert.ok(Math.abs(f.area - 36) < 0.5, '広さ ' + f.area);
assert.deepEqual(r.split[f.i].faces.map(x => x.i), [1, 2]);

// 間に線が通っている → まとめない
r = joinOpen({ faces: [room, small], segs: [...walls, [6, 0, 6, 3]] });
assert.equal(r.merged.length, 0, '線があればまとめない');

// 名前のある区画・器具のある区画はまとめない
assert.equal(joinOpen({ faces: [room, { ...small, name: '倉庫' }], segs: walls }).merged.length, 0, '名前');
assert.equal(joinOpen({ faces: [room, small], segs: walls, fixtures: [{ b: [6.5, 0.5, 7, 1], t: 'toilet' }] }).merged.length, 0, '器具');
console.log('joinopen ok');
// 足し込みで広がっていない部屋には、まとめない（もとから接していた区画は今まで通り）
assert.equal(joinOpen({ faces: [{ ...room, edgeFill: undefined }, small], segs: [...walls, [6, 2, 6, 3]] }).merged.length, 0, '広がっていない部屋');
console.log('joinopen ok 2');
