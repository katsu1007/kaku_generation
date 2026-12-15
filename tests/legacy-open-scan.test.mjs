import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const legacy = readFileSync(new URL('../old/index.html', import.meta.url), 'utf8');
const start = legacy.lastIndexOf('(function(){', legacy.indexOf('var DOOR_A='));
const end = 'window.KX_openAdjust=adjust;window.KX_openScan=scan;';
const source = legacy.slice(start, legacy.indexOf(end) + end.length) + '})();';

function scan(faces, segs) {
  const window = {};
  runInNewContext(source, {
    window, KAKU_plan: { faces, segs }, KAKU_fix: { doors: [] },
    KAKU_segDist: ([x0, y0, x1, y1], x, y) => {
      const dx = x1 - x0, dy = y1 - y0;
      const t = Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy)));
      return { d: Math.hypot(x - x0 - t * dx, y - y0 - t * dy) };
    },
  });
  return window.KX_openScan();
}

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
