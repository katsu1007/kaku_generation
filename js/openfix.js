/* 開口（扉・扉の無い開口）の見直し（画面に触らない。2026-12-26）。
 *
 * 前のKAKUの開口探しは「区画の形の辺に、壁の線が無い所」を開口にする。そのため
 *  - 引き戸・引違い戸：戸の線があるので開口にならず、壁から引けていなかった
 *  - 区画の形が斜めに切れた所・器具や家具の裏・壁の手前：壁があるのに「扉の無い開口」になっていた
 *  - 開き戸の、扉が開かない側の部屋：同じ所が「扉の無い開口」（天井まで引く）になっていた
 * ここでは、壁の2本線が切れて、両側が小口（こぐち。壁の端をふさぐ短い線）でふさがれた所を「開口の枠」として線から直に探し、
 * その中に描いてある線で、引き戸・窓・何も無い開口を分ける。
 *
 * 入る物：segs 図面の線（m）、faces 区画 [{i, poly}]、open 区画ごとの開口 { [i]: [{ty,len,a,b,n}] } */

const D2 = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
const q3 = v => Math.round(v * 1000) / 1000;
const pip = (x, y, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };

function grid(segs, CS = 1) {
  const G = new Map(), big = [];
  segs.forEach((s, k) => { if (!s) return; const x0 = Math.floor(Math.min(s[0], s[2]) / CS), x1 = Math.floor(Math.max(s[0], s[2]) / CS), y0 = Math.floor(Math.min(s[1], s[3]) / CS), y1 = Math.floor(Math.max(s[1], s[3]) / CS);
    if ((x1 - x0 + 1) * (y1 - y0 + 1) > 400) { big.push(k); return; }
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) { const key = x * 4194304 + y; let a = G.get(key); if (!a) G.set(key, a = []); a.push(k); } });
  return (x0, y0, x1, y1) => { const out = new Set(big); for (let x = Math.floor(x0 / CS); x <= Math.floor(x1 / CS); x++) for (let y = Math.floor(y0 / CS); y <= Math.floor(y1 / CS); y++) for (const k of G.get(x * 4194304 + y) || []) out.add(k); return out; };
}
const cover = iv => { iv.sort((a, b) => a[0] - b[0]); let c = 0, e = -1e9; for (const [a, b] of iv) if (b > e) { c += b - Math.max(a, e); e = b; } return c; };

/* 開口の枠を探す。戻り：[{ a, b（枠の真ん中の両端）, p, q（両面の線の両端：p=[p0,p1], q=[q0,q1]）, w 幅, t 壁の厚み, u 向き, v 厚みの向き（p→q）,
 *   lines 中の平行な線の本数, full 端から端までの線の本数, panel 戸の板の枚数, past 小口の先まで伸びた板か }] */
