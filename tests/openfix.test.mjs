/* 開口の見直し（js/openfix.js）：壁の2本線の切れ目を両端の小口から探し、引き戸・窓・扉の無い開口を分ける */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { jambOpenings, jambKind, fixOpenings, windowsToRooms, doorClosings, edgeOnly } from '../js/openfix.js';

/* 厚み 0.1 の横の壁（y=3.0〜3.1）。x0〜x1 が切れていて、両端に小口がある。下が部屋 1、上が部屋 2 */
const wall = (x0, x1, y = 3, t = 0.1, L = 6) => [[0, y, x0, y], [x1, y, L, y], [0, y + t, x0, y + t], [x1, y + t, L, y + t], [x0, y, x0, y + t], [x1, y, x1, y + t]];
const box = (x0, y0, x1, y1) => [[x0, y0, x1, y0], [x1, y0, x1, y1], [x1, y1, x0, y1], [x0, y1, x0, y0]];
const R = (i, x0, y0, x1, y1) => ({ i, poly: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], area: (x1 - x0) * (y1 - y0), cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 });
const two = [R(1, 0, 0, 6, 3), R(2, 0, 3.1, 6, 6)];
const kinds = segs => jambOpenings(segs).map(J => [jambKind(J), J.w, J.t]);
const turn = (segs, a) => { const c = Math.cos(a), s = Math.sin(a), r = (x, y) => [x * c - y * s, x * s + y * c]; return segs.map(q => [...r(q[0], q[1]), ...r(q[2], q[3])]); };

test('何も無い開口・引き戸（戸の板）・窓（端から端までの線）を分ける。図が傾いていても同じ', () => {
  const none = wall(2, 3), slide = [...none, ...box(2, 3.03, 3.06, 3.07)], win = [...none, [2, 3.02, 3, 3.02], [2, 3.05, 3, 3.05], [2, 3.08, 3, 3.08]];
  const slide2 = [...none, ...box(2, 3.055, 2.54, 3.085), ...box(2.46, 3.015, 3, 3.045)];
  assert.deepEqual(kinds(none), [['none', 1, 0.1]]);
  assert.deepEqual(kinds(slide), [['slide', 1, 0.1]]);
  assert.deepEqual(kinds(slide2), [['slide', 1, 0.1]]);
  assert.deepEqual(kinds(win), [['window', 1, 0.1]]);
  assert.deepEqual(kinds([...none, [2, 3.1, 2.2, 3.26], [2.2, 3.26, 2.5, 3.1], [2.5, 3.1, 2.8, 3.26], [2.8, 3.26, 3, 3.1]]), [['slide', 1, 0.1]], '折れ戸');
  assert.deepEqual(kinds(turn(slide, 0.6)), [['slide', 1, 0.1]]);
  assert.deepEqual(kinds([[0, 3, 6, 3], [0, 3.1, 6, 3.1], [2, 3, 2, 3.1], [3, 3, 3, 3.1]]), [], '面の線が続いている所は壁');
});

test('引き戸は両側の部屋で扉として引く', () => {
  const r = fixOpenings({ segs: [...wall(2, 3), ...box(2, 3.03, 3.06, 3.07)], faces: two, open: {} });
  assert.equal(r.add, 2);
  assert.deepEqual([r.open[1][0].ty, r.open[1][0].len, r.open[1][0].n], ['d', 1, [0, 1]]);
  assert.deepEqual([r.open[2][0].ty, r.open[2][0].len, r.open[2][0].n.map(v => v + 0)], ['d', 1, [0, -1]]);
});

test('片側だけ扉と分かっている開き戸は、反対側の部屋でも扉にする（天井まで引かない）', () => {
  const open = { 1: [{ ty: 'd', len: 1, a: [2, 3], b: [3, 3], n: [0, 1] }], 2: [{ ty: 'g', len: 1, a: [3, 3.1], b: [2, 3.1], n: [0, -1] }] }, r = fixOpenings({ segs: wall(2, 3), faces: two, open });
  assert.equal(r.toDoor, 1); assert.deepEqual(r.open[2].map(x => x.ty), ['d']); assert.deepEqual(r.open[1].map(x => x.ty), ['d']);
  assert.equal(open[2][0].ty, 'g', '渡した物は書き換えない');
});

