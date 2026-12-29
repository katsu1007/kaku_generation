/* 部屋の真ん中の台を部屋に戻す（js/roomisle.js）と、屋外の部屋の名前の決まりのテスト（図面の正解・読み取りの点数ではない） */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mergeIsles } from '../js/roomisle.js';
import { isRoomName } from '../js/reader2/text.js';

const sq = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const room = (o = {}) => ({ i: 1, name: 'ダイニング', area: 20, peri: 18, poly: sq(0, 0, 5, 4), ...o }), table = (o = {}) => ({ i: 2, name: 'リビング', area: 0.84, peri: 3.8, poly: sq(2, 1.5, 3.2, 2.2), ...o });
const T = [{ t: 'リビング', x: 2.6, y: 1.8 }, { t: 'ダイニング', x: 2.6, y: 0.6 }];
const go = (o = {}) => mergeIsles({ faces: [room(), table()], texts: T, ...o });

test('部屋の真ん中の台は、まわりの部屋に戻す。広さは足さず、名前は図面の順でつなぐ。元の区画は split に残る', () => {
  const r = go();
  assert.equal(r.faces.length, 1); assert.equal(r.faces[0].area, 20); assert.equal(r.faces[0].name, 'リビング・ダイニング');
  assert.deepEqual(r.split[r.faces[0].i].faces.map(f => f.i), [1, 2]); assert.deepEqual(r.merged, [{ i: r.faces[0].i, from: [1, 2] }]);
});

test('「BEDROOM 1」の中の「BED1」は、名前に足さない', () => {
  const r = mergeIsles({ faces: [room({ name: 'BEDROOM 1' }), table({ name: 'BED1', area: 2.1, poly: sq(1.5, 1, 3, 2.4) })] });
  assert.equal(r.faces.length, 1); assert.equal(r.faces[0].name, 'BEDROOM 1');
});

test('戻さない：便所など囲いのある所・扉・器具・壁ぎわ・2本線の壁・となりに別の部屋・名前の無い所・手で囲んだ所・対象外', () => {
  const same = (o, m) => assert.equal(go(o).merged.length, 0, m);
  for (const n of ['便所', 'PS', 'EV', '物入', '電話ブース', 'トイレ', '']) same({ faces: [room(), table({ name: n })] }, n);
  same({ open: { 2: [{ ty: 'd', a: [2, 1.5], b: [2.8, 1.5] }] } }, '扉');
  same({ fixtures: [{ t: 'counter', b: [2.2, 1.6, 2.8, 2] }] }, '器具');
  same({ faces: [room(), table({ poly: sq(0, 1.5, 1.2, 2.2) })] }, '壁ぎわ');
  same({ faces: [room({ poly: sq(0, 0, 5, 4) }), table({ i: 3, name: '', area: 1.4, poly: sq(1.9, 1.4, 3.3, 2.3) }), table()] }, '別の区画に囲まれた所');
  same({ faces: [room(), table(), { i: 4, name: '廊下', area: 1, poly: sq(3.21, 1.2, 4, 2.5) }] }, 'となりに別の部屋');
  same({ faces: [room({ hand: true }), table()] }, '手で囲んだ部屋');
  same({ faces: [room({ name: '' }), table()] }, 'まわりに名前が無い');
  same({ skip: i => i === 1 }, '対象外');
  same({ segs: [[2, 1.5, 3.2, 2.2], [2, 2.2, 3.2, 1.5]] }, '×印');
});

test('屋外の部屋の名前：字の全体が同じ時だけ、部屋の名前と見る', () => {
  for (const t of ['屋外テラス', 'テラス', '屋外温泉', '露天風呂', '大浴場']) assert.ok(isRoomName(t), t);
  for (const t of ['テラス席テーブル', '温泉排水', 'テラス床タイル貼り', '屋外機', 'バルコニー', 'ポーチ']) assert.ok(!isRoomName(t), t);
});
