/* 壁の内側いっぱいの床と、まわりの長さ（js/roomshell.js）の決まりのテスト。
 * 期待値は四角い部屋の寸法から手で書いた（図面の正解・読み取りの点数ではない） */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { wallBands, roomShell, shellLimit, columnBoxes, ringDist, crossBoxes } from '../js/roomshell.js';
import { roomOpenRuns } from '../js/legacy.js';

const sq = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const box = (x0, y0, x1, y1) => [[x0, y0, x1, y0], [x1, y0, x1, y1], [x1, y1, x0, y1], [x0, y1, x0, y0]];
const near = (v, t, e, m) => assert.ok(Math.abs(v - t) <= e, `${m}：${v}（${t} ± ${e}）`);
/* 内側 x 0〜4・y 0〜3 の部屋。壁の厚み 15cm */
const walls = [...box(0, 0, 4, 3), ...box(-0.15, -0.15, 4.15, 3.15)];
const run = (poly, extra = [], o = {}) => { const segs = [...walls, ...extra]; return roomShell({ rooms: [[poly]], segs, bands: wallBands(segs, o.boxes || []), ...o }); };

test('平行な2本線を壁の帯と見る。家具の箱の中の2本線は見ない', () => {
  const b = wallBands(walls); assert.ok(b.length >= 4, '四方の壁 ' + b.length);
  const desk = [...box(1, 1, 3.4, 1.3)];
  const k = new Set([8, 9, 10, 11]);
  assert.ok(!wallBands([...walls, ...desk], [[1, 1, 3.4, 1.3]]).some(q => k.has(q.a) || k.has(q.b)), '机の2本線は壁ではない');
});

test('壁ぎわの棚で切れた床は、壁の内側まで広げる。まわりは棚をなぞらない', () => {
  /* 棚 x 3.5〜4・y 1〜2 の所が、区画から抜けている */
  const poly = [[0, 0], [4, 0], [4, 1], [3.5, 1], [3.5, 2], [4, 2], [4, 3], [0, 3]];
  const s = run(poly, box(3.5, 1, 4, 2), { boxes: [[3.5, 1, 4, 2]] });
  near(s.area, 12, 0.12, '床'); near(s.perim, 14, 0.2, 'まわり'); near(s.added, 0.5, 0.1, '増えた分');
});

test('ほかの部屋・壁の厚みの中には広げない', () => {
  /* となりの部屋 x 4.15〜7 */
  const segs = [...walls, ...box(4.15, 0, 7, 3), ...box(4, -0.15, 7.15, 3.15)];
  const s = roomShell({ rooms: [[sq(0, 0, 4, 3)]], others: [sq(4.15, 0, 7, 3)], segs, bands: wallBands(segs) });
  near(s.area, 12, 0.05, '床'); near(s.perim, 14, 0.15, 'まわり');
});

test('部屋をぐるっと囲む区画（図枠）があっても、床に足した物は変わらない', () => {
  const poly = [[0, 0], [4, 0], [4, 1], [3.5, 1], [3.5, 2], [4, 2], [4, 3], [0, 3]];
  const s = run(poly, box(3.5, 1, 4, 2), { boxes: [[3.5, 1, 4, 2]], others: [sq(-20, -20, 20, 20)] });
  near(s.area, 12, 0.12, '床');
});

test('壁の角の柱は床に足さない。1つだけの四角・家具の箱は柱と見ない', () => {
  /* 部屋の角に 60cm の柱。同じ大きさの柱が、横に 5m おきに並ぶ */
  const col = x => [[x, 0.6, x + 0.6, 0.6], [x + 0.6, 0.6, x + 0.6, 0]], rooms = [0, 5, 10, 15].flatMap(x => [...box(x, 0, x + 4, 3), ...col(x)]);
  assert.equal(columnBoxes(rooms).length, 4, '並んだ柱');
  assert.equal(columnBoxes([...box(0, 0, 4, 3), ...col(0)]).length, 0, '1つだけ');
  assert.equal(columnBoxes(rooms, [0, 5, 10, 15].map(x => [x, 0, x + 0.6, 0.6])).length, 0, '家具・器具の箱');
  const poly = [[0.6, 0], [4, 0], [4, 3], [0, 3], [0, 0.6], [0.6, 0.6]], cols = [sq(0, 0, 0.6, 0.6)];
  near(run(poly, col(0), { cols }).area, 11.64, 0.06, '柱を除いた床');
});