test('扉の無い開口はそのまま残し、片側だけの時は反対側にも足す', () => {
  const r = fixOpenings({ segs: wall(2, 3), faces: two, open: { 1: [{ ty: 'g', len: 1, a: [2, 3], b: [3, 3], n: [0, 1] }] } });
  assert.deepEqual([r.open[1].map(x => x.ty), r.open[2].map(x => x.ty), r.drop], [['g'], ['g'], 0]);
});

test('外の窓と、外への引き戸は引かずに候補にする。「区画ではない」にした外の帯も外と見る', () => {
  const win = [...wall(2, 3), [2, 3.02, 3, 3.02], [2, 3.05, 3, 3.05], [2, 3.08, 3, 3.08]];
  for (const [faces, off] of [[[two[0]], {}], [two, { 2: true }]]) { const r = fixOpenings({ segs: win, faces, off, open: { 1: [{ ty: 'g', len: 1, a: [2, 3], b: [3, 3], n: [0, 1] }] } });
    assert.deepEqual([r.windows.length, r.windows[0].i, r.windows[0].len, r.open[1].length, r.drop], [1, 1, 1, 0, 1]); }
});

test('部屋の中の家具・柱（両側が同じ区画）は開口にしない', () => {
  const r = fixOpenings({ segs: [...wall(2, 3), ...box(0, 0, 6, 6)], faces: [R(1, 0, 0, 6, 6)], open: {} });
  assert.deepEqual([r.add, r.windows.length], [0, 0]);
});

test('斜めに切れた形の辺と、すぐ外に壁がある所の「扉の無い開口」を外す', () => {
  const segs = [...box(0, 0, 6, 3), ...box(-0.1, -0.1, 6.1, 3.1)], g = (a, b, n) => ({ ty: 'g', len: Math.hypot(b[0] - a[0], b[1] - a[1]), a, b, n });
  const r = fixOpenings({ segs, faces: [R(1, 0, 0, 6, 3)], open: { 1: [g([0.2, 1], [1.1, 0.2], [-0.66, -0.75]), g([2, 0.15], [3, 0.15], [0, -1])] } });
  assert.deepEqual([r.drop, r.open[1].length], [2, 0]);
});

test('窓の候補を、面している部屋の窓に入れる。押し直すと入れ替え、手で足した窓は残す', () => {
  const rooms = [{ src: 'plan', faces: [1, 3], windows: [{ w: 900, h: 900, n: 1 }] }, { src: 'plan', faces: [2], windows: [] }], cand = [{ i: 1, len: 1.65 }, { i: 3, len: 1.65 }, { i: 1, len: 4, wide: true }];
  assert.deepEqual(windowsToRooms(rooms, cand, 1100), { n: 2, rooms: 1 });
  assert.deepEqual(rooms[0].windows, [{ w: 900, h: 900, n: 1 }, { w: 1650, h: 1100, n: 2, fromDwg: true }]);
  windowsToRooms(rooms, cand, 1200); assert.deepEqual(rooms[0].windows.map(w => w.h), [900, 1200]);
  assert.deepEqual(windowsToRooms(rooms, cand, 0), { n: 0, rooms: 0 });
});

