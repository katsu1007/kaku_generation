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
 * 戻り：{ faces, open, added: [{ i, add, n }] } */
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

export function fixFloor({ faces = [], fixtures = [], segs = [], texts = [], open = {}, off = {}, marks = {} } = {}) {
  const F = (faces || []).filter(f => f && f.poly && f.poly.length >= 3 && f.area > 0 && f.area <= 400), out = f => !!((off && off[f.i]) || (marks && marks[f.i] && marks[f.i].s === 'out'));
  const wrap = f => { const bb = [1e9, 1e9, -1e9, -1e9]; f.poly.forEach(p => { bb[0] = Math.min(bb[0], p[0]); bb[1] = Math.min(bb[1], p[1]); bb[2] = Math.max(bb[2], p[0]); bb[3] = Math.max(bb[3], p[1]); }); return { f, poly: f.poly, bb }; };
  const live = F.filter(f => !out(f)).map(wrap), dead = F.filter(out).map(wrap), get = new Map(), done = [];
  for (const x of fixtures || []) { if (!x || !x.b || !TYPES.has(x.t)) continue; const cx = (x.b[0] + x.b[2]) / 2, cy = (x.b[1] + x.b[3]) / 2, inn = g => cx >= g.bb[0] && cx <= g.bb[2] && cy >= g.bb[1] && cy <= g.bb[3] && pip(cx, cy, g.poly);
    if (live.some(inn) || dead.some(inn) || done.some(P => pip(cx, cy, P))) continue;
    /* この所が接している部屋の番号（決められない時は -1） */
    const side = q => { if (q.area < 0.06 || Math.min(q.w, q.h) > 0.85 || q.area < q.w * q.h * 0.6) return -1; const T = [...q.touch].sort((a, b) => b[1] - a[1]); return !T.length || T[0][1] < Math.max(q.w, q.h) * 0.5 || (T[1] && T[1][1] > T[0][1] * 0.25) ? -1 : T[0][0]; };
    let R = null, g = null;
    for (const rim of x.bowls ? [true] : [false, true]) { const q = pocketOf(x.b, { segs, live, dead, rim, side }), k = q ? side(q) : -1; if (k < 0) continue; R = q; g = live[k]; break; }
    if (!R || g.f.hand) continue;
    const L = [R, ...R.more.filter(q => !(texts || []).some(t => t && scopeKind(t.t) && pip(t.x, t.y, q.poly)))]; L.forEach(q => done.push(q.poly)); if (!get.has(g.f)) get.set(g.f, []); get.get(g.f).push(...L); }
  if (!get.size) return { faces, open, added: [] };
  const map = new Map(), added = [], op = liveOpen(faces, open);
  get.forEach((L, f) => { const U = polyUnion([f.poly, ...L.map(r => r.poly)], 0.07), sum = L.reduce((s, r) => s + r.area, 0); if (!U || U.length < 4) return;
    const A = pArea(U), A0 = pArea(f.poly); if (!(A > A0) || A - A0 > sum * 1.35 + 0.1) return;
    const area = Math.max(+f.area || 0, r2(A)); map.set(f, { ...f, poly: U, area, peri: Math.round(pLen(U) * 1000) / 1000, fixfl: r2(area - f.area) }); added.push({ i: f.i, add: r2(area - f.area), n: L.length });
    /* 台との境目にあった「扉の無い開口」は、もう床の中なので消す */
    const k = String(f.i); if (op[k]) { const keep = op[k].filter(r => { if (r.ty === 'd' || !r.a || !r.b) return true; const x = (r.a[0] + r.b[0]) / 2, y = (r.a[1] + r.b[1]) / 2; return !(pip(x, y, U) && edgeD(x, y, U) > 0.05); }); if (keep.length !== op[k].length) { if (keep.length) op[k] = keep; else delete op[k]; } } });
  return { faces: faces.map(f => map.get(f) || f), open: op, added };
}
