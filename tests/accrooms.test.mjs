/* 部屋の広さ・部屋の候補の決まり（2026-12-26 に足した物）のテスト。
 * 期待値は四角い部屋の寸法から手で書いた（図面の正解・読み取りの点数ではない） */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { absorbBoxes } from '../js/facemerge.js';
import { roomHoles } from '../js/drawing.js';
import { mergeOpen } from '../js/openmerge.js';
import { splitByNames, rezoneCut } from '../js/namesplit.js';
import { computeZones, nameLate, moveZone } from '../js/zones.js';
import { outsideFaces } from '../js/outside.js';
import { isRoomName, classify } from '../js/reader2/text.js';

const sq = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const box = (x0, y0, x1, y1) => [[x0, y0, x1, y0], [x1, y0, x1, y1], [x1, y1, x0, y1], [x0, y1, x0, y0]];
const F = (i, x0, y0, x1, y1, name = '', area = null) => ({ i, name, area: area == null ? (x1 - x0) * (y1 - y0) : area, peri: 0, ch: 0, poly: sq(x0, y0, x1, y1), cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 });

test('部屋の真ん中の箱（机など）は、部屋の広さに入っている分を二重に足さない', () => {
  const desk = F(1, 3, 3, 4.4, 3.7);
  const area = (host, b) => { const r = absorbBoxes({ faces: [host, b], segs: [] }), f = r.faces.find(q => q.merged); return f ? f.area : null; };
  assert.equal(area(F(0, 0, 0, 8, 8), desk), 64, '形の広さと同じ＝もう入っている');
  assert.equal(area(F(0, 0, 0, 8, 8, '', 63.02), desk), 64, '足りない分だけ足す');
  const side = F(1, 8.02, 3, 8.6, 4.4), a = area(F(0, 0, 0, 8, 8), side); if (a != null) assert.ok(Math.abs(a - 64 - side.area) < 0.02, '形の外の箱は今まで通り足す');
});

test('穴（家具の下）を床に数える時、区画の広さに入っている分は引く。穴の外のかけらは引かない', () => {
  /* 部屋 6×5。真ん中に 2×1 の机の穴がある区画（輪が1つの形なので、右から切り込みで表す） */
  const poly = [[0, 0], [6, 0], [6, 2], [2, 2], [2, 3], [6, 3], [6, 5], [0, 5]], segs = [...box(0, 0, 6, 5), ...box(2, 2, 6, 3)];
  const f = a => ({ i: 1, name: '事務室', poly, area: a }), h0 = roomHoles([f(26)], [], segs, []);
  assert.ok(h0.area > 3, '机の所は穴 ' + h0.area);
  assert.ok(roomHoles([f(28)], [], segs, []).area <= h0.area - 1.9, '広さに 2㎡ 入っていれば、その分は足さない');
  assert.ok(Math.abs(roomHoles([f(28)], [], segs, [], { parts: [[-1, -1, 2]] }).area - h0.area) < 0.05, 'その 2㎡ が別の所なら、引かない');
});

test('くびれの無い短い境目（廊下を横切る見えない線）はまとめる。出入口はまとめない', () => {
  const segs = [[0, 0, 10, 0], [0, 1.5, 10, 1.5], [0, 0, 0, 1.5], [10, 0, 10, 1.5]];
  assert.equal(mergeOpen({ faces: [F(0, 0, 0, 4.98, 1.5), F(1, 5.02, 0, 10, 1.5)], segs }).merged.length, 1, '同じ幅の廊下');
  assert.equal(mergeOpen({ faces: [F(0, 0, 0, 4.98, 1.5), F(1, 5.02, -2, 10, 3)], segs: [] }).merged.length, 0, '広がる方は出入口');
  assert.equal(mergeOpen({ faces: [F(0, 0, 0, 4.98, 1.5, '廊下'), F(1, 5.02, 0, 10, 1.5, '倉庫')], segs }).merged.length, 0, '名前が違う');
});

