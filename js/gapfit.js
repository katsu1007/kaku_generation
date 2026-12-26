/* 「扉の無い開口」の両端を、壁の線の切れ目に合わせる（kaku_generation・2026-12-27）。画面に触らない。
 *
 * 読み取りは、区画の形のふちで線の無い所を開口にする。区画の形が斜めに切れていると、開口も斜めになり、幅が短く（長く）出る
 * （工場の図面：受付と事務室の間の 1.45m の通り抜けが、片側 0.62m・もう片側 1.07m になっていた）。
 * 仕上がった区画の辺のうち、開口とほぼ平行（15度まで）で 35cm 以内の辺を選び、その辺の上で、壁の線（辺と平行で、内側 4cm〜外側 12cm の線）が
 * 無い所のうち、開口の真ん中を含む所を、開口の幅にする。
 * 直さない物：枠の小口から決めた開口（jamb）・工事対象外の切り口（cut）・ガラスの自動ドア（glass）、合う辺が無い物、
 * 切れ目が元の幅の 2.5倍より広い物、差が 3cm までの物。幅は広げるだけで、縮めない */
const D2 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), q3 = v => Math.round(v * 1000) / 1000;
const pip = (x, y, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };

export function fitGaps({ open = {}, faces = [], segs = [] } = {}) {
  const M = new Map((faces || []).filter(f => f && f.poly && f.poly.length >= 3 && !f.hand).map(f => [String(f.i), f])), out = {}, done = [];
  const S = (segs || []).filter(s => s && Math.hypot(s[2] - s[0], s[3] - s[1]) >= 0.05);
  Object.entries(open || {}).forEach(([k, rs]) => { const f = M.get(k); if (!f) { out[k] = rs; return; }
    out[k] = (rs || []).map(r => { if (!r || r.ty !== 'g' || !r.a || !r.b || r.src || r.cut || r.glass) return r;
      const L = D2(r.a, r.b), m = [(r.a[0] + r.b[0]) / 2, (r.a[1] + r.b[1]) / 2]; if (!(L > 0.2)) return r; const u0 = [(r.b[0] - r.a[0]) / L, (r.b[1] - r.a[1]) / L];
      let E = null; f.poly.forEach((a, i) => { const b = f.poly[(i + 1) % f.poly.length], l = D2(a, b); if (l < 0.3) return; const u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], sn = Math.abs(u[0] * u0[1] - u[1] * u0[0]); if (sn > 0.26) return;
        const t = (m[0] - a[0]) * u[0] + (m[1] - a[1]) * u[1], o = Math.abs((m[0] - a[0]) * -u[1] + (m[1] - a[1]) * u[0]); if (o > 0.35 || t < 0 || t > l) return; if (!E || o < E.o) E = { a, u, l, o, t }; });
      if (!E) return r; let v = [-E.u[1], E.u[0]]; if (pip(E.a[0] + E.u[0] * E.t + v[0] * 0.03, E.a[1] + E.u[1] * E.t + v[1] * 0.03, f.poly)) v = [-v[0], -v[1]];   // v：区画の外向き
      const iv = []; for (const s of S) { const l = Math.hypot(s[2] - s[0], s[3] - s[1]), t1 = (s[0] - E.a[0]) * E.u[0] + (s[1] - E.a[1]) * E.u[1], t2 = (s[2] - E.a[0]) * E.u[0] + (s[3] - E.a[1]) * E.u[1], o1 = (s[0] - E.a[0]) * v[0] + (s[1] - E.a[1]) * v[1], o2 = (s[2] - E.a[0]) * v[0] + (s[3] - E.a[1]) * v[1];
        if (Math.abs(o1 - o2) > l * (l >= 0.3 ? 0.12 : 0.05) || Math.min(o1, o2) < -0.04 || Math.max(o1, o2) > 0.12) continue; iv.push([Math.min(t1, t2), Math.max(t1, t2)]); }
      if (iv.some(([p, q]) => p < E.t && q > E.t)) return r;   // 真ん中に壁の線がある
      let lo = 0, hi = E.l; iv.forEach(([p, q]) => { if (q <= E.t) lo = Math.max(lo, q); else if (p >= E.t) hi = Math.min(hi, p); });
      /* 伸ばすだけで、縮めない（途中で止まるのは、壁ぎわの棚・天井の照明の線のこともある） */
      const s1 = (r.a[0] - E.a[0]) * E.u[0] + (r.a[1] - E.a[1]) * E.u[1], s2 = (r.b[0] - E.a[0]) * E.u[0] + (r.b[1] - E.a[1]) * E.u[1]; lo = Math.min(lo, s1, s2); hi = Math.max(hi, s1, s2);
      const w = hi - lo; if (w > L * 2.5) return r; const A = [E.a[0] + E.u[0] * lo, E.a[1] + E.u[1] * lo], B = [E.a[0] + E.u[0] * hi, E.a[1] + E.u[1] * hi];
      if (w - L <= 0.03) return r;
      done.push({ i: f.i, from: r.len, to: Math.round(w * 100) / 100 }); return { ...r, len: Math.round(w * 100) / 100, a: A.map(q3), b: B.map(q3), n: v.map(q3) }; }); });
  return { open: out, fit: done };
}

