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
/* 机と机の間の寸法（1,800 が3つ、机を挟んで1本の線の上に並ぶ）。端は机で、壁ではない */
test('机の間に並んだ寸法線を見分ける。1つだけの物・数字と合わない物は使わない', () => {
  const W = [[0, 0, 8, 0], [0, -0.12, 8, -0.12], [0, 9, 8, 9], [0, 9.12, 8, 9.12]];
  const D = [[4, 0.6, 4, 2.4], [4, 3.4, 4, 5.2], [4, 6.2, 4, 8]], T = D.map(s => ({ t: '1,800', x: 3.9, y: (s[1] + s[3]) / 2 }));
  const faces = D.flatMap((s, k) => [{ i: k * 2, area: 7.2, poly: [[0, s[1]], [4, s[1]], [4, s[3]], [0, s[3]]] }, { i: k * 2 + 1, area: 7.2, poly: [[4, s[1]], [8, s[1]], [8, s[3]], [4, s[3]]] }]);
  assert.deepEqual(innerDimSegs(W.concat(D), T, faces), [4, 5, 6]);
  assert.deepEqual(innerDimSegs(W.concat(D.slice(0, 1)), T.slice(0, 1), faces), []);
  assert.deepEqual(innerDimSegs(W.concat(D), T.map(t => ({ ...t, t: '1,500' })), faces), []);
});
test('all：両側の区画が同じでも、寸法線と分かった線は全部返す（家具の下の床をたどる時）', () => {
  const segs = [[0, 0, 6, 0], [6, 0, 6, 4], [6, 4, 0, 4], [0, 4, 0, 0], [-0.15, -0.15, 6.15, -0.15], [6.15, -0.15, 6.15, 4.15], [6.15, 4.15, -0.15, 4.15], [-0.15, 4.15, -0.15, -0.15], [0, 2, 6, 2]], one = [{ i: 1, area: 24, poly: [[0, 0], [6, 0], [6, 4], [0, 4]] }], T = [{ t: '6,000', x: 3, y: 2.05 }];
  assert.deepEqual(innerDimSegs(segs, T, one), []); assert.deepEqual(innerDimSegs(segs, T, one, { all: true }), [8]);
  assert.deepEqual(innerDimSegs(segs, [{ t: '5,000', x: 3, y: 2.05 }], one, { all: true }), []);
});
test('外壁と寸法線の間の細い帯（0.4㎡ から）も外す。数字が乗っている線が寸法線で、その横の壁の線は寸法線と見ない', () => {
  /* 壁（y=0 と -0.15）の 35cm 下に寸法線。数字は寸法線の上。両端は引き出し線で閉じている */
  const segs = [[0, 0, 2.5, 0], [0, -0.15, 2.5, -0.15], [0, 0, 0, 4], [2.5, 0, 2.5, 4], [0, 4, 2.5, 4], [0, -0.5, 2.5, -0.5], [0, -0.15, 0, -0.6], [2.5, -0.15, 2.5, -0.6]];
  const faces = [{ i: 1, name: '', area: 10, poly: [[0, 0], [2.5, 0], [2.5, 4], [0, 4]] }, { i: 2, name: '', area: 0.875, poly: [[0, -0.5], [2.5, -0.5], [2.5, -0.15], [0, -0.15]] }], t = [{ t: '2500', x: 1.25, y: -0.45 }];
  assert.deepEqual(dimOutFaces({ faces, segs, texts: t }), [2]); assert.deepEqual(dimOutFaces({ faces, segs, texts: [] }), []);
});
