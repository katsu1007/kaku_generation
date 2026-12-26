/* 机の島の中の細かい区画を、まわりの部屋にまとめる（かつ「家具をどけて、その下も床として拾えるように」・2026-12-15）。画面に触らない。
 * 事務所のように、まわりの壁で囲まれた大きい区画 W の中に、机の線で囲まれた小さい区画がいくつも入っていると、
 * W は「ほかの区画をいくつも囲む区画（図枠の内側）」と見られて、全部部屋にする時に外れていた（床に入らない）。
 * W の中にある小さい区画（4㎡ 以下・名前なし・便器なし・扉なし・形が全部 W の中）をまとめて、W を1つの部屋にする。
 *   ・W は 20〜600㎡、手で囲んだ区画でない
 *   ・W の中の区画が全部まとめられる物（部屋らしい区画が1つでも中にあれば、図枠の内側かもしれないのでまとめない）
 *   ・まとめる区画の広さの合計は W の2割まで
 * 床：W の輪郭の広さ（家具の下も床）。ただし輪郭の広さが「W＋まとめた区画」より15%以上大きい時は、輪郭の中に別の物があるかもしれないので「W＋まとめた区画」。
 * 元の区画は split に覚える（「分ける」で戻せる）。
 * 返す物：{ faces, open, merged: [{ i, from }], split } */
