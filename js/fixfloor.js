/* 洗面台・流し・掃除流し・小便器の下を、その部屋の床に入れる（かつが KAKU で決めた事「流しの下も、洗面台の下も、その部屋の区画。この図面に限らず」・kaku_generation へは 2026-12-27）。
 * 壁も器具も1つのレイヤーの図面では、台の手前の線で部屋の区画が切れて、台の下がどの区画にも入っていない。
 * やり方：どの区画にも入っていない器具ごとに、器具の箱から線の無い方へ広げて、線で閉じた所（台の下・器具を据えたくぼみ）を取る。
 * 足すのは、次が全部そろった時だけ：
 *   ・閉じている（外へもれない）・3.2㎡ まで・奥行（短い方）85cm まで・外の四角の6割以上を埋める
 *     （奥行がもっとある所は、扉のある掃除流しの小部屋などの1つの部屋かもしれないので、ここでは足さない）
 *   ・線1本だけをはさんで、1つの部屋に、長い方の半分以上で接している（壁や間仕切り板＝線2本の向こうは接していると見ない）
 *   ・ほかの部屋には、その4分の1も接していない（どちらの床か決められない時は足さない。奥行 20cm も無い細い帯は数えない）
 * 流しの台の横の、同じ奥行の空いた囲い（冷蔵庫を置く所など）も、台とも部屋とも線1本だけで接していれば、一緒に足す（中に PS などの字がある所は足さない）。
 * 広さは「形の広さ」と「今の広さ」の大きい方（部品が器具の分をもう広さに足している部屋で、二重に足さない）。区画の番号は変えない。
 * 流しの下が、もう別の部屋の床になっている時は、下の takeBack で手前の部屋に戻す（2026-12-30）。
 * 戻り：{ faces, open, added: [{ i, add, n }], moved: [{ from, i, t, cut, add }] } */
import { polyUnion, traceCells } from './openmerge.js';
import { scopeKind } from './outscope.js';
import { liveOpen } from './openkeys.js';

const TYPES = new Set(['counter', 'sink', 'slop', 'kitchen', 'trough', 'urinal', 'toilet']);
const pip = (x, y, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
const pArea = P => { let a = 0; P.forEach((p, i) => { const q = P[(i + 1) % P.length]; a += p[0] * q[1] - q[0] * p[1]; }); return Math.abs(a) / 2; };
const pLen = P => P.reduce((s, p, i) => { const q = P[(i + 1) % P.length]; return s + Math.hypot(q[0] - p[0], q[1] - p[1]); }, 0);
const edgeD = (x, y, P) => { let d = 1e9; P.forEach((a, i) => { const b = P[(i + 1) % P.length], dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / L2)); d = Math.min(d, Math.hypot(a[0] + dx * t - x, a[1] + dy * t - y)); }); return d; };
const r2 = v => Math.round(v * 100) / 100;

