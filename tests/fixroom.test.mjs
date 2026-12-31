/* 部屋の名前で器具の種類を直す（js/fixroom.js）の決まりのテスト。四角い部屋と箱だけで決まりを確かめる（図面の正解・読み取りの点数ではない） */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { roomTypes, roomFinder } from '../js/fixroom.js';
import { innards, curvesOf } from '../js/fixextra.js';

const sq = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const room = (name, o = {}) => ({ faces: [{ i: 1, name: '', area: 20, poly: sq(0, 0, 5, 4) }], zones: [{ name, faces: [1] }], ...o });
const one = (name, t, b, o = {}, f = {}) => roomTypes([{ t, b, ...f }], room(name, o))[0];
const box4 = (x0, y0, x1, y1) => [[x0, y0, x1, y0], [x1, y0, x1, y1], [x1, y1, x0, y1], [x0, y1, x0, y0]];
const circle = (x, y, r) => Array.from({ length: 24 }, (_, k) => { const p = a => [x + r * Math.cos(a * Math.PI / 12), y + r * Math.sin(a * Math.PI / 12)]; return [...p(k), ...p(k + 1)]; });

test('休憩室・給湯室の長い台はキッチン。便所・洗面のある部屋、短い台は洗面台のまま', () => {
  const b = [0, 0, 1.2, 0.65];
  assert.equal(one('職員休憩室', 'counter', b).shown, 'kitchen');
  assert.equal(one('給湯室', 'counter', b).shown, 'kitchen');
  assert.equal(one('女子便所', 'counter', b), null);
  assert.equal(one('洗面・休憩', 'counter', b), null);
  assert.equal(one('休憩室', 'counter', [0, 0, 0.75, 0.55]), null);
  assert.equal(one('給湯室', 'counter', [0, 0, 0.5, 0.4]).shown, 'kitchen', '給湯室は、流しの部分だけの小さい箱も流し台');
  assert.equal(one('', 'counter', b), null, '部屋の名前が無い時は何もしない');
});

test('掃除用具の部屋・「SK」の文字のそばの流しは SK', () => {
  assert.equal(one('用具庫', 'sink', [0, 0, 0.5, 0.45]).shown, 'slop');
  assert.equal(one('用具庫', 'sink', [0, 0, 0.35, 0.3]), null, '小さい手洗い');
  assert.equal(one('女子便所', 'sink', [0, 0, 0.5, 0.45], { texts: [{ t: 'SK', x: 0.6, y: 0.6 }] }).shown, 'slop');
  assert.equal(one('女子便所', 'sink', [0, 0, 0.5, 0.45], { texts: [{ t: 'SK', x: 2, y: 2 }] }), null, '離れた SK');
});

test('寝室・診察室などの、鉢の無い台・便器に見える椅子・浴槽に見える机は、器具ではない（要確認の印も付く）', () => {
  const c = one('主寝室', 'counter', [0, 0, 1.2, 0.6], { segs: box4(0, 0, 1.2, 0.6) }); assert.equal(c.shown, 'other'); assert.equal(c.confirm, true);
  assert.equal(one('主寝室', 'counter', [0, 0, 1.2, 0.6]), null, '線が無い図面では、鉢が無いとは言えない');
  assert.equal(one('洋室', 'counter', [0, 0, 0.75, 0.55], { segs: circle(0.37, 0.27, 0.17) }), null, '鉢のある洗面台は残す');
  assert.equal(one('診察室', 'toilet', [2, 2, 2.8, 2.45]).shown, 'other');
  assert.equal(one('LDK', 'bath', [2, 1, 3.6, 1.85]).shown, 'other');
  assert.equal(one('浴室', 'bath', [0, 0, 1.6, 0.8]), null);
  assert.equal(one('寝室・便所', 'toilet', [2, 2, 2.8, 2.45]), null);
});

test('便所の小さすぎる浴槽は便器', () => {
  assert.equal(one('幼児トイレ', 'bath', [0, 0, 0.34, 0.43]).shown, 'toilet');
  assert.equal(one('幼児トイレ', 'bath', [0, 0, 1.4, 0.7]), null);
});

test('人が決めた器具・線の形で決めた器具・300㎡ を超える所の器具には掛けない', () => {
  assert.equal(one('主寝室', 'counter', [0, 0, 1.2, 0.6], { segs: box4(0, 0, 1.2, 0.6) }, { lock: true }), null);
  assert.equal(one('主寝室', 'counter', [0, 0, 1.2, 0.6], { segs: box4(0, 0, 1.2, 0.6) }, { how: true }), null);
  assert.equal(roomTypes([{ t: 'toilet', b: [2, 2, 2.8, 2.45] }], { faces: [{ i: 1, name: '', area: 900, poly: sq(0, 0, 30, 30) }], zones: [{ name: '相談室', faces: [1] }] })[0], null);
});

