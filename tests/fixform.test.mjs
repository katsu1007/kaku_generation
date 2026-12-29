/* 形で見つける器具（js/fixform.js）の決まりのテスト。線だけで決まりを確かめる（図面の正解・読み取りの点数ではない） */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toiletsOf, basinsOf, loopsOf, findByForm } from '../js/fixform.js';

const L = (...p) => ({ p });
const rect = (x0, y0, x1, y1) => L([x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]);
const arc = (x, y, rx, ry, a0 = 0, a1 = 360, n = 40) => L(...Array.from({ length: n + 1 }, (_, k) => { const a = (a0 + (a1 - a0) * k / n) * Math.PI / 180; return [x + rx * Math.cos(a), y + ry * Math.sin(a)]; }));
const burst = it => it.p.slice(1).map((q, k) => L(it.p[k], q));   // 細かい線にばらす（PDF・分解した図面）
const move = (I, f) => I.map(e => L(...e.p.map(f)));
/* 壁を背にした洋便器：タンク 0.44×0.18、だ円の便座 0.37×0.5 */
const wall = [L([-3, 0], [3, 0]), L([-3, -0.12], [3, -0.12])];
const wc = [rect(-0.22, 0, 0.22, 0.18), arc(0, 0.43, 0.185, 0.27)];

