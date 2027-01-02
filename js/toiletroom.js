/* 便器がある、壁で囲まれた小部屋を、廊下・通路・玄関の区画から切り分ける（担当表41番・2026-12-30）。
 * PDF の図面では、線の 1〜2cm の切れ目から床が壁の中へもれて、トイレが廊下・玄関と1つの区画になっていた（ホテルAの4枚。トイレの手洗いの台の下が廊下の床になっている所も同じ）。
 * やり方：便器のまわりを細かいマスに分け、図の線（寸法線と、器具の絵の中の線は除く）を境目にして、便器から床を広げる。閉じた所（0.6〜4㎡）がその部屋。
 *   手洗い・洗面台は、台の手前の線1本だけで接している時に、台の下ごと部屋に入れる（かつの決まり「洗面台の下も、その部屋の床」）
 * 使うのは、次が全部そろった時だけ：
 *   ・まわりの半分以上が壁（間が 5〜40cm の2本線）。便所のブースの板（2〜4cm）で囲まれた所は、大きい便所の中の1つなので使わない
 *   ・今の区画が食い違っている：便器が、部屋よりずっと広い区画に入っている（はみ出しが 0.8㎡ 以上）か、部屋の一部がほかの区画の床になっている（0.12㎡ 以上）
 *   ・切り取る相手と、壁をはさまずに（線1本で）接しているのは扉の幅（1m）まで。それより長いのは、浴槽のふち・台の手前の線で、部屋の境目ではない（ユニットバスの浴槽だけを切り離さない）
 *   ・切り取った残りが、2つの部屋に割れない（幅の狭い壁の中の切れ端は、床ではないので捨てる）
 *   ・便器は2つまで（壁で囲まれた 4㎡ までの便所。3つ以上は、ブースの並ぶ大きい便所の一部かもしれない）
 * 手で囲んだ区画・対象外の区画には使わない。元の区画は cut に覚える。
 * 戻り：{ faces, open, cut: { 元の番号: { face, open, into } }, done: [{ i, area, from, taken }] } */
import { polyUnion, traceCells } from './openmerge.js';
import { uncoverRooms, wallShare } from './swallow.js';
import { liveOpen } from './openkeys.js';
import { scopeKind } from './outscope.js';
import { isRoomName } from './reader2/text.js';
import { tubIn } from './headname.js';

const BASIN = new Set(['counter', 'sink']), UNDER = new Set(['toilet', 'urinal', 'slop']), STAND = new Set(['counter', 'sink', 'slop', 'kitchen', 'trough']);
const r2 = v => Math.round(v * 100) / 100, r3 = v => Math.round(v * 1000) / 1000;
const pip = (x, y, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
const pArea = P => { let a = 0; P.forEach((p, i) => { const q = P[(i + 1) % P.length]; a += p[0] * q[1] - q[0] * p[1]; }); return Math.abs(a) / 2; };
const pLen = P => P.reduce((s, p, i) => { const q = P[(i + 1) % P.length]; return s + Math.hypot(q[0] - p[0], q[1] - p[1]); }, 0);
const boxOf = P => P.reduce((b, p) => [Math.min(b[0], p[0]), Math.min(b[1], p[1]), Math.max(b[2], p[0]), Math.max(b[3], p[1])], [Infinity, Infinity, -Infinity, -Infinity]);
const hitBox = (a, b) => a[2] > b[0] && a[0] < b[2] && a[3] > b[1] && a[1] < b[3];
const edgeD = (x, y, P) => { let d = Infinity; P.forEach((a, i) => { const b = P[(i + 1) % P.length], dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / L2)); d = Math.min(d, Math.hypot(a[0] + dx * t - x, a[1] + dy * t - y)); }); return d; };

/* 形をマスに塗る */
const paint = (P, G, set) => { for (let j = 0; j < G.H; j++) { const y = G.y0 + (j + 0.5) * G.cs, xs = []; for (let i = 0, m = P.length - 1; i < P.length; m = i++) { const a = P[i], c = P[m]; if ((a[1] > y) !== (c[1] > y)) xs.push(a[0] + (y - a[1]) * (c[0] - a[0]) / (c[1] - a[1])); } xs.sort((p, q) => p - q);
  for (let t = 0; t + 1 < xs.length; t += 2) { const i0 = Math.max(0, Math.ceil((xs[t] - G.x0) / G.cs - 0.5)), i1 = Math.min(G.W - 1, Math.floor((xs[t + 1] - G.x0) / G.cs - 0.5)); for (let i = i0; i <= i1; i++) set(j * G.W + i); } } };
