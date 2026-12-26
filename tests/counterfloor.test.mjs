import test from 'node:test';
import assert from 'node:assert/strict';
import { counterFloor } from '../js/counterfloor.js';
const R = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], f = (i, name, ...b) => ({ i, name, area: Math.round((b[2] - b[0]) * (b[3] - b[1]) * 100) / 100, peri: 0, poly: R(...b) });
/* 事務所（3.1×3.9m）の下に、奥行 30cm の受付カウンター。台の手前の線で、床が台の前で切れている */
const room = f(1, '新事務所', 0, 0.34, 3.1, 4.2), top = f(2, '', 0.02, 0.02, 3.08, 0.3), T = [{ t: 'ｶｳﾝﾀｰ', x: 0.7, y: 0.15 }];
test('「カウンター」と書いてある台の下を、台の前の部屋の床に足す', () => {
  const r = counterFloor({ faces: [room], v2faces: [top], texts: T, open: { 1: [{ ty: 'd', len: 0.8, a: [3.1, 2], b: [3.1, 2.8] }] } });
  assert.equal(r.merged.length, 1); const g = r.faces[0]; assert.ok(Math.abs(g.area - 3.1 * 4.2) < 0.3 && g.area > room.area + 0.7, String(g.area)); assert.equal(g.name, '新事務所'); assert.equal(r.open[g.i].length, 1); assert.deepEqual(r.split[g.i].faces.map(f => f.i), [1]);
  const o = counterFloor({ faces: [room, top], texts: T }); assert.equal(o.merged.length, 1, '台が今の区画になっている時は、まとめる'); assert.equal(o.faces.length, 1);
});
test('字が無い・奥行が深い・両側に部屋がある・もう床に入っている時は足さない', () => {
  assert.equal(counterFloor({ faces: [room], v2faces: [top], texts: [] }).merged.length, 0);
  assert.equal(counterFloor({ faces: [f(1, '', 0, 0.94, 3.1, 4.2)], v2faces: [f(2, '', 0, 0, 3.1, 0.9)], texts: T }).merged.length, 0);
  assert.equal(counterFloor({ faces: [room, f(3, '廊下', 0, -2, 3.1, -0.04)], v2faces: [top], texts: T }).merged.length, 0);
  assert.equal(counterFloor({ faces: [f(1, '', 0, 0, 3.1, 4.2)], v2faces: [top], texts: T }).merged.length, 0);
  assert.equal(counterFloor({ faces: [room], v2faces: [top], texts: T, off: { 1: true } }).merged.length, 0, '「区画ではない」所には足さない');
});