test('2つの部屋に同じくらい接している器具は、部屋を決めない', () => {
  const find = roomFinder({ faces: [{ i: 1, name: '寝室', area: 16, poly: sq(0, 0, 4, 4) }, { i: 2, name: '浴室', area: 16, poly: sq(4.1, 0, 8, 4) }] });
  assert.equal(find([3.75, 1, 4.35, 2]), null);
  assert.equal(find([0, 1, 0.6, 2]).name, '寝室');
  assert.equal(innards([0, 0, 1, 1], circle(0.5, 0.5, 0.17)).curves, 24);
});

/* ---- 箱の中の形で決める物（部屋の名前が無くても） ---- */
const rect = box4;
const shape = (t, b, segs) => roomTypes([{ t, b }], { faces: [], zones: [], segs })[0];

test('ほぼ正方形の箱に、四角い深い槽・真ん中の排水・水栓1つ → SK。水栓2つ・丸い鉢は SK にしない', () => {
  const b = [0, 0, 0.5, 0.45], base = [...rect(0, 0, 0.5, 0.45), ...rect(0.05, 0.05, 0.45, 0.39), ...circle(0.25, 0.22, 0.03)];
  assert.equal(shape('sink', b, [...base, ...circle(0.25, 0.42, 0.02)]).shown, 'slop');
  assert.equal(shape('sink', b, [...base, ...circle(0.15, 0.42, 0.02), ...circle(0.35, 0.42, 0.02)]), null);
  assert.equal(shape('sink', b, [...rect(0, 0, 0.5, 0.45), ...circle(0.25, 0.2, 0.17), ...circle(0.25, 0.2, 0.03), ...circle(0.25, 0.42, 0.02)]), null);
});

test('真ん中に長い線が通る台（ハンガーパイプ・ベビーシート）と、枕のある寝台は、器具ではない', () => {
  const w = shape('counter', [0, 0, 1.2, 0.6], [...rect(0, 0, 1.2, 0.6), [0.05, 0.3, 1.15, 0.3]]); assert.equal(w.shown, 'other'); assert.equal(w.confirm, true);
  assert.equal(shape('counter', [0, 0, 1.2, 0.6], [...rect(0, 0, 1.2, 0.6), [0.05, 0.52, 1.15, 0.52]]), null, '奥の線は水切りの立ち上がり');
  assert.equal(shape('counter', [0, 0, 1.9, 0.7], [...rect(0, 0, 1.9, 0.7), ...rect(0.05, 0.05, 0.4, 0.65)]).shown, 'other', '寝台');
  assert.equal(shape('counter', [0, 0, 1.9, 0.7], [...rect(0, 0, 1.9, 0.7), ...rect(0.05, 0.15, 0.4, 0.5)]), null, '片方に寄った流し');
});

test('台のふちになる直線がどこにも無い物（会社のマーク・いす）は、洗面台ではない', () => {
  const wall = [[-1, 1, 4, 1], [-1, 1, -1, -1]], logo = [[0, 0, 0.5, 0.5], [0.5, 0.5, 0.6, 0.5], [0.6, 0.5, 0.3, 0], [0.7, 0, 1, 0.5]];
  assert.equal(shape('counter', [0, 0, 1, 0.5], [...wall, ...logo]).rule, 'shape-noedge');
  assert.equal(shape('counter', [0, 0, 1, 0.5], [...wall, ...logo, [-1, 0, 4, 0]]), null, '壁ぎわ');
  assert.equal(shape('counter', [0, 0, 1, 0.5], [[-1, -2, 4, 2], [0, 0, 0.5, 0.5]]), null, '斜めの図面では分からない');
});

test('外側が四角い台に、排水と水栓の丸が組である「便器」は洗面台。タンクと楕円の便器はそのまま', () => {
  const pair = [...circle(0.2, 0.4, 0.02), ...circle(0.35, 0.4, 0.02)];
  assert.equal(shape('toilet', [0, 0, 0.42, 0.8], [...rect(0, 0, 0.42, 0.8), ...pair]).shown, 'counter');
  assert.equal(shape('toilet', [0, 0, 0.42, 0.8], [...rect(0, 0.6, 0.42, 0.8), ...circle(0.21, 0.3, 0.19), ...circle(0.21, 0.7, 0.015)]), null);
});