test('分けた区画が、どの候補にも入らなくなったら候補を足す', () => {
  const cut = { 4: { into: [10, 11] } }, faces = [{ ...F(10, 0, 0, 1, 5, '廊下') }, { ...F(11, 1, 0, 5, 5, 'ラウンジ') }];
  const z = rezoneCut([{ id: 'a', name: '廊下', faces: [4] }], cut, faces, () => 'n1');
  assert.deepEqual(z.map(q => [q.name, q.faces]), [['廊下', [10]], ['ラウンジ', [11]]]);
  assert.equal(rezoneCut([{ id: 'a', name: '廊下', faces: [7] }], cut, faces).length, 1, '初めから候補に無い区画は足さない');
});

test('区画の名前に無い部屋名（ラウンジ）も、壁の線が開口の両側にあれば分ける', () => {
  const poly = [[0, 0], [4, 0], [4, 3], [1.2, 3], [1.2, 8], [0, 8]], wall = [[1.2, 3, 4, 3], [-2, 3, -0.1, 3], [0, 0, 4, 0], [4, 0, 4, 3], [1.2, 3, 1.2, 8], [0, 0, 0, 8], [-0.1, 0, -0.1, 8]];
  const go = t => splitByNames({ faces: [{ i: 4, no: 1, name: '廊下', area: 18, peri: 22, poly }], segs: wall, texts: [{ t, x: 2.5, y: 1.5 }, { t: '廊下', x: 0.6, y: 6 }] });
  assert.ok(go('ラウンジ').cut[4]); assert.ok(!go('受付カウンター').cut[4], '家具の名前では分けない');
});

test('部屋の名前だけの言葉（客席・1年1組・WIC など）を部屋の名前と見る。長い文・器具・中心線の印は見ない', () => {
  for (const t of ['客席', 'サロン', '1年1組', 'WIC', '洗面脱衣室', '汚物処理', '用具庫', '多目的', '会議室', '通 路']) assert.ok(isRoomName(t), t);
  for (const t of ['客席床タイル貼り', '通路幅1200', 'CL', 'シャワー', '洗面', 'キッチン台', '製造番号', 'CH=2700']) assert.ok(!isRoomName(t), t);
  assert.notEqual(classify('客席'), 'room', '表・表題欄で使う見分けは変えていない');
});

test('名前の違う小さい区画（PS・汚物処理）は、隣の廊下の候補に入れない。名前があれば必ず候補に出す', () => {
  const room = (x0, y0, x1, y1) => box(x0, y0, x1, y1);
  const zones = computeZones({ segs: [...room(0, 0, 9, 1.8), ...room(9.12, 0, 10.4, 1.3)], faces: [F(1, 0, 0, 9, 1.8), F(2, 9.12, 0, 10.4, 1.3)], texts: [{ t: '廊下', x: 4, y: 1 }, { t: 'PS', x: 9.7, y: 0.6 }] });
  assert.deepEqual(zones.map(z => [z.name, z.faces]).sort(), [['PS', [2]], ['廊下', [1]]]);
  const no = computeZones({ segs: [...room(0, 0, 9, 1.8), ...room(9.12, 0, 10.4, 1.3)], faces: [F(1, 0, 0, 9, 1.8), F(2, 9.12, 0, 10.4, 1.3)], texts: [{ t: '廊下', x: 4, y: 1 }] });
  assert.ok(!no.some(z => z.name === 'PS'), '文字が無ければ名前は付かない');
});