test('部屋の区画の中に、もう1つ区画がある時は、重なる所を二重に数えない', () => {
  const s = roomShell({ rooms: [[sq(0, 0, 4, 3)], [sq(1, 1, 3, 2)]], segs: walls, bands: wallBands(walls) });
  near(s.area, 12, 0.1, '床'); near(s.lap, 2, 0.1, '重なり'); near(s.perim, 14, 0.15, 'まわり');
});

test('ringDist・roomOpenRuns：床の中に入った「扉の無い開口」は引かない', () => {
  assert.equal(ringDist(2, 1, [sq(0, 0, 4, 3)]), 1);
  const plan = { faces: [{ i: 1, poly: sq(0, 0, 4, 3) }] }, open = { 1: [{ ty: 'g', len: 1, a: [0, 1], b: [0, 2], n: [-1, 0] }, { ty: 'g', len: 1, a: [2, 1], b: [2, 2], n: [1, 0] }] };
  assert.equal(roomOpenRuns([1], plan, open).length, 2, '今まで通り');
  assert.equal(roomOpenRuns([1], plan, open, r => ringDist((r.a[0] + r.b[0]) / 2, (r.a[1] + r.b[1]) / 2, [sq(0, 0, 4, 3)]) < 0.3).length, 1, 'ふちにある物だけ');
});

test('細い仕切り板の中を通って、板の向こうの所（隣の洗面台の下）まで広げない', () => {
  /* ブース x 0〜2・y 0〜1.2、厚み 8cm の板 x 2〜2.08、板の向こうに隣の部屋の台 x 2.08〜2.64、下は隣の部屋。板は壁の帯と見られていない（前は 3.12㎡ まで広がった） */
  const wl = [...box(0, 0, 2.64, 3), ...box(-0.15, -0.15, 2.79, 3.15)], segs = [...wl, [2, 0, 2, 1.2], [2.08, 0, 2.08, 1.2], [2, 1.2, 2.08, 1.2], [2.08, 1.2, 2.64, 1.2], [0, 1.2, 2, 1.2]];
  const s = roomShell({ rooms: [[sq(0, 0, 1.99, 1.19)]], others: [sq(0, 1.21, 2.64, 3)], segs, bands: wallBands(wl), boxes: [[2.08, 0, 2.64, 1.2]] });
  near(s.area, 2.4, 0.06, '床');
});

