/* 「工事対象外」と書いてある囲いの切り分け（js/exclzone.js）。決まりはかつが決めた物（2026-12-24）。形は決まりを確かめるための四角だけ */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cutExcluded, exclBoxes, isExcl } from '../js/exclzone.js';
import { outOfScope } from '../js/outscope.js';
const R = (i, x0, y0, x1, y1, name = '') => ({ i, no: i + 1, name, area: (x1 - x0) * (y1 - y0), peri: 2 * (x1 - x0 + y1 - y0), cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, poly: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]] });
const X = (x0, y0, x1, y1) => [[x0, y0, x1, y1], [x0, y1, x1, y0]], near = (a, b, e = 0.3) => assert.ok(Math.abs(a - b) <= e, a + ' ≠ ' + b);

test('「工事対象外」の字だけを見る。注意書きは使わない', () => {
  for (const t of ['工事対象外', 'ﾋﾞﾆﾙｶｰﾃﾝ内工事対象外', '対象外範囲', '工事範囲外']) assert.ok(isExcl(t), t);
  for (const t of ['※ﾋﾞﾆﾙｶｰﾃﾝ内部は工事対象外', '対象', '工事']) assert.ok(!isExcl(t), t);
});

test('部屋の隅の×印の囲いを、カーテンの線まで広げて切り分ける。残りの部屋では、切り分けた所を扉の無い開口にする', () => {
  /* 10×8m の部屋の右上の隅に 4×3m の×印。カーテンの線は、×印の 20cm 外 */
  const room = R(1, 0, 0, 10, 8, '作業場'), segs = [...X(6, 5, 9.9, 7.9), [5.8, 4.8, 5.8, 8], [5.8, 4.8, 10, 4.8]], texts = [{ t: '工事対象外', x: 7.5, y: 6 }, { t: '作業場', x: 2, y: 2 }];
  assert.deepEqual(exclBoxes(segs, texts).map(z => z.box), [[5.8, 4.8, 9.9, 7.9]]);
  const r = cutExcluded({ faces: [room], open: { 1: [{ ty: 'd', len: 0.8, a: [2, 0], b: [2.8, 0], n: [0, -1] }] }, segs, texts });
  assert.equal(r.cuts.length, 1); assert.equal(r.miss.length, 0);
  const A = r.faces.find(f => f.i === 1), B = r.faces.find(f => f.excl);
  near(B.area, 4.2 * 3.2); near(A.area, 80 - 4.2 * 3.2); near(A.area + B.area, 80, 0.01); assert.equal(A.name, '作業場'); assert.equal(B.name, '');
  near(A.peri, 36, 0.3);
  assert.equal(r.open[1].filter(o => o.ty === 'd').length, 1);
  near(r.open[1].filter(o => o.cut).reduce((s, o) => s + o.len, 0), 4.2 + 3.2, 0.2);
  assert.deepEqual(Object.fromEntries(Object.entries(outOfScope({ faces: r.faces, texts })).map(([k, m]) => [k, m.type])), { [B.i]: 'excl' });
});

test('×印が無い時は切り分けずに知らせる。その字だけの閉じた区画は対象外の印', () => {
  const texts = [{ t: '工事対象外', x: 7.5, y: 6 }, { t: '作業場', x: 2, y: 2 }], r = cutExcluded({ faces: [R(1, 0, 0, 10, 8, '作業場')], segs: [], texts });
  assert.equal(r.cuts.length, 0); assert.equal(r.miss.length, 1); assert.equal(r.miss[0].i, 1);
  assert.deepEqual(outOfScope({ faces: [R(1, 0, 0, 10, 8, '作業場')], texts }), {});
  assert.equal(outOfScope({ faces: [R(1, 0, 0, 5, 8, '作業場'), R(2, 5, 0, 10, 8)], texts })[2].type, 'excl');
});

test('囲いが区画ぜんぶの時は、切り分けずに区画ごと対象外', () => {
  const r = cutExcluded({ faces: [R(1, 0, 0, 4, 3)], segs: X(0.1, 0.1, 3.9, 2.9), texts: [{ t: '工事対象外', x: 2, y: 1.2 }] });
  assert.equal(r.faces.length, 1); assert.ok(r.faces[0].excl); assert.equal(r.faces[0].area, 12);
});
