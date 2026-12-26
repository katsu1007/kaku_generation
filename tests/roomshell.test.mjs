/* 壁の内側いっぱいの床と、まわりの長さ（js/roomshell.js）の決まりのテスト。
 * 期待値は四角い部屋の寸法から手で書いた（図面の正解・読み取りの点数ではない） */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { wallBands, roomShell, columnBoxes, ringDist } from '../js/roomshell.js';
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
