/* PDF の「紙で見えている線」だけを残す計算（js/pdfsee.js） */
import assert from 'node:assert/strict';
import { shapeOf, inShape, both, clipTo, hideUnder, visibleLines } from '../js/pdfsee.js';
const I = [1, 0, 0, 1, 0, 0], box = (x0, y0, x1, y1) => shapeOf([0, x0, y0, 1, x1, y0, 1, x1, y1, 1, x0, y1, 4], I), r3 = L => L.map(s => s.slice(0, 4).map(v => Math.round(v * 1000) / 1000));
/* 四角の切り抜き：外の分が切れる。全部外なら無くなる。全部中なら元のまま */
const B = box(10, 10, 50, 30); assert.equal(B.rect, true);
assert.deepEqual(r3(clipTo([0, 20, 100, 20], [B])), [[10, 20, 50, 20]]);
assert.deepEqual(clipTo([0, 40, 100, 40], [B]), []);
const inner = [12, 12, 40, 25]; assert.equal(clipTo(inner, [B])[0], inner);
/* L字の切り抜き：くぼんだ所で2つに分かれる。三角も同じ */
const U = shapeOf([0, 0, 0, 1, 30, 0, 1, 30, 20, 1, 20, 20, 1, 20, 10, 1, 10, 10, 1, 10, 20, 1, 0, 20, 4], I);
assert.deepEqual(r3(clipTo([-5, 15, 40, 15], [U])), [[0, 15, 10, 15], [20, 15, 30, 15]]);
/* 塗りの下の線：中だけ隠れる。ふちの上の線（塗りの輪郭と同じ線）は残る */
assert.deepEqual(r3(hideUnder([0, 20, 100, 20], B)), [[0, 20, 10, 20], [50, 20, 100, 20]]);
const rim = [10, 10, 50, 10]; assert.deepEqual(hideUnder(rim, B), [rim]);
/* 穴のある形（偶奇）：穴の中は塗られていない */
const H = shapeOf([0, 0, 0, 1, 30, 0, 1, 30, 30, 1, 0, 30, 4, 0, 10, 10, 1, 20, 10, 1, 20, 20, 1, 10, 20, 4], I, true);
assert.equal(inShape(H, 5, 5), true); assert.equal(inShape(H, 15, 15), false); assert.equal(inShape(H, 0, 15), null);
/* 切り抜かれた塗りは、切り抜きの中だけ隠す */
assert.deepEqual(r3(hideUnder([0, 20, 100, 20], both(B, [box(0, 0, 30, 100)]))), [[0, 20, 10, 20], [30, 20, 100, 20]]);
assert.equal(both(B, [box(60, 0, 80, 100)]), null);
/* 描いた順：先の線は隠れ、後の線は隠れない。円弧は、全部隠れたら消え、一部なら線になる */
const V = visibleLines(); V.add([[0, 20, 100, 20]], [{ x: 30, y: 20, r: 3, a0: 0, sw: 1.5 }, { x: 10, y: 20, r: 5, a0: 0, sw: 6.28 }, { x: 200, y: 20, r: 5, a0: 0, sw: 3 }], 'A', false, []);
V.cover(B); V.add([[0, 25, 100, 25]], [], 'B', false, []);
assert.deepEqual(r3(V.segs().filter(s => s[4] === 'A' && Math.abs(s[1] - 20) < 1e-6 && Math.abs(s[3] - 20) < 1e-6 && Math.abs(s[2] - s[0]) > 5)), [[0, 20, 10, 20], [50, 20, 100, 20]]);
assert.deepEqual(r3(V.segs().filter(s => s[4] === 'B')), [[0, 25, 100, 25]]);
assert.equal(V.arcs().length, 1); assert.equal(V.arcs()[0].x, 200);
assert.ok(V.segs().some(s => s[4] === 'A' && s[0] < 10 && s[1] !== 20));
console.log('ok pdfsee');
