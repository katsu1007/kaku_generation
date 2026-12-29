/* 部屋の「広さ」と「分け方」を別々に採点する物差し（tests/room_split.py）の決まりのテスト（読み取りの点数ではない） */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const PY = fileURLToPath(new URL('./room_split.py', import.meta.url));
const run = q => JSON.parse(execFileSync('python3', [PY], { input: JSON.stringify(q) }));
const box = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
/* 4つの部屋（3×4m が2つ、2×4m、4×4m） */
const A = [[box(0, 0, 3, 4)], [box(3.1, 0, 6.1, 4)], [box(6.2, 0, 8.2, 4)], [box(0, 4.1, 4, 8.1)]];

test('全部そろっていれば満点。広さも同じ', () => {
  const s = run({ answers: A, rooms: A });
  assert.equal(s.f1, 1); assert.equal(s.match, 4); assert.equal(s.tight, 4); assert.equal(s.overlap, 1); assert.equal(s.area, s.answer_area); assert.ok(Math.abs(s.area - 48) < 0.01);
});

test('2つの部屋が1つにくっつくと、広さの合計は合ったままでも、分け方の点が下がる', () => {
  const s = run({ answers: A, rooms: [[box(0, 0, 3, 4), box(3.1, 0, 6.1, 4)], A[2], A[3]] });
  assert.ok(Math.abs(s.area - s.answer_area) < 0.01, '合計だけ見ると気づけない');
  assert.equal(s.match + s.joined, 4); assert.equal(s.joined, 1); assert.ok(s.f1 < 0.9, String(s.f1));
});

test('1つの部屋が2つに分かれても、合計は合ったままで、分け方の点が下がる', () => {
  const s = run({ answers: A, rooms: [A[0], A[1], A[2], [box(0, 4.1, 2.4, 8.1)], [box(2.4, 4.1, 4, 8.1)]] });
  assert.ok(Math.abs(s.area - s.answer_area) < 0.01); assert.equal(s.match, 4); assert.equal(s.spare, 1); assert.ok(s.f1 < 0.9);
  assert.equal(run({ answers: A, rooms: [A[0], A[1], A[2], [box(0, 4.1, 2, 8.1)], [box(2, 4.1, 4, 8.1)]].map((r, k) => (k > 2 ? [r[0].map(p => [p[0] * 0.98, p[1]])] : r)) }).lost, 1, 'どちらも半分に届かない');
});

test('部屋の真ん中の台を部屋に数えた（2重）・外を部屋にした・部屋が抜けた', () => {
  assert.equal(run({ answers: A, rooms: [...A, [box(1, 5, 2, 6)]] }).spare, 1);
  const o = run({ answers: A, rooms: [...A, [box(20, 0, 23, 4)]] }); assert.equal(o.outside, 1); assert.ok(o.f1 < 1);
  const l = run({ answers: A, rooms: A.slice(1) }); assert.equal(l.lost, 1); assert.ok(l.f1 < 1);
});

test('同じ広さの部屋が別の場所にあっても、合いにしない', () => {
  const s = run({ answers: [[box(0, 0, 3, 4)], [box(4, 0, 7, 4)]], rooms: [[box(0, 0, 3, 4)], [box(4, 10, 7, 14)]] });
  assert.equal(s.area, s.answer_area); assert.equal(s.match, 1); assert.equal(s.outside, 1);
});

test('点と㎡だけの正解：1つの部屋に点が2つ入っていれば、くっつき', () => {
  const P = [[1, 1, 12], [4, 1, 12], [7, 1, 8], [1, 5, 16]];
  assert.equal(run({ points: P, rooms: A }).match, 4);
  const s = run({ points: P, rooms: [[box(0, 0, 6.1, 4)], A[2], A[3]] }); assert.equal(s.joined, 2); assert.equal(s.match, 2);
  assert.equal(run({ points: P, rooms: A.slice(1) }).lost, 1);
});

test('アプリが対象外にした部屋（階段・PS）は、取れていない・くっつきと分けて数える。ブースは、まとめても1つずつでも合い', () => {
  const s = run({ answers: A, rooms: A.slice(1), off: A[0] }); assert.equal(s.off, 1); assert.equal(s.lost, 0); assert.ok(s.f1 < 1, '点は付かない');
  const P = [[1, 1, 12], [4, 1, 12], [7, 1, 8], [1, 5, 16]];
  assert.deepEqual(run({ points: P, rooms: A.slice(1), off: A[0] }), { answers: 4, match: 3, joined: 0, off: 1, lost: 0, tight: 3, near: 0, one: 0 });
  assert.equal(run({ points: P, rooms: [[box(0, 0, 6.1, 4)], A[2], A[3]], fine: A }).match, 4);
  assert.equal(run({ points: P, rooms: [[box(0, 0, 6.1, 4)], A[2], A[3]], fine: A }).one, 2, '片方の数え方だけで合った数も出す');
});

test('同じ床を二度数えた部屋は、余りの中で分けて数える。まとまりが2重でも分かる', () => {
  const s = run({ answers: A, rooms: [...A, A[1]] }); assert.equal(s.spare, 1); assert.equal(s.double, 1); assert.ok(s.f1 < 1);
  assert.equal(run({ answers: A, rooms: [A[0], A[1], A[2], [box(0, 4.1, 2.4, 8.1)], [box(2.4, 4.1, 4, 8.1)]] }).double, 0, '分かれただけの部屋は2重ではない');
});

test('点だけの正解でも、半分に分かれた部屋は「広さも近い」が減る。点のすぐ横で見つけた数も出す', () => {
  const P = [[1, 1, 12], [4, 1, 12], [7, 1, 8], [0.5, 5, 16]], s = run({ points: P, rooms: [A[0], A[1], A[2], [box(0, 4.1, 2.1, 8.1)], [box(2.1, 4.1, 4, 8.1)]] });
  assert.equal(s.match, 4); assert.equal(s.tight, 3);
  assert.equal(run({ points: [[3.05, 1, 12]], rooms: [A[0]] }).near, 1);
});

test('正解の部屋ごとの重なり具合が出る（ずれを見つける参考）', () => {
  const s = run({ answers: A, rooms: [A[0], A[1], A[2], [box(0.6, 4.1, 4.6, 8.1)]] }); assert.equal(s.match, 4); assert.deepEqual(s.fit.slice(0, 3), [1, 1, 1]); assert.ok(s.fit[3] > 0.7 && s.fit[3] < 0.8);
});