const D4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/* 便器 b のまわりの、線で閉じた部屋。basins：近くの手洗い・洗面台の箱。stands：近くのほかの便器・小便器・掃除流しの箱（その下も床に入れる）。戻り { poly, area, basins } か null */
export function roomOfToilet(b, { segs = [], basins = [], stands = [], win = 2.6, cs = 0.015, min = 0.6, max = 4 } = {}) {
  const x0 = b[0] - win, y0 = b[1] - win, W = Math.ceil((b[2] - b[0] + 2 * win) / cs), H = Math.ceil((b[3] - b[1] + 2 * win) / cs), x1 = x0 + W * cs, y1 = y0 + H * cs, m = 0.02;
  const inBox = (q, B, k) => Math.min(q[0], q[2]) > B[0] + k && Math.max(q[0], q[2]) < B[2] - k && Math.min(q[1], q[3]) > B[1] + k && Math.max(q[1], q[3]) < B[3] - k;
  const near = segs.filter(s => s && Math.max(s[0], s[2]) >= x0 && Math.min(s[0], s[2]) <= x1 && Math.max(s[1], s[3]) >= y0 && Math.min(s[1], s[3]) <= y1), cut = B => [(B[0] + B[2]) / 2, (B[1] + B[3]) / 2];
  /* k：便器、kb：手洗いの、絵の線を消す範囲。箱のふちの線も消すと、箱と同じ幅の壁・台の線まで消えて外へもれることがあるので、まずふちを残し、だめな時にふちも消す */
  const draw = (k, kb) => {
    const lab = new Int32Array(W * H);   // 0 空き・-1 線・1〜 つながった空きの番号
    for (const s of near) { if (inBox(s, b, k) || basins.some(B => inBox(s, B, kb))) continue;
      const n = Math.max(1, Math.ceil(Math.hypot(s[2] - s[0], s[3] - s[1]) / (cs * 0.5))); let pi = -1, pj = -1;
      for (let t = 0; t <= n; t++) { const i = Math.floor((s[0] + (s[2] - s[0]) * t / n - x0) / cs), j = Math.floor((s[1] + (s[3] - s[1]) * t / n - y0) / cs); if (i < 0 || j < 0 || i >= W || j >= H) { pi = -1; continue; } lab[j * W + i] = -1; if (pi >= 0 && pi !== i && pj !== j) lab[pj * W + i] = -1; pi = i; pj = j; } }
    let no = 0; const info = new Map();
    const fill = seed => { const id = ++no, st = [seed], q = { id, n: 0, e: 0, ia: W, ib: 0, ja: H, jb: 0, leak: false }; lab[seed] = id; while (st.length) { const c = st.pop(), i = c % W, j = (c - i) / W; q.n++; q.ia = Math.min(q.ia, i); q.ib = Math.max(q.ib, i); q.ja = Math.min(q.ja, j); q.jb = Math.max(q.jb, j); if (i < 1 || j < 1 || i >= W - 1 || j >= H - 1) { q.leak = true; continue; } for (const [a, c2] of D4) { const e = (j + c2) * W + i + a; if (lab[e] === 0) { lab[e] = id; st.push(e); } else if (lab[e] !== id) q.e++; } } q.area = q.n * cs * cs; q.thin = 2 * q.area / Math.max(q.e * cs, 1e-6); q.w = (q.ib - q.ia + 1) * cs; q.h = (q.jb - q.ja + 1) * cs; info.set(id, q); return q; };
    /* 箱の中の、一番大きい空き */
    const at = (B, group = false) => { const got = new Set(); for (let j = Math.floor((B[1] + m - y0) / cs); j <= (B[3] - m - y0) / cs; j++) for (let i = Math.floor((B[0] + m - x0) / cs); i <= (B[2] - m - x0) / cs; i++) { if (i < 0 || j < 0 || i >= W || j >= H) continue; const e = j * W + i; if (lab[e] === 0) fill(e); if (lab[e] > 0) got.add(lab[e]); } let g = null; got.forEach(id => { const q = info.get(id); if (!g || q.n > g.n) g = q; }); if (!g || !group) return g;
      /* 台の絵が何重にもなっている時（鉢・台の縁）は、箱の中に収まる物を全部まとめて1つの台と見る */
      const x2 = i => x0 + i * cs, y2 = j => y0 + j * cs, L = [...got].map(id => info.get(id)).filter(q => !q.leak && x2(q.ia) >= B[0] - 0.06 && x2(q.ib) <= B[2] + 0.06 && y2(q.ja) >= B[1] - 0.06 && y2(q.jb) <= B[3] + 0.06); if (L.length < 2 || !L.includes(g)) return g;
      const id = ++no, q = { id, n: 0, ia: W, ib: 0, ja: H, jb: 0, leak: false }, S = new Set(L.map(o => o.id)); L.forEach(o => { q.n += o.n; q.ia = Math.min(q.ia, o.ia); q.ib = Math.max(q.ib, o.ib); q.ja = Math.min(q.ja, o.ja); q.jb = Math.max(q.jb, o.jb); });
      for (let j = q.ja; j <= q.jb; j++) for (let i = q.ia; i <= q.ib; i++) if (S.has(lab[j * W + i])) lab[j * W + i] = id; q.area = q.n * cs * cs; q.w = (q.ib - q.ia + 1) * cs; q.h = (q.jb - q.ja + 1) * cs; info.set(id, q); return q; };
    /* 線1本だけをはさんで接している相手と、その長さ */
    const touch = q => { const T = new Map(); for (let j = q.ja; j <= q.jb; j++) for (let i = q.ia; i <= q.ib; i++) { if (lab[j * W + i] !== q.id) continue; for (const [a, c] of D4) { let ln = 0; for (let d = 1; d <= 4; d++) { const p = i + a * d, r = j + c * d; if (p < 0 || r < 0 || p >= W || r >= H) break; const v = lab[r * W + p]; if (v === q.id) break; if (v === -1) { if (++ln > 3) break; } else { if (v === 0) fill(r * W + p); const id = lab[r * W + p]; T.set(id, (T.get(id) || 0) + cs); break; } } } } return T; };
    /* 形にする。床の中の短い線（注記の引き出し線・器具の絵のはみ出し）で出来る切り込みは埋める */
    const shape = q => { const ia = q.ia - 1, ja = q.ja - 1, w = q.ib - q.ia + 3, h = q.jb - q.ja + 3, on = new Uint8Array(w * h), R = 3; for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (lab[(j + ja) * W + i + ia] === q.id) on[j * w + i] = 1;
      /* 便器・小便器などの下も床。壁に付いた器具は、絵の線で囲まれた所が床から抜ける（2つ目の便器の下・タンクの下）。箱のすぐ外の4割以上がこの部屋の床なら、箱の中を全部床にする（2回：となり合う器具のため） */
      for (let g = 0; g < 2; g++) for (const B of [b, ...stands]) { const i0 = Math.round((B[0] - x0) / cs) - ia, i1 = Math.round((B[2] - x0) / cs) - ia - 1, j0 = Math.round((B[1] - y0) / cs) - ja, j1 = Math.round((B[3] - y0) / cs) - ja - 1; let all = 0, hit = 0; const see = (i, j, a, c) => { all++; for (let d = 1; d <= 4; d++) { const p = i + a * d, r = j + c * d; if (p >= 0 && r >= 0 && p < w && r < h && on[r * w + p]) { hit++; return; } } };
        for (let i = i0; i <= i1; i++) { see(i, j0, 0, -1); see(i, j1, 0, 1); } for (let j = j0; j <= j1; j++) { see(i0, j, -1, 0); see(i1, j, 1, 0); }
        if (all && hit >= all * 0.4) for (let j = Math.max(1, j0); j <= Math.min(h - 2, j1); j++) for (let i = Math.max(1, i0); i <= Math.min(w - 2, i1); i++) on[j * w + i] = 1; }
      for (let g = 0; g < 2; g++) { const add = []; for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { if (on[j * w + i]) continue; const see = (a, c) => { for (let d = 1; d <= R; d++) { const p = i + a * d, r = j + c * d; if (p < 0 || r < 0 || p >= w || r >= h) return false; if (on[r * w + p]) return true; } return false; }; if ((see(1, 0) && see(-1, 0)) || (see(0, 1) && see(0, -1))) add.push(j * w + i); } add.forEach(e => { on[e] = 1; }); }
      return traceCells((i, j) => i >= 0 && j >= 0 && i < w && j < h && on[j * w + i] === 1, w, h, x0 + ia * cs, y0 + ja * cs, cs); };
    return { info, at, touch, shape };
  };
  const good = Q => Q && !Q.leak && Q.area <= max && Q.area >= min && Math.min(Q.w, Q.h) >= 0.6;
  for (const k of [m, -m]) { let P = null; const got = [], L = [];
    for (const kb of [m, -m]) { const D = draw(k, kb), Q = D.at(b); if (!good(Q)) continue; if (!P) { P = D.shape(Q); if (!P) break; }
      const ids = new Set([Q.id]);
      for (const B of basins) { const c = cut(B); if (got.includes(B) || c[0] < x0 || c[0] > x1 || c[1] < y0 || c[1] > y1) continue; const q = D.at(B, true); if (!q) continue; if (ids.has(q.id)) { got.push(B); if (q === Q) { const P2 = D.shape(Q); if (P2 && pArea(P2) > pArea(P)) P = P2; } continue; }
        if (q.leak || q.area < 0.06 || q.area > 1.5 || Math.min(q.w, q.h) > 0.85) continue; const T = D.touch(q), t = T.get(Q.id) || 0; if (t < Math.max(q.w, q.h) * 0.5) continue;
        /* 台が、もっと広いほかの所（壁の中の細い帯は除く）にも線1本で開いている時は、どちらの部屋の台か決められない */
        let other = 0; T.forEach((v, id) => { const o = D.info.get(id); if (id !== Q.id && !ids.has(id) && o.area > 0.5 && o.thin > 0.2) other += v; }); if (other > t * 0.25) continue;
        const p = D.shape(q); if (!p) continue; ids.add(q.id); got.push(B); L.push(p); } }
    if (!P) continue; const poly = L.length ? polyUnion([P, ...L], 0.07) : P; if (!poly || poly.length < 4) continue;
    return { poly, area: pArea(poly), basins: got };
  }
  return null;
}

