/* 壁で囲まれたトイレを廊下から切り分ける決まり（js/toiletroom.js）のテスト。線と区画だけで決まりを確かめる（図面の正解・読み取りの点数ではない） */
import test from 'node:test';
import assert from 'node:assert/strict';
import { splitToilets, rezoneToilets, roomOfToilet, glassSeals, panelLen, walledToilets } from '../js/toiletroom.js';
const sq = (a, b, c, d) => [[a, b], [c, b], [c, d], [a, d]], box = (a, b, c, d) => [[a, b, c, b], [c, b, c, d], [c, d, a, d], [a, d, a, b]];
/* 1.5×1.6m のトイレ（x 0〜1.5・y 0〜1.6）。右の 0.45m は手洗いの台（手前の線 x=1.05・y 0.9〜1.6。その下は壁）。まわりは 12cm の壁（線2本）。上が廊下（y 1.72〜3） */
const T = 0.12, inner = [[0, 0, 1.05, 0], [1.05, 0, 1.05, 1.6], [1.05, 0.9, 1.5, 0.9], [1.5, 0.9, 1.5, 1.6], [0, 1.6, 1.5, 1.6], [0, 0, 0, 1.6]], outer = [[-T, -T, 1.05 + T, -T], [1.05 + T, -T, 1.05 + T, 0.9 - T], [1.05 + T, 0.9 - T, 1.5 + T, 0.9 - T], [1.5 + T, 0.9 - T, 1.5 + T, 1.72], [-T, 1.72, 1.5 + T, 1.72], [-T, -T, -T, 1.72]];
const hall = [[-1, 3, 4, 3], [4, 1.72, 4, 3], [-1, 1.72, -1, 3], [-1, 1.72, 4, 1.72]], segs = [...inner, ...outer, ...hall], wc = { t: 'toilet', b: [0.3, 0.02, 0.7, 0.7] }, sink = { t: 'sink', b: [1.12, 1.0, 1.42, 1.5] };
const name = { t: '化粧室', x: 0.5, y: 1.2 }, hallT = { t: '廊下', x: 2, y: 2.4 };
/* 廊下（6.4㎡）と、壁の中・トイレ・手洗いの台の下がつながった区画 */
const joined = { i: 5, no: 2, name: '廊下', area: 9.1, poly: [[-1, 1.72], [-T, 1.72], [-T, -T], [1.05 + T, -T], [1.05 + T, 0.9 - T], [1.5 + T, 0.9 - T], [1.5 + T, 1.72], [4, 1.72], [4, 3], [-1, 3]] };
const near = (a, b, d, m) => assert.ok(Math.abs(a - b) <= d, `${m || ''} ${a}（${b}）`);