test('器具の絵の折れ線から、図面の線に無い曲線だけを取り出す（上下は逆・mm）', () => {
  const n = 24, P = Array.from({ length: n + 1 }, (_, k) => [Math.round(1000 + 200 * Math.cos(k * 2 * Math.PI / n)), Math.round(-3000 + 200 * Math.sin(k * 2 * Math.PI / n))]);
  const path = `M${P[0][0]} ${P[0][1]}` + P.slice(1).map((p, k) => `l${p[0] - P[k][0]} ${p[1] - P[k][1]}`).join('') + 'M0 0l1000 0l0 500l-1000 0l0 -500';
  const c = curvesOf(path); assert.equal(c.length, n); assert.ok(c.every(s => Math.abs(Math.hypot(s[0] - 1, s[1] - 3) - 0.2) < 0.003));
  assert.equal(curvesOf(path, c).length, 0, '図面の線にもうある物は足さない');
});

test('洗濯機・照明の大きい丸だけの箱と、開いた扉の板でできた四角は、洗面台ではない', () => {
  const b = [0, 0, 1.2, 0.7], top = rect(...b);
  assert.equal(shape('counter', b, [...top, ...circle(0.6, 0.35, 0.29)]).rule, 'shape-bigcircle');
  assert.equal(shape('counter', b, [...top, ...circle(0.6, 0.35, 0.29), ...circle(0.6, 0.35, 0.2)]).rule, 'shape-bigcircle', '洗濯機の中の円');
  assert.equal(shape('counter', b, [...top, ...circle(0.6, 0.35, 0.2)]), null, '直径 40cm の鉢');
  /* 吊元 (0,0)・半径 0.8・右へ開いた板は (0,0)-(0,0.8)。箱の左の辺がその板 */
  const q = [0, 0, 0.5, 0.9], leaf = [{ c: [0, 0], m: [0.8 * Math.SQRT1_2, 0.8 * Math.SQRT1_2], r: 0.8 }], go = doors => roomTypes([{ t: 'counter', b: q }], { segs: rect(...q), doors, scale: 1 })[0];
  assert.equal(go(leaf).rule, 'shape-doorleaf'); assert.equal(go([]), null);
});

test('四辺のうち1つしか端まで線が無い箱（机といすの重なり）は、洗面台ではない。L字の台は残す', () => {
  const b = [0, 0, 1.1, 0.7], one = [[0, 0, 1.1, 0], [0, 0.7, 0.5, 0.7], [0, 0, 0, 0.4], [1.1, 0, 1.1, 0.35]];
  assert.equal(shape('counter', b, one).rule, 'shape-ragged');
  assert.equal(shape('counter', b, [[0, 0, 1.1, 0], [0, 0, 0, 0.7], [0, 0.7, 0.5, 0.7], [1.1, 0, 1.1, 0.35]]), null, 'L字');
  assert.equal(shape('counter', b, [[0, 0, 1.1, 0]]), null, '線が1本だけ（ほかの辺がまったく無い）では決めない');
});

test('同じ部屋に鉢や水栓を描いた洗面台があるのに、中が空の箱は、器具ではない', () => {
  const faces = [{ i: 1, name: '', area: 24, poly: sq(0, 0, 6, 4) }, { i: 2, name: '', area: 24, poly: sq(10, 0, 16, 4) }], drawn = [1, 0, 2, 0.5], bare = [4, 0, 4.5, 0.5], far = [12, 0, 12.5, 0.5];
  const segs = [...rect(...drawn), ...circle(1.5, 0.2, 0.02), ...circle(1.5, 0.4, 0.02), ...rect(...bare), ...rect(...far)];
  const go = items => roomTypes(items, { faces, zones: [{ faces: [1], name: '便所' }, { faces: [2], name: '便所' }], segs, scale: 1 });
  const R = go([{ t: 'counter', b: drawn }, { t: 'sink', b: bare }, { t: 'sink', b: far }]);
  assert.equal(R[0], null); assert.equal(R[1].rule, 'room-bare'); assert.equal(R[1].confirm, true); assert.equal(R[2], null, '別の部屋（比べる物が無い）');
  assert.equal(go([{ t: 'counter', b: drawn }, { t: 'sink', b: bare, lock: true }])[1], null, '人が決めた器具');
  assert.equal(go([{ t: 'sink', b: bare }])[0], null, '比べる物が無い');
});

