/* 家具で割れた区画をまとめる（js/facemerge.js）の決まりの確かめ。形は決まりを確かめるための四角だけ（読み取りの点数づけには使わない） */
import test from 'node:test';
import assert from 'node:assert/strict';
import { mergeSplitFaces, splitMerged, markReviewGaps, dropDoubles } from '../js/facemerge.js';
const sq = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const f = (i, P, name = '') => ({ i, name, area: Math.abs((P[1][0] - P[0][0]) * (P[2][1] - P[1][1])), peri: 0, ch: 0, poly: P });
const v2 = [{ i: 0, name: '', area: 12, peri: 14, ch: 0, poly: sq(0, 0, 4, 3) }];

const splitExample = () => [f(0, sq(0, 0, 2, 3)), f(1, sq(2, 0, 4, 1.5)), f(2, sq(2, 1.5, 4, 3)), f(3, sq(5, 0, 7, 3))];

test('試しの区画1つに今の区画が2つ以上入る時は1つにまとめ、元は split に残す', () => {
  const faces = splitExample();
  const M = mergeSplitFaces({ faces, open: { 0: [{ ty: 'd', len: 0.8 }] }, v2faces: v2, v2open: { 0: [{ ty: 'd', len: 0.8 }] } });
  assert.equal(M.merged.length, 1);
  assert.deepEqual(M.merged[0].from.sort(), [0, 1, 2]);
  assert.equal(M.faces.length, 2);
  const nf = M.faces.find(x => x.merged);
  assert.equal(nf.area, 12);
  assert.ok(M.open[String(nf.i)]);
  assert.equal(M.open['0'], undefined);
  const S = splitMerged({ faces: M.faces, split: M.split }, M.open, nf.i);
  assert.equal(S.plan.faces.length, 4);
  assert.ok(S.open['0']);
});

test('違う部屋名が2つある・便器のある区画が2つある・中にドアがある時はまとめない', () => {
  const two = [f(0, sq(0, 0, 2, 3), '事務室'), f(1, sq(2, 0, 4, 3), '会議室')];
  assert.equal(mergeSplitFaces({ faces: two, v2faces: v2 }).merged.length, 0);
  const booths = [f(0, sq(0, 0, 2, 3)), f(1, sq(2, 0, 4, 3))];
  const fx = [{ t: 'toilet', b: [0.5, 0.5, 1, 1.2] }, { t: 'toilet', b: [2.5, 0.5, 3, 1.2] }];
  assert.equal(mergeSplitFaces({ faces: booths, v2faces: v2, fixtures: fx }).merged.length, 0);
  const door = [{ c: [2, 1.5], m: [2.5, 1.9], r: 0.75 }];
  assert.equal(mergeSplitFaces({ faces: booths, v2faces: v2, doors: door }).merged.length, 0);
  assert.equal(mergeSplitFaces({ faces: booths, v2faces: v2 }).merged.length, 1);
});

test('階段：名前が階段の区画・踏み面の列（両端がそろって等間隔に5本以上）が広い所に入る時はまとめない', async () => {
  const { treadRows } = await import('../js/facemerge.js');
  const tread = [0, 1, 2, 3, 4, 5].map(k => [1, 0.5 + k * 0.25, 2, 0.5 + k * 0.25]);
  assert.equal(treadRows(tread).length, 1);
  /* 端がばらばら（机の木目のような線）は列にしない */
  const grain = [0, 1, 2, 3, 4, 5].map(k => [1 + (k % 2) * 0.3, 0.5 + k * 0.25, 2 + (k % 3) * 0.2, 0.5 + k * 0.25]);
  assert.equal(treadRows(grain).length, 0);
  const faces = [f(0, sq(0, 0, 2, 3)), f(1, sq(2, 0, 4, 3))];
  assert.equal(mergeSplitFaces({ faces, v2faces: v2, segs: tread }).merged.length, 0);
  assert.equal(mergeSplitFaces({ faces: [f(0, sq(0, 0, 2, 3), '階段'), f(1, sq(2, 0, 4, 3))], v2faces: v2 }).merged.length, 0);
  assert.equal(mergeSplitFaces({ faces, v2faces: v2, texts: [{ t: 'UP', x: 1, y: 1 }] }).merged.length, 0);
  assert.equal(mergeSplitFaces({ faces, v2faces: v2, segs: [] }).merged.length, 1);
});

test('確認用の追加比較は既存の印と新しい印を両方残し、面積や形を変えない', () => {
  const faces = splitExample();
  const original = structuredClone(faces);
  markReviewGaps(faces, faces, { append: true });
  assert.deepEqual(faces, original);
  markReviewGaps(faces, v2, { append: true });
  assert.deepEqual(faces.filter(o => o.v2diff).map(o => o.i), [0]);
  markReviewGaps(faces, faces, { append: true });
  assert.equal(faces[0].v2diff, true);
  markReviewGaps(faces, []);
  assert.deepEqual(faces, original);
});

