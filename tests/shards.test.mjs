/* 線1本だけで部屋から切れている小さい所を戻す・器具の中だけの区画をまわりの部屋に入れる（js/shards.js）の決まりのテスト。
 * 期待値は決まりと四角の寸法から手で書いた（図面の正解・読み取りの点数ではない） */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mergeShards, mergeInFixture, mergeSwing, swingOnly, mergeThrough } from '../js/shards.js';

const sq = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const box = (x0, y0, x1, y1) => [[x0, y0, x1, y0], [x1, y0, x1, y1], [x1, y1, x0, y1], [x0, y1, x0, y0]];
const near = (v, t, e, m) => assert.ok(Math.abs(v - t) <= e, `${m}：${v}（${t} ± ${e}）`);
/* 和室 4×3m。右の端 1m が、畳の線1本で切れて別の区画になっている */
const L = [3, 0, 3, 3], segs = [...box(0, 0, 4, 3), ...box(-0.15, -0.15, 4.15, 3.15), L];
const room = (o = {}) => ({ i: 0, name: '和室', area: 8.9, peri: 12, poly: sq(0.01, 0.01, 2.99, 2.99), ...o }), shard = (o = {}) => ({ i: 1, name: '', area: 2.9, peri: 8, poly: sq(3.01, 0.01, 3.99, 2.99), ...o });
const run = (o = {}) => mergeShards({ faces: [room(), shard()], segs, ...o });

test('線1本だけで切れた、名前の無い小さい所は部屋に戻す。元の区画は split に残す', () => {
  const r = run(); assert.equal(r.merged.length, 1);
  const f = r.faces.find(q => q.i === r.merged[0].i); assert.equal(f.name, '和室'); near(f.area, 11.9, 0.25, '床'); assert.equal(r.faces.length, 1);
  assert.deepEqual(r.split[f.i].faces.map(q => q.i).sort(), [0, 1]);
});

test('壁（2本線・15cm）をはさむ所は戻さない', () => {
  const r = mergeShards({ faces: [room(), shard({ poly: sq(3.16, 0.01, 3.99, 2.99), area: 2.5 })], segs: [...segs, [3.15, 0, 3.15, 3]] });
  assert.equal(r.merged.length, 0);
});

test('名前・扉・器具・PS の字・部屋の名前の字・対象外の印がある所は戻さない', () => {
  assert.equal(run({ faces: [room(), shard({ name: '物入' })] }).merged.length, 0, '名前');
  assert.equal(run({ open: { 1: [{ ty: 'd', len: 0.8, a: [4, 1], b: [4, 1.8], n: [1, 0] }] } }).merged.length, 0, '扉');
  assert.equal(run({ fixtures: [{ t: 'sink', b: [3.3, 1, 3.7, 1.4] }] }).merged.length, 0, '器具');
  assert.equal(run({ texts: [{ t: 'PS', x: 3.5, y: 1.5 }] }).merged.length, 0, 'PS');
  assert.equal(run({ texts: [{ t: '倉庫', x: 3.5, y: 1.5 }] }).merged.length, 0, '部屋の名前の字');
  assert.equal(run({ marks: { 1: { s: 'out', type: 'ps' } } }).merged.length, 0, '対象外の印');
  assert.equal(run({ off: { 1: true } }).merged.length, 0, '区画ではない');
});

test('便所の仕切り（線1本のブース）は戻さない', () => {
  assert.equal(run({ faces: [room({ name: '男子便所' }), shard()] }).merged.length, 0, '便所の名前');
  assert.equal(run({ fixtures: [{ t: 'toilet', b: [2.4, 1, 2.8, 1.7] }] }).merged.length, 0, '便器のそば');
});

test('両側に部屋がある所・階段の字のそばは戻さない', () => {
  const o = { i: 2, name: '洋室', area: 8.9, peri: 12, poly: sq(4.01, 0.01, 6.99, 2.99) };
  assert.equal(mergeShards({ faces: [room(), shard(), o], segs: [...box(0, 0, 7, 3), L, [4, 0, 4, 3]] }).merged.length, 0, 'どちらの部屋か決まらない');
  assert.equal(run({ texts: [{ t: 'UP', x: 3.5, y: 1.5 }] }).merged.length, 0, 'UP の字');
});