test('壁の内側まで広げた床の上限：机の島の下が抜けて前の数え方が少なすぎる時は、区画の外枠の広さで見る。外へ漏れた時は使わない', () => {
  const sq = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], f = { i: 1, area: 64, cx: 4, cy: 5.5, poly: sq(0, 0, 8, 11) };
  assert.ok(shellLimit({ old: 65, rings: [f.poly], faces: [f], all: [f] }) > 88.6);
  const room = { i: 2, area: 24, cx: 4, cy: 3, poly: sq(1, 1, 7, 5) };   // 中にほかの部屋がある時は、その分は認めない
  assert.ok(shellLimit({ old: 64, rings: [f.poly], faces: [f], all: [f, room] }) < 84);
  const s = { i: 3, area: 3.6, cx: 1, cy: 1, poly: sq(0, 0, 2, 1.8) }, big = [sq(0, 0, 2, 2.7)];
  assert.ok(shellLimit({ old: 3.6, rings: big, faces: [s], all: [s] }) < 5.33);
  assert.ok(shellLimit({ old: 3.6, rings: big, faces: [s], all: [s], fixtures: [{ t: 'toilet', b: [0.5, 1.9, 0.9, 2.6] }] }) > 5.33);
  assert.ok(shellLimit({ old: 3.6, rings: big, faces: [s], all: [s], fixtures: [{ t: 'toilet', b: [5.5, 1.9, 5.9, 2.6] }] }) < 5.33);
});
test('厚み 8cm で描いた開いた扉の板は壁ではないので、まわりの長さに数えない', () => {
  const leaf = [[1, 0, 1, 0.8], [1.08, 0, 1.08, 0.8], [1, 0.8, 1.08, 0.8]], P = [[0, 0], [1, 0], [1, 0.8], [1.08, 0.8], [1.08, 0], [4, 0], [4, 3], [0, 3]], segs = [...walls, ...leaf], door = [{ c: [1.04, 0], r: 0.8, m: [1.6, 0.56] }];
  const at = doors => roomShell({ rooms: [[P]], segs, bands: wallBands(segs, [], { doors }) });
  near(at(door).perim, 14, 0.1); near(at(door).area, 12, 0.1); assert.ok(at([]).perim > 15, '扉が無い時は、袖壁かもしれないので今まで通り ' + at([]).perim);
});
test('天板のふちの線が先を横切る家具の2本線は床。先が厚みと同じ短い線で閉じた袖壁は床にしない', () => {
  /* 壁から出る造り付けの机（x 2〜3・y 0〜1.6）の、縦の2本線 x 2〜2.12。天板のふち（y 1.6）は 1m */
  const desk = [[2, 0, 2, 1.6], [2.12, 0, 2.12, 1.6], [2, 1.6, 3, 1.6], [3, 1.6, 3, 0]], poly = [[0, 0], [2, 0], [2, 1.6], [2.12, 1.6], [2.12, 0], [4, 0], [4, 3], [0, 3]];
  const a = run(poly, desk); near(a.area, 12, 0.08, '机の下も床'); near(a.perim, 14, 0.2, 'まわり');
  const wing = [[2, 0, 2, 1.6], [2.12, 0, 2.12, 1.6], [2, 1.6, 2.12, 1.6]], b = run(poly, wing); near(b.area, 12 - 0.12 * 1.6, 0.06, '袖壁の分は床ではない'); near(b.perim, 14 + 3.2, 0.3, '袖壁の両面');
});
test('天板の木目（端がばらばらの短い線が並ぶ）は壁の帯にしない。窓の線（端がそろう）は壁の帯のまま', () => {
  const g = [[0, 1.6, 0], [0, 1.1, 0.12], [0.3, 1.6, 0.25], [0, 0.7, 0.36], [0.4, 1.4, 0.47], [0, 1.3, 0.6], [0, 1.6, 0.75]].map(([a, b, y]) => [a, 1 + y, b, 1 + y]);   // 壁に付けた 1.6m × 75cm の机
  const k0 = walls.length, has = (S, n) => wallBands(S).some(q => q.a != null && q.a >= k0 && q.a < k0 + n && q.b >= k0 && q.b < k0 + n);
  assert.ok(!has([...walls, ...g], g.length), '木目');
  const w = [0, 0.1, 0.2, 0.3, 0.42].map(o => [5, 1 + o, 7.1, 1 + o]); assert.ok(has([...walls, ...w], w.length), '窓の線');
});
test('真ん中に線のある薄い間仕切り（7cm・両面の端がそろう）は壁。間仕切りの厚みを床に足さない', () => {
  const segs = [...box(-0.15, -0.15, 8.22, 3.15), [0, 0, 8.07, 0], [0, 3, 8.07, 3], [0, 0, 0, 3], [8.07, 0, 8.07, 3], [4, 0, 4, 3], [4.035, 0, 4.035, 3], [4.07, 0, 4.07, 3]];
  assert.ok(wallBands(segs).some(q => q.a != null && Math.abs(q.o1 - q.o0 - 0.07) < 0.005), '間仕切りの帯');
  const s = roomShell({ rooms: [[sq(0, 0, 4, 3)]], others: [sq(4.07, 0, 8.07, 3)], segs, bands: wallBands(segs) }); near(s.area, 12, 0.05, '床');
});
test('壁の向こうに離れてできたかけら（EV の籠の中など）は、この部屋の床に数えない', () => {
  /* 部屋の上の壁 15cm の向こうに、三角のかけら。部品の「足した場所」に入っていても、つながっていなければ外す */
  const tri = [[1.2, 3.2, 2.8, 3.2], [2.8, 3.2, 2, 4.2], [2, 4.2, 1.2, 3.2]];
  const s = run(sq(0, 0, 4, 3), tri, { parts: [[2, 3.5, 0.8]] }); near(s.area, 12, 0.05, '床'); near(s.perim, 14, 0.15, 'まわり');
});
test('壁の面の線がまっすぐ続く窓の所（壁の厚みの中）は床に入れない。向こうに部屋がある時・面の線が切れている時は切らない', () => {
  /* 上の壁：面の線 y 3 が端から端まで続き、外の線 y 3.3。x 1〜2 が窓で、区画がそこだけ 30cm 外へ出ている */
  const poly = [[0, 0], [4, 0], [4, 3], [2, 3], [2, 3.3], [1, 3.3], [1, 3], [0, 3]], base = [[0, 0, 4, 0], [0, 0, 0, 3], [4, 0, 4, 3], ...box(-0.15, -0.15, 4.15, 3.3).filter(s => !(s[1] === 3.3 && s[3] === 3.3)), [-0.15, 3.3, 1, 3.3], [1, 3.3, 2, 3.3], [2, 3.3, 4.15, 3.3], [1, 3, 1, 3.3], [2, 3, 2, 3.3]];
  const go = (segs, others = []) => roomShell({ rooms: [[poly]], others, segs, bands: wallBands(segs) });
  const a = go([...base, [0, 3, 4, 3]]); near(a.area, 12, 0.06, '床'); near(a.perim, 14, 0.2, 'まわり');
  const b = go([...base, [0, 3, 1, 3], [2, 3, 4, 3]]); near(b.area, 12.3, 0.08, '面の線が切れている所は、そのまま');
  const c = go([...base, [0, 3, 4, 3]], [sq(0, 3.45, 4, 6)]); near(c.area, 12.3, 0.08, '向こうがほかの部屋なら、そのまま');
});

