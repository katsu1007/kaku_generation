/* 同じ形のくり返しで椅子を拾う（かつ「イスもちょこちょこ拾えてないし」・2026-12-27）。
 * 椅子の線が隣の椅子やテーブルの線とくっつくと、線の集まりが「椅子2つ」「椅子とテーブル」になって、形の判定に通らない。
 * 図面の椅子は同じ絵の写しなので、1つでもちゃんと拾えた椅子があれば、その線を型紙にして、
 * 向き（回す・裏返す）を変えながら図面の中の同じ絵を探す。型紙の線の長さの 9割以上がそろった所だけ椅子とする。
 * 見つけた物は家具の候補の後ろに copy の印を付けて足す（部屋・開口の計算が全部済んだ後なので、㎡は変わらない）。 */

const q3 = v => Math.round(v * 1000) / 1000, len = s => Math.hypot(s[2] - s[0], s[3] - s[1]);
const EPS = 0.006;   // 位置のずれをここまで許す（m）

/* 線の真ん中を 2cm のマスに入れて、同じ線があるかを早く調べる */
function midIndex(S) {
  const C = 0.02, G = new Map();
  S.forEach((s, i) => { if (!s) return; const k = Math.floor((s[0] + s[2]) / 2 / C) * 1000003 + Math.floor((s[1] + s[3]) / 2 / C); let a = G.get(k); if (!a) G.set(k, a = []); a.push(i); });
  /* 真ん中が (x,y) から e 以内で、長さ L・向き (ux,uy) の線の番号。all の時は全部、そうでなければ初めの1本（無ければ -1） */
  return (x, y, L, ux, uy, e = EPS, all = false) => { const a = Math.floor((x - e) / C), b = Math.floor((x + e) / C), c = Math.floor((y - e) / C), d = Math.floor((y + e) / C), o = [];
    for (let i = a; i <= b; i++) for (let j = c; j <= d; j++) for (const n of G.get(i * 1000003 + j) || []) { const s = S[n], l = len(s);
      if (Math.abs(l - L) > EPS || Math.hypot((s[0] + s[2]) / 2 - x, (s[1] + s[3]) / 2 - y) > e) continue;
      if (l > 0.02 && Math.abs((s[2] - s[0]) * uy - (s[3] - s[1]) * ux) / l > 0.12) continue;
      if (!all) return n; o.push(n); }
    return all ? o : -1; };
}

/* 端点の近さで線をまとまりに分ける */
function groupSegs(S, ids, tol = 0.045) {
  const par = new Map(ids.map(i => [i, i])), find = a => { while (par.get(a) !== a) { par.set(a, par.get(par.get(a))); a = par.get(a); } return a; }, G = new Map();
  for (const i of ids) for (const [x, y] of [[S[i][0], S[i][1]], [S[i][2], S[i][3]]]) { const a = Math.floor(x / tol), b = Math.floor(y / tol);
    for (let u = a - 1; u <= a + 1; u++) for (let v = b - 1; v <= b + 1; v++) for (const [ox, oy, oi] of G.get(u + ':' + v) || []) if ((ox - x) ** 2 + (oy - y) ** 2 <= tol * tol) { const p = find(i), q = find(oi); if (p !== q) par.set(p, q); }
    const k = a + ':' + b; let g = G.get(k); if (!g) G.set(k, g = []); g.push([x, y, i]); }
  const o = new Map(); for (const i of ids) { const r = find(i); if (!o.has(r)) o.set(r, []); o.get(r).push(i); }
  return [...o.values()];
}
const boxOf = (S, ids) => { let b = [Infinity, Infinity, -Infinity, -Infinity]; for (const i of ids) { const s = S[i]; b = [Math.min(b[0], s[0], s[2]), Math.min(b[1], s[1], s[3]), Math.max(b[2], s[0], s[2]), Math.max(b[3], s[1], s[3])]; } return b; };
const over = (a, b) => { const x = Math.min(a[2], b[2]) - Math.max(a[0], b[0]), y = Math.min(a[3], b[3]) - Math.max(a[1], b[1]); return x <= 0 || y <= 0 ? 0 : x * y / Math.min((a[2] - a[0]) * (a[3] - a[1]), (b[2] - b[0]) * (b[3] - b[1])); };

/* 四角の中にすっぽり入る線の番号 */
function insideOf(S, b, e = 0.004) { const o = []; S.forEach((s, i) => { if (s && Math.min(s[0], s[2]) >= b[0] - e && Math.max(s[0], s[2]) <= b[2] + e && Math.min(s[1], s[3]) >= b[1] - e && Math.max(s[1], s[3]) <= b[3] + e) o.push(i); }); return o; }

/* segs：図面の線（m）。seeds：ちゃんと椅子と拾えた物 [{ b, n, j }]（n は線の数、j は家具の候補の番号）。taken：もう椅子として出ている四角。
 * 返す物：[{ b, seed }]（seed は型紙にした物の j） */