export function jambOpenings(segs = [], { minW = 0.45, maxW = 6.5, minT = 0.06, maxT = 0.35, tol = 0.012 } = {}) {
  const near = grid(segs), out = [], seen = new Set();
  const len = segs.map(s => (s ? Math.hypot(s[2] - s[0], s[3] - s[1]) : 0));
  /* 線の端を 2cm のマスに入れて引く（線の多い図面では、1m のマスだと家具の細かい線を全部見ることになって遅い） */
  const EG = new Map(), ek = v => Math.floor(v / 0.02); segs.forEach((s, k) => { if (!s || len[k] < 0.03) return; for (const e of [0, 2]) { const key = ek(s[e]) * 4194304 + ek(s[e + 1]); let a = EG.get(key); if (!a) EG.set(key, a = []); a.push(k * 2 + e / 2); } });
  /* 点 P から向き d へ伸びる、d と平行な線の長さ（壁の線の続き。無ければ 0） */
  const wallFrom = (P, d, skip) => { let best = 0; for (let x = ek(P[0] - tol); x <= ek(P[0] + tol); x++) for (let y = ek(P[1] - tol); y <= ek(P[1] + tol); y++) for (const v of EG.get(x * 4194304 + y) || []) { const k = v >> 1; if (k === skip || len[k] <= best) continue; const s = segs[k], e = v & 1 ? 2 : 0, o = 2 - e;
      if (Math.abs(s[e] - P[0]) > tol || Math.abs(s[e + 1] - P[1]) > tol) continue; if (((s[o] - s[e]) * d[0] + (s[o + 1] - s[e + 1]) * d[1]) / len[k] > 0.999) best = len[k]; } return best; };
  /* 点 P に、d と直角の長い線（50cm 以上＝壁）が付いているか */
  const crossAt = (P, d) => { for (const k of near(P[0] - 0.02, P[1] - 0.02, P[0] + 0.02, P[1] + 0.02)) { if (len[k] < 0.5) continue; const s = segs[k], ux = (s[2] - s[0]) / len[k], uy = (s[3] - s[1]) / len[k]; if (Math.abs(ux * d[0] + uy * d[1]) > 0.02) continue; const t = (P[0] - s[0]) * ux + (P[1] - s[1]) * uy; if (Math.abs((P[0] - s[0]) * -uy + (P[1] - s[1]) * ux) <= 0.02 && t > -0.02 && t < len[k] + 0.02) return true; } return false; };
  const caps = [];
  segs.forEach((s, k) => { if (!s || len[k] < minT || len[k] > maxT) return; const P = [s[0], s[1]], Q = [s[2], s[3]], v = [(Q[0] - P[0]) / len[k], (Q[1] - P[1]) / len[k]];
    /* 壁の両面の線が小口の両端から続く。片方が、直角の壁にぶつかる所（T字・角）で折れている時も小口と見る */
    for (const d of [[-v[1], v[0]], [v[1], -v[0]]]) { const p = wallFrom(P, d, k), q = wallFrom(Q, d, k); if (Math.max(p, q) < 0.08 && !(p && q && crossAt([P[0] + d[0] * p, P[1] + d[1] * p], d))) continue;   // 椅子などの小さい角は見ない（部屋の角ぎわの短い壁は、先に直角の壁がある）
      if (p && q || p && wallFrom(Q, v, k) || q && wallFrom(P, [-v[0], -v[1]], k)) caps.push({ k, P, Q, v, d: [-d[0], -d[1]], t: len[k] }); } });   // d：小口から開口の方を向く向き
  const C = 1, CG = new Map(); caps.forEach((c, i) => { const key = Math.floor(c.P[0] / C) + ':' + Math.floor(c.P[1] / C); let a = CG.get(key); if (!a) CG.set(key, a = []); a.push(i); });
  const pairs = [];
  caps.forEach((c, i) => { let best = null;
    /* 向かいの小口：同じ厚み・同じ線の上・こちらを向いている、で一番近い物 */
    const ex = c.P[0] + c.d[0] * maxW, ey = c.P[1] + c.d[1] * maxW, done = new Set();
    for (let gx = Math.floor((Math.min(c.P[0], ex) - 0.4) / C); gx <= Math.floor((Math.max(c.P[0], ex) + 0.4) / C); gx++) for (let gy = Math.floor((Math.min(c.P[1], ey) - 0.4) / C); gy <= Math.floor((Math.max(c.P[1], ey) + 0.4) / C); gy++) for (const j of CG.get(gx + ':' + gy) || []) {
      if (j === i || done.has(j)) continue; done.add(j); const o = caps[j]; if (o.d[0] * c.d[0] + o.d[1] * c.d[1] > -0.999 || Math.abs(o.t - c.t) > 0.03) continue;
      const same = o.v[0] * c.v[0] + o.v[1] * c.v[1] > 0, oP = same ? o.P : o.Q, oQ = same ? o.Q : o.P;
      const w = (oP[0] - c.P[0]) * c.d[0] + (oP[1] - c.P[1]) * c.d[1], off = Math.abs((oP[0] - c.P[0]) * c.v[0] + (oP[1] - c.P[1]) * c.v[1]), offQ = Math.abs((oQ[0] - c.Q[0]) * c.v[0] + (oQ[1] - c.Q[1]) * c.v[1]);
      if (w < minW || w > maxW || Math.max(off, offQ) > 0.03) continue; if (!best || w < best.w) best = { w, oP, oQ, j }; }
    /* 向かいが直角の壁の面（部屋の角ぎわの扉）：両面の線の先が、どちらも同じ直角の線に当たる */
    if (!best) { let bw = null; const fx = c.P[0] + c.d[0] * 2.2, fy = c.P[1] + c.d[1] * 2.2; for (const k of near(Math.min(c.P[0], fx) - 0.1, Math.min(c.P[1], fy) - 0.1, Math.max(c.P[0], fx) + 0.1, Math.max(c.P[1], fy) + 0.1)) { if (k === c.k || len[k] < c.t + 0.3) continue; const s = segs[k], dx = (s[2] - s[0]) / len[k], dy = (s[3] - s[1]) / len[k]; if (Math.abs(dx * c.d[0] + dy * c.d[1]) > 0.02) continue;
        const w = (s[0] - c.P[0]) * c.d[0] + (s[1] - c.P[1]) * c.d[1]; if (w < minW || w > 2.2) continue; const a = (s[0] - c.P[0]) * c.v[0] + (s[1] - c.P[1]) * c.v[1], b = (s[2] - c.P[0]) * c.v[0] + (s[3] - c.P[1]) * c.v[1]; if (Math.min(a, b) > 0.02 || Math.max(a, b) < c.t - 0.02) continue; if (bw == null || w < bw) bw = w; }
      if (bw != null) best = { w: bw, oP: [c.P[0] + c.d[0] * bw, c.P[1] + c.d[1] * bw], oQ: [c.Q[0] + c.d[0] * bw, c.Q[1] + c.d[1] * bw], corner: true }; }
    if (best) pairs.push({ c, ...best }); });
  for (const { c, w, oP, oQ, corner } of pairs) {
    const a = [(c.P[0] + c.Q[0]) / 2, (c.P[1] + c.Q[1]) / 2], b = [(oP[0] + oQ[0]) / 2, (oP[1] + oQ[1]) / 2], key = [a, b].map(p => p.map(v => Math.round(v * 50)).join()).sort().join('|'); if (seen.has(key)) continue;
    /* 中の線を調べる：開口の向き u に平行な線を、厚みの中の位置（o）と、区間（t1〜t2）で見る */
    const u = c.d, v = c.v, T = c.t, L = new Map(), face0 = [], face1 = []; let ends = 0, cross = 0, bars = 0, mid = 0, past = false; const P = [];
    for (const k of near(Math.min(c.P[0], c.Q[0], oP[0], oQ[0]) - 0.1, Math.min(c.P[1], c.Q[1], oP[1], oQ[1]) - 0.1, Math.max(c.P[0], c.Q[0], oP[0], oQ[0]) + 0.1, Math.max(c.P[1], c.Q[1], oP[1], oQ[1]) + 0.1)) {
      if (len[k] < 0.012) continue; const s = segs[k], t1 = (s[0] - c.P[0]) * u[0] + (s[1] - c.P[1]) * u[1], t2 = (s[2] - c.P[0]) * u[0] + (s[3] - c.P[1]) * u[1], o1 = (s[0] - c.P[0]) * v[0] + (s[1] - c.P[1]) * v[1], o2 = (s[2] - c.P[0]) * v[0] + (s[3] - c.P[1]) * v[1], lo = Math.min(t1, t2), hi = Math.max(t1, t2);
      if (Math.abs(t1 - t2) <= 0.004 && Math.abs((t1 + t2) / 2 - w / 2) <= 0.04 && Math.min(o1, o2) > 0 && Math.max(o1, o2) < T) mid++;   // 真ん中の短い区切り
      if (len[k] >= 0.5 && Math.abs(t1 - t2) <= 0.01 && lo > 0.05 && hi < w - 0.05 && Math.min(o1, o2) <= 0.02 && Math.max(o1, o2) >= T - 0.02) bars++;   // 間を直角に横切る長い線
      if (Math.abs(o1 - o2) <= 0.004 + len[k] * 0.01) { const o = (o1 + o2) / 2, ov = Math.min(hi, w) - Math.max(lo, 0); if (ov < 0.05) continue;
        if (Math.abs(o) <= 0.008) face0.push([Math.max(0, lo), Math.min(w, hi)]); else if (Math.abs(o - T) <= 0.008) face1.push([Math.max(0, lo), Math.min(w, hi)]); else if (o > 0 && o < T) P.push({ o, lo, hi }); }
      else if (Math.abs(t1 - t2) <= 0.004 && Math.min(o1, o2) > -0.005 && Math.max(o1, o2) < T + 0.005 && len[k] >= 0.015 && len[k] <= Math.min(0.09, T * 0.8)) { if (lo > -0.12 && lo < w + 0.12) ends++; if (lo > w + 0.02 || hi < -0.02) past = true; }
      else if (lo < w - 0.05 && hi > 0.05 && Math.min(o1, o2) < T * 0.4 && Math.max(o1, o2) > T * 0.6 && Math.min(o1, o2) > -0.5) cross++; }
    /* 壁の面の線が両面とも続いている＝壁（枠だけの所は今までの見方に任せる）。片面だけなら、壁に付けて置いた家具・板の線のことがあるので、中に戸や窓の線がある時は開口と見る */
    /* 枠を四角で閉じて描いた窓・引違い戸：両面の線が枠から枠までで切れていて（通しの壁の線ではない）、中に、枠から枠までの線か、半分ずつの板が左右に1枚ずつある */
    const c0 = cover(face0), c1 = cover(face1), inn = P.filter(p => p.o > 0.02 && p.o < T - 0.02 && p.lo > -0.02 && p.hi < w + 0.02), L0 = inn.filter(p => p.lo < 0.03 && p.hi > w * 0.42 && p.hi < w * 0.72), R0 = inn.filter(p => p.hi > w - 0.03 && p.lo < w * 0.58 && p.lo > w * 0.28);
    const pair = L0.some(p => R0.some(z => Math.abs(z.o - p.o) >= 0.006)), sash = inn.some(p => p.lo < 0.03 && p.hi > w - 0.03 && p.o > T * 0.2 && p.o < T * 0.8), shut = !corner && Math.min(c0, c1) > w * 0.95 && P.length === inn.length && inn.length <= 8 && (pair || sash);
    if (shut) { seen.add(key); out.push({ a: a.map(q3), b: b.map(q3), p: [c.P, oP], q: [c.Q, oQ], w: q3(w), t: q3(T), u, v, lines: P.length, full: 0, ends, cov: 1, past: false, cross, corner: false, shut: pair ? 'pair' : 'sash' }); continue; }
    if (Math.min(c0, c1) > w * 0.25 || (Math.max(c0, c1) > w * 0.25 && cover(P.map(p => [Math.max(0, p.lo), Math.min(w, p.hi)])) < w * 0.85)) continue;
    /* 片面の線と、その 2.5〜6cm 内側の線が、どちらも端から端まで通っている＝壁の間に立てた薄い仕切り板（ブースの板）。戸の板は面の線とは組にならない */
    if (Math.max(c0, c1) > w * 0.95 && P.some(p => p.lo > -0.02 && p.lo < 0.02 && p.hi > w - 0.02 && p.hi < w + 0.02 && (c0 > c1 ? p.o : T - p.o) >= 0.025 && (c0 > c1 ? p.o : T - p.o) <= 0.06) && P.filter(p => p.lo < 0.05 && p.hi > w - 0.05).length === 1) continue;
    /* 折れ戸：片面の小口の端から向かいの端まで、斜めの線がジグザグにつながっている */
    const fold = !P.length && [[c.P, oP], [c.Q, oQ]].some(([A, B]) => { let p = A, last = -1, t = 0; for (let n = 0; n < 10; n++) { let nx = null;
        for (let x = ek(p[0] - tol); x <= ek(p[0] + tol) && !nx; x++) for (let y = ek(p[1] - tol); y <= ek(p[1] + tol) && !nx; y++) for (const h of EG.get(x * 4194304 + y) || []) { const k = h >> 1, s = segs[k], e = h & 1 ? 2 : 0, o = 2 - e; if (k === last || len[k] < 0.12 || len[k] > 1.2 || Math.abs(s[e] - p[0]) > tol || Math.abs(s[e + 1] - p[1]) > tol) continue;
          const g = ((s[o] - s[e]) * u[0] + (s[o + 1] - s[e + 1]) * u[1]) / len[k]; if (g < 0.15 || g > 0.985) continue; nx = { p: [s[o], s[o + 1]], k, g: g * len[k] }; break; }
        if (!nx) return false; p = nx.p; last = nx.k; t += nx.g; if (D2(p, B) <= 0.03) return n >= 1; if (t > w + 0.05) return false; } return false; });
    /* 両引き戸（店の入口の自動ドアなど・2026-12-27）：左右の板が、同じ線の上で真ん中で突き合わせ（引違いの窓・戸は、板が前後にずれている）、真ん中に区切りがあり、壁の面の線は無い（窓は下枠の線がある） */
    const split = w >= 1 && w <= 4 && mid > 0 && Math.max(c0, c1) < w * 0.05 && P.filter(p => p.lo < 0.06 && Math.abs(p.hi - w / 2) <= 0.04 && P.some(z => Math.abs(z.o - p.o) <= 0.004 && z.hi > w - 0.06 && Math.abs(z.lo - w / 2) <= 0.04)).length >= 2 && !P.some(p => p.lo < 0.06 && p.hi > w - 0.06);
    seen.add(key); const full = [...new Set(P.filter(p => p.lo < 0.05 && p.hi > w - 0.05).map(p => Math.round(p.o * 200)))].length, cov = cover(P.map(p => [Math.max(0, p.lo), Math.min(w, p.hi)])) / w;
    out.push({ a: a.map(q3), b: b.map(q3), p: [c.P, oP], q: [c.Q, oQ], w: q3(w), t: q3(T), u, v, lines: P.length, full, ends, cov: q3(cov), past, cross, bars, corner: !!corner, ...(split ? { split } : {}), ...(pair ? { pair } : {}), ...(fold ? { fold } : {}) });
  }
  return out;
}

