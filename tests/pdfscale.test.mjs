// PDF の縮尺：寸法の数字と寸法線の長さから縮尺を見る（dimScale）・紙の外の線を切る（clipSeg）（2026-12-22）
import assert from 'node:assert/strict';
import { dimScale, clipSeg, pdfScale } from '../js/pdfvec.js';

const PT = 25.4 / 72;   // 1ポイント＝用紙の mm
/* 1/N の図面の寸法：数字 mm の寸法線（横・縦）と、その上の文字（紙のポイント） */
function dims(N, list, extra = []) {
  const segs = [], texts = [];
  list.forEach(([mm, x, y, vert], i) => { const L = mm / N / PT;
    if (!vert) { segs.push([x, y, x + L, y, 'PDF_C7_W1', false]); texts.push({ t: String(mm), x: x + L / 2 - 6, y: y + 1, h: 5, ang: 0 }); }
    else { segs.push([x, y, x, y + L, 'PDF_C7_W1', false]); texts.push({ t: String(mm), x: x - 1, y: y + L / 2 - 6, h: 5, ang: 90 }); } });
  return { segs: [...segs, ...extra], texts, arcs: [] };
}
const L10 = [[910, 50, 50], [1820, 50, 80], [3640, 50, 110], [2730, 50, 140], [4550, 50, 170], [1365, 400, 50, true], [2275, 450, 50, true], [3185, 500, 50, true], [5460, 550, 50, true], [1200, 600, 50, true]];

// 1/50・1/100・1/80 の図面で、その縮尺が出る
for (const N of [50, 100, 80]) { const r = dimScale(dims(N, L10)); assert.ok(r, '1/' + N + ' が出ない'); assert.equal(r.N, N); assert.equal(r.votes, 10); }

// 寸法が 8 か所より少ない時は決めない
assert.equal(dimScale(dims(50, L10.slice(0, 6))), null);

// 寸法線とは関係の無い線（文字から遠い線・向きの違う線）は使わない
{ const v = dims(50, L10, [[0, 0, 1000, 0, 'PDF_C7_W1', false], [60, 40, 60, 300, 'PDF_C7_W1', false]]); assert.equal(dimScale(v).N, 50); }

// 縮尺がばらばらなら決めない
{ const v = dims(50, L10); v.texts.forEach((t, i) => { if (i % 2) t.t = String(+t.t * 2); }); assert.equal(dimScale(v), null); }   // 半分は 1/100 に見える

// 寸法の数字でない文字（3桁未満・文字入り）は数えない
{ const v = dims(50, L10); v.texts.forEach(t => t.t = 'W' + t.t); assert.equal(dimScale(v), null); }

// 1/80 は図面の文字からも読む
assert.equal(pdfScale([{ t: 'A3 S=1/80' }]), 80);

// 紙の外の線を切る
assert.deepEqual(clipSeg(-10, 5, 110, 5, 100, 100), [0, 5, 100, 5]);
assert.equal(clipSeg(-10, -10, -5, -5, 100, 100), null);
assert.equal(clipSeg(10, 150, 90, 150, 100, 100), null);
assert.deepEqual(clipSeg(10, 10, 20, 20, 100, 100), [10, 10, 20, 20]);
assert.deepEqual(clipSeg(50, 50, 50, 250, 100, 100), [50, 50, 50, 100]);

console.log('pdfscale OK');