/* 扉の円弧の線を外し、扉の閉まる所に線を足す（外開きの扉では、扉の振れる所まで部屋に入り、内開きの扉では、床が円弧で切れるため）。
 * 円弧：扉の端のどちらかを中心にした、扉の幅（両開きは半分）と同じ半径の線（6cm まで違ってよい）。閉まる線と直角の 5cm 以上の線は、扉の枠（壁の厚みの線）なので外さない */
export function closeDoors(segs, open = {}, box = null) {
  const D = []; Object.values(open || {}).forEach(L => (L || []).forEach(o => { if (!o || o.ty !== 'd' || !o.a || !o.b) return; const L2 = Math.hypot(o.b[0] - o.a[0], o.b[1] - o.a[1]); if (L2 < 0.4 || (box && !hitBox([Math.min(o.a[0], o.b[0]) - L2, Math.min(o.a[1], o.b[1]) - L2, Math.max(o.a[0], o.b[0]) + L2, Math.max(o.a[1], o.b[1]) + L2], box))) return; D.push({ a: o.a, b: o.b, L: L2 }); }));
  if (!D.length) return segs;
  const arc = s => { const l = Math.hypot(s[2] - s[0], s[3] - s[1]); return D.some(d => l < d.L * 0.6 && !(l >= 0.05 && Math.abs((s[2] - s[0]) * (d.b[0] - d.a[0]) + (s[3] - s[1]) * (d.b[1] - d.a[1])) < l * d.L * 0.035) && [[d.a, d.L], [d.b, d.L], [d.a, d.L / 2], [d.b, d.L / 2]].some(([c, r]) => { const u = Math.hypot(s[0] - c[0], s[1] - c[1]), v = Math.hypot(s[2] - c[0], s[3] - c[1]); if (Math.abs(u - r) > 0.06 || Math.abs(v - r) > 0.06) return false; const m = [(s[0] + s[2]) / 2 - c[0], (s[1] + s[3]) / 2 - c[1]], q = Math.hypot(...m) || 1; return Math.abs(m[0] * (s[2] - s[0]) + m[1] * (s[3] - s[1])) < q * l * 0.12; })); };
  return segs.filter(s => !arc(s)).concat(D.map(d => { const ux = (d.b[0] - d.a[0]) / d.L, uy = (d.b[1] - d.a[1]) / d.L; return [d.a[0] - ux * 0.06, d.a[1] - uy * 0.06, d.b[0] + ux * 0.06, d.b[1] + uy * 0.06]; }));
}
/* 洗面所の中の、ガラスのトイレ（担当表46番・2026-12-31）。仕切りのガラス1枚と、ガラスの扉で囲んだトイレは、扉の両わき（動かないガラスの所）に線が無かったり、角に数cm のすき間があったりして、洗面所と1つの区画になっていた（ホテルAの4枚）。
 * 便器 b のそばの長い線（仕切り。70cm〜2.6m）の片方の端から、直角に向こうの壁まで（80cm〜1.9m）の間に、扉などの線が半分近く（45%以上。すき間は1つ 40cm まで・線のずれは 14cm まで）並んでいる所を、閉まっている物として線を足す。
 * 仕切りのもう片方の端は、15cm 以内の壁まで伸ばす。便器がその四角の中にある物だけ。戻り：足す線の組 [{ seals: [線, 線], area: だいたいの広さ }, …] */