const pip = (x, y, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
const polyArea = P => { let s = 0; for (let i = 0, j = P.length - 1; i < P.length; j = i++) s += (P[j][0] + P[i][0]) * (P[j][1] - P[i][1]); return Math.abs(s / 2); };
import { polyUnion } from './openmerge.js';
import { liveOpen } from './openkeys.js';
const ctr = f => Number.isFinite(f.cx) ? [f.cx, f.cy] : [f.poly.reduce((t, q) => t + q[0], 0) / f.poly.length, f.poly.reduce((t, q) => t + q[1], 0) / f.poly.length];

export function absorbIslands({ faces = [], open = {}, fixtures = [], maxCell = 4, why = null } = {}) {
  const F = (faces || []).filter(f => f && Number.isInteger(f.i) && f.poly && f.poly.length >= 3 && f.area > 0);
  const wc = (fixtures || []).filter(x => x && x.b && (x.t === 'toilet' || x.t === 'urinal')).map(x => [(x.b[0] + x.b[2]) / 2, (x.b[1] + x.b[3]) / 2]);
  const hasDoor = f => (open[String(f.i)] || []).some(r => r && r.ty === 'd');
  const bbOf = f => { let a = [1e9, 1e9, -1e9, -1e9]; f.poly.forEach(p => { a = [Math.min(a[0], p[0]), Math.min(a[1], p[1]), Math.max(a[2], p[0]), Math.max(a[3], p[1])]; }); return a; };
  const bb = new Map(F.map(f => [f, bbOf(f)]));
  const taken = new Set(), out = [], merged = [], split = {}, op = liveOpen(faces, open);
  let next = Math.max(0, ...F.map(f => f.i)) + 1;
  for (const W of [...F].sort((a, b) => b.area - a.area)) {
    if (taken.has(W) || W.hand || W.area < 20 || W.area > 600) continue;
    const b = bb.get(W);
    const inner = F.filter(o => o !== W && !taken.has(o) && o.area < W.area && (() => { const c = ctr(o); return c[0] >= b[0] && c[0] <= b[2] && c[1] >= b[1] && c[1] <= b[3] && pip(c[0], c[1], W.poly); })());
    if (inner.length < 4) continue;
    const cell = o => o.area <= maxCell && !String(o.name || '').trim() && !o.hand && !hasDoor(o) && !wc.some(c => pip(c[0], c[1], o.poly)) && o.poly.every(p => pip(p[0], p[1], W.poly));
    const abs = inner.filter(cell), rest = inner.filter(o => !abs.includes(o));
    const absA = abs.reduce((s, o) => s + o.area, 0), restA = rest.reduce((s, o) => s + o.area, 0);
    const ok = abs.length && !rest.length && absA <= W.area * 0.2;
    if (why) why.push({ W: W.i, area: W.area, inner: inner.length, abs: abs.length, absA: Math.round(absA * 10) / 10, rest: rest.length, ok });
    if (!ok) continue;
    const pa = polyArea(W.poly), sum = W.area + absA;
    let area = pa > sum && pa <= sum * 1.15 ? pa : sum, poly = W.poly;
    /* W のふちに付いた机の島の区画（W の形の切り欠き）：まわりが W・ほかの切れ端・何も無い所だけで、W か切れ端に3割以上接する物も入れる */
    const edge = [], grp = new Set([W]), isCand = o => !taken.has(o) && o !== W && !inner.includes(o) && cell2(o);
    const cell2 = o => o.area <= maxCell && !String(o.name || '').trim() && !o.hand && !hasDoor(o) && !wc.some(c => pip(c[0], c[1], o.poly));
    const faceAt = (x, y, skip) => { let best = null; for (const g of F) { if (g === skip) continue; const q = bb.get(g); if (x < q[0] || x > q[2] || y < q[1] || y > q[3]) continue; if (pip(x, y, g.poly) && (!best || g.area < best.area)) best = g; } return best; };
    const around = o => { const P = o.poly, hits = []; for (let k = 0; k < P.length; k++) { const a = P[k], c = P[(k + 1) % P.length], L = Math.hypot(c[0] - a[0], c[1] - a[1]); if (L < 0.02) continue;
      let nx = -(c[1] - a[1]) / L, ny = (c[0] - a[0]) / L; const mx = (a[0] + c[0]) / 2, my = (a[1] + c[1]) / 2; if (pip(mx + nx * 0.02, my + ny * 0.02, P)) { nx = -nx; ny = -ny; }
      const n = Math.max(1, Math.round(L / 0.1)); for (let j = 0; j < n; j++) { const t = (j + 0.5) / n; hits.push([faceAt(a[0] + (c[0] - a[0]) * t + nx * 0.15, a[1] + (c[1] - a[1]) * t + ny * 0.15, o), L / n]); } } return hits; };
    const near = F.filter(o => { const q = bb.get(o); return q[2] >= b[0] - 0.5 && q[0] <= b[2] + 0.5 && q[3] >= b[1] - 0.5 && q[1] <= b[3] + 0.5 && isCand(o); });
    const H = new Map(near.map(o => [o, around(o)]));
    for (let pass = 0, grew = true; grew && pass < 20; pass++) { grew = false;
      for (const o of near) { if (grp.has(o)) continue; const h = H.get(o), tot = h.reduce((t, e) => t + e[1], 0);
        let inG = 0, bad = 0; h.forEach(([g, w]) => { if (!g) return; if (grp.has(g)) inG += w; else if (!near.includes(g)) bad += w; });
        if (bad > 0.05 * tot || inG < 0.3 * tot) continue; grp.add(o); edge.push(o); grew = true; } }
    if (edge.length) { const U = polyUnion([W.poly, ...edge.map(o => o.poly)], 0.15); if (U && U.length >= 3) { poly = U; area += edge.reduce((t, o) => t + o.area, 0); abs.push(...edge); } }
    const i = next++, mem = [W, ...abs], keepOpen = {};
    mem.forEach(f => { taken.add(f); const k = String(f.i); if (op[k]) keepOpen[k] = op[k]; });
    abs.forEach(f => { delete op[String(f.i)]; });
    if (op[String(W.i)]) { op[String(i)] = op[String(W.i)]; delete op[String(W.i)]; }
    let peri = 0; for (let a = 0, c = poly.length - 1; a < poly.length; c = a++) peri += Math.hypot(poly[a][0] - poly[c][0], poly[a][1] - poly[c][1]);
    const cc = ctr({ poly });
    const nf = { ...W, i, poly, cx: Math.round(cc[0] * 1000) / 1000, cy: Math.round(cc[1] * 1000) / 1000, peri: Math.round(peri * 1000) / 1000, area: Math.round(area * 100) / 100, merged: mem.map(f => f.i), islands: abs.length };
    out.push(nf); merged.push({ i, from: mem.map(f => f.i) }); split[i] = { faces: mem, open: keepOpen };
  }
  if (!merged.length) return { faces, open, merged: [], split: {} };
  return { faces: (faces || []).filter(f => !taken.has(f)).concat(out), open: op, merged, split };
}