test('開いた板の所に付いた扉を、閉まる所へ直す。円弧の向きが数度ずれていても、もう閉まる所にある扉は動かさない', () => {
  /* 上の部屋（0,0〜2,2）と下の部屋（0,-2〜2,-0.04）。間の仕切り（厚み4cm）の 0.6〜1.2 が入口。吊元は (1.2,0)、板は上へ開いて (1.2,0)〜(1.2,0.6) */
  const leaf = [[1.2, 0, 1.2, 0.6], [1.24, 0, 1.24, 0.6], [0, 0, 0.6, 0], [0, -0.04, 0.6, -0.04], [1.24, 0, 2, 0], [0.6, -0.04, 0.6, 0]];
  const faces = [{ i: 1, area: 4, poly: [[0, 0], [2, 0], [2, 2], [0, 2]] }, { i: 2, area: 3.9, poly: [[0, -2], [2, -2], [2, -0.04], [0, -0.04]] }];
  for (const w of [0, 5]) { const g = (135 + w) * Math.PI / 180, doors = [{ c: [1.2, 0], m: [1.2 + 0.6 * Math.cos(g), 0.6 * Math.sin(g)], r: 0.6 }];
    const q = doorClosings(doors, leaf)[0]; assert.ok(q && q.u[0] < -0.99 && Math.abs(q.u[1]) < 0.01, '閉まる向き ' + w);
    const bad = { 1: [{ ty: 'd', len: 0.6, a: [1.22, 0], b: [1.22, 0.6], n: [-1, 0] }] }, r = fixOpenings({ open: bad, segs: leaf, faces, doors, leaf });
    assert.equal(r.moved, 1); assert.deepEqual([1, 2].map(i => (r.open[i] || []).filter(x => x.ty === 'd').map(x => [x.len, x.a[1]].join())), [['0.6,0'], ['0.6,0']]);
    const good = { 1: [{ ty: 'd', len: 0.6, a: [1.2, 0], b: [0.6, 0], n: [0, 1] }] }, k = fixOpenings({ open: good, segs: leaf, faces, doors, leaf }); assert.equal(k.moved || 0, 0); assert.equal(k.open[1].length, 1); }
  /* 先に壁が続いていない方は閉まる所と決めない */
  assert.equal(doorClosings([{ c: [1.2, 0], m: [1.2 - 0.424, 0.424], r: 0.6 }], leaf.slice(0, 2))[0], null);
});

test('壁の間に立てた薄い仕切り板（片面の線と、その4cm内側の線が端から端まで）は、戸ではなく壁', () => {
  const S = [[0, 0, 1, 0], [0, 0.074, 1, 0.074], [1, 0, 1, 0.074], [2, 0, 3, 0], [2, 0.074, 3, 0.074], [2, 0, 2, 0.074]];
  assert.equal(jambOpenings(S).length, 1, '何も無ければ開口');
  assert.equal(jambOpenings([...S, [1, 0.002, 2, 0.002], [1, 0.042, 2, 0.042]]).length, 0, '仕切り板');
});

test('枠を四角で閉じて描いた窓も候補に出す。両側が部屋で、板が左右に1枚ずつなら引違い戸。通しの壁の中の線は窓にしない', () => {
  /* 窓の所も壁の面の線があり、枠から枠までで切れている */
  const shut = (y, inner) => [...wall(2, 3.8, y), [2, y, 3.8, y], [2, y + 0.1, 3.8, y + 0.1], ...inner], pair = y => [[2, y + 0.04, 2.95, y + 0.04], [2.85, y + 0.06, 3.8, y + 0.06]];
  const out = fixOpenings({ open: {}, segs: shut(3, pair(3)), faces: [two[0]] }); assert.deepEqual(out.windows.map(w => [w.i, w.len]), [[1, 1.8]]);
  assert.equal(fixOpenings({ open: {}, segs: shut(3, [[2, 3.05, 3.8, 3.05]]), faces: [two[0]] }).windows.length, 1, '真ん中に1本（はめ殺し）');
  const inn = fixOpenings({ open: {}, segs: shut(3, pair(3)), faces: two }); assert.equal(inn.windows.length, 0); assert.deepEqual([1, 2].map(i => inn.open[i].map(r => r.ty + r.len).join()), ['d1.8', 'd1.8']);
  assert.equal(jambOpenings(shut(3, [[0, 3.05, 6, 3.05]])).length, 0, '通り芯が通っている壁');
  assert.equal(jambOpenings(shut(3, [])).length, 0, '中に何も無い壁');
});

test('窓の前に椅子などが付けて描いてあって、床が窓の際まで来ていなくても、部屋の窓として出す', () => {
  const S = [...wall(2, 4), [2, 3.03, 4, 3.03], [2, 3.05, 4, 3.05], [2, 3.07, 4, 3.07]], f = { i: 1, area: 16, poly: [[0, 0], [6, 0], [6, 3], [4.2, 3], [4.2, 2.4], [1.8, 2.4], [1.8, 3], [0, 3]] };
  assert.deepEqual(fixOpenings({ open: {}, segs: S, faces: [f] }).windows.map(w => w.i), [1]);
});

