/* 並んだボウルを洗面台1台にまとめる決まり（js/bowltable.js）のテスト。線と箱だけで決まりを確かめる（図面の正解・読み取りの点数ではない） */
import test from 'node:test';
import assert from 'node:assert/strict';
import { mergeBowls, bowlNote } from '../js/bowltable.js';
const bowl = (x, y) => ({ t: 'counter', b: [x - 0.23, y - 0.23, x + 0.23, y + 0.23], src: 'engine' });
const back = [0, 0, 1.6, 0], front = [0, 0.6, 1.6, 0.6], L = [0, 0, 0, 0.6], R = [1.6, 0, 1.6, 0.6];

test('手前と奥のふちがある台のボウル2つは、洗面台1台', () => {
  const r = mergeBowls([{ t: 'toilet', b: [5, 5, 5.4, 5.7] }, bowl(0.45, 0.3), bowl(1.15, 0.3)], [back, front, L, R]);
  assert.equal(r.n, 1); assert.equal(r.fixtures.length, 2); assert.deepEqual(r.fixtures[1].b, [0, 0, 1.6, 0.6]); assert.equal(r.fixtures[1].bowls, 2); assert.equal(bowlNote(r.fixtures), 'ボウル2つの台 1台');
});
test('3つ並んでも1台。縦に並んでも同じ', () => {
  const t = p => [p[1], p[0], p[3], p[2]], F = [bowl(0.3, 0.3), bowl(0.8, 0.3), bowl(1.3, 0.3)], S = [back, front, L, R];
  assert.equal(mergeBowls(F, S).fixtures[0].bowls, 3); assert.equal(mergeBowls(F.map(x => ({ ...x, b: t(x.b) })), S.map(t)).fixtures.length, 1);
});
test('奥の壁だけ（手前のふちが無い）・間に仕切りがある・離れすぎ・台の大きさの物は、まとめない', () => {
  const two = [bowl(0.45, 0.3), bowl(1.15, 0.3)];
  assert.equal(mergeBowls(two, [back, L, R]).n, 0, '奥の壁だけ');
  assert.equal(mergeBowls(two, [back, front, L, R, [0.8, 0, 0.8, 0.6]]).n, 0, '間に仕切り');
  assert.equal(mergeBowls([bowl(0.45, 0.3), bowl(2.5, 0.3)], [[0, 0, 3, 0], [0, 0.6, 3, 0.6]]).n, 0, '1.2m より離れている');
  assert.equal(mergeBowls([{ t: 'counter', b: [0, 0, 0.75, 0.55] }, { t: 'counter', b: [0.8, 0, 1.55, 0.55] }], [back, front]).n, 0, '洗面台そのものが2台');
  assert.equal(mergeBowls([{ ...bowl(0.45, 0.3), t: 'urinal' }, bowl(1.15, 0.3)], [back, front]).n, 0, 'ボウルが1つだけ');
});
