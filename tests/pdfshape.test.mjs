/* PDF の線を1つの形にまとめ直す計算（js/pdfshape.js） */
import assert from 'node:assert/strict';
import { chain, loops } from '../js/pdfshape.js';
const seg = (...a) => ({ seg: a });
/* 四角：4本がつながって最後が最初に戻る＝閉じた形（頂点4つ） */
const q = chain([seg(0, 0, 100, 0), seg(100, 0, 100, 40), seg(100, 40, 0, 40), seg(0, 40, 0, 0)]);
assert.equal(q.closed, true); assert.deepEqual(q.pts, [[0, 0, 0], [100, 0, 0], [100, 40, 0], [0, 40, 0]]);
/* 戻らない道は開いた形（最後の点も入る）。途中で離れていれば1つの形にしない */
const o = chain([seg(0, 0, 50, 0), seg(50, 0, 50, 20)]); assert.equal(o.closed, false); assert.equal(o.pts.length, 3);
assert.equal(chain([seg(0, 0, 50, 0), seg(60, 0, 60, 20)]), null);
/* 円弧はふくらみ（tan(角度/4)）で持つ */
const a = chain([{ arc: { x: 0, y: 0, r: 10, a0: 0, sw: Math.PI } }, seg(-10, 0, 10, 0)]);
assert.equal(a.closed, true); assert.ok(Math.abs(a.pts[0][2] - 1) < 1e-9); assert.equal(a.pts[1][2], 0);
console.log('ok pdfshape');
