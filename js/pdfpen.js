/* PDF の線の種類（色・太さ）ごとに「壁のペンか、床の柄のペンか」を見る（かつが送ってくれた本物の PDF で分かった事・2026-12-27）。画面に触らない。
 * 色を付けた図面は、木目・タイルの目地・敷物の柄を、薄い色・半透明・ごく細い線で部屋いっぱいに描いてある。紙では壁と見間違えないのに、
 * 線だけを取り出すと同じ「線」になって、部屋が柄でばらばらに割れる。
 * 一方、改修の図面は、残す壁を薄い灰色で描く事がある。なので「薄いから柄」とは決めず、その種類の線が壁の形
 * （6〜40cm 離れた2本線で、そのすぐ外に同じ種類の線が並んでいない物）を作っているかを数えて決める */

/* 種類ごとに、線の長さ・壁の2本線になっている長さを数える。S：[{ a:[x,y], b:[x,y], ly }]（m） */
export function penStats(S) {
  const C = 0.5, G = new Map(), st = new Map(), key = (x, y) => x * 100003 + y, H = [];
  S.forEach(s => { const dx = s.b[0] - s.a[0], dy = s.b[1] - s.a[1], l = Math.hypot(dx, dy); let q = st.get(s.ly); if (!q) st.set(s.ly, q = { ly: s.ly, len: 0, long: 0, wall: 0, n: 0 }); q.n++; q.len += l; if (l < 0.4) return; q.long += l;
    let ux = dx / l, uy = dy / l; if (ux < -1e-9 || (Math.abs(ux) <= 1e-9 && uy < 0)) { ux = -ux; uy = -uy; }
    const i = H.length; H.push({ s, l, ux, uy, q }); const n = Math.max(1, Math.ceil(l / (C / 2))); let last = null;
    for (let t = 0; t <= n; t++) { const h = key(Math.floor((s.a[0] + dx * t / n) / C), Math.floor((s.a[1] + dy * t / n) / C)); if (h === last) continue; last = h; const k = s.ly + '|' + h; let a = G.get(k); if (!a) G.set(k, a = []); if (a[a.length - 1] !== i) a.push(i); } });
  /* 線の上の点（25cm ごと）から横を見て、同じ種類の平行な線までの近い順の距離 */
  for (const h of H) { const n = Math.max(1, Math.round(h.l / 0.25)), w = h.l / n; let hit = 0;
    for (let t = 0; t < n; t++) { const x = h.s.a[0] + (h.s.b[0] - h.s.a[0]) * (t + .5) / n, y = h.s.a[1] + (h.s.b[1] - h.s.a[1]) * (t + .5) / n, L = [], R = [], seen = new Set();
      for (let gx = Math.floor((x - .8) / C); gx <= Math.floor((x + .8) / C); gx++) for (let gy = Math.floor((y - .8) / C); gy <= Math.floor((y + .8) / C); gy++) for (const j of G.get(h.s.ly + '|' + key(gx, gy)) || []) { const o = H[j]; if (o === h || seen.has(j)) continue; seen.add(j); if (Math.abs(o.ux * h.ux + o.uy * h.uy) < .999) continue;
        const d = (o.s.a[0] - x) * -h.uy + (o.s.a[1] - y) * h.ux, u = (x - o.s.a[0]) * o.ux + (y - o.s.a[1]) * o.uy, v = (o.s.b[0] - o.s.a[0]) * o.ux + (o.s.b[1] - o.s.a[1]) * o.uy; if (u < Math.min(0, v) - .01 || u > Math.max(0, v) + .01 || Math.abs(d) < .012 || Math.abs(d) > .8) continue; (d > 0 ? L : R).push(Math.abs(d)); }
      L.sort((a, b) => a - b); R.sort((a, b) => a - b);
      /* 片側 6〜40cm に相手がいて、反対側のすぐ外（相手までの幅の 1.5 倍・25cm 以上）には並んでいない＝壁の面。床板・目地は両側に並び続ける */
      const ok = (A, B) => A.length && A[0] >= .06 && A[0] <= .4 && (!B.length || B[0] > Math.max(.25, A[0] * 1.5)) && (A.length < 2 || A[1] > A[0] + Math.max(.25, A[0] * 1.5)); if (ok(L, R) || ok(R, L)) hit++; }
    h.q.wall += hit * w; }
  return [...st.values()];
}

/* 床の柄のペンを選ぶ。st：penStats の結果。返す物：Map（種類 → 'ハッチ'（柄。部屋にも器具にも使わない）・'目地'（ごく細い黒い線。部屋の区切りにだけ使わない））
 *   ・もとになる濃くて太さのある線が、図面にちゃんとある時だけ（全部が極細の図面・全部が薄い図面では、どれが壁か決められないので何もしない）
 *   ・ごく細い線（紙で 0.09mm 未満。名前が W0）・薄い色の線（C9）・薄い色の塗りのふち（FILL9）のうち、壁の形をほとんど作っていない物 */