export function glassSeals(b, segs = []) {
  const c = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2], near = segs.filter(s => s && Math.max(s[0], s[2]) >= c[0] - 3 && Math.min(s[0], s[2]) <= c[0] + 3 && Math.max(s[1], s[3]) >= c[1] - 3 && Math.min(s[1], s[3]) <= c[1] + 3).map(s => { const l = Math.hypot(s[2] - s[0], s[3] - s[1]) || 1e-9; return { s, l, ux: (s[2] - s[0]) / l, uy: (s[3] - s[1]) / l }; }), out = [], seen = new Set();
  for (const o of near) { if (o.l < 0.7 || o.l > 2.6) continue;
    for (const e of [0, 1]) { const E = e ? [o.s[2], o.s[3]] : [o.s[0], o.s[1]], ux = e ? -o.ux : o.ux, uy = e ? -o.uy : o.uy, sd = Math.sign((c[0] - E[0]) * -uy + (c[1] - E[1]) * ux) || 1, nx = -uy * sd, ny = ux * sd;   // u：仕切りの向き（端 E から中へ）、n：便器の側
      const f = (x, y) => [(x - E[0]) * ux + (y - E[1]) * uy, (x - E[0]) * nx + (y - E[1]) * ny], [cu, cn] = f(...c); if (cu < 0.25 || cu > 2.6 || cn < 0.25 || cn > 1.6) continue;
      const Q = near.map(q => ({ a: f(q.s[0], q.s[1]), b: f(q.s[2], q.s[3]), l: q.l })), par = Q.filter(q => q.l >= 0.6 && Math.abs(q.a[1] - q.b[1]) <= 0.03 * q.l), per = Q.filter(q => q.l >= 0.03 && Math.abs(q.a[0] - q.b[0]) <= 0.03 * q.l);
      /* 仕切りの続き：すぐ横（10cm 以内）に並んでつながる線（ガラスの先の、造り付けの棚のふち） */
      let len = o.l; const on = par.concat(Q.filter(q => q.l >= 0.2 && q.l < 0.6 && Math.abs(q.a[1] - q.b[1]) <= 0.03 * q.l)).filter(q => Math.abs(q.a[1] + q.b[1]) <= 0.2).map(q => [Math.min(q.a[0], q.b[0]), Math.max(q.a[0], q.b[0])]).sort((p, q) => p[0] - q[0]); on.forEach(r => { if (r[0] >= -0.05 && r[0] <= len + 0.05 && r[1] > len) len = r[1]; }); if (cu > len + 0.1 || len > 2.6) continue;
      /* 向こうの壁：端からの直角の線が当たる、便器より先の一番近い長い線（便器の下も通っている物） */
      const W = par.map(q => ({ n: (q.a[1] + q.b[1]) / 2, lo: Math.min(q.a[0], q.b[0]), hi: Math.max(q.a[0], q.b[0]) })).filter(q => q.n >= Math.max(0.8, cn + 0.1) && q.n <= 1.9 && q.lo <= 0.1 && q.hi >= cu).sort((p, q) => p.n - q.n)[0]; if (!W) continue; const T = W.n;
      const R = per.filter(q => Math.abs((q.a[0] + q.b[0]) / 2) <= 0.14).map(q => [Math.max(0, Math.min(q.a[1], q.b[1])), Math.min(T, Math.max(q.a[1], q.b[1]))]).filter(r => r[1] - r[0] >= 0.1).sort((p, q) => p[0] - q[0]); if (!R.length) continue;   // 10cm 未満の線（引手の金具など）は、すき間をふさぐ線とは見ない
      const M = []; R.forEach(r => { const t = M[M.length - 1]; if (t && r[0] <= t[1] + 0.02) t[1] = Math.max(t[1], r[1]); else M.push([...r]); });
      const cov = M.reduce((t, r) => t + r[1] - r[0], 0), gaps = [M[0][0], ...M.slice(1).map((r, i) => r[0] - M[i][1]), T - M[M.length - 1][1]]; if (cov < 0.45 * T || gaps.some(g => g > 0.4) || Math.max(...gaps) < 0.03 || !R.some(r => r[1] - r[0] >= 0.45)) continue;
      /* もう片方の端の先の壁 */
      const z = per.filter(q => q.l >= 0.3).map(q => ({ u: (q.a[0] + q.b[0]) / 2, lo: Math.min(q.a[1], q.b[1]), hi: Math.max(q.a[1], q.b[1]) })).filter(q => q.u >= len - 0.03 && q.u <= len + 0.15 && q.lo <= 0.3 && q.hi >= 0.3).sort((p, q) => p.u - q.u)[0]; if (!z) continue;
      const at = (u, n) => [E[0] + ux * u + nx * n, E[1] + uy * u + ny * n], P = at(0, T + 0.02), Z = at(z.u + 0.02, 0), F = at(len, 0), key = [...P, ...E].map(v => v.toFixed(2)).join(); if (seen.has(key)) continue; seen.add(key);
      out.push({ seals: [[E[0], E[1], P[0], P[1]], [F[0], F[1], Z[0], Z[1]]], area: T * z.u }); } }
  return out;
}
/* 部屋のふちのうち、斜めの短い線（扉の円弧など）に沿っている長さ。まっすぐ 25cm 以上続くふちの所は数えない（すぐ外の壁の中の、断熱材や下地の斜めの線） */
const slant = (P, segs) => { let ax = 0, best = 0; P.forEach((p, i) => { const q = P[(i + 1) % P.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l > best) { best = l; ax = Math.atan2(q[1] - p[1], q[0] - p[0]); } }); const bb = boxOf(P), E = P.map((p, i) => [p, P[(i + 1) % P.length]]).filter(([p, q]) => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]), t = Math.abs(((Math.atan2(q[1] - p[1], q[0] - p[0]) - ax) * 180 / Math.PI % 90 + 90) % 90); return l < 0.25 || Math.min(t, 90 - t) > 5; }); let n = 0; if (!E.length) return 0;
  for (const s of segs) { const l = Math.hypot(s[2] - s[0], s[3] - s[1]), x = (s[0] + s[2]) / 2, y = (s[1] + s[3]) / 2; if (l < 0.004 || l > 0.4 || x < bb[0] - 0.03 || x > bb[2] + 0.03 || y < bb[1] - 0.03 || y > bb[3] + 0.03) continue; const t = Math.abs(((Math.atan2(s[3] - s[1], s[2] - s[0]) - ax) * 180 / Math.PI % 90 + 90) % 90); if (Math.min(t, 90 - t) < 10 || !E.some(e => edgeD(x, y, e) <= 0.03)) continue; n += l; } return n; };

/* ガラスのトイレの扉：部屋のふち（15cm 以内）に沿った 50cm〜1m の線のうち、端を中心にした「線と同じ半径の円弧」（破線でもよい。合わせて 20cm 以上）がある物。無ければ null */
function glassDoor(P, segs) { const bb = boxOf(P), near = segs.filter(s => s && Math.max(s[0], s[2]) >= bb[0] - 1.1 && Math.min(s[0], s[2]) <= bb[2] + 1.1 && Math.max(s[1], s[3]) >= bb[1] - 1.1 && Math.min(s[1], s[3]) <= bb[3] + 1.1).map(s => ({ s, l: Math.hypot(s[2] - s[0], s[3] - s[1]) })), arcs = near.filter(q => q.l >= 0.01 && q.l <= 0.3); let best = null;
  for (const { s, l } of near) { if (l < 0.5 || l > 1 || edgeD(s[0], s[1], P) > 0.15 || edgeD(s[2], s[3], P) > 0.15 || edgeD((s[0] + s[2]) / 2, (s[1] + s[3]) / 2, P) > 0.15) continue;
    for (const [hx, hy] of [[s[0], s[1]], [s[2], s[3]]]) { let n = 0; for (const { s: q, l: m } of arcs) { const u = [q[0] - hx, q[1] - hy], v = [q[2] - hx, q[3] - hy]; if (Math.abs(Math.hypot(...u) - l) > 0.035 || Math.abs(Math.hypot(...v) - l) > 0.035) continue; const w = [u[0] + v[0], u[1] + v[1]]; if (Math.abs(w[0] * (q[2] - q[0]) + w[1] * (q[3] - q[1])) < 0.25 * Math.hypot(...w) * m) n += m; }
      if (n >= 0.2 && (!best || n > best.n)) best = { n, d: [[s[0], s[1]], [s[2], s[3]]] }; } }
  return best && best.d; }
