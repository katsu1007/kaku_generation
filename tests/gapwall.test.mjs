import test from 'node:test'; import assert from 'node:assert/strict';
import { dropWallGaps } from '../js/gapwall.js';
/* 壁（2本線・厚み 12cm）が 10cm 横にある扉の無い開口は外す。壁が切れている所（本物の開口）・1本線の見切り・扉は残す */
const wall = [[0, 0, 6, 0], [0, -0.12, 6, -0.12]];
test('壁に沿った開口は外す', () => {
  const open = { 1: [{ ty: 'g', len: 1, a: [2, 0.1], b: [3, 0.1], n: [0, 1] }] };
  const r = dropWallGaps(open, wall); assert.equal(r.n, 1); assert.equal(r.open[1].length, 0);
});
test('壁が切れている所は残す', () => {
  const segs = [[0, 0, 2, 0], [0, -0.12, 2, -0.12], [3, 0, 6, 0], [3, -0.12, 6, -0.12]];
  const open = { 1: [{ ty: 'g', len: 1, a: [2, 0.1], b: [3, 0.1], n: [0, 1] }] };
  assert.equal(dropWallGaps(open, segs).n, 0);
});
test('1本線の見切りは壁と見ない', () => {
  const segs = [[0, 0, 2, 0], [0, -0.12, 2, -0.12], [3, 0, 6, 0], [3, -0.12, 6, -0.12], [2, -0.06, 3, -0.06]];
  const open = { 1: [{ ty: 'g', len: 1, a: [2, 0.0], b: [3, 0.0], n: [0, 1] }] };
  assert.equal(dropWallGaps(open, segs).n, 0);
});
test('扉は見ない', () => {
  const open = { 1: [{ ty: 'd', len: 0.8, a: [2, 0.1], b: [2.8, 0.1], n: [0, 1] }] };
  assert.equal(dropWallGaps(open, wall).n, 0);
});