test('浴槽の内側だけの区画は、まわりの浴室に入れて名前も移す。広さは足さない', () => {
  const bath = { t: 'bath', b: [0.1, 0.1, 0.9, 1.4] }, inn = { i: 3, name: '浴室', area: 0.66, peri: 3.5, poly: sq(0.2, 0.2, 0.8, 1.3) };
  const body = { i: 4, name: '', area: 2.1, peri: 6, poly: [[0.95, 0.05], [1.8, 0.05], [1.8, 2], [0.05, 2], [0.05, 1.45], [0.95, 1.45]] };
  const r = mergeInFixture({ faces: [body, inn], fixtures: [bath], open: { 4: [{ ty: 'd', len: 0.7 }], 3: [{ ty: 'g', len: 0.5 }] } });
  assert.equal(r.merged.length, 1); assert.equal(r.faces.length, 1);
  assert.equal(r.faces[0].name, '浴室'); assert.equal(r.faces[0].area, 2.1); assert.deepEqual(r.open[r.faces[0].i].map(q => q.ty), ['d'], '器具の中の開口は使わない');
  assert.deepEqual(r.split[r.faces[0].i].faces.map(q => q.i), [4, 3]);
});

test('器具の外にも広がる区画・図枠の大きい区画には入れない', () => {
  const bath = { t: 'bath', b: [0.1, 0.1, 0.9, 1.4] }, body = { i: 4, name: '', area: 2.1, peri: 6, poly: [[0.95, 0.05], [1.8, 0.05], [1.8, 2], [0.05, 2], [0.05, 1.45], [0.95, 1.45]] };
  assert.equal(mergeInFixture({ faces: [body, { i: 3, name: '', area: 2.2, peri: 6, poly: sq(0.1, 0.1, 0.9, 2.9) }], fixtures: [bath] }).merged.length, 0, '器具の外にも広がる');
  assert.equal(mergeInFixture({ faces: [{ i: 5, name: '', area: 900, peri: 120, poly: sq(-15, -15, 15, 15) }, { i: 3, name: '', area: 0.66, peri: 3.5, poly: sq(0.2, 0.2, 0.8, 1.3) }], fixtures: [bath] }).merged.length, 0, '図枠');
});

/* 便所 4×3m の奥 0.5m が、小便器の前の見切りの線 1本で切れている（かつの決まり「小便器・洗面台・流しの下も、その部屋の床」） */
const K = [0, 2.5, 4, 2.5], segK = [...box(0, 0, 4, 3), ...box(-0.15, -0.15, 4.15, 3.15), K], ur = [{ t: 'urinal', b: [0.6, 2.6, 1, 2.98] }, { t: 'urinal', b: [1.6, 2.6, 2, 2.98] }];
const wc = { i: 0, name: '男子便所', area: 9.9, peri: 13, poly: sq(0.01, 0.01, 3.99, 2.49) }, strip = (o = {}) => ({ i: 1, name: '', area: 1.9, peri: 9, poly: sq(0.01, 2.51, 3.99, 2.99), ...o });
const runK = (o = {}) => mergeShards({ faces: [wc, strip()], segs: segK, fixtures: ur, ...o });

