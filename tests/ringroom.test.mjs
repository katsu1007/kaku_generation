/* 真ん中に便所・階段のかたまりがある部屋（センターコアの事務室）の㎡と壁（js/ringroom.js・roomshell.js の cores）。
 * 図面220枚を調べて、455㎡ の事務室に真ん中の 50㎡ が入っていて、まわりの壁 28m が抜けていたのを見つけた（2026-12-30） */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ringRooms, ringZones } from '../js/ringroom.js';
import { wallBands, roomShell } from '../js/roomshell.js';

const rect = (x, y, X, Y) => [[x, y], [X, y], [X, Y], [x, Y]], lines = P => P.map((p, i) => { const q = P[(i + 1) % P.length]; return [p[0], p[1], q[0], q[1]]; });
const ar = P => Math.abs(P.reduce((s, p, i) => { const q = P[(i + 1) % P.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;
const face = (i, name, P, area = ar(P)) => ({ i, name, poly: P, area, peri: P.reduce((s, p, k) => { const q = P[(k + 1) % P.length]; return s + Math.hypot(q[0] - p[0], q[1] - p[1]); }, 0) });
/* 20×12m の事務室。真ん中に、厚み 15cm の壁で囲まれた便所と階段（外まわり 6.15×4.3m）。便所の扉は上の壁 */
const office = rect(0, 0, 20, 12), wc = rect(7.15, 4.15, 10, 8.15), st = rect(10.15, 4.15, 13, 8.15), core = rect(7, 4, 13.15, 8.3);
const segs = [...lines(office), ...lines(rect(-0.2, -0.2, 20.2, 12.2)), ...lines(st), ...lines(wc).slice(0, 2), [7.15, 4.15, 7.15, 8.15],
  [7.15, 8.15, 8, 8.15], [8.9, 8.15, 10, 8.15], [8, 8.15, 8, 8.3], [8.9, 8.15, 8.9, 8.3], ...lines(core).filter(s => !(s[1] === 8.3 && s[3] === 8.3)), [7, 8.3, 8, 8.3], [8.9, 8.3, 13.15, 8.3]];
const F = [face(1, '事務室', office), face(2, '男子便所', wc), face(3, '階段', st)];
const door = (y, n) => ({ ty: 'd', len: 0.9, a: [8, y], b: [8.9, y], n }), open = { 1: [door(8.3, [0, -1]), { ty: 'd', len: 0.6, a: [9, 5.5], b: [9.6, 5.5], n: [0, -1] }], 2: [door(8.15, [0, 1])] };

test('真ん中のかたまりを㎡から抜き、まわりを周りの長さに足す', () => {
  const R = ringRooms({ faces: F, open, segs }); assert.equal(R.done.length, 1);
  const f = R.faces[0], want = 240 - 6.15 * 4.3; assert.ok(Math.abs(f.area - want) < 0.3, `${f.area} / ${want}`);
  assert.ok(Math.abs(f.peri - (64 + 20.9)) < 0.4, String(f.peri)); assert.ok(Math.abs(ar(f.poly) - want) < 0.3); assert.equal(f.cores.length, 1);
  assert.deepEqual(R.faces.slice(1), F.slice(1));                                    // 中の部屋は変えない
  assert.deepEqual(R.open[1].map(r => r.len), [0.9]); assert.equal(R.open[2], open[2]);   // 便所の中の扉（ブース）は、事務室の扉ではない
  assert.equal(ringRooms({ faces: R.faces, open: R.open, segs }).done.length, 0);     // 2回かけても変わらない
});

test('部屋にした時の広さと周りにも、かたまりの分が効く', () => {
  const f = ringRooms({ faces: F, open, segs }).faces[0], bands = wallBands(segs, []);
  const S = roomShell({ rooms: [[f.poly]], others: [wc, st], segs, bands, doors: [[8, 8.3, 8.9, 8.3]], cores: f.cores });
  assert.ok(Math.abs(S.area - (240 - 6.15 * 4.3)) < 0.5, String(S.area)); assert.ok(Math.abs(S.perim - 84.9) < 0.8, String(S.perim)); assert.equal(S.holes.length, 1);
  assert.equal(roomShell({ rooms: [[f.poly]], others: [wc, st], segs, bands }).holes.length, 0);
});

test('図枠・名前の無い区画・壁の無い台・外の壁に付いた部屋・人が囲んだ区画は、そのまま', () => {
  assert.equal(ringRooms({ faces: [face(1, '', office), ...F.slice(1)], open, segs }).done.length, 0);
  assert.equal(ringRooms({ faces: F, open, segs, skip: f => f.i === 1 }).done.length, 0);
  assert.equal(ringRooms({ faces: [{ ...F[0], hand: true }, ...F.slice(1)], open, segs }).done.length, 0);
  const desk = rect(8, 5, 11, 7); assert.equal(ringRooms({ faces: [F[0], face(2, '', desk)], segs: [...lines(office), ...lines(desk)] }).done.length, 0);
  const side = rect(0.1, 4, 3, 7), W = rect(0.05, 3.85, 3.15, 7.15); assert.equal(ringRooms({ faces: [F[0], face(2, '倉庫', side)], segs: [...lines(office), ...lines(side), ...lines(W)] }).done.length, 0);
  assert.equal(ringRooms({ faces: [{ ...F[0], area: 240 - 26.5 }, ...F.slice(1)], open, segs }).done.length, 0);      // もう引いてある物は、二重に引かない
});

test('候補：囲む部屋を名前の候補に入れ、床に書いてある名前（受付）を真ん中の区画から外す', () => {
  const R = ringRooms({ faces: F, open, segs }), z = (id, name, faces, x, y, o = {}) => ({ id, fixed: false, name, faces, area: 99, x, y, ...o }), go = Z => ringZones(Z, R.done, R.faces, () => 'new').map(q => [q.id, q.name, q.faces]);
  const FF = R.faces.map(f => (f.i === 3 ? { ...f, name: '' } : f)), go2 = Z => ringZones(Z, R.done, FF, () => 'new').map(q => [q.id, q.name, q.faces]);
  assert.deepEqual(go([z('a', '男子便所', [2], 8, 6), z('b', '階段', [3], 12, 6)]), [['a', '男子便所', [2]], ['b', '階段', [3]], ['new', '事務室', [1]]]);
  assert.deepEqual(go2([z('a', '事務室', [3], 12, 6), z('b', '受付', [], 2, 2)]), [['a', '事務室', [1]], ['b', '受付', []]]);          // 中の名前の無い区画に付いていた名前
  assert.deepEqual(go2([z('a', '受付', [3], 2, 2), z('b', '事務室', [], 3, 9)]), [['a', '受付', []], ['b', '事務室', [1]]]);          // 区画の無い下書きに、囲む部屋を入れる
  assert.deepEqual(go2([z('a', '受付', [3], 2, 2, { fixed: true })]), [['a', '受付', [3]], ['new', '事務室', [1]]]);                      // 人が直した候補は変えない
});
