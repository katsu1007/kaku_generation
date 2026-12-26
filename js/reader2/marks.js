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
  /* 矢印：線の端から後ろへ、同じ長さの短い線が両側に1本ずつ、同じくらい開く */
  const arrow = (i, e) => { const s = segs[i], l = len(s), [x, y] = other(s, 1 - e), o = other(s, e), bx = (o[0] - x) / l, by = (o[1] - y) / l, W = [[], []];
    at(x, y, s[4]).forEach(([j, f]) => { if (j === i) return; const q = segs[j], m = len(q); if (m < 0.04 || m > 0.4 || m > l * 0.8) return; const p = other(q, f), dx = (p[0] - x) / m, dy = (p[1] - y) / m, c = dx * bx + dy * by, z = dx * by - dy * bx; if (c < 0.7 || Math.abs(z) < 0.08) return; W[z > 0 ? 1 : 0].push([j, m, Math.abs(z)]); });
    for (const a of W[0]) for (const b of W[1]) if (Math.abs(a[1] - b[1]) <= 0.03 && Math.abs(a[2] - b[2]) <= 0.12) return [a[0], b[0]]; return null; };
  const near = s => { const w = s[2] - s[0], h = s[3] - s[1], l2 = w * w + h * h; return T.some(t => [0, 0.3].some(d => { const x = t.x + d, k = Math.max(0, Math.min(1, ((x - s[0]) * w + (t.y - s[1]) * h) / l2)); return Math.hypot(s[0] + w * k - x, s[1] + h * k - t.y) <= 0.4; })); };
  const out = new Set();
  segs.forEach((s, i) => { if (out.has(i) || len(s) < 0.15) return;
    [0, 1].forEach(e => { const A = arrow(i, e); if (!A) return; const chain = [i]; let cur = i, f = e;
      for (let k = 0; k < 2; k++) { const p = other(segs[cur], f), n = at(p[0], p[1], s[4]).filter(([j]) => !chain.includes(j) && !A.includes(j) && len(segs[j]) >= 0.15); if (n.length !== 1) break; cur = n[0][0]; f = n[0][1]; chain.push(cur); }
      if (arrow(cur, 1 - f) && !(cur === i && f !== e)) return; if (!near(segs[cur])) return;
      chain.concat(A).forEach(j => out.add(j)); }); });
  return [...out];
}