/* 枠の両側の区画。side 0 は p の側（−v の向き）、1 は q の側。横に5点・奥に4段見て、半分以上がその区画の中なら、その区画に面している */
function sides(J, faces, bb, deep = [0.08, 0.15, 0.25, 0.35]) {
  return [0, 1].map(k => { const [A, B] = k ? J.q : J.p, s = k ? 1 : -1, n = new Map(); let best = null;
    for (const r of [0.1, 0.3, 0.5, 0.7, 0.9]) { let hit = null; for (const o of deep) { const x = A[0] + (B[0] - A[0]) * r + J.v[0] * s * o, y = A[1] + (B[1] - A[1]) * r + J.v[1] * s * o;
        for (const f of faces) { const q = bb.get(f); if (x < q[0] || x > q[2] || y < q[1] || y > q[3]) continue; if (pip(x, y, f.poly) && (!hit || f.area < hit.area)) hit = f; } if (hit) break; }
      if (hit) n.set(hit, (n.get(hit) || 0) + 1); }
    for (const [f, c] of n) if (c >= 3 && (!best || c > best.c)) best = { f, c };
    return best ? best.f : null; });
}
/* 中の線の描き方から種類を決める：
 *   none 何も無い（開き戸・扉の無い開口）／slide 引き戸（戸の板の端の短い線がある）／window 窓（端から端までの線だけ） */
export function jambKind(J) {
  if (J.fold || J.split) return 'slide';   // 折れ戸も扉として引く
  if (J.shut) return 'window';
  if (J.corner && J.bars >= 2) return 'none';   // 端が角で、直角の長い線が2本以上横切っている＝ブースの仕切り板（戸の線に見えるのは、板の両面）（2026-12-27）
  if (!J.lines || J.cov < 0.3) return J.ends >= 2 && J.cov >= 0.3 ? 'slide' : 'none';
  if (J.ends >= 1 && J.cov >= 0.85) return J.full >= 3 && !J.past ? 'window' : 'slide';
  if (J.full >= 2 && J.cov >= 0.9) return 'window';
  if (J.pair && J.cov >= 0.85) return 'slide';   // 半分ずつの板が左右に1枚ずつ（引違い戸。板の端に短い線が無い描き方）
  return 'other';
}

/* 開き戸の円弧 [{c 吊元, m 円弧の真ん中, r}] ごとに、開いた板の向きと、閉まる所（吊元から円弧のもう一方の端まで）を決める。
 * 板＝吊元から半径と同じ長さの線があり、その先に何も続いていない方。閉まる所＝円弧の端の先に壁・仕切りが続いている方。両方そろった時だけ決める。
 * 戻り：[{ c, r, leaf 板の向き, u 閉まる向き, e 閉まった時の先 } | null]（扉の並びのまま。拾えていなかった両開きの片方は後ろに足す） */
