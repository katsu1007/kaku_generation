import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deskQty, labelRoles, isTableTop, isSeat, isPerson } from '../js/tableseat.js';

test('deskQty：つながった天板の品番の幅の合計が長い辺と合えば台数にする', () => {
  const top = { b: [0, 0, 6.05, 1.2], long: 6050, short: 1200 };
  const t = (s, x) => ({ t: s, x, y: 0.6 });
  assert.equal(deskQty(top, [t('T2412', 1), t('T2412', 3.4), t('T1212', 5.4)]), 3);
  assert.equal(deskQty(top, [t('T2412', 1)]), 1);                       // 1つだけなら1台
  assert.equal(deskQty(top, [t('T1212', 1), t('T1212', 3)]), 1);        // 幅が合わない
  assert.equal(deskQty(top, [t('T2412', 1), t('T2412', 9)]), 1);        // 外の品番は数えない
});

test('labelRoles：凡例の枠・壁の切れ端は外す、ロッカーの札はロッカー', () => {
  const box = (b, o = {}) => ({ b, short: 1000, long: 3000, ...o });
  const C = [box([0, 0, 5, 1]), box([10, 0, 13, 1], { split: true, rim: 0.1 }), box([20, 0, 23, 1]), box([30, 0, 33, 1], { split: true, rim: 0.9 })];
  const r = labelRoles(C, [{ t: '既設からの変更', x: 2, y: 0.5 }, { t: '4L', x: 21, y: 0.5 }]);
  assert.deepEqual(r, ['drop', 'drop', 'locker', null]);
});

test('天板・椅子・人の形の見分け', () => {
  assert.ok(isTableTop({ b: [0, 0, 2.4, 1.2], arcShare: 0, n: 4, short: 1200, long: 2400, rim: 1 }));
  assert.ok(!isTableTop({ b: [0, 0, 2.4, 1.2], arcShare: 0, n: 4, short: 1200, long: 2400, rim: 0.2 }));
  assert.ok(isSeat({ b: [0, 0, 0.5, 0.45], arcShare: 0.6, short: 450, long: 500, n: 30 }));
  assert.ok(isPerson({ n: 260, long: 600 }));
  assert.ok(!isPerson({ n: 40, long: 600 }));
});

test('人が座った椅子：机までくっついた人の絵も椅子、中の机は机', async () => {
  const { tableSeats } = await import('../js/tableseat.js');
  const desk = { b: [0, 0, 0.74, 0.6], arcShare: 0, n: 4, short: 600, long: 740, rim: 1 };
  const person = { b: [0, 0, 0.74, 1.03], arcShare: 0.7, n: 260, short: 740, long: 1030 };
  assert.deepEqual(tableSeats([desk, person]), ['desk', 'person']);
});
import { sameChairs, chairUnits, roomFurniture } from '../js/tableseat.js';
import { seatIslands } from '../js/floorfill.js';
const chair = (x, y) => ({ b: [x, y, x + 0.45, y + 0.52], short: 450, long: 520, n: 110, arcShare: 1, closed: true }), pairOf = (x, y) => ({ b: [x, y, x + 1.25, y + 0.53], short: 530, long: 1250, n: 221, arcShare: 0.86, closed: true });
test('sameChairs：同じ形が6つ以上なら、机にくっついていなくても椅子。5つ以下・大きい丸・直線の形は椅子にしない。隣とつながった2脚も椅子', () => {
  const six = [0, 1, 2, 3, 4, 5].map(i => chair(i * 2, 0)), p = pairOf(20, 0), box = { b: [30, 0, 31, 0.6], short: 600, long: 1000, n: 220, arcShare: 0, closed: true }, big = { ...chair(40, 0), short: 1200, long: 1300 };
  assert.equal(sameChairs([...six, p, box, big]).length, 7);
  assert.equal(sameChairs([...six.slice(0, 5), p]).length, 0);
  assert.equal(sameChairs([six[0], six[1]], [six[0]]).length, 1, 'もう椅子と分かった物と同じ形');
  assert.equal(roomFurniture([...six, p]).length, 7);
});
test('chairUnits：つながった2脚を1脚ずつに分けて、机の島の並びに入れる', () => {
  const top = [chair(0, 2), pairOf(0.8, 2), chair(2.4, 2)], bottom = [0, 0.8, 1.6, 2.4].map(x => chair(x, 0)), C = [...top, ...bottom], u = chairUnits(C);
  assert.equal(u.length, 2); assert.ok(Math.abs(u[1].b[0] - u[0].b[0] - 0.8) < 0.01);
  assert.equal(seatIslands(C).length, 0); assert.equal(seatIslands(C.concat(u)).length, 1);
});
