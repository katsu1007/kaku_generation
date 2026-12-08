// 使わない図の中の区画（js/sheets.js の unusedSheetOf）：新しい部屋・見積に入れないための判定。図面は数字だけの作り物（お客さんの図面は使わない）
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sheetsOf, unusedSheetOf } from '../js/sheets.js';

const now = { kind: 'now', title: '現況図', box: [0, 10, 10, 20] }, plan = { kind: 'plan', title: '改修図', box: [0, 0, 10, 9] };
const dwg = (use) => ({ analysis: { sheets: [now, plan] }, ...(use ? { sheetUse: use } : {}) });
const inNow = { i: 1, cx: 5, cy: 15 }, inPlan = { i: 2, cx: 5, cy: 5 }, outside = { i: 3, cx: 50, cy: 50 };

test('今の図と改修の図が両方ある時、今の図の中の区画は使わない図の中', () => {
  const d = dwg();
  assert.equal(unusedSheetOf(d, inNow).title, '現況図');
  assert.equal(unusedSheetOf(d, inPlan), null);
  assert.equal(unusedSheetOf(d, outside), null);
});
test('使う図に戻すと、その図の区画は選べる', () => {
  const d = dwg(), key = sheetsOf(d).find(x => x.kind === 'now').key;
  d.sheetUse = { [key]: true };
  assert.equal(unusedSheetOf(d, inNow), null);
});
test('改修の図を使わないにすると、その中の区画が外れる', () => {
  const d = dwg(), S = sheetsOf(d);
  d.sheetUse = { [S.find(x => x.kind === 'plan').key]: false };
  assert.equal(unusedSheetOf(d, inPlan).title, '改修図');
});
test('図が1つだけ・図が無い・区画の真ん中が無い時は外さない', () => {
  assert.equal(unusedSheetOf({ analysis: { sheets: [now] } }, inNow), null);
  assert.equal(unusedSheetOf({}, inNow), null);
  assert.equal(unusedSheetOf(dwg(), { i: 4 }), null);
  assert.equal(unusedSheetOf(dwg(), null), null);
});
