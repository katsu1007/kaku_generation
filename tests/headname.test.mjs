/* 名前の無い区画の、名前の候補と天井高（js/headname.js）のテスト。期待値は決まりから手で書いた */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { headNames, toiletNames, tubIn } from '../js/headname.js';
const sq = (i, x, y, w, h, o = {}) => ({ i, area: w * h, cx: x + w / 2, cy: y + h / 2, poly: [[x, y], [x + w, y], [x + w, y + h], [x, y + h]], ...o }), hd = (n, x, y, c) => [{ t: n, x, y }, { t: `CH：≒${c}`, x: x + 1.2, y }], box = (t, x, y) => ({ t, b: [x - 0.2, y - 0.3, x + 0.2, y + 0.3] });

test('縦に2段並ぶ図：見出しは図の上と分かるので、それぞれの下の図に名前と天井高が付く', () => {
  const r = headNames({ faces: [sq(1, 0, 5, 4, 3), sq(2, 0, 1, 4, 3)], texts: [...hd('男子トイレ', 1, 8.4, 2400), ...hd('女子トイレ', 1, 4.4, 2300)], zones: [{ faces: [1] }, { faces: [2] }] });
  assert.deepEqual(r.faces[1], { ch: 2.4, guess: '男子トイレ' }); assert.deepEqual(r.faces[2], { ch: 2.3, guess: '女子トイレ' }); assert.deepEqual(r.zones, { 0: '男子トイレ', 1: '女子トイレ' });
});
test('見出しが上か下か決められない時（どの図も上と下の両方にある）は付けない', () => {
  assert.deepEqual(headNames({ faces: [sq(1, 0, 5, 4, 3)], texts: [...hd('男子トイレ', 1, 8.4, 2400), ...hd('女子トイレ', 1, 4.4, 2300)] }).faces, {});
});
test('自分の名前がある図は、名前を変えない。小さい所（掃除道具入れなど）には天井高だけ', () => {
  const r = headNames({ faces: [sq(1, 0, 5, 4, 3, { name: '倉庫' }), sq(3, 4.1, 5, 1, 1)], texts: hd('男子トイレ', 1, 8.4, 2400) }); assert.deepEqual(r.faces[1], { ch: 2.4 }); assert.deepEqual(r.faces[3], { ch: 2.4 });
});
test('部屋の中に書いてある名前と天井高は、見出しではない', () => { assert.deepEqual(headNames({ faces: [sq(1, 0, 5, 6, 3)], texts: hd('会議室', 1, 6.5, 2500) }).faces, {}); });
test('便所：小便器があれば男子トイレ、便器だけならトイレ。便所の候補の中の便器のある小部屋はブース', () => {
  const F = [sq(1, 0, 0, 5, 3), sq(2, 5, 0, 1, 1.5), sq(3, 10, 0, 2, 2)], r = toiletNames({ faces: F, zones: [{ faces: [1, 2] }], fixtures: [box('urinal', 1, 1), box('toilet', 5.5, 0.8), box('toilet', 11, 1)] });
  assert.equal(r.zones[0], '男子トイレ'); assert.equal(r.faces[1].guess, '男子トイレ'); assert.equal(r.faces[2].guess, '男子トイレ ブース'); assert.equal(r.faces[3].guess, 'トイレ');
});
test('名前のある部屋・浴槽もある所は、便所と言わない', () => {
  const r = toiletNames({ faces: [sq(1, 0, 0, 3, 3, { name: '倉庫' }), sq(2, 5, 0, 2, 2)], zones: [{ name: '倉庫', faces: [1] }], fixtures: [box('toilet', 1, 1), box('toilet', 5.5, 1), box('bath', 6.5, 1)] });
  assert.ok(!r.faces[1]); assert.equal(r.faces[2].guess, '浴室・トイレ');
});

test('浴槽の所が区画から切り取られているユニットバスは「浴室・トイレ」。壁の向こうの浴槽は数えない（担当表46番）', () => {
  const P = [[0, 0], [0.9, 0], [0.9, 1.4], [1.6, 1.4], [1.6, 2], [0, 2]], tub = [0.9, 0, 1.6, 1.4];
  assert.equal(tubIn(tub, P), true); assert.equal(tubIn([1, 0, 1.7, 1.3], P), false, '10cm の壁の向こう'); assert.equal(tubIn([0.1, 0.1, 0.8, 1.4], P), true, '真ん中が中');
  const f = { i: 1, name: '', area: 2.2, poly: P, cx: 0.5, cy: 1 }, wc = { t: 'toilet', b: [0.2, 1.3, 0.6, 2] };
  assert.equal(toiletNames({ faces: [f], fixtures: [wc, { t: 'bath', b: tub }] }).faces[1].guess, '浴室・トイレ'); assert.equal(toiletNames({ faces: [f], fixtures: [wc] }).faces[1].guess, 'トイレ');
});