test('エレベーターの籠・吹抜の大きい×印の箱の中は、部品の「足した場所」に入っていても床にしない。奥行の浅い棚の×印は箱と見ない', () => {
  const X = [[1, 3, 3, 5], [1, 5, 3, 3]]; assert.deepEqual(crossBoxes(X), [[1, 3, 3, 5]]); assert.equal(crossBoxes([[1, 3, 3, 3.6], [1, 3.6, 3, 3]]).length, 0, '棚'); assert.equal(crossBoxes([[1, 3, 3, 5]]).length, 0, '線1本');
  /* 上の壁の 1〜3 が開いていて、その上に籠の箱（1〜3 × 3〜5）。下の三角が部屋につながっている */
  const segs = [[0, 0, 4, 0], [0, 0, 0, 3], [4, 0, 4, 3], [0, 3, 1, 3], [3, 3, 4, 3], [1, 3, 1, 5], [3, 3, 3, 5], [1, 5, 3, 5]], go = q => roomShell({ rooms: [[sq(0, 0, 4, 3)]], segs: q, parts: [[2, 3.4, 1]] });
  near(go([...segs, ...X]).area, 12, 0.06, '床');
});

test('入口の壁の厚み（両面の開口の線にはさまれた所）は、どちらの部屋の床にも入れない（担当表44番）', () => {
  /* 部屋 x 0〜4 と廊下 x 4.1〜6 の間の壁（10cm）に、y 1〜2 の扉の無い開口 */
  const segs = [[0, 0, 4, 0], [0, 3, 4, 3], [0, 0, 0, 3], [4, 0, 4, 1], [4, 2, 4, 3], [4.1, 0, 4.1, 1], [4.1, 2, 4.1, 3], [4, 1, 4.1, 1], [4, 2, 4.1, 2], [4.1, 0, 6, 0], [4.1, 3, 6, 3], [6, 0, 6, 3]];
  const a = sq(0, 0, 4, 3), b = sq(4.1, 0, 6, 3), doors = [[4, 1, 4, 2, 1], [4.1, 1, 4.1, 2, 2]], go = (rooms, others, ids) => roomShell({ rooms, others, segs, bands: [], doors, ids: new Set(ids) });
  near(go([[a]], [b], [1]).area, 12, 0.03, '部屋'); near(go([[b]], [a], [2]).area, 5.7, 0.03, '廊下');
  /* 開口の線が壁の面より 30cm 手前にある時は、壁の切り口の線がある 10cm の分だけ */
  const c = [[0, 0], [4, 0], [4, 1], [3.7, 1], [3.7, 2], [4, 2], [4, 3], [0, 3]], r = roomShell({ rooms: [[c]], others: [b], segs, bands: [], doors: [[3.7, 1, 3.7, 2, 1], [4.1, 1, 4.1, 2, 2]], ids: new Set([1]) });
  near(r.area, 12, 0.08, '手前の床は残る');
});

