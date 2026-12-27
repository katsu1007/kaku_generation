/* 区画の名前の提案（js/reader2/index.js の names）と、家具の札・注記を名前にしない決まり（js/reader2/text.js） */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyzeAll } from '../js/reader2/index.js';
import { cleanRoomName, isLabelName } from '../js/reader2/text.js';
const R = (i, x0, y0, x1, y1, name = '') => ({ i, name, area: (x1 - x0) * (y1 - y0), cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, poly: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]] });

test('家具の札・注記は名前から外す', () => {
  assert.ok(isLabelName('受付ｶｳﾝﾀｰ 下部：地袋')); assert.ok(isLabelName('※廊下')); assert.ok(!isLabelName('受付スペース'));
  assert.equal(cleanRoomName('レジカウンター・客席'), '客席'); assert.equal(cleanRoomName('廊下・※廊下'), '廊下'); assert.equal(cleanRoomName('受付カウンター'), ''); assert.equal(cleanRoomName('洗面・脱衣室'), '洗面・脱衣室');
  /* 部屋の中の物の札は、ほかの部屋の名前とつながっている時だけ外す */
  assert.equal(cleanRoomName('便所・トイレブース'), '便所'); assert.equal(cleanRoomName('冷蔵庫・厨房'), '厨房'); assert.equal(cleanRoomName('冷蔵庫'), '冷蔵庫'); assert.equal(cleanRoomName('0・1歳児室'), '0・1歳児室'); assert.equal(cleanRoomName('手洗い・便所'), '便所'); assert.equal(cleanRoomName('手洗い場'), '手洗い場');
});

test('名前が家具の札だけの区画には、中に書いてある部屋の名前を出す', () => {
  const N = analyzeAll({ faces: [R(1, 0, 0, 8, 6, '受付カウンター 下部:地袋')], texts: [{ t: '受付ｶｳﾝﾀｰ 下部：地袋', x: 2, y: 3 }, { t: '受付スペース', x: 5, y: 4 }] }).names;
  assert.equal(N[1], '受付スペース');
});

test('名前が2つ以上ある時は、天井高がすぐ下に書いてある物。1つに決まらない時は今まで通り', () => {
  const faces = [R(1, 0, 0, 12, 9)], T = [{ t: '事務スペース', x: 4, y: 6 }, { t: '応接スペース', x: 2, y: 3 }, { t: '相談スペース', x: 9, y: 3 }];
  assert.equal(analyzeAll({ faces, texts: [...T, { t: 'CH2635', x: 4, y: 5.7 }] }).names[1], '事務スペース');
  assert.equal(analyzeAll({ faces, texts: T }).names[1], undefined);
  assert.equal(analyzeAll({ faces, texts: T.slice(0, 2) }).names[1], '事務スペース・応接スペース');
});

test('「1年1組」「用具庫」「サロン」も名前になる', () => {
  for (const t of ['1年1組', '用具庫', 'サロン']) assert.equal(analyzeAll({ faces: [R(1, 0, 0, 6, 5)], texts: [{ t, x: 3, y: 3 }] }).names[1], t);
});
