// 水まわりの部屋の床（roomHoles）：ブースの仕切り・ブースの前の帯・壁に付いた小さい器具の所を床に数える（形の決まりの確かめだけ。読み取りの点数ではない）
import assert from 'node:assert/strict';
import { roomHoles } from '../js/drawing.js';

const box = (x0, y0, x1, y1) => [[x0, y0, x1, y0], [x1, y0, x1, y1], [x1, y1, x0, y1], [x0, y1, x0, y0]];
// 部屋 x 0〜4・y 0〜4。下にブース2つ（x 0〜1.0 と 1.05〜2.05、y 0〜1.5）。ブースの前の帯 y 1.5〜1.6。右の壁に小便器（x 3.6〜4.0・y 2.0〜2.4）
const room = { i: 1, name: '男子便所', poly: [[2.1, 0], [4, 0], [4, 2.0], [3.6, 2.0], [3.6, 2.4], [4, 2.4], [4, 4], [0, 4], [0, 1.6], [2.1, 1.6]] };
room.area = 16 - 2.1 * 1.6 - 0.16;
const boothA = { i: 2, name: '', poly: [[0, 0], [1.0, 0], [1.0, 1.5], [0, 1.5]], area: 1.5 };
const boothB = { i: 3, name: '', poly: [[1.05, 0], [2.05, 0], [2.05, 1.5], [1.05, 1.5]], area: 1.5 };
const segs = [...box(0, 0, 4, 4), [1.0, 0, 1.0, 1.5], [1.05, 0, 1.05, 1.5], [2.05, 0, 2.05, 1.5], [2.1, 0, 2.1, 1.6], [0, 1.5, 2.05, 1.5], [0, 1.6, 2.1, 1.6], ...box(3.6, 2.0, 4.0, 2.4)];
const urinal = { t: 'urinal', b: [3.6, 2.0, 4.0, 2.4] };

const wet = roomHoles([room, boothA, boothB], [], segs, [urinal]);
const missing = 16 - room.area - boothA.area - boothB.area;   // どの区画にも入っていない所（帯・仕切り・小便器）
assert.ok(wet.area >= missing * 0.6 && wet.area <= missing + 0.1, `水まわり：帯・仕切り・小便器の所を床に数える ${wet.area}（欠け ${missing.toFixed(2)}）`);

// 名前が水まわりでない部屋は今まで通り（細い所・器具の所は数えない）
const dry = roomHoles([{ ...room, name: '事務室' }, boothA, boothB], [], segs, [urinal]);
assert.equal(dry.area, 0, '水まわりでない部屋は今まで通り');

// 大きい器具（0.5㎡ を超える物）の所は数えない
const big = { t: 'bath', b: [3.0, 2.0, 4.0, 2.8] };
const room2 = { ...room, poly: [[2.1, 0], [4, 0], [4, 2.0], [3.0, 2.0], [3.0, 2.8], [4, 2.8], [4, 4], [0, 4], [0, 1.6], [2.1, 1.6]], area: 16 - 2.1 * 1.6 - 0.8 };
const w2 = roomHoles([room2, boothA, boothB], [], [...segs.slice(0, 10), ...box(3.0, 2.0, 4.0, 2.8)], [big]);
assert.ok(w2.area < 0.45, `0.5㎡ を超える器具の所は数えない ${w2.area}`);

// 長い洗面カウンター（0.5㎡ を超える）の下は数える（2026-12-21 かつの答え）。同じ形で器具が浴槽なら上の通り数えない
const longCounter = { t: 'counter', b: [3.0, 2.0, 4.0, 2.8] };
const w3 = roomHoles([room2, boothA, boothB], [], [...segs.slice(0, 10), ...box(3.0, 2.0, 4.0, 2.8)], [longCounter]);
assert.ok(w3.area >= w2.area + 0.5, `長い洗面カウンターの下は数える ${w3.area}（浴槽なら ${w2.area}）`);
const dry3 = roomHoles([{ ...room2, name: '事務室' }, boothA, boothB], [], [...segs.slice(0, 10), ...box(3.0, 2.0, 4.0, 2.8)], [longCounter]);
assert.equal(dry3.area, 0, '水まわりでない部屋のカウンターは今まで通り');

// 区画の広さに、形の外の器具の所が既に入っている時は、二重に数えない（平屋住宅のトイレ・2026-12-21）
const wDbl = roomHoles([{ ...room, area: room.area + 0.16 }, boothA, boothB], [], segs, [urinal]);
assert.ok(Math.abs(wDbl.area - Math.max(0, wet.area - 0.16)) <= 0.011, `広さに入っている分は引く ${wDbl.area}（元 ${wet.area}）`);
const dDbl = roomHoles([{ ...room, name: '事務室', area: room.area + 0.16 }, boothA, boothB], [], segs, [urinal]);
assert.equal(dDbl.area, 0, '水まわりでない部屋は今まで通り');

// 壁ぎわのすき間（もう床に足してある所）は穴に数えない
const wGap = roomHoles([room, boothA, boothB], [], segs, [urinal], { gaps: [{ i: 1, rings: [[[3.6, 2.0], [4, 2.0], [4, 2.4], [3.6, 2.4]]] }] });
assert.ok(wGap.area <= wet.area - 0.12 && wGap.area >= wet.area - 0.2, `すき間の所は数えない ${wGap.area}（元 ${wet.area}）`);

// 1つの区画だけの部屋では、部屋のまわりの線のマスを数えない（区画と区画の間だけ）
const solo = roomHoles([{ i: 9, name: 'トイレ', poly: [[0, 0], [2, 0], [2, 2], [0, 2]], area: 4 }], [], box(0, 0, 2, 2), []);
assert.equal(solo.area, 0, '区画1つの部屋のまわりは数えない');

// 区画に名前が無くても、部屋の名前（ゾーンの名前など・opt.name）が水まわりなら同じに数える（給湯室・2026-12-21）
const nn = roomHoles([{ ...room2, name: '' }, boothA, boothB], [], [...segs.slice(0, 10), ...box(3.0, 2.0, 4.0, 2.8)], [longCounter], { name: '給湯室' });
assert.ok(Math.abs(nn.area - w3.area) <= 0.011, `部屋の名前で水まわりと見る ${nn.area}（区画の名前なら ${w3.area}）`);
const nd = roomHoles([{ ...room2, name: '' }, boothA, boothB], [], [...segs.slice(0, 10), ...box(3.0, 2.0, 4.0, 2.8)], [longCounter], { name: '事務室' });
assert.equal(nd.area, 0, '部屋の名前が水まわりでなければ今まで通り');

// 区画の形が角を切った所（線で仕切られていないのに形の外になった所）は、水まわりの部屋では床に数える
const cut = { i: 7, name: '', poly: [[0, 0], [2.4, 0], [2.4, 1.8], [1.8, 2.4], [0, 2.4]], area: 5.76 - 0.18 };
const wc = roomHoles([cut], [], box(0, 0, 2.4, 2.4), [], { name: '給湯室' });
assert.ok(wc.area >= 0.12 && wc.area <= 0.22, `角の欠けを床に数える ${wc.area}（欠け 0.18）`);
assert.equal(roomHoles([cut], [], box(0, 0, 2.4, 2.4), [], { name: '会議室' }).area, 0, '水まわりでない部屋は今まで通り');

console.log('wetholes ok');
