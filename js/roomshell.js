/* 壁の内側いっぱいの床と、まわりの長さ（かつ・2026-12-11「壁の内側は全部床」）。画面に触らない。
 *
 * 読み取りの区画は、机・棚・便器・洗面台などの線でも床が切れる。そのため
 *   ・床：家具・器具の下や裏が抜ける（少ない）
 *   ・まわり：家具・器具の出っ張りをなぞるので、壁・巾木の長さが長く出る（正解付きの図面で ±5% に入ったのは 90室のうち 34室だけだった）
 * ここでは、壁だけを仕切りにして、部屋の区画を壁の内側まで広げ、その形から広さとまわりを出す。
 *
 * やり方
 *   1. 壁の帯を決める（wallBands）：6〜40cm 離れた平行な2本線。間に別の平行な線がある組・家具や器具の箱の中の組・つながった大きさが 2m に満たない組は使わない。
 *      1本の線は片側だけが壁の中なので、長く重なる組から決めて、同じ線の反対側に来る組は使わない。扉・窓で切れた所（2.8m まで）は、帯の続きとして壁の厚みの中と見る
 *   2. 部屋の区画・ほかの区画・壁の帯・開口の線・残りの線をマスに描き、空いた所を線で囲まれたかけらに分ける
 *      壁の角の柱（columnBoxes）も床に足さない
 *   3. かけらを、線1本をはさんで部屋に接していれば床に足す。外・大きい所・ほかの部屋に多く接する所・壁の厚みの中（細くて、向こうがほかの部屋か外）は足さない
 *   4. 床にはさまれた線、床に囲まれた台、家具と家具の間も床にする。広さは、壁の線に接するふちの半マスを足す。まわりは、その形の外まわり（柱などの穴は数えない）
 * 区画の中をどう分けるか（どこまでが1つの部屋か）は変えない。 */
import { traceCells } from './openmerge.js';

