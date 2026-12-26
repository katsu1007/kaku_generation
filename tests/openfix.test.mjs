/* 開口の見直し（js/openfix.js）：壁の2本線の切れ目を両端の小口から探し、引き戸・窓・扉の無い開口を分ける */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { jambOpenings, jambKind, fixOpenings, windowsToRooms } from '../js/openfix.js';

/* 厚み 0.1 の横の壁（y=3.0〜3.1）。x0〜x1 が切れていて、両端に小口がある。下が部屋 1、上が部屋 2 */
const wall = (x0, x1, y = 3, t = 0.1, L = 6) => [[0, y, x0, y], [x1, y, L, y], [0, y + t, x0, y + t], [x1, y + t, L, y + t], [x0, y, x0, y + t], [x1, y, x1, y + t]];
const box = (x0, y0, x1, y1) => [[x0, y0, x1, y0], [x1, y0, x1, y1], [x1, y1, x0, y1], [x0, y1, x0, y0]];
const R = (i, x0, y0, x1, y1) => ({ i, poly: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], area: (x1 - x0) * (y1 - y0), cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 });
const two = [R(1, 0, 0, 6, 3), R(2, 0, 3.1, 6, 6)];
const kinds = segs => jambOpenings(segs).map(J => [jambKind(J), J.w, J.t]);
const turn = (segs, a) => { const c = Math.cos(a), s = Math.sin(a), r = (x, y) => [x * c - y * s, x * s + y * c]; return segs.map(q => [...r(q[0], q[1]), ...r(q[2], q[3])]); };

test('何も無い開口・引き戸（戸の板）・窓（端から端までの線）を分ける。図が傾いていても同じ', () => {
  const none = wall(2, 3), slide = [...none, ...box(2, 3.03, 3.06, 3.07)], win = [...none, [2, 3.02, 3, 3.02], [2, 3.05, 3, 3.05], [2, 3.08, 3, 3.08]];
  const slide2 = [...none, ...box(2, 3.055, 2.54, 3.085), ...box(2.46, 3.015, 3, 3.045)];
  assert.deepEqual(kinds(none), [['none', 1, 0.1]]);
  assert.deepEqual(kinds(slide), [['slide', 1, 0.1]]);
  assert.deepEqual(kinds(slide2), [['slide', 1, 0.1]]);
  assert.deepEqual(kinds(win), [['window', 1, 0.1]]);
  assert.deepEqual(kinds([...none, [2, 3.1, 2.2, 3.26], [2.2, 3.26, 2.5, 3.1], [2.5, 3.1, 2.8, 3.26], [2.8, 3.26, 3, 3.1]]), [['slide', 1, 0.1]], '折れ戸');
  assert.deepEqual(kinds(turn(slide, 0.6)), [['slide', 1, 0.1]]);
  assert.deepEqual(kinds([[0, 3, 6, 3], [0, 3.1, 6, 3.1], [2, 3, 2, 3.1], [3, 3, 3, 3.1]]), [], '面の線が続いている所は壁');
});

test('引き戸は両側の部屋で扉として引く', () => {
  const r = fixOpenings({ segs: [...wall(2, 3), ...box(2, 3.03, 3.06, 3.07)], faces: two, open: {} });
  assert.equal(r.add, 2);
  assert.deepEqual([r.open[1][0].ty, r.open[1][0].len, r.open[1][0].n], ['d', 1, [0, 1]]);
  assert.deepEqual([r.open[2][0].ty, r.open[2][0].len, r.open[2][0].n.map(v => v + 0)], ['d', 1, [0, -1]]);
});

test('片側だけ扉と分かっている開き戸は、反対側の部屋でも扉にする（天井まで引かない）', () => {
  const open = { 1: [{ ty: 'd', len: 1, a: [2, 3], b: [3, 3], n: [0, 1] }], 2: [{ ty: 'g', len: 1, a: [3, 3.1], b: [2, 3.1], n: [0, -1] }] }, r = fixOpenings({ segs: wall(2, 3), faces: two, open });
  assert.equal(r.toDoor, 1); assert.deepEqual(r.open[2].map(x => x.ty), ['d']); assert.deepEqual(r.open[1].map(x => x.ty), ['d']);
  assert.equal(open[2][0].ty, 'g', '渡した物は書き換えない');
});

test('扉の無い開口はそのまま残し、片側だけの時は反対側にも足す', () => {
  const r = fixOpenings({ segs: wall(2, 3), faces: two, open: { 1: [{ ty: 'g', len: 1, a: [2, 3], b: [3, 3], n: [0, 1] }] } });
  assert.deepEqual([r.open[1].map(x => x.ty), r.open[2].map(x => x.ty), r.drop], [['g'], ['g'], 0]);
});

test('外の窓と、外への引き戸は引かずに候補にする。「区画ではない」にした外の帯も外と見る', () => {
  const win = [...wall(2, 3), [2, 3.02, 3, 3.02], [2, 3.05, 3, 3.05], [2, 3.08, 3, 3.08]];
  for (const [faces, off] of [[[two[0]], {}], [two, { 2: true }]]) { const r = fixOpenings({ segs: win, faces, off, open: { 1: [{ ty: 'g', len: 1, a: [2, 3], b: [3, 3], n: [0, 1] }] } });
    assert.deepEqual([r.windows.length, r.windows[0].i, r.windows[0].len, r.open[1].length, r.drop], [1, 1, 1, 0, 1]); }
});

test('部屋の中の家具・柱（両側が同じ区画）は開口にしない', () => {
  const r = fixOpenings({ segs: [...wall(2, 3), ...box(0, 0, 6, 6)], faces: [R(1, 0, 0, 6, 6)], open: {} });
  assert.deepEqual([r.add, r.windows.length], [0, 0]);
});

test('斜めに切れた形の辺と、すぐ外に壁がある所の「扉の無い開口」を外す', () => {
  const segs = [...box(0, 0, 6, 3), ...box(-0.1, -0.1, 6.1, 3.1)], g = (a, b, n) => ({ ty: 'g', len: Math.hypot(b[0] - a[0], b[1] - a[1]), a, b, n });
  const r = fixOpenings({ segs, faces: [R(1, 0, 0, 6, 3)], open: { 1: [g([0.2, 1], [1.1, 0.2], [-0.66, -0.75]), g([2, 0.15], [3, 0.15], [0, -1])] } });
  assert.deepEqual([r.drop, r.open[1].length], [2, 0]);
});

test('窓の候補を、面している部屋の窓に入れる。押し直すと入れ替え、手で足した窓は残す', () => {
  const rooms = [{ src: 'plan', faces: [1, 3], windows: [{ w: 900, h: 900, n: 1 }] }, { src: 'plan', faces: [2], windows: [] }], cand = [{ i: 1, len: 1.65 }, { i: 3, len: 1.65 }, { i: 1, len: 4, wide: true }];
  assert.deepEqual(windowsToRooms(rooms, cand, 1100), { n: 2, rooms: 1 });
  assert.deepEqual(rooms[0].windows, [{ w: 900, h: 900, n: 1 }, { w: 1650, h: 1100, n: 2, fromDwg: true }]);
  windowsToRooms(rooms, cand, 1200); assert.deepEqual(rooms[0].windows.map(w => w.h), [900, 1200]);
  assert.deepEqual(windowsToRooms(rooms, cand, 0), { n: 0, rooms: 0 });
});