test('並んだ器具と器具の間（小便器の間 35cm）は壁ではない', () => {
  const u = [[0, 0.5, 0.3, 0.85], [0, 1.2, 0.3, 1.55], [0, 1.9, 0.3, 2.25]], segs = [...walls, ...u.flatMap(b => box(...b))], id = new Set(u.flatMap((_, k) => [0, 1, 2, 3].map(j => walls.length + k * 4 + j)));
  const inU = B => B.filter(q => q.a != null && id.has(q.a) && id.has(q.b)).length;
  assert.equal(inU(wallBands(segs, u, { fixtures: u, small: 0 })), 0); assert.ok(inU(wallBands(segs, u, { small: 0 })) > 0, '器具の箱を渡さなければ、今まで通り');
});

test('上限：造り付けの浴槽で区画が抜けている所の分は認める（担当表45番）', () => {
  const sq = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], f = { i: 1, area: 2, poly: sq(0.5, 0.4, 2.1, 1.65), cx: 1.3, cy: 1 }, ring = [sq(0, 0, 2.4, 2.9)], tub = { t: 'bath', b: [0, 0, 2.4, 1.6] };
  const base = shellLimit({ old: 2, rings: ring, faces: [f], all: [f], fixtures: [] });
  assert.equal(shellLimit({ old: 2, rings: ring, faces: [f], all: [f], fixtures: [tub] }), base);   // ふつうの浴槽は、今まで通り
  const got = shellLimit({ old: 2, rings: ring, faces: [f], all: [f], fixtures: [{ ...tub, built: true }] }) - base; assert.ok(got > 1.7 && got < 2.2, String(got));   // 浴槽 3.84㎡ のうち、区画に入っていない約 1.9㎡
  assert.equal(shellLimit({ old: 2, rings: [sq(5, 5, 6, 6)], faces: [f], all: [f], fixtures: [{ ...tub, built: true }] }), base);   // 広げた床に入っていない浴槽は足さない
});

