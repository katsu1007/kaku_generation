/* PDF の床の模様（木目・石目）の線を見分ける（かつ「pdfだとなんでこんなに見にくく汚くなるの？」・2026-12-27）。
 * PDF にはレイヤーが無いので、模様の線も壁の線も同じ「線」で届く。そのままだと模様で部屋がばらばらに切れ、机や便器と見間違える。
 * 線の形と並びだけで決める（色や名前は使わない）：
 *   石目＝短くて（12cm 未満）、どの線にもつながっていない線が、まわりにたくさんある
 *   タイルの目地＝縦も横も同じ間隔の格子
 *   木目＝同じ向きの線がまわりに何本も並び、端がどこにもつながっていない線が多い（階段の踏み板・ルーバーは両端がつながっているので入らない）
 * 点線を1本ずつの短い線にして書き出す PDF もあるので、一直線に続く短い線は入れない。
 * segs は [x0,y0,x1,y1,種類,点線]、k は「紙の1単位＝実寸の何 m か」。返す物：模様の線の番号の Set。画面に触らない */
const TOL = 0.012;                       // 端がほかの線に触れていると見る距離（m）
const BIT = 0.003;                       // 石目の点どうしが触れていると見る距離（m）。密な点々は近いだけで触れていない

export function patternLines(segs, k) {
  const n = segs.length, out = new Set(); if (!n || !(k > 0)) return out;
  const X0 = new Float64Array(n), Y0 = new Float64Array(n), X1 = new Float64Array(n), Y1 = new Float64Array(n), L = new Float64Array(n), A = new Float64Array(n);
  for (let i = 0; i < n; i++) { const s = segs[i]; X0[i] = s[0] * k; Y0[i] = s[1] * k; X1[i] = s[2] * k; Y1[i] = s[3] * k; L[i] = Math.hypot(X1[i] - X0[i], Y1[i] - Y0[i]); let a = Math.atan2(Y1[i] - Y0[i], X1[i] - X0[i]); if (a < 0) a += Math.PI; A[i] = a >= Math.PI ? a - Math.PI : a; }
  const turn = (i, j) => { const d = Math.abs(A[i] - A[j]); return Math.min(d, Math.PI - d); };
  /* 線が通るマス（25cm） */
  const C = 0.25, G = new Map(), G2 = new Map(), key = (x, y) => Math.floor(x / C) * 1000003 + Math.floor(y / C);
  for (let i = 0; i < n; i++) { const m = Math.max(1, Math.ceil(L[i] / (C / 3))); let last = null; for (let t = 0; t <= m; t++) { const h = key(X0[i] + (X1[i] - X0[i]) * t / m, Y0[i] + (Y1[i] - Y0[i]) * t / m); if (h === last) continue; last = h; for (const g of L[i] >= 0.12 ? [G, G2] : [G]) { let a = g.get(h); if (!a) g.set(h, a = []); if (a[a.length - 1] !== i) a.push(i); } } }
  const dist = (x, y, j) => { const dx = X1[j] - X0[j], dy = Y1[j] - Y0[j], q = L[j] * L[j], t = q ? Math.max(0, Math.min(1, ((x - X0[j]) * dx + (y - Y0[j]) * dy) / q)) : 0; return Math.hypot(x - X0[j] - t * dx, y - Y0[j] - t * dy); };
  /* 端 (x,y) に、線 i 以外の線が触れているか。par＝同じ向きの線も数える */
  const touch = (i, x, y, par) => { const gx = Math.floor(x / C), gy = Math.floor(y / C), rx = x / C - gx, ry = y / C - gy, e = TOL / C;
    for (let u = rx < e ? -1 : 0; u <= (rx > 1 - e ? 1 : 0); u++) for (let v = ry < e ? -1 : 0; v <= (ry > 1 - e ? 1 : 0); v++) for (const j of G.get((gx + u) * 1000003 + gy + v) || []) if (j !== i && L[j] > 0.003 && (par || turn(i, j) > 0.05) && dist(x, y, j) <= TOL) return true;
    return false; };
  const cross = (i, j) => { const o = (ax, ay, bx, by, cx, cy) => (bx - ax) * (cy - ay) - (by - ay) * (cx - ax); return o(X0[i], Y0[i], X1[i], Y1[i], X0[j], Y0[j]) * o(X0[i], Y0[i], X1[i], Y1[i], X1[j], Y1[j]) < 0 && o(X0[j], Y0[j], X1[j], Y1[j], X0[i], Y0[i]) * o(X0[j], Y0[j], X1[j], Y1[j], X1[i], Y1[i]) < 0; };
  /* 角でつながって形になっている線（壁・器具・家具）か */
  const corner = i => { for (const [x, y] of [[X0[i], Y0[i]], [X1[i], Y1[i]]]) { let hit = false; at(x, y, TOL, j => { if (hit || j === i || out.has(j) || segs[j][4] !== segs[i][4] || turn(i, j) <= 0.05) return; if (Math.min(Math.hypot(X0[j] - x, Y0[j] - y), Math.hypot(X1[j] - x, Y1[j] - y)) <= TOL) hit = true; }); if (hit) return true; } return false; };
  const at = (x, y, r, f, g = G) => { for (let u = Math.floor((x - r) / C); u <= Math.floor((x + r) / C); u++) for (let v = Math.floor((y - r) / C); v <= Math.floor((y + r) / C); v++) for (const j of g.get(u * 1000003 + v) || []) if (f(j) === true) return; };   // f が true を返したら、そこでやめる

  /* 石目：ほかの線につながっていない、短い線の小さいかたまり（1〜4本。点々が重なって「く」や「×」になった物も入れる） */
  const bit = i => L[i] < 0.12, grp = new Map(), gf = a => { while (grp.get(a) !== a) { grp.set(a, grp.get(grp.get(a))); a = grp.get(a); } return a; }, tied = new Set(), short = [];
  for (let i = 0; i < n; i++) if (bit(i)) { short.push(i); grp.set(i, i); }
  if (short.length >= 60) {
    for (const i of short) at((X0[i] + X1[i]) / 2, (Y0[i] + Y1[i]) / 2, L[i] / 2 + BIT, j => { if (j === i || L[j] <= 0.003) return; if (bit(j)) { const r = (L[i] + L[j]) / 2 + BIT; if (Math.abs(X0[i] + X1[i] - X0[j] - X1[j]) > 2 * r || Math.abs(Y0[i] + Y1[i] - Y0[j] - Y1[j]) > 2 * r) return; } const hit = dist(X0[i], Y0[i], j) <= BIT || dist(X1[i], Y1[i], j) <= BIT || (bit(j) && (dist(X0[j], Y0[j], i) <= BIT || dist(X1[j], Y1[j], i) <= BIT || cross(i, j))); if (!hit) return; if (bit(j)) grp.set(gf(i), gf(j)); else tied.add(i); });
    const M = new Map(); for (const i of short) { const g = gf(i); let a = M.get(g); if (!a) M.set(g, a = []); a.push(i); }
    const D = []; for (const m of M.values()) if (m.length <= 4 && !m.some(i => tied.has(i))) { const i = m[0], q = { m, x: (X0[i] + X1[i]) / 2, y: (Y0[i] + Y1[i]) / 2, i }; D.push(q); }
    const B = 0.25, H = new Map(), hk = (u, v) => u * 1000003 + v; for (const q of D) { const h = hk(Math.floor(q.x / B), Math.floor(q.y / B)); let a = H.get(h); if (!a) H.set(h, a = []); a.push(q); }
    for (const q of D) { const i = q.i, ux = Math.cos(A[i]), uy = Math.sin(A[i]), gx = Math.floor(q.x / B), gy = Math.floor(q.y / B); let dash = 0, row = 0, near = 0;
      for (let u = -2; u <= 2; u++) for (let v = -2; v <= 2; v++) { const in1 = Math.abs(u) < 2 && Math.abs(v) < 2; if (!in1 && near > 60) continue; const a = H.get(hk(gx + u, gy + v)); if (!a) continue;
        for (const o of a) { if (o === q) continue; const x = o.x - q.x, y = o.y - q.y; if (near <= 60 && x * x + y * y <= 0.25) near++;
          if (in1 && Math.abs(x * uy - y * ux) < 0.004 && turn(i, o.i) < 0.03 && Math.hypot(x, y) - (L[i] + L[o.i]) / 2 < 0.15) { dash |= x * ux + y * uy > 0 ? 1 : 2; row++; } } }
      if (near >= 6 && !(q.m.length === 1 && (dash === 3 || row >= 2 || (dash && near < 10)))) q.m.forEach(k => out.add(k)); } }

  /* 木目：同じ向きの線の集まり。となりと言えるのは、40cm 以内で、長さの向きに重なっている線 */
  const lines = []; for (let i = 0; i < n; i++) if (L[i] >= 0.12 && L[i] <= 6) lines.push(i);
  const free = new Uint8Array(n); for (const i of lines) free[i] = (touch(i, X0[i], Y0[i], false) ? 0 : 1) + (touch(i, X1[i], Y1[i], false) ? 0 : 1);
  const par = new Map(lines.map(i => [i, i])), find = a => { while (par.get(a) !== a) { par.set(a, par.get(par.get(a))); a = par.get(a); } return a; }, deg = new Map();
  for (const i of lines) { if (!free[i]) continue; const ux = Math.cos(A[i]), uy = Math.sin(A[i]), seen = new Set(), side = [0, 0], m = Math.max(1, Math.ceil(L[i] / 0.4));
    for (let t = 0; t <= m; t++) at(X0[i] + (X1[i] - X0[i]) * t / m, Y0[i] + (Y1[i] - Y0[i]) * t / m, 0.4, j => { if (j === i || seen.has(j) || !par.has(j) || !free[j]) return; seen.add(j); if (segs[j][4] !== segs[i][4] || turn(i, j) > 0.05) return;
      const x = (X0[j] + X1[j]) / 2 - X0[i], y = (Y0[j] + Y1[j]) / 2 - Y0[i], off = y * ux - x * uy; if (Math.abs(off) > 0.4 || Math.abs(off) < 0.004) return;
      const p = (X0[j] - X0[i]) * ux + (Y0[j] - Y0[i]) * uy, q = (X1[j] - X0[i]) * ux + (Y1[j] - Y0[i]) * uy, len = (X1[i] - X0[i]) * ux + (Y1[i] - Y0[i]) * uy, lo = Math.max(Math.min(p, q), Math.min(0, len)), hi = Math.min(Math.max(p, q), Math.max(0, len)); if (hi - lo < Math.min(L[i], L[j]) * 0.2) return;
      side[off > 0 ? 0 : 1]++; const a = find(i), b = find(j); if (a !== b) par.set(a, b); }, G2);
    deg.set(i, side); }
  const comp = new Map(); for (const i of lines) if (deg.has(i)) { const r = find(i); let a = comp.get(r); if (!a) comp.set(r, a = []); a.push(i); }
  for (const c of comp.values()) {
    if (c.length < 14) continue;                                                         // 少ない並び（棚・ベンチの線）は模様と言い切らない
    const both = c.filter(i => free[i] === 2).length, thick = c.filter(i => { const s = deg.get(i); return s[0] + s[1] >= 3; }).length;
    if (both < c.length * 0.2 || thick < c.length * 0.6) continue;
    c.forEach(i => out.add(i)); }
  /* タイルの目地：同じ種類の線が、縦も横も同じ間隔で4本以上ずつ並んで、格子になっている所（間隔 4.5cm〜1.05m） */
  tiles(lines.concat(Array.from({ length: n }, (_, i) => i).filter(i => L[i] > 6)));
  /* 線の種類（色・太さ）のほとんどが模様だった時は、同じ種類で模様のそばにある残りも模様（壁に両端が付いた木目など）。
   * 種類が1つしか無いような図面では使わない（壁も同じ種類なので）。角でつながって形になっている線（器具・家具・壁）は入れない */
  if (out.size) { const T = new Map(); let all = 0; for (let i = 0; i < n; i++) { let q = T.get(segs[i][4]); if (!q) T.set(segs[i][4], q = [0, 0, 0, 0]); q[0]++; q[1] += L[i]; all += L[i]; if (out.has(i)) { q[2]++; q[3] += L[i]; } }
    for (const [ly, q] of T) { if (q[2] < q[0] * 0.6 || q[3] < q[1] * 0.6 || q[2] < 40 || all - q[1] < all * 0.15) continue;
      const add = []; for (let i = 0; i < n; i++) { if (segs[i][4] !== ly || out.has(i) || corner(i)) continue; let c = 0; const seen = new Set(), m = Math.max(1, Math.ceil(L[i] / 0.5)); for (let t = 0; t <= m && c < 3; t++) at(X0[i] + (X1[i] - X0[i]) * t / m, Y0[i] + (Y1[i] - Y0[i]) * t / m, 0.5, j => { if (out.has(j) && !seen.has(j) && segs[j][4] === ly) { seen.add(j); c++; } return c >= 3; }); if (c >= 3) add.push(i); }
      add.forEach(i => out.add(i)); } }
  /* 模様の中に混ざる、片方だけ壁・家具に触れた線も入れる（同じ種類・同じ向きの模様の線が、両側に近くにある時） */
  if (out.size) { const add = []; for (const i of lines) { if (out.has(i) || free[i] === 2 && deg.get(i) && deg.get(i)[0] + deg.get(i)[1] === 0) continue; const mx = (X0[i] + X1[i]) / 2, my = (Y0[i] + Y1[i]) / 2, ux = Math.cos(A[i]), uy = Math.sin(A[i]), S = [0, 0], seen = new Set();
      if (L[i] > 3 && !free[i]) continue;
      at(mx, my, 0.4, j => { if (seen.has(j) || !out.has(j) || L[j] < 0.12 || segs[j][4] !== segs[i][4] || turn(i, j) > 0.05) return; seen.add(j); const off = ((Y0[j] + Y1[j]) / 2 - my) * ux - ((X0[j] + X1[j]) / 2 - mx) * uy; if (Math.abs(off) > 0.004 && Math.abs(off) < 0.4) S[off > 0 ? 0 : 1]++; }, G2);
      if (S[0] && S[1] && (free[i] || S[0] + S[1] >= 3) && !corner(i)) add.push(i); }
    add.forEach(i => out.add(i)); }
  return out;

  /* 格子の中にあっても、角でつながって形になっている線（器具・家具）は目地ではない */
  function corner2(i, b) { for (const [x, y] of [[X0[i], Y0[i]], [X1[i], Y1[i]]]) { let hit = false; if (Math.min(Math.abs(x - b[0]), Math.abs(x - b[2]), Math.abs(y - b[1]), Math.abs(y - b[3])) > TOL * 2) at(x, y, TOL, j => { if (!hit && j !== i && turn(i, j) > 0.05 && Math.min(Math.hypot(X0[j] - x, Y0[j] - y), Math.hypot(X1[j] - x, Y1[j] - y)) <= TOL) hit = true; }); if (hit) return true; } return false; }

  /* 格子の線 i が、交わる目地 I の端（格子のふち）にあって、その外 6〜35cm に、同じ種類（ペン）の平行な線が長さの半分以上続いているか（＝壁の内側の面。
   * 壁の両面は同じペンで描く。すぐ横に、別のペンの線が重ねて描いてある時は、そちらが壁で、この線はタイルの外枠） */
  function rim(i, I) {
    const ux = Math.cos(A[i]), uy = Math.sin(A[i]), off = (a, b) => b * ux - a * uy, o = off((X0[i] + X1[i]) / 2, (Y0[i] + Y1[i]) / 2), p = X0[i] * ux + Y0[i] * uy, q = X1[i] * ux + Y1[i] * uy, from = Math.min(p, q), to = Math.max(p, q);
    /* 交わる目地の届く範囲。目地の仲間に混ざった壁の線が1〜2本だけ先まで伸びている事があるので、その分は見ない */
    const E = I.map(j => [off(X0[j], Y0[j]), off(X1[j], Y1[j])]), n = E.length, z = Math.min(2, Math.floor(n / 3)); if (!n) return false;
    const lo = E.map(e => Math.min(e[0], e[1])).sort((a, b) => a - b)[z], hi = E.map(e => Math.max(e[0], e[1])).sort((a, b) => b - a)[z];
    const side = o <= lo + TOL * 2 ? -1 : o >= hi - TOL * 2 ? 1 : 0; if (!side) return false;
    const H = [], W = [], seen = new Set(), m = Math.max(1, Math.ceil(L[i] / 0.4));
    for (let t = 0; t <= m; t++) at(X0[i] + (X1[i] - X0[i]) * t / m, Y0[i] + (Y1[i] - Y0[i]) * t / m, 0.4, j => { if (j === i || seen.has(j) || turn(i, j) > 0.02) return; seen.add(j); const d = (off((X0[j] + X1[j]) / 2, (Y0[j] + Y1[j]) / 2) - o) * side, own = segs[j][4] === segs[i][4]; if (own ? d < 0.06 || d > 0.35 : Math.abs(d) > 0.03) return;
      const a = X0[j] * ux + Y0[j] * uy, b = X1[j] * ux + Y1[j] * uy, s = Math.max(from, Math.min(a, b)), e = Math.min(to, Math.max(a, b)); if (e > s) (own ? H : W).push([s, e]); });
    const half = R => { let sum = 0, end = -Infinity; for (const [s, e] of R.sort((a, b) => a[0] - b[0])) if (e > end) { sum += e - Math.max(s, end); end = e; } return sum >= L[i] * 0.5; };
    return !half(W) && (half(H) || (L[i] >= 1 && (side < 0 ? lo - o : o - hi) > 0.03));   // 交わる目地が1本も届いていない所の長い線も、目地ではない
  }

  function tiles(ids) {
    const F = new Map(); for (const i of ids) { if (L[i] < 0.12) continue; const a = Math.round(A[i] / (Math.PI / 180)) % 180, k = segs[i][4] + '|' + a; let f = F.get(k); if (!f) F.set(k, f = { a: a * Math.PI / 180, ly: segs[i][4], L: [] }); f.L.push(i); }
    const runs = [], pitch = new Map(), walls = new Set();
    for (const f of F.values()) { if (f.L.length < 2) continue; const ux = Math.cos(f.a), uy = Math.sin(f.a);
      const Q = f.L.map(i => { const p = X0[i] * ux + Y0[i] * uy, q = X1[i] * ux + Y1[i] * uy; return { i, o: (Y0[i] + Y1[i]) / 2 * ux - (X0[i] + X1[i]) / 2 * uy, a: Math.min(p, q), b: Math.max(p, q), up: -1, dn: -1 }; }).sort((a, b) => a.o - b.o);
      const lap = (p, q) => Math.min(p.b, q.b) - Math.max(p.a, q.a) >= 0.4 * Math.min(p.b - p.a, q.b - q.a);
      for (let i = 0; i < Q.length; i++) { for (let j = i + 1; j < Q.length && Q[j].o - Q[i].o <= 1.05; j++) if (Q[j].o - Q[i].o > 0.003 && lap(Q[i], Q[j])) { Q[i].up = j; break; } for (let j = i - 1; j >= 0 && Q[i].o - Q[j].o <= 1.05; j--) if (Q[i].o - Q[j].o > 0.003 && lap(Q[i], Q[j])) { Q[i].dn = j; break; } }
      f.few = []; Q.forEach(q => { if (q.up >= 0 && Q[q.up].o - q.o >= 0.045) f.few.push({ i: q.i, j: Q[q.up].i, d: Q[q.up].o - q.o, a: f.a }); });
      /* 等間隔の列を探す：2本の間隔をそのまま先へ延ばして、長さのそろった線が4本以上続く所。間に家具や壁の線が混ざっていてもよい */
      const O = Q.map(q => q.o), first = v => { let l = 0, h = O.length; while (l < h) { const c = (l + h) >> 1; if (O[c] < v) l = c + 1; else h = c; } return l; }, same = (p, q) => Math.min(p.b, q.b) - Math.max(p.a, q.a) >= 0.7 * Math.max(p.b - p.a, q.b - q.a), done = Q.map(() => []);
      for (let i = 0; i < Q.length; i++) for (let j = first(O[i] + 0.045), c = 0; j < Q.length && O[j] - O[i] <= 1.05 && c < 60; j++) { if (!same(Q[i], Q[j])) continue; c++; const d = O[j] - O[i], e = Math.max(0.004, Math.min(0.007, d * 0.02)); if (done[i].some(v => Math.abs(d / v - Math.round(d / v)) * v < e)) continue;   // 見つけた間隔の2倍・3倍は同じ列
        const ch = [i, j]; for (;;) { const z = ch[ch.length - 1], w = O[i] + (O[z] - O[i]) / (ch.length - 1) * ch.length; let hit = -1, hd = e; for (let t = first(w - e); t < Q.length && O[t] <= w + e; t++) if (Math.abs(O[t] - w) < hd && same(Q[z], Q[t])) { hd = Math.abs(O[t] - w); hit = t; } if (hit < 0) break; ch.push(hit); }
        if (ch.length < 4) continue; const p = (O[ch[ch.length - 1]] - O[i]) / (ch.length - 1); ch.forEach(k => done[k].push(p));
        const b = [Infinity, Infinity, -Infinity, -Infinity], m = ch.map(k => Q[k]); m.forEach(q => { const i = q.i; b[0] = Math.min(b[0], X0[i], X1[i]); b[1] = Math.min(b[1], Y0[i], Y1[i]); b[2] = Math.max(b[2], X0[i], X1[i]); b[3] = Math.max(b[3], Y0[i], Y1[i]); });
        runs.push({ a: f.a, ly: f.ly, m, b, n: ch.length, p, o0: O[i], Q, len: Math.max(...m.map(q => q.b - q.a)) }); } }
    /* 縦の並びと横の並びが重なっている所だけ。まわりに半端な幅で残る1本は、下の「ほとんどが模様」で拾う */
    for (const p of runs) for (const q of runs) { if (q === p || p.ly !== q.ly || p.n + q.n < 9) continue; const d = Math.abs(Math.abs(p.a - q.a) - Math.PI / 2); if (d > 0.03) continue;
      const w = Math.min(p.b[2], q.b[2]) - Math.max(p.b[0], q.b[0]), h = Math.min(p.b[3], q.b[3]) - Math.max(p.b[1], q.b[1]); if (w <= 0 || h <= 0 || w * h < 1) continue;
      const ar = x => (x.b[2] - x.b[0]) * (x.b[3] - x.b[1]); if (w * h < Math.min(ar(p), ar(q)) * 0.5 || p.len < q.p * (q.n - 1) * 0.8 || q.len < p.p * (p.n - 1) * 0.8) continue;
      /* 格子の位相に乗っている線は、途中で切れた物も全部。
       * 目地を壁ぎわから割り付けた図面では、壁の線も目地と同じ間隔の所に来る。交わる目地の端より外（格子のふち）にあって、すぐ外に平行な線がある物は壁なので残す */
      [p, q].forEach(x => { const y = x === p ? q : p, I = y.m.map(v => v.i), wall = v => rim(v.i, I) && !!walls.add(v.i); x.m.forEach(v => { if (!corner(v.i) && !wall(v)) out.add(v.i); }); x.Q.forEach(v => { const t = (v.o - x.o0) / x.p, u = Math.abs(t - Math.round(t)) * x.p, i = v.i, mx = (X0[i] + X1[i]) / 2, my = (Y0[i] + Y1[i]) / 2; if (u < Math.max(0.004, x.p * 0.01) && mx > x.b[0] - TOL && mx < x.b[2] + TOL && my > x.b[1] - TOL && my < x.b[3] + TOL && !wall(v) && !corner2(i, x.b)) out.add(i); }); if (!pitch.has(x.ly)) pitch.set(x.ly, []); pitch.get(x.ly).push([x.a, x.p]); }); }
    /* 狭い部屋（便所など）で3本しか無い目地：同じ種類・同じ向き・同じ間隔の目地がほかの所にあり、縦横に交わっている時だけ */
    for (const [ly, P] of pitch) { const T = []; for (const f of F.values()) if (f.ly === ly) for (const m of f.few || []) if (P.some(q => Math.abs(q[0] - m.a) < 0.03 && Math.abs(q[1] - m.d) < Math.max(0.004, m.d * 0.03))) T.push(m);
      for (const m of T) { const I = T.filter(q => Math.abs(Math.abs(q.a - m.a) - Math.PI / 2) < 0.03 && (cross(q.i, m.i) || cross(q.i, m.j) || cross(q.j, m.i) || cross(q.j, m.j))).flatMap(q => [q.i, q.j]);
        if (I.length || out.has(m.i) || out.has(m.j)) for (const i of [m.i, m.j]) if (!walls.has(i) && !rim(i, I)) out.add(i); } }
  }
}