const pip = (x, y, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
const sArea = P => { let t = 0; for (let i = 0, j = P.length - 1; i < P.length; j = i++) t += (P[j][0] + P[i][0]) * (P[j][1] - P[i][1]); return t / 2; };
const ringLen = P => P.reduce((s, p, i) => { const q = P[(i + 1) % P.length]; return s + Math.hypot(q[0] - p[0], q[1] - p[1]); }, 0);
const bbOf = P => P.reduce((q, p) => [Math.min(q[0], p[0]), Math.min(q[1], p[1]), Math.max(q[2], p[0]), Math.max(q[3], p[1])], [Infinity, Infinity, -Infinity, -Infinity]);
const hitBB = (a, b) => a[0] <= b[2] && a[2] >= b[0] && a[1] <= b[3] && a[3] >= b[1];
const inBox = (s, b, e = 0.03) => Math.min(s[0], s[2]) >= b[0] - e && Math.max(s[0], s[2]) <= b[2] + e && Math.min(s[1], s[3]) >= b[1] - e && Math.max(s[1], s[3]) <= b[3] + e;
const gk = (x, y) => x * 100003 + y;
const push = (M, k, v) => { let a = M.get(k); if (!a) M.set(k, a = []); a.push(v); };

/* 平行で、間が min〜max の2本線の組。帯（重なる所）の向き・位置も出す */
function pairs(segs, min, max, len = 0.25) {
  const S = []; segs.forEach((s, k) => { const L = Math.hypot(s[2] - s[0], s[3] - s[1]); if (L >= len) S.push({ k, s, L, ux: (s[2] - s[0]) / L, uy: (s[3] - s[1]) / L }); });
  const C = 0.5, G = new Map();
  const cells = (o, m) => { const n = Math.max(1, Math.ceil(o.L / C)), r = new Set();
    for (let t = 0; t <= n; t++) { const x = Math.floor((o.s[0] + (o.s[2] - o.s[0]) * t / n) / C), y = Math.floor((o.s[1] + (o.s[3] - o.s[1]) * t / n) / C); for (let a = -m; a <= m; a++) for (let b = -m; b <= m; b++) r.add(gk(x + a, y + b)); }
    return r; };
  S.forEach((o, j) => cells(o, 1).forEach(k => push(G, k, j)));
  const out = [];
  S.forEach((o, j) => { const cand = new Set(); cells(o, 0).forEach(k => (G.get(k) || []).forEach(m => { if (m > j) cand.add(m); }));
    cand.forEach(m => { const q = S[m]; if (Math.abs(o.ux * q.uy - o.uy * q.ux) > 0.05) return;
      const d1 = (q.s[0] - o.s[0]) * -o.uy + (q.s[1] - o.s[1]) * o.ux, d2 = (q.s[2] - o.s[0]) * -o.uy + (q.s[3] - o.s[1]) * o.ux;
      if (Math.min(Math.abs(d1), Math.abs(d2)) < min || Math.max(Math.abs(d1), Math.abs(d2)) > max) return;
      const t1 = (q.s[0] - o.s[0]) * o.ux + (q.s[1] - o.s[1]) * o.uy, t2 = (q.s[2] - o.s[0]) * o.ux + (q.s[3] - o.s[1]) * o.uy, lo = Math.max(0, Math.min(t1, t2)), hi = Math.min(o.L, Math.max(t1, t2));
      if (hi - lo < Math.min(0.5, 0.5 * Math.min(o.L, q.L))) return; out.push({ a: o.k, b: q.k, d: (d1 + d2) / 2, lo, hi, ux: o.ux, uy: o.uy, x: o.s[0], y: o.s[1] }); }); });
  return out;
}
/* 帯を「向き・ずれ（o0〜o1）・長さ方向（t0〜t1）」で持つ */
function band(p) {
  let ux = p.ux, uy = p.uy; if (ux < -1e-6 || (Math.abs(ux) <= 1e-6 && uy < 0)) { ux = -ux; uy = -uy; }
  const pt = (u, v) => [p.x + p.ux * u - p.uy * v, p.y + p.uy * u + p.ux * v], off = q => -uy * q[0] + ux * q[1], al = q => ux * q[0] + uy * q[1];
  const c1 = pt(p.lo, 0), c2 = pt(p.hi, 0), oa = off(c1), ob = off(pt(p.lo, p.d));
  return { a: p.a, b: p.b, ux, uy, th: Math.atan2(uy, ux), oa, ob, o0: Math.min(oa, ob), o1: Math.max(oa, ob), t0: Math.min(al(c1), al(c2)), t1: Math.max(al(c1), al(c2)) };
}
const atBand = (q, t, o) => [q.ux * t - q.uy * o, q.uy * t + q.ux * o];
const corners = q => [atBand(q, q.t0, q.o0), atBand(q, q.t1, q.o0), atBand(q, q.t1, q.o1), atBand(q, q.t0, q.o1)];
const dSeg = (x, y, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy; let u = l ? ((x - a[0]) * dx + (y - a[1]) * dy) / l : 0; u = Math.max(0, Math.min(1, u)); return Math.hypot(x - a[0] - u * dx, y - a[1] - u * dy); };

/* 壁の帯。boxes＝家具・器具の箱 [x0,y0,x1,y1]。doors＝扉の円弧 [{ c:吊元, r:幅 }]。戻り：帯の一覧（a・b＝線の番号。無い物は扉・窓の所のつなぎ） */
export function wallBands(segs, boxes = [], { small = 2, gap = 2.8, doors = [], fixtures = [] } = {}) {
  const BG = new Map(); boxes.forEach(b => { for (let x = Math.floor(b[0]); x <= Math.floor(b[2]); x++) for (let y = Math.floor(b[1]); y <= Math.floor(b[3]); y++) push(BG, gk(x, y), b); });
  const furn = p => { const s = segs[p.a], t = segs[p.b]; return (BG.get(gk(Math.floor((s[0] + s[2]) / 2), Math.floor((s[1] + s[3]) / 2))) || []).some(b => inBox(s, b) && inBox(t, b)); };
  /* 並んだ2つの器具の、向かい合うふちとふちの間（小便器と小便器の間 35cm）は壁ではない。壁の線は器具の箱より長いので、箱の中に収まらない（担当表44番・2026-12-31） */
  const FX = new Map(); fixtures.forEach((b, n) => { for (let x = Math.floor(b[0] - 0.05); x <= Math.floor(b[2] + 0.05); x++) for (let y = Math.floor(b[1] - 0.05); y <= Math.floor(b[3] + 0.05); y++) push(FX, gk(x, y), n); });
  const fxOf = s => (FX.get(gk(Math.floor((s[0] + s[2]) / 2), Math.floor((s[1] + s[3]) / 2))) || []).filter(n => inBox(s, fixtures[n], 0.01)), twoFx = p => { const a = fxOf(segs[p.a]); if (!a.length) return false; const b = fxOf(segs[p.b]); return b.length > 0 && a.some(n => b.some(m => m !== n)); };
  const all = pairs(segs, 0.012, 0.4), nb = new Map(); all.forEach(p => { push(nb, p.a, p.b); push(nb, p.b, p.a); });
  /* 2本の間に別の平行な線がある（ソファの背と壁の外側の線など）＝壁の両面ではない */
  const between = p => { const s = segs[p.a], cov = [];
    for (const m of nb.get(p.a) || []) { if (m === p.b) continue; const c = segs[m], o1 = (c[0] - s[0]) * -p.uy + (c[1] - s[1]) * p.ux, o2 = (c[2] - s[0]) * -p.uy + (c[3] - s[1]) * p.ux, o = (o1 + o2) / 2 * Math.sign(p.d); if (o < 0.012 || o > Math.abs(p.d) - 0.012) continue;
      const t1 = (c[0] - s[0]) * p.ux + (c[1] - s[1]) * p.uy, t2 = (c[2] - s[0]) * p.ux + (c[3] - s[1]) * p.uy, a = Math.max(p.lo, Math.min(t1, t2)), b = Math.min(p.hi, Math.max(t1, t2)); if (b - a > 0.02) cov.push([a, b]); }
    cov.sort((x, y) => x[0] - y[0]); let t = p.lo, n = 0; cov.forEach(([a, b]) => { a = Math.max(a, t); if (b > a) { n += b - a; t = b; } }); return n > 0.6 * (p.hi - p.lo); };
  /* 真ん中に線のある薄い仕切り（ガラスの間仕切り・芯の線。厚み 13cm まで・長さ 2.5m 以上・両面の端がそろっている）は、間に線があっても壁（2026-12-27） */
  const cored = p => { if (Math.abs(p.d) > 0.13 || p.hi - p.lo < 2.5) return false; const s = segs[p.a], t = segs[p.b], l1 = Math.hypot(s[2] - s[0], s[3] - s[1]), l2 = Math.hypot(t[2] - t[0], t[3] - t[1]); return Math.max(l1, l2) - (p.hi - p.lo) <= 0.05; };
  /* 開いた扉の板（吊元から、扉の幅と同じ長さの2本線）は壁ではない（板を厚み 6cm 以上で描いた図面・2026-12-27） */
  const leaf = p => { if (Math.abs(p.d) > 0.12) return false; const s = segs[p.a], t = segs[p.b], l1 = Math.hypot(s[2] - s[0], s[3] - s[1]), l2 = Math.hypot(t[2] - t[0], t[3] - t[1]);
    return doors.some(q => q && q.c && q.r > 0.4 && Math.abs(l1 - q.r) <= q.r * 0.12 && Math.abs(l2 - q.r) <= q.r * 0.12 && [s, t].every(z => Math.min(Math.hypot(z[0] - q.c[0], z[1] - q.c[1]), Math.hypot(z[2] - q.c[0], z[3] - q.c[1])) <= Math.abs(p.d) + 0.02)); };
  /* 短い線（2.2m まで）が5本以上、20cm までの間で 40cm 以上の幅に並び、端がばらばら（途中で終わる所が4か所以上）な所は、天板の木目で、壁ではない（窓・棚・踏み板の線は端がそろっている。長い線＝壁の面は、そこで区切る・2026-12-27） */
  const grain = p => { if (p.hi - p.lo > 2.2) return false; const s = segs[p.a], L = p.hi - p.lo, long = k => Math.hypot(segs[k][2] - segs[k][0], segs[k][3] - segs[k][1]) > 2.6, O = [...(long(p.a) ? [] : [[0, p.lo, p.hi]]), ...(long(p.b) ? [] : [[p.d, p.lo, p.hi]])], X = [...(long(p.a) ? [0] : []), ...(long(p.b) ? [Math.round(p.d * 100)] : [])]; for (const k of [p.a, p.b]) for (const m of nb.get(k) || []) { if (m === p.a || m === p.b) continue; const c = segs[m], t1 = (c[0] - s[0]) * p.ux + (c[1] - s[1]) * p.uy, t2 = (c[2] - s[0]) * p.ux + (c[3] - s[1]) * p.uy, lo = Math.min(t1, t2), hi = Math.max(t1, t2), o = ((c[0] + c[2]) / 2 - s[0]) * -p.uy + ((c[1] + c[3]) / 2 - s[1]) * p.ux; if (Math.min(p.hi, hi) - Math.max(p.lo, lo) < 0.3 * L) continue; if (long(m)) X.push(Math.round(o * 100)); else O.push([o, lo, hi]); }
    if (O.length < 7) return false; let u0 = Math.round(Math.min(0, p.d) * 100), u1 = Math.round(Math.max(0, p.d) * 100); const bar = (a, b) => X.some(x => x >= Math.min(a, b) - 1 && x <= Math.max(a, b) + 1), U = [...new Set(O.map(v => Math.round(v[0] * 100)))].sort((a, b) => a - b);
    for (const u of [...U].reverse()) if (u < u0) { if (u0 - u > 20 || bar(u, u0)) break; u0 = u; } for (const u of U) if (u > u1) { if (u - u1 > 20 || bar(u, u1)) break; u1 = u; } if (u1 - u0 < 40) return false;
    const In = O.filter(v => v[0] * 100 >= u0 - 0.6 && v[0] * 100 <= u1 + 0.6); if (new Set(In.map(v => Math.round(v[0] * 100))).size < 5) return false;
    const lo = Math.min(...In.map(v => v[1])), hi = Math.max(...In.map(v => v[2])); return new Set(In.flatMap(v => [v[1], v[2]]).filter(t => t > lo + 0.03 && t < hi - 0.03).map(t => Math.round(t * 50))).size >= 4; };
  const cand = all.filter(p => Math.abs(p.d) >= 0.06 && !furn(p) && !twoFx(p) && (!between(p) || cored(p)) && !(doors.length && leaf(p)) && !grain(p)).map(band).sort((a, b) => (b.t1 - b.t0) / (0.15 + b.o1 - b.o0) - (a.t1 - a.t0) / (0.15 + a.o1 - a.o0));
  /* 1本の線は、片側だけが壁の中 */
  const side = new Map(), Q = [];
  for (const q of cand) { const E = [[q.a, Math.sign(q.ob - q.oa)], [q.b, Math.sign(q.oa - q.ob)]]; if (E.some(([k, s]) => (side.get(k) || []).some(r => r.s !== s && Math.min(r.t1, q.t1) - Math.max(r.t0, q.t0) > 0.05))) continue; Q.push(q); E.forEach(([k, s]) => push(side, k, { s, t0: q.t0, t1: q.t1 })); }
  /* つながった帯のまとまり。小さい物（椅子・机）は壁ではない */
  const C = Q.map(corners), par = Q.map((_, i) => i), fd = k => { while (par[k] !== k) k = par[k] = par[par[k]]; return k; }, G = new Map();
  const along = (i, f) => { const c = C[i], m = Math.ceil((Q[i].t1 - Q[i].t0) / 0.5) + 1; for (let t = 0; t <= m; t++) for (const [p, q] of [[c[0], c[1]], [c[3], c[2]]]) f(p[0] + (q[0] - p[0]) * t / m, p[1] + (q[1] - p[1]) * t / m); };
  const cell = new Map(); C.forEach((c, i) => along(i, (x, y) => { for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const k = gk(Math.floor(x + a * 0.1), Math.floor(y + b * 0.1)); let v = G.get(k); if (!v) G.set(k, v = new Set()); v.add(i); } const k0 = gk(Math.floor(x), Math.floor(y)); let w = cell.get(k0); if (!w) cell.set(k0, w = new Set()); w.add(i); }));
  const touch = (c, d) => c.some(p => pip(p[0], p[1], d) || [0, 1, 2, 3].some(k => dSeg(p[0], p[1], d[k], d[(k + 1) % 4]) <= 0.04));
  G.forEach(v => { const L = [...v]; for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) if (fd(L[i]) !== fd(L[j]) && (touch(C[L[i]], C[L[j]]) || touch(C[L[j]], C[L[i]]))) par[fd(L[i])] = fd(L[j]); });
  const ext = new Map(); C.forEach((c, i) => { const r = fd(i), b = bbOf(c), e = ext.get(r); ext.set(r, e ? [Math.min(e[0], b[0]), Math.min(e[1], b[1]), Math.max(e[2], b[2]), Math.max(e[3], b[3])] : b); });
  const keep = new Set(); Q.forEach((_, i) => { const e = ext.get(fd(i)); if (Math.max(e[2] - e[0], e[3] - e[1]) >= small) keep.add(i); });
  /* 扉・窓で切れた同じ帯の続き（小さい切れ端も、続きなら壁） */
  const B = new Map(), links = [], done = new Set(); Q.forEach((q, i) => { const k0 = Math.round(q.th / 0.05), m0 = Math.round((q.o0 + q.o1) / 0.2); for (let a = -1; a <= 1; a++) for (let c = -1; c <= 1; c++) push(B, (k0 + a) + ',' + (m0 + c), i); });
  for (let it = 0; it < 3; it++) B.forEach(L => { for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) { if (!keep.has(L[i]) && !keep.has(L[j])) continue; const p = Q[L[i]], q = Q[L[j]], [l, r] = p.t0 <= q.t0 ? [p, q] : [q, p], g = r.t0 - l.t1; if (g < 0.02 || g > gap) continue;
    const kk = Math.min(L[i], L[j]) + '-' + Math.max(L[i], L[j]); if (done.has(kk)) continue; const o0 = Math.max(p.o0, q.o0), o1 = Math.min(p.o1, q.o1), w = Math.max(p.o1 - p.o0, q.o1 - q.o0); if (o1 - o0 < 0.7 * w || Math.abs(p.ux * q.uy - p.uy * q.ux) > 0.02) continue;
    done.add(kk); keep.add(L[i]); keep.add(L[j]); links.push({ ux: p.ux, uy: p.uy, o0, o1, t0: l.t1, t1: r.t0 }); } });
  /* 帯の先が、別の壁に突き当たる所（壁の角のそばの扉など） */
  const LC = links.map(corners), LG = new Map(); LC.forEach((c, i) => { const b = bbOf(c); for (let x = Math.floor(b[0]); x <= Math.floor(b[2]); x++) for (let y = Math.floor(b[1]); y <= Math.floor(b[3]); y++) push(LG, gk(x, y), i); });
  keep.forEach(i => { const q = Q[i], om = (q.o0 + q.o1) / 2; for (const dir of [1, -1]) { const t0 = dir > 0 ? q.t1 : q.t0; let hit = 0;
    for (let u = 0.05; u <= gap && !hit; u += 0.05) { const [x, y] = atBand(q, t0 + dir * u, om), cx = Math.floor(x), cy = Math.floor(y);
      for (let a = -1; a <= 1 && !hit; a++) for (let b = -1; b <= 1 && !hit; b++) for (const j of cell.get(gk(cx + a, cy + b)) || []) if (j !== i && keep.has(j) && Q[j].t1 - Q[j].t0 >= 0.5 && pip(x, y, C[j])) { hit = u; break; }
      if (!hit && (LG.get(gk(cx, cy)) || []).some(j => Math.abs(links[j].ux * q.uy - links[j].uy * q.ux) > 0.5 && pip(x, y, LC[j]))) hit = u; }
    if (hit > 0.15) links.push({ ux: q.ux, uy: q.uy, o0: q.o0, o1: q.o1, t0: dir > 0 ? t0 : t0 - hit, t1: dir > 0 ? t0 + hit : t0 }); } });
  return Q.filter((_, i) => keep.has(i)).concat(links).map(q => ({ ...q, bb: bbOf(corners(q)) }));
}