test('後から足した区画（浴室など）は、名前の文字が中にあれば候補に足し、隣の区画の名前から外す。区画ではないと決めた所には掛けない', () => {
  const P = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  const faces = [{ i: 4, name: '洗面脱衣室・浴室', area: 3, cx: 1, cy: 1, poly: P(0, 0, 2, 1.5) }, { i: 8, name: '', area: 3, cx: 3, cy: 1, poly: P(2.1, 0, 4, 1.5) }];
  const texts = [{ t: '洗面脱衣室', x: 1, y: 0.7 }, { t: '浴室', x: 3, y: 0.7 }], zones = [{ name: '洗面脱衣室', faces: [4], area: 3 }];
  const r = nameLate({ zones, faces, texts });
  assert.deepEqual(r.zones.map(z => z.name), ['洗面脱衣室', '浴室']); assert.deepEqual(r.zones[1].faces, [8]);
  assert.equal(r.faces[0].name, '洗面脱衣室'); assert.equal(r.faces[1].name, '浴室', '足した区画にも、中の字を名前として付ける'); assert.deepEqual(r.renamed, [4, 8]);
  assert.equal(nameLate({ zones, faces, texts, off: { 8: true } }).added.length, 0);
  assert.equal(nameLate({ zones, faces: [faces[0]], texts }).faces[0].name, '洗面脱衣室・浴室', '浴室の区画が無い時は、名前を残す');
});

test('細長い収納（CL）は、名前があるので建物の外の帯と見ない', () => {
  const P = [[8.3, 8], [9, 8], [9, 4.6], [8.3, 4.6]], room = { i: 1, name: '洋室', area: 14, poly: [[4, 4.6], [8.1, 4.6], [8.1, 8], [4, 8]] };
  const segs = [...[room.poly, P].flatMap(q => q.map((a, k) => { const b = q[(k + 1) % q.length]; return [a[0], a[1], b[0], b[1]]; }))];
  const f = { i: 5, name: '', area: 2.4, poly: P };
  const no = outsideFaces({ faces: [room, f], segs, texts: [] }), yes = outsideFaces({ faces: [room, f], segs, texts: [{ t: 'CL', x: 8.6, y: 6.3 }] });
  assert.ok(!yes.includes(5)); assert.ok(no.length >= yes.length);
});

test('名前の無い小さい部屋に「洗面」とだけ書いてある時は部屋の名前にする。洗面台の箱の上に書いてあっても読む。名前のある部屋・大きい部屋はそのまま', () => {
  const P = [[0, 0], [2, 0], [2, 2], [0, 2], [0, 1.4], [0.6, 1.4], [0.6, 0.6], [0, 0.6]], f = (i, name, area, poly) => ({ i, name, area, poly, cx: 1.2, cy: 1 }), z = (name, i) => ({ id: 'z' + i, name, faces: [i] });
  const run = (x, name, area = 3.5) => nameLate({ zones: [z(name, 1)], faces: [f(1, name, area, P)], texts: [{ t: '洗面', x, y: 1 }] });
  assert.deepEqual([run(1.2, '').zones[0].name, run(1.2, '').faces[0].name], ['洗面', '洗面']);
  assert.equal(run(0.5, '').zones[0].name, '洗面', '箱の上');
  assert.equal(run(1.2, 'トイレ').zones[0].name, 'トイレ');
  assert.equal(run(1.2, '', 30).zones[0].name, '');
});

test('広い便所の端のブースは、扉でつながる便所の候補に入れる。扉の無い小さい区画・ほかの部屋の名前がある区画は入れない', () => {
  const big = F(0, 0, 1.2, 8, 6, 'トイレ'), booths = [0, 1, 2, 3].map(k => F(k + 1, k * 2, 0, k * 2 + 0.9, 1.1));
  const X = booths.flatMap(b => [b.poly[0][0], b.poly[1][0]]), segs = [...X.slice(1).map((x, k) => [X[k], 0, x, 0]), [X[7], 0, 8, 0], [8, 0, 8, 6], [8, 6, 0, 6], [0, 6, 0, 0], ...X.map(x => [x, 0, x, 1.1]), ...X.slice(1).map((x, k) => [X[k], 1.1, x, 1.1]), [X[7], 1.1, 8, 1.1], ...X.slice(1).map((x, k) => [X[k], 1.2, x, 1.2]), [X[7], 1.2, 8, 1.2]];
  const doors = [0, 1, 2].map(k => ({ c: [k * 2 + 0.1, 1.15], m: [k * 2 + 0.7, 1.15], r: 0.6 }));
  const z = computeZones({ segs, faces: [big, ...booths], texts: [{ t: 'トイレ', x: 4, y: 4 }], doors, fixtures: [] }).find(q => q.name === 'トイレ');
  assert.ok(z.faces.includes(1) && z.faces.includes(2) && z.faces.includes(3), JSON.stringify(z.faces)); assert.ok(!z.faces.includes(4), '扉が無い');
});

