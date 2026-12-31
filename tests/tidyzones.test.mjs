/* 読み込みの最後にそろえる物（js/zones.js の fixLabels・tidyZones）。札が別の部屋の上に出る・同じ部屋が名前違いで何回も一覧に出るのを、
 * 図面220枚を調べて見つけた（2026-12-30） */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fixLabels, labelPt, tidyZones } from '../js/zones.js';

const box = (i, x, y, w, h, x1 = {}) => ({ i, name: '', area: w * h, poly: [[x, y], [x + w, y], [x + w, y + h], [x, y + h]], cx: x + w / 2, cy: y + h / 2, ...x1 });
const inside = (x, y, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };

test('札が形の外に出ている区画だけ、中へ移す', () => {
  const L = { i: 1, area: 9, poly: [[0, 0], [5, 0], [5, 1], [1, 1], [1, 5], [0, 5]], cx: 2, cy: 2 }, ok = box(2, 10, 0, 4, 3);
  const F = fixLabels([L, ok]);
  assert.ok(!inside(L.cx, L.cy, L.poly)); assert.ok(inside(F[0].cx, F[0].cy, L.poly), `${F[0].cx},${F[0].cy}`);
  assert.equal(F[1], ok); assert.deepEqual([F[0].area, F[0].poly], [9, L.poly]);
  const G = [ok]; assert.equal(fixLabels(G), G);                                   // 直す物が無ければ、そのまま返す
  /* ふちに寄せない：真ん中に穴のある部屋（切り込みでつないだ形）では、穴のふちではなく、床の真ん中あたり。前の札に近い側 */
  const ring = [[0, 0], [20, 0], [20, 12], [0, 12], [0, 6], [7, 6], [7, 8.3], [13, 8.3], [13, 4], [7, 4], [7, 6], [0, 6]], p = labelPt(ring, [10, 6.5]);
  assert.ok(p[1] > 9.3 || p[1] < 2.9, String(p)); assert.ok(Math.abs(p[0] - 10) < 1, String(p));
  const thin = [[0, 0], [30, 0], [30, 0.12], [0, 0.12]], q = labelPt(thin, [40, 0]); assert.ok(inside(q[0], q[1], thin), String(q));
});

test('同じ区画が3つの候補に入っている時は、1つにして名前をつなぐ', () => {
  const F = [box(7, 0, 0, 16, 8)], z = (id, name, area) => ({ id, fixed: false, name, faces: [7], area, x: 3, y: 3 });
  const Z = tidyZones([z('a', '営業課', 48.2), z('b', '施工管理課', 41.6), z('c', '事務', 22.4)], F);
  assert.deepEqual(Z.map(q => [q.id, q.name, q.faces, q.area]), [['a', '営業課・施工管理課・事務', [7], 128]]);
  /* 名前の無い候補・天井高だけの候補は、名前のある方に合わせる */
  assert.deepEqual(tidyZones([z('a', '', 6.5), z('b', '玄関', 1.3)], F).map(q => [q.id, q.name]), [['b', '玄関']]);
  assert.deepEqual(tidyZones([z('a', 'CH=2400', 7), z('b', 'CH=2400', 7)], F).map(q => q.name), ['CH=2400']);
  assert.deepEqual(tidyZones([z('a', '和室', 7), z('b', '和室8帖', 8), z('c', '和室', 2)], F).map(q => q.name), ['和室8帖']);      // 片方に含まれる名前・同じ名前は重ねない
});

test('一部だけ重なる時は、どちらかに残す。区画は無くならない', () => {
  const F = [box(1, 0, 0, 4, 4), box(2, 4, 0, 4, 4), box(3, 8, 0, 1, 1)];
  const Z = tidyZones([{ id: 'a', name: '', faces: [1, 2], area: 1 }, { id: 'b', name: '会議室', faces: [2, 3], area: 1 }], F);
  assert.deepEqual(Z.map(q => [q.id, q.faces, q.area]), [['a', [1], 16], ['b', [2, 3], 17]]);
  const Y = tidyZones([{ id: 'a', name: '廊下', faces: [1, 2, 3], area: 1 }, { id: 'b', name: '応接室', faces: [3, 1], area: 1 }], F);      // 小さい方の候補が全部入っている時は合わせる
  assert.deepEqual(Y.map(q => [q.name, q.faces]), [['廊下・応接室', [1, 2, 3]]]);
});

test('人が直した候補と、区画の無い候補は変えない。重なっていない候補は、広さだけ今の区画に合わせる', () => {
  const F = [box(1, 0, 0, 4, 4), box(2, 4, 0, 4, 4)], mine = { id: 'm', fixed: true, name: '私の部屋', faces: [1], area: 99, x: 50, y: 50 }, open = { id: 'o', name: '', faces: [], area: 30, x: 1, y: 1 };
  const Z = tidyZones([{ id: 'a', name: '居間', faces: [1, 2], area: 5, x: 6, y: 2 }, mine, open], F);
  assert.deepEqual(Z.map(q => [q.id, q.faces, q.area]), [['a', [2], 16], ['m', [1], 99], ['o', [], 30]]);
  assert.equal(Z[1], mine);
  const far = tidyZones([{ id: 'a', name: '居間', faces: [2], area: 5, x: 30, y: 30 }], F)[0]; assert.deepEqual([far.x, far.y], [6, 2]);      // 札が外にある時は、区画の中へ
  assert.deepEqual(tidyZones([{ id: 'a', name: '居間', faces: [1, 88], area: 5, x: 1, y: 1 }], F)[0].faces, [1]);                             // もう無い区画
});
