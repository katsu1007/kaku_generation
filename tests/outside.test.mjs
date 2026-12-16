// 図枠の内側の見分け方（outside.js）の確かめ：窓ぎわの足し込みで 300㎡ を越えた部屋は、図枠と見ない
import assert from 'node:assert/strict';
import { outsideFaces } from '../js/outside.js';

const sq = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
// L字の事務所（足し込む前 299㎡・後 310㎡）と、その外の角にある 3 つの部屋
const L = { i: 1, poly: [[0, 0], [30, 0], [30, 5], [10, 5], [10, 20], [0, 20]], area: 310, peri: 100, edgeFill: { from: [1], add: 11, a0: 299 } };
const rooms = [[12, 7], [18, 7], [24, 7]].map(([x, y], k) => ({ i: 2 + k, poly: sq(x, y, x + 5, y + 5), area: 25, peri: 20 }));
const tiny = { i: 9, poly: sq(12, 13, 13, 14), area: 1, peri: 4 };
const box = (x0, y0, x1, y1) => [[x0, y0, x1, y0], [x1, y0, x1, y1], [x1, y1, x0, y1], [x0, y1, x0, y0]];
const segs = [L, ...rooms, tiny].flatMap(f => { const b = f.poly; return b.map((p, i) => [p[0], p[1], b[(i + 1) % b.length][0], b[(i + 1) % b.length][1]]); })
  .flatMap(s => { const L2 = Math.hypot(s[2] - s[0], s[3] - s[1]), nx = -(s[3] - s[1]) / L2 * 0.15, ny = (s[2] - s[0]) / L2 * 0.15; return [s, [s[0] + nx, s[1] + ny, s[2] + nx, s[3] + ny]]; });
const out = outsideFaces({ faces: [L, ...rooms, tiny], segs });
assert.ok(!out.includes(9), '足し込みで越えた部屋を図枠と見ないので、そばの小さい区画を外にしない: ' + JSON.stringify(out));
// 足し込みでない 310㎡ は今まで通り図枠と見る（小さい区画が外になる）
const L2 = { ...L, edgeFill: undefined };
assert.ok(outsideFaces({ faces: [L2, ...rooms, tiny], segs }).includes(9), '今まで通り');
console.log('outside ok');
