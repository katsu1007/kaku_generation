/* ほかの部屋をのみ込んだ区画を作り直す決まり（js/swallow.js）と、便所を切り分ける時の使い方のテスト。線と区画だけで決まりを確かめる（図面の正解・読み取りの点数ではない） */
import test from 'node:test';
import assert from 'node:assert/strict';
import { uncoverRooms } from '../js/swallow.js';
import { splitToilets, rezoneToilets } from '../js/toiletroom.js';
import { fillGaps } from '../js/facemerge.js';
const sq = (a, b, c, d) => [[a, b], [c, b], [c, d], [a, d]], box = (a, b, c, d) => [[a, b, c, b], [c, b, c, d], [c, d, a, d], [a, d, a, b]];
const near = (a, b, d, m) => assert.ok(Math.abs(a - b) <= d, `${m || ''} ${a}（${b}）`);
/* 8×5m。右下に便所（壁 12cm・1.88m 角）、右上に収納（壁 12cm・1.88m 角。区画になっていない）。左の壁ぎわに奥行 60cm の台。大きい区画が全部を1つにしている */
const segs = [...box(0, 0, 8, 5), [6, 0, 6, 2], [6, 2, 8, 2], [6.12, 0, 6.12, 1.88], [6.12, 1.88, 8, 1.88], [6, 3, 6, 5], [6, 3, 8, 3], [6.12, 3.12, 6.12, 5], [6.12, 3.12, 8, 3.12], [0.6, 1, 0.6, 3], [0, 1, 0.6, 1], [0, 3, 0.6, 3]];
const big = { i: 1, no: 1, name: '居間', area: 40, peri: 26, poly: sq(0, 0, 8, 5) }, wc = { i: 2, no: 2, name: '', area: 3.53, poly: sq(6.12, 0, 8, 1.88) };

