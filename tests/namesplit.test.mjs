// 部屋名が2つ以上ある区画を、扉の無い開口で区切る（namesplit）の動きの確かめ（形の決まりだけ。読み取りの点数ではない）
import assert from 'node:assert/strict';
import { splitByNames, rezoneCut } from '../js/namesplit.js';

const area = P => Math.abs(P.reduce((s, a, i) => { const b = P[(i + 1) % P.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0) / 2);

// L字の区画：下の広い所（x 0〜4・y 0〜3）と、上へ延びる通路（x 0〜1.2・y 3〜8）。通路の入口 y=3 は扉の無い開口
const poly = [[0, 0], [4, 0], [4, 3], [1.2, 3], [1.2, 8], [0, 8]];
// 壁の線：開口をはさんで y=3 の線が両側にある（右は x 1.2〜4、左は壁の厚みの向こう x −2〜−0.1）
const wall = [[1.2, 3, 4, 3], [-2, 3, -0.1, 3], [0, 0, 4, 0], [4, 0, 4, 3], [1.2, 3, 1.2, 8], [0, 0, 0, 8], [-0.1, 0, -0.1, 8]];
const texts = [{ t: 'ホール', x: 2.5, y: 1.5 }, { t: '廊下', x: 0.6, y: 6 }];
const F = { i: 4, no: 2, name: 'ホール・廊下', area: area(poly), peri: 22, poly };
const r = splitByNames({ faces: [F], open: { 4: [{ ty: 'd', len: 0.8, a: [2, 0], b: [2.8, 0], n: [0, -1] }] }, segs: wall, texts });
assert.ok(r.cut[4], '名前が2つあって、開口の両側に壁の線がある区画は分ける');
const [A, B] = r.cut[4].into.map(i => r.faces.find(f => f.i === i));
const hall = [A, B].find(f => f.name === 'ホール'), corr = [A, B].find(f => f.name === '廊下');
assert.ok(hall && corr, '分けた区画にはそれぞれの名前');
assert.ok(Math.abs(hall.area - 12) < 1e-6 && Math.abs(corr.area - 6) < 1e-6, `ホール 12㎡・廊下 6㎡: ${hall.area} ${corr.area}`);
assert.ok(!r.faces.some(f => f.i === 4), '元の区画は残さない');
assert.ok(r.open[hall.i].some(o => o.ty === 'd'), '元の扉は近い方の区画へ');
assert.ok(r.open[hall.i].some(o => o.cut && o.ty === 'g' && Math.abs(o.len - 1.2) < 1e-6) && r.open[corr.i].some(o => o.cut), '区切った所は両方の扉の無い開口');
assert.deepEqual(rezoneCut([{ name: '廊下', faces: [4, 7] }], r.cut, r.faces)[0].faces, [corr.i, 7], 'ゾーンは同じ名前の区画へ付け替える');

// 開口の向こう側に壁の線が無い（通路が広がっているだけ）時は分けない
const r2 = splitByNames({ faces: [F], segs: wall.filter((s, k) => k !== 1), texts });
assert.equal(Object.keys(r2.cut).length, 0, '壁の線が開口の片側にしか無い時は分けない');

// 同じ名前が両方に入る時・名前が1つの時は分けない
assert.equal(Object.keys(splitByNames({ faces: [{ ...F, name: '廊下・ホール' }], segs: wall, texts: [{ t: '廊下', x: 2.5, y: 1.5 }, { t: '廊下', x: 0.6, y: 6 }, { t: 'ホール', x: 3.5, y: 1 }] }).cut).length, 0, '同じ名前が両方に入る時は分けない');
assert.equal(Object.keys(splitByNames({ faces: [{ ...F, name: 'ホール' }], segs: wall, texts }).cut).length, 0, '名前が1つの区画はそのまま');

console.log('namesplit ok');
