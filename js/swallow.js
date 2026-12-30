/* ほかの部屋をのみ込んだ区画を、壁の中の切れ端を外して作り直す（担当表42番・2026-12-30）。画面に触らない。
 * 壁の中（下地・ボード・断熱材の線の間）は、細い帯や小さい四角に割れている。区画探しは「まわりが1つの部屋だけの小さい切れ端は、その部屋の床」と見るので、
 * 壁の中の切れ端が次々と部屋につながって輪になり、輪の中の別の部屋（便所・収納）まで「部屋の中の穴」として床に数えていた
 * （ホテルAのPDF：居間・廊下 37㎡ が、便所・収納・壁の中も入って 54㎡ の1つの区画になる）。
 * 使うのは、区画の中に、別に見つかった部屋（1㎡ 以上・まわりの半分以上が壁）がまるごと入っている時だけ（同じ床を2回数えている印）。
 * やり方：区画の中を線で切り分け、いちばん広い所（部屋の本体）はそのまま残す。ほかの切れ端は、
 *   ・細い帯（幅 16cm 以下で、長さが幅の 2.5倍以上）は、壁の層なので外す
 *   ・残りの、どの向きかに 28cm の幅が取れない所（壁の中の下地の四角・線だけの所）も外す
 *   ・本体とつながらなくなった所（壁の向こうの収納など）は、別の区画に分ける（1㎡ 以上・平均の幅が 40cm 以上の時。細い棚などは区画にしない。apart の印を付ける）
 * 台・棚の下のように 28cm 以上の奥行きがある所は、部屋の床のまま残る。
 * 作り直した区画に、線の無い境目（60cm 以上）で接している 4㎡ までの名前の無い区画（玄関の扉の前など。区画探しが引いた見えない線で分かれただけの所）は、1つにする。
 * segs：区画探しに使った線。rooms：区画になっていないが、別の部屋と分かっている形（{ poly, area }）。戻り：{ faces, done: [{ i, was, area, inner, cut, join }] } */
