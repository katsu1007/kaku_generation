/* 器具の拾い足し（js/fixextra.js）の決まりのテスト。線と文字だけで決まりを確かめる（図面の正解・読み取りの点数ではない） */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rectsOf, dotsOf, findTroughs, findLabelled } from '../js/fixextra.js';

const rect = (x0, y0, x1, y1) => [[x0, y0, x1, y0], [x1, y0, x1, y1], [x1, y1, x0, y1], [x0, y1, x0, y0]];
const circle = (x, y, r, n = 16) => Array.from({ length: n }, (_, k) => { const p = a => [x + r * Math.cos(a * 2 * Math.PI / n), y + r * Math.sin(a * 2 * Math.PI / n)]; return [...p(k), ...p(k + 1)]; });
const taps = (y, xs, r = 0.02) => xs.flatMap(x => circle(x, y, r));

test('四角と小さい丸を線から見つける', () => {
  assert.equal(rectsOf([...rect(0, 0, 2, 1), [0, 3, 2, 3]]).length, 1);
  const d = dotsOf([...circle(1, 1, 0.02), ...circle(3, 1, 0.3)]); assert.equal(d.length, 1); assert.ok(Math.abs(d[0].x - 1) < 0.001);
  /* 蛇口の先が丸のすぐ脇（2mm）に触れている */
  const spout = [[1.022, 1.0, 1.022, 1.05], [1.022, 1.05, 1.03, 1.1]]; assert.equal(dotsOf([...circle(1, 1, 0.02), ...spout]).length, 1, '蛇口に触れた排水の丸');
});

test('槽が1つで、水栓が同じ間隔で3つ以上並ぶ長い台は、手洗い流し', () => {
  const base = [...rect(0, 0, 2.4, 0.45), ...rect(0.06, 0.05, 2.34, 0.37)];
  const r = findTroughs({ segs: [...base, ...taps(0.41, [0.3, 0.9, 1.5, 2.1])] });
  assert.equal(r.length, 1); assert.equal(r[0].t, 'trough'); assert.equal(r[0].taps, 4); assert.deepEqual(r[0].b, [0, 0, 2.4, 0.45]);
  assert.equal(findTroughs({ segs: [...base, ...taps(0.41, [0.3, 0.9])] }).length, 0, '水栓が2つ');
  assert.equal(findTroughs({ segs: [...base, ...taps(0.41, [0.3, 0.5, 1.5, 2.1])] }).length, 0, '間隔がばらばら');
  assert.equal(findTroughs({ segs: [...rect(0, 0, 2.4, 0.45), ...taps(0.41, [0.3, 0.9, 1.5, 2.1])] }).length, 0, '槽が無い');
});

test('鉢が分かれている台・今ある器具と重なる台は、流しとして足さない（重なりは番号で返す）', () => {
  const bowls = [0.1, 0.9, 1.7].flatMap(x => rect(x, 0.1, x + 0.5, 0.4));
  assert.equal(findTroughs({ segs: [...rect(0, 0, 2.4, 0.55), ...rect(0.03, 0.03, 2.37, 0.5), ...bowls, ...taps(0.45, [0.35, 1.15, 1.95])] }).length, 0);
  const s = [...rect(0, 0, 2.4, 0.45), ...rect(0.06, 0.05, 2.34, 0.37), ...taps(0.41, [0.3, 0.9, 1.5, 2.1])];
  assert.deepEqual(findTroughs({ segs: s, fixtures: [{ t: 'counter', b: [0, 0, 2.4, 0.45] }] })[0].over, [0]);
});

test('器具の名前が書いてある、器具の大きさの四角だけを足す', () => {
  const kit = rect(0, 0, 2, 0.6), one = (segs, t, o = {}) => findLabelled({ segs, texts: [{ t, x: segs[0][0] + 0.1, y: segs[0][1] + 0.2 }], ...o });
  assert.equal(one(kit, 'KITCHEN')[0].t, 'kitchen');
  assert.equal(one(rect(0, 0, 0.5, 0.7), 'WC')[0].t, 'toilet');
  assert.equal(one(rect(0, 0, 1.2, 1.6), 'WC').length, 0, '部屋の大きさの四角（部屋の名前の WC）');
  assert.equal(one(rect(0, 0, 3, 3.6), 'KITCHEN').length, 0);
  assert.equal(one(rect(0, 0, 0.8, 1.6), '洋室').length, 0);
  assert.equal(one(kit, 'KITCHEN', { fixtures: [{ t: 'counter', b: [0, 0, 1.8, 0.6] }] }).length, 0, '今ある器具と重なる');
});

