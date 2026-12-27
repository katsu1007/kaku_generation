/* PDF の「紙で見えている線」だけを残すための計算（かつ「pdfだとなんでこんなに見にくく汚くなるの？」・2026-12-27）。
 * PDF は、模様を広く描いて部屋の形に切り抜いたり、線の上を白で塗って隠したりする。線だけを取り出すと、紙では見えない線まで出てしまう。
 * ここでは、切り抜き（クリップ）の外の線と、後から塗られて隠れた線を、線の途中で切って外す。画面に触らない。単位は PDF のポイント */

const E = 0.15;   // 形のふちの上の線は、隠れたと見ない（ポイント。0.05mm）

const app = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];

/* 道の命令（0 移る・1 線・2 3次曲線・3 2次曲線・4 閉じる）を、閉じた形のふち（線分の並び）にする。eo＝偶奇の決まりで中を決める */
export function shapeOf(data, m, eo = false) {
  const ed = []; let cx = 0, cy = 0, sx = 0, sy = 0, i = 0;
  const to = (x, y) => { const a = app(m, cx, cy), b = app(m, x, y); if (a[0] !== b[0] || a[1] !== b[1]) ed.push([a[0], a[1], b[0], b[1]]); cx = x; cy = y; };
  while (i < data.length) { const op = data[i++];
    if (op === 0) { to(sx, sy); cx = sx = data[i++]; cy = sy = data[i++]; }
    else if (op === 1) to(data[i++], data[i++]);
    else if (op === 2 || op === 3) { const n = op === 2 ? 6 : 4, p = []; for (let k = 0; k < n; k++) p.push(data[i++]); const x = cx, y = cy;
      const q = op === 2 ? p : [x + 2 / 3 * (p[0] - x), y + 2 / 3 * (p[1] - y), p[2] + 2 / 3 * (p[0] - p[2]), p[3] + 2 / 3 * (p[1] - p[3]), p[2], p[3]];
      for (let k = 1; k <= 8; k++) { const t = k / 8, u = 1 - t; to(u * u * u * x + 3 * u * u * t * q[0] + 3 * u * t * t * q[2] + t * t * t * q[4], u * u * u * y + 3 * u * u * t * q[1] + 3 * u * t * t * q[3] + t * t * t * q[5]); } }
    else if (op === 4) to(sx, sy);
    else break; }
  to(sx, sy);
  if (!ed.length) return null;
  const b = [Infinity, Infinity, -Infinity, -Infinity]; for (const q of ed) { b[0] = Math.min(b[0], q[0], q[2]); b[1] = Math.min(b[1], q[1], q[3]); b[2] = Math.max(b[2], q[0], q[2]); b[3] = Math.max(b[3], q[1], q[3]); }
  /* 縦横の四角1つなら、早い計算ができる */
  const on = v => Math.abs(v - b[0]) < 1e-3 || Math.abs(v - b[2]) < 1e-3, onY = v => Math.abs(v - b[1]) < 1e-3 || Math.abs(v - b[3]) < 1e-3;
  const rect = ed.length === 4 && ed.every(q => on(q[0]) && on(q[2]) && onY(q[1]) && onY(q[3]) && (Math.abs(q[0] - q[2]) < 1e-3 || Math.abs(q[1] - q[3]) < 1e-3));
  return { ed, b, eo, rect };
}

/* 点が形の中か（ふちから E 以内は「ふち」＝ null） */
export function inShape(P, x, y) {
  if (P.and) { let e = true; for (const q of P.and) { const v = inShape(q, x, y); if (v === false) return false; if (v == null) e = null; } return e; }
  if (x < P.b[0] - E || x > P.b[2] + E || y < P.b[1] - E || y > P.b[3] + E) return false;
  if (P.rect) { const d = Math.min(x - P.b[0], P.b[2] - x, y - P.b[1], P.b[3] - y); return Math.abs(d) <= E ? null : d > 0; }
  let w = 0;
  for (const q of P.ed) { const dx = q[2] - q[0], dy = q[3] - q[1], L = dx * dx + dy * dy, t = L ? Math.max(0, Math.min(1, ((x - q[0]) * dx + (y - q[1]) * dy) / L)) : 0;
    if (Math.abs(x - q[0] - t * dx) <= E && Math.abs(y - q[1] - t * dy) <= E) return null;
    if ((q[1] > y) !== (q[3] > y) && x < dx * (y - q[1]) / dy + q[0]) w += q[3] > q[1] ? 1 : -1; }
  return P.eo ? (w & 1) !== 0 : w !== 0;
}

