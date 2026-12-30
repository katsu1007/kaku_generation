/* 天井の照明・配線・コンセントの丸、注記の引き出し線：壁でも床の区切りでもない線を、区画を探す前に外す（KAKU の新しい読み取りから移した・2026-12-27）。画面に触らない。
 * 小さい事務所の図面で、天井の蛍光灯と配線の線で部屋が2つに割れていた。レイヤーの名前は見ない（形だけで見分ける）。 */
/* 天井の照明の記号と配線：床の区切りではないので区画探しから外す。レイヤーの名前は見ない。戻りは線の番号
 *   照明：縦横の細長い四角（幅 8〜40cm・長さ 0.5〜1.4m・3倍以上の長さ）で、真ん中に、幅の半分〜1.2倍の丸がある物
 *   記号の丸：直径 25cm までで、中に線が2本以上ある丸（コンセント・誘導灯・スイッチ）
 *   丸×を囲む正方形（換気扇・点検口など。50cm まで）
 *   配線：照明のふちから外へ出る線。角で1本ずつつながって、別の照明・小さい丸（スイッチ。直径 25cm まで）・何も無い所で終わる時だけ（壁などの線に突き当たる物は外さない）
 * segs：[[x1, y1, x2, y2], …]（m） */
export function lampMarks(segs) {
  const T = 0.015, out = new Set(), key = (a, b) => a + ',' + b, g = new Map(), len = s => Math.hypot(s[2] - s[0], s[3] - s[1]);
  const put = (x, y, i) => { const k = key(Math.floor(x / 0.05), Math.floor(y / 0.05)); if (!g.has(k)) g.set(k, []); g.get(k).push([x, y, i]); };
  segs.forEach((s, i) => { put(s[0], s[1], i); put(s[2], s[3], i); });
  const at = (x, y, not, T1 = T) => { const r = new Set(), a = Math.floor(x / 0.05), b = Math.floor(y / 0.05); for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) (g.get(key(a + u, b + v)) || []).forEach(q => { if (q[2] !== not && Math.hypot(q[0] - x, q[1] - y) <= T1) r.add(q[2]); }); return [...r]; };
  /* 丸：短い線が8本以上、輪になってつながり、どの端も真ん中から同じ遠さ */
  const seen = new Set(), rings = [];
  segs.forEach((s, i) => {
    if (seen.has(i) || len(s) > 0.2 || len(s) < 1e-4) return;
    const st = [i], L = []; seen.add(i);
    while (st.length && L.length <= 200) { const k = st.pop(), a = segs[k]; L.push(k); [[a[0], a[1]], [a[2], a[3]]].forEach(p => at(p[0], p[1], k, 0.004).forEach(j => { if (!seen.has(j) && len(segs[j]) <= 0.2) { seen.add(j); st.push(j); } })); }
    if (L.length < 8 || L.length > 200) return;
    let a = 1e9, b = 1e9, c = -1e9, d = -1e9; L.forEach(k => { const q = segs[k]; a = Math.min(a, q[0], q[2]); c = Math.max(c, q[0], q[2]); b = Math.min(b, q[1], q[3]); d = Math.max(d, q[1], q[3]); });
    const x = (a + c) / 2, y = (b + d) / 2, r = (c - a + d - b) / 4; if (r < 0.02 || r > 0.25 || Math.abs((c - a) - (d - b)) > 0.1 * r + 0.004) return;
    const on = L.filter(k => { const q = segs[k]; return Math.abs(Math.hypot(q[0] - x, q[1] - y) - r) < 0.08 * r + 0.003 && Math.abs(Math.hypot(q[2] - x, q[3] - y) - r) < 0.08 * r + 0.003; });
    if (on.length >= 8) rings.push({ x, y, r, L });
  });
  if (!rings.length) return [];
  /* コンセント・誘導灯・スイッチなどの丸：直径 25cm までで、中に線が2本以上ある物 */
  rings.forEach(o => { if (o.r > 0.22 || o.r < 0.04) return; const inn = new Set(), a0 = Math.floor((o.x - o.r) / 0.05), a1 = Math.floor((o.x + o.r) / 0.05), b0 = Math.floor((o.y - o.r) / 0.05), b1 = Math.floor((o.y + o.r) / 0.05), own = new Set(o.L.filter(k => { const q = segs[k]; return len(q) < o.r * 0.5; }));
    for (let a = a0; a <= a1; a++) for (let b = b0; b <= b1; b++) (g.get(key(a, b)) || []).forEach(q => { const s = segs[q[2]]; if (!own.has(q[2]) && len(s) >= o.r * 0.6 && [[s[0], s[1]], [s[2], s[3]]].every(p => Math.hypot(p[0] - o.x, p[1] - o.y) <= o.r + 0.004)) inn.add(q[2]); });
    if (inn.size >= 2) o.x2 = true; if (inn.size >= 2 && o.r <= 0.125) { o.L.forEach(k => out.add(k)); inn.forEach(k => out.add(k)); } });
  /* 照明：丸の両わきの長い線2本と、その端をつなぐ短い線2本 */
  const lamps = [], near = (a, b) => Math.abs(a - b) <= T;
  const box = segs.map((s, i) => ({ i, x0: Math.min(s[0], s[2]), x1: Math.max(s[0], s[2]), y0: Math.min(s[1], s[3]), y1: Math.max(s[1], s[3]) })), cell = new Map();
  box.forEach(b => { const w = b.x1 - b.x0, h = b.y1 - b.y0; if (Math.max(w, h) > 1.42 || Math.max(w, h) < 0.07 || Math.min(w, h) > 0.005) return; const k = key(Math.floor((b.x0 + b.x1) / 2), Math.floor((b.y0 + b.y1) / 2)); if (!cell.has(k)) cell.set(k, []); cell.get(k).push(b); });
  rings.forEach(o => {
    const C = []; for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) C.push(...(cell.get(key(Math.floor(o.x) + u, Math.floor(o.y) + v)) || []));
    for (const hor of [true, false]) {
      const A = hor ? ['x0', 'x1', 'y0', 'y1'] : ['y0', 'y1', 'x0', 'x1'], p = hor ? o.x : o.y, q = hor ? o.y : o.x;
      const S = C.filter(b => { const l = b[A[1]] - b[A[0]]; return l >= 0.5 && l <= 1.42 && b[A[3]] - b[A[2]] <= 0.005 && Math.abs((b[A[0]] + b[A[1]]) / 2 - p) <= 0.03 && Math.abs(b[A[2]] - q) >= 0.04 && Math.abs(b[A[2]] - q) <= 0.2; });
      for (const a of S) for (const b of S) {
        const w = b[A[2]] - a[A[2]], l = a[A[1]] - a[A[0]]; if (w < 0.08 || w > 0.4 || l < 3 * w || Math.abs((a[A[2]] + b[A[2]]) / 2 - q) > 0.03 || 2 * o.r < w / 2 || 2 * o.r > w * 1.2 || !near(a[A[0]], b[A[0]]) || !near(a[A[1]], b[A[1]])) continue;
        const end = v => C.filter(z => z[A[1]] - z[A[0]] <= 0.005 && near(z[A[0]], v) && near(z[A[2]], a[A[2]]) && near(z[A[3]], b[A[2]])); const e0 = end(a[A[0]]), e1 = end(a[A[1]]); if (!e0.length || !e1.length) continue;
        lamps.push({ x0: Math.min(a.x0, b.x0), x1: Math.max(a.x1, b.x1), y0: Math.min(a.y0, b.y0), y1: Math.max(a.y1, b.y1) }); [a, b, ...e0, ...e1].forEach(z => out.add(z.i)); o.L.forEach(k => out.add(k));
      }
    }
  });
  /* 換気扇・点検口・スピーカーなど：中に×（線2本以上）のある丸を、ひと回り大きい正方形（直径の 1〜1.8倍・50cm まで。4辺だけで、ほかの線とつながらない）で囲んだ記号の、正方形の線（2026-12-27） */
  rings.forEach(o => { if (!o.x2) return; const C = []; for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) C.push(...(cell.get(key(Math.floor(o.x) + u, Math.floor(o.y) + v)) || []));
    const side = (A, p, q) => C.filter(b => { const l = b[A[1]] - b[A[0]], e = Math.abs(b[A[2]] - q); return b[A[3]] - b[A[2]] <= 0.005 && l >= 2 * o.r && l <= Math.min(0.5, 3.6 * o.r) && Math.abs((b[A[0]] + b[A[1]]) / 2 - p) <= 0.02 && Math.abs(e - l / 2) <= 0.02; });
    const H = side(['x0', 'x1', 'y0', 'y1'], o.x, o.y), V = side(['y0', 'y1', 'x0', 'x1'], o.y, o.x), lo = H.filter(b => b.y0 < o.y), hi = H.filter(b => b.y0 > o.y), le = V.filter(b => b.x0 < o.x), ri = V.filter(b => b.x0 > o.x);
    for (const a of lo) { const l = a.x1 - a.x0, fit = L => L.filter(b => Math.abs(Math.max(b.x1 - b.x0, b.y1 - b.y0) - l) <= 0.01), h = fit(hi), e = fit(le), r = fit(ri); if (!h.length || !e.length || !r.length) continue;
      const Q = [a, ...h, ...e, ...r], ids = new Set(Q.map(b => b.i)); if ([[a.x0, a.y0], [a.x1, a.y0], [a.x0, h[0].y0], [a.x1, h[0].y0]].some(p => at(p[0], p[1], -1).some(j => !ids.has(j)))) continue; ids.forEach(k => out.add(k)); } });
  if (!lamps.length) return [...out];
  /* 配線 */
  const E = 0.02, onLamp = (x, y) => lamps.some(m => x >= m.x0 - E && x <= m.x1 + E && y >= m.y0 - E && y <= m.y1 + E && !(x > m.x0 + E && x < m.x1 - E && y > m.y0 + E && y < m.y1 - E));
  const inLamp = (x, y) => lamps.some(m => x > m.x0 + E && x < m.x1 - E && y > m.y0 + E && y < m.y1 - E), onRing = (x, y) => rings.some(o => o.r <= 0.125 && Math.hypot(o.x - x, o.y - y) <= o.r + E);
  const crosses = (x, y, not) => box.some(b => !not.has(b.i) && !out.has(b.i) && x >= b.x0 - E && x <= b.x1 + E && y >= b.y0 - E && y <= b.y1 + E && (() => { const s = segs[b.i], l = len(s); return l > 0 && Math.abs((s[2] - s[0]) * (y - s[1]) - (s[3] - s[1]) * (x - s[0])) / l <= E; })());
  segs.forEach((s, i) => {
    if (out.has(i) || len(s) < 0.1) return;
    for (const [a, b] of [[[s[0], s[1]], [s[2], s[3]]], [[s[2], s[3]], [s[0], s[1]]]]) {
      if (!onLamp(...a) || inLamp((a[0] * 9 + b[0]) / 10, (a[1] * 9 + b[1]) / 10)) continue;
      const path = new Set([i]); let k = i, e = b, ok = false;
      for (let n = 0; n < 12; n++) {
        if (onLamp(...e) || onRing(...e)) { ok = true; break; }
        const nx = at(e[0], e[1], k).filter(j => !path.has(j)); if (!nx.length) { ok = !crosses(e[0], e[1], path); break; } if (nx.length > 1) break;
        k = nx[0]; path.add(k); const t = segs[k]; e = Math.hypot(t[0] - e[0], t[1] - e[1]) <= T ? [t[2], t[3]] : [t[0], t[1]];
      }
      if (ok) { path.forEach(j => out.add(j)); return; }
    }
  });
  return [...out];
}