test('角形鋼管の柱：肉厚の分だけ離れた二重の正方形で中が空の物だけ。排水のある洗面器・長方形・片側だけ厚い物は違う', async () => {
  const { tubeColumn } = await import('../js/fixextra.js');
  const sq = (x0, y0, x1, y1, r = 0.03) => [[x0 + r, y0, x1 - r, y0], [x1, y0 + r, x1, y1 - r], [x1 - r, y1, x0 + r, y1], [x0, y1 - r, x0, y0 + r], [x0, y0 + r, x0 + r, y0], [x1 - r, y0, x1, y0 + r], [x1, y1 - r, x1 - r, y1], [x0 + r, y1, x0, y1 - r]];
  const col = [...sq(0, 0, 0.4, 0.4), ...sq(0.016, 0.016, 0.384, 0.384, 0.016)], b = [0, 0, 0.4, 0.4];
  assert.equal(tubeColumn(b, col), true);
  assert.equal(tubeColumn(b, [...col, [-1, 0.2, 2, 0.2]]), true, '通り芯が通っていても柱');
  assert.equal(tubeColumn(b, [...col, [0.18, 0.2, 0.2, 0.22], [0.2, 0.22, 0.22, 0.2], [0.22, 0.2, 0.2, 0.18], [0.2, 0.18, 0.18, 0.2]]), false, '真ん中に排水がある');
  assert.equal(tubeColumn(b, sq(0, 0, 0.4, 0.4)), false, '1重の四角');
  assert.equal(tubeColumn(b, [...sq(0, 0, 0.4, 0.4), ...sq(0.016, 0.016, 0.384, 0.36, 0.016)]), false, '片側だけ厚い（水栓の台がある流し）');
  assert.equal(tubeColumn([0, 0, 0.5, 0.4], [...sq(0, 0, 0.5, 0.4), ...sq(0.016, 0.016, 0.484, 0.384, 0.016)]), false, '長方形');
});

test('浴槽の拾い足し：「浴室」の字のそばの入れ子の四角。1重の四角・字の無い所・もう拾えている物は足さない', async () => {
  const { findTubs } = await import('../js/fixextra.js');
  const sq = (x0, y0, x1, y1) => [[x0, y0, x1, y0], [x1, y0, x1, y1], [x1, y1, x0, y1], [x0, y1, x0, y0]], bath = [{ t: '浴室(UB)', x: 0.8, y: 1.8 }];
  const two = [...sq(0, 0, 1.7, 1), ...sq(0.06, 0.06, 1.64, 0.94)];
  assert.deepEqual(findTubs({ segs: two, texts: bath }), [{ t: 'bath', b: [0, 0, 1.7, 1] }]);
  assert.equal(findTubs({ segs: [...sq(0, 0, 1.7, 1), [0.06, 0.06, 1.64, 0.06], [1.64, 0.06, 1.64, 0.94], [0.06, 0.94, 0.06, 0.06], [0.06, 0.94, 0.7, 0.94], [1, 0.94, 1.64, 0.94]], texts: bath }).length, 1, '1辺が 30cm 途切れていても浴槽');
  assert.equal(findTubs({ segs: sq(0, 0, 1.7, 1), texts: bath }).length, 0);
  assert.equal(findTubs({ segs: two, texts: [{ t: '寝室', x: 0.8, y: 1.8 }] }).length, 0);
  assert.equal(findTubs({ segs: two, texts: [{ t: '浴室', x: 9, y: 9 }] }).length, 0);
  assert.equal(findTubs({ segs: two, texts: bath, fixtures: [{ t: 'bath', b: [0, 0, 1.7, 1] }] }).length, 0);
});

test('湯口（同じ中心の半円が2つ以上）が内側を向いて付いている四角は、造り付けの浴槽。字が無くてもよい（担当表44番）', async () => {
  const { findTubs, spoutsOf, countKey } = await import('../js/fixextra.js');
  const sq = (x0, y0, x1, y1) => [[x0, y0, x1, y0], [x1, y0, x1, y1], [x1, y1, x0, y1], [x0, y1, x0, y0]];
  /* 中心 (cx, cy)・丸い側が上（s=1）か下（s=-1）の半円 */
  const half = (cx, cy, r, s = 1) => Array.from({ length: 16 }, (_, k) => [k, k + 1].flatMap(i => [cx + r * Math.cos(Math.PI * i / 16), cy + s * r * Math.sin(Math.PI * i / 16)]));
  const tub = sq(0, 0, 2.3, 1.6), spout = s => [...half(0.5, 0.2, 0.1, s), ...half(0.5, 0.2, 0.06, s)];
  assert.equal(spoutsOf([...tub, ...spout(1)]).length, 1);
  const R = findTubs({ segs: [...tub, ...spout(1)] }); assert.deepEqual(R, [{ t: 'bath', b: [0, 0, 2.3, 1.6], built: true }]); assert.equal(countKey(R[0]), 'tub'); assert.equal(countKey(R[0], 'counter'), 'counter'); assert.equal(countKey({ t: 'bath' }), 'bath');
  assert.equal(findTubs({ segs: [...tub, ...spout(-1)] }).length, 0, '湯口が壁の方を向いている');
  assert.equal(findTubs({ segs: [...tub, ...half(0.5, 0.2, 0.1)] }).length, 0, '半円が1つだけ（椅子の背・便座など）');
  assert.equal(findTubs({ segs: [...sq(0, 0, 6, 5), ...spout(1)] }).length, 0, '部屋の大きさの四角');
  assert.equal(findTubs({ segs: [...tub, ...spout(1)], fixtures: [{ t: 'bath', b: [0, 0, 2.3, 1.6] }] }).length, 0, 'もう拾えている');
});