/* 細い切れ込み（slot まで）を埋めて、細い出っ張り（spur まで。扉の枠の脇など）を落とす（まわりの長さ用） */
function tidy(F, W, H, cs, slot, spur) {
  const N = W * H, odd = v => 2 * Math.floor(Math.round(v / cs) / 2) + 1, a = odd(slot), b = odd(spur);
  /* 1列ずつ、幅 k の中の数を数えながら進む（sa・sb＝マスの進み方：横なら 1 と W、縦なら W と 1） */
  const run = (src, dst, n, m, sa, sb, k, grow) => { const lo = -(k >> 1), hi = k - 1 + lo; for (let r = 0; r < m; r++) { const o = r * sb; let c = 0; for (let i = 0; i <= hi && i < n; i++) c += src[o + i * sa]; for (let i = 0, p = o, q = o + (hi + 1) * sa, u = o + lo * sa; i < n; i++, p += sa, q += sa, u += sa) { dst[p] = (grow ? c > 0 : c === k) ? 1 : 0; if (i + hi + 1 < n) c += src[q]; if (i + lo >= 0) c -= src[u]; } } };
  const T = new Uint8Array(N), pass = (S, k, grow) => { const O = new Uint8Array(N); run(S, T, W, H, 1, W, k, grow); run(T, O, H, W, W, 1, k, grow); return O; };
  let G = F; if (a > 1) G = pass(pass(G, a, true), a, false); if (b > 1) G = pass(pass(G, b, false), b, true); return G;
}
/* 床の外まわり（離れた所はそれぞれ）。中の穴（柱など）は入れない */
function outline(F, W, H, x0, y0, cs, eps = 0.045, minA = 0.15) {
  const B = traceCells((i, j) => i >= 0 && j >= 0 && i < W && j < H && F[j * W + i] > 0, W, H, x0, y0, cs, true); if (!B.length) return [];
  const L = B.map(P => ({ P, a: sArea(P) })).sort((a, b) => Math.abs(b.a) - Math.abs(a.a)), sg = Math.sign(L[0].a);
  const dp = P => { if (P.length < 4) return P; const keep = new Uint8Array(P.length); keep[0] = keep[P.length - 1] = 1; const st = [[0, P.length - 1]];
    while (st.length) { const [a, b] = st.pop(); let m = -1, md = eps; const A = P[a], C = P[b], dx = C[0] - A[0], dy = C[1] - A[1], l = Math.hypot(dx, dy); for (let k = a + 1; k < b; k++) { const d = l < 1e-9 ? Math.hypot(P[k][0] - A[0], P[k][1] - A[1]) : Math.abs((P[k][0] - A[0]) * dy - (P[k][1] - A[1]) * dx) / l; if (d > md) { md = d; m = k; } } if (m >= 0) { keep[m] = 1; st.push([a, m], [m, b]); } }
    return P.filter((_, k) => keep[k]); };
  const simp = P => { let a = 0; P.forEach((p, i) => { if (p[0] + p[1] < P[a][0] + P[a][1]) a = i; }); const Q = [...P.slice(a), ...P.slice(0, a)]; let h = 0, hd = -1; Q.forEach((p, i) => { const d = Math.hypot(p[0] - Q[0][0], p[1] - Q[0][1]); if (d > hd) { hd = d; h = i; } }); return [...dp(Q.slice(0, h + 1)).slice(0, -1), ...dp([...Q.slice(h), Q[0]]).slice(0, -1)]; };
  return L.filter(l => Math.sign(l.a) === sg && Math.abs(l.a) >= minA).map(l => simp(l.P));
}

/* 床のある範囲だけ切り出して、ならして、外まわりを取る */
function shape(F, W, H, x0, y0, cs, O) {
  let a = W, b = H, c = -1, d = -1; for (let r = 0; r < H; r++) for (let i = 0; i < W; i++) if (F[r * W + i]) { if (i < a) a = i; if (i > c) c = i; if (r < b) b = r; if (r > d) d = r; } if (c < 0) return [];
  a = Math.max(0, a - 8); b = Math.max(0, b - 8); const w = Math.min(W - 1, c + 8) - a + 1, h = Math.min(H - 1, d + 8) - b + 1, S = new Uint8Array(w * h); for (let r = 0; r < h; r++) S.set(F.subarray((b + r) * W + a, (b + r) * W + a + w), r * w);
  return outline(tidy(S, w, h, cs, O.slot, O.spur), w, h, x0 + a * cs, y0 + b * cs, cs);
}

/* 大きい×印の箱（エレベーターの籠・吹抜・シャフト）：たて・よことも 1.3〜3.5m で、2本の対角線の両端がそろっている物。棚や収納の×印（奥行が浅い）は入れない */
const XB = new WeakMap();
export function crossBoxes(segs) {
  if (XB.has(segs)) return XB.get(segs); const up = [], dn = [], out = [];
  segs.forEach(s => { if (!s) return; const w = Math.abs(s[2] - s[0]), h = Math.abs(s[3] - s[1]); if (w < 1.3 || w > 3.5 || h < 1.3 || h > 3.5) return; ((s[2] - s[0]) * (s[3] - s[1]) > 0 ? up : dn).push([Math.min(s[0], s[2]), Math.min(s[1], s[3]), Math.max(s[0], s[2]), Math.max(s[1], s[3])]); });
  up.forEach(a => { if (dn.some(b => a.every((v, k) => Math.abs(v - b[k]) <= 0.05)) && !out.some(b => a.every((v, k) => Math.abs(v - b[k]) <= 0.05))) out.push(a); }); XB.set(segs, out); return out;
}

/* 壁の角・壁ぎわの柱（四角い囲い）。床に足さない。
 * 壁の線に付いた L 字（2辺とも 0.35〜1.2m・長い方が 45cm 以上）で囲まれた、中に線の無い四角で、同じ大きさの物が縦か横にそろって3つ以上（3m 以上離れて）並ぶ物だけ。
 * 家具・器具の箱に重なる物は使わない（隅の流し・棚と見分ける）。戻り：四角の形 [[4つの角], …] */