export function doorClosings(doors = [], pool = []) {
  const near = grid(pool), len = pool.map(s => (s ? Math.hypot(s[2] - s[0], s[3] - s[1]) : 0)), Q = Math.PI / 2, more = [];
  return doors.map(q => { if (!q || !q.c || !q.m || !(q.r >= 0.35 && q.r <= 1.6)) return null; const [cx, cy] = q.c, g = Math.atan2(q.m[1] - cy, q.m[0] - cx); if (Math.hypot(q.m[0] - cx, q.m[1] - cy) < q.r * 0.8) return null;
    const K = [...near(cx - q.r * 1.2, cy - q.r * 1.2, cx + q.r * 1.2, cy + q.r * 1.2)], full = k => len[k] >= q.r * 0.85 && len[k] <= q.r * 1.12;
    /* 円弧の真ん中の点は数度ずれて読まれることがあるので、吊元から出る半径の長さの線に向きを合わせる */
    let turn = 0, best = 0.15; for (const k of K) { if (!full(k)) continue; const s = pool[k], d0 = Math.hypot(s[0] - cx, s[1] - cy), d1 = Math.hypot(s[2] - cx, s[3] - cy); if (Math.min(d0, d1) > 0.08) continue; const a = d0 <= d1 ? Math.atan2(s[3] - s[1], s[2] - s[0]) : Math.atan2(s[1] - s[3], s[0] - s[2]);
      for (const z of [g - Q / 2, g + Q / 2]) { const w = Math.atan2(Math.sin(a - z), Math.cos(a - z)); if (Math.abs(w) < Math.abs(best)) { best = w; turn = w; } } }
    const U = [g - Q / 2 + turn, g + Q / 2 + turn].map(z => [Math.cos(z), Math.sin(z)]);
    const on = (k, u) => { const s = pool[k], o = [0, 2].map(e => [(s[e] - cx) * u[0] + (s[e + 1] - cy) * u[1], (s[e] - cx) * -u[1] + (s[e + 1] - cy) * u[0]]); return { off: Math.max(Math.abs(o[0][1]), Math.abs(o[1][1])), lo: Math.min(o[0][0], o[1][0]), hi: Math.max(o[0][0], o[1][0]) }; };
    const line = U.map(u => K.some(k => { if (len[k] < q.r * 0.85 || len[k] > Math.max(q.r * 1.12, q.r + 0.15)) return false; const o = on(k, u); return o.off <= 0.06 && o.lo <= 0.08 && o.lo > -0.15 && Math.abs(o.hi - q.r) <= 0.08; }));   // 板の線は、枠の厚みの分（15cm まで）吊元の先まで描いてあることがある
    const wall = U.map(u => K.some(k => { if (!(len[k] >= 0.03)) return false; const o = on(k, u); return o.off <= 0.12 && o.lo >= q.r - 0.08 && o.lo <= q.r + 0.08 && o.hi >= q.r + 0.03; }));
    const thru = U.map(u => K.some(k => { if (!(len[k] >= q.r + 0.3)) return false; const o = on(k, u); return o.off <= 0.06 && o.lo <= 0.08 && o.hi >= q.r + 0.3; }));   // 扉の所も切らずに通して描いた壁の線（吊元から扉の先まで続く線）
    /* 回転窓：板の線が吊元を通り越して反対側へも伸びている（軸を中心に、片側は外・片側は内へ出る） */
    for (const n of [0, 1]) { let back = 0; for (const k of K) { if (len[k] <= q.r + 0.15 || len[k] > q.r * 2.1) continue; const o = on(k, U[n]); if (o.off <= 0.06 && Math.abs(o.hi - q.r) <= 0.08 && o.lo <= -0.15) back = Math.max(back, -o.lo); }
      if (back) { const u = U[1 - n]; return { c: q.c, r: q.r, leaf: U[n], u, e: [cx + u[0] * q.r, cy + u[1] * q.r], pivot: Math.min(back, q.r) }; } }
    /* 両開きなのに、読み取りがもう片方の円弧を拾っていない：閉まる方に半径の2倍の線（枠）があり、その先に同じ長さの板がある。もう片方の扉も足す */
    for (const n of [0, 1]) { if (!line[n] || wall[n]) continue; const u = U[1 - n], l = U[n], far = [cx + u[0] * q.r * 2, cy + u[1] * q.r * 2]; if (doors.some(z => z && z !== q && z.c && Math.hypot(z.c[0] - far[0], z.c[1] - far[1]) <= 0.15)) continue;
      if (!K.some(k => { if (Math.abs(len[k] - q.r * 2) > 0.1) return false; const o = on(k, u); return o.off <= 0.08 && Math.abs(o.lo) <= 0.08; })) continue;
      const leaf2 = [...near(far[0] - q.r, far[1] - q.r, far[0] + q.r, far[1] + q.r)].some(k => { if (!full(k)) return false; const s = pool[k], e = Math.hypot(s[0] - far[0], s[1] - far[1]) <= 0.1 ? 0 : Math.hypot(s[2] - far[0], s[3] - far[1]) <= 0.1 ? 2 : -1; if (e < 0) return false; const w = [s[2 - e] - s[e], s[3 - e] - s[e + 1]]; return (w[0] * l[0] + w[1] * l[1]) / len[k] > 0.99; }); if (!leaf2) continue;
      const e = [cx + u[0] * q.r, cy + u[1] * q.r]; more.push({ c: far, r: q.r, leaf: l, u: [-u[0], -u[1]], e }); return { c: q.c, r: q.r, leaf: l, u, e }; }
    let n = [0, 1].find(k => line[k] && !wall[k] && wall[1 - k]); if (n == null) n = [0, 1].find(k => line[k] && !wall[k] && !thru[k] && thru[1 - k]); const m = [0, 1].find(k => line[k] && !wall[k] && !line[1 - k]); if (n == null && m == null) return null; const u = U[1 - (n == null ? m : n)]; return { c: q.c, r: q.r, leaf: U[n == null ? m : n], u, e: [cx + u[0] * q.r, cy + u[1] * q.r], ...(n == null ? { alone: true } : {}) }; })
    /* 先に壁が続いていない物は、向かい合う扉と先どうしがぶつかる（両開き）時だけ決める */
    .map((q, i, L) => (q && q.alone && !L.some((z, j) => z && j !== i && !z.pivot && Math.hypot(z.e[0] - q.e[0], z.e[1] - q.e[1]) <= 0.08 && z.u[0] * q.u[0] + z.u[1] * q.u[1] < -0.98) ? null : q)).concat(more);
}

/* 扉ではない円弧：扉の板（吊元から出る、半径と同じ長さの線）が無く、同じ半径の円弧が、吊元どうし半径より近くにもう2つ以上ある物。
 * 丸い家具の輪郭（同じ半径の円弧をつないだ形）は、円弧の中心がどれも家具の中に集まる。扉の図には板の線があるので当てはまらない（正解付きの図面と本物の図面の扉 600枚あまりで、板の無い物は無かった） */
