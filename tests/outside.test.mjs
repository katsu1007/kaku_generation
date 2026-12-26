// 図枠の内側の見分け方（outside.js）の確かめ：窓ぎわの足し込みで 300㎡ を越えた部屋は、図枠と見ない
import test from 'node:test';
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
/* 家の端の収納（幅 0.9m）：「CL」の字がある所は、建物の外形からはみ出していても外にしない。字が無ければ今まで通り外（2026-12-27） */
{
  const R = (i, x0, y0, x1, y1) => ({ i, name: '', area: (x1 - x0) * (y1 - y0), peri: 0, poly: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]] }), F2 = [R(0, 0, 0, 3, 3), R(1, 3.1, 0, 6, 3), R(2, 0, 3.1, 6, 6), R(3, 6.1, 0, 7, 3)];
  const fixtures = [{ t: 'toilet', b: [1, 1, 1.4, 1.7] }, { t: 'sink', b: [4, 1, 4.5, 1.4] }, { t: 'bath', b: [1, 4, 2.6, 4.8] }];
  assert.deepEqual(outsideFaces({ faces: F2, fixtures }), [3], '字が無い細い帯は外');
  assert.deepEqual(outsideFaces({ faces: F2, fixtures, texts: [{ t: 'ＣＬ', x: 6.5, y: 1.5 }] }), [], '収納の字がある');
}
console.log('outside ok');
test('図面の余白：線の広がりの端まで広がり、部屋を丸ごと囲む区画は、中に「廊下」の字があっても外。部屋を囲まない広い部屋・回廊は外にしない', () => {
  const R = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], L = P => P.map((p, k) => [...p, ...P[(k + 1) % P.length]]), f = (i, p, area, name = '') => ({ i, name, area, poly: p });
  const page = R(0, 0, 20, 14), F = [f(0, page, 250, '廊下'), f(1, R(3, 3, 8, 6), 15), f(2, R(3, 6.2, 6, 9), 8), f(3, R(6.2, 6.2, 8, 9), 5)], S = [page, F[1].poly, F[2].poly, F[3].poly].flatMap(L), T = [{ t: '廊下', x: 1, y: 7 }];
  assert.deepEqual(outsideFaces({ faces: F, segs: S, texts: T }), [0]);
  assert.deepEqual(outsideFaces({ faces: [f(0, page, 80, '廊下'), ...F.slice(1)], segs: S, texts: T }), [], '回廊（広がりの6割より小さい）');
  assert.deepEqual(outsideFaces({ faces: [F[0], f(1, R(3, 3, 5, 4), 2), f(2, R(3, 6, 5, 7), 2)], segs: S, texts: T }), [], '中は小さい囲いだけ（ブース・棚）');
  assert.deepEqual(outsideFaces({ faces: [f(0, R(0, 0, 20, 14), 200, 'ホール'), f(1, R(0, 0, 4, 4), 16), f(2, R(16, 10, 20, 14), 16)], segs: S, texts: [] }), [], '角に小部屋がある大きいホール（2方だけ接する）');
});
/* 部屋の無い所に取り残された小さい区画（loneFaces）。外壁は2本線（すき間 15cm） */
import { loneFaces } from '../js/outside.js';
{ const f = (i, x0, y0, x1, y1, more = {}) => ({ i, name: '', area: (x1 - x0) * (y1 - y0), poly: sq(x0, y0, x1, y1), ...more }), wall2 = [...box(0, 0, 12, 5), ...box(-0.15, -0.15, 12.15, 5.15), [4, 0, 4, 5], [4.1, 0, 4.1, 5], [8, 0, 8, 5], [8.1, 0, 8.1, 5]], R3 = [f(1, 0, 0, 4, 5), f(2, 4.1, 0, 8, 5), f(3, 8.1, 0, 12, 5)];
  const far = f(4, 3, -3, 4, -2), hood = f(5, 5, -0.95, 6, -0.15), closet = f(6, 8.1, 5.15, 9, 6), S = [...wall2, ...box(3, -3, 4, -2), ...box(5, -0.95, 6, -0.15)], run = (F, o = {}) => loneFaces({ faces: R3.concat(F), segs: S, ...o });
  test('ひとりぼっちの小さい区画と、線1本で外に面した小さい囲いを外す', () => { assert.deepEqual(run([far, hood]), [4, 5]); });
  test('外さない：名前・器具・扉のある物、4㎡ より広い物、外壁が2本線の小部屋', () => {
    assert.deepEqual(run([{ ...far, name: '物置' }, { ...hood, name: 'PS' }]), []); assert.deepEqual(run([far, hood], { fixtures: [{ t: 'sk', b: [3.2, -2.8, 3.6, -2.4] }, { t: 'sink', b: [5.2, -0.8, 5.6, -0.4] }] }), []);
    assert.deepEqual(run([far, hood], { open: { 4: [{ ty: 'd', len: 0.8 }], 5: [{ ty: 'd', len: 0.8 }] } }), []); assert.deepEqual(run([f(7, 3, -6, 6, -3)]), []);
    assert.deepEqual(run([closet], { segs: [...S, ...box(8.1, 5.15, 9, 6), ...box(7.95, 5.15, 9.15, 6.15)] }), []); });
  test('壁を線1本で描く図面では、線1本で外に面した事を理由にしない', () => { assert.deepEqual(loneFaces({ faces: R3.concat(far, hood), segs: [...box(0, 0, 12, 5), [4, 0, 4, 5], [8, 0, 8, 5], ...box(3, -3, 4, -2), ...box(5, -0.95, 6, -0.15)] }), [4]); });
}