test('壁の中の細長い帯（外壁の2本線の間）まで広がった試しの区画は使わない。家具の下は埋めてよい', async () => {
  const { cavityArea } = await import('../js/facemerge.js');
  const faces = [f(0, sq(0, 0, 2, 3)), f(1, sq(2, 0, 4, 3))];
  /* 部屋（4×3m）の右に、壁の線を挟んで 40cm の帯（長さ 8m）がつながった形 */
  const P = [[0, 0], [4.4, 0], [4.4, 8], [4, 8], [4, 3], [0, 3]], big = [{ i: 0, name: '', area: 15.2, peri: 0, ch: 0, poly: P }], wall = [[4, 0, 4, 8], [4.4, 0, 4.4, 8]];
  assert.ok(cavityArea(big[0], faces, wall) >= 2.5);
  assert.equal(mergeSplitFaces({ faces, v2faces: big, segs: wall }).merged.length, 0);
  /* 部屋の真ん中の机（2.4×0.5m）は当たらない */
  const desk = [[0.8, 1.2, 3.2, 1.2], [3.2, 1.2, 3.2, 1.7], [3.2, 1.7, 0.8, 1.7], [0.8, 1.7, 0.8, 1.2]];
  const cut = [f(0, sq(0, 0, 4, 1.2)), f(1, sq(0, 1.7, 4, 3))];
  assert.equal(cavityArea(v2[0], cut, desk), 0);
});

test('fillGaps：中に部屋の名前の字がある所は、まわりが区画で埋まっていても補う', async () => {
  const { fillGaps } = await import('../js/facemerge.js'), R = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], f = (i, p) => ({ i, name: '', area: (p[1][0] - p[0][0]) * (p[2][1] - p[1][1]), peri: 0, poly: p });
  /* 真ん中 x 3〜5・y 3〜5 だけが抜けている */
  const faces = [f(0, R(0, 0, 8, 2.9)), f(1, R(0, 5.1, 8, 8)), f(2, R(0, 3, 2.9, 5)), f(3, R(5.1, 3, 8, 5))], v2faces = [f(0, R(3, 3, 5, 5))];
  assert.equal(fillGaps({ faces, v2faces }).added.length, 0, '名前が無ければ今まで通り');
  assert.equal(fillGaps({ faces, v2faces, texts: [{ t: 'スタッフ室', x: 4, y: 4 }] }).added.length, 1, '名前がある');
  assert.equal(fillGaps({ faces, v2faces, texts: [{ t: 'スタッフ室', x: 4, y: 4 }, { t: 'EV', x: 4, y: 3.5 }] }).added.length, 0, 'EV の字がある所は補わない');
});

test('fillGaps：「WC」などの字がある所は、少し小さくても（0.9㎡・短い辺 0.7m）補う。字が無ければ補わない', async () => {
  const { fillGaps } = await import('../js/facemerge.js'), sm = [{ i: 0, name: '', area: 0.91, peri: 4, poly: [[0, 0], [1.3, 0], [1.3, 0.7], [0, 0.7]] }], faces = [{ i: 5, name: '', area: 20, peri: 18, poly: [[3, 0], [8, 0], [8, 4], [3, 4]] }];
  assert.equal(fillGaps({ faces, v2faces: sm }).added.length, 0);
  assert.equal(fillGaps({ faces, v2faces: sm, texts: [{ t: 'WC', x: 0.6, y: 0.3 }] }).added.length, 1);
});

test('mergeSplitFaces：3㎡以上の別々の区画に違う部屋の名前の字がある時はまとめない。小さい机の上の字・同じ名前はまとめる', () => {
  const two = [f(0, sq(0, 0, 2, 3)), f(1, sq(2, 0, 4, 3))], tx = (a, b) => [{ t: a, x: 1, y: 1 }, { t: b, x: 3, y: 1 }];
  assert.equal(mergeSplitFaces({ faces: two, v2faces: v2, texts: tx('BEDROOM', 'KITCHEN') }).merged.length, 0);
  assert.equal(mergeSplitFaces({ faces: two, v2faces: v2, texts: tx('会議室', '会議室') }).merged.length, 1);
  const desk = [f(0, sq(0, 0, 3.4, 3)), f(1, sq(3.4, 0, 4, 3))];
  assert.equal(mergeSplitFaces({ faces: desk, v2faces: v2, texts: [{ t: '事務室', x: 1, y: 1 }, { t: '工事課', x: 3.7, y: 1 }] }).merged.length, 1);
});
test('fillGaps：1つの部屋の中の「BED1」と書いたベッドは、名前があっても区画にしない', async () => {
  const { fillGaps } = await import('../js/facemerge.js');
  const ring = { i: 0, name: '', area: 11, peri: 14, ch: 0, poly: [[0, 0], [4, 0], [4, 3.2], [0, 3.2], [0, 1.6], [1, 1.6], [1, 2.6], [3, 2.6], [3, 0.6], [1, 0.6], [1, 1.59], [0, 1.59]] };
  const why = [], bed = { i: 5, name: '', area: 4, peri: 8, ch: 0, poly: sq(1, 0.6, 3, 2.6) };
  assert.equal(fillGaps({ faces: [ring], open: {}, v2faces: [bed], v2open: {}, texts: [{ t: 'BEDROOM 1', x: 2, y: 1.6 }], why }).added.length, 0); assert.equal(why[0].r, 'furniture', JSON.stringify(why));
});