test('小便器・洗面台だけが並ぶ細い帯は、便所の床に入れる。便器のある所・扉のある所・壁の向こう・名前のある所は入れない', () => {
  const r = runK(); assert.equal(r.merged.length, 1); const f = r.faces[0]; assert.equal(f.name, '男子便所'); near(f.area, 11.8, 0.1, '床');
  assert.equal(runK({ fixtures: [{ t: 'counter', b: [0.5, 2.55, 2, 2.98] }] }).merged.length, 1, '洗面台');
  assert.equal(runK({ fixtures: [...ur, { t: 'toilet', b: [3, 2.55, 3.4, 2.98] }] }).merged.length, 0, '便器');
  assert.equal(runK({ fixtures: [] }).merged.length, 0, '器具の無い便所の切れ端は今まで通り');
  assert.equal(runK({ open: { 1: [{ ty: 'd', len: 0.7, a: [1, 2.5], b: [1.7, 2.5], n: [0, -1] }] } }).merged.length, 0, '扉');
  assert.equal(runK({ texts: [{ t: 'PS', x: 3, y: 2.7 }] }).merged.length, 0, 'PS');
  assert.equal(runK({ faces: [wc, strip({ poly: sq(0.01, 2.62, 3.99, 2.99), area: 1.5 })], segs: [...segK, [0, 2.61, 4, 2.61]] }).merged.length, 0, '2本線の壁の向こう');
  assert.equal(runK({ faces: [{ ...wc, poly: sq(0.01, 0.01, 1.99, 2.49), area: 4.9 }, { ...wc, i: 2, name: '女子便所', poly: sq(2.01, 0.01, 3.99, 2.49), area: 4.9 }, strip()] }).merged.length, 0, '2つの部屋に半分ずつ');
});

/* 洗面所 2×2m の右上の角の扉（吊元 (2,2)・半径 0.8・部屋の中へ振れる）。上の 0.5m が、開いた扉の線で切れて別の区画になっている */
const Q = { c: [2, 2], r: 0.8, m: [2 - 0.8 * Math.SQRT1_2, 2 - 0.8 * Math.SQRT1_2] };
const wash = [{ i: 0, name: '洗面所', area: 3, poly: sq(0, 0, 2, 1.45) }, { i: 1, name: '', area: 1, poly: sq(0, 1.5, 2, 2) }];
const D2 = { 0: [{ ty: 'g', len: 2, a: [0, 1.45], b: [2, 1.45], n: [0, 1] }], 1: [{ ty: 'd', len: 0.8, a: [1.2, 2], b: [2, 2], n: [0, 1] }, { ty: 'g', len: 2, a: [2, 1.5], b: [0, 1.5], n: [0, -1] }] };
test('扉の振れる所が2つの区画にまたがる時は1つの部屋にし、間の開口は外して、扉は残す', () => {
  const X = mergeSwing({ faces: wash, open: D2, doors: [Q] }), f = X.faces[0];
  assert.equal(X.faces.length, 1); near(f.area, 4, 0.15, '広さ'); assert.equal(f.name, '洗面所'); assert.deepEqual(X.open[f.i].map(r => r.ty), ['d']); assert.equal(X.split[f.i].faces.length, 2);
});
test('まとめない：扉が無い・小さい方に器具がある（便器のブース）・部屋の名前が違う・対象外の印・振れる所が片方にしか入っていない', () => {
  const no = o => assert.equal(mergeSwing({ faces: wash, open: D2, doors: [Q], ...o }).merged.length, 0);
  no({ doors: [] }); no({ fixtures: [{ t: 'toilet', b: [0.2, 1.55, 0.6, 1.95] }] }); no({ faces: [wash[0], { ...wash[1], name: '物入' }] }); no({ marks: { 1: { s: 'out', type: 'ps' } } }); no({ doors: [{ ...Q, m: [2 - 0.8 * Math.SQRT1_2, 2 + 0.8 * Math.SQRT1_2] }] });
});
test('外へ開く扉の円弧だけで囲まれた区画は部屋ではない。扉のある普通の小さい部屋・名前のある所は残す', () => {
  const arc = [[2, 2]]; for (let t = 0; t <= 12; t++) { const a = Math.PI + t / 12 * Math.PI / 2; arc.push([2 + 0.8 * Math.cos(a), 2 + 0.8 * Math.sin(a)]); }
  assert.deepEqual(swingOnly({ faces: [{ i: 5, area: 0.5, poly: arc }, { i: 6, area: 1.44, poly: sq(0.8, 0.8, 2, 2) }], doors: [Q] }), [5]);
  assert.deepEqual(swingOnly({ faces: [{ i: 5, area: 0.5, name: 'PS', poly: arc }], doors: [Q] }), []);
});