/* 1つの器具のまわりの閉じた所。live：部屋にできる区画、dead：対象外・外の区画 */
export function pocketOf(b, { segs, live, dead = [], win = 1.5, cs = 0.015, maxA = 3.2, rim = false, side = null }) {
  const x0 = b[0] - win, y0 = b[1] - win, W = Math.ceil((b[2] - b[0] + 2 * win) / cs), H = Math.ceil((b[3] - b[1] + 2 * win) / cs), x1 = x0 + W * cs, y1 = y0 + H * cs, lab = new Int16Array(W * H).fill(-1);   // -1 空き・-2 線・-3 対象外・0〜 区画
  const paint = (P, v) => { for (let j = 0; j < H; j++) { const y = y0 + (j + 0.5) * cs, xs = []; for (let i = 0, m = P.length - 1; i < P.length; m = i++) { const a = P[i], c = P[m]; if ((a[1] > y) !== (c[1] > y)) xs.push(a[0] + (y - a[1]) * (c[0] - a[0]) / (c[1] - a[1])); } xs.sort((p, q) => p - q);
    for (let t = 0; t + 1 < xs.length; t += 2) { const i0 = Math.max(0, Math.ceil((xs[t] - x0) / cs - 0.5)), i1 = Math.min(W - 1, Math.floor((xs[t + 1] - x0) / cs - 0.5)); for (let i = i0; i <= i1; i++) lab[j * W + i] = v; } } };
  const bbHit = f => { const g = f.bb; return g[2] > x0 && g[0] < x1 && g[3] > y0 && g[1] < y1; };
  dead.forEach(f => { if (bbHit(f)) paint(f.poly, -3); }); live.forEach((f, k) => { if (bbHit(f)) paint(f.poly, k); });
  /* 線。器具の絵の中の線（両端とも器具の箱の中）は無い物とする。箱のふちにある線も、箱の幅までの長さなら器具の輪郭。ふちより長い線は壁・台のふちなので残す。
   * rim：箱のふちの線も残す（箱がそのまま台の時や、壁の線が器具とちょうど同じ幅の時。輪郭を消すと壁の中へもれる） */
  const m = 0.02, own = q => rim ? Math.min(q[0], q[2]) > b[0] + m && Math.max(q[0], q[2]) < b[2] - m && Math.min(q[1], q[3]) > b[1] + m && Math.max(q[1], q[3]) < b[3] - m : Math.min(q[0], q[2]) >= b[0] - m && Math.max(q[0], q[2]) <= b[2] + m && Math.min(q[1], q[3]) >= b[1] - m && Math.max(q[1], q[3]) <= b[3] + m;
  for (const s of segs) { if (!s || Math.max(s[0], s[2]) < x0 || Math.min(s[0], s[2]) > x1 || Math.max(s[1], s[3]) < y0 || Math.min(s[1], s[3]) > y1 || own(s)) continue;
    const L = Math.hypot(s[2] - s[0], s[3] - s[1]), n = Math.max(1, Math.ceil(L / (cs * 0.5))); let pi = -1, pj = -1;
    for (let t = 0; t <= n; t++) { const i = Math.floor((s[0] + (s[2] - s[0]) * t / n - x0) / cs), j = Math.floor((s[1] + (s[3] - s[1]) * t / n - y0) / cs); if (i < 0 || j < 0 || i >= W || j >= H) { pi = -1; continue; } lab[j * W + i] = -2; if (pi >= 0 && pi !== i && pj !== j) lab[pj * W + i] = -2; pi = i; pj = j; } }
  const D = [[1, 0], [-1, 0], [0, 1], [0, -1]], used = new Uint8Array(W * H);
  /* 接した先が、奥行 20cm も無い細い帯（壁ぎわへ細く伸びた、となりの便所の区画など）は、部屋に接していると数えない */
  const deep = (p, q, a, c, v) => { for (let d = 0.04; d <= 0.2; d += 0.04) { const i = p + a * Math.round(d / cs), j = q + c * Math.round(d / cs); if (i < 0 || j < 0 || i >= W || j >= H) return true; const u = lab[j * W + i]; if (u !== v && u !== -2) return false; } return true; };
  const fill = (seeds, max) => {
    const on = new Uint8Array(W * H), st = [], cap = max / (cs * cs); let n = 0;
    const put = k => { if (lab[k] === -1 && !on[k]) { on[k] = 1; st.push(k); n++; } };
    seeds.forEach(put); if (!n) return null;
    let ia = W, ib = 0, ja = H, jb = 0; const touch = new Map(), next = [];
    while (st.length) { const k = st.pop(), i = k % W, j = (k - i) / W; if (i < 1 || j < 1 || i >= W - 1 || j >= H - 1 || n > cap) return null; ia = Math.min(ia, i); ib = Math.max(ib, i); ja = Math.min(ja, j); jb = Math.max(jb, j); for (const [a, c] of D) put((j + c) * W + i + a); }
    for (let k = 0; k < on.length; k++) { if (!on[k]) continue; const i = k % W, j = (k - i) / W;
      for (const [a, c] of D) { let ln = 0, bl = 0; for (let d = 1; d <= 8; d++) { const p = i + a * d, q = j + c * d; if (p < 0 || q < 0 || p >= W || q >= H) break; const e = q * W + p, v = lab[e]; if (on[e]) break;
        if (v >= 0) { if (deep(p, q, a, c, v)) touch.set(v, (touch.get(v) || 0) + cs); break; } if (v === -3) break; if (v === -2) { if (bl || ++ln > 3) break; } else { if (ln && !bl) next.push(e); if (!ln || ++bl > 4) break; } } } }
    const w = (ib - ia + 1) * cs, h = (jb - ja + 1) * cs, poly = traceCells((i, j) => i >= 0 && j >= 0 && i < W && j < H && on[j * W + i] === 1, W, H, x0, y0, cs, false, [ia, ja, ib, jb]);
    return poly ? { poly, area: n * cs * cs, w, h, touch, next, on } : null;
  };
  const s0 = []; for (let j = Math.floor((b[1] + m - y0) / cs); j <= (b[3] - m - y0) / cs; j++) for (let i = Math.floor((b[0] + m - x0) / cs); i <= (b[2] - m - x0) / cs; i++) s0.push(j * W + i);
  const R = fill(s0, maxA); if (!R) return null;
  /* side(R)：この台が接している部屋の番号（足さない時は -1）。横の空いた囲いを1つずつ見る */
  R.more = []; const g = side ? side(R) : -1; if (g < 0) return R;
  for (const k of R.next) { if (used[k] || R.on[k]) continue; const q = fill([k], 1.2); if (!q) { used[k] = 1; continue; } let meet = 0; for (let e = 0; e < q.on.length; e++) if (q.on[e]) used[e] = 1;
    R.next.forEach(e => { if (q.on[e]) meet += cs; }); const lo = Math.min(q.w, q.h), t = q.touch.get(g) || 0, all = [...q.touch.values()].reduce((p, v) => p + v, 0);
    if (lo >= 0.3 && lo <= 0.85 && q.area >= q.w * q.h * 0.85 && meet >= Math.min(R.w, R.h) * 0.8 && t >= lo * 0.8 && all - t <= t * 0.25) R.more.push(q); }
  return R;
}