/* 1つの開口・扉は、壁の両側で同じ幅。片側だけ短く（長く）出ている時に、そろえる（2026-12-27）。
 * 向かい合う2つの区画の、平行で 45cm 以内・半分以上重なる扉・開口を組にして、合わせた長さが 6cm より違う時：
 *   ・長い方のはみ出した所の6割以上に、壁の線（外側 -2〜20cm の平行な 30cm 以上の線）があれば、短い方が正しい（扉の無い開口だけ。扉は、円弧の幅より長く出ることが無いので縮めない）
 *   ・そうでなければ、長い方が正しい（短い方は、区画の形の欠け・親子扉の小さい方の抜け）
 * 直す側の区画が、その幅いっぱいで壁に面していること（すぐ内側が同じ区画）。壁が厚い所（25cm より）は、はみ出しを縮める時だけ。工事対象外の切り口（cut）・ガラスの自動ドア（glass）・手で直した区画は触らない。
 * 片側にしか無い開口は、向かいの区画にも足す */
export function evenSides({ open = {}, faces = [], segs = [], off = {} } = {}) {
  const M = new Map((faces || []).filter(f => f && f.poly && f.poly.length >= 3 && !f.hand).map(f => [String(f.i), f])), out = {}, fix = [], A = [];
  Object.entries(open || {}).forEach(([k, rs]) => { out[k] = rs; if (M.has(k)) (rs || []).forEach(r => { if (!r || !r.a || !r.b || !r.n || r.cut || r.glass || r.hand) return; const L = D2(r.a, r.b); if (L > 0.2) A.push({ k, r, L, u: [(r.b[0] - r.a[0]) / L, (r.b[1] - r.a[1]) / L], m: [(r.a[0] + r.b[0]) / 2, (r.a[1] + r.b[1]) / 2] }); }); });
  const S = (segs || []).filter(s => s && Math.hypot(s[2] - s[0], s[3] - s[1]) >= 0.3), seen = new Set();
  const facing = (p, q) => { if (p.k === q.k || p.r.n[0] * q.r.n[0] + p.r.n[1] * q.r.n[1] > -0.9 || D2(p.m, q.m) > (p.L + q.L) / 2) return false; const t = z => (z[0] - p.r.a[0]) * p.u[0] + (z[1] - p.r.a[1]) * p.u[1], o = Math.abs((q.m[0] - p.r.a[0]) * -p.u[1] + (q.m[1] - p.r.a[1]) * p.u[0]); if (o > 0.45) return false; const a = t(q.r.a), b = t(q.r.b); return Math.min(p.L, Math.max(a, b)) - Math.max(0, Math.min(a, b)) >= 0.5 * Math.min(p.L, q.L); };
  for (const p0 of A) { if (seen.has(p0)) continue; const q0 = A.find(q => !seen.has(q) && facing(p0, q)); if (!q0) continue;
    /* 組：同じ2つの区画の、向かい合ってつながる物を全部 */
    const G = [p0, q0]; for (let h = 0; h < G.length; h++) A.forEach(q => { if (!G.includes(q) && !seen.has(q) && (q.k === p0.k || q.k === q0.k) && facing(G[h], q)) G.push(q); }); G.forEach(q => seen.add(q));
    const X = G.filter(q => q.k === p0.k), Y = G.filter(q => q.k === q0.k), big = G.reduce((a, b) => (b.L > a.L ? b : a)), u = big.u, O = big.r.a, t = z => (z[0] - O[0]) * u[0] + (z[1] - O[1]) * u[1], w = [-u[1], u[0]], off = z => (z[0] - O[0]) * w[0] + (z[1] - O[1]) * w[1];
    const side = L => { const I = L.map(q => [t(q.r.a), t(q.r.b)].sort((a, b) => a - b)).sort((a, b) => a[0] - b[0]); let s = 0, e = -1e9; I.forEach(([a, b]) => { s += Math.max(0, b - Math.max(a, e)); e = Math.max(e, b); }); return { L, lo: I[0][0], hi: e, s, src: L.some(q => q.r.src), d: L.some(q => q.r.ty === 'd'), o: L.reduce((v, q) => v + off(q.m), 0) / L.length }; };
    const a = side(X), b = side(Y), same = a.d === b.d; if (Math.abs(a.s - b.s) <= 0.06 && same && X.length === Y.length) continue;
    if (Math.abs(a.hi - a.lo - a.s) > 0.12 && Math.abs(b.hi - b.lo - b.s) > 0.12) continue;
    let long = a.hi - a.lo >= b.hi - b.lo ? a : b, short = long === a ? b : a, good = long;
    if (!a.d && !b.d) { let ex = 0, cov = 0; const n = long.L[0].r.n, lo = long.o, dir = n[0] * w[0] + n[1] * w[1] > 0 ? 1 : -1; for (let x = long.lo + 0.02; x < long.hi; x += 0.04) { if (x > short.lo - 0.02 && x < short.hi + 0.02) continue; ex++; const P = [O[0] + u[0] * x, O[1] + u[1] * x];
        if (S.some(s => { const l = Math.hypot(s[2] - s[0], s[3] - s[1]); if (Math.abs((s[2] - s[0]) * w[0] + (s[3] - s[1]) * w[1]) > l * 0.05) return false; const c = t([s[0], s[1]]), d = t([s[2], s[3]]); if (x < Math.min(c, d) || x > Math.max(c, d)) return false; const o = (off([(s[0] + s[2]) / 2, (s[1] + s[3]) / 2]) - lo) * dir; return o >= -0.02 && o <= 0.2; })) cov++; }
      if (ex && cov >= ex * 0.6) good = short; }
    if (Math.abs(a.o - b.o) > 0.25 && good === long) continue;   // 厚い壁は、両側の枠の幅がほんとうに違う事がある。はみ出しを縮める時だけ
    const ty = a.d || b.d ? 'd' : 'g', len = good.hi - good.lo; if (!(len > 0.2)) continue;
    for (const s of [a, b]) { if (s === good && (s.d ? 'd' : 'g') === ty && (s.L.length === 1)) continue; const f = M.get(s.L[0].k), n = s.L[0].r.n, d = n[0] * w[0] + n[1] * w[1] > 0 ? -1 : 1; let c = 0, m = 0;
      for (let x = good.lo + 0.05; x < good.hi; x += 0.1) { m++; if ([0.1, 0.2, 0.35].some(o => pip(O[0] + u[0] * x + w[0] * (s.o + d * o), O[1] + u[1] * x + w[1] * (s.o + d * o), f.poly))) c++; } if (c < m * 0.85) continue;
      if (s === good && s.L.length > 1 && s.hi - s.lo - s.s > 0.12) continue;
      const at = x => [O[0] + u[0] * x + w[0] * s.o, O[1] + u[1] * x + w[1] * s.o].map(q3), gone = new Set(s.L.map(q => q.r)), run = { ...s.L[0].r, ty, len: Math.round(len * 100) / 100, a: at(good.lo), b: at(good.hi) }; delete run.pair;
      const pair = s.L.concat(good.L).map(q => q.r.pair).find(Boolean); if (pair) run.pair = pair;
      out[s.L[0].k] = out[s.L[0].k].filter(r => !gone.has(r)).concat(run); fix.push({ i: f.i, from: Math.round(s.s * 100) / 100, to: run.len, ty, at: run.a }); } }
  /* 片側だけにある開口は、向かいの区画（外側 45cm まで）の同じ所にも足す。向かいの区画が、幅いっぱい（8割5分）で同じ奥行から始まっている時だけ。その区画がこちらの区画を囲んでいる物（図枠・売場の中の棚の囲いなど）と、「区画ではない」所（off）には足さない */
  for (const p of A) { const L = out[p.k] || []; if (seen.has(p) || !L.includes(p.r) || p.L < 0.4 || off[p.k]) continue; const f = M.get(p.k), n = p.r.n, at = (x, o) => [p.r.a[0] + p.u[0] * x + n[0] * o, p.r.a[1] + p.u[1] * x + n[1] * o];
    let g = null, o0 = 0; for (let o = 0.03; o <= 0.451 && !g; o += 0.02) { const c = at(p.L / 2, o); let b = null; M.forEach(q => { if (q !== f && (!b || q.area < b.area) && pip(c[0], c[1], q.poly)) b = q; }); if (b) { g = b; o0 = o; } }
    if (!g || off[g.i] || f.poly.filter(q => pip(q[0], q[1], g.poly)).length > f.poly.length / 2 || pip(at(p.L / 2, -0.15)[0], at(p.L / 2, -0.15)[1], g.poly)) continue; const k = String(g.i), G = out[k] || [];
    if (G.some(q => q && q.a && q.b && q.n && q.n[0] * n[0] + q.n[1] * n[1] < -0.5 && D2([(q.a[0] + q.b[0]) / 2, (q.a[1] + q.b[1]) / 2], p.m) < (p.L + D2(q.a, q.b)) / 2)) continue;
    let c = 0, m = 0; for (let x = 0.05; x < p.L; x += 0.1) { m++; const a = at(x, o0 + 0.06), b = at(x, o0 - 0.08); if (pip(a[0], a[1], g.poly) && !pip(b[0], b[1], g.poly)) c++; } if (c < m * 0.85) continue;
    const run = { ty: p.r.ty, len: Math.round(p.L * 100) / 100, a: at(p.L, o0).map(q3), b: at(0, o0).map(q3), n: [-n[0], -n[1]] }; if (p.r.pair) run.pair = p.r.pair; out[k] = G.concat(run); fix.push({ i: g.i, from: 0, to: run.len, ty: run.ty, at: run.a }); }
  return { open: out, fix };
}