test('枠の幅と同じ半径の円弧が枠の角から出ていれば、扉の無い開口ではなく扉', () => {
  const g = i => ({ ty: 'g', len: 0.9, a: [2, i ? 3.1 : 3], b: [2.9, i ? 3.1 : 3], n: [0, i ? -1 : 1] }), run = doors => fixOpenings({ open: { 1: [g(0)], 2: [g(1)] }, segs: wall(2, 2.9), faces: two, doors });
  assert.deepEqual([1, 2].map(i => run([{ c: [2, 3.1], m: [2.64, 3.74], r: 0.9 }]).open[i].map(r => r.ty).join()), ['d', 'd']);
  assert.deepEqual([1, 2].map(i => run([{ c: [2, 4.1], m: [2.64, 4.74], r: 0.9 }]).open[i].map(r => r.ty).join()), ['g', 'g'], '離れた所の円弧');
});

test('回転窓（板が吊元を通り越して反対側へも伸びる）は扉として引かず、窓の候補に出す', () => {
  const leaf = [[3, 3.9, 3, 2.7], ...wall(2.7, 3.9)], doors = [{ c: [3, 3.1], m: [3.566, 3.666], r: 0.8 }], q = doorClosings(doors, leaf)[0]; assert.ok(q.pivot > 0.35 && q.pivot < 0.45);
  const r = fixOpenings({ open: { 1: [{ ty: 'd', len: 0.8, a: [3, 3], b: [3.8, 3], n: [0, 1] }] }, segs: leaf, faces: [two[0]], doors, leaf });
  assert.equal(r.open[1].length, 0); assert.deepEqual(r.windows.map(w => w.i), [1]);
});

test('両開きの扉は、片方の円弧しか読めていなくても、枠の線と向こう側の板で両方とも扉にする', () => {
  /* 入口 2.0〜3.6（0.8×2）。枠の線が 2.0〜3.6 まで1本。左の円弧だけ読めている。板は下（外）へ開く */
  const leaf = [...wall(2, 3.6), [2, 3.05, 3.6, 3.05], [2, 3.05, 2, 3.85], [3.6, 3.05, 3.6, 3.85]], doors = [{ c: [2, 3.05], m: [2.566, 3.616], r: 0.8 }], Q = doorClosings(doors, leaf);
  assert.equal(Q.length, 2); assert.deepEqual(Q.map(q => q.e.map(v => Math.round(v * 100) / 100)), [[2.8, 3.05], [2.8, 3.05]]);
  const r = fixOpenings({ open: {}, segs: leaf.slice(0, 7), faces: [two[0]], doors, leaf }); assert.ok(Math.abs(r.open[1].filter(x => x.ty === 'd').reduce((s, x) => s + x.len, 0) - 1.6) < 0.02);
  assert.equal(r.windows.length, 0, '円弧がある所は窓の候補にしない');
});

test('開き戸の片側の部屋にだけ扉がある時、反対側の部屋にも足す。もうある所には足さない', () => {
  const leaf = [...wall(2, 2.8), [2, 3.1, 2, 3.9]], doors = [{ c: [2, 3.1], m: [2.566, 3.666], r: 0.8 }], open = { 2: [{ ty: 'd', len: 0.8, a: [2, 3.1], b: [2.8, 3.1], n: [0, -1] }] };
  const r = fixOpenings({ open, segs: leaf, faces: two, doors, leaf }); assert.deepEqual([1, 2].map(i => r.open[i].map(x => x.ty + x.len).join()), ['d0.8', 'd0.8']);
});

test('紙の余白の大きい枠（中に区画がいくつも入っている）は部屋と見ない。面している窓は外の窓', () => {
  const big = { ...R(9, -20, -20, 40, 40), area: 600 }, more = [0, 1, 2, 3, 4].map(k => ({ ...R(20 + k, 10 + k * 5, 10, 14 + k * 5, 15), area: 20 }));
  const S = [...wall(2, 4), [2, 3.03, 4, 3.03], [2, 3.05, 4, 3.05], [2, 3.07, 4, 3.07]];
  assert.deepEqual(fixOpenings({ open: {}, segs: S, faces: [two[0], big, ...more] }).windows.map(w => w.i), [1]);
});

