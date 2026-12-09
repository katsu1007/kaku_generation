// 「工事対象外」と×の範囲を見つける（js/outscope.js）の決まりの確かめ
import assert from 'node:assert/strict';
import { outScopeZones } from '../js/outscope.js';

// ×のある四角（4m×5m）と、中の文字 → 範囲になる
const X = [[0, 0, 4, 5], [0, 5, 4, 0]];
let z = outScopeZones({ texts: [{ t: '工事対象外', x: 2, y: 2 }], dsegs: X });
assert.equal(z.length, 1);
const xs = z[0].poly.map(p => p[0]).sort((a, b) => a - b), ys = z[0].poly.map(p => p[1]).sort((a, b) => a - b);
assert.deepEqual([xs[0], xs[3], ys[0], ys[3]], [0, 4, 0, 5]);

// ×が無い → 何もしない（勝手に範囲を決めない）
assert.equal(outScopeZones({ texts: [{ t: '工事対象外', x: 2, y: 2 }], segs: [[0, 0, 4, 0], [4, 0, 4, 5]] }).length, 0);
// 注意書き（※で始まる）は範囲の印にしない
assert.equal(outScopeZones({ texts: [{ t: '※ﾋﾞﾆﾙｶｰﾃﾝ内部は工事対象外', x: 2, y: 2 }], dsegs: X }).length, 0);
// 文字が×の外 → 範囲にしない
assert.equal(outScopeZones({ texts: [{ t: '工事対象外', x: 9, y: 9 }], dsegs: X }).length, 0);
// 同じ範囲に文字が2つ → 1つ
assert.equal(outScopeZones({ texts: [{ t: '工事対象外', x: 2, y: 2 }, { t: '工事対象外', x: 2.2, y: 3 }], dsegs: X }).length, 1);
console.log('outscope ok');