/* 形と切り抜きの、両方の中（切り抜かれた塗りが、実際に塗られている所） */
export function both(P, clips) {
  const L = (clips || []).filter(c => !(c.rect && c.b[0] <= P.b[0] && c.b[1] <= P.b[1] && c.b[2] >= P.b[2] && c.b[3] >= P.b[3])); if (!L.length) return P;
  const A = [P, ...L], b = [Math.max(...A.map(q => q.b[0])), Math.max(...A.map(q => q.b[1])), Math.min(...A.map(q => q.b[2])), Math.min(...A.map(q => q.b[3]))];
  return b[0] >= b[2] || b[1] >= b[3] ? null : { ed: A.flatMap(q => q.ed), b, and: A };
}

/* 線分を形のふちで切って、keep(中か・外か・ふちか) が真の所だけを返す（[x0,y0,x1,y1] の並び）。切らずに済む時は元の線分そのもの */
function cut(s, P, keep) {
  const x = s[0], y = s[1], dx = s[2] - x, dy = s[3] - y, T = [0, 1];
  for (const q of P.ed) { const ex = q[2] - q[0], ey = q[3] - q[1], D = dx * ey - dy * ex; if (Math.abs(D) < 1e-9) continue;
    const t = ((q[0] - x) * ey - (q[1] - y) * ex) / D, u = ((q[0] - x) * dy - (q[1] - y) * dx) / D; if (t > 1e-6 && t < 1 - 1e-6 && u >= -1e-6 && u <= 1 + 1e-6) T.push(t); }
  T.sort((a, b) => a - b); const o = []; let a = null, all = true;
  for (let i = 0; i + 1 < T.length; i++) { const t = (T[i] + T[i + 1]) / 2, k = T[i + 1] - T[i] < 1e-9 ? a != null : keep(inShape(P, x + dx * t, y + dy * t));
    if (k) { if (a == null) a = T[i]; } else { all = false; if (a != null) { o.push([a, T[i]]); a = null; } } }
  if (a != null) o.push([a, 1]);
  if (all) return [s];
  const L = Math.hypot(dx, dy);
  return o.filter(q => (q[1] - q[0]) * L > 0.05).map(q => [x + dx * q[0], y + dy * q[0], x + dx * q[1], y + dy * q[1]]);
}
const apart = (s, b) => Math.max(s[0], s[2]) < b[0] || Math.min(s[0], s[2]) > b[2] || Math.max(s[1], s[3]) < b[1] || Math.min(s[1], s[3]) > b[3];

/* 切り抜き（形の並び。全部の中にある所だけ見える）の中だけにする */
export function clipTo(s, clips) {
  let L = [s];
  for (const P of clips || []) { const o = []; for (const q of L) { if (apart(q, P.b)) continue;
      if (P.rect && Math.min(q[0], q[2]) >= P.b[0] && Math.max(q[0], q[2]) <= P.b[2] && Math.min(q[1], q[3]) >= P.b[1] && Math.max(q[1], q[3]) <= P.b[3]) { o.push(q); continue; }
      for (const r of cut(q, P, v => v !== false)) o.push(r); }
    L = o; if (!L.length) break; }
  return L;
}
/* 塗りつぶしの形の下に隠れた所を外す（ふちの上は残す） */
export const hideUnder = (s, P) => (apart(s, P.b) ? [s] : cut(s, P, v => v !== true));