import { traceCells } from './openmerge.js';
import { labelPt } from './zones.js';
const r2 = v => Math.round(v * 100) / 100, r3 = v => Math.round(v * 1000) / 1000;
const pip = (x, y, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
const pArea = P => { let a = 0; P.forEach((p, i) => { const q = P[(i + 1) % P.length]; a += p[0] * q[1] - q[0] * p[1]; }); return Math.abs(a) / 2; };
const pLen = P => P.reduce((s, p, i) => { const q = P[(i + 1) % P.length]; return s + Math.hypot(q[0] - p[0], q[1] - p[1]); }, 0);
const boxOf = P => P.reduce((b, p) => [Math.min(b[0], p[0]), Math.min(b[1], p[1]), Math.max(b[2], p[0]), Math.max(b[3], p[1])], [Infinity, Infinity, -Infinity, -Infinity]);
const paint = (P, G, set) => { for (let j = 0; j < G.H; j++) { const y = G.y0 + (j + 0.5) * G.cs, xs = []; for (let i = 0, m = P.length - 1; i < P.length; m = i++) { const a = P[i], c = P[m]; if ((a[1] > y) !== (c[1] > y)) xs.push(a[0] + (y - a[1]) * (c[0] - a[0]) / (c[1] - a[1])); } xs.sort((p, q) => p - q);
  for (let t = 0; t + 1 < xs.length; t += 2) { const i0 = Math.max(0, Math.ceil((xs[t] - G.x0) / G.cs - 0.5)), i1 = Math.min(G.W - 1, Math.floor((xs[t + 1] - G.x0) / G.cs - 0.5)); for (let i = i0; i <= i1; i++) set(j * G.W + i); } } };

/* まわりのうち、壁（すぐ外の線から 5〜40cm の間に、もう1本の線がある所）の割合と、壁の帯と、壁の無い所（bare：すぐ外 4cm の点と長さ） */
export function wallShare(P, segs) {
  const bb = boxOf(P), near = segs.filter(s => s && Math.max(s[0], s[2]) >= bb[0] - 0.5 && Math.min(s[0], s[2]) <= bb[2] + 0.5 && Math.max(s[1], s[3]) >= bb[1] - 0.5 && Math.min(s[1], s[3]) <= bb[3] + 0.5); let all = 0, wall = 0; const E = [], bare = [];
  P.forEach((a, i) => { const c = P[(i + 1) % P.length], L = Math.hypot(c[0] - a[0], c[1] - a[1]); all += L; if (L < 0.03) return; const ux = (c[0] - a[0]) / L, uy = (c[1] - a[1]) / L, mx = (a[0] + c[0]) / 2, my = (a[1] + c[1]) / 2, N = pip(mx - uy * 0.02, my + ux * 0.02, P) ? [uy, -ux] : [-uy, ux], n = Math.max(1, Math.round(L / 0.05)), D = [];
    for (let e = 0; e < n; e++) { const t = (e + 0.5) * L / n, p = [a[0] + ux * t, a[1] + uy * t], H = []; for (const s of near) { const dx = s[2] - s[0], dy = s[3] - s[1], l = Math.hypot(dx, dy), d = N[0] * dy - N[1] * dx; if (Math.abs(d) < l * 0.9 || l < 0.03) continue; const h = ((s[0] - p[0]) * dy - (s[1] - p[1]) * dx) / d, u = ((s[0] - p[0]) * N[1] - (s[1] - p[1]) * N[0]) / d; if (h >= -0.03 && h <= 0.45 && u >= -0.002 && u <= 1.002) H.push(h); }
      const h0 = H.length ? Math.min(...H) : 0, F = H.filter(h => h - h0 >= 0.05 && h - h0 <= 0.4); if (F.length) { wall += L / n; D.push(Math.min(...F)); } else bare.push([p[0] + N[0] * 0.04, p[1] + N[1] * 0.04, L / n]); }
    if (L >= 0.06) E.push({ a, c, ux, uy, N, d: D.length > n * 0.5 ? D.sort((p, q) => p - q)[D.length >> 1] : 0 }); });
  /* 帯の角は、隣のふちも壁の時だけ伸ばす（扉の横で伸ばすと、廊下の床が欠ける） */
  const band = E.map((e, i) => { if (!e.d) return null; const s0 = E[(i + E.length - 1) % E.length].d, s1 = E[(i + 1) % E.length].d, { a, c, ux, uy, N, d } = e, A = [a[0] - ux * s0, a[1] - uy * s0], C = [c[0] + ux * s1, c[1] + uy * s1]; return [A, C, [C[0] + N[0] * d, C[1] + N[1] * d], [A[0] + N[0] * d, A[1] + N[1] * d]]; }).filter(Boolean);
  return { share: all ? wall / all : 0, band, bare };
}

/* 区画 f の中にまるごと入っている、ほかの部屋（1㎡ 以上・f の半分より小さい・広さの8割以上が中） */
const innerRooms = (f, faces) => { const b = boxOf(f.poly); return faces.filter(g => g && g !== f && g.poly && g.poly.length > 2 && g.area >= 1 && g.area < f.area / 2 && (() => { const q = boxOf(g.poly); if (q[0] < b[0] - 0.1 || q[1] < b[1] - 0.1 || q[2] > b[2] + 0.1 || q[3] > b[3] + 0.1) return false;
  const cs = 0.05, G = { x0: q[0], y0: q[1], cs, W: Math.ceil((q[2] - q[0]) / cs) + 1, H: Math.ceil((q[3] - q[1]) / cs) + 1 }; let n = 0, m = 0; paint(g.poly, G, k => { n++; if (pip(G.x0 + (k % G.W + 0.5) * cs, G.y0 + (Math.floor(k / G.W) + 0.5) * cs, f.poly)) m++; }); return n > 0 && m >= n * 0.8; })()); };

export function uncoverRooms({ faces = [], segs = [], rooms = null, strip = 0.16, wide = 0.28, why = null } = {}) {
  const F = (faces || []).filter(f => f && f.poly && f.poly.length > 2 && f.area > 0), done = [], swap = new Map(), more = []; let next = Math.max(-1, ...F.map(f => +f.i || 0)) + 1;
  /* 部屋：まわりの半分以上が壁（2本線）。部屋に置いたベッド・台の四角は、1本線で囲まれているので部屋ではない */
  const memo = new Map(), walled = g => { if (!memo.has(g)) memo.set(g, wallShare(g.poly, segs).share >= 0.5); return memo.get(g); };
  for (const f of F) { const no = r => { if (why) why.push({ i: f.i, r }); }; if (f.hand || f.area < 4) continue; const all = rooms ? F.concat(rooms) : F, inner = innerRooms(f, all).filter(g => (rooms && rooms.includes(g)) || walled(g)); if (!inner.length) continue;
    const b = boxOf(f.poly), cs = Math.max(0.02, Math.sqrt((b[2] - b[0]) * (b[3] - b[1]) / 1.5e6)), G = { x0: b[0] - cs * 2, y0: b[1] - cs * 2, cs, W: Math.ceil((b[2] - b[0]) / cs) + 4, H: Math.ceil((b[3] - b[1]) / cs) + 4 }, { W, H } = G, N = W * H; if (cs > 0.04) { no('big'); continue; }
    /* 0＝区画の外・ほかの部屋、-1＝床、-2＝線、1〜＝つながった床の番号 */
    const lab = new Int32Array(N); paint(f.poly, G, k => { lab[k] = -1; }); inner.forEach(g => paint(g.poly, G, k => { lab[k] = 0; }));
    for (const s of segs) { if (!s || Math.max(s[0], s[2]) < b[0] || Math.min(s[0], s[2]) > b[2] || Math.max(s[1], s[3]) < b[1] || Math.min(s[1], s[3]) > b[3]) continue; const n = Math.max(1, Math.ceil(Math.hypot(s[2] - s[0], s[3] - s[1]) / (cs * 0.5)));
      for (let t = 0; t <= n; t++) { const i = Math.floor((s[0] + (s[2] - s[0]) * t / n - G.x0) / cs), j = Math.floor((s[1] + (s[3] - s[1]) * t / n - G.y0) / cs); if (i >= 0 && j >= 0 && i < W && j < H && lab[j * W + i]) lab[j * W + i] = -2; } }
    const flood = (from, to, st) => { const L = [], D = [1, -1, W, -W]; for (let k0 = 0; k0 < N; k0++) { if (lab[k0] !== from) continue; const id = to(L.length), q = { id, n: 0, e: 0, ia: W, ib: 0, ja: H, jb: 0 }; let h = 0; st.length = 0; st.push(k0); lab[k0] = id;
      while (h < st.length) { const k = st[h++], i = k % W, j = (k - i) / W; q.n++; if (i < q.ia) q.ia = i; if (i > q.ib) q.ib = i; if (j < q.ja) q.ja = j; if (j > q.jb) q.jb = j; for (const d of D) { const z = k + d; if (lab[z] === from) { lab[z] = id; st.push(z); } else if (lab[z] !== id) q.e++; } } L.push(q); } return L; };
    const L = flood(-1, n => n + 1, []); if (!L.length) { no('empty'); continue; } const main = L.reduce((p, q) => (q.n > p.n ? q : p));
    /* 細い帯を外す。幅は、その切れ端の中に入るいちばん大きい四角で見る（三角に切れた棚を帯と間違えないように） */
    const sz = new Int32Array(L.length + 1), dp = new Int32Array(N); for (let k = W; k < N; k++) { const v = lab[k]; if (v <= 0) continue; const m = lab[k - 1] === v && lab[k - W] === v && lab[k - W - 1] === v ? Math.min(dp[k - 1], dp[k - W], dp[k - W - 1]) + 1 : 1; dp[k] = m; if (m > sz[v]) sz[v] = m; }
    const drop = new Uint8Array(L.length + 1); for (const q of L) { if (q === main) continue; const th = sz[q.id] * cs, lo = Math.max(q.ib - q.ia, q.jb - q.ja) * cs + cs; if (th <= strip && lo >= th * 2.5) drop[q.id] = 1; }
    const on = new Uint8Array(N); for (let k = 0; k < N; k++) if (lab[k] === -2 || (lab[k] > 0 && !drop[lab[k]])) on[k] = 1;
    /* 28cm 四方が入る所だけ残す（本体はそのまま） */
    const w = Math.max(2, Math.round(wide / cs)), I = new Int32Array((W + 1) * (H + 1)); for (let j = 0; j < H; j++) { let r = 0; for (let i = 0; i < W; i++) { r += on[j * W + i]; I[(j + 1) * (W + 1) + i + 1] = I[j * (W + 1) + i + 1] + r; } }
    const D = new Int32Array((W + 1) * (H + 1)); for (let j = 0; j + w <= H; j++) for (let i = 0; i + w <= W; i++) if (I[(j + w) * (W + 1) + i + w] - I[j * (W + 1) + i + w] - I[(j + w) * (W + 1) + i] + I[j * (W + 1) + i] === w * w) { D[j * (W + 1) + i]++; D[j * (W + 1) + i + w]--; D[(j + w) * (W + 1) + i]--; D[(j + w) * (W + 1) + i + w]++; }
    const R = new Uint8Array(N); { const up = new Int32Array(W + 1); for (let j = 0; j < H; j++) { let r = 0; for (let i = 0; i < W; i++) { up[i] += D[j * (W + 1) + i]; r += up[i]; if (r > 0) R[j * W + i] = 1; } } }
    for (let k = 0; k < N; k++) if (lab[k] === main.id) R[k] = 1;
    /* つながりを付け直す：本体とつながる所が、この区画。ほかの 1㎡ 以上は別の区画 */
    for (let k = 0; k < N; k++) lab[k] = R[k] ? (lab[k] === main.id ? -4 : -3) : 0; const seed = lab.indexOf(-4); for (let k = 0; k < N; k++) if (lab[k] === -4) lab[k] = -3;
    const Q = flood(-3, n => n + 1, []), M = Q[lab[seed] - 1];
    const shape = q => { const P = traceCells((i, j) => i >= 0 && j >= 0 && i < W && j < H && lab[j * W + i] === q.id, W, H, G.x0, G.y0, cs, false, [q.ia, q.ja, q.ib, q.jb]); return P && P.length > 3 ? P : null; };
    const P = shape(M); if (!P) { no('shape'); continue; } const A = pArea(P); if (A > f.area * 0.97) { no('same ' + r2(A)); continue; } if (A < f.area * 0.4) { no('small ' + r2(A)); continue; }
    if (innerRooms({ ...f, poly: P, area: A }, inner).length) { no('ring'); continue; }   // まだ中に別の部屋がある（部屋の真ん中の便所など）
    const geo = P => ({ area: r3(pArea(P)), peri: r3(pLen(P)), poly: P.map(p => [r3(p[0]), r3(p[1])]) });
    /* 札の点が形の外になったら、中へ移す（「中に入っているか」の見分けにも使う点なので）。かけら（棚など、部品が一緒に数えた所）は、新しい形の中の物だけ残す */
    const at = (o, P) => { if (pip(o.cx, o.cy, P)) return {}; const c = labelPt(P, [o.cx, o.cy]) || P[0]; return { cx: r3(c[0]), cy: r3(c[1]) }; };
    swap.set(f, { ...f, ...geo(P), ...at(f, P), ...(f.ps ? { ps: f.ps.filter(o => pip(o[0], o[1], P)) } : {}) }); const cut = [];
    for (const q of Q) { if (q === M || q.n * cs * cs < 1 || 2 * q.n * cs / Math.max(1, q.e) < 0.4) continue; const Z = shape(q); if (!Z) continue; const g = { ...f, i: next++, name: '', ch: 0, ...geo(Z), ...at({}, Z), apart: true }; delete g.ps; more.push(g); cut.push(g.area); }
    done.push({ i: f.i, was: r2(f.area), area: r2(A), inner: inner.map(g => r2(g.area)), cut, _in: inner.map(g => g.i) }); }
  if (!done.length) return { faces, done };
  let out = (faces || []).map(f => swap.get(f) || f).concat(more); for (const d of done) { const J = joinOpen(out, d.i, segs, d._in); delete d._in; if (J) { out = J.faces; d.join = J.from; d.area = J.area; } }
  return { faces: out, done };
}

/* 区画 i に、線の無い境目で接している小さい区画をつなぐ。境目は、小さい区画のふちから外へ 12cm までに、線をまたがずに区画 i へ届く所 */
function joinOpen(faces, i, segs, rooms, { max = 4, open = 0.6, gap = 0.12, cs = 0.02 } = {}) {
  let me = faces.find(f => f.i === i), got = []; const cross = (a, b, S) => S.some(s => { const d = (b[0] - a[0]) * (s[3] - s[1]) - (b[1] - a[1]) * (s[2] - s[0]); if (Math.abs(d) < 1e-9) return false; const t = ((s[0] - a[0]) * (s[3] - s[1]) - (s[1] - a[1]) * (s[2] - s[0])) / d, u = ((s[0] - a[0]) * (b[1] - a[1]) - (s[1] - a[1]) * (b[0] - a[0])) / d; return t >= 0 && t <= 1 && u >= 0 && u <= 1; });
  for (const g of faces) { if (g.i === i || rooms.includes(g.i) || g.hand || !(g.area > 0 && g.area <= max) || String(g.name || '').trim() || !g.poly || g.poly.length < 3) continue; const q = boxOf(g.poly), b = boxOf(me.poly); if (q[0] > b[2] + gap || q[2] < b[0] - gap || q[1] > b[3] + gap || q[3] < b[1] - gap) continue;
    const S = segs.filter(s => Math.max(s[0], s[2]) >= q[0] - gap && Math.min(s[0], s[2]) <= q[2] + gap && Math.max(s[1], s[3]) >= q[1] - gap && Math.min(s[1], s[3]) <= q[3] + gap), hit = [];
    g.poly.forEach((p, k) => { const r = g.poly[(k + 1) % g.poly.length], L = Math.hypot(r[0] - p[0], r[1] - p[1]); if (L < 0.02) return; const nx = (r[1] - p[1]) / L, ny = -(r[0] - p[0]) / L, sg = pip((p[0] + r[0]) / 2 + nx * 0.01, (p[1] + r[1]) / 2 + ny * 0.01, g.poly) ? -1 : 1, n = Math.max(1, Math.round(L / cs));
      for (let e = 0; e < n; e++) { const t = (e + 0.5) / n, x = p[0] + (r[0] - p[0]) * t, y = p[1] + (r[1] - p[1]) * t; for (let d = 0.01; d <= gap; d += 0.01) { const z = [x + nx * sg * d, y + ny * sg * d]; if (pip(z[0], z[1], me.poly)) { const a = [x - nx * sg * 0.01, y - ny * sg * 0.01]; if (!cross(a, z, S)) hit.push([a, z, L / n]); break; } } } });
    if (hit.reduce((t, h) => t + h[2], 0) < open) continue;
    const u = [Math.min(b[0], q[0]), Math.min(b[1], q[1]), Math.max(b[2], q[2]), Math.max(b[3], q[3])], G = { x0: u[0] - cs * 2, y0: u[1] - cs * 2, cs, W: Math.ceil((u[2] - u[0]) / cs) + 4, H: Math.ceil((u[3] - u[1]) / cs) + 4 }; if (G.W * G.H > 4e6) continue; const m = new Uint8Array(G.W * G.H), on = k => { m[k] = 1; }; paint(me.poly, G, on); paint(g.poly, G, on);
    hit.forEach(([a, z]) => { const n = Math.ceil(Math.hypot(z[0] - a[0], z[1] - a[1]) / (cs / 2)) + 1; for (let e = 0; e <= n; e++) { const I = Math.floor((a[0] + (z[0] - a[0]) * e / n - G.x0) / cs), J = Math.floor((a[1] + (z[1] - a[1]) * e / n - G.y0) / cs); m[J * G.W + I] = 1; } });
    const P = traceCells((a, z) => a >= 0 && z >= 0 && a < G.W && z < G.H && m[z * G.W + a] === 1, G.W, G.H, G.x0, G.y0, cs, false, [0, 0, G.W - 1, G.H - 1]); if (!P || P.length < 4) continue; let n = 0; for (const v of m) n += v; if (pArea(P) > n * cs * cs + 0.3) continue;   // 輪になる時（間に穴が空く時）はつながない
    me = { ...me, area: r3(pArea(P)), peri: r3(pLen(P)), poly: P.map(p => [r3(p[0]), r3(p[1])]) }; got.push(g.i); }
  return got.length ? { faces: faces.filter(f => !got.includes(f.i)).map(f => (f.i === i ? me : f)), from: got, area: r2(me.area) } : null;
}
