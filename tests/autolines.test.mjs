/* 部屋を探す前に線を整える（js/reader2/autolines.js）のテスト。線は全部ここで作った物（実図面は使わない） */
import assert from 'node:assert/strict';
import { findFrame, findGrid, findOuterWalls, autoLines } from '../js/reader2/autolines.js';

const G = [{ layer: '壁', on: true }, { layer: '通り芯', on: false }, { layer: '文字', on: false }];
const rect = (x0, y0, x1, y1, g) => [[x0, y0, x1, y0, g], [x1, y0, x1, y1, g], [x1, y1, x0, y1, g], [x0, y1, x0, y0, g]];
const circle = (cx, cy, r, g, n = 24, gapDeg = 0, gapDir = 0) => {
  const o = []; for (let k = 0; k < n; k++) {
    const a = 2 * Math.PI * k / n, b = 2 * Math.PI * (k + 1) / n, m = (a + b) / 2;
    const d = Math.abs(((m - gapDir + 3 * Math.PI) % (2 * Math.PI)) - Math.PI); if (d < gapDeg * Math.PI / 360) continue;
    o.push([cx + r * Math.cos(a), cy + r * Math.sin(a), cx + r * Math.cos(b), cy + r * Math.sin(b), g]);
  } return o;
};

/* 部屋（10m×6m を2つに分けた）＋図面の枠（60m×40m）＋表題欄の区切り */
const room = [...rect(0, 0, 10, 6, 0), [5, 0, 5, 6, 0]];
const frame = [...rect(-25, -17, 35, 23, 0), [-25, -14, 35, -14, 0]];
let segs = [...room, ...frame];
const fr = findFrame(segs, G);
assert.deepEqual(fr.sort((a, b) => a - b), [5, 6, 7, 8, 9]);          // 枠の4辺と表題欄の区切りだけ。部屋の線は外さない
assert.deepEqual(findFrame(room, G), []);                              // 部屋だけの図面（いちばん外が部屋の壁）は枠と見ない
/* 用紙と同じ形（14.1m×10m）の建物で、中の壁が外壁まで来ている時も枠と見ない */
assert.deepEqual(findFrame([...rect(0, 0, 14.1, 10, 0), [5, 0, 5, 10, 0], [0, 4, 14.1, 4, 0]], G), []);

/* 通り芯：長い線の端に同じ大きさの丸（半径0.6m）が3つ。丸は線の所で 100°切れている */
const grid = [];
for (const x of [0, 7, 14]) { grid.push([x, -3, x, 12, 0]); grid.push(...circle(x, 12.6, 0.6, 2, 24, 100, -Math.PI / 2)); }
const gr = findGrid([...room, ...grid], G);
assert.equal(gr.lines.length, 3);
assert.ok(gr.rings.length >= 3 * 15);                                // 丸の線も外す
/* 丸が2つだけ・丸の無い長い線は通り芯と見ない */
const two = []; for (const x of [0, 7]) { two.push([x, -3, x, 12, 0]); two.push(...circle(x, 12.6, 0.6, 2)); }
assert.equal(findGrid([...room, ...two, [20, -3, 20, 12, 0]], G).lines.length, 0);
/* ドアの弧（4分の1の円）が端にある長い壁は通り芯と見ない */
const doors = []; for (const x of [0, 7, 14]) { doors.push([x, 0, x, 8, 0]); doors.push(...circle(x + 0.8, 8, 0.8, 0, 24).slice(6, 12)); }
assert.equal(findGrid(doors, G).lines.length, 0);

/* 外壁：「通り芯」の名前で使わないになっているまとまりでも、2本線（16cm）で建物をぐるっと囲んでいれば使う */
const outer = [...rect(-1, -1, 11, 7, 1), ...rect(-1.16, -1.16, 11.16, 7.16, 1)];
assert.deepEqual(findOuterWalls([...room, ...outer], G), [1]);
/* 1本線の囲い（通り芯の四角など）・点線のまとまりは使わない */
assert.deepEqual(findOuterWalls([...room, ...rect(-1, -1, 11, 7, 1)], G), []);
assert.deepEqual(findOuterWalls([...room, ...outer], [G[0], { layer: '外壁 (点線)', on: false }, G[2]]), []);
/* 建物の一部だけの2本線（囲んでいない）は使わない */
assert.deepEqual(findOuterWalls([...room, [-1, -1, 11, -1, 1], [-1, -1.16, 11, -1.16, 1], [-1, -1, -1, 7, 1], [-1.16, -1, -1.16, 7, 1]], G), []);

/* まとめ */
const all = autoLines({ segs: [...room, ...frame, ...grid, ...outer], groups: G });
assert.equal(all.frame, 5); assert.equal(all.grid, 3); assert.deepEqual(all.on, [1]);
assert.equal(autoLines({ segs: room, groups: G }).frame, 0);
console.log('autolines ok');
