/* 自動で作り直す行に、人が直した所を引き継ぐ（js/autoline.js）。図面を触るたびに、直した名前・原価・品番が消え、コピーした行が無くなり、
 * 種類を変えた壁の解体に前の種類の単価が付いたままになっていたのを見つけて直した（2026-12-30） */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { keepEdits, swapLines, copyLine, freeCopies, markOf, offMark, isOff, splitQty } from '../js/autoline.js';
import { rebuild } from '../js/piping.js';
import { BUILTIN_ITEMS } from '../js/master-data.js';

const line = (x = {}) => ({ id: 'new', itemId: 'w-dWall', name: '壁解体', spec: '長さ3m×高さ2.5m', unit: '㎡', kind: 'labor', price: 1500, cost: '', loss: '', qty: 7.5, basis: null, fromDemo: 'w|1', ...x });

test('直していない行は、図面に合わせて新しくなる。直した所だけ残る', () => {
  const a = keepEdits(undefined, line());
  const moved = keepEdits(a, line({ id: 'n2', spec: '長さ4m×高さ2.5m', qty: 10 }));
  assert.deepEqual([moved.id, moved.spec, moved.qty, moved.name], ['new', '長さ4m×高さ2.5m', 10, '壁解体']);
  const mine = { ...a, name: '間仕切りの解体', cost: 900, price: 1800, code: 'A-1', ok: { qty: 7.5, price: 1800 } };
  const b = keepEdits(mine, line({ id: 'n3', spec: '長さ4m×高さ2.5m', qty: 10 }));
  assert.deepEqual([b.name, b.cost, b.price, b.code, b.ok, b.spec, b.qty], ['間仕切りの解体', 900, 1800, 'A-1', { qty: 7.5, price: 1800 }, '長さ4m×高さ2.5m', 10]);
  const c = keepEdits(b, line({ id: 'n4', spec: '長さ4m×高さ2.5m', qty: 10 }));      // もう一度作り直しても残る
  assert.deepEqual([c.name, c.cost], ['間仕切りの解体', 900]);
});

test('品目が変わったら、前の品目の単価は使わない', () => {
  const a = { ...keepEdits(undefined, line()), price: 1800, cost: 900 };
  const b = keepEdits(a, line({ id: 'n2', itemId: 'w-dW-cloth', name: '壁解体 クロス剥がしのみ', price: 650 }));
  assert.deepEqual([b.id, b.name, b.price, b.cost], ['new', '壁解体 クロス剥がしのみ', 650, '']);
});

test('直した数は、図面の数が同じ間だけ残る', () => {
  const a = { ...keepEdits(undefined, line()), qty: 9 };
  const same = keepEdits(a, line({ id: 'n2' })); assert.equal(same.qty, 9);
  assert.equal(keepEdits(same, line({ id: 'n3', qty: 8 })).qty, 8);
  /* 前の版で作った行（覚えが無い）は、直したかどうかが分からないので、今まで通り 単価・ロスだけ引き継ぐ */
  const old = { ...line({ id: 'old' }), name: '直した名前', price: 1700, loss: 3 }; const n = keepEdits(old, line());
  assert.deepEqual([n.id, n.name, n.price, n.loss], ['old', '壁解体', 1700, 3]);
  /* 数え方を「部屋から」に変えた行 */
  const r = keepEdits({ ...a, basis: { measure: 'wall', rooms: 'all' } }, line({ id: 'n5', qty: 8 })); assert.deepEqual(r.basis, { measure: 'wall', rooms: 'all' });
});

test('作り直しても、行の並びは変わらない。新しい行は、作った順で前の行のすぐ後ろ', () => {
  const L = [{ id: 'm1' }, { id: 'a1', fromDemo: 'x' }, { id: 'm2' }, { id: 'a2', fromDemo: 'y' }, { id: 'm3' }], isAuto = l => !!l.fromDemo, ids = x => x.map(l => l.id).join();
  assert.equal(ids(swapLines(L, isAuto, [{ id: 'a1', fromDemo: 'x' }, { id: 'a2', fromDemo: 'y' }])), 'm1,a1,m2,a2,m3');
  assert.equal(ids(swapLines(L, isAuto, [{ id: 'a1', fromDemo: 'x' }, { id: 'n', fromDemo: 'z' }, { id: 'a2', fromDemo: 'y' }])), 'm1,a1,n,m2,a2,m3');
  assert.equal(ids(swapLines(L, isAuto, [{ id: 'n', fromDemo: 'z' }, { id: 'a2', fromDemo: 'y' }])), 'm1,m2,n,a2,m3');
  assert.equal(ids(swapLines(L, isAuto, [])), 'm1,m2,m3');
  assert.equal(ids(swapLines([{ id: 'm1' }], isAuto, [{ id: 'p' }, { id: 'q' }])), 'm1,p,q');
});

