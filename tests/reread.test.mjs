/* 図面を入れ替える時に、人が入れた物を守る（js/reread.js。2026-12-30 バグ探し） */
import test from 'node:test';
import assert from 'node:assert/strict';
import { unlinkRooms, matchFaces, sameContent, carryOver, freeLines, unfreeLines, doubledRooms, relink } from '../js/reread.js';
import { copyLine } from '../js/autoline.js';
import { isDemoArea, lineSource } from '../js/calc.js';
import { workChecks } from '../js/workcheck.js';

const R = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const face = (i, x0, y0, x1, y1) => ({ i, no: i, name: '', area: (x1 - x0) * (y1 - y0), peri: 2 * (x1 - x0 + y1 - y0), poly: R(x0, y0, x1, y1), cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 });
const seg = P => P.map((a, i) => [...a, ...P[(i + 1) % P.length], 0]);
const texts = [['居間', 2, 2], ['寝室', 6, 2], ['便所', 9, 1]].map(([t, x, y]) => ({ t, x, y }));
/* 1枚目：居間・寝室・便所。照明・壁の解体・スイッチのつなぎ替えが入っている */
const first = () => ({ fileName: '平面図.dxf', plan: { faces: [face(1, 0, 0, 4, 4), face(2, 4, 0, 8, 4), face(3, 8, 0, 10, 2)], segs: [...seg(R(0, 0, 4, 4)), ...seg(R(4, 0, 8, 4)), ...seg(R(8, 0, 10, 2))] }, src2: { texts },
  lights: [{ id: 'L1', x: 2, y: 2, item: 'e-dl', room: 'r1', auto: true }, { id: 'L2', x: 9, y: 1, item: 'e-dl', room: 'r3', auto: true }, { id: 'L3', x: 6, y: 2, item: 'e-dl', room: null, face: 2 }],
  walls: [{ id: 'w1', segs: [1], len: 4, h: 2.5, itemId: 'dW', room: 'r1' }, { id: 'w2', segs: [8, 9], len: 4, h: 2.5, itemId: 'dW', room: 'r3' }], link: { L1: 'a:2', L2: 'a:3', L3: 'S1' }, linkVia: { L2: 1 }, places: [{ id: 'P1', item: 'x', where: 'face', faces: [1], pts: [[1, 1]] }], wireSet: { cL: 'e-v20-2' }, sheetUse: { '0,0': false } });
const rooms = () => [{ id: 'r1', name: '居間', area: 16, src: 'plan', faces: [1] }, { id: 'r2', name: '寝室', area: 16, src: 'plan', faces: [2] }, { id: 'r3', name: '便所', area: 4, src: 'plan', faces: [3] }, { id: 'r4', name: '手で足した部屋', src: '' }, { id: 'r5', name: '前に消した図面の部屋', src: 'plan-old', faces: [2] }];
/* 読み直した図面：番号が変わり、便所だけ形が変わった（線も減った） */
const again = () => ({ fileName: '平面図.dxf', plan: { faces: [face(11, 4, 0, 8, 4), face(12, 0, 0, 4, 4), face(13, 8, 0, 10, 3)], segs: [...seg(R(4, 0, 8, 4)), ...seg(R(0, 0, 4, 4)), ...seg(R(8, 0, 10, 3))] }, src2: { texts } });

test('入れ替える前に、前の図面のつながりを全部外す（前に消した図面の番号が残っている部屋も）', () => {
  const p = { rooms: rooms(), drawing: first() }, was = unlinkRooms(p);
  assert.deepEqual(p.rooms.map(r => [r.id, r.src, r.faces]), [['r1', 'plan-old', undefined], ['r2', 'plan-old', undefined], ['r3', 'plan-old', undefined], ['r4', '', undefined], ['r5', 'plan-old', undefined]]);
  assert.deepEqual([...was.faces], [['r1', [1]], ['r2', [2]], ['r3', [3]]]);
});

test('同じ図面を読み直したら、入れた物を引き継いで、形の変わらない部屋はつないだままにする', () => {
  const p = { rooms: rooms(), drawing: first() }, was = unlinkRooms(p); p.drawing = again();
  const C = carryOver(p, was), d = p.drawing;
  assert.deepEqual(C.same.map(r => r.id), ['r1', 'r2']); assert.deepEqual(C.cut.map(r => r.id), ['r3']);
  assert.deepEqual(p.rooms.slice(0, 3).map(r => [r.src, r.faces]), [['plan', [12]], ['plan', [11]], ['plan-old', undefined]]);
  assert.deepEqual(d.lights.map(x => [x.id, x.room, x.face]), [['L1', 'r1', undefined], ['L2', null, undefined], ['L3', null, 11]]);      // 外れた部屋の照明は、部屋の印だけ外す
  assert.deepEqual(d.link, { L1: 'a:11', L3: 'S1' }); assert.deepEqual(d.linkVia, {});                                              // 無くなった区画のスイッチへのつなぎ替えは外す
  assert.deepEqual(d.walls[0].segs, [5]); assert.equal(d.walls[0].at, undefined);                                                    // 線の番号がずれても、同じ場所の線
  assert.deepEqual(d.walls[1].segs, [8]); assert.deepEqual(d.walls[1].at, [9.5, 0.5]);                                               // 無くなった線がある壁は、前の真ん中の場所
  assert.deepEqual(d.places[0].pts, [[1, 1]]); assert.deepEqual(d.wireSet, { cL: 'e-v20-2' }); assert.deepEqual(d.sheetUse, { '0,0': false });
  assert.equal(was.d.lights[1].room, 'r3');                                                                                          // 前の図面（元に戻す用）は書き換えない
});