export function texturePens(st) {
  const out = new Map(), P = st.map(q => ({ ...q, dash: /_DASH$/.test(q.ly), fill: /^PDF_FILL/.test(q.ly), w0: /_W0(_|$)/.test(q.ly), pale: /^PDF_(C9_|FILL9)/.test(q.ly), dark: /^PDF_C7_/.test(q.ly) })), solid = P.filter(q => !q.dash && !q.fill), main = solid.filter(q => !q.w0 && !q.pale);
  const sum = (L, k) => L.reduce((n, q) => n + q[k], 0), M = sum(main, 'long'), W = sum(main, 'wall'); if (M < 40 || (M < sum(solid, 'long') * .25 && W < 30)) return out;   // 柄が細かい図面では柄の方がずっと長いので、濃い線が壁を 30m 以上描いていればよい
  /* 薄くて太さのある線は、残す壁かもしれないので厳しく見る（ほんの少ししか無い種類は別） */
  for (const q of P) { if (!(q.w0 || q.pale)) continue; const r = q.long && q.long >= M * .02 ? q.wall / q.long : 0; if (q.wall > W) continue; if (q.w0 || q.fill ? r >= .25 || q.wall > W * .5 : r >= (q.long < M * .05 ? .15 : .06)) continue; out.set(q.ly, q.w0 && q.dark ? '目地' : 'ハッチ'); }
  return out;
}

/* 床のタイルを1枚ずつ四角く塗った物：同じ色・同じ大きさの四角が6枚以上、紙の 0.6mm までのすき間で、縦にも横にも並んでいる所。boxes：[{ b, c }]（m）。返す物：タイルの四角の配列 */
export function tileFills(boxes, mm) {
  const by = new Map(), out = []; boxes.forEach(o => { const w = o.b[2] - o.b[0], h = o.b[3] - o.b[1]; if (Math.min(w, h) < .05 || Math.max(w, h) > 1.3) return; let a = by.get(o.c); if (!a) by.set(o.c, a = []); a.push({ b: o.b, w, h }); });
  for (const L of by.values()) { if (L.length < 6) continue; const gap = .6 * mm + .004;
    const lap = (a0, a1, b0, b1) => Math.min(a1, b1) - Math.max(a0, b0), near = L.map(() => []); let nx = 0, ny = 0;
    for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length && L.length <= 4000; j++) { const p = L[i], q = L[j]; if (Math.abs(p.b[0] - q.b[0]) > 1.4 || Math.abs(p.b[1] - q.b[1]) > 1.4) continue;
      const gx = -lap(p.b[0], p.b[2], q.b[0], q.b[2]), gy = -lap(p.b[1], p.b[3], q.b[1], q.b[3]);
      if (Math.abs(gx) <= gap && -gy >= Math.min(p.h, q.h) * .8) { near[i].push(j); near[j].push(i); nx++; } else if (Math.abs(gy) <= gap && -gx >= Math.min(p.w, q.w) * .8) { near[i].push(j); near[j].push(i); ny++; } }
    if (!nx || !ny) continue; const seen = new Set();
    L.forEach((_, s) => { if (seen.has(s)) return; const m = [], st = [s]; seen.add(s); while (st.length) { const i = st.pop(); m.push(i); near[i].forEach(j => { if (!seen.has(j)) { seen.add(j); st.push(j); } }); }
      if (m.length < 6 || !m.some(i => near[i].length >= 3)) return;
      /* 大きさがそろっている（切れ端のタイルもあるので、半分以上が同じ幅か同じ高さ） */
      const mid = a => a.slice().sort((x, y) => x - y)[a.length >> 1], w = mid(m.map(i => L[i].w)), h = mid(m.map(i => L[i].h)); if (m.filter(i => Math.abs(L[i].w - w) < w * .05 || Math.abs(L[i].h - h) < h * .05).length < m.length * .5) return;
      m.forEach(i => out.push(L[i].b)); }); }
  return out;
}

/* 部屋の中に浮いている大きい物（敷物・ベッド・大きい机）：どこにもつながらずに閉じている線のかたまり。部屋には扉があるので、壁は必ずどこかで切れているか、ほかの壁につながっている。
 *   ・囲んだ広さが 1.5㎡ 以上・大きさ 7m まで・壁の2本線（6〜40cm）でできていない・扉の円弧が無い・図面のほとんどを占めるかたまりではない
 *   ・中に PS・EPS・EV・吹抜 と書いてある物は残す（床が無い所の囲いなので）
 * S：[{ P:[[x,y],…]（m）, arc（扉のような大きい円弧）, soft（薄い塗りのふち。壁と敷物の両方に触っている事が多いので、つながりの橋渡しには使わない） }]、T：文字 [{ t, x, y }]。返す物：S の番号の Set */