test('二重に数えている区画は1つにする（机の絵の区画・同じ部屋の重なり・部屋の中の部屋）', () => {
  const sq = (a, b, c, d) => [[a, b], [c, b], [c, d], [a, d]], one = L => dropDoubles({ faces: L });
  /* 部屋の中の敷物の四角に部屋の名前がある */
  let r = one([{ i: 0, area: 12, poly: sq(0, 0, 4, 3), name: '' }, { i: 1, area: 4, poly: sq(1, 0.5, 3, 2.5), name: '居間' }]); assert.deepEqual(r.faces.map(f => [f.i, f.name, f.area]), [[0, '居間', 12]]); assert.deepEqual(r.gone, [{ i: 0, from: [1] }]);
  /* 同じ部屋が2つ重なっている：名前のある方を残す */
  r = one([{ i: 5, area: 71, poly: sq(-0.02, -0.02, 10.02, 7.08), name: '', filled: true }, { i: 6, area: 70, poly: sq(0, 0, 10, 7), name: '執務室' }]); assert.deepEqual(r.faces.map(f => f.i), [6]);
  /* 壁の厚みがある中の部屋：外の部屋の広さから引く。もう引いてあれば変えない */
  const wall = [{ i: 0, area: 48, poly: [[0, 0], [8, 0], [8, 6], [0, 6]], name: '事務室' }, { i: 1, area: 4, poly: sq(0.12, 0.12, 2.12, 2.12), name: '倉庫' }]; const cutOuter = { ...wall[0], poly: [[0, 0], [8, 0], [8, 6], [0, 6]] };
  r = one([cutOuter, { ...wall[1], poly: sq(3, 2, 5, 4) }]); assert.equal(r.gone.length, 0, '名前が2つとも違えば消さない');
  assert.equal(one([{ ...cutOuter, area: 44 }, wall[1]]).faces[0].area, 44);
  /* 人が囲んだ区画は触らない */
  assert.equal(one([{ i: 0, area: 12, poly: sq(0, 0, 4, 3), name: '' }, { i: 1, area: 4, poly: sq(1, 0.5, 3, 2.5), name: '居間', hand: true }]).faces.length, 2);
});

test('消えた区画の番号を使い回しても、前の区画の扉は付かない（スタッフ室に、離れた便所の扉が付いていた）', async () => {
  const { liveOpen } = await import('../js/openkeys.js'), { fillGaps } = await import('../js/facemerge.js');
  const sq = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], F = (i, x0, y0, x1, y1) => ({ i, area: (x1 - x0) * (y1 - y0), peri: 2 * (x1 - x0 + y1 - y0), poly: sq(x0, y0, x1, y1) });
  const door = { ty: 'd', len: 0.6, a: [1, 0], b: [1.6, 0], n: [0, -1] }, faces = [F(1, 0, 0, 3, 3)];
  assert.deepEqual(liveOpen(faces, { 1: [door], 2: [door] }), { 1: [door] });
  const G = fillGaps({ faces, open: { 1: [door], 2: [door] }, v2faces: [F(9, 10, 0, 12, 2)], v2open: {}, texts: [{ t: 'スタッフ室', x: 11, y: 1 }] });
  assert.deepEqual(G.added, [2]); assert.equal(G.open['2'], undefined); assert.deepEqual(G.open['1'], [door]);
});

test('広さの食い違いの印：真ん中のかたまりを抜いた部屋は、抜く前の広さどうしで比べる', () => {
  const sq = (x, y, X, Y) => [[x, y], [X, y], [X, Y], [x, Y]], O = sq(0, 0, 20, 12), core = sq(7, 4, 13, 8).reverse(), cut = [[0, 0], [7, 4], ...core.slice(1), [7, 4], [0, 0], ...O.slice(1)];
  const whole = [{ i: 0, area: 240, poly: O }], one = f => { const F = [f]; markReviewGaps(F, whole); return !!F[0].v2diff; };
  assert.equal(one({ i: 1, area: 216, poly: cut, cores: [core] }), false); assert.equal(one({ i: 1, area: 216 - 40, poly: cut, cores: [core] }), true);   // ほかにも足りない時は、印を付ける
  assert.equal(one({ i: 1, area: 200, poly: O }), true); assert.equal(one({ i: 1, area: 240, poly: O }), false);
});