export function columnBoxes(segs, boxes = []) {
  const S = segs.map((s, k) => { const L = Math.hypot(s[2] - s[0], s[3] - s[1]); return { k, s, L, ux: (s[2] - s[0]) / (L || 1), uy: (s[3] - s[1]) / (L || 1) }; }), C = 0.5, E = new Map(), G = new Map();
  S.forEach(o => { if (o.L < 0.02) return; const n = Math.max(1, Math.ceil(o.L / C * 2)), r = new Set(); for (let t = 0; t <= n; t++) r.add(gk(Math.floor((o.s[0] + (o.s[2] - o.s[0]) * t / n) / C), Math.floor((o.s[1] + (o.s[3] - o.s[1]) * t / n) / C))); r.forEach(k => push(G, k, o)); if (o.L >= 0.35 && o.L <= 1.2) for (const e of [0, 2]) push(E, gk(Math.round(o.s[e] / 0.02), Math.round(o.s[e + 1] / 0.02)), [o, e]); });
  const near = (x0, y0, x1, y1) => { const r = new Set(); for (let x = Math.floor(x0 / C); x <= Math.floor(x1 / C); x++) for (let y = Math.floor(y0 / C); y <= Math.floor(y1 / C); y++) (G.get(gk(x, y)) || []).forEach(o => r.add(o)); return r; };
  const dS = (x, y, t) => { const dx = t[2] - t[0], dy = t[3] - t[1], l = dx * dx + dy * dy; let u = l ? ((x - t[0]) * dx + (y - t[1]) * dy) / l : 0; u = Math.max(0, Math.min(1, u)); return Math.hypot(x - t[0] - u * dx, y - t[1] - u * dy); };
  const out = [], seen = new Set();
  E.forEach((L, key) => { const all = []; const kx = Math.round(key / 100003), ky = key - kx * 100003; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) (E.get(gk(kx + a, ky + b)) || []).forEach(q => all.push(q));
    for (const [o, e] of L) for (const [q, f] of all) { if (q === o || Math.abs(o.ux * q.ux + o.uy * q.uy) > 0.03) continue; const P = [o.s[e], o.s[e + 1]]; if (Math.hypot(P[0] - q.s[f], P[1] - q.s[f + 1]) > 0.015) continue;
      const A = [o.s[2 - e], o.s[3 - e]], B = [q.s[2 - f], q.s[3 - f]], D = [A[0] + B[0] - P[0], A[1] + B[1] - P[1]], id = [P, D].map(v => v.map(w => w.toFixed(2)).join()).sort().join('|'); if (seen.has(id) || Math.max(o.L, q.L) > 1.8 * Math.min(o.L, q.L)) continue;
      const cx = (P[0] + D[0]) / 2, cy = (P[1] + D[1]) / 2, xs = [P[0], A[0], B[0], D[0]], ys = [P[1], A[1], B[1], D[1]], N = [...near(Math.min(...xs) - 0.1, Math.min(...ys) - 0.1, Math.max(...xs) + 0.1, Math.max(...ys) + 0.1)];
      /* 先が、向きの違う別の線（壁）に付いている */
      const at = (Q, w) => N.some(z => z !== o && z !== q && z.L >= 0.3 && Math.abs(z.ux * w.ux + z.uy * w.uy) < 0.2 && dS(Q[0], Q[1], z.s) <= 0.03); if (!at(A, o) || !at(B, q)) continue;
      /* 中が空（ふちから 6cm 内側に、線が入っていない） */
      const loc = (x, y) => [((x - P[0]) * (A[0] - P[0]) + (y - P[1]) * (A[1] - P[1])) / o.L, ((x - P[0]) * (B[0] - P[0]) + (y - P[1]) * (B[1] - P[1])) / q.L]; let bad = false;
      for (const z of N) { const n = Math.max(2, Math.ceil(z.L / 0.04)); for (let t = 0; t <= n && !bad; t++) { const [u, v] = loc(z.s[0] + (z.s[2] - z.s[0]) * t / n, z.s[1] + (z.s[3] - z.s[1]) * t / n); if (u > 0.06 && u < o.L - 0.06 && v > 0.06 && v < q.L - 0.06) bad = true; } if (bad) break; }
      if (bad) continue; seen.add(id); out.push({ cx, cy, a: Math.max(o.L, q.L), b: Math.min(o.L, q.L), P: [P, A, D, B] }); } });
  const hit = c => boxes.some(b => c.cx > Math.min(b[0], b[2]) - 0.05 && c.cx < Math.max(b[0], b[2]) + 0.05 && c.cy > Math.min(b[1], b[3]) - 0.05 && c.cy < Math.max(b[1], b[3]) + 0.05);
  const ok = out.filter(c => !hit(c) && c.a >= 0.45).filter(c => { const m = out.filter(d => d !== c && Math.abs(d.a - c.a) <= 0.06 && Math.abs(d.b - c.b) <= 0.06 && (Math.abs(d.cx - c.cx) <= 0.12 || Math.abs(d.cy - c.cy) <= 0.12) && Math.hypot(d.cx - c.cx, d.cy - c.cy) >= 3); return m.length >= 2; });
  return ok.map(c => c.P);
}

/* 部屋の床を壁の内側まで広げる。
 *   rooms：部屋の区画の形 [[輪, …], …]（輪が2つ以上なら、中の輪は穴）　others：ほかの区画の形 [輪, …]　bands：wallBands の結果　doors：開口の線 [[x0,y0,x1,y1, 区画の番号], …]　ids：部屋の区画の番号
 *   parts：部品が部屋に入れたかけらの場所と広さ [[x, y, ㎡], …]　cols：柱の形（columnBoxes の結果）　cores：部屋の真ん中の、別の部屋のかたまりの形（js/ringroom.js）
 *   under：流し・洗面台などの台の箱 [[x0,y0,x1,y1], …]。その下は床（担当表46番）
 * 戻り：{ area（床の広さ ㎡）, added（区画の形から増えた ㎡）, lap（区画どうしが重なっていて引いた ㎡）, perim（まわり m。かたまりのまわりも）, rings（外まわりの形）, holes（かたまりの所の穴の形）, cs・runs（増えた所を絵に出す用。横に並んだマスの帯 [[x0, x1, y], …] と、マスの大きさ） } */