export function shapeCopies(segs, seeds, taken = []) {
  const S = segs || [], out = []; if (!(seeds || []).length) return out;
  const done = taken.map(b => b.slice()), hit = midIndex(S), sig = new Set();
  const byLen = new Map(); S.forEach((s, i) => { if (!s) return; const L = len(s); if (L < 0.03 || L > 1.2) return; const k = Math.round(L * 500); let a = byLen.get(k); if (!a) byLen.set(k, a = []); a.push(i); });
  const near = L => { const k = Math.round(L * 500), o = []; for (let i = k - 2; i <= k + 2; i++) for (const n of byLen.get(i) || []) if (Math.abs(len(S[n]) - L) <= 0.003) o.push(n); return o; };
  (seeds || []).forEach((q, j) => {
    const w = q.b[2] - q.b[0], h = q.b[3] - q.b[1];
    if (Math.min(w, h) < 0.3 || Math.max(w, h) > 1.0 || (q.n || 0) < 12) return;            // 線の少ない四角は、どこにでもあるので型紙にしない
    const ins = insideOf(S, q.b), M = groupSegs(S, ins).sort((a, b) => b.length - a.length)[0]; if (!M || M.length < 12 || M.length < (q.n || 0) * 0.8) return;
    const T = M.map(i => { const s = S[i], L = len(s); return { x: (s[0] + s[2]) / 2, y: (s[1] + s[3]) / 2, L, ux: (s[2] - s[0]) / L, uy: (s[3] - s[1]) / L, i }; }).filter(t => t.L > 0.004), all = T.reduce((a, t) => a + t.L, 0);
    const key = T.length + ':' + T.map(t => Math.round(t.L * 200)).sort((a, b) => a - b).join(','); if (sig.has(key)) return; sig.add(key);   // 同じ絵は1回だけ
    /* 手がかりの線：3cm 以上で、図面の中に同じ長さの線がいちばん少ない物 */
    const A = T.filter(t => t.L >= 0.03).map(t => ({ t, c: near(t.L) })).sort((a, b) => a.c.length - b.c.length || b.t.L - a.t.L)[0]; if (!A || A.c.length > 4000) return;
    /* 向きは、手がかりの線と、そこからいちばん離れた線の2本で決める（短い線1本だと、座標の 1mm の丸めで角度が傾いて反対側がずれる） */
    const a = A.t, e = T.filter(t => t.L >= 0.03).reduce((p, t) => { const g = Math.hypot(t.x - a.x, t.y - a.y); return g > p.g ? { t, g } : p; }, { t: null, g: 0.2 }); if (!e.t) return;
    const O = [...T].sort((p, r) => r.L - p.L), cx = (q.b[0] + q.b[2]) / 2, cy = (q.b[1] + q.b[3]) / 2;
    for (const n of A.c) { const s = S[n], L = len(s), mx = (s[0] + s[2]) / 2, my = (s[1] + s[3]) / 2, vx = (s[2] - s[0]) / L, vy = (s[3] - s[1]) / L;
      for (const sg of [1, -1]) for (const f of [1, -1]) {
        /* 型紙の手がかりの線を、この線に重ねる回し方（f=-1 は裏返し） */
        const ax = a.ux, ay = a.uy * f, bx = vx * sg, by = vy * sg; let c = ax * bx + ay * by, d = ax * by - ay * bx;
        const mv = (x, y) => { const u = x - a.x, v = (y - a.y) * f; return [mx + u * c - v * d, my + u * d + v * c]; };
        const p = mv(cx, cy); if (done.some(z => Math.hypot((z[0] + z[2]) / 2 - p[0], (z[1] + z[3]) / 2 - p[1]) < 0.05)) continue;   // もう椅子として出ている所
        const ex = e.t.x - a.x, ey = (e.t.y - a.y) * f, [fx, fy] = mv(e.t.x, e.t.y), far = hit(fx, fy, e.t.L, e.t.ux * c - e.t.uy * f * d, e.t.ux * d + e.t.uy * f * c, 0.02, true);
        for (const m2 of far) { const z = S[m2], gx = (z[0] + z[2]) / 2 - mx, gy = (z[1] + z[3]) / 2 - my, g = Math.hypot(gx, gy); if (Math.abs(g - e.g) > EPS) continue;
          c = (ex * gx + ey * gy) / (g * e.g); d = (ex * gy - ey * gx) / (g * e.g);
          let got = 0, left = all; const use = [];
          for (const t of O) { const [x, y] = mv(t.x, t.y), v = t.uy * f, m = hit(x, y, t.L, t.ux * c - v * d, t.ux * d + v * c); left -= t.L; if (m >= 0) { got += t.L; use.push(m); } if (got + left < all * 0.9) break; }
          if (got < all * 0.9) continue;
          const b = boxOf(S, use); if (done.some(w => over(w, b) > 0.5)) break;
          done.push(b); out.push({ b: b.map(q3), seed: q.j == null ? j : q.j }); break; }
      } }
  });
  return out;
}
