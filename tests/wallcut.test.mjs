/* 扉の敷居の所を通って壁の向こうの部屋までつながった区画を、名前ごとに分ける決まり（js/wallcut.js）のテスト。
 * 期待値は四角の寸法から手で書いた（図面の正解・読み取りの点数ではない） */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cutThroughWalls } from '../js/wallcut.js';

const box = (x0, y0, x1, y1) => [[x0, y0, x1, y0], [x1, y0, x1, y1], [x1, y1, x0, y1], [x0, y1, x0, y0]];
const near = (v, t, e, m) => assert.ok(Math.abs(v - t) <= e, `${m}：${v}（${t} ± ${e}）`);
/* 洋室 x 0〜4・y 0〜3。壁（厚み 10cm）をはさんで上に洗面 x 1〜2・y 3.1〜4、玄関 x 2.1〜4・y 3.1〜4。洋室と玄関の間に扉（x 3〜3.8） */
const segs = [...box(-0.15, -0.15, 4.15, 4.15), [0, 0, 4, 0], [0, 0, 0, 3], [4, 0, 4, 3], [0, 3, 3, 3], [3.8, 3, 4, 3], [0, 3.1, 0.9, 3.1], [1, 3.1, 2, 3.1], [2.1, 3.1, 3, 3.1], [3.8, 3.1, 4, 3.1], [3, 3, 3, 3.1], [3.8, 3, 3.8, 3.1],
  [0.9, 3.1, 0.9, 4], [1, 3.1, 1, 4], [2, 3.1, 2, 4], [2.1, 3.1, 2.1, 4], [0, 4, 0.9, 4], [1, 4, 2, 4], [2.1, 4, 4, 4], [4, 3.1, 4, 4], [0, 3.1, 0, 4]];
/* 洗面と洋室が、壁の中を通ってつながった区画（12＋0.9＋壁の中の少し） */
const leak = { i: 5, no: 1, name: '洗面', area: 13, peri: 20, poly: [[0, 0], [4, 0], [4, 3], [2, 3], [2, 4], [1, 4], [1, 3], [0, 3]] };
const T = (a, b) => [{ t: a, x: 2, y: 1.5 }, { t: b, x: 1.5, y: 3.6 }];

test('それぞれに違う部屋の名前があれば、壁の所で2つに分ける。元の区画は cut に残す', () => {
  const open = { 5: [{ ty: 'd', len: 0.8, a: [3, 3], b: [3.8, 3], n: [0, 1] }, { ty: 'g', len: 0.6, a: [1.2, 4], b: [1.8, 4], n: [0, 1] }] };
  const r = cutThroughWalls({ faces: [leak], segs, texts: T('洋室', '洗面'), open }); assert.deepEqual(Object.keys(r.cut), ['5']);
  const [big, sm] = r.cut[5].into.map(i => r.faces.find(f => f.i === i)); assert.equal(r.faces.length, 2);
  assert.equal(big.name, '洋室'); assert.equal(sm.name, '洗面'); near(sm.area, 0.9, 0.12, '洗面'); near(big.area, 12.1, 0.2, '洋室');
  assert.deepEqual(r.open[big.i].map(q => q.ty), ['d']); assert.deepEqual(r.open[sm.i].map(q => q.ty), ['g']); assert.equal(r.open[5], undefined);
  assert.equal(r.cut[5].face.area, 13); assert.equal(r.cut[5].open.length, 2);
});

test('名前が片方にしか無い・同じ名前・壁が無い所は分けない', () => {
  assert.deepEqual(cutThroughWalls({ faces: [leak], segs, texts: T('洋室', '1,200') }).cut, {}, '片方だけ');
  assert.deepEqual(cutThroughWalls({ faces: [leak], segs, texts: T('洋室', '洋室') }).cut, {}, '同じ名前');
  assert.deepEqual(cutThroughWalls({ faces: [leak], segs: [...box(-0.15, -0.15, 4.15, 4.15), ...box(0, 0, 4, 4)], texts: T('洋室', '洗面') }).cut, {}, '間に壁が無い');
  assert.deepEqual(cutThroughWalls({ faces: [leak], segs, texts: T('洋室', '洗面'), off: { 5: true } }).cut, {}, '区画ではない');
});