test('名前だけ同じ別の図面には、引き継がない。線を外して区画が大きく変わっただけなら引き継ぐ', () => {
  const a = first(), other = { fileName: '平面図.dxf', plan: { faces: [face(1, 0, 0, 7, 5)], segs: seg(R(0, 0, 7, 5)) }, src2: { texts: [['子供部屋', 3, 2], ['物入', 5, 1], ['廊下', 1, 4]].map(([t, x, y]) => ({ t, x, y })) } };
  assert.equal(sameContent(a, other), false);
  const p = { rooms: rooms(), drawing: a }, was = unlinkRooms(p); p.drawing = other; assert.equal(carryOver(p, was), null); assert.equal(p.drawing.lights, undefined);
  const less = { plan: { faces: [face(1, 0, 0, 10, 4)], segs: seg(R(0, 0, 10, 4)) }, src2: { texts } }; assert.equal(sameContent(a, less), true);      // 文字が同じ
  const mm = { plan: { faces: [], segs: [] }, src2: { texts: texts.map(t => ({ ...t, x: t.x * 10, y: t.y * 10 })) } }; assert.equal(sameContent(a, mm), false);      // 単位を変えて読み直した
  assert.equal(matchFaces(a.plan.faces, again().plan.faces).size, 2);
});

const lines = () => [
  { id: 'a', name: '壁解体', cat: 'demoW', unit: '㎡', qty: 9, price: 9999, fromDemo: 'w|w1', auto: { qty: 10 } }, { id: 'b', name: '床解体 コンクリート', cat: 'demoF', unit: '㎡', qty: 1, fromDemo: 'h|w-dF-co100' },
  { id: 'c', name: 'ダウンライト', qty: 3, fromDemo: 'l|e-dl' }, { id: 'd', name: '電気の図面のコンセント', qty: 5, fromDemo: 'el|x' }, { id: 'e', name: '洋風便器', qty: 2, fromFix: 'toilet' },
  { id: 'f', name: '洋風便器（別の品番）', qty: 1, fixOf: 'toilet' }, { id: 'g', name: '手で入れた行', qty: 1 }, { id: 'h', name: '下の層', cat: 'demoW', unit: '㎡', qty: 10, fromDemo: 'wm|w1|0' }];
test('別の図面を読んだ時・図面を消した時は、前の図面で入れた行を人の行にして残す', () => {
  const p = { rooms: rooms(), drawing: first(), lines: lines(), noAuto: { 'l|x': 'x|1' }, fixNone: { bath: 1 } }, before = p.lines, n = freeLines(p, p.drawing), L = Object.fromEntries(p.lines.map(l => [l.id, l]));
  assert.equal(n, 6); assert.equal(p.lines.length, 8); assert.ok(p.lines.every(l => !l.fromFix && !l.fixOf && (!l.fromDemo || l.id === 'd')));
  assert.equal(L.a.price, 9999); assert.equal(L.a.oldPlan, '平面図.dxf'); assert.deepEqual(L.a.oldWall, { room: 'r1', g: 'demo', a: 10 }); assert.equal(L.h.oldWall.g, 'demo2');      // 部屋の壁から引く分は、図面の数
  assert.equal(L.d.fromDemo, 'el|x'); assert.equal(L.g.oldPlan, undefined); assert.equal(p.noAuto, undefined); assert.equal(p.fixNone, undefined);
  assert.equal(isDemoArea(L.b), false); assert.equal(isDemoArea(L.a), true);                                       // カッターの行は、自分でガラの行を持っているので廃材に数えない
  assert.equal(lineSource(L.c, p.rooms, p.lines).src, 'drawing');
  const c = copyLine(L.a, 'z'); assert.ok(!c.oldWall && !c.oldPlan && !c.oldKey);                                  // コピーした行の分まで、部屋の壁から引かない
  p.lines.push({ id: 'new', name: '後から足した行', qty: 1 }); unfreeLines(p, before); assert.deepEqual(p.lines.map(l => l.id), ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'new']); assert.equal(p.lines[0].fromDemo, 'w|w1'); assert.equal(p.lines[4].fromFix, 'toilet');
});

test('入れ忘れのチェック：前の図面の行は、今の図面の器具を入れた事にしない。2重の部屋を知らせる', () => {
  const p = { rooms: [{ id: 'o', name: '居間', area: 16, src: 'plan-old' }, { id: 'n', name: '居間', area: 16.1, src: 'plan', faces: [1] }, { id: 'm', name: '寝室', area: 9, src: 'plan-old' }], lines: [{ id: 'e', name: '洋風便器', qty: 2, price: 1, oldPlan: '1F.dxf' }], drawing: { plan: { faces: [face(1, 0, 0, 4, 4)] }, fixtures: [{ t: 'toilet', b: [1, 1, 1.5, 1.7] }] } };
  const C = workChecks(p), k = C.map(c => c.key); assert.ok(k.includes('fx:toilet')); assert.ok(k.includes('oldPlan')); assert.match(C.find(c => c.key === 'oldPlan').msg, /「居間」と、/);
  assert.deepEqual(doubledRooms(p.rooms).map(r => r.id), ['o']); p.rooms.shift(); assert.ok(!workChecks(p).some(c => c.key === 'oldPlan'));
});
test('間取りを直して区画の番号がずれた時も、スイッチのつなぎ替えが同じ部屋を指す', () => { const d = { link: { A: 'a:0', B: 'a:1', C: 'none' }, linkVia: { B: 1 } }; relink(d, new Map([[0, 2], [1, undefined]])); assert.deepEqual(d, { link: { A: 'a:2', C: 'none' }, linkVia: {} }); });
