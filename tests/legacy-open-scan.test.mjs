import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FRESH_SCAN } from '../js/openkeys.js';

const legacy = readFileSync(new URL('../old/index.html', import.meta.url), 'utf8');
const start = legacy.lastIndexOf('(function(){', legacy.indexOf('var DOOR_A='));
const end = 'window.KX_openAdjust=adjust;window.KX_openScan=scan;';
const source = legacy.slice(start, legacy.indexOf(end) + end.length) + '})();';

function room(faces, segs) {
  const window = {}, ctx = {
    window, KAKU_plan: { faces, segs }, KAKU_fix: { doors: [] },
    KAKU_segDist: ([x0, y0, x1, y1], x, y) => {
      const dx = x1 - x0, dy = y1 - y0;
      const t = Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy)));
      return { d: Math.hypot(x - x0 - t * dx, y - y0 - t * dy) };
    },
  };
  runInNewContext(source, ctx);
  return { window, ctx };
}
const scan = (faces, segs) => room(faces, segs).window.KX_openScan();

test('開口の幅をサンプルの端ではなく両方の壁端で測る', () => {
  const face = { i: 1, poly: [[0, 0.015], [8, 0.015], [8, 4], [0, 4]] };
  const segs = [[0, 0, 3, 0], [5.6, 0, 8, 0], [8, 0, 8, 4], [8, 4, 0, 4], [0, 4, 0, 0]];
  const [run] = scan([face], segs)[1];
  assert.equal(run.ty, 'g');
  assert.ok(Math.abs(run.len - 2.6) < 1e-9, String(run.len));
  assert.equal(run.a[0], 3);
  assert.equal(run.b[0], 5.6);
});

test('端点の片方しかない区間は補正しない', () => {
  const face = { i: 1, poly: [[0, 0.015], [4, 0.015], [4, 4], [0, 4]] };
  const segs = [[0, 0, 3, 0], [4, 0, 4, 4], [4, 4, 0, 4], [0, 4, 0, 0]];
  const [run] = scan([face], segs)[1];
  assert.equal(run.ty, 'g');
  assert.ok(run.a[0] > 3.04 && run.len < 1);
});

test('寸法補正で従来の自動控除対象を増やさない', () => {
  const face = { i: 1, poly: [[0, 0.015], [4, 0.015], [4, 4], [0, 4]] };
  const segs = [[0, 0, 1, 0], [1.65, 0, 4, 0], [4, 0, 4, 4], [4, 4, 0, 4], [0, 4, 0, 0]];
  const [run] = scan([face], segs)[1];
  assert.ok(run.len < 0.6 && run.a[0] > 1);
});

/* 同じ図面（線は同じ）を別の読み方で読んで、区画の数もたまたま同じだった時（2026-12-30）。
 * 前の区画の入口（下の辺）が、同じ番号の別の区画（右の小部屋。入口は上の辺）に付いてはいけない */
test('区画の数が同じ別の読み取りを渡しても、前の区画の開口を使い回さない', () => {
  const segs = [[0, 0, 3, 0], [4, 0, 6, 0], [6, 0, 6, 4], [6, 4, 0, 4], [0, 4, 0, 0], [8, 0, 10, 0], [10, 0, 10, 2], [8, 0, 8, 2], [8, 2, 8.5, 2], [9.5, 2, 10, 2]];
  const big = { i: 1, poly: [[0, 0], [6, 0], [6, 4], [0, 4]] }, small = { i: 1, poly: [[8, 0], [10, 0], [10, 2], [8, 2]] };
  const { window, ctx } = room([big], segs), before = ctx.KAKU_plan;
  const first = window.KX_openScan()[1];
  assert.equal(first.length, 1); assert.ok(first[0].a[1] < 0.1, '大きい部屋の入口は下の辺');
  runInNewContext('KX_openScan=window.KX_openScan;' + FRESH_SCAN, ctx);
  const got = window.__kxScan({ faces: [small], segs })[1];
  assert.equal(got.length, 1); assert.ok(got[0].a[1] > 1.9 && got[0].a[0] > 8, '小部屋の入口は上の辺：' + JSON.stringify(got[0]));
  assert.equal(ctx.KAKU_plan, before, '調べた後は、元の図面に戻す');
  assert.ok(window.__kxScan(before)[1][0].a[1] < 0.1);
});
