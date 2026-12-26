/* 線1本だけで部屋から切れている小さい所を戻す・器具の中だけの区画をまわりの部屋に入れる（js/shards.js）の決まりのテスト。
 * 期待値は決まりと四角の寸法から手で書いた（図面の正解・読み取りの点数ではない） */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mergeShards, mergeInFixture } from '../js/shards.js';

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