export function floating(S, T = []) {
  const C = .25, TOL = .015, G = new Map(), key = (x, y) => x * 100003 + y, par = S.map((_, i) => i), f = i => { while (par[i] !== i) { par[i] = par[par[i]]; i = par[i]; } return i; }, E = [];
  S.forEach((s, i) => { if (s.soft) return; for (let k = 1; k < s.P.length; k++) { const a = s.P[k - 1], b = s.P[k], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 1e-6) continue; const e = E.length; E.push({ i, a, b, l }); const n = Math.max(1, Math.ceil(l / (C / 2))); let last = null; for (let t = 0; t <= n; t++) { const h = key(Math.floor((a[0] + (b[0] - a[0]) * t / n) / C), Math.floor((a[1] + (b[1] - a[1]) * t / n) / C)); if (h === last) continue; last = h; let q = G.get(h); if (!q) G.set(h, q = []); q.push(e); } } });
  const D = (p, e) => { const dx = e.b[0] - e.a[0], dy = e.b[1] - e.a[1], t = Math.max(0, Math.min(1, ((p[0] - e.a[0]) * dx + (p[1] - e.a[1]) * dy) / (e.l * e.l))); return Math.hypot(p[0] - e.a[0] - t * dx, p[1] - e.a[1] - t * dy); };
  const o = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]), X = (p, q) => o(p.a, p.b, q.a) * o(p.a, p.b, q.b) < 0 && o(q.a, q.b, p.a) * o(q.a, q.b, p.b) < 0;
  for (const [h, L] of G) { const gx = Math.round(h / 100003), gy = h - gx * 100003, N = []; for (const [u, v] of [[0, 0], [1, 0], [0, 1], [1, 1], [1, -1]]) N.push(...(G.get(key(gx + u, gy + v)) || []));
    for (const x of L) for (const y of N) { const p = E[x], q = E[y]; if (p.i === q.i || f(p.i) === f(q.i)) continue; if (Math.min(D(p.a, q), D(p.b, q), D(q.a, p), D(q.b, p)) <= TOL || X(p, q)) par[f(p.i)] = f(q.i); } }
  const M = new Map(); S.forEach((s, i) => { if (s.soft) return; const r = f(i); let c = M.get(r); if (!c) M.set(r, c = { ids: [], b: [Infinity, Infinity, -Infinity, -Infinity], len: 0 }); c.ids.push(i); s.P.forEach((p, k) => { c.b = [Math.min(c.b[0], p[0]), Math.min(c.b[1], p[1]), Math.max(c.b[2], p[0]), Math.max(c.b[3], p[1])]; if (k) c.len += Math.hypot(p[0] - s.P[k - 1][0], p[1] - s.P[k - 1][1]); }); });
  const L = [...M.values()], out = new Set(), big = Math.max(0, ...L.map(c => c.len));
  for (const c of L) { const w = c.b[2] - c.b[0], h = c.b[3] - c.b[1]; if (Math.min(w, h) < .8 || Math.max(w, h) > 7 || w * h < 1.5 || c.len === big || c.ids.some(i => S[i].arc)) continue;
    if (T.some(t => t.x > c.b[0] && t.x < c.b[2] && t.y > c.b[1] && t.y < c.b[3] && /^(PS|EPS|DS|MB|EV|ELV)\d*$|パイプ|吹抜|ｴﾚﾍﾞ|エレベ|昇降/i.test(t.t))) continue;
    /* 囲んだ広さ：3cm のマスに線を引いて、外から塗って残った所 */
    const R = .03, nx = Math.ceil(w / R) + 3, ny = Math.ceil(h / R) + 3, A = new Uint8Array(nx * ny); c.ids.forEach(i => { const P = S[i].P; for (let k = 1; k < P.length; k++) { const a = P[k - 1], b = P[k], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / (R * .5))); for (let t = 0; t <= n; t++) A[Math.floor((a[0] + (b[0] - a[0]) * t / n - c.b[0]) / R) + 1 + (Math.floor((a[1] + (b[1] - a[1]) * t / n - c.b[1]) / R) + 1) * nx] = 1; } });
    const st = [0]; A[0] = 2; let out2 = 0; while (st.length) { const z = st.pop(), x = z % nx, y = (z - x) / nx; out2++; if (x > 0 && !A[z - 1]) { A[z - 1] = 2; st.push(z - 1); } if (x < nx - 1 && !A[z + 1]) { A[z + 1] = 2; st.push(z + 1); } if (y > 0 && !A[z - nx]) { A[z - nx] = 2; st.push(z - nx); } if (y < ny - 1 && !A[z + nx]) { A[z + nx] = 2; st.push(z + nx); } }
    const inn = (nx * ny - out2) * R * R; if (inn < 1.5 || inn < w * h * .5) continue;
    const q = penStats(c.ids.flatMap(i => S[i].P.slice(1).map((b, k) => ({ a: S[i].P[k], b, ly: 'x' }))))[0]; if (q && q.long && q.wall / q.long > .45) continue;
    c.ids.forEach(i => out.add(i));
    /* 外した物の中におさまっている薄い塗りのふちも一緒に */
    S.forEach((s, i) => { if (s.soft && s.P.every(p => p[0] > c.b[0] - TOL && p[0] < c.b[2] + TOL && p[1] > c.b[1] - TOL && p[1] < c.b[3] + TOL)) out.add(i); }); }
  return out;
}