test('丸いベンチの輪郭（同じ半径の円弧3つ・板の線が無い）は扉と見ない。扉の板がある円弧・2つだけの円弧は残す', async () => {
  const { roundArcs } = await import('../js/openfix.js');
  const c3 = [[0, 0], [0.46, 0], [0.23, 0.4]].map(c => ({ c, m: [c[0] + 0.5, c[1]], r: 0.58 })), slat = [[-1, 0.2, 1, 0.2]];
  assert.equal(roundArcs(c3, slat).length, 3);
  assert.equal(roundArcs(c3, [...slat, [0, 0, 0, 0.58], [0.46, 0, 0.46, 0.58], [0.23, 0.4, 0.23, 0.98]]).length, 0, '板の線がある＝扉');
  assert.equal(roundArcs(c3.slice(0, 2), slat).length, 0);
  const R1 = { i: 1, poly: [[-3, -3], [3, -3], [3, 3], [-3, 3]], area: 36, cx: 0, cy: 0 }, d = { ty: 'd', len: 0.5, a: [-0.3, -0.1], b: [0.2, -0.1], n: [0, -1] }, wall = { ty: 'd', len: 0.8, a: [-3, 1], b: [-3, 1.8], n: [-1, 0] };
  assert.deepEqual(fixOpenings({ open: { 1: [d, wall] }, segs: slat, faces: [R1], doors: c3, leaf: slat }).open[1], [wall]);
});

test('部屋のふちに無い開口は外す：真ん中の扉・同じ所の2重の開口。ふちの扉・中に含む便所との境の扉は残す', async () => {

  const P = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], O = { i: 1, area: 100, poly: P(0, 0, 10, 10) }, WC = { i: 2, area: 4, poly: P(4, 4, 6, 6) };
  const edge = { ty: 'd', len: 0.8, a: [1, 0], b: [1.8, 0], n: [0, -1] }, mid = { ty: 'd', len: 0.8, a: [2, 2], b: [2.8, 2], n: [0, -1] }, core = { ty: 'd', len: 0.8, a: [4.5, 3.95], b: [5.3, 3.95], n: [0, 1] };
  let R = edgeOnly({ open: { 1: [edge, mid, core] }, faces: [O, WC] });
  assert.deepEqual(R.open[1], [edge, core]); assert.equal(R.inner, 1);
  assert.deepEqual(edgeOnly({ open: { 1: [mid] }, faces: [{ ...O, hand: true }] }).open[1], [mid], '手で直した区画は触らない');
  const wide = { ty: 'g', len: 1.4, a: [9.7, 3], b: [9.74, 4.4], n: [1, 0] }, door = { ty: 'd', len: 1, a: [10, 3.3], b: [10, 4.3], n: [1, 0] };
  R = edgeOnly({ open: { 1: [wide, door] }, faces: [O] }); assert.deepEqual(R.open[1], [door]); assert.equal(R.twice, 1);
  assert.deepEqual(edgeOnly({ open: { 1: [wide] }, faces: [O] }).open[1], [wide], 'すぐ外に扉が無ければ残す');
});

test('廊下をまたいで一直線に並んだ壁の端どうしは、開口と見ない（間を廊下の壁の線が横切る）', () => {
  const v = (x, y0, y1) => [[x, y0, x, y1], [x + 0.2, y0, x + 0.2, y1]];   // 縦の壁
  const segs = [...v(3, 0, 1.7), [3, 1.7, 3.2, 1.7], ...v(3, 5, 8), [3, 5, 3.2, 5]], cross = [[0, 3.4, 6, 3.4], [0, 3.6, 6, 3.6]];
  const faces = [R(1, 0, 0, 3, 8), R(2, 3.2, 0, 6, 8)];
  const g = S => Object.values(fixOpenings({ open: {}, segs: S, faces }).open).flat().filter(r => r.ty === 'g' && r.src === 'jamb').length;
  assert.equal(g(segs), 2, '横切る線が無ければ、扉の無い開口');
  assert.equal(g([...segs, ...cross]), 0);
});