test('L字の洗面カウンターの下は、器具の箱（under）を渡せば床に入れる（担当表46番）', () => {
  /* 右上の角に、上の壁ぎわ x 1.6〜4・奥行 0.6 と、右の壁ぎわ y 1.4〜3・奥行 0.6 のL字の台（2.04㎡）。区画は台の手前まで */
  const poly = [[0, 0], [4, 0], [4, 1.4], [3.4, 1.4], [3.4, 2.4], [1.6, 2.4], [1.6, 3], [0, 3]], desk = [[1.6, 2.4, 3.4, 2.4], [3.4, 2.4, 3.4, 1.4], [3.4, 1.4, 4, 1.4], [1.6, 2.4, 1.6, 3]];
  near(run(poly, desk, { under: [[1.6, 1.4, 4, 3]] }).area, 12, 0.12, '台の下も床');
  /* 箱を渡しても、となりの部屋の分は取らない */
  const segs = [...walls, ...desk, ...box(4.15, 0, 7, 3)]; near(roomShell({ rooms: [[poly]], others: [sq(4.15, 0, 7, 3)], segs, bands: wallBands(segs), under: [[1.6, 1.4, 5, 3]] }).area, 12, 0.12, 'となりの部屋は別');
});

test('廊下の床が、となり合う2部屋の間の壁の中まで伸びていたら、壁に戻す（担当表46番）', () => {
  /* 廊下 y 0〜1.5。上に部屋A（x 0〜2.9）と部屋B（x 3.05〜6）、間の壁は 15cm。廊下の区画が壁の中を y 3.6 まで伸びている */
  const segs = [[0, 0, 6, 0], [0, 0, 0, 1.5], [6, 0, 6, 1.5], [0, 1.5, 2.9, 1.5], [3.05, 1.5, 6, 1.5], [2.9, 1.5, 2.9, 4], [3.05, 1.5, 3.05, 4], [0, 1.6, 2.9, 1.6], [3.05, 1.6, 6, 1.6], [0, 4, 6, 4], [0, 1.6, 0, 4], [6, 1.6, 6, 4]];
  const hall = [[0, 0], [6, 0], [6, 1.5], [3.05, 1.5], [3.05, 3.6], [2.9, 3.6], [2.9, 1.5], [0, 1.5]], A = sq(0, 1.6, 2.9, 4), B = sq(3.05, 1.6, 6, 4), go = o => roomShell({ rooms: [[hall]], segs, bands: wallBands(segs), ...o });
  const s = go({ others: [A, B] }); near(s.area, 9, 0.12, '廊下'); near(s.perim, 15, 0.5, 'まわり');
  /* となりの部屋の区画が、壁の 10cm 手前で終わっていても同じ */
  near(go({ others: [sq(0, 1.6, 2.8, 4), sq(3.15, 1.6, 6, 4)] }).area, 9, 0.12, '手前で終わる');
  /* 両側ともどの区画でもない（机と机の間など）時は、壁と決めない */
  assert.ok(go({ others: [] }).area > 9.2, '両側が部屋でなければ、そのまま');
});

test('台と壁の間の 15cm のすき間は床のまま（壁の向こうの廊下を、となりの部屋と見ない・担当表46番）', () => {
  /* 部屋 4×3m の左の壁ぎわに台（x 0〜0.6・y 0.15〜1.35。区画は台の所が抜けている）。台と下の壁の間 15cm も床。下の壁（10cm）の向こうは廊下 */
  const segs = [...box(0, 0, 4, 3), [-1, -0.1, 5, -0.1], [0, 0.15, 0.6, 0.15], [0.6, 0.15, 0.6, 1.35], [0.6, 1.35, 0, 1.35]], poly = [[0, 0], [4, 0], [4, 3], [0, 3], [0, 1.35], [0.6, 1.35], [0.6, 0.15], [0, 0.15]];
  const band = (a, b, o0, o1, t0, t1) => ({ a, b, ux: 1, uy: 0, th: 0, o0, o1, t0, t1 }), hall = sq(-1, -1.5, 5, -0.1), go = bands => roomShell({ rooms: [[poly]], others: [hall], segs, bands }).area;
  const gap = band(5, 0, 0, 0.15, 0, 0.6), wall = band(4, 0, -0.1, 0, -1, 5); near(go([gap, wall]), go([wall]), 0.005, 'すき間の分は減らない');
});
