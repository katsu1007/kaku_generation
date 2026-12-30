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
/* 湯沸室（x 1〜3）の左に、台の幅 0.65m の流し（x 0.35〜1）。左・下・上は壁（線2本・9cm）。流しの下と左の壁が、左の倉庫の床になっている */
const kitS = { t: 'sink', b: [0.45, 0.4, 0.9, 1.1] }, store = { i: 7, name: '倉庫', area: 13.8, poly: [[-4, -1], [0.26, -1], [0.26, -0.09], [1, -0.09], [1, 1.29], [0.26, 1.29], [0.26, 2], [-4, 2]] }, kit = { i: 5, name: '湯沸室', area: 2.4, poly: sq(1, 0, 3, 1.2) };
const kitW = [...box(0.35, 0, 3, 1.2), [1, 0, 1, 1.2], [0.26, -1, 0.26, 2], [0.26, -0.09, 3.09, -0.09], [0.26, 1.29, 3.09, 1.29], [3.09, -0.09, 3.09, 1.29], [-4, -1, 0.26, -1], [-4, 2, 0.26, 2], [-4, -1, -4, 2]];
test('流しの下が、壁の向こうの部屋の床になっている時は、流しの手前の部屋に戻す', () => {
  const g = (a, b) => ({ ty: 'g', len: 1, a, b, n: [1, 0] }), r = fixFloor({ faces: [store, kit], fixtures: [kitS], segs: kitW, open: { 7: [g([1, 0.1], [1, 1.1]), g([-4, 0], [-4, 1])], 5: [g([1, 0.1], [1, 1.1])] } }), f = i => r.faces.find(z => z.i === i);
  assert.deepEqual(r.moved.map(m => [m.from, m.i, m.t]), [[7, 5, 'sink']]); assert.ok(Math.abs(f(5).area - 3.18) < 0.08, String(f(5).area)); assert.ok(Math.abs(f(7).area - 12.78) < 0.12, String(f(7).area)); assert.ok(Math.abs(f(7).peri - 14.52) < 0.25, String(f(7).peri));
  assert.equal(r.open['5'], undefined, '台との境目の開口は消す'); assert.equal(r.open['7'].length, 1, '離れた所の開口は残す');
  assert.equal(fixFloor({ faces: r.faces, fixtures: [kitS], segs: kitW }).moved.length, 0, '2回目は動かさない');
  assert.equal(fixFloor({ faces: [store, { ...kit, area: 3.18 }], fixtures: [kitS], segs: kitW }).faces.find(z => z.i === 5).area, 3.18, 'もう広さに入っている時は二重に足さない');
});
test('今の部屋の流し・板の向こうの部屋・対象外の区画との間では動かさない', () => {
  const n = (o = {}) => fixFloor({ faces: [store, kit], fixtures: [kitS], segs: kitW, ...o }).moved.length;
  assert.equal(n(), 1);
  assert.equal(n({ segs: kitW.filter(s => !(s[0] === 0.26 && s[2] === 0.26)) }), 0, '今の部屋とも線1本だけで接している');
  assert.equal(n({ segs: [...kitW, [1.06, 0, 1.06, 1.2]], faces: [store, { ...kit, poly: sq(1.06, 0, 3, 1.2) }] }), 0, '手前が板（線2本）');
  assert.equal(n({ fixtures: [{ ...kitS, t: 'toilet' }] }), 0, '流しではない'); assert.equal(n({ marks: { 5: { s: 'out', type: 'stair' } } }), 0, '手前が対象外'); assert.equal(n({ faces: [{ ...store, hand: true }, kit] }), 0, '手で囲んだ区画');
});