export function roomShell({ rooms, others = [], segs = [], bands = [], doors = [], parts = [], cols = [], cores = [], under = [], ids = new Set(), cs = 0.025, maxCells = 3e6 } = {}) {
  const O = { line: 0.05, maxA: 6, midA: 1.2, thin: 0.25, minS: 0.15, minL: 0.4, maxX: 0.3, close: 0.075, slot: 0.075, spur: 0.125, inn: 0.4 };
  const R = (rooms || []).map(r => r.filter(P => P && P.length >= 3)).filter(r => r.length); if (!R.length) return null;
  const b0 = bbOf(R.flat(2)), m = 1.6, x0 = b0[0] - m, y0 = b0[1] - m; let W, H;
  while ((W = Math.ceil((b0[2] - b0[0] + 2 * m) / cs)) * (H = Math.ceil((b0[3] - b0[1] + 2 * m) / cs)) > maxCells) cs *= 1.2;
  if (W >= 65000 || H >= 65000) return null;
  const N = W * H, g = new Uint8Array(N), X = x => Math.floor((x - x0) / cs), Y = y => Math.floor((y - y0) / cs), win = [x0, y0, x0 + W * cs, y0 + H * cs];
  const id = (x, y) => { const c = X(x), r = Y(y); return c >= 0 && r >= 0 && c < W && r < H ? r * W + c : -1; };
  /* 1＝部屋の区画、2＝ほかの区画、3＝壁の帯・壁の線・開口の線、4＝残りの線、0＝空き */
  let dup = 0;   // 部屋の区画どうしが重なる所（区画の中に、もう1つ区画がある時）のマス
  const fill = (rs, v, over) => { const b = bbOf(rs.flat()); for (let r = Math.max(0, Y(b[1])); r <= Math.min(H - 1, Y(b[3])); r++) { const y = y0 + (r + 0.5) * cs, xs = [];
    rs.forEach(P => { for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], c = P[j]; if ((a[1] > y) !== (c[1] > y)) xs.push(a[0] + (y - a[1]) * (c[0] - a[0]) / (c[1] - a[1])); } }); xs.sort((p, q) => p - q);
    for (let k = 0; k + 1 < xs.length; k += 2) for (let c = Math.max(0, Math.ceil((xs[k] - x0) / cs - 0.5)); c <= Math.min(W - 1, Math.floor((xs[k + 1] - x0) / cs - 0.5)); c++) { const i = r * W + c; if (over && g[i] === v) dup++; if (over || !g[i]) g[i] = v; } } };
  const line = (s, v) => { const n = Math.max(1, Math.ceil(Math.hypot(s[2] - s[0], s[3] - s[1]) / (cs * 0.45))); for (let k = 0; k <= n; k++) { const i = id(s[0] + (s[2] - s[0]) * k / n, s[1] + (s[3] - s[1]) * k / n); if (i >= 0 && !g[i]) g[i] = v; } };
  const segBB = s => [Math.min(s[0], s[2]), Math.min(s[1], s[3]), Math.max(s[0], s[2]), Math.max(s[1], s[3])];
  const overBand = (q, f) => { const nu = Math.ceil((q.t1 - q.t0) / (cs * 0.5)), nv = Math.ceil((q.o1 - q.o0) / (cs * 0.5)); for (let a = 0; a <= nu; a++) for (let b = 0; b <= nv; b++) { const p = atBand(q, q.t0 + (q.t1 - q.t0) * a / nu, q.o0 + (q.o1 - q.o0) * b / nv), i = id(p[0], p[1]); if (i >= 0) f(i); } };
  /* 部屋をぐるっと囲む区画（図枠・建物の外まわり）は、ほかの部屋として数えない */
  const VX = R.flat(2), around = P => VX.filter(q => pip(q[0], q[1], P)).length > 0.8 * VX.length;
  R.forEach(r => fill(r, 1, true)); others.forEach(P => { if (P && P.length >= 3 && hitBB(bbOf(P), win) && !around(P)) fill([P], 2); });
  const wall = new Set(), near = [];
  const inner = [];
  bands.forEach(q => { if (!hitBB(q.bb || bbOf(corners(q)), win)) return; const om = (q.o0 + q.o1) / 2, k = Math.max(3, Math.ceil((q.t1 - q.t0) / 0.05)); let n = 0;
    for (let a = 0; a < k; a++) { const p = atBand(q, q.t0 + (q.t1 - q.t0) * (a + 0.5) / k, om), i = id(p[0], p[1]); if (i >= 0 && g[i] === 1) n++; }
    if (n > O.inn * k) { inner.push(q); return; }
    if (n > O.inn * k || (q.a == null && n / k * (q.t1 - q.t0) >= 0.4)) return;   // つなぎ（線の無い所）が部屋の区画を 40cm 以上通る時も、壁の続きではない（小便器の仕切り板の先が、通路の向こうの洗面台まで壁になっていた・2026-12-27）。 部屋の区画の中を通る帯（机と机の間、棚の線の続きなど）は、この部屋の壁ではない
    near.push(q); if (q.a != null) { wall.add(q.a); wall.add(q.b); } });
  /* 部屋の区画の中を通る帯でも、壁の面の長い線（2.5m 以上）が片側にそのまま続いていて、同じ線・同じ側に壁の帯（50cm 以上）があり、向こう側 1.5m までほかの区画も無い所は、窓の所の壁の厚み（窓台）。床ではない（2026-12-27） */
  const face = segs.map((s, k) => k).filter(k => Math.hypot(segs[k][2] - segs[k][0], segs[k][3] - segs[k][1]) >= 2.5 && hitBB(segBB(segs[k]), win)), cut = [];
  const onLine = (q, o, k) => { const s = segs[k], t1 = s[0] * q.ux + s[1] * q.uy, t2 = s[2] * q.ux + s[3] * q.uy; return Math.abs(-q.uy * s[0] + q.ux * s[1] - o) <= 0.015 && Math.abs(-q.uy * s[2] + q.ux * s[3] - o) <= 0.015 && Math.min(t1, t2) <= q.t0 + 0.05 && Math.max(t1, t2) >= q.t1 - 0.05; };
  inner.forEach(q => { if (q.t1 - q.t0 < 0.1) return; const om = (q.o0 + q.o1) / 2, tm = (q.t0 + q.t1) / 2;
    for (const o of [q.o0, q.o1]) { const sd = Math.sign(om - o), K = face.filter(k => onLine(q, o, k)); if (!K.length) continue;
      const len = near.reduce((n, r) => { if (r.a == null || Math.abs(r.ux * q.uy - r.uy * q.ux) > 0.02) return n; const p = atBand(r, (r.t0 + r.t1) / 2, (r.o0 + r.o1) / 2), v = -q.uy * p[0] + q.ux * p[1], u = q.ux * p[0] + q.uy * p[1]; return Math.sign(v - o) === sd && Math.abs(Math.abs(v - o) - (r.o1 - r.o0) / 2) <= 0.02 && K.some(k => { const s = segs[k], a = s[0] * q.ux + s[1] * q.uy, b = s[2] * q.ux + s[3] * q.uy; return u > Math.min(a, b) && u < Math.max(a, b); }) ? n + r.t1 - r.t0 : n; }, 0); if (len < 0.5) continue;
      const out = o + sd * (q.o1 - q.o0), inn = o - sd * 0.15, at = (t, v) => { const p = atBand(q, t, v), i = id(p[0], p[1]); return i < 0 ? 0 : g[i]; }; if (at(tm, inn) !== 1) continue; let far = false; for (let u = 0.1; u <= 1.5 && !far; u += 0.05) for (const t of [tm, q.t0 + 0.05, q.t1 - 0.05]) { const v = at(t, out + sd * u); if (v === 1 || v === 2) far = true; } if (far) continue;
      cut.push(q); break; } });
  /* 部屋と部屋の間の壁の中まで伸びた区画（廊下の床が、となり合う2部屋の間の壁に入り込む・担当表46番）：厚み 20cm までの2本線の間で、片側がほかの部屋、反対側もこの部屋ではない所。40cm 以上続く分だけ、壁に戻す。
   * 机と机の間は、両側ともどの区画でもないので当たらない。シャワーの囲いと壁の間（25cm）は床のまま */
  /* 帯のすぐ外に、別の壁の帯がある（台と壁の間のすき間 15cm の、壁の向こうの廊下など）＝となりの部屋ではない */
  const behind = (q, t, o, sg) => { const p = atBand(q, t, o + sg * 0.03); return near.some(r => { if (r === q || r.a == null || Math.abs(r.ux * q.uy - r.uy * q.ux) > 0.02) return false; const u = r.ux * p[0] + r.uy * p[1], v = -r.uy * p[0] + r.ux * p[1]; return u > r.t0 && u < r.t1 && v > r.o0 && v < r.o1; }); };
  let cutT = 0; const own0 = g.reduce((n, v) => n + (v === 1 ? 1 : 0), 0), thin = []; [...inner, ...near].forEach(q => { const th = q.o1 - q.o0; if (th > 0.2 || q.t1 - q.t0 < 0.4 || cut.includes(q)) return; const k = Math.ceil((q.t1 - q.t0) / 0.05), w = (q.t1 - q.t0) / k, at = (t, o) => { const p = atBand(q, t, o), i = id(p[0], p[1]); return i < 0 ? 0 : g[i]; }; const side = (t, o, sg) => { for (let u = 2.5 * cs; u <= 0.15; u += cs) { const v = at(t, o + sg * u); if (v === 1 || (v === 2 && !behind(q, t, o, sg))) return v; } return 0; };   // となりの部屋の区画は、壁の線の 10cm ほど手前で終わっている事がある
    let from = -1, sA = 0, sB = 0;
    const end = i => { const m = i - from; if (from >= 0 && m * w >= 0.4 && (Math.max(sA, sB) >= 0.7 * m || Math.min(sA, sB) >= 0.4 * m)) thin.push({ ...q, a: q.a, b: q.b, t0: q.t0 + from * w, t1: q.t0 + i * w }); from = -1; sA = sB = 0; };
    for (let i = 0; i < k; i++) { const t = q.t0 + (i + 0.5) * w, a = side(t, q.o0, -1), b = side(t, q.o1, 1); if (at(t, (q.o0 + q.o1) / 2) !== 1 || a === 1 || b === 1) { end(i); continue; } if (from < 0) from = i; if (a === 2) sA++; if (b === 2) sB++; } end(k); });
  /* 2重の壁の、すき間（下地と下地の間。22cm まで）に入り込んだ床も、壁に戻す：それぞれの厚みが 16cm まで・1.5m 以上向かい合う所（ホテルAのベッドの頭の壁）か、すき間の6割以上に部屋の区画が入り込んでいる 1m 以上の所（廊下の壁の中） */
  { const L = near.filter(q => q.a != null && q.t1 - q.t0 >= 1), core = q => q.o1 - q.o0 <= 0.16 && q.t1 - q.t0 >= 1.5; for (const p of L) for (const q of L) { if (p === q || Math.abs(p.ux * q.uy - p.uy * q.ux) > 0.02 || p.ux * q.ux + p.uy * q.uy < 0) continue; const gp = q.o0 - p.o1, t0 = Math.max(p.t0, q.t0), t1 = Math.min(p.t1, q.t1);
    if (gp < 0.03 || gp > 0.22 || t1 - t0 < 1 || thin.some(r => r.two && r.o0 === p.o1 && r.o1 === q.o0 && r.t0 === t0)) continue;
    const z = { ...p, a: null, b: null, bb: null, o0: p.o1, o1: q.o0, t0, t1, two: true }; if (!(core(p) && core(q) && t1 - t0 >= 1.5)) { const k = Math.ceil((t1 - t0) / 0.05); let n = 0; for (let a = 0; a < k; a++) { const c = atBand(z, t0 + (t1 - t0) * (a + 0.5) / k, (z.o0 + z.o1) / 2), i = id(c[0], c[1]); if (i >= 0 && g[i] === 1) n++; } if (n < 0.6 * k) continue; }
    thin.push(z); } }
  if (thin.length) { let n = 0; thin.forEach(q => overBand(q, i => { if (g[i] === 1) { g[i] = 5; n++; } })); const ok = n <= 0.25 * own0; for (let i = 0; i < N; i++) if (g[i] === 5) g[i] = ok ? 3 : 1; if (ok) { cutT = n; thin.forEach(q => near.push(q)); } }
  let cutN = 0; cut.forEach(q => { overBand(q, i => { if (g[i] === 1) { g[i] = 3; cutN++; } }); near.push(q); if (q.a != null) { wall.add(q.a); wall.add(q.b); } });
  /* 開口（扉・扉の無い開口）の、壁の両面の線にはさまれた四角は、壁の厚みの中（玄関と廊下の間の 10cm など）。両側ともこの部屋の区画の開口（ブースの扉）は、そのまま。（担当表44番・2026-12-31） */
  { const L = doors.filter(s => s.length > 4 && hitBB(segBB(s), win)).map(s => { const n = Math.hypot(s[2] - s[0], s[3] - s[1]) || 1; return { s, n, ux: (s[2] - s[0]) / n, uy: (s[3] - s[1]) / n }; });
    for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) { const p = L[i], q = L[j]; if (p.s[4] === q.s[4] || p.n < 0.4 || q.n < 0.4 || (ids.has(p.s[4]) && ids.has(q.s[4])) || Math.abs(p.ux * q.uy - p.uy * q.ux) > 0.05) continue;
      const f = (x, y) => [(x - p.s[0]) * p.ux + (y - p.s[1]) * p.uy, -(x - p.s[0]) * p.uy + (y - p.s[1]) * p.ux], a = f(q.s[0], q.s[1]), b = f(q.s[2], q.s[3]), d = (a[1] + b[1]) / 2, lo = Math.max(0, Math.min(a[0], b[0])), hi = Math.min(p.n, Math.max(a[0], b[0])); if (Math.abs(d) < 0.05 || Math.abs(d) > 0.4 || hi - lo < 0.7 * Math.min(p.n, q.n)) continue;
      /* 両端の壁の切り口の線（開口に直角。6cm まで）がある奥行の分だけ。切り口の線が無い所・壁の厚みより 30cm 以上長く続く所（廊下が見えない線で2つに切れた所）は使わない */
      const jamb = t => { let u = Infinity, v = -Infinity, far = false; for (const z of segs) { const k = f(z[0], z[1]), m = f(z[2], z[3]); if (Math.abs(k[0] - t) > 0.06 || Math.abs(m[0] - t) > 0.06) continue; const x = Math.max(Math.min(0, d), Math.min(k[1], m[1])), y = Math.min(Math.max(0, d), Math.max(k[1], m[1])); if (y - x < 0.03) continue; u = Math.min(u, x); v = Math.max(v, y); if (Math.abs(k[1] - m[1]) >= Math.abs(d) + 0.3) far = true; } return v > u ? { u, v, far } : null; };
      const J = jamb(lo), K = jamb(hi); if (!J || !K || (J.far && K.far)) continue; const o0 = Math.max(J.u, K.u), o1 = Math.min(J.v, K.v); if (o1 - o0 < 0.03) continue;
      const at = (t, o) => [p.s[0] + p.ux * t - p.uy * o, p.s[1] + p.uy * t + p.ux * o], nu = Math.ceil((hi - lo) / (cs * 0.5)), nv = Math.ceil((o1 - o0) / (cs * 0.5)); for (let a = 0; a <= nu; a++) for (let b = 0; b <= nv; b++) { const c = at(lo + (hi - lo) * a / nu, o0 + (o1 - o0) * b / nv), i = id(c[0], c[1]); if (i >= 0 && !g[i]) g[i] = 3; } } }
  near.forEach(q => overBand(q, i => { if (!g[i]) g[i] = 3; })); cols.forEach(P => { if (hitBB(bbOf(P), win)) fill([P], 3); });
  wall.forEach(k => line(segs[k], 3)); doors.forEach(s => { if (hitBB(segBB(s), win)) line(s, 3); }); segs.forEach((s, k) => { if (!wall.has(k) && hitBB(segBB(s), win)) line(s, 4); });
  /* 空いた所を、線で囲まれたかけらに分ける（マスは order に続けて入れて、かけらは始めと終わりだけ持つ） */
  const D4 = [[1, 0], [-1, 0], [0, 1], [0, -1]], lab = new Int32Array(N), order = new Int32Array(N), A = [null]; let tail = 0;
  for (let s = 0; s < N; s++) { if (g[s] || lab[s]) continue; const L = A.length, from = tail; order[tail++] = s; lab[s] = L; let out = false;
    for (let h = from; h < tail; h++) { const i = order[h], c = i % W, r = (i / W) | 0; if (!c || !r || c === W - 1 || r === H - 1) out = true;
      if (c + 1 < W && !g[i + 1] && !lab[i + 1]) { lab[i + 1] = L; order[tail++] = i + 1; } if (c && !g[i - 1] && !lab[i - 1]) { lab[i - 1] = L; order[tail++] = i - 1; }
      if (r + 1 < H && !g[i + W] && !lab[i + W]) { lab[i + W] = L; order[tail++] = i + W; } if (r && !g[i - W] && !lab[i - W]) { lab[i - W] = L; order[tail++] = i - W; } }
    A.push({ id: L, from, to: tail, out, a: (tail - from) * cs * cs }); }
  const big = q => q.out || q.a > O.maxA, inS = new Uint8Array(A.length), inO = new Uint8Array(A.length), TH = Math.max(2, Math.round(O.line / cs));
  /* かけらのまわり：線の向こうが、部屋 s・壁 w・ほかの部屋 o・外や大きい所 x・決まっていないかけら e。相手のかけらごとの数は一度だけ数える */
  const around1 = (q, th = TH) => { const v = { s: 0, w: 0, o: 0, x: 0, n: 0 }, nb = new Map();
    for (let h = q.from; h < q.to; h++) { const i = order[h], c = i % W, r = (i / W) | 0; for (let k4 = 0; k4 < 4; k4++) { const dx = D4[k4][0], dy = D4[k4][1]; let cc = c + dx, rr = r + dy; if (cc < 0 || rr < 0 || cc >= W || rr >= H) { v.x++; v.n++; continue; } let j = rr * W + cc; if (lab[j] === q.id) continue;
      let k = 0, off = false; while (g[j] === 4 && k < th) { cc += dx; rr += dy; k++; if (cc < 0 || rr < 0 || cc >= W || rr >= H) { off = true; break; } j = rr * W + cc; }
      if (!off && lab[j] === q.id) continue; v.n++; if (off) { v.x++; continue; }
      if (g[j] === 1) v.s++; else if (g[j] === 2) v.o++; else if (g[j] >= 3) v.w++; else if (big(A[lab[j]])) v.x++; else nb.set(lab[j], (nb.get(lab[j]) || 0) + 1); } }
    return { v, nb: [...nb] }; };
  const look = (q, far) => { const K = far ? q.k2 || (q.k2 = around1(q, far)) : q.k || (q.k = around1(q)), v = { ...K.v, e: 0 }; for (const [j, n] of K.nb) { if (inS[j]) v.s += n; else if (inO[j]) v.o += n; else v.e += n; } return v; };
  const recess = (q, v, far) => q.a / (v.n * cs / 2) <= O.thin && far >= 0.25 * v.n;   // 細くて、向こう側が別の所＝壁の厚みの中（扉・窓の所）
  const enough = (q, v, k) => (q.a > O.midA ? k >= 0.5 * v.n : k >= O.minS * v.n || k * cs >= O.minL) && v.x <= O.maxX * v.n;
  parts.forEach(o => { const i = id(o[0], o[1]), q = i >= 0 ? A[lab[i]] : null; if (!q || q.out || inS[q.id] || q.a > o[2] * 1.5 + 0.3) return; const v = look(q); if (!recess(q, v, v.o + v.x)) inS[q.id] = 1; });
  /* 細長い所（幅 11cm まで・長さ 60cm〜2.5m。便所の仕切り板の中など。長い物は窓ぎわの線なので見ない）は、向こう側がまだ決まっていない間は決めない。
   * 先に部屋に入れると、板の向こうの所（隣の洗面台の下など）まで、この部屋の床になる（2026-12-27）。ほかが決まった後に残っていれば、今まで通り決める（机のふちの2本線など） */
  const strip = (q, v) => q.a / (v.n * cs / 2) <= 0.11 && v.n * cs / 2 >= 0.6 && v.n * cs / 2 <= 2.5 && v.e >= 0.25 * v.n;
  /* 細長い所の向こうの、まだ決まっていない所のうち、p の側にはっきり多く（1.5倍）接する分（向こうが別の所かを見る） */
  const beyond = (q, v, p, r) => strip(q, v) ? q.k.nb.reduce((n, [j, c]) => { if (inS[j] || inO[j]) return n; const u = look(A[j]); return u[p] > u[r] * 1.5 ? n + c : n; }, 0) : 0;
  /* 順番：0＝どちらの所かはっきりしている所（多い側が1.5倍以上） → 1＝細長い所も → 2＝残り */
  const tie = v => v.s && v.o && Math.max(v.s, v.o) < 1.5 * Math.min(v.s, v.o);
  for (const step of [0, 1, 2]) for (let it = 0, ch = true; it < 24 && ch; it++) { const put = [];
    for (const q of A) { if (!q || inS[q.id] || inO[q.id] || big(q)) continue; const v = look(q); if ((step < 1 && strip(q, v)) || (step < 2 && tie(v))) continue;
      if (v.o > v.s) { if (!recess(q, v, v.s + v.x + beyond(q, v, 's', 'o')) && enough(q, v, v.o)) { put.push([inO, q.id]); } continue; }
      if (v.s && !recess(q, v, v.o + v.x + beyond(q, v, 'o', 's')) && enough(q, v, v.s)) { put.push([inS, q.id]); } } put.forEach(([M, k]) => { M[k] = 1; }); ch = put.length > 0; }   // 両側から1段ずつ同時に決める（並びの順に決めると、隣の部屋の棚の板の間まで、順ぐりにこの部屋の床になる・2026-12-27）
  /* 流し・洗面台の台の下。壁の角に付いた L字の洗面カウンターは、壁に接するふちの方が長く、1.2㎡ を超えると「半分以上が部屋に接する」に届かずに抜けていた（男子便所の 1.55㎡）。
   * 台の箱に9割以上入っていて、部屋と壁にしか接していず、部屋に 40cm 以上接する物（担当表46番・2026-12-31） */
  if (under.length) for (const q of A) { if (!q || inS[q.id] || inO[q.id] || big(q)) continue; const v = look(q); if (v.o || v.x || v.s * cs < O.minL) continue;
    if (under.some(b => { let n = 0; for (let h = q.from; h < q.to; h++) { const c = order[h] % W, r = (order[h] / W) | 0, x = x0 + (c + 0.5) * cs, y = y0 + (r + 0.5) * cs; if (x > b[0] - 0.02 && x < b[2] + 0.02 && y > b[1] - 0.02 && y < b[3] + 0.02) n++; } return n >= 0.9 * (q.to - q.from); })) inS[q.id] = 1; }
  /* 壁ぎわの収納・棚（奥行の真ん中に線が1本ある絵）：手前の半分が「壁の帯」に見えて、奥の半分が床から抜けていた。
   * 帯の片側が部屋で、反対側のかけら（1.2㎡ まで）が部屋と壁にしか接していず、帯の先が「帯の厚みより 15cm 以上長い線」（収納の横の線）で終わって、その向こうが部屋の物だけ。横の線は奥の端まで届く。横の線の所で、かけらも部屋に接している（配管の囲いは、横も厚みのある壁なので接しない）（担当表46番） */
  { const roomAt = i => i >= 0 && (g[i] === 1 || (lab[i] > 0 && inS[lab[i]] === 1));
    near.forEach(q => { if (q.a == null || q.t1 - q.t0 < 0.4) return; const k = Math.max(3, Math.ceil((q.t1 - q.t0) / 0.05)), d = cs * 2.5, om = (q.o0 + q.o1) / 2, P = (t, o) => { const p = atBand(q, t, o); return id(p[0], p[1]); };
      for (const [o1, o2] of [[q.o0 - d, q.o1 + d], [q.o1 + d, q.o0 - d]]) { const M = new Map(); let n1 = 0; for (let i = 0; i < k; i++) { const t = q.t0 + (q.t1 - q.t0) * (i + 0.5) / k, b = P(t, o2); if (roomAt(P(t, o1))) n1++; if (b >= 0 && lab[b] > 0) M.set(lab[b], (M.get(lab[b]) || 0) + 1); }
        const [e, n2] = [...M].sort((a, b) => b[1] - a[1])[0] || []; if (n1 < 0.7 * k || !e || n2 < 0.7 * k || inS[e] || inO[e] || big(A[e]) || A[e].a > O.midA) continue; const v = look(A[e]); if (v.o || v.x || v.s * cs < 0.12) continue;
        /* 奥の半分は、手前と同じ幅の四角（壁の中の空洞は、台と幅がそろわない） */
        let ta = Infinity, tb = -Infinity, oa = Infinity, ob = -Infinity; for (let h = A[e].from; h < A[e].to; h++) { const x = x0 + (order[h] % W + 0.5) * cs, y = y0 + (((order[h] / W) | 0) + 0.5) * cs, t = q.ux * x + q.uy * y, o = -q.uy * x + q.ux * y; ta = Math.min(ta, t); tb = Math.max(tb, t); oa = Math.min(oa, o); ob = Math.max(ob, o); }
        if (Math.abs(ta - q.t0) > 0.06 || Math.abs(tb - q.t1) > 0.06 || A[e].a < 0.85 * (tb - ta) * (ob - oa)) continue;
        if ([[q.t0, -1], [q.t1, 1]].some(([t, w]) => roomAt(P(t + w * 0.06, om)) && segs.some((s, j) => { if (wall.has(j)) return false; const l = Math.hypot(s[2] - s[0], s[3] - s[1]); if (l < q.o1 - q.o0 + 0.15 || Math.abs((s[2] - s[0]) * q.ux + (s[3] - s[1]) * q.uy) > l * 0.03) return false;
          const m = ((s[0] + s[2]) * q.ux + (s[1] + s[3]) * q.uy) / 2, a = -q.uy * s[0] + q.ux * s[1], b = -q.uy * s[2] + q.ux * s[3]; return Math.abs(m - t) <= 0.02 && Math.min(a, b) <= Math.min(q.o0, oa) + 0.03 && Math.max(a, b) >= Math.max(q.o1, ob) - 0.03; }))) inS[e] = 1; } }); }
  /* 最後に残ったかけらのうち、線が2本重なったふち（12cm まで）の向こうまで見ても、部屋と壁にしか囲まれていない物（壁ぎわの棚・ソファーの木目の間）は、この部屋の床。外やほかの部屋に少しでも接する物（窓枠・扉の枠の中）は入れない（2026-12-27） */
  { const T3 = Math.round(0.125 / cs); for (let it = 0, ch = true; it < 6 && ch; it++) { ch = false;
    for (const q of A) { if (!q || inS[q.id] || inO[q.id] || big(q) || q.a > O.midA) continue; const v = look(q, T3); if (v.o || v.x || !v.s || v.s < 0.5 * (v.s + v.w)) continue; inS[q.id] = 1; ch = true; } } }
  const F = new Uint8Array(N); let base = 0; for (let i = 0; i < N; i++) if (g[i] === 1) { F[i] = 1; base++; } else if (lab[i] && inS[lab[i]]) F[i] = 1;
  /* 家具と家具の間のすき間（両側とも、部屋に足した家具の下）は、壁ではなく床 */
  near.forEach(q => { if (q.a == null) return; const k = Math.max(3, Math.ceil((q.t1 - q.t0) / 0.05)), d = cs * 2.5; let n1 = 0, n2 = 0;
    for (let i = 0; i < k; i++) { const t = q.t0 + (q.t1 - q.t0) * (i + 0.5) / k, p = atBand(q, t, q.o0 - d), r = atBand(q, t, q.o1 + d), a = id(p[0], p[1]), b = id(r[0], r[1]); if (a >= 0 && inS[lab[a]]) n1++; if (b >= 0 && inS[lab[b]]) n2++; }
    if (n1 >= 0.7 * k && n2 >= 0.7 * k) overBand(q, i => { if (g[i] >= 3) { F[i] = 1; g[i] = 5; } }); });
  /* 部屋の中に立つ帯（両側ともこの部屋の床）のうち、先が「帯の厚みよりずっと長い線」で終わり、その向こうも床の物は、家具の線（造り付けの机・棚の縦の線と天板のふち）。
   * 袖壁・目隠しの壁は、先が厚みと同じ長さの線で閉じているので当たらない（2026-12-27） */
  const freed = new Set(); for (let it = 0, ch = true; it < 4 && ch; it++) { ch = false; near.forEach(q => { if (freed.has(q)) return; const k = Math.max(3, Math.ceil((q.t1 - q.t0) / 0.05)), d = cs * 2.5, om = (q.o0 + q.o1) / 2, isF = (t, o) => { const p = atBand(q, t, o), i = id(p[0], p[1]); return i >= 0 && F[i] === 1; }; let n1 = 0, n2 = 0;
    for (let i = 0; i < k; i++) { const t = q.t0 + (q.t1 - q.t0) * (i + 0.5) / k; if (isF(t, q.o0 - d)) n1++; if (isF(t, q.o1 + d)) n2++; } if (n1 < 0.7 * k || n2 < 0.7 * k) return;
    const loose = [[q.t0, -1], [q.t1, 1]].some(([t, w]) => isF(t + w * 0.06, om) && (q.a == null || segs.some((s, j) => { if (wall.has(j)) return false; const l = Math.hypot(s[2] - s[0], s[3] - s[1]); if (l < q.o1 - q.o0 + 0.15 || Math.abs((s[2] - s[0]) * q.ux + (s[3] - s[1]) * q.uy) > l * 0.03) return false;
      const m = ((s[0] + s[2]) * q.ux + (s[1] + s[3]) * q.uy) / 2, a = -q.uy * s[0] + q.ux * s[1], b = -q.uy * s[2] + q.ux * s[3]; return Math.abs(m - t) <= 0.02 && Math.min(a, b) <= q.o0 + 0.01 && Math.max(a, b) >= q.o1 - 0.01 && Math.max(q.o0 - Math.min(a, b), Math.max(a, b) - q.o1) >= 0.15; })));   // つなぎ（線の無い所）は、先の帯が外れて床になっていれば、つなぐ相手がもう無い
    if (loose) { freed.add(q); ch = true; overBand(q, i => { if (g[i] >= 3) { F[i] = 1; g[i] = 5; } }); } }); }
  /* 床と床にはさまれた線 */
  const TC = Math.max(2, Math.round(O.close / cs)), see = (i, d) => { for (let k = 1; k <= TC; k++) { const j = i + d * k; if (j < 0 || j >= N) return false; if (F[j]) return true; if (g[j] === 3 || g[j] === 2) return false; } return false; }, more = [];
  for (let i = 0; i < N; i++) if (!F[i] && g[i] !== 3 && g[i] !== 2 && !(g[i] === 0 && big(A[lab[i]])) && ((see(i, 1) && see(i, -1)) || (see(i, W) && see(i, -W)))) more.push(i); more.forEach(i => { F[i] = 1; });
  /* 床にぐるっと囲まれた所（置いてある台など）。中にほかの部屋・壁の帯がある物は除く */
  { const seen = new Uint8Array(N), st = new Int32Array(N); for (let s = 0; s < N; s++) { if (F[s] || seen[s]) continue; let n = 0, bad = false, w3 = 0; st[n++] = s; seen[s] = 1;
    for (let h = 0; h < n; h++) { const i = st[h], c = i % W, r = (i / W) | 0; if (g[i] === 2 || !c || !r || c === W - 1 || r === H - 1) bad = true; else if (g[i] === 3) w3++;
      if (c + 1 < W && !F[i + 1] && !seen[i + 1]) { seen[i + 1] = 1; st[n++] = i + 1; } if (c && !F[i - 1] && !seen[i - 1]) { seen[i - 1] = 1; st[n++] = i - 1; } if (r + 1 < H && !F[i + W] && !seen[i + W]) { seen[i + W] = 1; st[n++] = i + W; } if (r && !F[i - W] && !seen[i - W]) { seen[i - W] = 1; st[n++] = i - W; } }
    if (!bad && w3 <= 0.15 * n) for (let h = 0; h < n; h++) F[st[h]] = 1; } }
  /* エレベーターの籠・吹抜の×印の箱の中は、部屋の区画に入っていない限り床にしない（扉のすき間から籠の三角が部屋の床に入っていた・2026-12-27） */
  crossBoxes(segs).forEach(b => { for (let r = Math.max(0, Math.ceil((b[1] - y0) / cs)); r < H && y0 + r * cs <= b[3]; r++) for (let c = Math.max(0, Math.ceil((b[0] - x0) / cs)); c < W && x0 + c * cs <= b[2]; c++) { const i = r * W + c; if (g[i] !== 1) F[i] = 0; } });
  /* 部屋の区画とつながっていないかけら（EV の籠の中の三角など。間に壁・開口の線がある）は、この部屋の床ではない（2026-12-27） */
  { const seen = new Uint8Array(N), st = new Int32Array(N); for (let s = 0; s < N; s++) { if (!F[s] || seen[s]) continue; let n = 0, own = false; st[n++] = s; seen[s] = 1;
    for (let h = 0; h < n; h++) { const i = st[h], c = i % W; if (g[i] === 1) own = true; for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) { const j = i + y * W + x; if (c + x < 0 || c + x >= W || j < 0 || j >= N || !F[j] || seen[j]) continue; seen[j] = 1; st[n++] = j; } }
    if (!own) for (let h = 0; h < n; h++) F[st[h]] = 0; } }
  let n = 0, e = 0; for (let i = 0; i < N; i++) { if (!F[i]) continue; n++; if (g[i] === 1) continue; const c = i % W, r = (i / W) | 0; for (const [dx, dy] of D4) { const cc = c + dx, rr = r + dy; if (cc < 0 || rr < 0 || cc >= W || rr >= H) continue; const j = rr * W + cc; if (!F[j] && g[j] >= 3) e++; } }
  const added = (n - base - cutN - cutT + e * 0.5) * cs * cs, rings = shape(F, W, H, x0, y0, cs, O), runs = [];
  /* 絵に出す用：増えた所を2マスおきに見る（部屋ごとに覚えるので、細かくしすぎない） */
  const on = (r, c) => c < W && F[r * W + c] && g[r * W + c] !== 1, cs2 = cs * 2;
  for (let r = 0; r < H; r += 2) for (let c = 0; c < W; c += 2) { if (!on(r, c)) continue; const s = c; while (on(r, c + 2)) c += 2; runs.push([+(x0 + s * cs).toFixed(3), +(x0 + (c + 2) * cs).toFixed(3), +(y0 + r * cs).toFixed(3)]); }
  /* 部屋の真ん中の、別の部屋のかたまり（便所・階段・EV など）：床に囲まれた所のうち、かたまりの半分より多くが入る物のまわりも、この部屋の壁（柱・台の穴は今まで通り数えない） */
  const holes = []; if (cores.length) { const seen = new Uint8Array(N), st = new Int32Array(N); for (const P of cores) { if (!P || P.length < 3) continue; const q = bbOf(P), hit = new Map(); let all = 0;
    for (let r = Math.max(0, Y(q[1])); r <= Math.min(H - 1, Y(q[3])); r += 2) for (let c = Math.max(0, X(q[0])); c <= Math.min(W - 1, X(q[2])); c += 2) if (pip(x0 + (c + 0.5) * cs, y0 + (r + 0.5) * cs, P)) { all++; const i = r * W + c; if (!F[i] && !seen[i]) hit.set(i, 1); }
    if (hit.size < all * 0.5) continue; const M = new Uint8Array(N); let n = 0, off = false; const s = [...hit.keys()][hit.size >> 1]; st[n++] = s; seen[s] = 1; M[s] = 1;
    for (let h = 0; h < n; h++) { const i = st[h], c = i % W, r = (i / W) | 0; if (!c || !r || c === W - 1 || r === H - 1) { off = true; continue; } for (const j of [i + 1, i - 1, i + W, i - W]) if (!F[j] && !seen[j]) { seen[j] = 1; M[j] = 1; st[n++] = j; } }
    if (!off) holes.push(...shape(M, W, H, x0, y0, cs, O)); } }
  const lap = dup * cs * cs >= 0.3 ? dup * cs * cs : 0;
  return { area: R.reduce((s, r) => s + r.reduce((t, P, k) => t + (k ? -1 : 1) * Math.abs(sArea(P)), 0), 0) - lap + added, added, lap, perim: rings.concat(holes).reduce((s, P) => s + ringLen(P), 0), rings, holes, cs: cs2, runs };
}