export function roundArcs(doors = [], pool = []) {
  const near = grid(pool), len = pool.map(s => (s ? Math.hypot(s[2] - s[0], s[3] - s[1]) : 0));
  const bare = doors.filter(q => { if (!q || !q.c || !(q.r > 0)) return false; const [x, y] = q.c, m = 0.1;
    for (const k of near(x - m, y - m, x + m, y + m)) { if (len[k] < q.r * 0.75 || len[k] > q.r * 1.2) continue; const s = pool[k]; if (Math.min(Math.hypot(s[0] - x, s[1] - y), Math.hypot(s[2] - x, s[3] - y)) <= 0.08) return false; } return true; });
  return bare.filter(q => bare.filter(z => z !== q && Math.abs(z.r - q.r) <= 0.02 && D2(z.c, q.c) > 0.05 && D2(z.c, q.c) < q.r).length >= 2);
}

/* 部屋のふちに無い開口を外す（2026-12-27）。壁から引くのは、部屋のふちの壁にある開口だけ（部屋の真ん中にある扉は、その壁の長さも数えていない）。
 *   1) 開口の両側（40cm 先）が、どちらも同じ区画の中（7割以上）：部屋の真ん中の扉・区画の形の切れ込みに付いた開口
 *   2) 「扉の無い開口」で、すぐ外（50cm まで）に、同じ区画の扉・開口が平行にあって半分以上重なる：同じ所を2回引いていた
 *   3) 同じ種類の、もっと長い扉・開口の中に9割以上入っている物
 * 手で直した区画（hand）は触らない。戻り：{ open, inner（1 の数）, twice（2 と 3 の数） } */
export function edgeOnly({ open = {}, faces = [] } = {}) {
  const F = (faces || []).filter(f => f && f.poly && f.poly.length >= 3), M = new Map(F.filter(f => !f.hand).map(f => [String(f.i), f])), out = {}; let inner = 0, twice = 0;
  Object.entries(open || {}).forEach(([k, rs]) => { const f = M.get(k), all = (rs || []).slice(); if (!f || !all.length) { out[k] = all; return; }
    const G = all.map(r => { if (!r || !r.a || !r.b) return null; const L = D2(r.a, r.b); return L > 0.05 ? { L, u: [(r.b[0] - r.a[0]) / L, (r.b[1] - r.a[1]) / L], m: [(r.a[0] + r.b[0]) / 2, (r.a[1] + r.b[1]) / 2] } : null; });
    const bad = new Set(), kids = F.filter(c => c !== f && c.area < f.area && pip(c.poly[0][0], c.poly[0][1], f.poly));   // 中に含む、ほかの部屋（事務室に囲まれた便所・EV）との境の扉は、ふちの扉
    all.forEach((r, i) => { const g = G[i]; if (!g || r.cut) return; let n = 0; for (let t = 1; t <= 9; t++) { const x = r.a[0] + g.u[0] * g.L * t / 10, y = r.a[1] + g.u[1] * g.L * t / 10; if ([0.4, -0.4].every(o => { const p = x - g.u[1] * o, q = y + g.u[0] * o; return pip(p, q, f.poly) && !kids.some(c => pip(p, q, c.poly)); })) n++; } if (n >= 7) { bad.add(r); inner++; } });
    all.forEach((r, i) => { const g = G[i]; if (!g || r.ty !== 'g' || r.cut || r.src || bad.has(r)) return;
      if (all.some((q, j) => { const h = G[j]; if (!h || q === r || bad.has(q) || Math.abs(g.u[0] * h.u[1] - g.u[1] * h.u[0]) > 0.26) return false; const dx = h.m[0] - g.m[0], dy = h.m[1] - g.m[1], o = Math.abs(dx * -g.u[1] + dy * g.u[0]), t = dx * g.u[0] + dy * g.u[1]; return o > 0.03 && o <= 0.5 && (!r.n || dx * r.n[0] + dy * r.n[1] > 0) && Math.min(g.L / 2, t + h.L / 2) - Math.max(-g.L / 2, t - h.L / 2) >= g.L * 0.5; })) { bad.add(r); twice++; } });
    /* 3) 同じ種類の長い方に9割以上入っている物（両開きの扉の片方が、もう1つ数えられていた） */
    all.forEach((r, i) => { const g = G[i]; if (!g || r.cut || bad.has(r)) return;
      if (all.some((q, j) => { const h = G[j]; if (!h || q === r || q.ty !== r.ty || bad.has(q) || h.L < g.L - 0.001 || (Math.abs(h.L - g.L) <= 0.001 && j > i) || Math.abs(g.u[0] * h.u[1] - g.u[1] * h.u[0]) > 0.26 || r.n && q.n && r.n[0] * q.n[0] + r.n[1] * q.n[1] < 0) return false; const dx = g.m[0] - h.m[0], dy = g.m[1] - h.m[1], o = Math.abs(dx * -h.u[1] + dy * h.u[0]), t = dx * h.u[0] + dy * h.u[1]; return o <= 0.2 && Math.min(h.L / 2, t + g.L / 2) - Math.max(-h.L / 2, t - g.L / 2) >= g.L * 0.9; })) { bad.add(r); twice++; } });
    out[k] = bad.size ? all.filter(r => !bad.has(r)) : all; });
  return { open: out, inner, twice };
}
/* 開口を見直す。戻り：{ open, add（足した引き戸などの数）, toDoor（扉の無い開口→扉）, drop（外した間違いの開口）, dropLen, windows: [{ i, len, a, b, wide }]（窓・外への引き戸の候補と、wide＝部屋の間の広い戸・ガラスの仕切り。壁からは引かない）,
 * found: [{ len, a, b }]（扉・開口と決めた枠） } */
