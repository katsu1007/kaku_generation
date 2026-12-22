import test from 'node:test'; import assert from 'node:assert/strict';
import { dimSegs, dimOutFaces } from '../js/dimline.js';
/* 建物（壁は2本線・厚み 12cm）の下に寸法線（y=-1.5、両端に引き出し線、まん中に「6,000」）。
 * 外壁と寸法線の間の帯（区画 2）は外す。建物の中の部屋（区画 1）は外さない */
const wall = [[0, 0, 6, 0], [0, 0.12, 6, 0.12], [0, 0, 0, 4], [6, 0, 6, 4], [0, 4, 6, 4]];
const dim = [[0, -1.5, 6, -1.5], [0, -1.6, 0, 0], [6, -1.6, 6, 0]];
const texts = [{ t: '6,000', x: 3, y: -1.4 }];
const room = { i: 1, area: 23.3, poly: [[0, 0.12], [6, 0.12], [6, 4], [0, 4]] };
const strip = { i: 2, area: 9, poly: [[0, -1.5], [6, -1.5], [6, 0], [0, 0]] };
test('寸法線を見分ける', () => {
  const segs = wall.concat(dim); assert.deepEqual(dimSegs(segs, texts), [5]);
});
test('数字が長さと違う線は寸法線と見ない', () => {
  assert.deepEqual(dimSegs(wall.concat(dim), [{ t: '4,500', x: 3, y: -1.4 }]), []);
});
test('壁の2本線は寸法線と見ない', () => {
  assert.deepEqual(dimSegs(wall.concat([[0, -0.3, 6, -0.3]]).concat(dim.slice(1)), [{ t: '6,000', x: 3, y: 0.06 }]), []);
});
test('寸法線でふたをされた帯だけ外す', () => {
  assert.deepEqual(dimOutFaces({ faces: [room, strip], segs: wall.concat(dim), texts }), [2]);
});
test('寸法線の向こうに区画があれば外さない', () => {
  const below = { i: 3, area: 12, poly: [[0, -3.5], [6, -3.5], [6, -1.5], [0, -1.5]] };
  assert.deepEqual(dimOutFaces({ faces: [room, strip, below], segs: wall.concat(dim), texts }), []);
});
import { innerDimSegs } from '../js/dimline.js';
/* 部屋（壁は2本線）の中を、内のり寸法の線（y=2、数字「6,000」が線の上）が通り、区画が上下に割れている。その線だけ返す */
test('部屋の中の寸法線を見分ける', () => {
  const W = [[0, 0, 6, 0], [0, -0.12, 6, -0.12], [0, 4, 6, 4], [0, 4.12, 6, 4.12], [0, 0, 0, 4], [-0.12, 0, -0.12, 4], [6, 0, 6, 4], [6.12, 0, 6.12, 4]];
  const segs = W.concat([[0, 2, 6, 2]]);
  const faces = [{ i: 1, area: 12, poly: [[0, 0], [6, 0], [6, 2], [0, 2]] }, { i: 2, area: 12, poly: [[0, 2], [6, 2], [6, 4], [0, 4]] }];
  assert.deepEqual(innerDimSegs(segs, [{ t: '6,000', x: 3, y: 2.05 }], faces), [8]);
  assert.deepEqual(innerDimSegs(segs, [{ t: '5,000', x: 3, y: 2.05 }], faces), []);
  assert.deepEqual(innerDimSegs(segs, [{ t: '6,000', x: 3, y: 2.05 }], [{ i: 1, area: 24, poly: [[0, 0], [6, 0], [6, 4], [0, 4]] }]), []);
});
