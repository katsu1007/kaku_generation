/* 「扉の無い開口」の両端を壁の線の切れ目に合わせる（js/gapfit.js） */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fitGaps, evenSides } from '../js/gapfit.js';
const F = { i: 1, poly: [[0, 0], [6, 0], [6, 4], [0, 4]], area: 24 };
const wall = (x0, x1, y) => [[x0, y, x1, y], [x0, y + 0.1, x1, y + 0.1]];
const g = (a, b, more = {}) => ({ ty: 'g', len: Math.round(Math.hypot(a[0] - b[0], a[1] - b[1]) * 100) / 100, a, b, n: [0, 1], ...more });

test('斜めに短く出た開口は、壁の線の切れ目から切れ目まで、区画の辺の上に直す', () => {
  const R = fitGaps({ open: { 1: [g([2.1, 3.85], [3.1, 3.98])] }, faces: [F], segs: [...wall(0, 2, 4), ...wall(3.5, 6, 4)] }), o = R.open[1][0];
  assert.equal(o.len, 1.5); assert.deepEqual([o.a, o.b].map(p => p.map(v => Math.round(v * 100) / 100)).sort((p, q) => p[0] - q[0]), [[2, 4], [3.5, 4]]); assert.equal(R.fit.length, 1);
  assert.deepEqual(o.n.map(v => Math.round(v)), [0, 1]);
});
test('縮めない・真ん中に壁の線がある物・枠から決めた開口・切り口・扉は触らない', () => {
  const S = [...wall(0, 2, 4), ...wall(3.5, 6, 4)], wide = g([1.5, 4], [3.5, 4]);
  assert.equal(fitGaps({ open: { 1: [wide] }, faces: [F], segs: S }).open[1][0].len, 2);
  for (const o of [g([2.1, 4], [3.1, 4], { src: 'jamb' }), g([2.1, 4], [3.1, 4], { cut: 1 }), { ...g([2.1, 4], [3.1, 4]), ty: 'd' }]) assert.equal(fitGaps({ open: { 1: [o] }, faces: [F], segs: S }).open[1][0], o);
  const o = g([4, 4], [5, 4]); assert.equal(fitGaps({ open: { 1: [o] }, faces: [F], segs: S }).open[1][0], o);
  const s = g([2.6, 4], [2.9, 4]); assert.equal(fitGaps({ open: { 1: [s] }, faces: [F], segs: S }).open[1][0], s, '2.5倍より広くなる時は直さない');
});

/* 厚み 10cm の壁（x=4〜4.1）をはさんだ2つの部屋。壁の切れ目は y=1〜2 */
const A = { i: 1, poly: [[0, 0], [4, 0], [4, 4], [0, 4]], area: 16 }, B = { i: 2, poly: [[4.1, 0], [8, 0], [8, 4], [4.1, 4]], area: 15.6 };
const W2 = [[4, 0, 4, 1], [4.1, 0, 4.1, 1], [4, 2, 4, 4], [4.1, 2, 4.1, 4]], oA = (y0, y1, m = {}) => ({ ty: 'g', len: Math.round((y1 - y0) * 100) / 100, a: [4, y0], b: [4, y1], n: [1, 0], ...m }), oB = (y0, y1, m = {}) => ({ ty: 'g', len: Math.round((y1 - y0) * 100) / 100, a: [4.1, y1], b: [4.1, y0], n: [-1, 0], ...m });
const ev = o => evenSides({ open: o, faces: [A, B], segs: W2 });
test('壁の両側で幅の違う開口は、同じ幅にそろえる：短く出た側を直す・壁の線まではみ出した側を縮める', () => {
  let R = ev({ 1: [oA(1, 2)], 2: [oB(1, 1.6)] }); assert.deepEqual([R.open[1][0].len, R.open[2][0].len, R.fix.length], [1, 1, 1]); assert.deepEqual(R.open[2][0].n, [-1, 0]);
  R = ev({ 1: [oA(0.4, 2)], 2: [oB(1, 2)] }); assert.deepEqual([R.open[1][0].len, R.open[2][0].len], [1, 1], '左の 0.6m は外側に壁の線がある');
});
test('扉は縮めない。片側だけ扉と分かった時は、両側とも扉。割れた物は1つに', () => {
  let R = ev({ 1: [oA(0.4, 2, { ty: 'd' })], 2: [oB(1, 2, { ty: 'd' })] }); assert.deepEqual([R.open[1][0].len, R.open[2][0].len], [1.6, 1.6]);
  R = ev({ 1: [oA(1, 2, { ty: 'd' })], 2: [oB(1, 2)] }); assert.deepEqual([R.open[1][0].ty, R.open[2][0].ty], ['d', 'd']);
  R = ev({ 1: [oA(1, 2, { ty: 'd' })], 2: [oB(1, 1.45, { ty: 'd' }), oB(1.5, 2, { ty: 'd' })] }); assert.equal(R.open[2].length, 1); assert.equal(R.open[2][0].len, 1);
});
test('そろっている物・工事対象外の切り口・ガラスの自動ドア・手で直した区画・厚い壁の両側は触らない', () => {
  const same = { 1: [oA(1, 2)], 2: [oB(1, 2)] }, R = ev(same); assert.equal(R.fix.length, 0); assert.equal(R.open[1][0], same[1][0]);
  assert.equal(ev({ 1: [oA(1, 2, { cut: 1 })], 2: [oB(1, 1.6)] }).fix.length, 0); assert.equal(ev({ 1: [oA(1, 2, { glass: 1 })], 2: [oB(1, 1.6)] }).fix.length, 0);
  assert.equal(evenSides({ open: { 1: [oA(1, 2)], 2: [oB(1, 1.6)] }, faces: [A, { ...B, hand: true }], segs: W2 }).fix.length, 0);
  const far = z => z.map(p => [p[0] + 0.3, p[1]]); assert.equal(evenSides({ open: { 1: [oA(1, 2)], 2: [{ ...oB(1, 1.6), a: [4.4, 1.6], b: [4.4, 1] }] }, faces: [A, { ...B, poly: far(B.poly) }], segs: W2 }).fix.length, 0);
});
test('片側にしか無い開口は、向かいの区画の同じ所にも足す。向かいに区画が無い・囲んでいる区画・手で直した区画には足さない', () => {
  const R = ev({ 1: [oA(1, 2)] }), o = R.open[2][0]; assert.equal(o.len, 1); assert.deepEqual(o.n.map(v => v + 0), [-1, 0]); assert.ok(Math.abs(o.a[0] - 4.1) <= 0.03 && Math.abs(Math.max(o.a[1], o.b[1]) - 2) < 0.01); assert.equal(R.open[1].length, 1);
  assert.equal(evenSides({ open: { 1: [oA(1, 2)] }, faces: [A], segs: W2 }).fix.length, 0); assert.equal(evenSides({ open: { 1: [oA(1, 2)] }, faces: [A, { ...B, hand: true }], segs: W2 }).fix.length, 0);
  assert.equal(evenSides({ open: { 1: [oA(1, 2)] }, faces: [A, { i: 9, area: 400, poly: [[-9, -9], [20, -9], [20, 9], [-9, 9]] }], segs: W2 }).fix.length, 0);
  assert.equal(ev({ 1: [oA(3.5, 4)], 2: [] }).open[2].length, 1); assert.equal(evenSides({ open: { 1: [oA(1, 2)] }, faces: [A, { ...B, poly: [[4.1, 1.6], [8, 1.6], [8, 4], [4.1, 4]] }], segs: W2 }).fix.length, 0, '幅の途中からしか面していない');
});
