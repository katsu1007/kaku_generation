/* 線の種類ごとに「壁のペンか、床の柄のペンか」を見る計算（js/pdfpen.js）。単位は m */
import assert from 'node:assert/strict';
import { penStats, texturePens, tileFills, floating } from '../js/pdfpen.js';
const L = (ly, x0, y0, x1, y1) => ({ a: [x0, y0], b: [x1, y1], ly });
/* 壁：15cm 離れた2本線の四角い部屋を2つ（濃い線） */
const walls = ly => { const o = []; for (const x of [0, 8]) for (const d of [0, .15]) { const a = x + d, b = x + 7 - d, c = d, e = 6 - d; o.push(L(ly, a, c, b, c), L(ly, b, c, b, e), L(ly, b, e, a, e), L(ly, a, e, a, c)); } return o; };
/* 床の柄：10cm ごとの線を部屋いっぱいに */
const boards = ly => Array.from({ length: 50 }, (_, i) => L(ly, .3, .4 + i * .1, 6.7, .4 + i * .1));
const pens = S => texturePens(penStats(S));
{ const st = penStats([...walls('PDF_C7_W2'), ...boards('PDF_C9_W0')]), q = k => st.find(s => s.ly === k);
  assert.ok(q('PDF_C7_W2').wall > q('PDF_C7_W2').long * .8); assert.ok(q('PDF_C9_W0').wall < q('PDF_C9_W0').long * .1); }
/* 薄い極細の柄 → ハッチ、濃い極細の目地 → 目地。壁の濃い線はそのまま */
{ const m = pens([...walls('PDF_C7_W2'), ...boards('PDF_C9_W0'), ...boards('PDF_C7_W0')]); assert.equal(m.get('PDF_C9_W0'), 'ハッチ'); assert.equal(m.get('PDF_C7_W0'), '目地'); assert.equal(m.has('PDF_C7_W2'), false); }
/* 薄い色でも、壁の2本線を描いている種類（改修の図面の「残す壁」）は外さない */
{ const S = [...walls('PDF_C7_W2'), ...walls('PDF_C9_W2').map(s => L(s.ly, s.a[0], s.a[1] + 10, s.b[0], s.b[1] + 10))]; assert.equal(pens(S).size, 0); }
/* もとになる濃くて太さのある線が無い図面（全部が極細）では何もしない */
assert.equal(pens([...walls('PDF_C7_W0'), ...boards('PDF_C9_W0')]).size, 0);

/* 床タイル：同じ色・同じ大きさの四角が縦横に並ぶ所だけ。1列だけ・ばらばらの四角は入らない */
{ const t = []; for (let x = 0; x < 4; x++) for (let y = 0; y < 3; y++) t.push({ b: [x * .3, y * .3, x * .3 + .298, y * .3 + .298], c: 'a' });
  assert.equal(tileFills(t, .05).length, 12); assert.equal(tileFills(t.slice(0, 5), .05).length, 0);
  assert.equal(tileFills(t.map((o, i) => ({ ...o, b: [i * .3, 0, i * .3 + .298, .298] })), .05).length, 0);
  assert.equal(tileFills(t.map((o, i) => ({ ...o, b: o.b.map(v => v * 5) })), .05).length, 0); }   // 1.5m の四角は床タイルではない（1.3m まで）

/* 浮いている物：どこにもつながらずに閉じた敷物だけを外す */
const box = (x0, y0, x1, y1) => ({ P: [[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]] }), room = [box(0, 0, 9, 7), box(.15, .15, 8.85, 6.85), { P: [[0, 0], [.15, .15]] }];
const F = (S, T) => [...floating([...room, ...S], T)].map(i => i - room.length).sort();
assert.deepEqual(F([box(2, 2, 5, 4)]), [0]);
assert.deepEqual(F([box(2, 2, 5, 4), box(3, 1.5, 4, 3)]), [0, 1]);                                   // ベッドが敷物に重なる
assert.deepEqual(F([box(.15, 2, 3, 4)]), []);                                                       // 壁に付いている（部屋かもしれない）
assert.deepEqual(F([box(2, 2, 3, 3)]), []);                                                         // 1㎡ の小さい物
assert.deepEqual(F([box(2, 2, 5, 4)], [{ t: 'PS', x: 3, y: 3 }]), []);                               // PS・吹抜は残す
assert.deepEqual(F([box(2, 2, 5, 4), box(2.1, 2.1, 4.9, 3.9), { P: [[2, 2], [2.1, 2.1]] }]), []);    // 壁の2本線の囲い
assert.deepEqual(F([box(2, 2, 5, 4), { P: [[5, 3], [5.5, 3.5]], arc: true }]), []);                  // 扉の円弧がある
/* 薄い塗りのふちは、壁とのつながりの橋渡しに使わない。敷物の中におさまる塗りのふちは一緒に外す */
assert.deepEqual(F([box(2, .9, 5, 4), { ...box(.15, .15, 8.85, .9), soft: true }, { ...box(2, .9, 5, 4), soft: true }]), [0, 2]);
console.log('ok pdfpen');
