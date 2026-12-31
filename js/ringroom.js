/* 真ん中に別の部屋のかたまり（便所・階段・EV など）がある部屋の、穴を抜く（バグ探し・2026-12-30）。画面に触らない。
 * 区画の広さは「外まわりの内側ぜんぶ」で数えているので、まわりをぐるっと囲む部屋（センターコアの事務室・ロの字の廊下）は、
 *   ・真ん中のかたまりの床まで、その部屋の㎡に入っていた（真ん中の部屋の㎡と二重。455㎡ の事務室で 50㎡）
 *   ・真ん中のかたまりのまわりの壁が、その部屋の壁に入っていなかった（27m）
 *   ・「ほかの区画をいくつも囲んでいる区画（図枠など）」と見て、「全部選ぶ」・3D・④確認からも外れていた
 * 部屋の名前が直に書いてあって、壁（2本線）で囲まれた 1㎡ 以上の部屋が中にまるごと入っている区画だけを直す。図枠・建物の外まわりには名前が付かないので当たらない。
 * かたまりは、中の部屋の床と、そのまわりの壁の厚みと、部屋と部屋の間の壁（40cm まで）と、扉の所の壁の厚みと、
 * 部屋と部屋の間（1.8m まで）にあって、まわりの部屋から線を越えないと行けない所（区画になっていないブース・パイプスペース）。
 * 直した区画は、形に穴を細い切り込みでつなぎ（ほかの段と同じ持ち方）、cores に穴の形を持つ（部屋のまわりの長さに足すため。js/roomshell.js）。
 * 戻り：{ faces, open, done: [{ i, was, area, core（穴の㎡）, len（穴のまわり）, rooms: [中の区画] }] } */
import { traceCells } from './openmerge.js';
import { bridge } from './floorfill.js';
import { inPt } from './facemerge.js';
import { wallShare } from './swallow.js';
import { snapFaces } from './polysnap.js';
const r3 = v => Math.round(v * 1000) / 1000, r2 = v => Math.round(v * 100) / 100;
const pip = (x, y, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
const sArea = P => { let t = 0; for (let i = 0, j = P.length - 1; i < P.length; j = i++) t += (P[j][0] + P[i][0]) * (P[i][1] - P[j][1]); return t / 2; };
const pLen = P => P.reduce((s, p, i) => { const q = P[(i + 1) % P.length]; return s + Math.hypot(q[0] - p[0], q[1] - p[1]); }, 0);
const boxOf = P => P.reduce((b, p) => [Math.min(b[0], p[0]), Math.min(b[1], p[1]), Math.max(b[2], p[0]), Math.max(b[3], p[1])], [Infinity, Infinity, -Infinity, -Infinity]);
const dSeg = (x, y, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy, t = l ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / l)) : 0; return Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy); };
export const ringDistOf = (x, y, L) => { let m = Infinity; for (const P of L) for (let i = 0; i < P.length; i++) m = Math.min(m, dSeg(x, y, P[i], P[(i + 1) % P.length])); return m; };

/* 四角い筆で太らせる（grow）・細らせる。r はマスの数 */
function box(S, W, H, r, grow) {
  const T = new Uint8Array(W * H), O = new Uint8Array(W * H), run = (src, dst, n, m, a, b) => { for (let j = 0; j < m; j++) { let c = 0; const o = j * b; for (let i = 0; i < Math.min(n, r); i++) c += src[o + i * a]; for (let i = 0; i < n; i++) { if (i + r < n) c += src[o + (i + r) * a]; if (i - r - 1 >= 0) c -= src[o + (i - r - 1) * a]; const k = Math.min(n - 1, i + r) - Math.max(0, i - r) + 1; dst[o + i * a] = (grow ? c > 0 : c === k) ? 1 : 0; } } };
  run(S, T, W, H, 1, W); run(T, O, H, W, W, 1); return O;
}

/* 帯の厚み（長さで重みを付けた真ん中の値） */
const thick = B => { const L = B.map(b => [Math.hypot(b[3][0] - b[0][0], b[3][1] - b[0][1]), Math.hypot(b[1][0] - b[0][0], b[1][1] - b[0][1])]).sort((p, q) => p[0] - q[0]), all = L.reduce((s, q) => s + q[1], 0); let t = 0; for (const [d, l] of L) { t += l; if (t >= all / 2) return d; } return 0; };