export function splitToilets({ faces = [], fixtures = [], segs = [], walls = null, dims = null, texts = [], open = {}, off = {}, marks = {}, why = null } = {}) {
  const res = { faces, open, cut: {}, done: [] }, no = (x, r) => { if (why) why.push({ b: x.b, r }); };
  /* 寸法線：分かっている物と、長さとぴったり同じ数字（1cm 以内）がすぐ横（20cm 以内・中ほど）にある線（部屋の内のりの寸法。壁の線と 25cm ほどしか離れていないと、壁の2本線と見分けられず残っている） */
  const nums = (texts || []).map(t => ({ v: /^\d{1,2},?\d{3}$|^\d{3}$/.test(String(t.t).trim()) ? +String(t.t).replace(',', '') / 1000 : 0, x: +t.x, y: +t.y })).filter(t => t.v >= 0.6 && t.v <= 12);
  const dimNo = new Set(); nums.forEach(t => { let D = [], best = Infinity; segs.forEach((s, k) => { if (!s || Math.abs(s[0] - t.x) > t.v + 0.3 || Math.abs(s[1] - t.y) > t.v + 0.3) return; const L = Math.hypot(s[2] - s[0], s[3] - s[1]); if (Math.abs(t.v - L) > 0.012) return; const ux = (s[2] - s[0]) / L, uy = (s[3] - s[1]) / L, d = Math.abs((t.x - s[0]) * uy - (t.y - s[1]) * ux); if (d > 0.2 || Math.abs((t.x - s[0]) * ux + (t.y - s[1]) * uy - L / 2) > L * 0.3) return; D.push([k, d]); best = Math.min(best, d); }); D.forEach(([k, d]) => { if (d <= best + 0.015) dimNo.add(k); }); });   // 数字にいちばん近い線だけ（少し離れた、同じ長さの壁の線まで外さない）
  const S = segs.filter((s, k) => s && !(dims && dims.has(k)) && !dimNo.has(k)), FX = (fixtures || []).filter(x => x && x.b), WC = FX.filter(x => x.t === 'toilet'), mid = x => [(x.b[0] + x.b[2]) / 2, (x.b[1] + x.b[3]) / 2];
  const out = f => !!((off && off[f.i]) || (marks && marks[f.i] && marks[f.i].s === 'out'));
  let F = faces, op = null, nextI = Math.max(-1, ...faces.map(f => +f.i || 0)) + 1, nextNo = Math.max(0, ...faces.map(f => +f.no || 0)) + 1;
  for (const x of WC) { const c = mid(x);
    const zb = [x.b[0] - 3, x.b[1] - 3, x.b[2] + 3, x.b[3] + 3], S1 = S.filter(s => Math.max(s[0], s[2]) >= zb[0] && Math.min(s[0], s[2]) <= zb[2] && Math.max(s[1], s[3]) >= zb[1] && Math.min(s[1], s[3]) <= zb[3]), S2 = closeDoors(S1, op || open, zb), around = { basins: FX.filter(y => BASIN.has(y.t) && Math.hypot(mid(y)[0] - c[0], mid(y)[1] - c[1]) < 2.4).map(y => y.b), stands: FX.filter(y => y !== x && UNDER.has(y.t) && Math.hypot(mid(y)[0] - c[0], mid(y)[1] - c[1]) < 2.8).map(y => y.b) }; let R = roomOfToilet(x.b, { segs: S2, ...around }), w = R && wallShare(R.poly, S1), door = null;
    /* 洗面所・浴室の区画に入っている、ほかに便器も小便器も無い便器だけ、ガラスのトイレかを見る（大きい便所のブースには使わない） */
    if (!R || w.share < 0.5) { const H = F.filter(f => f && f.poly && f.poly.length > 2 && pip(...c, f.poly)).sort((p, q) => p.area - q.area)[0], by = FX.filter(y => y !== x && (H ? pip(...mid(y), H.poly) : Math.hypot(mid(y)[0] - c[0], mid(y)[1] - c[1]) < 3));   // H が無い：トイレの所が、どの区画にもなっていない
      if (!(H && (H.hand || out(H))) && by.some(y => BASIN.has(y.t) || y.t === 'bath') && !by.some(y => y.t === 'toilet' || y.t === 'urinal')) for (const g of glassSeals(x.b, S1)) { if (H && H.area - g.area < 1.5) continue; const R2 = roomOfToilet(x.b, { segs: S2.concat(g.seals), ...around, basins: [] }); if (!R2 || R2.area < 0.8 || R2.area > 3 || Math.abs(R2.area - g.area) > 0.25 * g.area) continue; const w2 = wallShare(R2.poly, S1); if (w2.share < 0.3) continue; R = R2; w = w2; door = glassDoor(R2.poly, S1) || true; break; } }
    if (!R) { no(x, 'open'); continue; }
    if (WC.filter(y => pip(...mid(y), R.poly)).length > 2 || FX.some(y => y.t === 'kitchen' && pip(...mid(y), R.poly)) || (texts || []).some(t => t && scopeKind(t.t) && pip(+t.x, +t.y, R.poly))) { no(x, 'two'); continue; }
    if (!door && slant(R.poly, S2) > 0.35) { no(x, 'arc'); continue; }   // 扉と分かっていない円弧がふちになっている（扉の振れる所まで広がっている）
    if (w.share < 0.5 && !door) { no(x, 'thin ' + r2(w.share)); continue; }
    /* 部屋と重なっている区画 */
    const rb = boxOf(R.poly), cs = 0.02, G = { x0: rb[0], y0: rb[1], cs, W: Math.ceil((rb[2] - rb[0]) / cs) + 1, H: Math.ceil((rb[3] - rb[1]) / cs) + 1 }, on = new Uint8Array(G.W * G.H); paint(R.poly, G, k => { on[k] = 1; });
    const over = []; for (const f of F) { if (!f || !f.poly || f.poly.length < 3 || !(f.area > 0) || !hitBox(boxOf(f.poly), rb)) continue; let n = 0; paint(f.poly, G, k => { if (on[k]) n++; }); const a = n * cs * cs; if (a > 0.03) over.push({ f, in: a, rest: Math.max(0, pArea(f.poly) - a) }); }
    const own = over.filter(o => pip(...c, o.f.poly)).sort((p, q) => p.f.area - q.f.area)[0] || null, isRoom = own && own.rest < 0.8, big = over.filter(o => o !== own || !isRoom).filter(o => o.in >= 0.12);
    if (own && isRoom && !big.length) { no(x, 'ok'); continue; }
    if (over.some(o => o.f.hand || out(o.f))) { no(x, 'hand/out'); continue; }
    if (isRoom && own.rest > Math.max(0.15, own.f.area * 0.25)) { no(x, 'shape'); continue; }
    if (big.some(o => o.rest < 0.5)) { no(x, 'small'); continue; }
    if (big.length > 2) { no(x, 'many'); continue; }
    const line = Math.max(0, ...big.map(o => w.bare.reduce((n, [u, v, l]) => n + (pip(u, v, o.f.poly) ? l : 0), 0))); if (line > 1 && !door) { no(x, 'line ' + r2(line)); continue; }
    /* 切り取る：部屋と、まわりの壁の帯を抜き、残りの一番大きい所を元の部屋にする */
    let bad = null; const parts = [];
    const carve = (o, fb, c2) => { const K = { x0: fb[0] - c2 * 2, y0: fb[1] - c2 * 2, cs: c2, W: Math.ceil((fb[2] - fb[0]) / c2) + 4, H: Math.ceil((fb[3] - fb[1]) / c2) + 4 }, g = new Int32Array(K.W * K.H);
      paint(o.f.poly, K, k => { g[k] = -1; }); let n0 = 0; for (const v of g) if (v) n0++; [R.poly, ...w.band].forEach(P => paint(P, K, k => { g[k] = 0; }));
      /* トイレのまわり 50cm の、幅 20cm 未満の帯（壁の中へもれた床）も抜く。横・縦に続く長さの短い方で見る */
      { const i0 = Math.max(0, Math.floor((rb[0] - 0.5 - K.x0) / c2)), i1 = Math.min(K.W - 1, Math.ceil((rb[2] + 0.5 - K.x0) / c2)), j0 = Math.max(0, Math.floor((rb[1] - 0.5 - K.y0) / c2)), j1 = Math.min(K.H - 1, Math.ceil((rb[3] + 0.5 - K.y0) / c2)), lim = Math.round(0.2 / c2), kill = [];
        const run = (i, j, a, b) => { let n = 1; for (const z of [1, -1]) for (let d = 1; d <= lim; d++) { const p = i + a * d * z, r = j + b * d * z; if (p < 0 || r < 0 || p >= K.W || r >= K.H || !g[r * K.W + p]) break; n++; } return n; };
        for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (g[j * K.W + i] && Math.min(run(i, j, 1, 0), run(i, j, 0, 1)) < lim) kill.push(j * K.W + i); kill.forEach(k => { g[k] = 0; }); }
      const L = []; for (let k = 0; k < g.length; k++) { if (g[k] !== -1) continue; const id = L.length + 1, st = [k], q = { id, n: 0, e: 0, ia: K.W, ib: 0, ja: K.H, jb: 0 }; g[k] = id; while (st.length) { const z = st.pop(), i = z % K.W, j = (z - i) / K.W; q.n++; q.ia = Math.min(q.ia, i); q.ib = Math.max(q.ib, i); q.ja = Math.min(q.ja, j); q.jb = Math.max(q.jb, j); for (const [a, b] of D4) { const e = (j + b) * K.W + i + a; if (g[e] === -1) { g[e] = id; st.push(e); } else if (g[e] !== id) q.e++; } } q.area = q.n * c2 * c2; q.thin = 2 * q.area / Math.max(q.e * c2, 1e-6); L.push(q); }
      L.sort((p, q) => q.n - p.n); if (!L.length) return { bad: 'empty' };
      /* 壁の中を通ってつながっていた、台の下（ミニバーなど）は、元の部屋の床ではない。後の「台の下を床に入れる」段（js/fixfloor.js）が、台の手前の部屋に入れる */
      const stand = q => q.area <= 2.5 && q.thin <= 0.45 && FX.some(y => { if (!STAND.has(y.t) || y === x) return false; const [u, v] = mid(y), i = Math.floor((u - K.x0) / c2), j = Math.floor((v - K.y0) / c2); for (let a = -4; a <= 4; a++) for (let b = -4; b <= 4; b++) { const p = i + a, r = j + b; if (p >= 0 && r >= 0 && p < K.W && r < K.H && g[r * K.W + p] === q.id) return true; } return false; });
      if (L.slice(1).some(q => q.area > 0.5 && q.thin > 0.25 && !stand(q))) return { bad: 'split' };
      const q = L[0], P = traceCells((i, j) => i >= 0 && j >= 0 && i < K.W && j < K.H && g[j * K.W + i] === q.id, K.W, K.H, K.x0, K.y0, c2, false, [q.ia, q.ja, q.ib, q.jb]); if (!P || P.length < 4 || pArea(P) - q.area > 0.15 + Math.max(0, pArea(o.f.poly) - n0 * c2 * c2)) return { bad: 'shape2' };
      return { o, poly: P, area: r2(Math.max(0.01, Math.min(o.f.area, o.f.area - (n0 * c2 * c2 - q.area)))) }; };
    /* 便所のまわりの壁の中をぐるっと回って輪になっている（残りの真ん中に便所の穴が空く）時は、壁の中の切れ端を外して作り直す（js/swallow.js・担当表42番）。
     * 線は、家具を外した線（walls）に、便所を囲む壁の線を足した物。家具を外す時に、建物の壁から離れた便所の壁まで「机などのかたまり」と間違えて外していることがあるため */
    const ringOff = (o, R, w, S1) => { const on = p => edgeD(p[0], p[1], R.poly) <= 0.05 || w.band.some(P => pip(p[0], p[1], P) || edgeD(p[0], p[1], P) <= 0.03), ring = S1.filter(s => on([s[0], s[1]]) && on([s[2], s[3]]) && on([(s[0] + s[2]) / 2, (s[1] + s[3]) / 2]));
      const U = uncoverRooms({ faces: [o.f], segs: walls.concat(ring), rooms: [{ poly: R.poly, area: Math.max(1, R.area) }] }); return U.done.length ? { o, poly: U.faces[0].poly, area: r2(U.faces[0].area), more: U.faces.slice(1) } : null; };   // more：壁の向こうに離れた所（収納など）。別の区画にする
    /* 広い区画（マスが 40万より多い）は、3倍粗いマスで先に試し、だめなら細かくは見ない（速さのため） */
    for (const o of big) { const fb = boxOf(o.f.poly), w2 = fb[2] - fb[0], h2 = fb[3] - fb[1], c2 = Math.max(0.02, Math.max(w2, h2) / 1500); let r = w2 * h2 / (c2 * c2) > 4e5 ? carve(o, fb, c2 * 3) : {}; if (!r.bad) r = carve(o, fb, c2); if (r.bad === 'shape2' && walls && big.length === 1) r = ringOff(o, R, w, S1) || r; if (r.bad) { bad = r.bad; break; } parts.push(r); }
    if (bad) { no(x, bad); continue; }
    if (!op) op = liveOpen(F, open);
    /* 部屋の名前：中にある部屋名の字。無ければ、今の区画が部屋そのものの時だけ、その名前 */
    const nm = (texts || []).filter(t => t && isRoomName(t.t) && pip(+t.x, +t.y, R.poly)).map(t => String(t.t).normalize('NFKC').replace(/\s+/g, ''))[0] || (isRoom ? own.f.name : '') || '';
    const strip = f => { const { i, no: n, name, area, peri, poly, cx, cy, ps, ...rest } = f; return rest; }, geo = P => ({ poly: P.map(p => [r3(p[0]), r3(p[1])]), peri: r3(pLen(P)) });
    const T = { ...(isRoom ? own.f : strip(big[0] ? big[0].f : {})), i: isRoom ? own.f.i : nextI++, no: isRoom ? own.f.no : nextNo++, name: nm, ...geo(R.poly), area: r2(R.area), cx: r3(c[0]), cy: r3(c[1]), wcRoom: true };
    const swap = new Map(), gone = [], extra = []; parts.forEach(p => { const f = p.o.f, i = nextI++, near = (t => (t ? { cx: +t.x, cy: +t.y } : {}))((texts || []).find(t => t && f.name && String(t.t).normalize('NFKC').replace(/\s+/g, '') === f.name && pip(+t.x, +t.y, p.poly)));
      const keep = f.name && !near.cx && f.name === nm ? '' : f.name; const z = { ...f, i, name: keep, ...geo(p.poly), area: p.area, ...near, nameCut: f.i }; swap.set(f, z); gone.push(f.i);
      const runs = (op[String(f.i)] || []), ofT = r => r.a && r.b && edgeD((r.a[0] + r.b[0]) / 2, (r.a[1] + r.b[1]) / 2, R.poly) < edgeD((r.a[0] + r.b[0]) / 2, (r.a[1] + r.b[1]) / 2, p.poly);
      op[String(i)] = runs.filter(r => !ofT(r)); const mv = runs.filter(r => ofT(r) && r.ty === 'd'); if (mv.length) op[String(T.i)] = [...(op[String(T.i)] || []), ...mv]; delete op[String(f.i)];
      const ex = (p.more || []).map(m => { const { nameCut, ...b } = strip(f), z = { ...b, i: nextI++, no: nextNo++, name: '', ...geo(m.poly), area: r2(m.area), cx: r3(m.poly.reduce((t, q) => t + q[0], 0) / m.poly.length), cy: r3(m.poly.reduce((t, q) => t + q[1], 0) / m.poly.length) }; extra.push(z); return z.i; });
      res.cut[f.i] = { face: { ...f }, open: runs, into: isRoom ? [i, ...ex] : [i, T.i, ...ex] }; });
    /* 部屋の途中になった「扉の無い開口」は消す */
    if (op[String(T.i)]) { op[String(T.i)] = op[String(T.i)].filter(r => r.ty === 'd' || !r.a || !r.b || edgeD((r.a[0] + r.b[0]) / 2, (r.a[1] + r.b[1]) / 2, R.poly) <= 0.06); if (!op[String(T.i)].length) delete op[String(T.i)]; }
    /* ガラスの扉：トイレと、切り取った残りの両方に付ける */
    if (door && door !== true) { const L = Math.hypot(door[1][0] - door[0][0], door[1][1] - door[0][1]), n = [-(door[1][1] - door[0][1]) / L, (door[1][0] - door[0][0]) / L], m = [(door[0][0] + door[1][0]) / 2, (door[0][1] + door[1][1]) / 2], q = pip(m[0] + n[0] * 0.1, m[1] + n[1] * 0.1, R.poly) ? -1 : 1, D = k => ({ ty: 'd', a: door[0].map(r3), b: door[1].map(r3), n: [r3(n[0] * q * k), r3(n[1] * q * k)], len: r2(L), src: 'glass' }), had = i => (op[String(i)] || []).some(r => r.ty === 'd' && r.a && r.b && Math.hypot((r.a[0] + r.b[0]) / 2 - m[0], (r.a[1] + r.b[1]) / 2 - m[1]) < 0.4);
      if (!had(T.i)) op[String(T.i)] = [...(op[String(T.i)] || []), D(1)]; parts.map(p => swap.get(p.o.f)).forEach(z => { if (!had(z.i) && edgeD(m[0] + n[0] * q * 0.05, m[1] + n[1] * q * 0.05, z.poly) < 0.15) op[String(z.i)] = [...(op[String(z.i)] || []), D(-1)]; }); }
    /* となりの切れ端に「トイレ」の字の名前だけが付いていた時（字は切り分けたトイレの中にある）は、名前を外す（担当表46番。洗面所の切れ端が「トイレ」のままで、部屋の名前が「洗面化粧台・トイレ」になっていた） */
    if (nm) F.forEach(f => { if (f === own?.f || swap.has(f) || f.hand || f.name !== nm || FX.some(y => /^(toilet|urinal)$/.test(y.t) && pip(...mid(y), f.poly)) || !f.poly.some(q => edgeD(q[0], q[1], R.poly) <= 0.5) || (texts || []).some(t => t && nk(t.t) === nk(nm) && pip(+t.x, +t.y, f.poly))) return; swap.set(f, { ...f, name: '' }); });
    F = F.map(f => (swap.has(f) ? swap.get(f) : isRoom && f === own.f ? T : f)); if (!isRoom) F = F.concat([T]); F = F.concat(extra);
    res.done.push({ i: T.i, area: T.area, name: nm, room: !!isRoom, from: gone, rest: parts.map(p => swap.get(p.o.f).i), wall: r2(w.share), taken: big.map(o => r2(o.in)), was: own ? own.f.area : 0, ...(extra.length ? { extra: extra.map(z => z.i) } : {}) });
  }
  if (res.done.length) { res.faces = F; res.open = op; }
  return res;
}

