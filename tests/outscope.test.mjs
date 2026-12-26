/* 工事の対象外の区画（階段室・EV・PS）の見分け（js/outscope.js）。決まりはかつが決めた物（2026-12-24） */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { outOfScope, scopeKind, stairPaths } from '../js/outscope.js';
const R = (i, x0, y0, x1, y1, name = '') => ({ i, name, area: (x1 - x0) * (y1 - y0), cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, poly: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]] });

test('階段室・EV・PS の字だけの区画に付ける。階段下物入・PSの字がある便所・大きい所には付けない', () => {
  assert.equal(scopeKind('階 段 室'), 'stair'); assert.equal(scopeKind('ＥＶ'), 'ev'); assert.equal(scopeKind('EPS'), 'ps'); assert.equal(scopeKind('階段下物入'), ''); assert.equal(scopeKind('EVホール'), '');
  const faces = [R(1, 0, 0, 3, 5), R(2, 4, 0, 6, 2), R(3, 7, 0, 8, 2), R(4, 10, 0, 14, 5), R(5, 20, 0, 30, 10), R(6, 40, 0, 42, 2)];
  const texts = [{ t: '階段室', x: 1.5, y: 2 }, { t: 'EV', x: 5, y: 1 }, { t: 'PS', x: 7.5, y: 1 }, { t: '男子便所', x: 11, y: 2 }, { t: 'PS', x: 13.5, y: 4 }, { t: '階段', x: 21, y: 1 }, { t: '階段下物入', x: 41, y: 1 }];
  const M = outOfScope({ faces, texts });
  assert.deepEqual(Object.fromEntries(Object.entries(M).map(([k, m]) => [k, m.type])), { 1: 'stair', 2: 'ev', 3: 'ps' });
  assert.ok(Object.values(M).every(m => m.s === 'out' && m.why));
});

test('1枚に並べた階の同じ場所：字の無い PS も対象外。ずれが3つ以上の区画でそろう時だけ。名前・器具のある所には付けない', () => {
  const one = dx => [R(1 + dx, dx, 0, dx + 3, 5), R(2 + dx, dx + 3, 0, dx + 9, 5), R(3 + dx, dx, 5, dx + 9, 8), R(4 + dx, dx + 9, 0, dx + 10.5, 2)];
  const faces = [...one(0), ...one(100)], texts = [{ t: 'PS', x: 9.7, y: 1 }];
  assert.deepEqual(Object.keys(outOfScope({ faces, texts })), ['4', '104']);
  assert.deepEqual(Object.keys(outOfScope({ faces, texts, fixtures: [{ t: 'slop', b: [109.2, 0.2, 109.8, 0.8] }] })), ['4']);
  assert.deepEqual(Object.keys(outOfScope({ faces, texts: [...texts, { t: '物入', x: 109.7, y: 1 }] })), ['4']);
  assert.deepEqual(Object.keys(outOfScope({ faces: [faces[3], faces[7]], texts })), ['4'], '同じ大きさなだけでは付けない');
});

test('階段の進む矢印が通る名前の無い区画（踊り場）に付ける。広い部屋の入口をかすめただけの所には付けない', () => {
  const segs = []; for (let i = 0; i < 10; i++) segs.push([0, i * 0.25, 1.2, i * 0.25]);
  segs.push([0.6, -0.2, 0.6, 3.2], [0.6, 3.2, 0.5, 3.0], [0.6, 3.2, 0.7, 3.0]);
  assert.equal(stairPaths(segs).length, 1);
  const M = outOfScope({ faces: [R(1, 0, 2.3, 1.2, 3.5), R(2, 0, -8, 9, 0)], texts: [{ t: 'x', x: 50, y: 50 }], segs });
  assert.deepEqual(Object.keys(M), ['1']); assert.equal(M[1].type, 'stair');
});

test('窓ぎわの小さいくぼみ：外の壁ぎわで、両横が壁の中・名前も器具も扉も無い時だけ', () => {
  const room = R(1, 0, 0, 8, 5), nk = R(2, 1, 5.05, 2.4, 5.65), nk2 = R(3, 2.45, 5.05, 3.8, 5.65), type = o => Object.fromEntries(Object.entries(outOfScope(o)).map(([k, m]) => [k, m.type]));
  assert.deepEqual(type({ faces: [room, nk, nk2] }), { 2: 'nook', 3: 'nook' });
  assert.deepEqual(type({ faces: [room, { ...nk, name: '物入' }] }), {});
  assert.deepEqual(type({ faces: [room, nk], open: { 2: [{ ty: 'd', len: 0.8 }] } }), {});
  assert.deepEqual(type({ faces: [room, nk], fixtures: [{ t: 'slop', b: [1.4, 5.1, 1.9, 5.6] }] }), {});
  assert.deepEqual(type({ faces: [room, nk, R(4, 0, 5.8, 8, 9)] }), {});   // 向こうにも部屋がある
  assert.deepEqual(type({ faces: [room, nk, R(4, 0, 5.8, 8, 9)], off: { 4: true } }), { 2: 'nook' });   // 向こうは「区画ではない」にした外の帯
  /* 部屋の端のベッドの頭の上（横の片方は床、もう片方は部屋の端の壁） */
  assert.deepEqual(type({ faces: [R(1, 0, 0, 4, 3), R(2, 0, 3.05, 1.4, 3.9), R(3, 1.45, 3.05, 4, 3.9)] }), {});
});

test('「吹抜」と書いてある区画は、床が無いので対象外。「上部吹抜」（床がある）・ほかの部屋の名前がある所・下の階の同じ場所には付けない', () => {
  assert.equal(scopeKind('吹抜'), 'void'); assert.equal(scopeKind('吹き抜け'), 'void'); assert.equal(scopeKind('上部吹抜'), '');
  const floor = dx => [R(1 + dx, dx, 0, dx + 8, 6), R(2 + dx, dx + 8, 0, dx + 12, 6), R(3 + dx, dx, 6, dx + 12, 9), R(4 + dx, dx + 12, 0, dx + 15, 9)];
  const M = outOfScope({ faces: [...floor(0), ...floor(100)], texts: [{ t: '吹抜', x: 4, y: 3 }] });
  assert.deepEqual(Object.keys(M), ['1']); assert.equal(M[1].type, 'void'); assert.match(M[1].why, /床が無い/);
  assert.deepEqual(Object.keys(outOfScope({ faces: floor(0), texts: [{ t: '吹抜', x: 4, y: 3 }, { t: 'ホール', x: 5, y: 1 }] })), []);
});
