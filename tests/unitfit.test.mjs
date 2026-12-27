/* 図面に書いてある単位が実際と違う時に、倍率を当てる決まり（js/unitfit.js）のテスト。期待値は決まりから手で書いた（図面の正解ではない） */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { unitFactor, entPoints, scaleEnts } from '../js/unitfit.js';

/* 区画の線（m）：外まわり 8.2×5.4m と間仕切り */
const segs = [[0, 0, 8.2, 0], [8.2, 0, 8.2, 5.4], [8.2, 5.4, 0, 5.4], [0, 5.4, 0, 0], [3.1, 0, 3.1, 5.4], [3.1, 2.3, 8.2, 2.3], [5.7, 2.3, 5.7, 5.4], [0, 3.9, 3.1, 3.9]];
const ents = (k = 1000) => segs.map(s => ({ k: 'line', a: [s[0] * k, s[1] * k], b: [s[2] * k, s[3] * k] })).concat({ k: 'arc', c: [3.1 * k, 1 * k], r: 0.8 * k, pts: [[3.9 * k, k], [3.1 * k, 1.8 * k]] });

test('大きさが合っている図面では何もしない', () => { assert.equal(unitFactor(segs, entPoints(ents())), 1); });
test('「メートル」と書いてあって中身がセンチ（線が100倍の所）なら 1/100 にする', () => {
  const E = ents(100000); assert.equal(unitFactor(segs, entPoints(E)), 0.01);
  scaleEnts(E, 0.01); assert.equal(Math.round(E[8].r), 800); assert.deepEqual(E[8].c.map(Math.round), [3100, 1000]);
});
test('「mm」と書いてあって中身がメートルなら 1000 倍にする', () => { assert.equal(unitFactor(segs, entPoints(ents(1))), 1000); });
test('回っている図面は、回した点で比べる', () => {
  const t = 0.3, c = Math.cos(t), s = Math.sin(t), E = ents(100000); E.forEach(e => { for (const k of ['a', 'b', 'c']) if (e[k]) { const [x, y] = e[k]; e[k] = [c * x - s * y, s * x + c * y]; } if (e.pts) e.pts = e.pts.map(([x, y]) => [c * x - s * y, s * x + c * y]); });
  assert.equal(unitFactor(segs, entPoints(E), ([x, y]) => [c * x + s * y, -s * x + c * y]), 0.01);
});
test('線が重ならない（別の図面）・線が少ない時は決めない', () => {
  assert.equal(unitFactor(segs, entPoints(ents().map(e => ({ ...e, a: e.a && [e.a[0] * 1.37 + 777, e.a[1] * 1.21 + 333], b: e.b && [e.b[0] * 1.37 + 777, e.b[1] * 1.21 + 333], pts: null })))), 1);
  assert.equal(unitFactor(segs.slice(0, 1), entPoints(ents(1))), 1);
});