/* 部屋の候補（範囲と名前）を、分けた区画に付け替える。
 * 切り取られた区画は、残りの方に替える。新しく分けたトイレは、「トイレ・化粧室」などの名前の候補がその区画に付いていれば、その候補をもらい、残りは名前の無い候補に出す。無ければ新しい候補を作る */
const nk = t => String(t || '').normalize('NFKC').replace(/\s+/g, ''), WC_NAME = /便所|トイレ|WC|化粧室|手洗|toilet|restroom|lavatory/i;
export function rezoneToilets(zones = [], done = [], faces = [], texts = [], newId = null) {
  const F = new Map((faces || []).filter(Boolean).map(f => [f.i, f])), sum = L => Math.round(L.reduce((s, i) => s + ((F.get(i) || {}).area || 0), 0) * 10) / 10; let Z = (zones || []).map(z => ({ ...z, faces: [...(z.faces || [])] })), n = 0;
  const id = i => (newId ? newId() : 'zwc' + i + '_' + n++), mk = (name, L) => { const f = F.get(L[0]) || {}; return { id: id(L[0]), fixed: false, name, faces: L, area: sum(L), x: f.cx, y: f.cy }; };
  for (const d of done) { const T = F.get(d.i); if (!T) continue;
    (d.extra || []).forEach(k => Z.push(mk('', [k])));   // 壁の向こうに離れた所（収納など）は、名前の無い候補にする
    d.from.forEach((k, a) => Z.forEach(z => { if (z.faces.includes(k)) { z.faces = [...new Set(z.faces.map(i => (i === k ? d.rest[a] : i)))]; z.area = sum(z.faces); } }));
    if (Z.some(z => z.faces.includes(d.i))) continue;
    const holds = z => z.faces.some(i => { const f = F.get(i); return f && (texts || []).some(t => t && nk(t.t) === nk(z.name) && pip(+t.x, +t.y, f.poly)); });
    /* 名前の字がその区画の中に無いのに、トイレの名前が付いている候補（字がトイレの中にある・器具から付けた名前） */
    const take = Z.find(z => !z.fixed && z.name && (d.rest.some(i => z.faces.includes(i)) ? WC_NAME.test(nk(z.name)) || nk(z.name) === nk(d.name) : d.name && nk(z.name) === nk(d.name)) && !holds(z));
    if (take) { const L = d.rest.length ? take.faces.filter(i => d.rest.includes(i)) : take.faces, stay = take.faces.filter(i => !L.includes(i)); take.faces = [...stay, d.i]; take.area = sum(take.faces); if (L.length) Z.push(mk((F.get(L[0]) || {}).name || '', L)); }
    else Z.push(mk(d.name || 'トイレ', [d.i])); }
  return Z;
}