/* 流しの下の床が、壁の向こうの部屋の床になっている時に、流しの手前の部屋へ戻す（事務所の湯沸室の流しの下が、隣の倉庫の床になっていた・2026-12-30）。
 * 区画を探す時に、線で囲まれた小さい所は「まわりで長く接している区画」の広さに入れるので、三方が壁の流しの台は、壁の向こうの部屋に付くことがある。
 * 移すのは、次が全部そろった時だけ：
 *   ・台の下が閉じた所で、大きさが上の fixFloor と同じ範囲
 *   ・手前の部屋とは線1本だけで、長い方の半分以上接している（線2本＝壁・板の向こうは接していると見ない）
 *   ・今の部屋とは、壁・板をはさんでいる（線1本だけで接している所が、手前の部屋との1割も無い）
 * 今の部屋からは、台の下と間の壁を切り取る。切り取って部屋が2つに割れる時は何もしない */
const SINKS = new Set(['counter', 'sink', 'slop', 'kitchen', 'trough']);
/* 点 p から向き n へ進んで、線に当たる所までの長さの並び（2cm より近い線は1本と見る） */
const hits = (p, n, segs, far) => { const L = []; for (const s of segs) { const dx = s[2] - s[0], dy = s[3] - s[1], d = n[0] * dy - n[1] * dx; if (Math.abs(d) < 1e-9) continue;
  const t = ((s[0] - p[0]) * dy - (s[1] - p[1]) * dx) / d, u = ((s[0] - p[0]) * n[1] - (s[1] - p[1]) * n[0]) / d; if (t >= -0.03 && t <= far && u >= -1e-6 && u <= 1 + 1e-6) L.push(t); } return L.sort((a, b) => a - b).filter((t, i, A) => !i || t - A[i - 1] > 0.02); };
