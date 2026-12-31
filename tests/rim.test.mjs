/* 真ん中の柱・かたまりを抜くための切り込み（同じ所を行って戻る線）を、壁・ふちと見ない（2026-12-30）。
 * 図面では部屋を横切る斜めの線に見え、3Dでは線の近くの机が壁になり、照明の台数の計算ではまわりの長さが長く出ていた */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rimOf, needCount, util, areaOf, USES, MF } from '../js/lighting.js';
import { bridge } from '../js/floorfill.js';

const O = [[0, 0], [20, 0], [20, 12], [0, 12]], H = [[7, 4], [7, 8], [13, 8], [13, 4]], len = E => E.reduce((s, [a, b]) => s + Math.hypot(b[0] - a[0], b[1] - a[1]), 0);

test('ふちの線：切り込みの行きと戻りだけを外す', () => {
  assert.deepEqual(rimOf(O), O.map((p, i) => [p, O[(i + 1) % 4]]));                 // 切り込みの無い区画は、元の辺のまま
  const P = bridge(O, [H]), R = rimOf(P); assert.equal(P.length, 10); assert.equal(R.length, 8); assert.ok(Math.abs(len(R) - (64 + 20)) < 1e-6);
  const two = bridge(O, [H, [[2, 2], [2, 3], [3, 3], [3, 2]]]); assert.ok(Math.abs(len(rimOf(two)) - 88) < 1e-6);
});

test('照明の台数：まわりの長さに、切り込みの行きと戻りを足さない', () => {
  /* 28×16m の事務室の真ん中に 6×6m のかたまり。床 412㎡・まわり 88＋24＝112m */
  const P = bridge([[0, 0], [28, 0], [28, 16], [0, 16]], [[[11, 5], [11, 11], [17, 11], [17, 5]]]), u = USES.find(x => x[0] === 'office'), A = areaOf(P);
  assert.equal(A, 412); const by = L => Math.ceil(u[2] * A / (3000 * util(2 * A / ((2.7 - u[3]) * L)) * MF) - 1e-9);
  assert.equal(needCount(P, 2.7, 'office', 3000), by(112)); assert.ok(by(len(P.map((p, i) => [p, P[(i + 1) % P.length]]))) > by(112));   // 前は切り込みの分だけ多く出ていた
});