test('便器：タンクと丸い便座がそろい、壁を背にした物', () => {
  const T = toiletsOf([...wall, ...wc]); assert.equal(T.length, 1); assert.equal(T[0].t, 'toilet');
  const b = T[0].b; assert.ok(Math.abs(b[1]) < 0.03 && Math.abs(b[3] - 0.7) < 0.02 && Math.abs(b[2] - b[0] - 0.44) < 0.03);
  /* 向きが違っても・線が細かく切れていても同じ。back は背中（タンク側）の向き */
  assert.equal(T[0].back, 'S');
  for (const [f, back] of [[q => [q[0], -q[1]], 'N'], [q => [q[1], q[0]], 'W'], [q => [-q[1], q[0]], 'E']]) { const R = toiletsOf(move([...wall, ...wc], f)); assert.equal(R.length, 1); assert.equal(R[0].back, back); }
  assert.equal(toiletsOf([...wall, ...wc].flatMap(burst)).length, 1);
  /* 便座の内側の線があっても1つ */
  assert.equal(toiletsOf([...wall, ...wc, arc(0, 0.43, 0.15, 0.22)]).length, 1);
});
test('便器ではない物：壁から離れた物・丸いテーブル・背もたれのあるいす・机と丸いす', () => {
  assert.equal(toiletsOf(wc).length, 0);
  assert.equal(toiletsOf([...move(wall, q => [q[0], q[1] - 0.6]), ...wc]).length, 0);
  assert.equal(toiletsOf([...wall, arc(0, 0.5, 0.25, 0.25)]).length, 0);
  /* 奥行 45cm のいす（背もたれ 5cm）を壁に付けた物 */
  assert.equal(toiletsOf([...wall, rect(-0.22, 0, 0.22, 0.05), arc(0, 0.2, 0.21, 0.25, 0, 180), L([-0.21, 0.2], [-0.21, 0.05]), L([0.21, 0.2], [0.21, 0.05])]).length, 0);
  /* 壁ぎわの机（奥行 60cm）の手前の丸いす */
  assert.equal(toiletsOf([...wall, rect(-0.6, 0, 0.6, 0.6), arc(0, 0.85, 0.18, 0.2)]).length, 0);
});
const kinds = I => basinsOf(loopsOf(I)).map(x => x.t).sort().join(',');
test('手洗い・洗面台・掃除流し・流し台・浴槽', () => {
  assert.equal(kinds([rect(0, 0, 0.5, 0.4), arc(0.25, 0.17, 0.17, 0.12), arc(0.25, 0.17, 0.02, 0.02), arc(0.25, 0.35, 0.02, 0.02)]), 'sink');
  assert.equal(kinds([rect(0, 0, 0.75, 0.5), arc(0.37, 0.22, 0.22, 0.15), arc(0.37, 0.22, 0.02, 0.02)]), 'counter');
  assert.equal(kinds([rect(0, 0, 1.6, 0.55), ...[0.4, 1.2].flatMap(x => [arc(x, 0.25, 0.2, 0.15), arc(x, 0.25, 0.02, 0.02)])]), 'counter');
  assert.equal(kinds([rect(0, 0, 0.5, 0.45), rect(0.06, 0.05, 0.44, 0.35), arc(0.25, 0.2, 0.03, 0.03), arc(0.25, 0.4, 0.02, 0.02)]), 'slop');
  assert.equal(kinds([rect(0, 0, 2.4, 0.65), rect(0.2, 0.1, 0.9, 0.5), arc(0.5, 0.3, 0.03, 0.03), arc(1.6, 0.3, 0.1, 0.1), arc(2, 0.3, 0.1, 0.1)]), 'kitchen');
  assert.equal(kinds([rect(0, 0, 1.6, 0.8), rect(0.08, 0.08, 1.52, 0.72), arc(1.35, 0.4, 0.025, 0.025)]), 'bath');
});
test('器具ではない物：引き出しの机・洗濯機パン・水栓が2つの汚物流し・便器のタンク・鉢だけの丸', () => {
  assert.equal(kinds([rect(0, 0, 1.2, 0.7), rect(0.8, 0.05, 1.15, 0.65)]), '');
  assert.equal(kinds([rect(0, 0, 0.64, 0.64), rect(0.05, 0.05, 0.59, 0.59), arc(0.52, 0.12, 0.04, 0.04)]), '');
  assert.equal(kinds([rect(0, 0, 0.6, 0.52), rect(0.08, 0.08, 0.52, 0.4), arc(0.3, 0.24, 0.03, 0.03), arc(0.18, 0.46, 0.02, 0.02), arc(0.42, 0.46, 0.02, 0.02)]), '');
  assert.equal(kinds([rect(0, 0, 0.44, 0.2), rect(0.03, 0.03, 0.41, 0.17), arc(0.08, 0.1, 0.02, 0.02)]), '');
  assert.equal(kinds([arc(0, 0, 0.2, 0.2), arc(0, 0, 0.02, 0.02)]), '');
});
test('小便器：同じ壁ぎわに2つ以上並ぶ時だけ（1つだけの物は、手洗いと区別が付かない）', () => {
  const U = x => [L([x - 0.18, 0], [x - 0.18, 0.2], ...arc(x, 0.2, 0.18, 0.18, 180, 0, 20).p, [x + 0.18, 0.2], [x + 0.18, 0], [x - 0.18, 0]), arc(x, 0.17, 0.1, 0.12), arc(x, 0.15, 0.02, 0.02)];
  assert.equal(kinds([...U(0), ...U(0.8), ...U(1.6)]), 'urinal,urinal,urinal'); assert.equal(kinds(U(0)), '');
});
test('今ある器具と重なる物は足さない。便器の形なのに洗面台と数えている物は直す', () => {
  const items = [...wall, ...wc];
  assert.equal(findByForm({ items }).add.length, 1);
  assert.deepEqual(findByForm({ items, fixtures: [{ t: 'toilet', b: [-0.2, 0, 0.2, 0.5] }] }), { add: [], fix: [], bare: [] });
  const f = findByForm({ items, fixtures: [{ t: 'sink', b: [5, 5, 5.4, 5.4] }, { t: 'counter', b: [-0.22, 0, 0.22, 0.6] }] }); assert.equal(f.add.length, 0); assert.deepEqual(f.fix.map(x => [x.i, x.t, x.back]), [[1, 'toilet', 'S']]);
  /* 「器具ではない」と決めた物は、今ある器具と見ない。表題欄・表の中は探さない */
  assert.equal(findByForm({ items, fixtures: [{ t: 'other', b: [-1, 0, 1, 0.6] }] }).add.length, 1);
  /* 同じ所の「器具ではない」と外した物は、2つ重ねずにそれを直す */
  const g = findByForm({ items, fixtures: [{ t: 'other', b: [-0.22, 0, 0.22, 0.7] }] }); assert.equal(g.add.length, 0); assert.deepEqual(g.fix.map(x => [x.i, x.t]), [[0, 'toilet']]);
  assert.equal(findByForm({ items, skip: [[-1, -1, 1, 1]] }).add.length, 0);
});
test('流し台の中の鉢・こんろを別の器具と数えている物は、流し台1つにまとめる', () => {
  const items = [rect(0, 0, 2.4, 0.65), rect(0.2, 0.1, 0.9, 0.5), arc(0.5, 0.3, 0.03, 0.03), arc(1.6, 0.3, 0.1, 0.1), arc(2, 0.3, 0.1, 0.1)];
  const f = findByForm({ items, fixtures: [{ t: 'counter', b: [0.2, 0.1, 0.9, 0.5] }, { t: 'sink', b: [1.5, 0.2, 1.7, 0.4] }] });
  assert.equal(f.add.length, 0); assert.deepEqual(f.fix.map(x => [x.i, x.t]), [[0, 'kitchen'], [1, 'other']]);
});
test('蛇口の口が鉢の辺の真ん中から中へ向いている物は、手洗い（排水の丸が無くてもよい）', () => {
  const tap = (x, y) => L([x - 0.01, y], [x - 0.01, y - 0.09], ...arc(x, y - 0.09, 0.01, 0.01, 180, 360, 8).p, [x + 0.01, y - 0.09], [x + 0.01, y]);
  assert.equal(kinds([rect(0, 0, 0.35, 0.55), tap(0.175, 0.5)]), 'sink');
  assert.equal(kinds([rect(0, 0, 0.35, 0.55), tap(0.05, 0.5)]), ''); assert.equal(kinds([rect(0, 0, 0.9, 0.9), tap(0.45, 0.85)]), '');
  /* 手前のふちが描いていない鉢：左右のふちがそろっていれば手洗い。片方が長い・片方しか無い時は使わない */
  const tapAt = [tap(0.2, 0.4), ...wall], add = I => findByForm({ items: [...tapAt, ...I], fixtures: [] }).add.map(x => [x.t, x.b.map(v => Math.round(v * 100) / 100).join()].join(' '));
  assert.deepEqual(add([L([0.07, 0.05], [0.07, 0.25]), L([0.07, 0.25], [0.07, 0.45]), L([0.33, 0.05], [0.33, 0.45])]), ['sink 0.07,0.05,0.33,0.45']);
  assert.deepEqual(add([L([0.07, 0.05], [0.07, 0.45]), L([0.33, 0.05], [0.33, 0.8])]), []); assert.deepEqual(add([L([0.07, 0.05], [0.07, 0.45])]), []);
  /* 椅子の座面の持ち手の穴（両端が丸い）は、蛇口ではない */
  assert.equal(kinds([rect(0, 0, 0.4, 0.4), L([0.14, 0.18], [0.26, 0.18], ...arc(0.26, 0.2, 0.02, 0.02, 270, 450, 8).p, [0.14, 0.22], ...arc(0.14, 0.2, 0.02, 0.02, 90, 270, 8).p)]), '');
});
test('PDF（strict）：器具の形が1つも見つからない物は bare にする。CAD では外さない', () => {
  const desk = [rect(5, 0, 6.2, 0.7), rect(5.1, 0.1, 5.5, 0.4)], tub = [rect(8, 0, 9.6, 0.85), rect(8.08, 0.08, 9.52, 0.77)], bed = [rect(12, 0, 13.2, 0.85)], items = [...wall, ...wc, ...desk, ...tub, ...bed];
  const fixtures = [{ t: 'toilet', b: [-0.22, 0, 0.22, 0.7] }, { t: 'counter', b: [5, 0, 6.2, 0.7] }, { t: 'bath', b: [8, 0, 9.6, 0.85] }, { t: 'bath', b: [12, 0, 13.2, 0.85] }, { t: 'toilet', b: [15, 0, 15.4, 0.7] }, { t: 'sink', b: [17, 0, 17.4, 0.4], how: 'basin' }];
  assert.deepEqual(findByForm({ items, fixtures, strict: true }).bare, [1, 3, 4]);
  assert.deepEqual(findByForm({ items, fixtures }).bare, []);
  /* 今は別の決まりで外れている物（raw＝元の種類）も、形が無ければ印を付ける。形がある物には付けない */
  assert.deepEqual(findByForm({ items, fixtures: [{ t: 'other', raw: 'counter', b: [5, 0, 6.2, 0.7] }, { t: 'other', raw: 'bath', b: [8, 0, 9.6, 0.85] }, { t: 'other', raw: 'other', b: [12, 0, 13.2, 0.85] }], strict: true }).bare, [0]);
  /* 八角形の便器・四角い小便器（外の形の中に、同じ中心でひと回り小さい形）は残す。食卓（大きさが 80cm を超える二重の形）は残さない */
  const oct = (cx, cy, a, b) => L(...[[-.4, -1], [.4, -1], [1, -.5], [1, .5], [.5, 1], [-.5, 1], [-1, .5], [-1, -.5], [-.4, -1]].map(q => [cx + q[0] * a, cy + q[1] * b]));
  assert.deepEqual(findByForm({ items: [...wall, oct(3, 0.4, 0.18, 0.24), oct(3, 0.4, 0.12, 0.16), rect(4, 0, 4.4, 0.35), rect(4.07, 0.06, 4.33, 0.29), rect(6, 0, 7.2, 0.7), rect(6.1, 0.08, 7.1, 0.62)],
    fixtures: [{ t: 'toilet', b: [2.8, 0, 3.2, 0.66] }, { t: 'urinal', b: [4, 0, 4.4, 0.35] }, { t: 'counter', b: [6, 0, 7.2, 0.7] }], strict: true }).bare, [2]);
  /* 図面ごと斜めに描いた所は、縦横の向きの決まりでは見られないので、外さない */
  const turn = p => ({ p: p.p.map(q => [30 + q[0] * 0.866 - q[1] * 0.5, q[0] * 0.5 + q[1] * 0.866]) }), tilt = [turn(rect(0, 0, 1.2, 0.6)), turn(rect(0.1, 0.1, 0.5, 0.4))], at = { t: 'counter', b: [29.7, 0, 31.04, 1.12] };
  assert.deepEqual(findByForm({ items: [...tilt, turn(L([-3, 0], [4, 0])), turn(L([-0.5, -2], [-0.5, 3]))], fixtures: [at], strict: true }).bare, []);
  /* 縦横の部屋に、斜めに置いた物は外す */
  assert.deepEqual(findByForm({ items: [...tilt, L([27, -0.5], [34, -0.5]), L([29, -2], [29, 3])], fixtures: [at], strict: true }).bare, [0]);
  /* 箱と同じ所に器具の形があれば、外さずにその種類へ直す */
  const f = findByForm({ items, fixtures: [{ t: 'slop', b: [-0.22, 0, 0.22, 0.7] }], strict: true }); assert.deepEqual([f.bare, f.fix.map(x => [x.i, x.t]), f.add], [[], [[0, 'toilet']], []]);
});
test('丸い鉢の小さい流し：鉢・排水の丸・外から排水へ伸びる蛇口の口がそろった物だけ', () => {
  const add = I => findByForm({ items: [...wall, ...I], fixtures: [] }).add.map(x => [x.t, x.b.map(v => Math.round(v * 100) / 100).join()].join(' '));
  const bowl = arc(1, 1, 0.105, 0.105, 0, 360, 24), drain = arc(1, 1, 0.02, 0.02, 0, 360, 16), rod = [L([1.005, 1.012], [1.13, 1.137]), L([1.012, 1.005], [1.137, 1.13])], cross = [L([0.895, 1], [1.105, 1]), L([1, 0.895], [1, 1.105])];
  assert.deepEqual(add([bowl, drain, ...cross, ...rod]), ['sink 0.9,0.9,1.1,1.1']);
  /* 排水の丸が弧に切れていてもよい */
  assert.deepEqual(add([bowl, ...[0, 90, 180, 270].map(a => arc(1, 1, 0.02, 0.02, a, a + 90, 5)), ...rod]), ['sink 0.9,0.9,1.1,1.1']);
  /* 照明・床の排水（口が無い）、線1本だけ、鉢が無い物は使わない */
  assert.deepEqual(add([bowl, drain, ...cross]), []); assert.deepEqual(add([bowl, drain, rod[0]]), []); assert.deepEqual(add([drain, ...rod]), []);
  /* PDF：小さい丸い流しの付いた台（ミニバー）は、洗面台ではなく流しで数える */
  const f = findByForm({ items: [...wall, rect(0.6, 0.6, 1.25, 2.05), bowl, drain, ...rod], fixtures: [{ t: 'counter', b: [0.6, 0.6, 1.25, 2.05] }], strict: true });
  assert.deepEqual([f.bare, f.add.map(x => x.t), f.add.some(x => 'mini' in x)], [[0], ['sink'], false]);
  /* 引き戸の丸いつまみなど、外で止まる線は使わない */
  assert.deepEqual(add([bowl, drain, L([1.1, 1.107], [1.2, 1.207]), L([1.107, 1.1], [1.207, 1.2])]), []);
});
