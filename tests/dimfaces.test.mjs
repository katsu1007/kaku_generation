// 寸法線でふたをされた区画（js/outside.js の dimFaces）。数字は決まりから手で書いた形の確かめ
import assert from 'node:assert/strict';
import { dimFaces } from '../js/outside.js';
const box = (i, x, y, w, h) => ({ i, area: w * h, poly: [[x, y], [x + w, y], [x + w, y + h], [x, y + h]] });
// 上の辺が寸法線（上 0.1m に 1,000・2,000・3,000＝6m）。壁の2本線なし
const segs = [[0, 2, 6, 2], [0, 0, 6, 0], [0, 0, 0, 2], [6, 0, 6, 2]];
const texts = [{ t: '1,000', x: 0.5, y: 2.1 }, { t: '2,000', x: 2, y: 2.1 }, { t: '3,000', x: 4.5, y: 2.1 }];
assert.deepEqual(dimFaces({ faces: [box(1, 0, 0, 6, 2)], segs, texts }), [1]);
// 外側 20cm に平行な線（壁の2本線）がある時はしない
assert.deepEqual(dimFaces({ faces: [box(1, 0, 0, 6, 2)], segs: [...segs, [0, 2.2, 6, 2.2]], texts }), []);
// 数字の合計が辺と合わない時はしない
assert.deepEqual(dimFaces({ faces: [box(1, 0, 0, 6, 2)], segs, texts: texts.slice(0, 2) }), []);
console.log('dimfaces ok');
