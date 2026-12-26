/* 仕上げ表の見分け（js/reader2/frame.js の finishTables）のテスト。期待値は決まりから手で書いた */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { finishTables, analyze } from '../js/reader2/frame.js';
const rows = ys => ys.map(y => [0, y, 8, y]), head = [{ t: '床', x: 3, y: 2.75 }, { t: '壁', x: 5, y: 2.75 }, { t: '天井', x: 7, y: 2.75 }];
test('床・壁・天井の見出しと同じ幅の罫線がそろえば表', () => {
  const r = finishTables(rows([0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5]), head); assert.equal(r.length, 1); assert.deepEqual(r[0].box.map(v => +v.toFixed(2)), [0, 0, 8, 3.5]);
});
test('器具がある所・罫線が足りない所・見出しがそろわない所は表と見ない', () => {
  const S = rows([0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5]);
  assert.equal(finishTables(S, head, [[4, 1]]).length, 0);
  assert.equal(finishTables(rows([2.5, 3]), head).length, 0);
  assert.equal(finishTables(S, head.slice(0, 2)).length, 0);
  assert.equal(finishTables(S, [{ t: '床', x: 3, y: 1 }, { t: '壁', x: 3, y: 2 }, { t: '天井', x: 3, y: 3 }]).length, 0);
});
test('表の見出しの段に部屋の名前があっても、部屋にしない', () => {
  const face = (i, y0, y1) => ({ i, area: 8 * (y1 - y0), poly: [[0, y0], [8, y0], [8, y1], [0, y1]] });
  const A = analyze({ segs: rows([0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5]), faces: [face(1, 3, 3.5), { i: 2, area: 20, poly: [[10, 0], [15, 0], [15, 4], [10, 4]] }], texts: [...head, { t: '応接室', x: 4, y: 3.25 }, { t: '事務室', x: 12, y: 2 }] });
  assert.equal(A.marks[1].s, 'out'); assert.equal(A.marks[1].type, 'table'); assert.ok(!A.marks[2]);
});