export function fixOpenings({ open = {}, segs = [], faces = [], off = {}, doors = [], leaf = [] } = {}) {
  const F = (faces || []).filter(f => f && f.poly && f.poly.length >= 3), bb = new Map(F.map(f => { let a = [1e9, 1e9, -1e9, -1e9]; f.poly.forEach(p => { a = [Math.min(a[0], p[0]), Math.min(a[1], p[1]), Math.max(a[2], p[0]), Math.max(a[3], p[1])]; }); return [f, a]; }));
  const out = {}; Object.entries(open || {}).forEach(([k, rs]) => { out[k] = (rs || []).slice(); });
  const res = { open: out, add: 0, toDoor: 0, drop: 0, dropLen: 0, windows: [], found: [] };
  if (!segs.length || !F.length) return res;
  /* 開口 r が、枠 J の幅にどれだけ重なるか（重なった長さ）。枠の厚み＋25cm より離れた物・向きの違う物は 0 */
  const onJ = (r, J) => { if (!r || !r.a || !r.b) return 0; const L = D2(r.a, r.b); if (!(L > 0) || Math.abs(((r.b[0] - r.a[0]) * J.v[0] + (r.b[1] - r.a[1]) * J.v[1]) / L) > 0.2) return 0;
    const m = [(r.a[0] + r.b[0]) / 2 - J.a[0], (r.a[1] + r.b[1]) / 2 - J.a[1]]; if (Math.abs(m[0] * J.v[0] + m[1] * J.v[1]) > J.t / 2 + 0.25) return 0;
    const t1 = (r.a[0] - J.a[0]) * J.u[0] + (r.a[1] - J.a[1]) * J.u[1], t2 = (r.b[0] - J.a[0]) * J.u[0] + (r.b[1] - J.a[1]) * J.u[1]; return Math.max(0, Math.min(J.w, Math.max(t1, t2)) - Math.max(0, Math.min(t1, t2))); };
  /* 建物の外：「区画ではない」にした区画と、図の枠いっぱいの大きい区画（300㎡ 以上で、ほかの区画を2つ以上・広さの 1/5 以上か、5つ以上・15% 以上含む）は、部屋と見ない */
  const mid = f => { const q = bb.get(f); return isFinite(f.cx) && isFinite(f.cy) ? [f.cx, f.cy] : [(q[0] + q[2]) / 2, (q[1] + q[3]) / 2]; };
  const IN = F.filter(f => { if (off[f.i]) return false; if (!(f.area >= 300)) return true; const q = bb.get(f); let n = 0, a = 0; for (const g of F) { if (g === f || g.area > f.area) continue; const [x, y] = mid(g); if (x > q[0] && x < q[2] && y > q[1] && y < q[3] && pip(x, y, f.poly)) { n++; a += g.area; } } return !(n >= 2 && a >= f.area / 5 || n >= 5 && a >= f.area * 0.15); });
  /* 丸い家具（花台を囲むベンチなど）の輪郭の円弧を、扉と見間違えた所を外す（roundArcs） */
  const RA = leaf.length ? roundArcs(doors, leaf) : [];
  if (RA.length) Object.keys(out).forEach(i => { const n = out[i].length; out[i] = out[i].filter(r => !(r && r.ty === 'd' && r.a && r.b && RA.some(q => Math.hypot((r.a[0] + r.b[0]) / 2 - q.c[0], (r.a[1] + r.b[1]) / 2 - q.c[1]) <= q.r * 1.1))); res.round = (res.round || 0) + n - out[i].length; });
  /* 開き戸の「開いた板」の所に付いた扉を、閉まる所へ直す（ブースの扉が仕切り板に沿って開いている図で、板の所が扉になっていた） */
  const DC = doors.length && leaf.length ? doorClosings(RA.length ? doors.filter(q => !RA.includes(q)) : doors, leaf) : [];
  const along = (r, c, u, L) => { const l = D2(r.a, r.b); if (!(l > 0) || Math.abs(((r.b[0] - r.a[0]) * u[1] - (r.b[1] - r.a[1]) * u[0]) / l) > 0.25) return false; const m = [(r.a[0] + r.b[0]) / 2 - c[0], (r.a[1] + r.b[1]) / 2 - c[1]]; return Math.abs(m[0] * u[0] + m[1] * u[1] - L / 2) <= L * 0.35 && Math.abs(m[0] * -u[1] + m[1] * u[0]) <= 0.3; };
  const PV = []; DC.forEach(q => { if (!q || !q.pivot) return; const at = r => r && r.ty === 'd' && r.a && r.b && (along(r, q.c, q.u, q.r) || along(r, q.c, q.leaf, q.r));
    const A = [q.c[0] - q.u[0] * q.pivot, q.c[1] - q.u[1] * q.pivot], v = [-q.u[1], q.u[0]], J = { p: [A, q.e], q: [A, q.e], v }; let S = sides(J, IN, bb, [0.15, 0.25, 0.35]); if (!S[0] && !S[1]) S = sides(J, IN, bb, [0.5, 0.65, 0.8, 0.95, 1.1]); if (S[0] && S[1]) return;   // 両側が部屋の物は、窓と言い切れないので今のまま
    Object.keys(out).forEach(i => { const n = out[i].length; out[i] = out[i].filter(r => !at(r)); res.pivot = (res.pivot || 0) + n - out[i].length; }); const f = S[0] || S[1]; if (!f) return;
    const w = { i: f.i, len: Math.round((q.r + q.pivot) * 1000) / 1000, a: A.map(q3), b: q.e.map(q3) }; if (!PV.some(z => D2(z.a, w.a) < 0.2 && D2(z.b, w.b) < 0.2 || D2(z.a, w.b) < 0.2 && D2(z.b, w.a) < 0.2)) PV.push(w); });
  DC.forEach(q => { if (!q || q.pivot) return; let moved = 0;
    Object.keys(out).forEach(i => { const bad = out[i].filter(r => r && r.ty === 'd' && r.a && r.b && along(r, q.c, q.leaf, q.r) && !DC.some(z => z && along(r, z.c, z.u, z.r))); if (bad.length) { moved += bad.length; out[i] = out[i].filter(r => !bad.includes(r)); } });
    if (!moved) return; res.moved = (res.moved || 0) + moved;
    if (Object.values(out).some(rs => rs.some(r => r && r.ty === 'd' && r.a && r.b && along(r, q.c, q.u, q.r)))) return;   // 閉まる所にも、もう扉がある
    const v = [-q.u[1], q.u[0]], S = sides({ p: [q.c, q.e], q: [q.c, q.e], v }, IN, bb); if (S[0] === S[1]) return;
    S.forEach((f, k) => { if (!f) return; (out[f.i] = out[f.i] || []).push({ ty: 'd', len: Math.round(q.r * 100) / 100, a: q.c.map(q3), b: q.e.map(q3), n: (k ? [-v[0], -v[1]] : v).map(q3), src: 'leaf' }); }); });
  const face = J => { const S = sides(J, IN, bb), kind = J.shut === 'pair' && S[0] && S[1] ? 'slide' : jambKind(J); if (kind !== 'window' || S[0] || S[1]) return { ...J, kind, s: S };
    const Z = sides(J, IN, bb, [0.5, 0.65, 0.8, 0.95, 1.1]); return { ...J, kind, s: Z[0] && Z[1] ? S : Z }; };   // 窓の前に椅子や棚が付けて描いてあって、部屋の床が窓の際まで来ていない時は、もう少し奥まで見る
  const JS = jambOpenings(segs).map(face).filter(J => J.s[0] !== J.s[1]);   // 両側が同じ区画（部屋の中の家具・柱）と、どちらも区画でない所は外す
  /* 枠の角を吊元にして、枠の幅と同じ半径の円弧がある＝開き戸（枠の中に戸の線があって引き戸・窓に見える時も） */
  const arcAt = J => J.kind !== 'window' && doors.some(q => q && q.c && Math.abs(q.r - J.w) <= J.w * 0.12 && [...J.p, ...J.q].some(e => D2(e, q.c) <= 0.08))
    || DC.reduce((s, q) => s + (((q) => { if (!q || q.pivot || q.r < J.w * 0.3 || Math.abs(q.u[0] * J.v[0] + q.u[1] * J.v[1]) > 0.1) return false; const m = [(q.c[0] + q.e[0]) / 2 - J.a[0], (q.c[1] + q.e[1]) / 2 - J.a[1]], t = m[0] * J.u[0] + m[1] * J.u[1]; return Math.abs(m[0] * J.v[0] + m[1] * J.v[1]) <= J.t / 2 + 0.1 && t - q.r / 2 > -0.1 && t + q.r / 2 < J.w + 0.1; })(q) ? q.r : 0), 0) >= J.w * 0.6;   // 閉まる所が決まった扉が、枠の中に納まっている（両開きは2枚の幅を足す。枠が扉よりずっと広い所は、枠ではない）
  for (const J of JS) { const runs = f => (f && out[f.i]) || [];
    const has = k => J.s[k] ? runs(J.s[k]).filter(r => onJ(r, J) >= (J.corner ? 0.7 * Math.max(J.w, +r.len || D2(r.a, r.b)) : 0.5 * Math.min(J.w, +r.len || D2(r.a, r.b)))) : [], h = [has(0), has(1)], door = h.flat().some(r => r.ty === 'd') || arcAt(J);
    if (h.flat().length && door && !h.flat().some(r => (+r.len || 0) >= J.w * 0.6)) continue;   // 枠が扉よりずっと広い＝扉と、ほかの何かが並んでいる所
    const inside = J.s[0] && J.s[1];
    if (J.kind === 'window' && !door) {   // 窓：壁から引かない。間違って「扉の無い開口」になっていた所は外し、候補にだけ出す
      [0, 1].forEach(k => { if (!h[k].length) return; const f = J.s[k]; out[f.i] = runs(f).filter(r => !(r.ty === 'g' && h[k].includes(r))); h[k].forEach(r => { if (r.ty === 'g') { res.drop++; res.dropLen += +r.len || 0; } }); });
      const k = J.s[0] ? 0 : 1; if (!inside && J.s[k]) res.windows.push({ i: J.s[k].i, len: J.w, a: J.a, b: J.b }); continue; }
    if (J.kind === 'other') continue;
    if (J.corner && !door && !(J.kind === 'slide' && (J.full >= 2 || J.past || J.pair)) && !h[0].concat(h[1]).length) continue;   // 向かいが直角の壁の物は、柱と壁の間・ブースの板でも同じ形になるので、戸の板がはっきりしている時だけ
    /* 引き戸：両側が部屋で、幅 2.8m までなら扉。片側が外の物は（1枚の戸の板が小口の先＝戸袋まで伸びている物のほかは）引違いの窓と、広い物はガラスの間仕切りと区別が付かないので、候補にだけ出す */
    if (J.kind === 'slide' && !door && !J.split && (!inside && !(J.past && J.full === 2 && J.lines <= 3) || J.w > 2.8)) { const k = J.s[0] ? 0 : 1; if (J.s[k]) res.windows.push({ i: J.s[k].i, len: J.w, a: J.a, b: J.b, ...(inside ? { wide: true } : {}) }); continue; }
    const ty = J.kind === 'slide' || door ? 'd' : 'g';
    if (ty === 'g' && J.w > 2 && J.bars >= 2) continue;   // 間を、直角の線（廊下の両側の壁など）が2本以上横切っている＝向かい合う壁の端が、たまたま一直線に並んだだけ（2026-12-27）
    J.ok = true; res.found.push({ len: J.w, a: J.a, b: J.b });
    if (ty === 'g' && !inside) continue;   // 外への何も無い開口は、今までの見つけ方に任せる
    [0, 1].forEach(k => { const f = J.s[k]; if (!f) return; const d0 = h[k].find(r => r.ty === 'd'); if (d0 && (+d0.len || 0) >= J.w * 0.7) return;
      const n = k ? [-J.v[0], -J.v[1]] : [J.v[0], J.v[1]], e = k ? J.q : J.p, run = { ty, len: Math.round(J.w * 100) / 100, a: e[0].map(q3), b: e[1].map(q3), n: n.map(q3), src: 'jamb' };
      if (ty === 'g' && J.corner) return;   // 向かいが直角の壁の「何も無い所」は、壁の端と家具の間でも同じ形になるので、足さない
      if (h[k].length) { if (ty === 'g') return; if (!d0) res.toDoor++; out[f.i] = runs(f).filter(r => !h[k].includes(r)); } else res.add++;
      (out[f.i] = out[f.i] || []).push(run); }); }
  /* 閉まる所が決まった開き戸で、まだどの開口にもなっていない部屋の側に、扉を足す（両開きの片方・ブースの外側など） */
  const cov = (r, q) => { const L = D2(r.a, r.b), v = [-q.u[1], q.u[0]]; if (!(L > 0) || Math.abs((r.b[0] - r.a[0]) * v[0] + (r.b[1] - r.a[1]) * v[1]) > L * 0.25) return 0; const m = [(r.a[0] + r.b[0]) / 2 - q.c[0], (r.a[1] + r.b[1]) / 2 - q.c[1]], t = m[0] * q.u[0] + m[1] * q.u[1]; return Math.abs(m[0] * v[0] + m[1] * v[1]) > 0.35 ? 0 : Math.max(0, Math.min(q.r, t + L / 2) - Math.max(0, t - L / 2)); };
  DC.forEach(q => { if (!q || q.pivot) return; const v = [-q.u[1], q.u[0]], S = sides({ p: [q.c, q.e], q: [q.c, q.e], v }, IN, bb); if (S[0] === S[1]) return;
    /* 区画の形が扉の所で三角に切れていると、1枚の扉が半分ずつ2つに割れたり、短く出たりする。扉の幅（円弧の半径）の1つにそろえる（2026-12-27） */
    S.forEach((f, k) => { if (!f || !out[f.i]) return; const part = out[f.i].filter(r => { if (!r || r.ty !== 'd' || r.src || !r.a || !r.b) return false; const L = D2(r.a, r.b), m = [(r.a[0] + r.b[0]) / 2 - q.c[0], (r.a[1] + r.b[1]) / 2 - q.c[1]], t = m[0] * q.u[0] + m[1] * q.u[1], o = Math.abs(m[0] * v[0] + m[1] * v[1]);
        return L <= q.r * 1.1 && t > 0 && t < q.r && o <= Math.min(0.35, q.r * 0.5) && Math.abs((r.b[0] - r.a[0]) * v[0] + (r.b[1] - r.a[1]) * v[1]) <= L * 0.75; });
      if (!part.length || part.length === 1 && D2(part[0].a, part[0].b) >= q.r - 0.03) return;
      out[f.i] = out[f.i].filter(r => !part.includes(r)); res.whole = (res.whole || 0) + 1; if (out[f.i].some(r => r && r.ty === 'd' && r.a && r.b && cov(r, q) > q.r * 0.6)) return;   // 枠からも見つけてある扉
      out[f.i].push({ ty: 'd', len: Math.round(q.r * 100) / 100, a: q.c.map(q3), b: q.e.map(q3), n: (k ? [-v[0], -v[1]] : v).map(q3), src: 'leaf' }); });
    S.forEach((f, k) => { if (!f || (out[f.i] || []).some(r => r && r.a && r.b && cov(r, q) > q.r * 0.3)) return; res.add++; (out[f.i] = out[f.i] || []).push({ ty: 'd', len: Math.round(q.r * 100) / 100, a: q.c.map(q3), b: q.e.map(q3), n: (k ? [-v[0], -v[1]] : v).map(q3), src: 'leaf' }); }); });
  /* そろえた扉（leaf）に8割以上重なる、元の扉の切れ端を外す（並んだ2枚の扉の間に、両方にまたがって出ていた物など） */
  if (res.whole) Object.keys(out).forEach(i => { const LF = out[i].filter(r => r && r.src === 'leaf'); if (!LF.length) return; out[i] = out[i].filter(r => { if (!r || r.ty !== 'd' || r.src || !r.a || !r.b) return true; let n = 0;
    for (let t = 1; t <= 9; t++) { const x = r.a[0] + (r.b[0] - r.a[0]) * t / 10, y = r.a[1] + (r.b[1] - r.a[1]) * t / 10; if (LF.some(z => { const L = D2(z.a, z.b), ux = (z.b[0] - z.a[0]) / L, uy = (z.b[1] - z.a[1]) / L, p = (x - z.a[0]) * ux + (y - z.a[1]) * uy; return p >= -0.02 && p <= L + 0.02 && Math.abs((x - z.a[0]) * -uy + (y - z.a[1]) * ux) <= 0.3; })) n++; }
    return n < 8; }); });
  PV.forEach(w => { const m = [(w.a[0] + w.b[0]) / 2, (w.a[1] + w.b[1]) / 2], k = res.windows.findIndex(z => D2([(z.a[0] + z.b[0]) / 2, (z.a[1] + z.b[1]) / 2], m) <= 0.5); if (k < 0) res.windows.push(w); });
  /* 間違いの「扉の無い開口」を外す：枠で裏付けられた物は残す */
  const near = grid(segs), len = segs.map(s => (s ? Math.hypot(s[2] - s[0], s[3] - s[1]) : 0)), good = JS.filter(J => J.ok);
  const falseGap = (r, i) => { const L = D2(r.a, r.b); if (!(L > 0) || !r.n) return false; const ux = (r.b[0] - r.a[0]) / L, uy = (r.b[1] - r.a[1]) / L, K = [...near(Math.min(r.a[0], r.b[0]) - 0.6, Math.min(r.a[1], r.b[1]) - 0.6, Math.max(r.a[0], r.b[0]) + 0.6, Math.max(r.a[1], r.b[1]) + 0.6)];
    if (good.some(J => onJ(r, J) >= L * 0.5)) return false;
    /* 1) 斜め：端のそば（40cm）の長い線（30cm 以上）の、どれとも平行でない（区画の形の角が斜めに切れた所） */
    const par = K.some(k => { if (len[k] < 0.3) return false; const s = segs[k]; if (Math.abs((s[2] - s[0]) * uy - (s[3] - s[1]) * ux) / len[k] > 0.045) return false;
      return [r.a, r.b].some(p => { const t = Math.max(0, Math.min(1, ((p[0] - s[0]) * (s[2] - s[0]) + (p[1] - s[1]) * (s[3] - s[1])) / (len[k] * len[k]))); return Math.hypot(s[0] + (s[2] - s[0]) * t - p[0], s[1] + (s[3] - s[1]) * t - p[1]) <= 0.4; }); });
    if (!par) return 'skew';
    /* 2) 外側 25cm までに、開口に沿った線（壁・器具の裏）が 2割以上ある */
    const iv = []; for (const k of K) { if (len[k] < 0.05) continue; const s = segs[k], o1 = (s[0] - r.a[0]) * r.n[0] + (s[1] - r.a[1]) * r.n[1], o2 = (s[2] - r.a[0]) * r.n[0] + (s[3] - r.a[1]) * r.n[1]; if (Math.min(o1, o2) < -0.02 || Math.max(o1, o2) > 0.25 || Math.abs(o1 - o2) > len[k] * 0.2) continue;
      const t1 = (s[0] - r.a[0]) * ux + (s[1] - r.a[1]) * uy, t2 = (s[2] - r.a[0]) * ux + (s[3] - r.a[1]) * uy, lo = Math.max(0, Math.min(t1, t2)), hi = Math.min(L, Math.max(t1, t2)); if (hi > lo) iv.push([lo, hi]); }
    if (cover(iv) >= L * 0.2) return 'front';
    /* 3) 同じ区画の「扉の無い開口」どうしが、35cm までのすき間をはさんで背中合わせ（ブースの板などの所で形が割れただけ） */
    if ((out[i] || []).some(q => q !== r && q.ty === 'g' && q.n && q.n[0] * r.n[0] + q.n[1] * r.n[1] < -0.98 && (() => { const m = [(q.a[0] + q.b[0]) / 2 - r.a[0], (q.a[1] + q.b[1]) / 2 - r.a[1]], o = m[0] * r.n[0] + m[1] * r.n[1]; if (o < 0 || o > 0.35) return false; const t1 = (q.a[0] - r.a[0]) * ux + (q.a[1] - r.a[1]) * uy, t2 = (q.b[0] - r.a[0]) * ux + (q.b[1] - r.a[1]) * uy; return Math.min(L, Math.max(t1, t2)) - Math.max(0, Math.min(t1, t2)) >= L * 0.7; })())) return 'slit';
    return false; };
  Object.keys(out).forEach(i => { const bad = new Set(out[i].filter(r => r && r.ty === 'g' && r.a && r.b && r.src !== 'jamb' && falseGap(r, i))); if (!bad.size) return; bad.forEach(r => { res.drop++; res.dropLen += +r.len || 0; }); out[i] = out[i].filter(r => !bad.has(r)); });
  res.dropLen = Math.round(res.dropLen * 100) / 100;
  return res;
}

/* 窓の候補を、面している部屋の「窓（寸法で入れる）」に入れる。高さは平面図に書いていないので、人が決めた h（mm）。押し直すと、前に入れた分を入れ替える（手で足した窓・3Dの窓は残す）。戻り：{ n 窓の数, rooms 部屋の数 } */
export function windowsToRooms(rooms = [], cand = [], h = 0) {
  let n = 0, k = 0; if (!(h > 0)) return { n, rooms: k };
  rooms.forEach(r => { if (Array.isArray(r.windows)) r.windows = r.windows.filter(w => !w.fromDwg); });
  rooms.filter(r => r.src === 'plan').forEach(r => { const ids = new Set((r.faces || []).map(String)), m = new Map(); cand.filter(c => !c.wide && ids.has(String(c.i))).forEach(c => { const w = Math.round(c.len * 1000 / 5) * 5; m.set(w, (m.get(w) || 0) + 1); });
    if (!m.size) return; r.windows = r.windows || []; k++; [...m].sort((a, b) => b[0] - a[0]).forEach(([w, c]) => { r.windows.push({ w, h, n: c, fromDwg: true }); n += c; }); });
  return { n, rooms: k };
}
