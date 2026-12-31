// タイルの目地と、造り付けの浴槽の候補（担当表45番）。見本はこのテストのために描いた物で、お客さんの図面ではない
import test from 'node:test';
import assert from 'node:assert/strict';
import { tileJoints, partZones, tubZones } from '../js/zones.js';
const R = (i, x0, y0, x1, y1, name = '') => ({ i, name, poly: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], area: (x1 - x0) * (y1 - y0), cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 });
const box = (x0, y0, x1, y1) => [[x0, y0, x1, y0], [x1, y0, x1, y1], [x1, y1, x0, y1], [x0, y1, x0, y0]];
const grid = (x0, y0, x1, y1, d) => { const L = []; for (let x = x0 + d; x < x1 - 0.01; x += d) L.push([x, y0, x, y1]); for (let y = y0 + d; y < y1 - 0.01; y += d) L.push([x0, y, x1, y]); return L; };
const key = Z => Z.map(z => [...z.faces].sort((a, b) => a - b).join('+')).sort();

test('目地：縦横に同じ間で並ぶ線だけ。まわりの壁の線・部屋の真ん中の1本の線は入らない', () => {
  const W = box(0, 0, 3, 6), G = grid(0, 0, 3, 6, 0.6), J = tileJoints([...W, ...G]);
  assert.ok(G.filter(s => s[0] === s[2]).every(s => J.has(s))); assert.ok(W.every(s => !J.has(s)));
  assert.equal(tileJoints([...W, [1.5, 0, 1.5, 6]]).size, 0);
  assert.equal(tileJoints([...W, ...grid(0, 0, 3, 6, 0.6).filter(s => s[0] === s[2])]).size, 0);   // 片方の向きだけ（階段の踏み板・縦の格子）は目地ではない
});
test('目地：両側にタイルを張った部屋の間の壁は、目地と見ない', () => {
  const wall = [[3, 0, 3, 6], [3.1, 0, 3.1, 6]], J = tileJoints([...box(0, 0, 6.1, 6), ...wall, ...grid(0, 0, 3, 6, 0.6), ...grid(3.1, 0, 6.1, 6, 0.6)]);
  assert.ok(J.size > 0); assert.ok(wall.every(s => !J.has(s)));
});
test('目地：方眼の上に1本線で描いた壁は、目地と見ない', () => {
  const w = [1.2, 0, 1.2, 6]; assert.ok(!tileJoints([...box(0, 0, 3, 6), ...grid(0, 0, 3, 6, 0.6), w]).has(w));
});
test('目地：先にほかの線がつながっていても見つける', () => {
  const G = grid(0, 0, 3, 6, 0.6), a = G[0], J = tileJoints([...box(0, 0, 3, 6), ...G, [a[0], 6, a[0], 9]]); assert.ok(J.has(a));
});
test('候補：目地で切れているだけの床は分けない。同じ所が壁なら分ける', () => {
  const faces = [R(1, 0, 0, 0.6, 6), R(2, 0.6, 0, 3, 6)], zones = [{ id: 'a', name: '', faces: [1, 2], area: 18 }];
  assert.deepEqual(key(partZones({ zones, faces, segs: [...box(0, 0, 3, 6), ...grid(0, 0, 3, 6, 0.6)] }).zones), ['1+2']);
  const f2 = [R(1, 0, 0, 0.6, 6), R(2, 0.7, 0, 3.1, 6)];
  assert.deepEqual(key(partZones({ zones, faces: f2, segs: [...box(0, 0, 3.1, 6), [0.6, 0, 0.6, 6], [0.7, 0, 0.7, 6]] }).zones), ['1', '2']);
});