test('「体育館」「オフィス」なども部屋の名前。「バルコニー」「ポーチ」は部屋の名前にしない', () => {
  for (const t of ['体育館', 'オフィス', 'ユーティリティ', '試着室', '小上がり', 'スタディコーナー']) assert.ok(isRoomName(t), t);
  for (const t of ['バルコニー', 'ポーチ', 'ゴミ置場', 'オフィス家具一式', 'シャワー']) assert.ok(!isRoomName(t), t);
});

test('「洗面・ランドリー」と1つの文字で書いてある名前は、ほかの部屋に「洗面」の字があっても分けない', () => {
  const A = F(1, 0, 0, 3, 3, '洗面・ランドリー'), B = F(2, 4, 0, 6, 2);
  const r = nameLate({ zones: [{ id: 'a', name: '洗面・ランドリー', faces: [1] }, { id: 'b', name: '', faces: [2] }], faces: [A, B], texts: [{ t: '洗面・ランドリー', x: 1, y: 1 }, { t: '洗面', x: 5, y: 1 }] });
  assert.equal(r.faces.find(f => f.i === 1).name, '洗面・ランドリー');
});
test('nameLate：40㎡ を超える部屋に便所の名前だけが付いていて、便器が無ければ名前を外す', () => {
  const F = [{ i: 1, name: '男子トイレ', area: 80, cx: 5, cy: 4, poly: [[0, 0], [10, 0], [10, 8], [0, 8]] }], T = [{ t: '男子トイレ', x: 9, y: 7.8 }], Z = [{ id: 'a', name: '男子トイレ', faces: [1] }];
  const r = nameLate({ zones: Z, faces: F, texts: T }); assert.equal(r.faces[0].name, ''); assert.equal(r.zones[0].name, ''); assert.deepEqual(r.renamed, [1]);
  assert.equal(nameLate({ zones: Z, faces: F, texts: T, fixtures: [{ t: 'toilet', b: [1, 1, 1.4, 1.7] }] }).faces[0].name, '男子トイレ');
});
test('nameLate：便所の候補に、便器の無い大きい区画が入っていれば別の候補に分ける', () => {
  const R = (i, a, b, c, d) => ({ i, name: '', area: (c - a) * (d - b), cx: (a + c) / 2, cy: (b + d) / 2, poly: [[a, b], [c, b], [c, d], [a, d]] }), F = [R(1, 0, 0, 10, 8), R(2, 10.2, 0, 12, 2), R(3, 10.2, 2.1, 12, 4)], Z = [{ id: 'a', name: '女子トイレ', faces: [1, 2, 3], area: 87 }];
  const r = nameLate({ zones: Z, faces: F, texts: [] }); assert.deepEqual(r.zones.map(z => [z.name, z.faces, z.area]), [['女子トイレ', [2, 3], 7], ['', [1], 80]]);
  assert.equal(nameLate({ zones: Z, faces: F, texts: [], fixtures: [{ t: 'urinal', b: [1, 1, 1.4, 1.4] }] }).zones.length, 1, '小便器がある広い便所は分けない');
});
import { nameNear } from '../js/zones.js';
test('nameNear：窓の外に並べて書いた「待合室　CH:2980」を、名前の候補と天井高にする。見出しが2つある・CH が無い・離れている時は決めない', () => {
  const F = [{ i: 1, name: '', area: 80, cx: 5, cy: 4, poly: [[0, 0], [10, 0], [10, 8], [0, 8]] }], T = [{ t: '待合室', x: 1, y: -1 }, { t: 'CH:2980', x: 3.5, y: -1 }];
  assert.deepEqual(nameNear({ faces: F, texts: T }), { 1: { guess: '待合室', ch: 2.98 } });
  assert.deepEqual(nameNear({ faces: F, texts: T.slice(0, 1) }), {});
  assert.deepEqual(nameNear({ faces: F, texts: T.map(t => ({ ...t, y: -1.6 })) }), {});
  assert.deepEqual(nameNear({ faces: F, texts: [...T, { t: '男子トイレ', x: 1, y: 9 }, { t: 'CH:2394', x: 3.5, y: 9 }] }), {});
  assert.deepEqual(nameNear({ faces: [{ ...F[0], name: '受付' }], texts: T }), {});
});
test('nameLate：名前の無い区画・家具や家電の札だけの区画は、中の部屋名の字を名前にする。ほかの小さい区画の中の字・3つ以上ある時・ちゃんとした名前がある時は変えない', () => {
  const P = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], f = (i, name, ...b) => ({ i, name, area: (b[2] - b[0]) * (b[3] - b[1]), cx: 0, cy: 0, poly: P(...b) }), T = (...a) => a.map(([t, x, y]) => ({ t, x, y })), one = (n, t, more = []) => nameLate({ faces: [f(1, n, 0, 0, 6, 4), ...more], texts: t }).faces[0].name;
  assert.equal(one('', T(['給湯室', 1, 1])), '給湯室'); assert.equal(one('受付カウンター 下部:地袋', T(['受付カウンター 下部:地袋', 2, 2], ['事務室', 1, 1])), '事務室');
  assert.equal(one('冷蔵庫', T(['冷蔵庫', 2, 2], ['給湯室', 1, 1])), '給湯室'); assert.equal(one('冷蔵庫', T(['冷蔵庫', 2, 2])), '冷蔵庫');
  assert.equal(one('', T(['倉庫', 1, 1]), [f(2, '', 0.2, 0.2, 2, 2)]), '', '中の小さい区画の字'); assert.equal(one('', T(['倉庫', 1, 1], ['会議室', 3, 1], ['事務室', 5, 1])), '');
  assert.equal(one('営業課', T(['倉庫', 1, 1])), '営業課');
});
import { zoneLabel } from '../js/zones.js';
test('zoneLabel：天井高・仕上げの注記だけの候補は「名前なし」', () => { assert.deepEqual(['CH=3012', 'ＣＨ：2400', '壁：クロス', '会議室A', ''].map(name => zoneLabel({ name })), ['', '', '', '会議室A', '']); });