/* 梁の線：廊下（0〜6 × 0〜1）と（0〜6 × 1〜2）の境の線 y 1 が、壁の向こうの部屋（6.15〜10 × -1〜3）の中まで続いている */
const beam = (x1 = 9, o = {}) => mergeThrough({ faces: [{ i: 0, name: '廊下', area: 5.9, peri: 14, poly: sq(0.01, 0.01, 5.99, 0.99), ...o.a }, { i: 1, name: '', area: 5.9, peri: 14, poly: sq(0.01, 1.01, 5.99, 1.99), ...o.b }, { i: 2, name: '部屋', area: 15.3, peri: 16, poly: sq(6.15, -1, 10, 3) }], segs: [...box(0, 0, 6, 2), ...box(6.15, -1, 10, 3), [0, 1, x1, 1]], ...o.r });
test('となりの部屋の床の真ん中まで続く1本線（梁の線）で切れた部屋は、1つに戻す', () => {
  const r = beam(); assert.equal(r.merged.length, 1); const f = r.faces.find(q => q.i === r.merged[0].i); assert.equal(f.name, '廊下'); near(f.area, 11.8, 0.1, '床'); near(Math.max(...f.poly.map(p => p[1])) - Math.min(...f.poly.map(p => p[1])), 1.98, 0.1, '奥行'); assert.deepEqual(r.split[f.i].faces.map(q => q.i), [0, 1]);
});
test('梁の線：線が部屋の境で終わる・名前が違う・便器がある・境に扉がある・対象外の印がある時は、そのまま', () => {
  assert.equal(beam(6).merged.length, 0, '境で終わる線'); assert.equal(beam(9, { b: { name: '物入' } }).merged.length, 0, '名前');
  assert.equal(beam(9, { r: { fixtures: [{ t: 'toilet', b: [1, 1.2, 1.4, 1.8] }] } }).merged.length, 0, '便器');
  assert.equal(beam(9, { r: { open: { 0: [{ ty: 'd', len: 0.8, a: [1, 1], b: [1.8, 1], n: [0, 1] }] } } }).merged.length, 0, '扉');
  assert.equal(beam(9, { r: { marks: { 1: { s: 'out', type: 'stair' } } } }).merged.length, 0, '対象外');
});
test('部屋をいくつも囲む区画（図枠の内側）が接していても、机の形の区画は部屋の床に戻す', () => {
  const F = [{ i: 0, name: '事務室', area: 11, peri: 14, poly: [[0, 0], [4, 0], [4, 3], [2, 3], [2, 2.5], [0, 2.5]] }, { i: 1, name: '', area: 1, peri: 5, poly: sq(0.01, 2.51, 1.99, 2.99) }, { i: 2, name: 'A', area: 4, peri: 8, poly: sq(5, 0, 7, 2) }, { i: 3, name: 'B', area: 4, peri: 8, poly: sq(5, 3, 7, 5) }, { i: 4, name: '', area: 200, peri: 60, poly: sq(-5, -5, 12, 9) }];
  const r = mergeShards({ faces: F, segs: [...box(0, 0, 4, 3), [0, 2.5, 2, 2.5], [2, 2.5, 2, 3]], last: true }); assert.equal(r.merged.length, 1); assert.deepEqual(r.merged[0].from, [0, 1]);
});

test('最後の段：間に線が1本も無く、形のすき間が 15cm までの切れ端は部屋に戻す。線（壁）がある時・最後の段でない時は戻さない', () => {
  const F = () => [{ i: 0, name: '受付', area: 15, peri: 16, poly: sq(0.01, 1.1, 4.99, 3.99) }, { i: 1, name: '', area: 1.9, peri: 6, poly: sq(0.01, 0.01, 1.9, 0.99) }], S = [...box(0, 0, 5, 4), [-0.1, -0.1, 5.1, -0.1]];
  const r = mergeShards({ faces: F(), segs: S, last: true }); assert.equal(r.merged.length, 1); assert.deepEqual(r.merged[0].from, [0, 1]); assert.equal(r.faces[0].name, '受付');
  assert.equal(mergeShards({ faces: F(), segs: S }).merged.length, 0, '最後の段でない時');
  assert.equal(mergeShards({ faces: F(), segs: [...S, [0, 1.0, 5, 1.0], [0, 1.08, 5, 1.08]], last: true }).merged.length, 0, '間に薄い壁の線がある時');
});
