/* 器具の下を部屋の床に入れる決まり（js/fixfloor.js）のテスト。線と区画だけで決まりを確かめる（図面の正解・読み取りの点数ではない） */
import test from 'node:test';
import assert from 'node:assert/strict';
import { fixFloor } from '../js/fixfloor.js';
import { fillGaps } from '../js/facemerge.js';
const sq = (a, b, c, d) => [[a, b], [c, b], [c, d], [a, d]], box = (a, b, c, d) => [[a, b, c, b], [c, b, c, d], [c, d, a, d], [a, d, a, b]];
/* 3m×2.6m の部屋。上の 0.6m が洗面台（手前の線 y=2）。床の区画は台の手前まで。外の壁は厚み 12cm */
const room = { i: 3, area: 6, poly: sq(0, 0, 3, 2), name: '洗面室' }, wall = [...box(0, 0, 3, 2.6), ...box(-0.12, -0.12, 3.12, 2.72)], front = [0, 2, 3, 2], basin = { t: 'counter', b: [1.2, 2.08, 1.65, 2.52] };

test('洗面台の下を、手前の部屋の床に入れる（番号はそのまま・二重には足さない）', () => {
  const r = fixFloor({ faces: [room], fixtures: [basin], segs: [...wall, front] });
  assert.equal(r.added.length, 1); assert.equal(r.faces[0].i, 3); assert.ok(Math.abs(r.faces[0].area - 7.8) < 0.12, String(r.faces[0].area)); assert.ok(Math.abs(r.faces[0].peri - 11.2) < 0.3, String(r.faces[0].peri));
  const r2 = fixFloor({ faces: [{ ...room, area: 7.8 }], fixtures: [basin], segs: [...wall, front] }); assert.equal(r2.faces[0].area, 7.8, 'もう広さに入っている時');
  assert.equal(fixFloor({ faces: r.faces, fixtures: [basin], segs: [...wall, front] }).added.length, 0, '2回目は足さない');
});
test('壁の向こう・板（線2本）の向こう・どちらの部屋か決められない所・外へもれる所は足さない', () => {
  assert.equal(fixFloor({ faces: [{ ...room, area: 5.88, poly: sq(0, 0, 3, 1.96) }], fixtures: [basin], segs: [...wall, front, [0, 1.96, 3, 1.96]] }).added.length, 0, '手前が板（線2本）');
  assert.equal(fixFloor({ faces: [room, { i: 4, area: 6, poly: sq(0, 2.6, 3, 4.6) }], fixtures: [basin], segs: [...box(0, 0, 3, 4.6), front, [0, 2.6, 3, 2.6]] }).added.length, 0, '両側に部屋');
  assert.equal(fixFloor({ faces: [room], fixtures: [basin], segs: [front, [0, 0, 0, 2.6], [3, 0, 3, 2.6]] }).added.length, 0, '奥が開いている');
  assert.equal(fixFloor({ faces: [room], fixtures: [basin], segs: [...wall, front], marks: { 3: { s: 'out', type: 'stair' } } }).added.length, 0, '対象外の区画');
});
test('流しの台の横の、同じ奥行の空いた囲いも足す。PS と書いてある所は足さない', () => {
  const S = [...wall, front, [2.2, 2, 2.2, 2.6]], n = t => fixFloor({ faces: [room], fixtures: [basin], segs: S, texts: t }).faces[0].area;
  assert.ok(Math.abs(n([]) - 7.8) < 0.12, String(n([]))); assert.ok(Math.abs(n([{ t: 'PS', x: 2.6, y: 2.3 }]) - 7.32) < 0.12, String(n([{ t: 'PS', x: 2.6, y: 2.3 }])));
});
test('扉のある掃除流しの小部屋は、0.5㎡ からでも部屋として補う。扉が無ければ補わない', () => {
  const v = [{ i: 1, area: 0.81, peri: 3.6, poly: sq(5, 5, 6, 5.81) }], big = [{ i: 0, area: 30, poly: sq(0, 0, 4.9, 6) }], d = { 1: [{ ty: 'd', len: 0.6, a: [5.2, 5], b: [5.8, 5], n: [0, 1] }] };
  assert.equal(fillGaps({ faces: big, v2faces: v, v2open: d, slops: [[5.5, 5.5]] }).added.length, 1); assert.equal(fillGaps({ faces: big, v2faces: v, v2open: {}, slops: [[5.5, 5.5]] }).added.length, 0); assert.equal(fillGaps({ faces: big, v2faces: v, v2open: d, slops: [] }).added.length, 0);
});