test('区画に名前が無い所は、いちばん近い部屋の名前の字で見る：テラスの椅子・湯につかる人・便所の字が無いリビングの椅子。便所の便器は残す', () => {
  const at = (t, b, texts, f = {}) => roomTypes([{ t, b, ...f }], { faces: [], zones: [], texts })[0];
  const b = [2, 2, 2.4, 2.65];
  assert.equal(at('toilet', b, [{ t: '屋外テラス', x: 3, y: 3 }]).shown, 'other');
  assert.equal(at('urinal', b, [{ t: '屋外温泉', x: 3, y: 3 }]).shown, 'other');
  assert.equal(at('toilet', b, [{ t: 'リビング', x: 3, y: 3 }, { t: 'トイレ', x: 15, y: 4 }]).shown, 'other');
  assert.equal(at('toilet', b, [{ t: 'リビング', x: 3, y: 3 }]), null, '便所の字が1つも無い図面では決めつけない');
  assert.equal(at('toilet', b, [{ t: '廊下', x: 3, y: 3 }, { t: 'トイレ', x: 15, y: 4 }]), null, '廊下のそばの、名前の無いユニットバス');
  assert.equal(at('toilet', b, [{ t: 'リビング', x: 3, y: 3 }, { t: 'トイレ', x: 5, y: 4 }]), null, 'まわりに便所の字がある');
  assert.equal(at('toilet', b, [{ t: '便所', x: 3, y: 3 }]), null);
  assert.equal(at('urinal', b, [{ t: '男子トイレ', x: 3, y: 3 }]), null);
  assert.equal(at('toilet', b, []), null, '字が無い時は何もしない');
  assert.equal(at('toilet', b, [{ t: '屋外テラス', x: 12, y: 3 }]), null, '遠い字は使わない');
  assert.equal(at('toilet', b, [{ t: '屋外テラス', x: 3, y: 3 }], { lock: true }), null, '人が決めた物は変えない');
  assert.ok(at('toilet', b, [{ t: '屋外テラス', x: 3, y: 3 }]).confirm, '理由と確認の印を付ける');
});

test('廊下とつながって見えるユニットバスの浴槽・便器は残し、廊下・玄関の排水の無い台だけ外す', () => {
  const segs = box4(0, 0, 1.2, 0.4);
  assert.equal(one('廊下', 'bath', [0, 0, 1.4, 0.75]), null);
  assert.equal(one('廊下', 'toilet', [0, 0, 0.4, 0.7]), null);
  assert.equal(one('玄関', 'counter', [0, 0, 1.2, 0.4], { segs }).shown, 'other');
});

test('テレビ台：「65inch」の字がそばにあり、中が空の「浴槽」。字が無ければ浴槽のまま', () => {
  const b = [0, 0, 0.8, 1.3], segs = box4(0, 0, 0.8, 1.3), at = texts => roomTypes([{ t: 'bath', b }], { faces: [], zones: [], texts, segs })[0];
  assert.equal(at([{ t: '65inch', x: 0.9, y: 0.6 }]).shown, 'other');
  assert.equal(at([{ t: '1650', x: 0.9, y: 0.6 }]), null);
});

test('入れ子の四角の浴槽がある浴室：そばの人の絵の「浴槽」と、浴槽の中の小さい器具だけ外す', () => {
  const tub = [0, 0, 1.7, 1], segs = [...box4(0, 0, 1.7, 1), ...box4(0.06, 0.06, 1.64, 0.94)];
  const R = roomTypes([{ t: 'bath', b: tub, how: 'tub' }, { t: 'bath', b: [0.2, 1.5, 1, 2.6] }, { t: 'sink', b: [0.7, 0.6, 1, 0.9] }, { t: 'counter', b: [0, 3.2, 1.2, 3.7] }], { faces: [], zones: [], texts: [], segs });
  assert.deepEqual(R.map(r => r && r.shown), [null, 'other', 'other', null]);
  const two = roomTypes([{ t: 'bath', b: tub, how: 'tub' }, { t: 'bath', b: [2, 0, 3.7, 1] }], { faces: [], zones: [], texts: [], segs: [...segs, ...box4(2, 0, 3.7, 1), ...box4(2.06, 0.06, 3.64, 0.94)] });
  assert.equal(two[1], null, '隣の浴槽も入れ子の四角なら残す');
});

test('図面のほかの洗面台には全部鉢が描いてあるのに、1つだけ中が空の長い箱は、洗面台ではない（担当表44番）', () => {
  const faces = [0, 1, 2, 3].map(k => ({ i: k + 1, name: '', area: 24, poly: sq(k * 10, 0, k * 10 + 6, 4) })), drawn = [0, 1, 2].map(k => [k * 10 + 1, 0, k * 10 + 2, 0.5]), long = [31, 0, 34, 0.6], short = [31, 0, 32, 0.5];
  const base = drawn.flatMap(b => [...rect(...b), ...circle(b[0] + 0.5, 0.2, 0.02), ...circle(b[0] + 0.5, 0.4, 0.02)]);
  const go = (b, name = '', n = 3) => roomTypes([...drawn.slice(0, n), b].map(q => ({ t: 'counter', b: q })), { faces, zones: faces.map(f => ({ faces: [f.i], name: f.i === 4 ? name : '' })), segs: [...base, ...rect(...b)], scale: 1 }).pop();
  assert.equal(go(long).rule, 'sheet-bare'); assert.equal(go(long).confirm, true);
  assert.equal(go(short), null, '普通の長さの台は残す'); assert.equal(go(long, '洗面所'), null, '名前のある水まわり'); assert.equal(go(long, '', 2), null, '比べる台が2つだけ');
});
