/* 天井の照明・配線・コンセントの丸と、注記の引き出し線の見分け（js/reader2/marks.js。KAKU から移した物）のテスト。期待値は決まりから手で書いた */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lampMarks, leaderLines } from '../js/reader2/marks.js';
import { autoLines } from '../js/reader2/autolines.js';

test('照明の記号と配線は外す。丸の無い四角・太い四角・壁に突き当たる線は残す', () => {
  const ring = (x, y, r) => Array.from({ length: 24 }, (_, i) => { const a = i * Math.PI / 12, b = a + Math.PI / 12; return [x + r * Math.cos(a), y + r * Math.sin(a), x + r * Math.cos(b), y + r * Math.sin(b)]; });
  const box = (x, y, w, h) => [[x, y, x + w, y], [x + w, y, x + w, y + h], [x + w, y + h, x, y + h], [x, y + h, x, y]];
  const S = [...box(0, 0, 1.24, 0.22), ...ring(0.62, 0.11, 0.11), [1.24, 0.11, 2, 0.11], [2, 0.11, 2, 1], ...ring(2, 1.05, 0.05)];       // 照明 0〜3・丸 4〜27・配線 28,29・スイッチ
  const wall = S.length, T = [...S, [-1, -1, 5, -1], [0.3, 0, 0.3, -1], ...box(6, 0, 1.24, 0.22), ...box(9, 0, 0.6, 0.5), ...ring(9.3, 0.25, 0.2)], r = new Set(lampMarks(T));
  for (let i = 0; i < 30; i++) assert.ok(r.has(i), '外す ' + i); for (let i = wall; i < T.length; i++) assert.ok(!r.has(i), '残す ' + i);
  const o = [...ring(0, 0, 0.09), [-0.03, -0.08, -0.03, 0.08], [0.03, -0.08, 0.03, 0.08], ...ring(3, 0, 0.09)], q = new Set(lampMarks(o));   // コンセントは外す。中に線が無い丸（たて管）は残す
  for (let i = 0; i < o.length; i++) assert.equal(q.has(i), i < 26);
});
test('注記の引き出し線：矢印で終わり、根元に字がある線だけ外す。寸法線・数字だけ・字の無い矢印・壁はそのまま', () => {
  const g = (a, k) => a.map(q => [...q, k]), arr = (x, y, d) => [[x, y, x - 0.04, y - 0.15 * d], [x, y, x + 0.04, y - 0.15 * d]];
  const wall = g([[0, 3, 3, 3], [0, 0, 0, 3]], 0), note = g([[1.2, 3, 1.2, 2.2], ...arr(1.2, 3, 1), [1.2, 2.2, 0, 2.2]], 1), S = [...wall, ...note], t = [{ t: 'ﾄｲﾚﾌﾞｰｽ', x: 0.1, y: 2.5 }];
  assert.deepEqual(leaderLines(S, t).sort((a, b) => a - b), [2, 3, 4, 5]);
  assert.equal(leaderLines(S, [{ t: '1,200', x: 0.1, y: 2.5 }]).length, 0); assert.equal(leaderLines(S, [{ t: '便所', x: 5, y: 9 }]).length, 0);
  const dim = g([[2, 0, 2, 3], ...arr(2, 3, 1), ...arr(2, 0, -1)], 1); assert.equal(leaderLines(dim, [{ t: '便所', x: 2.1, y: 1.5 }]).length, 0);
});
test('autoLines：照明の線も、区画を探す前に外す線に入る', () => {
  const box = (x, y, w, h) => [[x, y, x + w, y, 0], [x + w, y, x + w, y + h, 0], [x + w, y + h, x, y + h, 0], [x, y + h, x, y, 0]], ring = Array.from({ length: 24 }, (_, i) => { const a = i * Math.PI / 12, b = a + Math.PI / 12; return [2.62 + 0.11 * Math.cos(a), 1.11 + 0.11 * Math.sin(a), 2.62 + 0.11 * Math.cos(b), 1.11 + 0.11 * Math.sin(b), 0]; });
  const r = autoLines({ segs: [...box(0, 0, 5, 4), ...box(2, 1, 1.24, 0.22), ...ring], groups: [{ layer: '0', on: true }], texts: [] });
  assert.equal(r.marks, 28); assert.ok(![0, 1, 2, 3].some(i => r.off.includes(i)), '部屋の壁は残す');
});
test('換気扇などの記号（中に×のある丸を囲む正方形）は外す。×の無い丸の四角（洗面器・柱）・ずっと大きい四角・壁につながる四角は残す', () => {
  const ring = (x, y, r) => Array.from({ length: 24 }, (_, i) => { const a = i * Math.PI / 12, b = a + Math.PI / 12; return [x + r * Math.cos(a), y + r * Math.sin(a), x + r * Math.cos(b), y + r * Math.sin(b)]; });
  const box = (x, y, w) => [[x, y, x + w, y], [x + w, y, x + w, y + w], [x + w, y + w, x, y + w], [x, y + w, x, y]], cross = (x, y, r) => { const d = r * Math.SQRT1_2; return [[x - d, y - d, x + d, y + d], [x - d, y + d, x + d, y - d]]; };
  const off = L => new Set(lampMarks(L)), four = (L, v) => { const r = off(L); for (let i = 0; i < 4; i++) assert.equal(r.has(i), v, '四角 ' + i); };
  four([...box(0, 0, 0.25), ...ring(0.125, 0.125, 0.1), ...cross(0.125, 0.125, 0.1)], true);
  four([...box(0, 0, 0.45), ...ring(0.225, 0.225, 0.18), ...cross(0.225, 0.225, 0.18)], true);
  four([...box(0, 0, 0.25), ...ring(0.125, 0.125, 0.1)], false);
  four([...box(0, 0, 0.9), ...ring(0.45, 0.45, 0.1), ...cross(0.45, 0.45, 0.1)], false);
  four([...box(0, 0, 0.25), ...ring(0.125, 0.125, 0.1), ...cross(0.125, 0.125, 0.1), [0.25, 0, 3, 0]], false);
});
test('壁の下地の四角の対角線は、矢印ではない（四角の2辺が矢じりに見える）。角からつながる壁の線は残す', () => {
  const a = 0.12, S = [[0, 0, a, 0], [a, 0, a, a], [a, a, 0, a], [0, a, 0, 0], [0, 0, a, a], [a, a, 1.6, a]].map(q => [...q, 0]), t = [{ t: '便所', x: 1.4, y: 0.3 }];
  assert.deepEqual(leaderLines(S, t), []); assert.equal(leaderLines(S.filter((q, i) => i !== 1 && i !== 2), t).length, 4, '四角になっていなければ、今まで通り引き出し線');
});