/* 円弧を短い線の並びに（一部だけ隠れた円弧を、線にして切るため） */
export function arcLines(c) { const n = Math.max(4, Math.ceil(Math.abs(c.sw) / (Math.PI / 18))), o = []; const at = k => { const a = c.a0 + c.sw * k / n; return [c.x + c.r * Math.cos(a), c.y + c.r * Math.sin(a)]; };
  let p = at(0); for (let k = 1; k <= n; k++) { const q = at(k); o.push([p[0], p[1], q[0], q[1]]); p = q; } return o; }
/* 円弧が見えるか：全部見える 'all'・全部見えない 'none'・一部 'part'。see は点が見えるか */
export function arcSeen(c, see) { let n = 0; const K = 12; for (let k = 0; k <= K; k++) { const a = c.a0 + c.sw * k / K; if (see(c.x + c.r * Math.cos(a), c.y + c.r * Math.sin(a))) n++; } return n === K + 1 ? 'all' : n ? 'part' : 'none'; }

/* 見えている線の入れ物。add で描いた線を足し、cover で塗りつぶしが下の線を隠す。20ポイントのマスで近くの線だけを見る */
export function visibleLines() {
  const C = 20, S = [], A = [], G = new Map();
  const cells = (s, f) => { const n = Math.max(1, Math.ceil(Math.hypot(s[2] - s[0], s[3] - s[1]) / (C / 3))); let last = null; for (let k = 0; k <= n; k++) { const h = Math.floor((s[0] + (s[2] - s[0]) * k / n) / C) * 100003 + Math.floor((s[1] + (s[3] - s[1]) * k / n) / C); if (h !== last) f(h); last = h; } };
  const put = (s, ly, dash, pid = null, k = 0) => { const i = S.length; S.push([s[0], s[1], s[2], s[3], ly, dash, pid, k]); cells(s, h => { let a = G.get(h); if (!a) G.set(h, a = []); if (a[a.length - 1] !== i) a.push(i); }); };
  return {
    add(segs, arcs, ly, dash, clips) {
      for (const s of segs) for (const q of (clips && clips.length ? clipTo(s, clips) : [s])) put(q, ly, dash, q === s ? s[4] : null, s[5]);   // s[4]・s[5]＝道の番号と、その中の順番（js/pdfshape.js）。切れた線は形から外す
      for (const c of arcs) { const v = clips && clips.length ? arcSeen(c, (x, y) => clips.every(P => inShape(P, x, y) !== false)) : 'all';
        if (v === 'all') A.push({ ...c, ly, dash }); else if (v === 'part') arcLines(c).forEach(s => clipTo(s, clips).forEach(q => put(q, ly, dash))); } },
    cover(P) {
      if (!P || P.ed.length > 3000 || (P.b[2] - P.b[0] < 2 && P.b[3] - P.b[1] < 2)) return;
      const seen = new Set();
      for (let x = Math.floor(P.b[0] / C); x <= Math.floor(P.b[2] / C); x++) for (let y = Math.floor(P.b[1] / C); y <= Math.floor(P.b[3] / C); y++) for (const i of G.get(x * 100003 + y) || []) if (S[i]) seen.add(i);
      for (const i of seen) { const s = S[i], r = hideUnder(s, P); if (r.length === 1 && r[0] === s) continue; S[i] = null; r.forEach(q => put(q, s[4], s[5])); }
      for (let i = A.length - 1; i >= 0; i--) { const c = A[i]; if (c.x + c.r < P.b[0] || c.x - c.r > P.b[2] || c.y + c.r < P.b[1] || c.y - c.r > P.b[3]) continue;
        const v = arcSeen(c, (x, y) => inShape(P, x, y) !== true); if (v === 'all') continue; A.splice(i, 1); if (v === 'part') arcLines(c).forEach(s => hideUnder(s, P).forEach(q => put(q, c.ly, c.dash))); } },
    segs: () => S.filter(Boolean), arcs: () => A };
}