function takeBack(x, F, live, dead, segs, side) {
  const oth = live.filter(g => g !== F); let q = null, k = -1; for (const rim of x.bowls ? [true] : [false, true]) { q = pocketOf(x.b, { segs, live: oth, dead, rim }); k = q ? side(q) : -1; if (k >= 0) break; } if (k < 0) return null;
  const G = oth[k], P = q.poly, bb = [1e9, 1e9, -1e9, -1e9]; P.forEach(p => { bb[0] = Math.min(bb[0], p[0]); bb[1] = Math.min(bb[1], p[1]); bb[2] = Math.max(bb[2], p[0]); bb[3] = Math.max(bb[3], p[1]); });
  const near = segs.filter(s => s && Math.max(s[0], s[2]) >= bb[0] - 0.4 && Math.min(s[0], s[2]) <= bb[2] + 0.4 && Math.max(s[1], s[3]) >= bb[1] - 0.4 && Math.min(s[1], s[3]) <= bb[3] + 0.4), ds = 0.03, band = []; let tG = 0, tF = 0;
  P.forEach((a, i) => { const c = P[(i + 1) % P.length], L = Math.hypot(c[0] - a[0], c[1] - a[1]), n = Math.floor(L / ds); if (!n) return; const ux = (c[0] - a[0]) / L, uy = (c[1] - a[1]) / L, m = [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2], N = pip(m[0] - uy * 0.02, m[1] + ux * 0.02, P) ? [uy, -ux] : [-uy, ux]; let thick = 0, cnt = 0;
    for (let e = 0; e < n; e++) { const t = (e + 0.5) * L / n, p = [a[0] + ux * t, a[1] + uy * t], H = hits(p, N, near, 0.32), wall = H.length > 1, at = d => [p[0] + N[0] * d, p[1] + N[1] * d];
      if (wall) { thick += H[1]; cnt++; } else { const o = at(0.12), w = at(0.3); if (pip(o[0], o[1], G.poly) && pip(w[0], w[1], G.poly)) tG += L / n; else if (pip(o[0], o[1], F.poly) && pip(w[0], w[1], F.poly)) tF += L / n; } }
    if (cnt > n * 0.5) { const d = thick / cnt, e = d; band.push([[a[0] - ux * e, a[1] - uy * e], [c[0] + ux * e, c[1] + uy * e], [c[0] + ux * e + N[0] * d, c[1] + uy * e + N[1] * d], [a[0] - ux * e + N[0] * d, a[1] - uy * e + N[1] * d]]); } });
  if (tG < Math.max(q.w, q.h) * 0.5 || tF > tG * 0.1) return null;
  /* 今の部屋の形から、台の下と間の壁を抜く */
  const f = F.bb, cs = Math.max(0.02, Math.max(f[2] - f[0], f[3] - f[1]) / 1500), x0 = f[0] - cs * 2, y0 = f[1] - cs * 2, W = Math.ceil((f[2] - f[0]) / cs) + 4, H = Math.ceil((f[3] - f[1]) / cs) + 4, on = new Uint8Array(W * H);
  const paint = (Q, v) => { for (let j = 0; j < H; j++) { const y = y0 + (j + 0.5) * cs, xs = []; for (let i = 0, m = Q.length - 1; i < Q.length; m = i++) { const a = Q[i], c = Q[m]; if ((a[1] > y) !== (c[1] > y)) xs.push(a[0] + (y - a[1]) * (c[0] - a[0]) / (c[1] - a[1])); } xs.sort((a, c) => a - c);
    for (let t = 0; t + 1 < xs.length; t += 2) { const i0 = Math.max(0, Math.ceil((xs[t] - x0) / cs - 0.5)), i1 = Math.min(W - 1, Math.floor((xs[t + 1] - x0) / cs - 0.5)); for (let i = i0; i <= i1; i++) on[j * W + i] = v; } } };
  paint(F.poly, 1); const n0 = on.reduce((s, v) => s + v, 0); [P, ...band].forEach(Q => paint(Q, 0)); const n1 = on.reduce((s, v) => s + v, 0), rest = traceCells((i, j) => i >= 0 && j >= 0 && i < W && j < H && on[j * W + i] === 1, W, H, x0, y0, cs);
  if (!rest || rest.length < 4 || pArea(rest) < n1 * cs * cs - 0.3 || pArea(rest) - n1 * cs * cs > pArea(F.poly) - n0 * cs * cs + 0.15) return null;   // 2つに割れる・部屋の途中の島
  return { G, q, rest, cut: (n0 - n1) * cs * cs };
}