test('コピーした行は人の行になり、作り直しても消えない', () => {
  const a = { ...keepEdits(undefined, line()), ok: { qty: 1 } }, c = copyLine(a, 'c1');
  assert.deepEqual([c.id, c.fromDemo, c.ok, c.auto, c.qty], ['c1', undefined, undefined, undefined, 7.5]);
  assert.ok(a.fromDemo && a.auto);                                                     // 元の行は変えない
  assert.deepEqual([copyLine({ id: 't', fromFix: 'toilet' }, 'u').fromFix, copyLine({ id: 't', fromFix: 'toilet' }, 'u').fixOf], [undefined, 'toilet']);
  assert.equal(copyLine({ id: 'k', parent: 'p', basis: { measure: 'link', line: 'p' } }, 'k2').parent, undefined);
  const L = [line({ id: 'x' }), line({ id: 'y' }), line({ id: 'z', fromDemo: 'w|2' })]; freeCopies(L);
  assert.deepEqual(L.map(l => l.fromDemo), ['w|1', undefined, 'w|2']);                  // 前の版でコピーした行
});

test('人が消した行は、図面の数が同じ間は入れ直さない', () => {
  const a = { ...keepEdits(undefined, line()), qty: 9 }, off = { 'w|1': offMark(a) };
  const id = a.itemId; assert.ok(id); assert.equal(offMark(a), markOf(id, 7.5));         // 直した数ではなく、図面の数で覚える
  assert.ok(isOff(off, 'w|1', markOf(id, 7.5))); assert.ok(!isOff(off, 'w|1', markOf(id, 8))); assert.ok(!isOff(off, 'w|2', markOf(id, 7.5))); assert.ok(!isOff(undefined, 'w|1', markOf(id, 7.5)));
  assert.ok(!isOff(off, 'w|1', markOf('ほかの品目', 7.5)));                              // 壁の解体の種類を変えたら、また入れる
});

test('階ごとに分けた数は、足すと必ず明細の数と同じ', () => {
  assert.deepEqual(splitQty(5, [1, 1, 1, 0]), [2, 2, 1, 0]);
  assert.deepEqual(splitQty(18, [6, 6, 6, 0]), [6, 6, 6, 0]);
  assert.deepEqual(splitQty(3, [0, 0, 0]), null);
  assert.deepEqual(splitQty(0, [1, 2]), null);
  for (const [q, C] of [[5, [2, 2, 2]], [7, [3, 5, 1, 2]], [1, [1, 1, 1]], [10, [0, 3, 0, 4]], [2.5, [1, 2]]]) {
    const r = splitQty(q, C); assert.ok(Math.abs(r.reduce((s, n) => s + n, 0) - q) < 1e-9, `${q} ${r}`); C.forEach((n, i) => { if (!n) assert.equal(r[i], 0); });
  }
});

test('配管の継手の行：継手の多さを変えても、直した名前・確認の印・単価が残る', () => {
  const pipe = { id: 'p1', pipe: BUILTIN_ITEMS.find(i => i.pipe).pipe, pipeSet: {}, qty: 10 }, p = { lines: [{ id: 'top' }, pipe, { id: 'end' }] };
  assert.ok(rebuild(p, pipe, BUILTIN_ITEMS) > 2);
  const k = p.lines[2]; k.name = '自分の継手'; k.price = 999; k.ok = { qty: 1, price: 999 }; const rate = k.basis.rate, n = p.lines.length;
  pipe.pipeSet = { many: 1.5 }; rebuild(p, pipe, BUILTIN_ITEMS);
  const k2 = p.lines.find(l => l.id === k.id);
  assert.deepEqual([k2.name, k2.price, k2.ok, p.lines.length, p.lines[p.lines.length - 1].id], ['自分の継手', 999, { qty: 1, price: 999 }, n, 'end']);
  assert.ok(k2.basis.rate > rate);                                                     // 数え方（1mあたり）は新しい方
});
