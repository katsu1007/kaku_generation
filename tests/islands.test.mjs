import test from 'node:test'; import assert from 'node:assert/strict';
import { absorbIslands } from '../js/islands.js';
const sq = (i, x, y, w, h, extra = {}) => ({ i, area: w * h, poly: [[x, y], [x + w, y], [x + w, y + h], [x, y + h]], ...extra });
/* 20m×10m の事務所の中に、机の島の小さい区画（1㎡）が4つ。まとめて事務所1つにする */
const office = sq(1, 0, 0, 20, 10, { area: 196 });
const cells = [sq(2, 2, 2, 1, 1), sq(3, 4, 2, 1, 1), sq(4, 6, 2, 1, 1), sq(5, 8, 2, 1, 1)];
test('机の島の区画を事務所にまとめる', () => {
  const r = absorbIslands({ faces: [office, ...cells] });
  assert.equal(r.merged.length, 1); assert.equal(r.faces.length, 1);
  assert.equal(r.faces[0].area, 200); assert.deepEqual(r.merged[0].from, [1, 2, 3, 4, 5]);
});
test('中に部屋らしい区画（名前つき）があればまとめない', () => {
  const r = absorbIslands({ faces: [office, ...cells, sq(6, 12, 2, 3, 3, { name: '倉庫' })] });
  assert.equal(r.merged.length, 0);
});
test('扉のある小部屋・便器のある区画はまとめない', () => {
  assert.equal(absorbIslands({ faces: [office, ...cells], open: { 2: [{ ty: 'd', len: 0.8 }] } }).merged.length, 0);
  assert.equal(absorbIslands({ faces: [office, ...cells], fixtures: [{ t: 'toilet', b: [2.2, 2.2, 2.8, 2.8] }] }).merged.length, 0);
});
test('中の区画が3つ以下ならそのまま', () => {
  assert.equal(absorbIslands({ faces: [office, ...cells.slice(0, 3)] }).merged.length, 0);
});
