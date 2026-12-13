/* 図面全体の天井高（planCH）：「特記なき天井高」の書き込み（defCH）があればそれを使う（2026-12-13）
 * 前は部屋に書いてある天井高のうち面積の一番広い物を全体の値にしていて、
 * レントゲン室だけの CH2800 が全部の部屋に使われていた */
import assert from 'node:assert/strict';
import test from 'node:test';
import { planCH } from '../js/drawing.js';

const sq = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
const faces = [
  { i: 0, area: 20, ch: 2.8, poly: sq(0, 0, 4, 5) },
  { i: 1, area: 13, ch: 2.4, poly: sq(5, 0, 3, 4) },
  { i: 2, area: 30, ch: 0, poly: sq(0, 6, 6, 5) },
];

test('特記なき天井高があればそれを使う', () => {
  assert.equal(planCH({ faces, defCH: 2.6 }), 2.6);
});

test('無ければ今まで通り、書いてある天井高のうち面積の一番広い物', () => {
  assert.equal(planCH({ faces }), 2.8);
  assert.equal(planCH({ faces, defCH: 0 }), 2.8);
});

test('天井高がどこにも無ければ 0', () => {
  assert.equal(planCH({ faces: faces.map(f => ({ ...f, ch: 0 })) }), 0);
  assert.equal(planCH(null), 0);
});