test('廊下とつながったトイレを、手洗いの台の下ごと切り分ける。廊下の側からは壁の中も抜く', () => {
  const r = splitToilets({ faces: [joined], fixtures: [wc, sink], segs, texts: [name, hallT], open: { 5: [{ ty: 'g', len: 1, a: [-1, 2], b: [-1, 3], n: [-1, 0] }, { ty: 'd', len: 0.7, a: [0.1, 1.6], b: [0.8, 1.6], n: [0, 1] }] } });
  assert.equal(r.done.length, 1); const t = r.faces.find(f => f.i === r.done[0].i), h = r.faces.find(f => f.i === r.done[0].rest[0]);
  near(t.area, 1.6 * 1.05 + 0.45 * 0.7, 0.1, 'トイレ'); assert.equal(t.name, '化粧室'); near(h.area, 6.4, 0.15, '廊下'); assert.equal(h.name, '廊下'); near(h.peri, 12.56, 0.3, '廊下の周り');
  assert.equal(r.faces.length, 2); assert.deepEqual(r.cut[5].into.sort(), [t.i, h.i].sort()); assert.equal(r.open['5'], undefined); assert.equal(r.open[h.i].length, 1); assert.deepEqual(r.open[t.i].map(o => o.ty), ['d']);
  assert.equal(splitToilets({ faces: r.faces, fixtures: [wc, sink], segs, texts: [name, hallT], open: r.open }).done.length, 0, '2回目は何もしない');
});
test('手洗いの台の下だけが廊下の床になっている時は、トイレに戻す（番号はそのまま）', () => {
  const t0 = { i: 1, no: 1, name: '', area: 1.68, poly: sq(0, 0, 1.05, 1.6) }, h0 = { i: 2, no: 2, name: '廊下', area: 6.87, poly: [[-1, 1.72], [1.05, 1.72], [1.05, 0.9], [1.5 + T, 0.9], [1.5 + T, 1.72], [4, 1.72], [4, 3], [-1, 3]] };
  const r = splitToilets({ faces: [t0, h0], fixtures: [wc, sink], segs, texts: [hallT] }); assert.equal(r.done.length, 1); assert.equal(r.done[0].i, 1); assert.equal(r.done[0].room, true); near(r.faces.find(f => f.i === 1).area, 1.995, 0.1); near(r.faces.find(f => f.name === '廊下').area, 6.4, 0.15);
});
test('どの区画にも入っていないトイレは、区画を足す', () => {
  const r = splitToilets({ faces: [{ i: 2, no: 2, name: '廊下', area: 6.4, poly: sq(-1, 1.72, 4, 3) }], fixtures: [wc], segs, texts: [name] }); assert.equal(r.done.length, 1); assert.equal(r.faces.length, 2); assert.equal(Object.keys(r.cut).length, 0);
});
test('板で囲まれたブース・線が閉じていない所・手で囲んだ区画・対象外の区画・便器が3つある所には使わない', () => {
  const n = o => splitToilets({ faces: [joined], fixtures: [wc, sink], segs, ...o }).done.length; assert.equal(n({}), 1);
  assert.equal(n({ segs: [...inner, ...hall, ...inner.map(s => s.map(v => v * 1.0 + 0.03))] }), 0, '3cm の板'); assert.equal(n({ segs: segs.filter(s => !(s[0] === 0 && s[2] === 0) && !(s[0] === -T && s[2] === -T)) }), 0, '左が開いている');
  assert.equal(n({ faces: [{ ...joined, hand: true }] }), 0); assert.equal(n({ marks: { 5: { s: 'out', type: 'stair' } } }), 0); assert.equal(n({ off: { 5: true } }), 0); assert.equal(n({ fixtures: [wc, { t: 'toilet', b: [0.3, 0.9, 0.7, 1.2] }, { t: 'toilet', b: [0.3, 1.22, 0.7, 1.5] }] }), 0);
});
test('部屋の中を通る寸法線（すぐ横に同じ長さの数字）は、床の境目と見ない', () => {
  const d = [0.82, 0, 0.82, 1.6]; assert.ok(roomOfToilet(wc.b, { segs: [...segs, d] }).area < 1.4); const r = splitToilets({ faces: [joined], fixtures: [wc], segs: [...segs, d], texts: [{ t: '1600', x: 0.92, y: 0.9 }] }); near(r.faces.find(f => f.i === r.done[0].i).area, 1.68, 0.06);
});
test('台が、線1本でほかの広い所にも開いている時は、どちらの部屋の台か決めない', () => {
  const S = segs.filter(s => !(s[0] === 1.5 + T && s[2] === 1.5 + T)).concat([[1.5, 1.72, 1.5, 0.78]]); const r = roomOfToilet(wc.b, { segs: S, basins: [sink.b] }); near(r.area, 1.68, 0.06);
});
test('部屋の候補：トイレの名前の候補は分けたトイレに付け、残りは別の候補にする', () => {
  const F = [{ i: 6, name: '', area: 4, poly: sq(-1, 1.72, 4, 3), cx: 2, cy: 2 }, { i: 7, name: '化粧室', area: 2, poly: sq(0, 0, 1.05, 1.6), cx: 0.5, cy: 0.4 }, { i: 9, name: '', area: 3, poly: sq(8, 0, 9, 3) }], done = [{ i: 7, name: '化粧室', from: [5], rest: [6] }];
  const z = rezoneToilets([{ id: 'a', name: '化粧室', faces: [5], fixed: false }], done, F, [name]); assert.deepEqual(z.map(q => [q.name, q.faces]), [['化粧室', [7]], ['', [6]]]);
  /* 廊下の名前の候補は廊下に残し、トイレの候補を足す */
  assert.deepEqual(rezoneToilets([{ id: 'a', name: '廊下', faces: [5, 9], fixed: false }], [{ ...done[0], name: '' }], F, [hallT]).map(q => [q.name, q.faces]), [['廊下', [6, 9]], ['トイレ', [7]]]);
  /* 前からトイレの区画だった時は、候補はそのまま（廊下の番号だけ替わる） */
  assert.deepEqual(rezoneToilets([{ id: 'a', name: '女子便所', faces: [7, 9] }, { id: 'b', name: '廊下', faces: [5] }], done, F, []).map(q => [q.name, q.faces]), [['女子便所', [7, 9]], ['廊下', [6]]]);
});
/* 上の壁の x 0.1〜0.8 に扉。円弧は 8 本の短い線 */
const arcOf = (cx, cy, r, a0, a1) => Array.from({ length: 8 }, (_, k) => { const a = (a0 + (a1 - a0) * k / 8) * Math.PI / 180, b = (a0 + (a1 - a0) * (k + 1) / 8) * Math.PI / 180; return [cx + r * Math.cos(a), cy + r * Math.sin(a), cx + r * Math.cos(b), cy + r * Math.sin(b)]; });
const gap = segs.filter(s => !(s[1] === 1.6 && s[3] === 1.6) && !(s[1] === 1.72 && s[3] === 1.72)).concat([[0, 1.6, 0.1, 1.6], [0.8, 1.6, 1.5, 1.6], [-1, 1.72, 0.1, 1.72], [0.8, 1.72, 4, 1.72], [0.1, 1.6, 0.1, 1.72], [0.8, 1.6, 0.8, 1.72]]);
test('外開きの扉：扉の振れる所はトイレに入れない。内開きの扉：円弧で床を切らない', () => {
  const door = y => ({ 5: [{ ty: 'd', len: 0.7, a: [0.1, y], b: [0.8, y], n: [0, 1] }] }), run = (S, open) => { const why = [], r = splitToilets({ faces: [joined], fixtures: [wc, sink], segs: S, texts: [name, hallT], open, why }); return r.done.length ? r.faces.find(f => f.i === r.done[0].i) : why[0].r; };
  const outS = [...gap, [0.1, 1.72, 0.1, 2.42], ...arcOf(0.1, 1.72, 0.7, 0, 90)], inS = [...gap, [0.1, 1.6, 0.1, 0.9], ...arcOf(0.1, 1.6, 0.7, -90, 0)];
  near(run(outS, door(1.72)).area, 1.995 + 0.08, 0.1, '外開き'); near(run(inS, door(1.6)).area, 1.995, 0.1, '内開き');
  assert.equal(run(outS, {}), 'arc', '扉と分かっていない円弧がふちになる時は、分けない');
});
test('ユニットバスの浴槽だけを切り離さない（線1本で長く接している所は、部屋の境目ではない）', () => {
  const ub = [[0, 0, 2, 0], [2, 0, 2, 1.6], [2, 1.6, 0, 1.6], [0, 1.6, 0, 0]], w = [[-T, -T, 2 + T, -T], [2 + T, -T, 2 + T, 1.6 + T], [2 + T, 1.6 + T, -T, 1.6 + T], [-T, 1.6 + T, -T, -T]], why = [];
  const r = splitToilets({ faces: [{ i: 1, no: 1, name: '', area: 3.2, poly: sq(0, 0, 2, 1.6) }], fixtures: [wc, { t: 'bath', b: [1.2, 0, 2, 1.6] }], segs: [...ub, ...w, [1.2, 0, 1.2, 1.6]], why }); assert.equal(r.done.length, 0); assert.match(why[0].r, /^line/);
});
/* 壁に付いた便器の絵：タンクの四角と、先の丸い便座（閉じた線） */
const wcL = x => [...box(x, 0, x + 0.4, 0.18), ...Array.from({ length: 16 }, (_, k) => { const a = Math.PI * k / 8, b = Math.PI * (k + 1) / 8; return [x + 0.2 + 0.19 * Math.cos(a), 0.42 + 0.27 * Math.sin(a), x + 0.2 + 0.19 * Math.cos(b), 0.42 + 0.27 * Math.sin(b)]; })];
test('便器が2つある、壁で囲まれた便所：両方の便器の下（タンクの下も）が床に入る', () => {
  const S = [...box(0, 0, 2, 1.6), ...box(-T, -T, 2 + T, 1.6 + T), ...wcL(0.3), ...wcL(1.3)], fx = [{ t: 'toilet', b: [0.3, 0, 0.7, 0.69] }, { t: 'toilet', b: [1.3, 0, 1.7, 0.69] }];
  const r = splitToilets({ faces: [{ i: 1, no: 1, name: '', area: 6, poly: sq(-T, -T, 2 + T, 3) }], fixtures: fx, segs: S }); assert.equal(r.done.length, 1); near(r.done[0].area, 3.2, 0.08);
});
/* 洗面所 3×3.2m の右下の角に、ガラスで囲んだトイレ 1.5×1.25m（x 1.5〜3・y 0〜1.25）。上の仕切り（y 1.25）は右の壁の 8cm 手前で終わり、左（x 1.5）は 60cm の扉と、両わきの線の無い所 */
const G = { room: [[0, 0, 3, 0], [3, 0, 3, 3.2], [3, 3.2, 0, 3.2], [0, 3.2, 0, 0]], wall: [[-T, -T, 3 + T, -T], [3 + T, -T, 3 + T, 3.2 + T], [3 + T, 3.2 + T, -T, 3.2 + T], [-T, 3.2 + T, -T, -T]], top: [[1.5, 1.25, 2.92, 1.25]], door: [[1.5, 0.3, 1.5, 0.9]] };
/* 扉の円弧（吊元 1.5,0.3・半径 0.6。左へ 90度） */
const arc = Array.from({ length: 12 }, (_, k) => [k, k + 1].flatMap(j => { const a = Math.PI / 2 + j / 12 * Math.PI / 2; return [1.5 + 0.6 * Math.cos(a), 0.3 + 0.6 * Math.sin(a)]; }));
const gSegs = [...G.room, ...G.wall, ...G.top, ...G.door, ...arc], gWc = { t: 'toilet', b: [2.25, 0.4, 2.95, 0.85] }, gSink = { t: 'sink', b: [0.6, 2.7, 1.1, 3.1] }, gFace = { i: 3, no: 1, name: '洗面所', area: 9.5, poly: sq(0, 0, 3, 3.2) };
test('洗面所の中の、ガラスで囲んだトイレを切り分ける。扉はトイレと洗面所の両方に付く（担当表46番）', () => {
  const s = glassSeals(gWc.b, gSegs); assert.ok(s.length > 0); near(s[0].area, 1.5 * 1.25, 0.1, 'だいたいの広さ');
  const r = splitToilets({ faces: [gFace], fixtures: [gWc, gSink], segs: gSegs, texts: [{ t: '洗面所', x: 1, y: 2 }] }); assert.equal(r.done.length, 1);
  const t = r.faces.find(f => f.i === r.done[0].i), h = r.faces.find(f => f.i === r.done[0].rest[0]); near(t.area, 1.875, 0.1, 'トイレ'); near(h.area, 9.6 - 1.875, 0.25, '洗面所'); assert.equal(h.name, '洗面所');
  assert.deepEqual([t.i, h.i].map(i => (r.open[i] || []).map(o => [o.ty, o.len])), [[['d', 0.6]], [['d', 0.6]]]);
  assert.equal(splitToilets({ faces: r.faces, fixtures: [gWc, gSink], segs: gSegs, open: r.open }).done.length, 0, '2回目は何もしない');
});
test('ガラスのトイレ：洗面台・浴槽の無い所、小便器やほかの便器のある所（便所のブース）、扉の線が無い所には使わない', () => {
  const n = o => splitToilets({ faces: [gFace], fixtures: [gWc, gSink], segs: gSegs, ...o }).done.length; assert.equal(n({}), 1);
  assert.equal(n({ fixtures: [gWc] }), 0, '洗面台が無い'); assert.equal(n({ fixtures: [gWc, gSink, { t: 'urinal', b: [0.02, 1.2, 0.3, 1.5] }] }), 0, '小便器'); assert.equal(n({ fixtures: [gWc, gSink, { t: 'toilet', b: [0.1, 0.4, 0.8, 0.8] }] }), 0, 'ほかの便器');
  assert.equal(n({ segs: [...G.room, ...G.wall, ...G.top] }), 0, '扉の線が無い'); assert.equal(n({ segs: [...G.room, ...G.wall, ...G.door, ...arc] }), 0, '仕切りが無い'); assert.equal(n({ faces: [{ ...gFace, hand: true }] }), 0, '手で囲んだ区画');
});
test('切り分けたトイレの字の名前だけが、となりの切れ端に残らない。字がある区画・便器のある区画の名前は残す（担当表46番）', () => {
  const rest = { i: 4, no: 2, name: 'トイレ', area: 1.5, poly: sq(1.5, 1.25, 3, 2.25) }, main = { ...gFace, area: 7.9, poly: [[0, 0], [3, 0], [3, 1.25], [1.5, 1.25], [1.5, 2.25], [3, 2.25], [3, 3.2], [0, 3.2]] }, wcT = { t: 'トイレ', x: 2, y: 0.9 };
  const go = texts => { const r = splitToilets({ faces: [main, rest], fixtures: [gWc, gSink], segs: gSegs, texts }); assert.equal(r.done.length, 1); return [r.faces.find(f => f.i === r.done[0].i).name, r.faces.find(f => f.i === 4).name]; };
  assert.deepEqual(go([wcT]), ['トイレ', '']); assert.deepEqual(go([wcT, { t: 'トイレ', x: 2, y: 2 }]), ['トイレ', 'トイレ']);
});