/* 外のテラス（1）・窓の壁の内側の細い床（2）・線1本で続くリビング（3） */
test('候補：窓の内側の細い床は、外のテラスではなく、線1本で接しているリビングの候補へ', () => {
  const faces = [R(1, 0, 0, 3, 6), R(2, 3.2, 1, 3.5, 5), R(3, 3.5, 0, 8, 6, 'リビング')], segs = [...box(0, 0, 3, 6), [3.2, 0, 3.2, 6], [3.5, 0, 3.5, 6]], Z = [{ id: 'a', name: '', faces: [1, 2], area: 19.2 }, { id: 'b', name: 'リビング', faces: [3], area: 27 }];
  const r = partZones({ zones: Z, faces, segs }); assert.deepEqual(key(r.zones), ['1', '2+3']); assert.deepEqual(r.moved, [2]); assert.deepEqual(r.zones.map(z => z.area), [18, 28.2]);
  assert.deepEqual(key(partZones({ zones: [{ ...Z[0], fixed: true }, Z[1]], faces, segs }).zones), ['1+2', '3']);   // 人が直した候補は変えない
  assert.deepEqual(key(partZones({ zones: Z, faces: [faces[0], { ...faces[1], name: '物入' }, faces[2]], segs }).zones).includes('2+3'), false);   // 名前のある区画は動かさない
  assert.deepEqual(key(partZones({ zones: Z, faces: [faces[0], faces[1], R(3, 3.7, 0, 8, 6, 'リビング')], segs }).zones), ['1+2', '3']);   // 壁をはさんでいる時も
});

/* 左：外の温泉（浴槽 2.3×1.6 と、ふちの石 15cm をはさんだ洗い場）、右：厚さ 30cm の壁の向こうの室内の浴室 */
const tub = { t: 'bath', b: [0, 0, 2.3, 1.6], built: true }, F = [R(1, 0, 0, 2.3, 1.6), R(2, 0, 1.75, 1.6, 3.2), R(3, 2.6, 0, 4.4, 2.2, '浴室')];
test('温泉：室内の浴室と1つの候補になっていた、外の浴槽と洗い場を分ける', () => {
  const r = tubZones({ zones: [{ id: 'a', name: '浴室', faces: [3, 1, 2], area: 10 }], faces: F, fixtures: [tub] }, () => 'n');
  assert.deepEqual(key(r.zones), ['1+2', '3']); assert.equal(r.zones.find(z => z.faces.includes(3)).name, '浴室'); assert.equal(r.zones.find(z => z.faces.includes(1)).name, '');
});
test('温泉：名前のある洗い場の候補に、浴槽を入れる', () => {
  const faces = [F[0], { ...F[1], name: '屋外温泉' }, F[2]], Z = [{ id: 'a', name: '屋外温泉', faces: [2], area: 2.3 }, { id: 'b', name: '', faces: [1, 9], area: 3.7 }, { id: 'c', name: '浴室', faces: [3], area: 4 }], all = [...faces, R(9, -2, 0, -0.7, 3)];
  const r = tubZones({ zones: Z, faces: all, fixtures: [tub], off: { 9: 1 } }, () => 'n');
  assert.deepEqual(key(r.zones), ['1+2+9', '3']); assert.equal(r.zones[0].name, '屋外温泉'); assert.equal(r.zones[0].area, 6);   // 対象外の区画（9）は広さに入れない
});
test('温泉：ふつうの浴槽・数に入れない浴槽・人が直した候補・もう1つになっている候補は変えない', () => {
  const zones = [{ id: 'a', name: '浴室', faces: [3, 1, 2], area: 10 }];
  for (const x of [{ ...tub, built: undefined }, { ...tub, off: true }]) assert.equal(tubZones({ zones, faces: F, fixtures: [x] }).zones, zones);
  assert.deepEqual(key(tubZones({ zones: [{ ...zones[0], fixed: true }], faces: F, fixtures: [tub] }).zones), ['1+2+3']);
  const one = [{ id: 'a', name: '', faces: [1, 2], area: 6 }, { id: 'b', name: '浴室', faces: [3], area: 4 }]; assert.deepEqual(tubZones({ zones: one, faces: F, fixtures: [tub] }, () => 'n').zones, one);
});
