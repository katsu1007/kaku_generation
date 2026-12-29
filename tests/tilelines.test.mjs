/* 床タイルの目地の見分け（js/reader2/marks.js の tileLines）の決まりのテスト（図面の正解・読み取りの点数ではない） */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tileLines } from '../js/reader2/marks.js';

/* 3×5m の部屋（壁は 12cm の2本線）に、p 間かくの目地 */
const wall = [[0, 0, 3, 0], [3, 0, 3, 5], [3, 5, 0, 5], [0, 5, 0, 0], [-0.12, -0.12, 3.12, -0.12], [3.12, -0.12, 3.12, 5.12], [3.12, 5.12, -0.12, 5.12], [-0.12, 5.12, -0.12, -0.12]];
const joints = (px, py = px, x0 = 0.3, y0 = 0.4) => { const S = []; for (let x = x0; x < 2.95; x += px) S.push([x, 0, x, 5]); for (let y = y0; y < 4.95; y += py) S.push([0, y, 3, y]); return S; };

test('正方形の目地だけを外す。壁の2本線と、壁から 20cm 以内の線（壁の線かもしれない）は残す', () => {
  const nearWall = s => (s[0] === s[2] ? Math.min(s[0], 3 - s[0]) : Math.min(s[1], 5 - s[1])) <= 0.2;
  for (const p of [0.3, 0.45, 0.6]) { const S = [...wall, ...joints(p, p, 0.31, 0.41)], want = S.map((s, k) => (k >= wall.length && !nearWall(s) ? k : -1)).filter(k => k >= 0), r = tileLines(S);
    assert.deepEqual(r.slice().sort((a, b) => a - b), want, String(p)); }
});

test('家具の所で切れた目地も、つづきとして外す', () => {
  const J = joints(0.6, 0.6, 0.31, 0.41).flatMap(s => (s[1] === s[3] && s[1] > 1.5 && s[1] < 2.8 ? [[0, s[1], 1, s[1]], [2, s[1], 3, s[1]]] : [s]));
  assert.equal(tileLines([...wall, ...J]).length, J.length);
});

test('外さない：たてとよこで間かくが違う・大きい間かく（ブースや通り芯）・片方の向きだけ・2本線の仕切り・小さい格子', () => {
  assert.equal(tileLines([...wall, ...joints(0.3, 0.5)]).length, 0, '間かくが違う');
  assert.equal(tileLines([...wall, ...joints(0.9)]).length, 0, '90cm');
  assert.equal(tileLines([...wall, ...joints(0.45).filter(s => s[0] === s[2])]).length, 0, 'たてだけ（棚・ルーバー）');
  assert.equal(tileLines([...wall, ...joints(0.6).flatMap(s => (s[0] === s[2] ? [s, [s[0] + 0.04, s[1], s[2] + 0.04, s[3]]] : [s, [s[0], s[1] + 0.04, s[2], s[3] + 0.04]]))]).length, 0, '4cm の2本線');
  assert.equal(tileLines([[1, 1, 1, 1.9], [1.3, 1, 1.3, 1.9], [1.6, 1, 1.6, 1.9], [1.9, 1, 1.9, 1.9], [1, 1, 1.9, 1], [1, 1.3, 1.9, 1.3], [1, 1.6, 1.9, 1.6], [1, 1.9, 1.9, 1.9]]).length, 0, '90cm 角の記号');
});

test('1本線で描いた壁が、ちょうど格子の位置にあっても外さない（目地はそこで止まっている）', () => {
  const W1 = [[0, 0, 3, 0], [3, 0, 3, 4.8], [3, 4.8, 0, 4.8], [0, 4.8, 0, 0]], J = joints(0.6, 0.6, 0.6, 0.6).filter(s => (s[0] === s[2] ? s[0] < 2.9 : s[1] < 4.7)).map(s => (s[0] === s[2] ? [s[0], 0, s[2], 4.8] : s));
  assert.deepEqual(tileLines([...W1, ...J]).sort((a, b) => a - b), J.map((_, k) => k + 4));
  /* となりの部屋も同じ目地。間の1本線の壁で、目地が両側から止まっている */
  const J2 = J.map(s => [s[0] + 3, s[1], s[2] + 3, s[3]]), S = [...W1, [3, 0, 6, 0], [6, 0, 6, 4.8], [6, 4.8, 3, 4.8], ...J, ...J2], r = tileLines(S);
  assert.ok(!r.some(k => k < 7), '壁は残す'); assert.equal(r.length, J.length * 2);
});

test('使っていないまとまりの線は、目地とも、横に並ぶ壁とも見ない', () => {
  const J = joints(0.6, 0.6, 0.31, 0.41).map(s => [...s, 1]), near = J.map(s => (s[0] === s[2] ? [s[0] + 0.1, s[1], s[2] + 0.1, s[3], 2] : [s[0], s[1] + 0.1, s[2], s[3] + 0.1, 2]));
  assert.equal(tileLines([...J, ...near], s => s[4] === 1).length, J.length);
  assert.equal(tileLines([...J, ...near]).length, 0);
});