/* トイレブース（パネル）と、壁で囲まれた1人用のトイレの見分け（担当表47番）。1×1.5m のトイレ（区画 0）と、前の床（区画 1）。t：まわりの厚み */
const around = t => [[0, 0, 1, 0], [1, 0, 1, 1.5], [1, 1.5, 0, 1.5], [0, 1.5, 0, 0], [-t, -t, 1 + t, -t], [1 + t, -t, 1 + t, 1.5 + t], [1 + t, 1.5 + t, -t, 1.5 + t], [-t, 1.5 + t, -t, -t]];
const bF = { i: 0, no: 1, name: '', area: 1.5, poly: sq(0, 0, 1, 1.5) }, bHost = (name = '', t = 0.1) => ({ i: 1, no: 2, name, area: 9, poly: sq(-1, 1.5 + t, 2, 4.5) }), bWc = { t: 'toilet', b: [0.3, 0, 0.7, 0.7] };
const kind = (t, o = {}) => { const h = o.host || bHost('', t); return walledToilets({ faces: [o.face || bF, h, ...(o.more || [])], fixtures: [bWc, ...(o.fx || [])], segs: [...around(t), ...(o.segs || [])], zones: o.zones || [], hosts: { 0: h } }).has(0) ? '部屋' : 'ブース'; };
test('壁で囲まれた1人用のトイレは、トイレブースに数えない。薄い板のブースは数える（担当表47番）', () => {
  near(panelLen(bF.poly, around(0.04)), 5, 0.1); assert.equal(panelLen(bF.poly, around(0.1)), 0);
  assert.equal(panelLen(bF.poly, [...around(0.1), ...around(0.025).slice(4)]), 0, '仕上げの線が重なった壁は、板ではない');
  assert.equal(kind(0.1), '部屋'); assert.equal(kind(0.04), 'ブース'); assert.equal(kind(0.025), 'ブース');
  /* 壁の中ほどに付いた、開いた扉の板（厚み 4cm・70cm）があっても部屋 */
  assert.equal(kind(0.1, { segs: [[-0.04, 0.2, -0.04, 0.9]] }), '部屋');
  /* 切り分けたガラスのトイレ・ユニットバスは、薄い線で囲まれていても部屋 */
  assert.equal(kind(0.04, { face: { ...bF, wcRoom: true } }), '部屋'); assert.equal(kind(0.04, { fx: [{ t: 'bath', b: [0.05, 0.75, 0.95, 1.45] }] }), '部屋');
});
test('大きい便所の中の大便器は、壁で囲まれていても、今まで通りブースに数える（担当表47番）', () => {
  const z = (name, faces) => ({ zones: [{ id: 'a', name, faces }] });
  assert.equal(kind(0.1, { fx: [{ t: 'urinal', b: [1, 2, 1.4, 2.4] }] }), 'ブース', 'ドアの外に小便器'); assert.equal(kind(0.1, { host: bHost('女子便所') }), 'ブース', 'ドアの外が便所');
  assert.equal(kind(0.1, z('男子便所', [0, 1])), 'ブース', '男子便所の中'); assert.equal(kind(0.1, { ...z('便所', [0, 2]), more: [{ i: 2, no: 3, name: '', area: 1.5, poly: sq(1.1, 0, 2.1, 1.5) }], fx: [{ t: 'toilet', b: [1.4, 0, 1.8, 0.7] }] }), 'ブース', '同じ便所に便器が2つ');
  /* 前の部屋が付いた「トイレ1」は、板が無ければ部屋、少しでもあればブース */
  assert.equal(kind(0.1, z('トイレ1', [0, 1])), '部屋'); assert.equal(kind(0.04, z('トイレ1', [0, 1])), 'ブース');
  /* 「トイレ」だけの候補は部屋。ほかの部屋のトイレがとなりにあっても同じ */
  assert.equal(kind(0.1, z('トイレ', [0])), '部屋'); assert.equal(kind(0.1, { ...z('トイレ', [0]), more: [{ i: 2, no: 3, name: 'トイレ', area: 1.5, poly: sq(1.1, 0, 2.1, 1.5) }], fx: [{ t: 'toilet', b: [1.4, 0, 1.8, 0.7] }] }), '部屋');
});
