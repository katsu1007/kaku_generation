/* 数字が並ぶ寸法線・ばらした寸法線（js/outband.js の dimNet）と、図の横の表のマス（tableFaces） */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dimNet, tableFaces } from '../js/outband.js';
import { dimOutFaces } from '../js/dimline.js';
const R = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], E = P => P.map((a, k) => { const b = P[(k + 1) % P.length]; return [a[0], a[1], b[0], b[1]]; });
const tick = (x, y) => [x - 0.06, y - 0.06, x + 0.06, y + 0.06];

test('1本の線に数字が並ぶ寸法線（3600・1800・3600）を見つける。合わない数字・壁の2本線は見つけない', () => {
  const line = [0, 0, 0, 9], segs = [line, tick(0, 0), tick(0, 3.6), tick(0, 5.4), tick(0, 9)], T = v => [{ t: v[0], x: -0.1, y: 1.8 }, { t: v[1], x: -0.1, y: 4.5 }, { t: v[2], x: -0.1, y: 7.2 }];
  assert.deepEqual([...dimNet(segs, T(['3600', '1800', '3600'])).dims], [0]);
  assert.equal(dimNet(segs, T(['3000', '2100', '3900'])).dims.size, 0);
  assert.equal(dimNet([...segs, [0.12, 0, 0.12, 9]], T(['3600', '1800', '3600'])).dims.size, 0, '12cm 横に平行な線があれば壁');
});

test('区切りごとにばらした寸法線は、つながった短い線まで寸法線と見る', () => {
  const xs = [0, 0.05, 0.9, 0.97, 2.8], segs = []; for (let i = 0; i + 1 < xs.length; i++) segs.push([xs[i], 0, xs[i + 1], 0]); xs.forEach(x => segs.push([x, 0, x, 0.2]));
  const texts = [{ t: '850', x: 0.47, y: 0.03 }, { t: '1,830', x: 1.88, y: 0.03 }];
  assert.deepEqual([...dimNet(segs, texts).dims].sort(), [0, 1, 2, 3]);
});

test('外壁と寸法線の間の帯を外す。2段の寸法線は内側の帯まで。部屋は外さない', () => {
  const room = R(1, 0, 6, 9), out = R(0.8, -0.2, 6.2, 9.2), a = R(0, 0, 0.8, 9), b = R(-0.8, 0, 0, 9);
  const segs = [...E(room), ...E(out), [0, 0, 0, 9], [-0.8, 0, -0.8, 9], ...[0, 3.6, 5.4, 9].flatMap(y => [tick(0, y), [-0.8, y, 0.8, y]]), tick(-0.8, 0), tick(-0.8, 9)];
  const texts = [{ t: '3600', x: -0.1, y: 1.8 }, { t: '1800', x: -0.1, y: 4.5 }, { t: '3600', x: -0.1, y: 7.2 }, { t: '9000', x: -0.9, y: 4.5 }, { t: '事務室', x: 3, y: 4 }];
  const faces = [{ i: 1, area: 45, poly: room }, { i: 2, area: 7.2, poly: a }, { i: 3, area: 7.2, poly: b }];
  assert.deepEqual(dimOutFaces({ faces, segs, texts }).sort(), [2, 3]);
});

test('図の横の表のマスを外す（部屋の名前が書いてあっても）。壁に囲まれた細い部屋・離れた物置は外さない', () => {
  const wall = P => { const xs = P.map(q => q[0]), ys = P.map(q => q[1]); return [...E(P), ...E(R(Math.min(...xs) - 0.12, Math.min(...ys) - 0.12, Math.max(...xs) + 0.12, Math.max(...ys) + 0.12))]; };
  const rooms = [R(0, 0, 4, 4), R(5, 0, 9, 4), R(10, 0, 14, 4), R(0, 5, 14, 6.2)], cells = [R(30, 0, 34, 0.6), R(30, 0.6, 34, 1.2)], shed = R(40, 0, 43, 2);
  const faces = [...rooms.map((p, k) => ({ i: k, name: ['事務室', '会議室', '倉庫', '廊下'][k], area: 10, poly: p })), ...cells.map((p, k) => ({ i: 10 + k, name: k ? '応接室' : '', area: 2.4, poly: p })), { i: 20, name: '物置', area: 6, poly: shed }];
  const segs = [...rooms.flatMap(wall), ...cells.flatMap(E), ...E(shed)], texts = [{ t: '一般席', x: 31, y: 0.3 }, { t: '9席', x: 33, y: 0.3 }, { t: '応接室', x: 31, y: 0.9 }, { t: '物置', x: 41, y: 1 }, { t: 'CH=2400', x: 41, y: 0.5 }];
  assert.deepEqual(tableFaces({ faces, segs, texts }).sort(), [10, 11]);
  assert.deepEqual(tableFaces({ faces, segs, texts, fixtures: [{ t: 'toilet', b: [30.2, 0.1, 30.6, 0.5] }] }), [], '器具があれば外さない');
  assert.deepEqual(tableFaces({ faces, segs: faces.flatMap(f => E(f.poly)), texts }), [], '壁を1本線で描く図面では働かない');
});
