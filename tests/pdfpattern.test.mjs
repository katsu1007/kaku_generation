/* PDF の床の模様（木目・石目・タイル目地）だけを見分け、壁・階段・点線・棚を残す（js/pdfpattern.js） */
import assert from 'node:assert/strict';
import { patternLines } from '../js/pdfpattern.js';
const W = 'PDF_C7_W3', T = 'PDF_C9_W1', box = (x0, y0, x1, y1, ly) => [[x0, y0, x1, y0, ly], [x1, y0, x1, y1, ly], [x1, y1, x0, y1, ly], [x0, y1, x0, y0, ly]];
let sd = 7; const rnd = () => (sd = sd * 16807 % 2147483647) / 2147483647;
const wood = (x0, y0, x1, y1, ly) => { const o = []; for (let y = y0 + 0.05; y < y1 - 0.03; y += 0.07 + rnd() * 0.06) for (let x = x0 - rnd(); x < x1;) { const e = x + 0.3 + rnd() * 1.8, a = Math.max(x, x0), b = Math.min(e, x1); if (b - a > 0.02) o.push([a, y, b, y, ly]); x = e + 0.05 + rnd() * 0.2; } return o; };
const stone = (x0, y0, x1, y1, n, ly) => Array.from({ length: n }, () => { const x = x0 + 0.05 + rnd() * (x1 - x0 - 0.1), y = y0 + 0.05 + rnd() * (y1 - y0 - 0.1), t = rnd() * 6.3; return [x, y, x + Math.cos(t) * 0.03, y + Math.sin(t) * 0.03, ly]; });
const tile = (x0, y0, x1, y1, p, ly) => { const o = []; for (let x = x0 + p * 0.4; x < x1; x += p) o.push([x, y0, x, y1, ly]); for (let y = y0 + p * 0.7; y < y1; y += p) o.push([x0, y, x1, y, ly]); return o; };
const run = (keep, pat) => { const S = [...keep, ...pat], r = patternLines(S, 1); return { lost: keep.filter((_, i) => r.has(i)).length, left: pat.filter((_, i) => !r.has(keep.length + i)).length, n: pat.length }; };
/* 部屋3つ（木目・石目・タイル）。模様が薄い線の時も、壁と同じ線の時も、壁は1本も消さず、模様はほぼ全部外す */
const walls = [...box(0, 0, 6, 5, W), ...box(6.12, 0, 11, 5, W), ...box(11.12, 0, 15, 5, W), ...box(-0.12, -0.12, 15.12, 5.12, W)];
for (const ly of [T, W]) { sd = 7; const r = run(walls, [...wood(0, 0, 6, 5, ly), ...stone(6.12, 0, 11, 5, 900, ly), ...tile(11.12, 0, 15, 5, 0.3, ly)]); assert.equal(r.lost, 0, ly); assert.ok(r.left <= r.n * 0.03, `${ly} 残り ${r.left}/${r.n}`); }
/* 階段の踏み板（両端が壁に付く・同じ間隔）は模様ではない */
const stair = [...box(0, 0, 1.2, 4, W), ...Array.from({ length: 13 }, (_, i) => [0, 0.27 * (i + 1), 1.2, 0.27 * (i + 1), W])]; assert.equal(patternLines(stair, 1).size, 0);
/* 1本ずつの短い線に分かれた点線は模様ではない */
const dash = []; for (const y of [0, 0.4, 0.8, 1.2]) for (let x = 0; x < 6; x += 0.14) dash.push([x, y, x + 0.09, y, W]); assert.equal(patternLines(dash, 1).size, 0);
/* 棚・机の並び（少ない本数の格子）は模様ではない */
const shelf = [...box(0, 0, 3.6, 0.9, W), [0, 0.45, 3.6, 0.45, W], ...Array.from({ length: 7 }, (_, i) => [0.45 * (i + 1), 0, 0.45 * (i + 1), 0.9, W])]; assert.equal(patternLines(shelf, 1).size, 0);
/* 縮尺（紙の1単位＝実寸の何 m）が分からない時は何もしない */
assert.equal(patternLines(walls, 0).size, 0); assert.equal(patternLines([], 1).size, 0);
/* 壁も目地も同じペンの図面で、目地を壁ぎわから割り付けると、壁の線も目地と同じ間隔の所に来る。壁の線は目地にしない（docs/synthetic_same_color.pdf で、2部屋が1部屋になっていた）。
 * 2部屋（右だけ目地）で、目地の間隔・壁の厚み・目地が壁に届くか を変えて見る */
for (const p of [0.1, 0.3, 0.45, 1]) for (const w of [0.08, 0.12, 0.2, 0.3]) for (const gap of [0, 0.02]) for (const [W, H] of [[3.6, 2.7], [7.2, 5.4]]) {
  const S = [], a = (x0, y0, x1, y1, ly = 'P') => S.push([x0, y0, x1, y1, ly, 0]), x0 = 3 + w, X = x0 + W;
  a(-w, -w, X + w, -w); a(X + w, -w, X + w, H + w); a(X + w, H + w, -w, H + w); a(-w, H + w, -w, -w); a(0, 0, X, 0); a(X, 0, X, H); a(X, H, 0, H); a(0, H, 0, 0); a(3, 0, 3, H); a(x0, 0, x0, H);
  const walls = S.length; for (let x = x0 + p; x < X - 0.01; x += p) a(x, gap, x, H - gap); for (let y = p; y < H - 0.01; y += p) a(x0 + gap, y, X - gap, y);
  if (S.length - walls < 9) continue; const R = patternLines(S, 1), at = `目地 ${p}・壁 ${w}・すき間 ${gap}・幅 ${W}`;
  assert.deepEqual([...R].filter(i => i < walls), [], `壁の線が目地になっている（${at}）`); assert.equal(R.size, S.length - walls, `目地が残っている（${at}）`);
}
/* 壁が別のペンで重ねて描いてある時は、目地のペンのふちの線はタイルの外枠なので、今まで通り目地 */
{ const S = [], a = (x0, y0, x1, y1, ly) => S.push([x0, y0, x1, y1, ly, 0]); for (let v = 0; v <= 3.001; v += 0.6) { a(v, 0.02, v, 2.98, '目地'); a(0.02, v, 2.98, v, '目地'); } const n = S.length;
  a(-0.01, -0.01, 3.01, -0.01, '壁'); a(3.01, -0.01, 3.01, 3.01, '壁'); a(3.01, 3.01, -0.01, 3.01, '壁'); a(-0.01, 3.01, -0.01, -0.01, '壁'); a(3.2, 0, 3.2, 3, '目地');
  const R = patternLines(S, 1); assert.equal([...R].filter(i => i < n).length, n); }

console.log('ok pdfpattern');
