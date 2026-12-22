// 線と扉で閉じた小さい部屋を1つの部屋にする（roomclose）の形の確かめ
import assert from 'node:assert/strict';
import { closeRooms, longLines } from '../js/roomclose.js';

const sq = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const box = (x0, y0, x1, y1) => [[x0, y0, x1, y0], [x1, y0, x1, y1], [x1, y1, x0, y1], [x0, y1, x0, y0]];
const area = P => Math.abs(P.reduce((s, a, i) => { const b = P[(i + 1) % P.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0) / 2);

// 一直線につながる線をまとめ、短い線（椅子）は捨て、同じ直線上の 1.3m 以下のすき間はつなぐ
const L = longLines([[0, 0, 0.5, 0], [0.5, 0, 1, 0], [2, 0, 3, 0], [5, 5, 5.5, 5]]);
assert.ok(L.some(s => Math.abs(s[0]) < 1e-6 && Math.abs(s[2] - 1) < 1e-6), '50cm の線2本は 1m の線');
assert.ok(L.some(s => Math.abs(s[0] - 1) < 1e-6 && Math.abs(s[2] - 2) < 1e-6), '1m のすき間はつなぐ');
assert.ok(!L.some(s => s[0] === 5), '50cm だけの線（椅子）は使わない');

// 会議室：x 12〜18・y 0〜5（1本線の壁）。左の壁の y 1〜1.9 が扉の開口。中にテーブル（x 14〜17・y 2〜3）
// 事務所 O：x 0〜12 と、扉から会議室に入り込んだ帯（x 12〜13）
const room = [[0, 0, 18, 0], [0, 5, 18, 5], [0, 0, 0, 5], [18, 0, 18, 5], [12, 0, 12, 1], [12, 1.9, 12, 5]];
const table = box(14, 2, 17, 3);
const chairs = [13.2, 15, 16.2].flatMap(x => box(x, 3.3, x + 0.5, 3.8));
const O = { i: 1, poly: [[0, 0], [13, 0], [13, 5], [0, 5]], area: 65, peri: 36 };
const cells = [{ i: 2, poly: sq(13, 0, 18, 2), area: 10, peri: 14 }, { i: 3, poly: sq(13, 3, 18, 5), area: 9.5, peri: 14 }, { i: 4, poly: sq(13, 2, 14, 3), area: 1, peri: 4 }, { i: 5, poly: sq(17, 2, 18, 3), area: 1, peri: 4 }];
const segs = [...room, ...table, ...chairs];
const r = closeRooms({ faces: [O, ...cells], segs });
assert.equal(r.merged.length, 1, '会議室を1つにまとめる');
const M = r.faces.find(f => f.roomClose);
assert.ok(M && area(M.poly) > 29 && area(M.poly) < 31.5, '会議室は約 30㎡: ' + (M && area(M.poly)));
assert.deepEqual(r.split[M.i].faces.map(f => f.i).sort(), [2, 3, 4, 5], '元の区画は split に覚える');
const C = r.faces.find(f => f.roomCut);
assert.ok(C && C.area > 59 && C.area < 61 && area(C.poly) < 61, '事務所から入り込んだ帯を削る: ' + (C && C.area));
assert.equal(r.split[C.i].faces[0].i, 1, '削る前の事務所も split に覚える');

// 開口が広い（2m）と事務所とつながる（広さが 80㎡ を超える）ので何もしない
const wide = [[0, 0, 18, 0], [0, 5, 18, 5], [0, 0, 0, 5], [18, 0, 18, 5], [12, 0, 12, 1], [12, 3, 12, 5]];
assert.equal(closeRooms({ faces: [O, ...cells], segs: [...wide, ...table, ...chairs] }).merged.length, 0, '広い開口でつながる所はまとめない');

// 名前の違う区画が2つあれば何もしない
const nm = cells.map((c, k) => k < 2 ? { ...c, name: k ? '倉庫' : '会議室' } : c);
assert.equal(closeRooms({ faces: [O, ...nm], segs }).merged.length, 0, '名前が2種類あればまとめない');

console.log('roomclose ok');