test('扉の閉まる所：板の線が枠の厚みの分だけ吊元の先まであっても、壁の線が扉の所を通して描いてあっても分かる', () => {
  const door = { c: [5, 0], m: [5 - 0.6 * Math.SQRT1_2, 0.6 * Math.SQRT1_2], r: 0.6 }, leaf = [5, -0.1, 5, 0.6], wall = [3, 0, 6, 0];
  const Q = doorClosings([door], [leaf, wall, [5, 0, 4.4, 0]])[0];
  assert.deepEqual(Q.u.map(x => Math.round(x)), [-1, 0]);
  assert.equal(doorClosings([door], [leaf, wall, [5, -2, 5, 3]])[0], null, '板の向きにも通しの線がある時は決めない');
});

test('1枚の扉が半分ずつ2つに割れて出た所・短く出た所は、扉の幅の1つにそろえる', () => {
  const faces = [R(1, 0, 0, 6, 3), R(2, 0, 3.1, 6, 6)], q = { c: [2, 3], m: [2 + 0.8 * Math.SQRT1_2, 3 - 0.8 * Math.SQRT1_2], r: 0.8 };
  const segs = [[0, 3, 2, 3], [2.8, 3, 6, 3], [0, 3.1, 2, 3.1], [2.8, 3.1, 6, 3.1], [2, 3, 2, 3.1], [2.8, 3, 2.8, 3.1]], leaf = [...segs, [2, 3, 2, 2.2]];
  const half = [{ ty: 'd', len: 0.45, a: [2, 3], b: [2.4, 2.8], n: [0.4, 0.9] }, { ty: 'd', len: 0.45, a: [2.4, 2.8], b: [2.8, 3], n: [-0.4, 0.9] }], short = { ty: 'd', len: 0.74, a: [2.03, 3.1], b: [2.77, 3.1], n: [0, -1] };
  const X = fixOpenings({ open: { 1: half, 2: [short] }, segs, faces, doors: [q], leaf }), d = i => X.open[i].filter(r => r.ty === 'd');
  assert.deepEqual([d(1).length, d(1)[0].len, d(2).length, d(2)[0].len], [1, 0.8, 1, 0.8]);
});

test('両引き戸：左右の板が同じ線の上で突き合わせ・真ん中に区切り・壁の面の線が無い物は、外に面していても扉。引違い窓は窓のまま', () => {
  const W = wall(2, 4, 0, 0.15), room = [R(1, 0, 0.15, 6, 5)], leaf = (o, a, b) => [a, o, b, o];
  const split = [...W, leaf(0.06, 2, 3), leaf(0.06, 3, 4), leaf(0.09, 2, 3), leaf(0.09, 3, 4), [3, 0.06, 3, 0.09]];
  const X = fixOpenings({ open: {}, segs: split, faces: room });
  assert.deepEqual((X.open[1] || []).map(r => [r.ty, r.len]), [['d', 2]]); assert.equal(X.windows.length, 0);
  const win = [...W, leaf(0, 2, 4), leaf(0.15, 2, 4), leaf(0.06, 2, 3.02), leaf(0.09, 2.98, 4), [3, 0.06, 3, 0.09]];
  assert.equal((fixOpenings({ open: {}, segs: win, faces: room }).open[1] || []).length, 0);
});
test('同じ種類の長い扉の中に入っている短い扉は、2重なので外す。種類が違う・向きが反対・はみ出す物は残す', () => {
  const room = [{ i: 1, area: 20, poly: [[0, 0], [5, 0], [5, 4], [0, 4]] }], d = (a, b, o = {}) => ({ ty: 'd', len: Math.abs(b - a), a: [a, 0], b: [b, 0], n: [0, -1], ...o });
  const X = edgeOnly({ faces: room, open: { 1: [d(1, 3, { pair: 'double' }), d(1, 2, { src: 'leaf' })] } }); assert.deepEqual(X.open[1].map(r => r.len), [2]); assert.equal(X.twice, 1);
  assert.equal(edgeOnly({ faces: room, open: { 1: [d(1, 3), d(2.5, 3.5)] } }).open[1].length, 2);
  assert.equal(edgeOnly({ faces: room, open: { 1: [d(1, 3), d(1, 2, { ty: 'g' })] } }).open[1].length, 2);
});
