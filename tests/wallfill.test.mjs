// 壁の内側を、机・椅子の線を越えて1つの部屋の床にする（wallfill）の形の確かめ
import assert from 'node:assert/strict';
import { wallFill, wallSegs } from '../js/wallfill.js';

const sq = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const box = (x0, y0, x1, y1) => [[x0, y0, x1, y0], [x1, y0, x1, y1], [x1, y1, x0, y1], [x0, y1, x0, y0]];
// 0〜14m × 0〜10m の部屋。壁は 15cm の2本線
const walls = [...box(0, 0, 14, 10), ...box(-0.15, -0.15, 14.15, 10.15)];
// 机の島（3〜7m × 3〜7m）に 2m 四方の区画が4つ。島の上（3〜7m × 7〜10m）は通路で、どの区画にも入っていない
const cells = [[3, 3], [5, 3], [3, 5], [5, 5]].map(([x, y], k) => ({ i: 10 + k, poly: sq(x, y, x + 2, y + 2), area: 4, peri: 8 }));
const desks = cells.flatMap(c => box(c.poly[0][0], c.poly[0][1], c.poly[2][0], c.poly[2][1]));
// W：部屋から島と通路を抜いた形（凹の形）
const W = { i: 1, name: '事務所', poly: [[0, 0], [14, 0], [14, 10], [7, 10], [7, 3], [3, 3], [3, 10], [0, 10]], area: 112, peri: 48 };

assert.equal(wallSegs(walls).size, 8, '15cm の2本線は壁');
assert.equal(wallSegs(desks).size, 0, '机の線（となりと重なる・離れていない）は壁ではない');

const r = wallFill({ faces: [W, ...cells], segs: [...walls, ...desks] });
assert.equal(r.merged.length, 1, '机の島の区画と通路を事務所にまとめる');
assert.equal(r.faces.length, 1);
assert.equal(r.faces[0].name, '事務所');
assert.ok(r.faces[0].area > 139 && r.faces[0].area < 142, '壁の内側が全部床（約 140㎡）: ' + r.faces[0].area);
assert.deepEqual(r.split[r.faces[0].i].faces.map(f => f.i).sort((a, b) => a - b), [1, 10, 11, 12, 13], '元の区画は split に覚える');

// 100㎡ 未満の区画（更衣室など）はしない
const small = { ...W, poly: [[0, 0], [10, 0], [10, 10], [7, 10], [7, 3], [3, 3], [3, 10], [0, 10]], area: 72 };
assert.equal(wallFill({ faces: [small, ...cells], segs: [...box(0, 0, 10, 10), ...box(-0.15, -0.15, 10.15, 10.15), ...desks] }).merged.length, 0, '100㎡ 未満の区画はまとめない');

// 名前のある区画は残す（まとめられる区画が 4 つ未満になるので、何もしない）
const named = cells.map((c, k) => k === 0 ? { ...c, name: '倉庫' } : c);
const r2 = wallFill({ faces: [W, ...named], segs: [...walls, ...desks] });
assert.equal(r2.merged.length, 0, '名前のある区画があり、まとめられる区画が足りなければ何もしない');

// 島と W の間が壁（2本線）なら越えない
const wall2 = [...box(3, 3, 7, 10), ...box(2.85, 2.85, 7.15, 10)];
const r3 = wallFill({ faces: [W, ...cells], segs: [...walls, ...desks, ...wall2] });
assert.equal(r3.merged.length, 0, '壁で仕切られた所はまとめない');

// 幅 90cm 未満の通り道（扉の開口）は越えない：W と島の間を壁でふさぎ、60cm の開口だけ残す
const wall3 = [[3, 3, 3, 10], [2.85, 2.85, 2.85, 10], [3, 3, 4.7, 3], [5.3, 3, 7, 3], [2.85, 2.85, 4.7, 2.85], [5.3, 2.85, 7.15, 2.85], [7, 3, 7, 10], [7.15, 2.85, 7.15, 10]];
const r4 = wallFill({ faces: [W, ...cells], segs: [...walls, ...desks, ...wall3] });
assert.equal(r4.merged.length, 0, '60cm の開口からは広げない');

// 柱の角：部屋の隅に柱（50cm 角・2本線）があっても、柱のまわりの角は斜めに欠けない（床は 140 − 柱 0.25㎡ ほど）
const col = [...box(0, 9.5, 0.5, 10), ...box(0, 9.35, 0.65, 10)];
const Wc = { ...W, poly: [[0, 0], [14, 0], [14, 10], [7, 10], [7, 3], [3, 3], [3, 8.5], [1.5, 8.5], [1.5, 10], [0, 10]].filter((p, k) => k !== 9).concat([[0, 8.5]]) };
const rc = wallFill({ faces: [Wc, ...cells], segs: [...walls, ...desks, ...col] });
assert.equal(rc.merged.length, 1);
assert.ok(rc.faces[0].area > 139.45, '柱の角が欠けない: ' + rc.faces[0].area);

// 窓ぎわの棚（奥行 50cm・手前が2本線）の下も床にする
const shelf = [...box(9, 9.5, 13, 10), [9, 9.35, 13, 9.35]];
const Ws = { ...W, poly: [[0, 0], [14, 0], [14, 10], [13.5, 10], [13.5, 8.5], [8.5, 8.5], [8.5, 10], [7, 10], [7, 3], [3, 3], [3, 10], [0, 10]] };
const rs = wallFill({ faces: [Ws, ...cells], segs: [...walls, ...desks, ...shelf], furn: [{ b: [9, 9.5, 13, 10], closed: true, n: 5 }] });
assert.equal(rs.merged.length, 1);
assert.ok(rs.faces[0].area > 139.5, '棚の下も床: ' + rs.faces[0].area);

console.log('wallfill ok');
