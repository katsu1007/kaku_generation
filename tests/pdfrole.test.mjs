/* PDF の線に役の札を付ける計算（js/pdfrole.js）。単位は m */
import assert from 'node:assert/strict';
import { roles, gridLines, dimLegs, chainRuns } from '../js/pdfrole.js';
const rect = (x0, y0, x1, y1, ly = 'PDF_C7_W2') => ({ ly, pts: [[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]], closed: true, cv: false });
const arcP = (x, y, r, a0, sw, n = 24) => Array.from({ length: n + 1 }, (_, i) => [x + r * Math.cos(a0 + sw * i / n), y + r * Math.sin(a0 + sw * i / n)]);
const ring = (x, y, r) => ({ ly: 'PDF_C7_W2', pts: arcP(x, y, r, 0, 2 * Math.PI), closed: true, cv: true, big: r >= .44, circ: { x, y, r } });
const line = (...p) => ({ ly: 'PDF_C7_W2', pts: [[p[0], p[1]], [p[2], p[3]]], closed: false, line: true });

/* 四角の台の中に丸い鉢＝器具。2つ並ぶと別の札（隣どうしで混ざらない） */
{ const t = roles([rect(0, 0, .6, .5), ring(.3, .25, .18), rect(.62, 0, 1.22, .5), ring(.92, .25, .18)]);
  assert.ok(/^器具/.test(t[0])); assert.equal(t[0], t[1]); assert.equal(t[2], t[3]); assert.notEqual(t[0], t[2]); }
/* 壁の長い線・曲線の無いふつうの四角（棚）には札を付けない */
{ const t = roles([line(0, 0, 6, 0), line(0, .15, 6, .15), rect(1, 1, 2.8, 1.45)], [{ t: '事務室', x: 2, y: 2 }]); assert.deepEqual(t, [null, null, null]); }
/* 四角だけの流し（槽が中に離れて入る）：近い部屋の名前が水まわりの時だけ */
{ const I = () => [rect(0, 0, 1.8, .6), rect(.1, .1, .8, .5)]; const k = roles(I(), [{ t: '厨房', x: 1, y: 1.5 }]); assert.ok(/^衛生/.test(k[0])); assert.equal(k[0], k[1]);
  assert.deepEqual(roles(I(), [{ t: '事務室', x: 1, y: 1.5 }]), [null, null]); }
/* 扉の大きい円弧・角の丸みだけの短い円弧・壁の中の細い帯は器具にしない */
{ const door = { ly: 'PDF_C7_W2', pts: arcP(0, 0, .8, 0, Math.PI / 2), closed: false, cv: true, big: true }, cor = { ly: 'PDF_C7_W2', pts: arcP(5, 5, .1, 0, Math.PI / 2, 6), closed: false, cv: true };
  const wave = Array.from({ length: 30 }, (_, i) => ({ ly: 'PDF_C7_W2', pts: arcP(10 + i * .06, 3, .03, 0, i % 2 ? Math.PI : -Math.PI, 8), closed: false, cv: true }));
  assert.ok(roles([door, cor, ...wave]).every(t => t == null)); }

/* 細切れの線でできた便器（前の丸み・横のゆるい曲線・後ろの線）は1つの物。背中が壁のくぼみ（別の太さの線）に重なっていても、くぼみは入れない */
{ const P = 'PDF_C7_W1', A = (x, y, r, a0, sw, o = {}) => ({ ly: P, pts: arcP(x, y, r, a0, sw, 6), closed: false, cv: true, ...o }), l = (ly, ...p) => ({ ly, pts: [[p[0], p[1]], [p[2], p[3]]], closed: false, line: true });
  const side = (s) => A(-s * .98, .3, 1.18, s > 0 ? -.13 : Math.PI + .13, s > 0 ? .26 : -.26, { big: true, door: false });
  const y1 = .3 + 1.18 * Math.sin(.13), x1 = -.98 + 1.18 * Math.cos(.13), y0 = .3 - 1.18 * Math.sin(.13), bowl = [A(0, y1, x1, 0, Math.PI / 2), A(0, y1, x1, Math.PI / 2, Math.PI / 2), side(1), side(-1)];
  const back = [A(x1 - .05, y0, .05, -Math.PI / 2, Math.PI / 2), A(-x1 + .05, y0, .05, Math.PI, Math.PI / 2), l(P, -x1 + .05, y0 - .05, x1 - .05, y0 - .05)];
  const niche = [l('PDF_C7_W3', -.35, y0 - .05, .35, y0 - .05), l('PDF_C7_W3', .35, y0 - .05, .35, y0 + .1), l('PDF_C7_W3', .35, y0 + .1, 3, y0 + .1)];
  const t = roles([...bowl, ...back, ...niche]); assert.ok(/^器具/.test(t[0])); t.slice(0, 7).forEach(v => assert.equal(v, t[0])); assert.deepEqual(t.slice(7), [null, null, null]); }

/* 通り芯：番号の丸が3つ以上そろって、丸の真ん中へ向かう長い線がある時だけ */
{ const mm = .05, C = [0, 4, 8].map((x, i) => ({ x, y: -.25, r: .2, i })), L = [0, 4, 8].map((x, i) => ({ a: [x, -.05], b: [x, 9], ly: 'k', i })); L.push({ a: [0, 3], b: [8, 3], ly: 'k', i: 3 });
  const T = C.map((c, i) => ({ t: 'X' + (i + 1), x: c.x - .06, y: c.y - .04, h: .1 }));
  const g = gridLines(L, C, T, mm); assert.deepEqual([...g.lines].sort(), [0, 1, 2]); assert.equal(g.rings.size, 3);
  assert.equal(gridLines(L, C.slice(0, 2), T, mm).lines.size, 0); assert.equal(gridLines(L, C, [], mm).lines.size, 0); }
/* 寸法線の引き出し線：寸法線の端で終わる短い直角の線だけ。先まで続く壁の線は入らない */
{ const L = [{ a: [0, 0], b: [3, 0] }, { a: [0, -.05], b: [0, .8] }, { a: [3, -4], b: [3, 6] }]; assert.deepEqual([...dimLegs(L, new Set([0]), .05)], [1]); }
/* ばらした一点鎖線（長い・短いのくり返し）。同じ長さの破線・1本の線は入らない */
{ const mm = .05, L = []; let x = 0; for (let i = 0; i < 12; i++) { const l = i % 2 ? .06 : .6; L.push({ a: [x, 0], b: [x + l, 0], ly: 'k' }); x += l + .06; }
  assert.equal(chainRuns(L, mm).size, 12);
  const D = []; for (let i = 0; i < 12; i++) D.push({ a: [i * .3, 1], b: [i * .3 + .2, 1], ly: 'k' }); assert.equal(chainRuns(D, mm).size, 0); }
console.log('ok pdfrole');