/* 点から、形（輪の一覧）のふちまでの近さ */
export function ringDist(x, y, rings) { let d = Infinity; for (const P of rings || []) for (let i = 0; i < P.length; i++) d = Math.min(d, dSeg(x, y, P[i], P[(i + 1) % P.length])); return d; }

/* 壁の内側まで広げた床を使ってよい広さの上限。前の数え方（old）の 1.3倍＋0.5㎡ まで。それより広い時は、壁の切れ目から外へ漏れたと見て使わない。
 * ただし、前の数え方が少なすぎる時がある（2026-12-27。机の島の下が丸ごと抜けて、事務室が 88㎡ なのに 65㎡ になっていた・便器の小部屋の分が抜けていた）ので、次の分は認める
 *   ・区画の外枠の中の広さ（中にある、ほかの区画の分は引く）
 *   ・区画の外で見つかって、広げた床に入った衛生器具（便器・洗面台など）の分
 *   ・造り付けの浴槽（built）は、ふちの石と中の人の絵で区画が抜けているので、抜けている所だけ（担当表45番。浴槽 3.7㎡＋洗い場なのに 4.2㎡ になっていた） */
export function shellLimit({ old, rings = [], faces = [], all = [], fixtures = [] } = {}) {
  const G = faces.filter(f => f && f.poly && f.poly.length >= 3), S = new Set(G);
  const net = G.reduce((t, f) => t + Math.abs(sArea(f.poly)) - all.filter(q => q && !S.has(q) && q.poly && q.poly.length >= 3 && q.area < f.area * 0.9 && pip(q.cx, q.cy, f.poly)).reduce((u, q) => u + Math.abs(sArea(q.poly)), 0), 0);
  const inS = (x, y) => rings.reduce((n, P) => n + (P && P.length >= 3 && pip(x, y, P) ? 1 : 0), 0) % 2 === 1;
  const fx = fixtures.filter(x => x && x.b && x.t !== 'other').reduce((t, x) => { const cx = (x.b[0] + x.b[2]) / 2, cy = (x.b[1] + x.b[3]) / 2, w = x.b[2] - x.b[0], h = x.b[3] - x.b[1], A = Math.abs(w * h); if (!inS(cx, cy)) return t; if (!G.some(f => pip(cx, cy, f.poly))) return t + A;
    if (!x.built) return t; let n = 0; for (let i = 0; i < 20; i++) for (let j = 0; j < 20; j++) { const u = x.b[0] + w * (i + 0.5) / 20, v = x.b[1] + h * (j + 0.5) / 20; if (inS(u, v) && !G.some(f => pip(u, v, f.poly))) n++; } return t + A * n / 400; }, 0);
  return Math.max(old, net) * 1.3 + 0.5 + fx;
}
