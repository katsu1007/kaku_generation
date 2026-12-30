/* 部屋の名前と器具の食い違いのテスト。実行：node tests/roomcheck.test.mjs */
import test from 'node:test';
import assert from 'node:assert/strict';
import { kindsOfName, roomFixtureGaps } from '../js/roomcheck.js';

const K = n => kindsOfName(n).map(k => k.key).join('+');
test('部屋の名前から、あるはずの器具', () => {
  ['男子トイレ', '多目的ＷＣ', '女子便所', '化粧室', 'WC', 'WC2', 'Restroom', 'MEN'].forEach(n => assert.equal(K(n), 'toilet', n));
  ['浴室（UB)', '屋外温泉', 'ユニットバス'].forEach(n => assert.equal(K(n), 'bath', n));
  ['洗面脱衣室', '洗面化粧室'].forEach(n => assert.equal(K(n), 'basin', n));
  ['LDK', '給湯室', '湯沸室', 'キッチン'].forEach(n => assert.equal(K(n), 'kitchen', n));
  assert.equal(K('洗面・トイレ'), 'toilet+basin');
  /* 器具を置く部屋ではない名前・別の言葉の一部 */
  ['便所前室', 'トイレ前廊下', '掃除用具庫', 'シャワー室', '〇〇ビル 2階トイレ改修工事', 'MENU', '洗面化粧台', '洗面カウンター', '洋式便器', '事務室', '脱衣室', '', null].forEach(n => assert.equal(K(n), '', String(n)));
});
test('部屋の四角の中で見る（浴槽の分だけ床が切り抜かれていても、部屋の中と見る）', () => {
  /* 右半分が浴槽で切り抜かれたコの字の床。浴槽の真ん中は区画の外 */
  const faces = [{ i: 5, poly: [[0, 0], [3, 0], [3, 0.4], [1, 0.4], [1, 1.6], [3, 1.6], [3, 2], [0, 2]] }], rooms = [{ id: 'r', name: '浴室', faces: [5] }];
  assert.deepEqual(roomFixtureGaps({ rooms, faces, fixtures: [{ t: 'bath', b: [1.2, 0.5, 2.8, 1.5] }] }), []);
  assert.deepEqual(roomFixtureGaps({ rooms, faces, fixtures: [{ t: 'counter', b: [0.2, 0.5, 0.8, 1.5] }] }).map(g => [g.room.id, g.kind, g.off]), [['r', 'bath', false]]);
  /* 図の見出しの帯のように細い所は見ない */
  const g = h => roomFixtureGaps({ rooms, faces: [{ i: 5, poly: [[0, 0], [5, 0], [5, h], [0, h]] }], fixtures: [] }).length; assert.deepEqual([g(0.5), g(0.8)], [0, 1]);
  /* 区画が分からない部屋は出さない */
  assert.deepEqual(roomFixtureGaps({ rooms: [{ id: 'r', name: '浴室', faces: [9] }], faces, fixtures: [] }), []);
});
test('便所の通路だけを部屋にした時は、同じ候補のブースの便器も見る', () => {
  const sq = (i, x, w) => ({ i, poly: [[x, 0], [x + w, 0], [x + w, 2], [x, 2]] }), faces = [sq(1, 0, 1), sq(2, 1, 1), sq(3, 5, 1)], fixtures = [{ t: 'toilet', b: [1.3, 0.8, 1.7, 1.5] }];
  const rooms = [{ id: 'r', name: '女子便所', faces: [1] }], n = zones => roomFixtureGaps({ rooms, faces, fixtures, zones }).length;
  assert.equal(n([]), 1); assert.equal(n([{ name: '女子便所', faces: [1, 2] }]), 0);
  /* 別の候補の便器では消えない */
  assert.equal(n([{ name: '女子便所', faces: [1] }, { name: '男子便所', faces: [2] }]), 1);
});
test('LDK の隣の区画（線1本で接している）にキッチンがあれば言わない。壁の向こう・便所の手洗いでは消えない', () => {
  const sq = (a, b, c, d) => [[a, b], [c, b], [c, d], [a, d]], rooms = [{ id: 'r', name: 'LDK', faces: [1] }], n = (x, t, extra = {}) => roomFixtureGaps({ rooms, faces: [{ i: 1, poly: sq(0, 0, 4, 4) }, { i: 2, poly: sq(x, 0, x + 2, 3) }], fixtures: [{ t, b: [x + 0.3, 0.3, x + 1.5, 0.9], ...extra }] }).length;
  assert.equal(n(4, 'kitchen'), 0); assert.equal(n(4.02, 'kitchen'), 0);
  assert.equal(n(4.12, 'kitchen'), 1, '壁の向こう'); assert.equal(n(4, 'sink'), 1, '手洗い'); assert.equal(n(4, 'kitchen', { off: true }), 1, '使わない図の中');
  /* 角だけで接する区画・便所の名前の部屋には使わない */
  assert.equal(roomFixtureGaps({ rooms, faces: [{ i: 1, poly: sq(0, 0, 4, 4) }, { i: 2, poly: sq(4, 3.5, 6, 6) }], fixtures: [{ t: 'kitchen', b: [4.3, 4.5, 5.5, 5.1] }] }).length, 1);
  assert.equal(roomFixtureGaps({ rooms: [{ id: 'w', name: 'WC', faces: [1] }], faces: [{ i: 1, poly: sq(0, 0, 4, 4) }, { i: 2, poly: sq(4, 0, 6, 3) }], fixtures: [{ t: 'toilet', b: [4.3, 0.3, 4.7, 1] }] }).length, 1);
});
