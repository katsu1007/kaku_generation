/* 全部ガラスの自動ドア（js/glassdoor.js）の決まりのテスト。線の寸法から手で書いた期待値（図面の正解・読み取りの点数ではない） */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { glassDoors, glassOpenings } from '../js/glassdoor.js';

/* 風除室 4×2.5m。下の辺（y=0）に、枠の2本線（間 6cm）・真ん中の印・左右 1m ずつの動かないガラスと、真ん中 2m の動く扉 */
const frame = (y, o = {}) => [[0, y, 4, y], [0, y - 0.06, 4, y - 0.06], ...(o.tick === false ? [] : [[2, y - 0.4, 2, y + 0.34]]), ...(o.cut === false ? [] : [[0.02, y - 0.03, 1, y - 0.03], [o.odd ? 2.6 : 3, y - 0.03, 3.98, y - 0.03]])];
const walls = [[0, 0, 0, 2.5], [4, 0, 4, 2.5], [0, 2.5, 4, 2.5]], P = [[0.01, 0.01], [3.99, 0.01], [3.99, 2.49], [0.01, 2.49]], F = [{ i: 7, name: '風除室', area: 9.9, poly: P }];

test('枠の2本線・真ん中の印・左右対称の割り付けが全部そろった所だけを、自動ドアと見る', () => {
  assert.equal(glassDoors([...walls, ...frame(0)]).length, 1);
  assert.equal(glassDoors([...walls, ...frame(0, { tick: false })]).length, 0, '印が無い（窓）');
  assert.equal(glassDoors([...walls, ...frame(0, { cut: false })]).length, 0, '割り付けが無い（窓）');
  assert.equal(glassDoors([...walls, ...frame(0, { odd: true })]).length, 0, '左右がそろわない');
  assert.equal(glassDoors([...walls, ...frame(0)], [[1, 0]]).length, 0, '開き戸の吊元がある');
});

test('自動ドアは端から端まで開口にする。重なる今の扉・開口は入れ替えて、二重に引かない', () => {
  const old = { 7: [{ ty: 'd', len: 2, a: [1, 0], b: [3, 0], n: [0, -1] }, { ty: 'd', len: 0.8, a: [0, 1], b: [0, 1.8], n: [-1, 0] }] };
  const r = glassOpenings({ faces: F, open: old, segs: [...walls, ...frame(0)] }); assert.equal(r.n, 1);
  assert.equal(r.open[7].length, 2); const g = r.open[7].find(q => q.glass); assert.equal(g.ty, 'g'); assert.ok(Math.abs(g.len - 3.98) < 0.02); assert.ok(g.n[1] < 0, '外を向く');
  assert.ok(r.open[7].some(q => q.ty === 'd' && q.len === 0.8), 'ほかの扉は残す'); assert.equal(old[7].length, 2, '元の入れ物は変えない');
  assert.equal(glassOpenings({ faces: F, open: old, segs: [...walls, ...frame(0)], off: { 7: true } }).n, 0, '対象外の区画');
  assert.equal(glassOpenings({ faces: F, open: old, segs: walls }).open, old);
});