/* 区画のふちのうち、薄い板（すぐ外の線から 1.5〜6.5cm の所に2本目の線があり、その先 20cm までに線が無い＝便所のブースのパネル）に沿っている長さ（m）。壁（間が 6.5cm より広い2本線）と、仕上げの線が重なった壁、ガラス1枚の線は数えない */
export function panelLen(P, segs = []) {
  const bb = boxOf(P), near = (segs || []).filter(s => s && Math.max(s[0], s[2]) >= bb[0] - 0.3 && Math.min(s[0], s[2]) <= bb[2] + 0.3 && Math.max(s[1], s[3]) >= bb[1] - 0.3 && Math.min(s[1], s[3]) <= bb[3] + 0.3 && Math.hypot(s[2] - s[0], s[3] - s[1]) >= 0.15); let sum = 0;
  P.forEach((a, i) => { const c = P[(i + 1) % P.length], L = Math.hypot(c[0] - a[0], c[1] - a[1]); if (L < 0.03) return; const ux = (c[0] - a[0]) / L, uy = (c[1] - a[1]) / L, N = pip((a[0] + c[0]) / 2 - uy * 0.02, (a[1] + c[1]) / 2 + ux * 0.02, P) ? [uy, -ux] : [-uy, ux], n = Math.max(1, Math.round(L / 0.05));
    for (let e = 0; e < n; e++) { const t = (e + 0.5) * L / n, x = a[0] + ux * t, y = a[1] + uy * t, H = []; for (const s of near) { const dx = s[2] - s[0], dy = s[3] - s[1], q = N[0] * dy - N[1] * dx; if (Math.abs(q) < Math.hypot(dx, dy) * 0.98) continue; const h = ((s[0] - x) * dy - (s[1] - y) * dx) / q, u = ((s[0] - x) * N[1] - (s[1] - y) * N[0]) / q; if (h >= -0.045 && h <= 0.27 && u >= -0.002 && u <= 1.002) H.push(h); }
      if (!H.length) continue; const h0 = Math.min(...H), G = H.map(h => h - h0); if (h0 <= 0.06 && Math.max(...G.filter(h => h <= 0.065)) >= 0.015 && !G.some(h => h > 0.065 && h <= 0.2)) sum += L / n; } });
  return sum;
}
/* トイレのブース（js/lighting.js の boothHosts：2.5㎡ 以下で便器が1つの区画）のうち、パネルのブースではなく、壁で囲まれた1人用のトイレの部屋（担当表47番・2027-01-01。住宅・店・ホテルのトイレまで「トイレブース」の行に数えていた）。
 * hosts：{ ブースの区画の番号: ドアの外の区画 }。次のどれか：
 *   ・もう部屋として切り分けてある（wcRoom）・浴槽がその区画にある（ユニットバス）
 *   ・大きい便所の中ではなく（同じ候補・ドアの外の部屋に、ほかの便器も小便器も無い。ドアの外が便所でもない。「男子便所」のような候補に前の部屋が付いた物でもない）、まわりに薄い板がほとんど無い（1.2m 未満。同じ候補にほかの区画がある時は、前の部屋の付いた便所かもしれないので 20cm 未満）
 * どちらか決められない物（壁で囲んだ、便所の中の大便器の部屋など）は、今まで通りブースのまま。戻り：区画の番号の Set */