test('便所をのみ込んだ居間：便所と壁の中を外し、壁の向こうの収納は別の区画にする。台の下は床のまま', () => {
  const r = uncoverRooms({ faces: [big, wc], segs }); assert.equal(r.done.length, 1); const a = r.faces.find(f => f.i === 1);
  near(a.area, 40 - 4 - 4, 0.35, '居間'); assert.equal(a.name, '居間'); near(r.faces.find(f => f.i === 2).area, 3.53, 0, '便所'); assert.equal(r.faces.length, 3); const c = r.faces.find(f => f.i > 2); near(c.area, 3.53, 0.2, '収納'); assert.equal(c.name, '');
});
test('中に別の部屋が入っていない区画・手で囲んだ区画・部屋の真ん中の部屋（ぐるっと回れる）は変えない', () => {
  const n = (F, S = segs) => uncoverRooms({ faces: F, segs: S }).done.length; assert.equal(n([big]), 0); assert.equal(n([{ ...big, hand: true }, wc]), 0); assert.equal(n([{ ...big, poly: sq(0, 0, 6, 5), area: 30 }, wc]), 0);
  assert.equal(n([big, { i: 2, area: 2.25, poly: sq(3, 1.5, 4.5, 3) }], [...box(0, 0, 8, 5), ...box(3, 1.5, 4.5, 3), ...box(2.88, 1.38, 4.62, 3.12)]), 0);
});
test('壁ぎわに置いたベッド・台の四角（1本線）は、部屋ではないので作り直さない。三角に仕切った棚も床のまま', () => {
  const bed = { i: 2, name: '', area: 1.33, poly: sq(3, 3.1, 3.7, 5) }, S = [...box(0, 0, 8, 5), ...box(3, 3.1, 3.7, 5)]; assert.equal(uncoverRooms({ faces: [big, bed], segs: S }).done.length, 0);
  const sh = [...segs, ...box(0, 4.4, 0.65, 5), [0, 5, 0.65, 4.4]], area = S => uncoverRooms({ faces: [big, wc], segs: S }).faces.find(f => f.i === 1).area; near(area(sh), area(segs), 0.02);
});
test('線の無い境目で接している小さい区画（玄関）はつなぐ。線がある・名前がある・広い区画はつながない', () => {
  const ent = { i: 3, no: 3, name: '', area: 1.44, poly: sq(8.05, 2.1, 9.55, 3) }, S = segs.filter(s => !(s[0] === 8 && s[2] === 8)).concat([[8, 0, 8, 2], [8, 3, 8, 5]]), go = (e, s = S) => uncoverRooms({ faces: [big, wc, e], segs: s });
  const r = go(ent); assert.deepEqual(r.done[0].join, [3]); near(r.faces.find(f => f.i === 1).area, 32 + 1.4, 0.4); assert.ok(!r.faces.some(f => f.i === 3));
  assert.equal(go(ent, segs).done[0].join, undefined); assert.equal(go({ ...ent, name: '玄関' }).done[0].join, undefined); assert.equal(go({ ...ent, poly: sq(8.05, 2.1, 14, 3), area: 5.4 }).done[0].join, undefined);
});
test('便所のまわりの壁の中をぐるっと回った区画：家具を外した線（walls）があれば、便所を切り分けて居間も作り直す', () => {
  const O = d => box(4.5 - d, 1 - d, 6 + d, 2.6 + d), rest = [...box(0, 0, 4.13, 5), ...O(0.245), ...O(0.37)], all = [...rest, ...O(0), ...O(0.12)], f = { i: 5, no: 1, name: '', area: 25.89, poly: [[0, 0], [4.13, 0], [4.13, 0.63], [6.37, 0.63], [6.37, 2.97], [4.13, 2.97], [4.13, 5], [0, 5]] };
  const a = { faces: [f], fixtures: [{ t: 'toilet', b: [4.9, 1.02, 5.3, 1.7] }], segs: all }, why = [], r = splitToilets({ ...a, walls: rest, why }); assert.equal(r.done.length, 1, JSON.stringify(why));
  near(r.faces.find(x => x.i === r.done[0].i).area, 2.4, 0.1, '便所'); near(r.faces.find(x => x.i === r.done[0].rest[0]).area, 20.65, 0.3, '居間');
});
test('便所を切り分けた時、壁の向こうに離れた収納は、名前の無い別の区画と候補にする', () => {
  const O = d => box(4.5 - d, 1 - d, 6 + d, 2.6 + d), rest = [...box(0, 0, 4.13, 5), ...O(0.245), ...O(0.37), ...box(4.25, 3.1, 6.37, 5), ...box(4.37, 3.22, 6.25, 4.88)], all = [...rest, ...O(0), ...O(0.12)], f = { i: 5, no: 1, name: '', area: 30.44, poly: [[0, 0], [4.13, 0], [4.13, 0.63], [6.37, 0.63], [6.37, 5], [0, 5]] }, why = [];
  const r = splitToilets({ faces: [f], fixtures: [{ t: 'toilet', b: [4.9, 1.02, 5.3, 1.7] }], segs: all, walls: rest, why }); assert.equal(r.done.length, 1, JSON.stringify(why)); const d = r.done[0]; assert.equal(d.extra.length, 1); const c = r.faces.find(x => x.i === d.extra[0]);
  near(c.area, 3.12, 0.25, '収納'); assert.equal(c.name, ''); near(r.faces.find(x => x.i === d.rest[0]).area, 20.65, 0.35, '居間'); assert.deepEqual([...r.cut[5].into].sort(), [d.rest[0], d.i, c.i].sort()); assert.equal(new Set(r.faces.map(x => x.no)).size, 3);
  const Z = rezoneToilets([{ id: 'a', name: '', faces: [5] }], r.done, r.faces, []); assert.deepEqual(Z.map(z => z.faces).flat().sort(), r.faces.map(x => x.i).sort());
});
test('切り離した所（apart）は、まわりが区画で埋まっていても補う。印の無い穴（机の間など）は、今まで通り補わない', () => {
  const F = [{ i: 1, name: '', area: 30, poly: [[0, 0], [8, 0], [8, 1], [5, 1], [5, 3], [7, 3], [7, 1], [8, 1], [8, 5], [0, 5]] }], h = { i: 9, name: '', area: 3.24, peri: 7.2, poly: sq(5.1, 1.1, 6.9, 2.9) };
  assert.equal(fillGaps({ faces: F, v2faces: [h] }).added.length, 0); assert.equal(fillGaps({ faces: F, v2faces: [{ ...h, apart: true }] }).added.length, 1);
});