export function ringRooms({ faces = [], open = {}, segs = [], skip = () => false, cs = 0.03 } = {}) {
  const F = (faces || []).filter(f => f && f.poly && f.poly.length > 2 && f.area > 0), done = [], swap = new Map(); let op = open;
  const memo = new Map(), walls = g => { if (!memo.has(g)) memo.set(g, wallShare(g.poly, segs)); return memo.get(g); };
  for (const f of F) {
    if (f.hand || f.cores || f.area < 8 || !String(f.name || '').trim() || skip(f)) continue;
    const bb = boxOf(f.poly), pA = Math.abs(sArea(f.poly)), K = F.filter(g => { if (g === f || g.area >= f.area * 0.9 || g.area < 0.3 || skip(g)) return false; const q = boxOf(g.poly); if (q[0] < bb[0] || q[1] < bb[1] || q[2] > bb[2] || q[3] > bb[3]) return false; const c = inPt(g.poly); return pip(c[0], c[1], f.poly); });
    /* 広さに、中の部屋の分がもう入っていない区画は、直さない */
    const inA = K.reduce((s, g) => s + g.area, 0); if (!K.length || f.area < pA - inA * 0.6) continue;
    const real = K.filter(g => g.area >= 1 && walls(g).share >= 0.5); if (!real.length) continue;
    const B = K.map(g => boxOf(g.poly)).reduce((a, q) => [Math.min(a[0], q[0]), Math.min(a[1], q[1]), Math.max(a[2], q[2]), Math.max(a[3], q[3])]), m = 2.2, x0 = B[0] - m, y0 = B[1] - m, W = Math.ceil((B[2] - B[0] + 2 * m) / cs), H = Math.ceil((B[3] - B[1] + 2 * m) / cs), N = W * H; if (N > 4e6) continue;
    const paint = (P, M) => { const q = boxOf(P); for (let j = Math.max(0, Math.floor((q[1] - y0) / cs) - 1); j <= Math.min(H - 1, Math.ceil((q[3] - y0) / cs) + 1); j++) { const y = y0 + (j + 0.5) * cs, xs = []; for (let i = 0, k = P.length - 1; i < P.length; k = i++) { const a = P[i], b = P[k]; if ((a[1] > y) !== (b[1] > y)) xs.push(a[0] + (y - a[1]) * (b[0] - a[0]) / (b[1] - a[1])); } xs.sort((p, r) => p - r);
      for (let t = 0; t + 1 < xs.length; t += 2) for (let i = Math.max(0, Math.ceil((xs[t] - x0) / cs - 0.5)); i <= Math.min(W - 1, Math.floor((xs[t + 1] - x0) / cs - 0.5)); i++) M[j * W + i] = 1; } };
    const M = new Uint8Array(N), near = new Uint8Array(N);
    for (const g of K) { const w = walls(g), D = thick(w.band), G = new Uint8Array(N); paint(g.poly, G); for (let k = 0; k < N; k++) if (G[k]) M[k] = 1; w.band.forEach(b => paint(b, M));
      if (D > 0) { const E = box(G, W, H, Math.round(D / cs), true); for (let k = 0; k < N; k++) if (E[k]) near[k] = 1; } }
    /* 部屋と部屋の間の壁（40cm まで）を埋める。扉の所の切れ目（1.8m まで）は、壁の厚みの中だけ埋める */
    const close = (S, r) => box(box(S, W, H, r, true), W, H, r, false), C1 = close(M, Math.round(0.21 / cs)), C2 = close(M, Math.round(0.9 / cs));
    /* まわりの部屋から、線を越えずに行ける所 */
    const go = new Uint8Array(N), fl = []; for (const q of [...segs, ...(op[String(f.i)] || []).filter(r => Array.isArray(r.a) && Array.isArray(r.b)).map(r => [...r.a, ...r.b])]) { if (!q || Math.max(q[0], q[2]) < x0 || Math.min(q[0], q[2]) > x0 + W * cs || Math.max(q[1], q[3]) < y0 || Math.min(q[1], q[3]) > y0 + H * cs) continue; const n = Math.max(1, Math.ceil(Math.hypot(q[2] - q[0], q[3] - q[1]) / (cs * 0.45))); for (let t = 0; t <= n; t++) { const i = Math.floor((q[0] + (q[2] - q[0]) * t / n - x0) / cs), j = Math.floor((q[1] + (q[3] - q[1]) * t / n - y0) / cs); if (i >= 0 && j >= 0 && i < W && j < H) go[j * W + i] = 2; } }
    for (let i = 0; i < W; i++) for (const k of [i, (H - 1) * W + i]) if (!go[k]) { go[k] = 1; fl.push(k); } for (let j = 0; j < H; j++) for (const k of [j * W, j * W + W - 1]) if (!go[k]) { go[k] = 1; fl.push(k); }
    while (fl.length) { const k = fl.pop(), i = k % W; for (const [z, ok] of [[k + 1, i + 1 < W], [k - 1, i > 0], [k + W, k + W < N], [k - W, k >= W]]) if (ok && !go[z] && !M[z]) { go[z] = 1; fl.push(z); } }
    for (let k = 0; k < N; k++) M[k] = C1[k] || (near[k] && go[k] !== 1) || (C2[k] && (near[k] || go[k] !== 1)) ? 1 : 0;
    /* つながったかたまりごとに、外まわりを取る（中の穴＝区画になっていないシャフトなどは、かたまりの中） */
    const lab = new Int32Array(N), Q = [], st = []; for (let s = 0; s < N; s++) { if (!M[s] || lab[s]) continue; const q = { id: Q.length + 1, a: W, b: H, c: 0, d: 0, n: 0 }; st.length = 0; st.push(s); lab[s] = q.id; while (st.length) { const k = st.pop(), i = k % W, j = (k - i) / W; q.n++; q.a = Math.min(q.a, i); q.c = Math.max(q.c, i); q.b = Math.min(q.b, j); q.d = Math.max(q.d, j); for (const [z, ok] of [[k + 1, i + 1 < W], [k - 1, i > 0], [k + W, j + 1 < H], [k - W, j > 0]]) if (ok && M[z] && !lab[z]) { lab[z] = q.id; st.push(z); } } Q.push(q); }
    const at = (x, y) => { const i = Math.floor((x - x0) / cs), j = Math.floor((y - y0) / cs); return i >= 0 && j >= 0 && i < W && j < H ? lab[j * W + i] : 0; }, holes = [];
    for (const q of Q) { const mem = K.filter(g => { const c = inPt(g.poly); return at(c[0], c[1]) === q.id; }); if (!mem.some(g => real.includes(g))) continue;
      let P = traceCells((i, j) => i >= 0 && j >= 0 && i < W && j < H && lab[j * W + i] === q.id, W, H, x0, y0, cs, false, [q.a, q.b, q.c, q.d]); if (!P || P.length < 4) continue;
      P = snapFaces([{ i: 0, poly: P, area: Math.abs(sArea(P)) }], segs).faces[0].poly;
      /* かたまりが外まわりにくっついている（ロの字ではない）時は、触らない */
      if (P.filter(p => !pip(p[0], p[1], f.poly)).length || P.some((p, i) => { const r = P[(i + 1) % P.length]; return ringDistOf((p[0] + r[0]) / 2, (p[1] + r[1]) / 2, [f.poly]) < 0.3; })) continue;
      holes.push({ P, a: Math.abs(sArea(P)), len: pLen(P), rooms: mem.map(g => g.i) }); }
    if (!holes.length) continue; const cut = holes.reduce((s, h) => s + h.a, 0), A = Math.min(f.area, Math.max(pA, f.area) - cut); if (!(A > f.area * 0.3)) continue;
    const outer = sArea(f.poly) > 0 ? f.poly : f.poly.slice().reverse(), HP = holes.map(h => (sArea(h.P) > 0 ? h.P.slice().reverse() : h.P).map(p => [r3(p[0]), r3(p[1])])), poly = bridge(outer, HP), len = holes.reduce((s, h) => s + h.len, 0);
    swap.set(f, { ...f, poly, area: r3(A), peri: r3((+f.peri || pLen(f.poly)) + len), cores: HP });
    /* 扉は、新しいふち（外まわりと、かたまりのまわり）にある物だけ。かたまりの中の扉（便所のブースなど）は、この部屋の扉ではない */
    const k = String(f.i), L = [f.poly, ...HP]; if (op[k]) { const keep = op[k].filter(r => !Array.isArray(r.a) || !Array.isArray(r.b) || ringDistOf((r.a[0] + r.b[0]) / 2, (r.a[1] + r.b[1]) / 2, L) <= 0.35); if (keep.length !== op[k].length) { op = { ...op }; if (keep.length) op[k] = keep; else delete op[k]; } }
    done.push({ i: f.i, was: r2(f.area), area: r2(A), core: r2(cut), len: r2(len), rooms: holes.flatMap(h => h.rooms) });
  }
  return done.length ? { faces: faces.map(f => swap.get(f) || f), open: op, done } : { faces, open, done };
}