export function walledToilets({ faces = [], fixtures = [], segs = [], zones = [], hosts = {} } = {}) {
  const F = new Map((faces || []).filter(f => f && f.poly && f.poly.length > 2).map(f => [String(f.i), f])), FX = (fixtures || []).filter(x => x && x.b), mid = x => [(x.b[0] + x.b[2]) / 2, (x.b[1] + x.b[3]) / 2], zoneOf = i => (zones || []).find(z => z && (z.faces || []).some(k => String(k) === String(i))), out = new Set();
  const wcs = f => (f ? FX.filter(x => (x.t === 'toilet' || x.t === 'urinal') && pip(...mid(x), f.poly)).length : 0), MANY = /男|女|幼児|園児/, wcName = f => !!f && (WC_NAME.test(nk(f.name)) || MANY.test(nk((zoneOf(f.i) || {}).name)));
  for (const [i, host] of Object.entries(hosts || {})) { const f = F.get(String(i)); if (!f) continue; if (f.wcRoom || FX.some(x => (x.t === 'bath' || x.t === 'tub') && tubIn(x.b, f.poly))) { out.add(f.i); continue; }
    const z = zoneOf(i), rest = ((z && z.faces) || []).map(k => F.get(String(k))).filter(g => g && g !== f); if (rest.some(wcs) || (host && (wcs(host) || (!rest.includes(host) && wcName(host)))) || (rest.length && MANY.test(nk(z.name)))) continue;
    if (panelLen(f.poly, segs) < (rest.length ? 0.2 : 1.2)) out.add(f.i); }
  return out;
}