/* 注記の引き出し線：矢印で終わり、反対の端の線のそばに字がある線（「トイレブース取替」など）。部屋の区切りではないので外す（床を四角く囲んで、1つの部屋に見えることがある）。
 * 両端が矢印の線（寸法線）と、数字だけの字は使わない。つながりは同じまとまり（レイヤー・色・線種）の線だけ、3本まで。戻り：線の番号（矢印も含む） */
export function leaderLines(segs, texts) {
  const T = texts.filter(t => /[ぁ-んァ-ヶｦ-ﾟ一-龠]/.test(String(t.t))); if (!T.length) return [];
  const E = new Map(), K = (x, y) => Math.round(x * 50) + ',' + Math.round(y * 50), len = s => Math.hypot(s[2] - s[0], s[3] - s[1]);
  segs.forEach((s, i) => { [[s[0], s[1], 0], [s[2], s[3], 1]].forEach(([x, y, e]) => { const k = K(x, y); if (!E.has(k)) E.set(k, []); E.get(k).push([i, e, x, y]); }); });
  const at = (x, y, g) => { const o = [], a = Math.round(x * 50), b = Math.round(y * 50); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) (E.get((a + i) + ',' + (b + j)) || []).forEach(q => { if (segs[q[0]][4] === g && Math.hypot(q[2] - x, q[3] - y) <= 0.01) o.push(q); }); return o; };
  const other = (s, e) => e ? [s[0], s[1]] : [s[2], s[3]];
  /* 四角の対角線（壁の下地・柱の×印）は矢印ではない：矢じりに見えた短い線の先が、軸の反対の端と、短い線1本でつながっている。
   * これを矢印と見ると、×印の角からつながる壁の線まで、引き出し線として外してしまう（ホテルAのPDF・2026-12-30） */
  const pts = (x, y) => { const o = [], a = Math.round(x * 50), b = Math.round(y * 50); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) (E.get((a + i) + ',' + (b + j)) || []).forEach(q => { if (Math.hypot(q[2] - x, q[3] - y) <= 0.01) o.push(q); }); return o; };
  const boxed = (s, e, W, x, y) => { const o = other(s, e); return W.some(j => { const q = segs[j], p = Math.hypot(q[0] - x, q[1] - y) <= Math.hypot(q[2] - x, q[3] - y) ? [q[2], q[3]] : [q[0], q[1]];
    return pts(p[0], p[1]).some(([k, f]) => { if (k === j) return false; const r = other(segs[k], f); return Math.hypot(r[0] - o[0], r[1] - o[1]) <= 0.015; }); }); };
  /* 矢印：線の端から後ろへ、同じ長さの短い線が両側に1本ずつ、同じくらい開く */
  const arrow = (i, e) => { const s = segs[i], l = len(s), [x, y] = other(s, 1 - e), o = other(s, e), bx = (o[0] - x) / l, by = (o[1] - y) / l, W = [[], []];
    at(x, y, s[4]).forEach(([j, f]) => { if (j === i) return; const q = segs[j], m = len(q); if (m < 0.04 || m > 0.4 || m > l * 0.8) return; const p = other(q, f), dx = (p[0] - x) / m, dy = (p[1] - y) / m, c = dx * bx + dy * by, z = dx * by - dy * bx; if (c < 0.7 || Math.abs(z) < 0.08) return; W[z > 0 ? 1 : 0].push([j, m, Math.abs(z)]); });
    for (const a of W[0]) for (const b of W[1]) if (Math.abs(a[1] - b[1]) <= 0.03 && Math.abs(a[2] - b[2]) <= 0.12 && !boxed(s, e, [a[0], b[0]], x, y)) return [a[0], b[0]]; return null; };
  const near = s => { const w = s[2] - s[0], h = s[3] - s[1], l2 = w * w + h * h; return T.some(t => [0, 0.3].some(d => { const x = t.x + d, k = Math.max(0, Math.min(1, ((x - s[0]) * w + (t.y - s[1]) * h) / l2)); return Math.hypot(s[0] + w * k - x, s[1] + h * k - t.y) <= 0.4; })); };
  const out = new Set();
  segs.forEach((s, i) => { if (out.has(i) || len(s) < 0.15) return;
    [0, 1].forEach(e => { const A = arrow(i, e); if (!A) return; const chain = [i]; let cur = i, f = e;
      for (let k = 0; k < 2; k++) { const p = other(segs[cur], f), n = at(p[0], p[1], s[4]).filter(([j]) => !chain.includes(j) && !A.includes(j) && len(segs[j]) >= 0.15); if (n.length !== 1) break; cur = n[0][0]; f = n[0][1]; chain.push(cur); }
      if (arrow(cur, 1 - f) && !(cur === i && f !== e)) return; if (!near(segs[cur])) return;
      chain.concat(A).forEach(j => out.add(j)); }); });
  return [...out];
}