/* 部屋の候補の付け替え：囲む部屋は「図枠かもしれない」と見て候補に入っていなかったので、名前だけが中の小さい区画や、区画の無い候補に付いていた。
 *  ・囲む部屋と同じ名前の候補に、囲む部屋を入れる（無ければ候補を足す）
 *  ・名前の文字が囲む部屋の床に書いてあるのに、かたまりの中の区画を持っている候補（「受付」が EV の前に付いていた）からは、その区画を外す（開けた場所の下書きに戻す）
 * 人が直した候補（fixed）は変えない */
export function ringZones(zones = [], done = [], faces = [], newId = () => undefined) {
  const byI = new Map(faces.filter(Boolean).map(f => [f.i, f])), Z = zones.slice();
  for (const d of done) { const f = byI.get(d.i), core = new Set(d.rooms), nm = String((f && f.name) || '').trim(); if (!f || !nm || Z.some(z => (z.faces || []).includes(f.i))) continue;
    const inCore = z => !z.fixed && (z.faces || []).length > 0 && z.faces.every(i => core.has(i)), own = z => z.faces.some(i => (byI.get(i) || {}).name);
    let k = Z.findIndex(z => inCore(z) && z.name === nm && !own(z)); if (k < 0) k = Z.findIndex(z => !z.fixed && z.name === nm && !(z.faces || []).length);
    const c = { faces: [f.i], area: Math.round(f.area * 10) / 10, x: f.cx, y: f.cy }; if (k >= 0) Z[k] = { ...Z[k], ...c }; else Z.push({ id: newId(), fixed: false, name: nm, ...c });
    Z.forEach((z, j) => { if (inCore(z) && z.name && !own(z) && pip(z.x, z.y, f.poly)) Z[j] = { ...z, faces: [] }; }); }
  return Z;
}
