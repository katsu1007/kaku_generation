/* 凡例の色の見本と、同じ色の所を探す計算（js/legend.js）。入る物は紙のポイント。見本の字は、ここで作った物（お客さんの図面の字ではない） */
import assert from 'node:assert/strict';
import { legendColors, legendQty, legendCount, heightOf, backingOf, saidColor, sameWord, colorWord } from '../js/legend.js';
import { workChecks } from '../js/workcheck.js';
const MM = 72 / 25.4, N = 50;                    // 紙の 1mm＝MM ポイント。1/50 なので、紙の 20mm＝1m
const box = (c, x, y, w, h, v) => { const b = [x * MM, y * MM, (x + w) * MM, (y + h) * MM]; return { c, b, v: v ? v.map(q => q * MM) : b, pts: [[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]]] }; };
const txt = (t, x, y, h = 3) => ({ t, x: x * MM, y: y * MM, h: h * MM, ang: 0 });
const G = '#30b830', run = (fills, texts) => legendColors({ fills, texts }, N);
const note = [txt('緑箇所：手すり取付の所', 220, 265), txt('FL0-1800ｍｍまでコンパネ下地', 220, 261)], sw = box(G, 200, 260, 15, 10);
/* 長さ・高さ・材料。説明の字は図面のまま */
{ const [e] = run([sw, box(G, 20, 100, 40, 2), box(G, 80, 50, 2, 30), box('#888888', 10, 10, 40, 2)], note);
  assert.equal(e.marks.length, 2); assert.equal(e.kind, 'line'); assert.deepEqual(e.range, [0, 1800]); assert.equal(e.item.id, 'b-konpa'); assert.equal(e.item.ask.length, 1); assert.equal(e.notes[0], '緑箇所：手すり取付の所');
  const q = legendQty(e); assert.equal(q.len, 3.5); assert.equal(q.area, 6.3); assert.deepEqual(e.marks[0].q[0], [1, 5]); }
/* 2回塗った同じ所は1つ。大きい塗りの中の小さい塗りも数えない */
assert.equal(run([sw, box(G, 20, 100, 40, 2), box(G, 20, 100, 40, 2), box(G, 25, 100, 10, 2)], note)[0].marks.length, 1);
/* 図の端で切れている所：最後の番号で、人が足した時だけ数える。見えていない所は出さない */
{ const [e] = run([sw, box(G, 20, 200, 40, 2, [20, 200, 60, 201]), box(G, 20, 100, 40, 2), box(G, 20, 220, 40, 2, [20, 220, 60, 220])], note);
  assert.deepEqual(e.marks.map(m => !!m.cut), [false, true]); assert.equal(legendCount(e), 1); assert.equal(legendQty(e).n, 1); assert.equal(legendQty(e).skip, 1); assert.equal(legendQty(e, { add: [1] }).len, 4); assert.equal(legendQty(e, { off: [0] }).n, 0); assert.equal(legendQty(e, { h: 1 }).area, 2); }
/* 人が縮尺を直した時は、長さも一緒に直す（面積の形は2乗）。使わない図の中などの所は、人が足した時だけ数える */
{ const [e] = run([sw, box(G, 20, 100, 40, 2), box(G, 20, 50, 20, 2)], note); assert.equal(legendQty(e, {}, { k: 2 }).len, 6);
  const out = m => (m.q[0][1] < 3 ? 'sheet' : ''); assert.equal(legendQty(e, {}, { out }).len, 2); assert.equal(legendQty(e, {}, { out }).skip, 1); assert.equal(legendQty(e, { add: [1] }, { out }).len, 3); }
/* 凡例と言い切れない物は出さない：根拠の無い色と字・色の言葉が塗りと違う・見本だけで図に無い・白 */
const plain = [txt('木目のタイル', 220, 265)], bar = box(G, 20, 100, 40, 2);
assert.equal(run([sw, bar], plain).length, 0); assert.equal(run([sw, bar], [txt('赤箇所：下地を入れる', 220, 265)]).length, 0); assert.equal(run([sw], note).length, 0); assert.equal(run([box('#fefefe', 200, 260, 15, 10), box('#fefefe', 20, 100, 40, 2)], note).length, 0);
/* 「凡例」の見出しがある・同じ大きさの見本が縦に並ぶ時は、色の言葉が無くても出す。同じ色で説明が違う見本が2つある時は、どちらか分からないので出さない */
assert.equal(run([sw, bar], [...plain, txt('凡例', 200, 280, 5)])[0].why, 'title');
{ const R = '#d02020', two = run([sw, box(R, 200, 240, 15, 10), bar, box(R, 20, 50, 60, 40)], [...plain, txt('石目のタイル', 220, 245)]); assert.deepEqual(two.map(e => [e.why, e.kind]), [['stack', 'line'], ['stack', 'area']]); assert.equal(legendQty(two[1]).area, 6); assert.equal(two[1].item, null); }
assert.equal(run([sw, box(G, 200, 240, 15, 10), bar], [...note, txt('緑部分：床を上げる所', 220, 245)]).length, 0);
/* 斜めの帯も長さで数える */
{ const p = [[20, 100], [48.284, 128.284], [46.87, 129.698], [18.586, 101.414]].map(q => q.map(v => v * MM)), X = p.map(q => q[0]), Y = p.map(q => q[1]), b = [Math.min(...X), Math.min(...Y), Math.max(...X), Math.max(...Y)]; assert.equal(legendQty(run([sw, { c: G, b, v: b, pts: p }], note)[0]).len, 2); }
/* 説明の字 */
for (const [t, w] of [['FL0-2400mmまで', [0, 2400]], ['FL+300〜FL+1,200 補強', [300, 1200]], ['H=2100まで下地', [0, 2100]], ['高さ900', [0, 900]], ['FL+1800まで', [0, 1800]], ['合板 910-1820', null], ['W1200×H900', null], ['下地を見込む', null], ['TEL 03-1234-5678', null]]) assert.deepEqual(heightOf(t), w, t);
assert.equal(backingOf('構造用合板 t9 下地').id, 'b-ply9'); assert.equal(backingOf('合板t=12').ask.length, 0); assert.equal(backingOf('ラワンベニヤ').id, 'b-lauan'); assert.equal(backingOf('コンパネ下地を撤去'), null); assert.equal(backingOf('手すり取付の所'), null); assert.match(backingOf('コンパネ 15mm').ask[0], /15mm/);
assert.equal(saidColor('青色部分は既存'), '青'); assert.equal(saidColor('緑箇所'), '緑'); assert.equal(saidColor('緑地に面する壁'), ''); assert.equal(colorWord('#ffff00'), '黄'); assert.equal(colorWord('#777777'), '灰'); assert.ok(sameWord('青', '#00bbff')); assert.ok(!sameWord('赤', '#30b830'));
/* ④確認：入れるまで知らせる。入れた時・同じ材料の行を手で入れた時は言わない */
{ const legend = run([sw, bar], note), P = (use, lines = []) => workChecks({ rooms: [], lines, drawing: { plan: { faces: [], legend }, legendUse: use } }).filter(c => /^legend:/.test(c.key));
  assert.equal(P({})[0].level, 'warn'); assert.equal(P({ [legend[0].id]: { on: true } }).length, 0); assert.equal(P({}, [{ id: 'a', name: 'コンパネ', qty: 1 }]).length, 0); }
console.log('ok legend');