export function fixFloor({ faces = [], fixtures = [], segs = [], texts = [], open = {}, off = {}, marks = {} } = {}) {
  const F = (faces || []).filter(f => f && f.poly && f.poly.length >= 3 && f.area > 0 && f.area <= 400), out = f => !!((off && off[f.i]) || (marks && marks[f.i] && marks[f.i].s === 'out'));
  const wrap = f => { const bb = [1e9, 1e9, -1e9, -1e9]; f.poly.forEach(p => { bb[0] = Math.min(bb[0], p[0]); bb[1] = Math.min(bb[1], p[1]); bb[2] = Math.max(bb[2], p[0]); bb[3] = Math.max(bb[3], p[1]); }); return { f, poly: f.poly, bb }; };
  const live = F.filter(f => !out(f)).map(wrap), dead = F.filter(out).map(wrap), get = new Map(), done = [], moved = [];
  /* この所が接している部屋の番号（決められない時は -1） */
  const side = q => { if (q.area < 0.06 || Math.min(q.w, q.h) > 0.85 || q.area < q.w * q.h * 0.6) return -1; const T = [...q.touch].sort((a, b) => b[1] - a[1]); return !T.length || T[0][1] < Math.max(q.w, q.h) * 0.5 || (T[1] && T[1][1] > T[0][1] * 0.25) ? -1 : T[0][0]; };
  /* 台との境目にあった「扉の無い開口」は、もう床の中なので消す */
  const dropRuns = (op, k, gone) => { if (!op[k]) return; const keep = op[k].filter(r => r.ty === 'd' || !r.a || !r.b || !gone((r.a[0] + r.b[0]) / 2, (r.a[1] + r.b[1]) / 2)); if (keep.length !== op[k].length) { if (keep.length) op[k] = keep; else delete op[k]; } };
  const inside = (x, y, U) => pip(x, y, U) && edgeD(x, y, U) > 0.05;
  /* 流しの下が、壁の向こうの部屋の床になっている物を、先に戻す */
  let op0 = open;
  for (const x of fixtures || []) { if (!x || !x.b || !SINKS.has(x.t)) continue; const cx = (x.b[0] + x.b[2]) / 2, cy = (x.b[1] + x.b[3]) / 2, H = live.filter(g => cx >= g.bb[0] && cx <= g.bb[2] && cy >= g.bb[1] && cy <= g.bb[3] && pip(cx, cy, g.poly));
    if (H.length !== 1 || H[0].f.hand) continue; const A = H[0], m = takeBack(x, A, live, dead, segs, side); if (!m || m.G.f.hand) continue;
    const B = m.G, U = polyUnion([B.poly, m.q.poly], 0.07); if (!U || U.length < 4) continue; const uA = pArea(U), gain = uA - pArea(B.poly); if (gain < m.q.area * 0.6 || gain > m.q.area * 1.35 + 0.1) continue;
    const len = P => Math.round(pLen(P) * 1000) / 1000, areaA = r2(Math.min(A.f.area, Math.max(A.f.area - m.cut, pArea(m.rest)))), aB = +B.f.area || 0, areaB = r2(aB > pArea(B.poly) + m.q.area * 0.5 ? Math.max(aB, uA) : aB + m.q.area);   // 部品が台の下をもう広さに足している部屋では、二重に足さない
    moved.push({ from: A.f.i, i: B.f.i, t: x.t, cut: r2(A.f.area - areaA), add: r2(areaB - B.f.area) });
    const set = (g, f) => { faces = faces.map(z => (z === g.f ? f : z)); Object.assign(g, wrap(f)); }; set(A, { ...A.f, poly: m.rest, area: areaA, peri: len(m.rest) }); set(B, { ...B.f, poly: U, area: areaB, peri: len(U) });
    if (op0 === open) op0 = liveOpen(faces, open); dropRuns(op0, String(A.f.i), (px, py) => edgeD(px, py, m.rest) > 0.12 && (pip(px, py, m.q.poly) || edgeD(px, py, m.q.poly) < 0.4)); dropRuns(op0, String(B.f.i), (px, py) => inside(px, py, U)); }
  open = op0;
  for (const x of fixtures || []) { if (!x || !x.b || !TYPES.has(x.t)) continue; const cx = (x.b[0] + x.b[2]) / 2, cy = (x.b[1] + x.b[3]) / 2, inn = g => cx >= g.bb[0] && cx <= g.bb[2] && cy >= g.bb[1] && cy <= g.bb[3] && pip(cx, cy, g.poly);
    if (live.some(inn) || dead.some(inn) || done.some(P => pip(cx, cy, P))) continue;
    let R = null, g = null;
    for (const rim of x.bowls ? [true] : [false, true]) { const q = pocketOf(x.b, { segs, live, dead, rim, side }), k = q ? side(q) : -1; if (k < 0) continue; R = q; g = live[k]; break; }
    if (!R || g.f.hand) continue;
    const L = [R, ...R.more.filter(q => !(texts || []).some(t => t && scopeKind(t.t) && pip(t.x, t.y, q.poly)))]; L.forEach(q => done.push(q.poly)); if (!get.has(g.f)) get.set(g.f, []); get.get(g.f).push(...L); }
  if (!get.size) return { faces, open, added: [], moved };
  const map = new Map(), added = [], op = liveOpen(faces, open);
  get.forEach((L, f) => { const U = polyUnion([f.poly, ...L.map(r => r.poly)], 0.07), sum = L.reduce((s, r) => s + r.area, 0); if (!U || U.length < 4) return;
    const A = pArea(U), A0 = pArea(f.poly); if (!(A > A0) || A - A0 > sum * 1.35 + 0.1) return;
    const area = Math.max(+f.area || 0, r2(A)); map.set(f, { ...f, poly: U, area, peri: Math.round(pLen(U) * 1000) / 1000, fixfl: r2(area - f.area) }); added.push({ i: f.i, add: r2(area - f.area), n: L.length });
    dropRuns(op, String(f.i), (x, y) => inside(x, y, U)); });
  return { faces: faces.map(f => map.get(f) || f), open: op, added, moved };
}
