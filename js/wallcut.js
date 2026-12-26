/* 壁の向こうの別の部屋まで、扉の枠・引込み戸の所を通ってつながってしまった区画を、壁の帯の所で切り分ける（kaku_generation・2026-12-27）。画面に触らない。
 *
 * 寮の図面で、洗面（1㎡ ほど）が扉の敷居の所を通って壁の向こうの洋室とつながり、「洗面 14.5㎡」という1つの区画になっていた。
 * 区画の中を壁の帯（2本線。js/roomshell.js の wallBands）と、扉で切れた帯の続き（1.2m まで）と扉の線で切ると離れ、しかも離れたかたまりのそれぞれに違う部屋の名前の字がある時だけ、名前ごとに分ける。
 * 名前が片方にしか無い時は切らない（扉の前の床・壁のくぼみ・流しの下などは、その部屋の床なので）。
 * 小さい方のまわりに、壁と扉で閉じた すき間（器具のまわりの細い所）があれば一緒に入れる（4㎡ まで）。レイヤー名・案件名・座標では決めない。
 * 返す物：{ faces, open, cut }（cut は js/namesplit.js と同じ形：元の区画の番号 → { face, open, into }。分けた区画の番号は、どちらも新しく付ける） */
import { wallBands } from './roomshell.js';
import { traceCells } from './openmerge.js';
import { jambOpenings } from './openfix.js';
import { isRoomName } from './reader2/text.js';
import { liveOpen } from './openkeys.js';
const pip = (x, y, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
const bbOf = P => P.reduce((q, p) => [Math.min(q[0], p[0]), Math.min(q[1], p[1]), Math.max(q[2], p[0]), Math.max(q[3], p[1])], [Infinity, Infinity, -Infinity, -Infinity]);
const pLen = P => P.reduce((s, a, i) => { const b = P[(i + 1) % P.length]; return s + Math.hypot(b[0] - a[0], b[1] - a[1]); }, 0);
const r2 = v => Math.round(v * 100) / 100, norm = t => String(t || '').normalize('NFKC').replace(/\s+/g, '');
/* 部屋の名前にも器具・家具の名前にも使う短い字。壁の向こうにある時だけ、部屋の名前と見る */
const SMALL = /^(洗面|脱衣|洗濯|手洗い?|収納|物入|押入|CL|WIC|SIC|クロ[ーｰ]?ゼット)$/i;
const box4 = b => [Math.min(b[0], b[2]), Math.min(b[1], b[3]), Math.max(b[0], b[2]), Math.max(b[1], b[3])];

export function cutThroughWalls({ faces = [], open = {}, segs = [], furn = [], fixtures = [], texts = [], off = {}, link = 1.2, maxS = 20, why = null } = {}) {
  const none = { faces, open, cut: {} }, T = (texts || []).filter(t => t && (isRoomName(t.t) || SMALL.test(norm(t.t)))); if (T.length < 2 || !segs.length) return none;
  const inB = (x, y, b, m = 0) => x >= b[0] - m && x <= b[2] + m && y >= b[1] - m && y <= b[3] + m;
  const C = (faces || []).filter(f => f && Number.isInteger(f.i) && f.poly && f.poly.length >= 3 && f.area > 1 && f.area <= 400 && !f.hand && !(off && off[f.i])).map(f => ({ f, b: bbOf(f.poly) })).filter(c => new Set(T.filter(t => inB(t.x, t.y, c.b) && pip(t.x, t.y, c.f.poly)).map(t => norm(t.t))).size >= 2);
  if (!C.length) return none;
  const boxes = [...(furn || []).filter(x => x && x.b).map(x => box4(x.b)).filter(b => Math.min(b[2] - b[0], b[3] - b[1]) >= 0.3), ...(fixtures || []).filter(x => x && x.b && x.t !== 'other').map(x => box4(x.b))];
  const B = wallBands(segs, boxes).filter(q => q.a != null || q.t1 - q.t0 <= link), cs = 0.025, all = (faces || []).filter(f => f && f.poly && f.poly.length >= 3).map(f => ({ f, b: bbOf(f.poly) }));
  let next = Math.max(-1, ...faces.map(f => +f.i || 0)) + 1, no = Math.max(0, ...faces.map(f => +f.no || 0)) + 1; let JB = null; const cut = {}, op = liveOpen(faces, open), rep = new Map(), extra = [];
  for (const { f, b } of C) {
    /* 図枠の内側・建物の外まわり（ほかの区画をいくつも囲む物）は分けない */
    if (f.area > 60 && all.filter(o => o.f !== f && o.f.area >= 0.5 && o.f.area < f.area && inB((o.b[0] + o.b[2]) / 2, (o.b[1] + o.b[3]) / 2, b) && pip((o.b[0] + o.b[2]) / 2, (o.b[1] + o.b[3]) / 2, f.poly)).length >= 3) continue;
    const m = 0.6, x0 = b[0] - m, y0 = b[1] - m, W = Math.ceil((b[2] - b[0] + 2 * m) / cs), H = Math.ceil((b[3] - b[1] + 2 * m) / cs); if (W * H > 6e6) continue;
    const g = new Uint8Array(W * H), at = (x, y) => { const i = Math.floor((x - x0) / cs), j = Math.floor((y - y0) / cs); return i >= 0 && j >= 0 && i < W && j < H ? j * W + i : -1; };
    const fill = (P, v) => { const q = bbOf(P); for (let r = Math.max(0, Math.floor((q[1] - y0) / cs)); r <= Math.min(H - 1, Math.floor((q[3] - y0) / cs)); r++) { const y = y0 + (r + 0.5) * cs, xs = []; P.forEach((p, i) => { const s = P[(i + 1) % P.length]; if ((p[1] > y) !== (s[1] > y)) xs.push(p[0] + (y - p[1]) * (s[0] - p[0]) / (s[1] - p[1])); }); xs.sort((p, s) => p - s);
      for (let i = 0; i + 1 < xs.length; i += 2) for (let c = Math.max(0, Math.ceil((xs[i] - x0) / cs - 0.5)); c <= Math.min(W - 1, (xs[i + 1] - x0) / cs - 0.5); c++) g[r * W + c] = v; } };
    all.forEach(o => { if (o.f !== f && !(off && off[o.f.i]) && o.f.area < 400 && o.b[0] < b[2] + m && o.b[2] > b[0] - m && o.b[1] < b[3] + m && o.b[3] > b[1] - m && !pip((b[0] + b[2]) / 2, (b[1] + b[3]) / 2, o.f.poly)) fill(o.f.poly, 3); });
    fill(f.poly, 1);
    /* この区画の中に浮いているほかの区画（形は穴を持たないので、塗りつぶされる）は、この区画の床ではない */
    all.forEach(o => { if (o.f !== f && o.f.area < f.area && o.b[0] >= b[0] - 0.05 && o.b[2] <= b[2] + 0.05 && o.b[1] >= b[1] - 0.05 && o.b[3] <= b[3] + 0.05) fill(o.f.poly, 3); });
    for (const q of B) { if (q.bb[0] > b[2] + m || q.bb[2] < b[0] - m || q.bb[1] > b[3] + m || q.bb[3] < b[1] - m) continue; const nu = Math.max(1, Math.ceil((q.t1 - q.t0) / (cs * 0.5))), nv = Math.max(1, Math.ceil((q.o1 - q.o0) / (cs * 0.5)));
      for (let a = 0; a <= nu; a++) for (let c = 0; c <= nv; c++) { const t = q.t0 + (q.t1 - q.t0) * a / nu, o = q.o0 + (q.o1 - q.o0) * c / nv, i = at(q.ux * t - q.uy * o, q.uy * t + q.ux * o); if (i >= 0) g[i] = g[i] === 1 || g[i] === 2 ? 2 : 4; } }
    /* 扉の線（この区画の扉の開口）と、壁の切れ目の両ふち（引込み戸など。幅 link まで）も、壁の続きと見る */
    const bar = (p, q) => { const L = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, n = Math.ceil(L / (cs * 0.4)); for (let k = 0; k <= n; k++) for (const d of [0, 0.012, -0.012]) { const i = at(p[0] + (q[0] - p[0]) * k / n - (q[1] - p[1]) / L * d, p[1] + (q[1] - p[1]) * k / n + (q[0] - p[0]) / L * d); if (i >= 0) g[i] = g[i] === 1 || g[i] === 2 ? 2 : 4; } };
    (open[f.i] || open[String(f.i)] || []).forEach(r => { if (r && r.ty === 'd' && r.a && r.b) bar(r.a, r.b); }); if (!JB) JB = jambOpenings(segs).filter(J => J.w <= link); JB.forEach(J => { bar(J.p[0], J.p[1]); bar(J.q[0], J.q[1]); });
    const lab = new Int32Array(W * H), P = [];
    for (let s = 0; s < W * H; s++) { if (g[s] !== 1 || lab[s]) continue; const id = P.length + 1, st = [s]; lab[s] = id; for (let h = 0; h < st.length; h++) { const i = st[h], c = i % W; for (const j of [c ? i - 1 : -1, c < W - 1 ? i + 1 : -1, i - W, i + W]) if (j >= 0 && j < W * H && g[j] === 1 && !lab[j]) { lab[j] = id; st.push(j); } } P.push({ id, c: st, a: st.length * cs * cs, n: new Set() }); }
    T.forEach(t => { const i = at(t.x, t.y); if (i >= 0 && lab[i]) P[lab[i] - 1].n.add(norm(t.t)); });
    const N = P.filter(p => p.n.size && p.a >= 0.25).sort((p, q) => q.a - p.a); if (N.length < 2) { if (why) why.push({ i: f.i, r: 'one ' + P.filter(p => p.a > 0.2).map(p => r2(p.a) + [...p.n].join('/')).join(' ') }); continue; }
    const M = N[0], S = N.slice(1).filter(p => p.a <= maxS && ![...p.n].some(n => M.n.has(n))); if (!S.length) continue;
    const cutCells = new Uint8Array(W * H), made = [];
    const cellBB = (p, st, leak) => { let q = [W, H, 0, 0]; (leak ? p.c : st).forEach(i => { const c = i % W, r = (i - c) / W; q = [Math.min(q[0], c), Math.min(q[1], r), Math.max(q[2], c), Math.max(q[3], r)]; }); return q; };
    for (const p of S) {
      /* まわりの すき間（どの区画でもなく、壁の帯でもない所）。窓の外まで広がる時は入れない */
      const seen = new Uint8Array(W * H), st = p.c.slice(); st.forEach(i => { seen[i] = 1; }); let leak = false;
      for (let h = 0; h < st.length; h++) { const i = st[h], c = i % W, r = (i - c) / W; if (!c || !r || c === W - 1 || r === H - 1) { leak = true; break; } for (const j of [i - 1, i + 1, i - W, i + W]) if (!seen[j] && (g[j] === 0 || (g[j] === 1 && lab[j] === p.id))) { seen[j] = 1; st.push(j); } if (st.length * cs * cs > 4 + p.a) { leak = true; break; } }
      const on = new Uint8Array(W * H); (leak ? p.c : st).forEach(i => { on[i] = 1; });
      /* 細い尾（幅 15cm 未満。扉の敷居の前の床の切れ端など）は落とす：15cm 角がおさまる所だけを残し、一番大きいかたまりを取る */
      const k = Math.round(0.15 / cs), er = new Uint8Array(W * H), big2 = new Uint8Array(W * H), I = new Int32Array((W + 1) * (H + 1)), b2 = cellBB(p, st, leak);
      for (let r = b2[1]; r <= b2[3]; r++) for (let c = b2[0]; c <= b2[2]; c++) I[(r + 1) * (W + 1) + c + 1] = I[r * (W + 1) + c + 1] + I[(r + 1) * (W + 1) + c] - I[r * (W + 1) + c] + on[r * W + c];
      for (let r = b2[1]; r + k - 1 <= b2[3]; r++) for (let c = b2[0]; c + k - 1 <= b2[2]; c++) if (I[(r + k) * (W + 1) + c + k] - I[r * (W + 1) + c + k] - I[(r + k) * (W + 1) + c] + I[r * (W + 1) + c] === k * k) for (let u = 0; u < k; u++) for (let v = 0; v < k; v++) er[(r + u) * W + c + v] = 1;
      let cells = []; for (let r = b2[1]; r <= b2[3]; r++) for (let c = b2[0]; c <= b2[2]; c++) { const s0 = r * W + c; if (!er[s0] || big2[s0]) continue; const L = [s0]; big2[s0] = 1; for (let h = 0; h < L.length; h++) for (const j of [L[h] - 1, L[h] + 1, L[h] - W, L[h] + W]) if (er[j] && !big2[j]) { big2[j] = 1; L.push(j); } if (L.length > cells.length) cells = L; }
      if (!cells.length) continue; on.fill(0); cells.forEach(i => { on[i] = 1; });
      const poly = traceCells((i, j) => i >= 0 && j >= 0 && i < W && j < H && on[j * W + i] === 1, W, H, x0, y0, cs); if (!poly || poly.length < 3) continue;
      p.c.forEach(i => { cutCells[i] = 1; }); made.push({ p, poly, area: cells.length * cs * cs }); }
    if (!made.length) continue;
    /* 大きい方：元の形から、離れた所と、そこへつながる壁の中を引く（ほかの帯は部屋の床のまま残す） */
    const keep = new Uint8Array(W * H); { const st = M.c.slice(); st.forEach(i => { keep[i] = 1; }); for (let h = 0; h < st.length; h++) { const i = st[h], c = i % W; for (const j of [c ? i - 1 : -1, c < W - 1 ? i + 1 : -1, i - W, i + W]) if (j >= 0 && j < W * H && !keep[j] && (g[j] === 1 || g[j] === 2) && !cutCells[j]) { if (g[j] === 2 && nearCut(j)) continue; keep[j] = 1; st.push(j); } } }
    function nearCut(j) { const c = j % W, r = (j - c) / W, R = Math.round(0.2 / cs); for (let k = 1; k <= R; k++) { if ((c + k < W && cutCells[j + k]) || (c - k >= 0 && cutCells[j - k]) || (r + k < H && cutCells[j + k * W]) || (r - k >= 0 && cutCells[j - k * W])) return true; } return false; }
    const poly = traceCells((i, j) => i >= 0 && j >= 0 && i < W && j < H && keep[j * W + i] === 1, W, H, x0, y0, cs); if (!poly || poly.length < 3) continue;
    const gone = made.reduce((s, q) => s + q.p.a, 0), mn = [...M.n], bi = next++, big = { ...f, i: bi, no: no++, name: mn.length === 1 ? T.find(t => norm(t.t) === mn[0]).t.trim() : (made.some(q => q.p.n.has(norm(f.name))) ? '' : f.name || ''), area: r2(Math.max(0.1, f.area - gone)), peri: r2(pLen(poly)), poly, wallCut: true };
    const O = op[String(f.i)] || [], into = [bi], mine = made.map(() => []), rest = [];
    O.forEach(r => { const h = made.findIndex(q => { const x = (r.a[0] + r.b[0]) / 2, y = (r.a[1] + r.b[1]) / 2, z = r.n || [0, 0]; return [0, 0.12, -0.12].some(d => pip(x + z[0] * d, y + z[1] * d, q.poly)); }); (h >= 0 ? mine[h] : rest).push(r); });
    rep.set(f, big); delete op[String(f.i)]; if (rest.length) op[String(bi)] = rest;
    made.forEach((q, k) => { const i = next++, c = bbOf(q.poly), nm = [...q.p.n]; extra.push({ i, no: no++, name: nm.length === 1 ? T.find(t => norm(t.t) === nm[0]).t.trim() : '', area: r2(q.area), peri: r2(pLen(q.poly)), ch: 0, poly: q.poly, cx: r2((c[0] + c[2]) / 2), cy: r2((c[1] + c[3]) / 2), wallCut: true }); if (mine[k].length) op[String(i)] = mine[k]; into.push(i); });
    cut[f.i] = { face: { ...f }, open: O, into };
  }
  if (!rep.size) return none;
  return { faces: faces.map(f => rep.get(f) || f).concat(extra), open: op, cut };
}