test('区画をまとめた時：小さい切れ端だけを持っていた部屋の候補には、まとめた大きい区画を入れない', () => {
  const faces = [{ i: 1, area: 12 }, { i: 2, area: 0.7 }, { i: 3, area: 110 }, { i: 4, area: 5 }], to = new Map([[2, 9], [3, 9]]), Z = [{ faces: [1, 2] }, { faces: [3] }];
  assert.deepEqual(moveZone([1, 2], to, Z, faces), [1], '応接室'); assert.deepEqual(moveZone([3], to, Z, faces), [9], '廊下');
  assert.deepEqual(moveZone([4, 1], new Map([[4, 9], [5, 9]]), [{ faces: [4, 1] }, { faces: [5] }], [{ i: 1, area: 70 }, { i: 4, area: 6 }, { i: 5, area: 8 }]), [1], '廊下の半分近くが、となりの部屋の候補に入っていた時');
  assert.deepEqual(moveZone([2], to, [{ faces: [2] }, { faces: [3] }], faces), [9], '区画が無くなる時は入れる');
  assert.deepEqual(moveZone([1, 2], to, [{ faces: [1, 2] }], faces), [1, 9], '大半を持つ候補がほかに無い時は入れる');
  assert.deepEqual(moveZone([1, 4], new Map([[1, 9], [4, 9]]), [{ faces: [1, 4] }], faces), [9], '同じ候補の中どうし');
});