/* 床タイルの目地（正方形の格子）：床の模様で、部屋の区切りではないので外す（ホテルのテラスが60cmのマスごとに切れて、床がほとんど抜けていた・2026-12-29）。
 *   ・たての線とよこの線が、どちらも同じ間かく（25〜65cm・差 1cm まで）で並び、片方が 4本以上・もう片方が 3本以上で、たがいに交わる
 *   ・1本線だけ（2.5〜20cm 横に、半分以上並んで走る線がある物は、壁・枠なので数えない）
 *   ・格子は、たて・よことも 1.2m 以上
 *   ・ほかの目地がその線を突き抜けて、両側へ続いている（1本線で描いた壁が格子の端に重なっていても、外さない）
 * そういう格子が1つある図面では、同じ間かくの小さい格子（2本と2本以上）も目地と見る。
 * 便所のブース（80cm〜）・通り芯・寸法線は、間かくや本数で当てはまらない。戻り：線の番号 */
export function tileLines(segs, use = null) {   // use(線)：区画探しに使っている線か（使っていないまとまりの線は、横に並んでいても壁と見ない）
  const P0 = 0.25, P1 = 0.65, fam = u => {   // u：線の向き（0＝よこ、1＝たて）。同じ直線の上の切れ端は、1.3m までの切れ目（家具の所）をつないで1本に見る
    const v = 1 - u, M = new Map();
    segs.forEach((s, i) => { if (!s || (use && !use(s)) || Math.abs(s[v] - s[v + 2]) > 0.004) return; const a = Math.min(s[u], s[u + 2]), b = Math.max(s[u], s[u + 2]); if (b - a < 0.25) return; const c = (s[v] + s[v + 2]) / 2, k = Math.round(c * 200); if (!M.has(k)) M.set(k, []); M.get(k).push([a, b, c, i]); });
    const A = [], Q = []; for (const L of M.values()) { L.sort((p, q) => p[0] - q[0]); let g = null; for (const q of L) { A.push(q); if (g && q[0] - g.b <= 1.3) { g.b = Math.max(g.b, q[1]); g.ids.push(q[3]); } else Q.push(g = { a: q[0], b: q[1], c: q[2], ids: [q[3]] }); } }
    const by = (p, q) => p - q; A.sort((p, q) => by(p[2], q[2])); const C = A.map(q => q[2]), lo = x => { let i = 0, j = C.length; while (i < j) { const m = (i + j) >> 1; if (C[m] < x) i = m + 1; else j = m; } return i; };
    const single = (g, m) => { for (const [x0, x1] of [[g.c - 0.2, g.c - 0.025], [g.c + 0.025, g.c + 0.2]]) { const R = []; for (let i = lo(x0); i < C.length && C[i] <= x1; i++) if (A[i][1] > g.a && A[i][0] < g.b) R.push(A[i]); let at = g.a, s = 0; R.sort((p, q) => p[0] - q[0]).forEach(q => { const p = Math.max(at, q[0]), r = Math.min(g.b, q[1]); if (r > p) { s += r - p; at = r; } }); if (s >= (g.b - g.a) * m) return false; } return true; };
    const all = Q.filter(g => g.b - g.a >= 0.5 && single(g, 0.8)).sort((p, q) => p.c - q.c); all.forEach(g => { g.one = single(g, 0.5); }); return all; };
  const over = (p, q) => Math.min(p.b, q.b) - Math.max(p.a, q.a);
  const chains = (L, n0) => { const R = [];   // 同じ間かくで並ぶ線の組
    for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length && L[j].c - L[i].c <= P1; j++) { const d = L[j].c - L[i].c; if (d < P0 || over(L[i], L[j]) < d) continue;
      const step = (g, sg) => { let best = null; for (let k = L.indexOf(g) + sg; k >= 0 && k < L.length; k += sg) { const e = Math.abs(L[k].c - g.c); if (e > d + 0.008) break; if (e >= d - 0.008 && over(L[k], g) >= d && (!best || Math.abs(e - d) < Math.abs(Math.abs(best.c - g.c) - d))) best = L[k]; } return best; };
      if (step(L[i], -1)) continue; const G = [L[i], L[j]]; for (let g = step(L[j], 1); g; g = step(g, 1)) G.push(g); if (G.length >= n0) R.push({ G, p: (G[G.length - 1].c - G[0].c) / (G.length - 1) }); }
    return R; };
  const V0 = fam(1), H0 = fam(0), V = V0.filter(g => g.one), H = H0.filter(g => g.one); if (V.length < 2 || H.length < 2 || V.length > 6000 || H.length > 6000) return [];
  const cv = chains(V, 2), ch = chains(H, 2), out = new Set(), strong = [];
  const grid = (x, y) => { if (Math.abs(x.p - y.p) > 0.01) return null; const p = (x.p + y.p) / 2, reach = (g, o) => o.G.filter(q => q.c > g.a - 0.05 && q.c < g.b + 0.05 && g.c > q.a - 0.05 && g.c < q.b + 0.05).length;
    const X = x.G.filter(g => reach(g, y) >= 2), Y = y.G.filter(g => reach(g, x) >= 2); return X.length >= 2 && Y.length >= 2 ? { p, X, Y } : null; };
  /* 格子の続き：同じ間かくの位置にある1本線を、両側へ2つ先まで足す。横に別の線が 5〜8割並んで走る物（目地のそばに長いすの線がある所）は、両どなりの目地がある時だけ */
  const grow = (L, all, o, p) => { const R = new Map(), c0 = L[0].c, n = Math.round((L[L.length - 1].c - c0) / p), hits = k => all.filter(q => Math.abs(q.c - (c0 + k * p)) <= 0.012 && o.filter(r => r.c > q.a - 0.05 && r.c < q.b + 0.05).length >= 1); for (let k = -2; k <= n + 2; k++) hits(k).filter(q => q.one).forEach(q => R.set(q, k));
    const K = new Set(R.values()); for (let k = -1; k <= n + 1; k++) if (K.has(k - 1) && K.has(k + 1)) hits(k).forEach(q => R.set(q, k)); return [...R.keys()].sort((a, b) => a.c - b.c); };
  const mostly = (a, b, lo, hi) => Math.min(Math.max(a, b), hi) - Math.max(Math.min(a, b), lo) >= Math.abs(b - a) * 0.8;
  /* 目地どうしは十字に交わって、向こう側へ続く。目地がそこで止まる線は、部屋の壁（1本線で描いた壁）かタイルを貼る所の端なので外さない */
  const passed = (L, o, w) => L.filter(q => { let n = 0, t = 0; o.forEach(r => { if (q.c < r.a - 0.05 || q.c > r.b + 0.05 || r.c < q.a - 0.05 || r.c > q.b + 0.05) return; t++; if (r.ids.some(i => Math.min(segs[i][w], segs[i][w + 2]) < q.c - 0.05 && Math.max(segs[i][w], segs[i][w + 2]) > q.c + 0.05)) n++; }); return n > 0 && n >= t * 0.6; });
  const take = g => { const X0 = grow(g.X, V0, g.Y, g.p), Y0 = grow(g.Y, H0, X0, g.p), X = passed(X0, Y0, 0), Y = passed(Y0, X0, 1); if (!X.length || !Y.length) return; const m = g.p * 2 + 0.1, x0 = X[0].c - m, x1 = X[X.length - 1].c + m, y0 = Y[0].c - m, y1 = Y[Y.length - 1].c + m;   // 格子のまわりだけ（同じ直線の先にある別の線は外さない）
    X.forEach(q => q.ids.forEach(i => { const s = segs[i]; if (mostly(s[1], s[3], y0, y1)) out.add(i); })); Y.forEach(q => q.ids.forEach(i => { const s = segs[i]; if (mostly(s[0], s[2], x0, x1)) out.add(i); })); };
  const W = L => L[L.length - 1].c - L[0].c;
  for (const x of cv) if (x.G.length >= 3) for (const y of ch) { if (y.G.length < 3 || x.G.length + y.G.length < 7) continue; const g = grid(x, y); if (g && g.X.length >= 3 && g.Y.length >= 3 && g.X.length + g.Y.length >= 7 && W(g.X) >= 1.2 - 0.05 && W(g.Y) >= 1.2 - 0.05) { strong.push(g.p); take(g); } }
  if (strong.length) for (const x of cv) for (const y of ch) { const g = grid(x, y); if (g && strong.some(p => Math.abs(p - g.p) <= 0.005)) take(g); }
  return [...out];
}
