/* 形で見つける器具（kaku_generation・2026-12-29）。画面に触らない。
 * 壁も器具も1つのレイヤーに描いた図面・PDF では、読み取り（エンジン）が器具を壁の線と一緒に外したり、手すり・換気扇・壁の線とくっつけたりして、
 * きれいに描いてある便器や手洗いが1つも出てこないことがある。ここではレイヤーを見ずに、線から閉じた形（輪）を作り、
 * 器具にしか無い組み合わせがそろった所だけを器具にする（形が1つだけの物・大きさだけの物は使わない）。
 *   便器   ：丸い便座の先の後ろに、幅がそろったタンクがあり、その背中が壁（toiletsOf）
 *   手洗い・洗面台・掃除流し・流し台・浴槽・小便器：台の中に鉢（槽）と、排水・水栓の丸がそろっている（basinsOf）
 * 今ある器具と重なる物は足さない（findByForm）。 */

const TOL = 0.004;
const bbox = P => { const b = [Infinity, Infinity, -Infinity, -Infinity]; for (const p of P) { if (p[0] < b[0]) b[0] = p[0]; if (p[1] < b[1]) b[1] = p[1]; if (p[0] > b[2]) b[2] = p[0]; if (p[1] > b[3]) b[3] = p[1]; } return b; };
const areaOf = P => { let a = 0; for (let i = 0, j = P.length - 1; i < P.length; j = i++) a += P[j][0] * P[i][1] - P[i][0] * P[j][1]; return Math.abs(a) / 2; };

/* 折れ線の端どうしをつないで、閉じた形を作る。1つの点に3本以上集まる所は、なめらかに続く2本だけをつなぐ（壁の線に触れている曲線を、壁へ曲がらせない） */
export function loopsOf(items = [], max = 2.2) {
  const L = [], open = [];
  for (const it of items) { const p = (it && it.p) || []; if (p.length < 2) continue; const b = bbox(p); if (b[2] - b[0] > max * 1.6 || b[3] - b[1] > max * 1.6) continue;
    if (p.length > 3 && Math.hypot(p[0][0] - p[p.length - 1][0], p[0][1] - p[p.length - 1][1]) <= TOL) L.push(p.slice(0, -1)); else open.push(p); }
  const E = new Map(), key = q => Math.round(q[0] / TOL) + ':' + Math.round(q[1] / TOL);
  const at = q => { const x = Math.round(q[0] / TOL), y = Math.round(q[1] / TOL); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const e = E.get((x + i) + ':' + (y + j)); if (e && Math.hypot(e.q[0] - q[0], e.q[1] - q[1]) <= TOL) return e; } return null; };
  open.forEach((p, i) => [0, 1].forEach(s => { const q = s ? p[p.length - 1] : p[0]; let e = at(q); if (!e) E.set(key(q), e = { q, m: [] }); e.m.push([i, s]); }));
  const out = (i, s) => { const p = open[i], a = s ? p[p.length - 1] : p[0], c = s ? p[p.length - 2] : p[1], l = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1; return [(c[0] - a[0]) / l, (c[1] - a[1]) / l]; };
  const nx = new Map(), id = (i, s) => i * 2 + s;
  for (const e of E.values()) { if (e.m.length === 2) { if (e.m[0][0] !== e.m[1][0]) { nx.set(id(...e.m[0]), e.m[1]); nx.set(id(...e.m[1]), e.m[0]); } continue; } if (e.m.length < 2 || e.m.length > 8) continue;
    const C = []; e.m.forEach((a, i) => e.m.forEach((b, j) => { if (j > i && a[0] !== b[0]) { const u = out(...a), v = out(...b); C.push([-(u[0] * v[0] + u[1] * v[1]), a, b]); } })); C.sort((p, q) => q[0] - p[0]); const used = new Set();
    for (const [c, a, b] of C) { if (c < 0.9 || used.has(id(...a)) || used.has(id(...b))) continue; used.add(id(...a)); used.add(id(...b)); nx.set(id(...a), b); nx.set(id(...b), a); } }
  const seen = new Set();
  open.forEach((_, i0) => { if (seen.has(i0)) return; const P = []; let i = i0, s = 0, n = 0, closed = false; const path = [];
    while (n++ < 400) { const p = s ? open[i].slice().reverse() : open[i]; path.push(i); P.push(...p.slice(0, -1)); const to = nx.get(id(i, s ? 0 : 1)); if (!to) { P.push(p[p.length - 1]); break; } if (to[0] === i0 && to[1] === 0) { closed = true; break; } if (path.includes(to[0])) break; i = to[0]; s = to[1]; }
    if (closed) { path.forEach(q => seen.add(q)); if (P.length > 2) L.push(P); }
    else { /* 端まで来た。反対側へも伸ばして、U字（両端が同じ側に開いた形）なら輪として使う */
      let a = i0, t = 1, m = 0; const Q = []; while (m++ < 400) { const to = nx.get(id(a, t ? 0 : 1)); if (!to || path.includes(to[0])) break; a = to[0]; t = to[1] ? 1 : 0; path.push(a); const p = open[a]; Q.unshift(...(t ? p.slice(0, -1) : p.slice(1).reverse())); t = t ? 1 : 0; }
      path.forEach(q => seen.add(q)); const U = [...Q, ...P]; if (U.length < 6) return; const b = bbox(U), e0 = U[0], e1 = U[U.length - 1], W = b[2] - b[0], H = b[3] - b[1], g = Math.hypot(e0[0] - e1[0], e0[1] - e1[1]);
      const side = [[0, b[0]], [0, b[2]], [1, b[1]], [1, b[3]]].some(([k, v]) => Math.abs(e0[k] - v) <= 0.02 && Math.abs(e1[k] - v) <= 0.02 && g >= 0.55 * (k ? W : H)); if (side) { U.open = true; L.push(U); } } });
  return L.map(p => shapeOf(p)).filter(Boolean);
}
/* 輪の特徴：外枠 b・幅 w・高さ h・外枠に対する広さ fill・曲がりの数 cv（3〜50度の折れ） */
function shapeOf(P) {
  const b = bbox(P), w = b[2] - b[0], h = b[3] - b[1]; if (w < 0.015 || h < 0.015) return null; let cv = 0; const n = P.length;
  for (let i = 0; i < n; i++) { const a = P[(i + n - 1) % n], c = P[i], d = P[(i + 1) % n], u = [c[0] - a[0], c[1] - a[1]], v = [d[0] - c[0], d[1] - c[1]], x = Math.abs(Math.atan2(u[0] * v[1] - u[1] * v[0], u[0] * v[0] + u[1] * v[1])) * 57.3; if (x > 3 && x < 50) cv++; }
  /* まっすぐな辺：外枠の辺に重なる線の長さの割合（左・右・下・上） */
  const flat = [0, 0, 0, 0]; for (let i = 0; i < n; i++) { const a = P[i], c = P[(i + 1) % n]; [[0, b[0], h], [0, b[2], h], [1, b[1], w], [1, b[3], w]].forEach(([k, v, len], q) => { if (Math.abs(a[k] - v) <= 0.006 && Math.abs(c[k] - v) <= 0.006) flat[q] += Math.abs(a[1 - k] - c[1 - k]) / len; }); }
  return { b, w, h, S: Math.min(w, h), L: Math.max(w, h), fill: areaOf(P) / (w * h), cv, flat, x: (b[0] + b[2]) / 2, y: (b[1] + b[3]) / 2, open: !!P.open, ...(P.open ? { end: [(P[0][0] + P[n - 1][0]) / 2, (P[0][1] + P[n - 1][1]) / 2] } : {}) };   // end：U字の開いた側の真ん中
}
const inside = (a, b, t = 0.006) => a.b[0] >= b.b[0] - t && a.b[1] >= b.b[1] - t && a.b[2] <= b.b[2] + t && a.b[3] <= b.b[3] + t;
const join = (a, b) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])];
const same = (a, b) => a.every((v, i) => Math.abs(v - b[i]) <= 0.01);

/* 近くの物だけを見るための升目（1m） */
function grid(L) { const G = new Map(); L.forEach(o => { for (let x = Math.floor(o.b[0]); x <= Math.floor(o.b[2]); x++) for (let y = Math.floor(o.b[1]); y <= Math.floor(o.b[3]); y++) { const k = x + ':' + y; if (!G.has(k)) G.set(k, []); G.get(k).push(o); } });
  return (b, m = 0.3) => { const s = new Set(); for (let x = Math.floor(b[0] - m); x <= Math.floor(b[2] + m); x++) for (let y = Math.floor(b[1] - m); y <= Math.floor(b[3] + m); y++) (G.get(x + ':' + y) || []).forEach(o => s.add(o)); return [...s]; }; }

/* 線を小さい升目に入れて、近くの線だけを見る */
function segGrid(items, c, max) {
  const S = []; for (const it of items) { const p = it.p; for (let i = 1; i < p.length; i++) { const a = p[i - 1], b = p[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l > 0.0005) S.push([a[0], a[1], b[0], b[1], l]); } }
  const far = S.filter(s => s[4] > max); const G = new Map(), put = (k, s) => { let g = G.get(k); if (!g) G.set(k, g = []); g.push(s); };
  S.forEach(s => { if (s[4] > max) return; const x0 = Math.floor(Math.min(s[0], s[2]) / c), x1 = Math.floor(Math.max(s[0], s[2]) / c), y0 = Math.floor(Math.min(s[1], s[3]) / c), y1 = Math.floor(Math.max(s[1], s[3]) / c); for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) if (x === x0 || x === x1 || y === y0 || y === y1 || (x1 - x0 < 3 && y1 - y0 < 3)) put(x * 100003 + y, s); });
  return { S, box: (x0, y0, x1, y1) => { const o = new Set(); for (let x = Math.floor(x0 / c); x <= Math.floor(x1 / c); x++) for (let y = Math.floor(y0 / c); y <= Math.floor(y1 / c); y++) (G.get(x * 100003 + y) || []).forEach(s => o.add(s)); for (const s of far) if (Math.max(s[0], s[2]) >= x0 && Math.min(s[0], s[2]) <= x1 && Math.max(s[1], s[3]) >= y0 && Math.min(s[1], s[3]) <= y1) o.add(s); return [...o]; } };
}
/* 便座の丸い先：線の切れ目を気にせずに見る（実物の図面・PDF は、だ円が細かい線に切れていて、輪にならない）。
 * 先端から 4・8・12・20cm 下がった所の左右の幅が、両側で同じ・先ほど狭い物。戻り：{ q 先端, d（先の向き 0右 1左 2上 3下）, w（各所の幅の半分） } */
export function nosesOf(items, sc = 1) {
  const Q = segGrid(items, 0.2 * sc, 3 * sc), V = new Map(), K = (x, y) => Math.round(x / TOL) * 1000003 + Math.round(y / TOL);
  Q.S.forEach(s => { if (s[4] > 0.35 * sc) return; [[s[0], s[1], s[2], s[3]], [s[2], s[3], s[0], s[1]]].forEach(e => { const k = K(e[0], e[1]); let v = V.get(k); if (!v) V.set(k, v = { q: [e[0], e[1]], m: [] }); if (v.m.length < 12) v.m.push([e[2] - e[0], e[3] - e[1]]); }); });
  const near = v => { const x = Math.round(v[0] / TOL), y = Math.round(v[1] / TOL), o = []; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const e = V.get((x + i) * 1000003 + y + j); if (e && Math.hypot(e.q[0] - v[0], e.q[1] - v[1]) <= TOL) o.push(...e.m); } return o; };
  const C = [], add = (q, d) => { C.push({ q, d }); };
  const falls = (m, d, side) => { const u = d < 2 ? 0 : 1, g = d % 2 ? -1 : 1; return m.some(e => { const a = e[1 - u] * side, h = -e[u] * g; return a > 0.0008 && h >= -0.0002 && h <= a * 1.1; }); };
  for (const v of V.values()) { if (v.m.length < 1) continue; const m = near(v.q); for (let d = 0; d < 4; d++) if (falls(m, d, 1) && falls(m, d, -1)) add(v.q, d); }
  Q.S.forEach(s => { if (s[4] < 0.012 * sc || s[4] > 0.14 * sc) return; for (const u of [0, 1]) { if (Math.abs(s[u] - s[u + 2]) > 0.002) continue; const lo = s[1 - u] < s[3 - u] ? [s[0], s[1]] : [s[2], s[3]], hi = lo[0] === s[0] && lo[1] === s[1] ? [s[2], s[3]] : [s[0], s[1]]; for (const g of [0, 1]) { const d = (u ? 2 : 0) + g; if (falls(near(lo), d, -1) && falls(near(hi), d, 1)) add([(s[0] + s[2]) / 2, (s[1] + s[3]) / 2], d); } } });
  const out = [];
  for (const { q, d } of C) { const u = d < 2 ? 0 : 1, v = 1 - u, g = d % 2 ? -1 : 1, R = 0.27 * sc, far = q[u] - g * 0.22 * sc, W = u ? Q.box(q[0] - R, Math.min(q[1], far), q[0] + R, Math.max(q[1], far)) : Q.box(Math.min(q[0], far), q[1] - R, Math.max(q[0], far), q[1] + R);
    const cut = h => { const at = q[u] - g * h * sc, X = []; for (const s of W) { const a = s[u], b = s[u + 2]; if (a === b || (a - at) * (b - at) > 0) continue; X.push((s[v] + (s[v + 2] - s[v]) * (at - a) / (b - a) - q[v]) / sc); } return X; };
    let prev = 0, ok = true, off = 0; const w = []; for (const [h, lo, up] of [[0.04, 0.05, 0.16], [0.08, 0.08, 0.2], [0.12, 0.1, 0.23], [0.2, 0.14, 0.25]]) { const X = cut(h); let best = 0, e = 0; for (const a of X) { if (a < Math.max(lo, prev - 0.008) || a > Math.min(up, prev ? prev + 0.065 : up) || a <= best) continue; for (const b of X) if (Math.abs(a + b) <= 0.012) { best = a; e = Math.abs(a + b); break; } } if (!best) { ok = false; break; } w.push(best); prev = best; off += e; }
    if (ok && w[0] <= 0.8 * w[3] && w[3] >= 0.145) { const o = { q, d, u, v, g, w, off }, k = out.findIndex(p => p.d === d && Math.hypot(p.q[0] - q[0], p.q[1] - q[1]) < 0.03 * sc); if (k < 0) out.push(o); else if (off < out[k].off) out[k] = o; } }
  return Object.assign(out, { Q });
}
/* 便座の丸い先の後ろに、タンク（便座と幅がそろった、軸に直角な線が2本）があり、そのすぐ後ろが壁（長い線）の便器。
 * いす・丸テーブルとの違い：便座の幅（29〜43cm）・先からタンクまで左右の線がほぼ途切れずに続く・タンクの後ろには続かない・背中が壁 */
export function toiletsOf(items, sc = 1, dbg = null) {   // dbg に配列を渡すと、便器にしなかった理由が入る（調べる時だけ使う）
  const N = nosesOf(items, sc), Q = N.Q, out = [];
  for (const n of N) { const { q, u, v, g } = n, w = n.w[3]; if (w > 0.215) { dbg && dbg.push([q, '幅']); continue; } const r = 0.35 * sc, e0 = q[u], e1 = q[u] - g * 1.05 * sc, W = u ? Q.box(q[0] - r, Math.min(e0, e1), q[0] + r, Math.max(e0, e1)) : Q.box(Math.min(e0, e1), q[1] - r, Math.max(e0, e1), q[1] + r);
    /* 軸に直角な線を、深さごとに集めて、真ん中から左右へどこまで続くかを見る */
    const M = new Map(); for (const s of W) { if (Math.abs(s[u] - s[u + 2]) > 0.004 * sc) continue; const h = (q[u] - (s[u] + s[u + 2]) / 2) * g / sc; if (h < 0.3 || h > 1.05) continue; const k = Math.round(h / 0.008); if (!M.has(k)) M.set(k, []); M.get(k).push([(Math.min(s[v], s[v + 2]) - q[v]) / sc, (Math.max(s[v], s[v + 2]) - q[v]) / sc, h]); }
    const X = []; for (const [k, a] of M) { const G = [...a, ...(M.get(k + 1) || [])].sort((p, c) => p[0] - c[0]); let lo = null, hi = null; for (const p of G) { if (lo == null || p[0] > hi + 0.02) { if (lo != null && lo < -0.08 && hi > 0.08) break; lo = p[0]; hi = p[1]; } else hi = Math.max(hi, p[1]); } if (lo < -0.08 && hi > 0.08) X.push({ h: a[0][2], lo: -lo, hi, even: Math.abs(lo + hi) <= 0.03 && hi <= 0.32 }); }
    X.sort((a, b) => a.h - b.h); const walls = X.filter(x => !x.even && Math.max(x.lo, x.hi) > 0.32 && Math.min(x.lo, x.hi) > 0.15); if (!walls.length) { dbg && dbg.push([q, '壁無し', X.map(x => x.h.toFixed(2) + ':' + x.lo.toFixed(2) + '/' + x.hi.toFixed(2)).join(' ')]); continue; }
    /* 左右の線：深さ h で、真ん中から同じだけ離れた線の組のうち、いちばん外の物 */
    const pairs = h => { const at = q[u] - g * h * sc, P = []; for (const s of W) { const a = s[u], b = s[u + 2]; if (a === b || (a - at) * (b - at) > 0) continue; P.push((s[v] + (s[v + 2] - s[v]) * (at - a) / (b - a) - q[v]) / sc); } return P.filter(a => a > 0.02 && P.some(c => Math.abs(a + c) <= 0.012)).sort((a, b) => b - a); };
    const side = h => { const at = q[u] - g * h * sc, P = []; for (const s of W) { const a = s[u], b = s[u + 2]; if (a === b || (a - at) * (b - at) > 0) continue; P.push((s[v] + (s[v + 2] - s[v]) * (at - a) / (b - a) - q[v]) / sc); } let o = 0; for (const a of P) if (a > o && a <= 0.32 && P.some(c => Math.abs(a + c) <= 0.025)) o = a; return o; };
    let best = null; for (const f of X) { if (!f.even || f.hi < 0.5 * w || f.hi > 1.75 * w) continue; for (const b of X) { const t = b.h - f.h; if (t < 0.05 || t > 0.32 || b.h < 0.52 || b.h > 0.86) continue; if (b.even ? b.hi < 0.45 * w : !(b.lo > 0.28 && b.hi > 0.28)) continue;
      const wall = walls.find(x => x.h >= b.h - 0.012 && x.h <= b.h + 0.16); if (!wall) continue; let gap = 0; for (let h = 0.22; h < f.h - 0.01; h += 0.02) if (side(h) < 0.72 * w) gap += 0.02; if (gap > 0.1) continue; const mid = side((f.h + b.h) / 2); if (mid < 0.45 * w || mid > 1.75 * w) continue; if (side(b.h - 0.02) < 0.4 * w) continue;
      if (b.even && b.h + 0.05 < wall.h && side(b.h + 0.04) >= 0.45 * w) continue; const c = { f, b, wall, wide: Math.max(f.hi, w, mid) }; if (!best || (b.even && !best.b.even) || (b.even === best.b.even && (b.even ? b.h > best.b.h : b.h < best.b.h))) best = c; } }
    /* タンクの線が無い、一体の便器：先から壁ぎわまで同じ幅で続く 48〜75cm の形で、中に同じ向きの便座の丸い先がもう1つある（小便器は浅いので当たらない） */
    if (!best) { const nx = [0.2, 0.26].every(h => pairs(h).some(a => a >= 0.08 && a <= w - 0.025)) && !pairs(0.012).some(a => a <= w && a < pairs(0.012)[0] - 0.02); if (nx) for (const b of X) { if (!b.even || b.h < 0.47 || b.h > 0.76 || b.hi < 0.72 * w || b.hi > 1.25 * w) continue; const wall = walls.find(x => x.h >= b.h - 0.012 && x.h <= b.h + 0.1); if (!wall) continue; let ok = true; for (let h = 0.2; h < b.h - 0.02; h += 0.03) if (side(h) < 0.72 * w || side(h) > 1.35 * w) ok = false; if (ok) best = { b, wall, wide: Math.max(b.hi, w), one: 1 }; } }
    if (!best) { dbg && dbg.push([q, '組無し', X.map(x => x.h.toFixed(2) + ':' + x.lo.toFixed(2) + '/' + x.hi.toFixed(2)).join(' ')]); continue; } const L = best.b.h * sc, H = best.wide * sc, B = u ? [q[0] - H, g > 0 ? q[1] - L : q[1], q[0] + H, g > 0 ? q[1] : q[1] + L] : [g > 0 ? q[0] - L : q[0], q[1] - H, g > 0 ? q[0] : q[0] + L, q[1] + H];
    out.push({ t: 'toilet', b: B.map(x => Math.round(x * 1000) / 1000), how: 'form', form: best.one ? 'one' : 'tank', back: u ? (g > 0 ? 'S' : 'N') : (g > 0 ? 'W' : 'E'), nose: n, best }); }   // back：背中（壁側）の向き
  /* 便座の内側の線からも同じ便器が出るので、大きい方だけ残す */
  const lap = (a, b) => { const x = Math.min(a[2], b[2]) - Math.max(a[0], b[0]), y = Math.min(a[3], b[3]) - Math.max(a[1], b[1]); return x > 0 && y > 0 ? x * y / Math.min((a[2] - a[0]) * (a[3] - a[1]), (b[2] - b[0]) * (b[3] - b[1])) : 0; }, ar = b => (b[2] - b[0]) * (b[3] - b[1]);
  return out.sort((a, b) => ar(b.b) - ar(a.b)).filter((o, i, A) => !A.slice(0, i).some(p => lap(p.b, o.b) > 0.5));
}

/* 手洗い・洗面台・掃除流し・流し台・浴槽：閉じた四角（またはD形）の台の中に、鉢と、排水・水栓の丸がそろっている物。
 *   流し台：奥行 45〜80cm・長さ 1.1m 以上の台に、四角い槽とこんろの丸（12〜32cm）が2つ以上
 *   洗面台：長い台に同じ大きさの鉢が2つ以上並ぶ（台で1つ）・60cm 以上の台に鉢が1つ
 *   浴槽  ：幅 60〜100cm・長さ 1.05〜1.9m の四角の内側に、ふちが 2〜16cm の槽がもう1つあり、槽の中の端に排水の丸が1つだけ
 *   小便器：背中が平らで前が丸い、幅と奥行が同じくらいの物が、同じ壁ぎわに2つ以上並ぶ */
export function basinsOf(L, sc = 1, Q = null, dots = []) {
  const near = grid(L), out = [], dot = o => o.L <= 0.095 * sc && o.S >= 0.015 * sc && o.L / o.S <= 1.3, rect = o => o.fill >= 0.93, ar = o => o.w * o.h, D0 = [];
  for (const o of L) { if (o.S < 0.19 * sc || o.L > 3.8 * sc || o.fill < 0.6) continue; const I = near(o.b, 0.02).filter(q => q !== o && inside(q, o) && !same(q.b, o.b)), D = I.filter(dot), B = I.filter(q => !dot(q) && q.S >= 0.11 * sc && q.fill >= 0.6);
    if (!B.length) continue; const S = o.S / sc, M = o.L / sc, hz = o.w >= o.h, top = B.filter(q => !B.some(p => p !== q && inside(q, p) && ar(p) < 0.9 * ar(o)));
    if (rect(o) && S >= 0.45 && S <= 0.82 && M >= 1.1) { const V = top.filter(q => rect(q) && q.S >= 0.25 * sc && q.S <= 0.6 * sc && q.L <= 1.1 * sc && ar(q) < 0.5 * ar(o)), F = []; B.forEach(q => { if (q.cv >= 8 && q.S >= 0.11 * sc && q.L <= 0.32 * sc && q.L / q.S < 1.06 && !V.some(p => inside(q, p) && p.S < 0.45 * sc && p.L < 0.5 * sc && D.some(e => inside(e, p))) && !F.some(p => Math.hypot(p.x - q.x, p.y - q.y) < 0.05 * sc)) F.push(q); });
      const W = V.filter(q => !F.some(p => inside(p, q))); if (W.length >= 1 && F.length >= 2) { out.push({ t: 'kitchen', o }); continue; } }
    if (rect(o) && S >= 0.6 && S <= 1.0 && M >= 1.05 && M <= 1.9 && M / S >= 1.2) { const v = top.filter(q => { const m = [q.b[0] - o.b[0], q.b[1] - o.b[1], o.b[2] - q.b[2], o.b[3] - q.b[3]]; return m.every(x => x >= 0.015 * sc && x <= 0.2 * sc); }); const E = v.length && ar(v[0]) >= 0.5 * ar(o) ? D : []; if (v.length === 1 && top.length === 1 && E.length === 1) { const q = v[0], e = E[0], c = hz ? Math.abs(e.x - q.x) / (q.w / 2) : Math.abs(e.y - q.y) / (q.h / 2); if (c >= 0.5) { out.push({ t: 'bath', o }); continue; } } }
    if (!D.length) continue; const U = top.filter(q => ar(q) >= 0.06 * ar(o) && ar(q) <= 0.9 * ar(o) && q.S >= 0.13 * sc && D.some(e => Math.hypot(Math.max(q.b[0] - e.x, e.x - q.b[2], 0), Math.max(q.b[1] - e.y, e.y - q.b[3], 0)) <= 0.12 * sc)); if (!U.length) continue;
    if (rect(o) && U.length >= 2 && U.length === top.length && S >= 0.35 && S <= 0.8 && M >= 0.9 && U.every(q => Math.abs(q.w - U[0].w) <= 0.02 * sc && Math.abs(q.h - U[0].h) <= 0.02 * sc && Math.abs(hz ? q.y - U[0].y : q.x - U[0].x) <= 0.03 * sc)) { out.push({ t: S >= 0.5 && M <= 2.4 && U.every(rect) && U.reduce((n, q) => n + (hz ? q.w : q.h), 0) >= 0.7 * M * sc ? 'kitchen' : 'counter', o, bowls: U.length }); continue; }   // 鉢が台いっぱいに並ぶ物は、2槽の流し
    if (U.length !== 1 || top.length !== 1) continue; const q = U[0], share = ar(q) / ar(o);
    if (S <= 0.23 && M / S >= 1.75) continue;   // 便器のタンク（レバーの丸がある）
    if (S >= 0.55 && M / S <= 1.12 && share >= 0.62) continue;   // 洗濯機パン
    if (rect(o)) { if (M / S > 2.4 || share < 0.12) continue; if (S > 0.72 || M > 1.4) continue; const mid = D.some(e => Math.hypot(e.x - q.x, e.y - q.y) <= 0.06 * sc), rim = Math.min(q.b[0] - o.b[0], q.b[1] - o.b[1], o.b[2] - q.b[2], o.b[3] - q.b[3]) / sc;
      if (q.open) continue; const taps = D.filter(e => !inside(e, q)).length, t = rect(q) && S >= 0.4 && S <= 0.62 && M / S <= 1.25 && share >= 0.4 && share <= 0.86 && rim >= 0.03 && mid ? (taps >= 2 ? '' : 'slop') : M >= 0.6 ? 'counter' : 'sink'; if (t) out.push({ t, o }); continue; }   // 水栓の丸が2つ離れて並ぶ物は、オストメイト用の汚物流しなので出さない
    /* 背中が平らで前が丸い形 */
    if (o.cv < 6 || S > 0.5 || M > 0.62) continue; const f = o.flat, k = f.indexOf(Math.max(...f)); if (f[k] < 0.7) continue; const side = k < 2 ? 'EW'[k ? 0 : 1] : 'NS'[k === 3 ? 0 : 1], w = (k < 2 ? o.h : o.w) / sc, d = (k < 2 ? o.w : o.h) / sc;
    const at = e => (k < 2 ? Math.abs(e.x - o.b[k ? 2 : 0]) : Math.abs(e.y - o.b[k === 3 ? 3 : 1])) / sc / d;   // 背中からの深さ（0〜1）
    if (d / w <= 0.88 && D.some(e => at(e) <= 0.3)) out.push({ t: w >= 0.55 ? 'counter' : 'sink', o }); else if (d / w >= 0.88 && w >= 0.24 && w <= 0.46) D0.push({ o, side, w, d }); }
  D0.forEach(a => { const v = a.side === 'E' || a.side === 'W', p = a.o, row = D0.some(c => { if (c === a || c.side !== a.side || Math.abs(c.w - a.w) > 0.02 || Math.abs(c.d - a.d) > 0.02) return false; const q = c.o, off = v ? Math.abs(p.x - q.x) : Math.abs(p.y - q.y), g = v ? Math.abs(p.y - q.y) : Math.abs(p.x - q.x); return off <= 0.03 * sc && g >= 0.55 * sc && g <= 1.3 * sc; }); if (row) out.push({ t: 'urinal', o: p }); });
  /* 四角い小便器：背中より奥行が長い小さい四角が、同じ壁ぎわに2つ以上並ぶ（手洗いは横に長い） */
  out.forEach(x => { const p = x.o; if (x.t !== 'sink' || p.L > 0.46 * sc || p.S < 0.24 * sc) return; if (out.some(y => { const q = y.o; if (y === x || (y.t !== 'sink' && y.t !== 'urinal') || Math.abs(q.w - p.w) > 0.01 * sc || Math.abs(q.h - p.h) > 0.01 * sc) return false; const dx = Math.abs(p.x - q.x), dy = Math.abs(p.y - q.y); return dy <= 0.02 * sc ? p.h > p.w * 1.05 && dx >= 0.55 * sc && dx <= 1.2 * sc : dx <= 0.02 * sc && p.w > p.h * 1.05 && dy >= 0.55 * sc && dy <= 1.2 * sc; })) x.t = 'urinal'; });
  /* 蛇口の口（細長いU字。幅 1.2〜3.5cm・長さ 7〜22cm。開いた側が蛇口の本体につながる）が、四角い鉢の1つの辺の真ん中から中へ向いている物は、手洗い（排水の丸を描いていない図面・PDF） */
  const S0 = L.filter(o => o.S >= 0.012 * sc && o.S <= 0.035 * sc && o.L >= 0.07 * sc && o.L <= 0.22 * sc && o.L / o.S >= 3.5 && o.cv >= 3 && o.open);   // 両端が丸い細長い穴（椅子の座面の持ち手）は使わない
  S0.forEach(p => { const v = p.h > p.w, C = near(p.b, 0.02).filter(o => o.fill >= 0.93 && o.S >= 0.2 * sc && o.S <= 0.62 * sc && o.L <= 0.85 * sc && !o.open).filter(o => { const lo = v ? o.b[0] : o.b[1], len = v ? o.w : o.h, c = v ? p.x : p.y, a0 = v ? o.b[1] : o.b[0], a1 = v ? o.b[3] : o.b[2], q0 = v ? p.b[1] : p.b[0], q1 = v ? p.b[3] : p.b[2];
      if (Math.abs(c - lo - len / 2) > 0.12 * len || q1 < a0 || q0 > a1) return false; const e = p.end[v ? 1 : 0], lowSide = e - (q0 + q1) / 2 < 0; return Math.abs(e - (q0 + q1) / 2) > 0.3 * (q1 - q0) && (lowSide ? e - a0 : a1 - e) <= 0.2 * sc && (lowSide ? a1 - q1 : q0 - a0) >= 0.1 * sc; }).sort((a, b) => ar(a) - ar(b))[0];
    if (C && !out.some(x => inside(C, x.o, 0.02 * sc) || inside(x.o, C, 0.02 * sc))) out.push({ t: 'sink', o: C, tap: 1 }); else if (!C && Q) { const o = sidesOf(p, Q, sc); if (o && !out.some(x => inside(o, x.o, 0.02 * sc) || inside(x.o, o, 0.02 * sc))) out.push({ t: 'sink', o, tap: 1 }); } });
  if (Q) roundsOf([...L, ...dots], Q, sc).forEach(o => { if (!out.some(x => inside(o, x.o, 0.02 * sc) || inside(x.o, o, 0.02 * sc))) out.push({ t: 'sink', o, mini: 1 }); });
  /* 同じ物が二重の線で出た時・台の中の鉢が別に出た時は、大きい方だけ */
  out.sort((a, b) => ar(b.o) - ar(a.o)); const kept = out.filter((x, i) => !out.slice(0, i).some(y => inside(x.o, y.o, 0.02 * sc)));
  return kept.map(x => ({ t: x.t, b: x.o.b.map(v => Math.round(v * 1000) / 1000), how: 'form', form: 'basin', ...(x.bowls ? { bowls: x.bowls } : {}), ...(x.mini ? { mini: 1 } : {}) }));
}

/* 細かく切れた小さい丸（直径 2〜9cm。塗りつぶしの線と交わって輪にならない物）：弧ごとに中心と半径を出し、同じ中心・同じ半径の弧が、ひと回りの8割以上ある物 */
function brokenDots(items, sc) {
  const G = new Map(), out = [], step = 0.003 * sc;
  for (const { p } of items) { const n = p.length; if (n < 4 || n > 40) continue; const a = p[0], b = p[n >> 1], c = p[n - 1]; if (Math.hypot(a[0] - c[0], a[1] - c[1]) > 0.09 * sc || Math.hypot(a[0] - b[0], a[1] - b[1]) > 0.09 * sc) continue;
    const bx = b[0] - a[0], by = b[1] - a[1], cx = c[0] - a[0], cy = c[1] - a[1], D = 2 * (bx * cy - by * cx); if (Math.abs(D) < 1e-7 * sc * sc) continue;
    const u = (cy * (bx * bx + by * by) - by * (cx * cx + cy * cy)) / D, v = (bx * (cx * cx + cy * cy) - cx * (bx * bx + by * by)) / D, R = Math.hypot(u, v); if (R < 0.01 * sc || R > 0.045 * sc) continue; const x = a[0] + u, y = a[1] + v; if (p.some(q => Math.abs(Math.hypot(q[0] - x, q[1] - y) - R) > 0.001 * sc)) continue;
    let t = 0; for (let i = 1; i < n; i++) t += 2 * Math.asin(Math.min(1, Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]) / 2 / R));
    let g = null; for (let i = -1; i <= 1 && !g; i++) for (let j = -1; j <= 1 && !g; j++) g = (G.get((Math.round(x / step) + i) + ':' + (Math.round(y / step) + j)) || []).find(q => Math.abs(q.R - R) <= 0.002 * sc) || null;
    if (g) { g.t += t; g.n++; } else { const k = Math.round(x / step) + ':' + Math.round(y / step); if (!G.has(k)) G.set(k, []); G.get(k).push({ x, y, R, t, n: 1 }); } }
  G.forEach(a => a.forEach(g => { if (g.n >= 2 && g.t >= 1.6 * Math.PI) out.push({ x: g.x, y: g.y, L: 2 * g.R, S: 2 * g.R, cv: 12, b: [g.x - g.R, g.y - g.R, g.x + g.R, g.y + g.R] }); }));
  return out;
}
/* 丸い鉢の小さい流し（ミニバーなど）：排水の丸（直径 2〜9cm）を中心に、直径 18〜50cm の丸がひと回りあり、鉢の外から排水の近くまで、蛇口の口の平行な線（2本以上・間が 4cm まで）が伸びている物。
 * 丸は、塗りつぶしの線で細かく切れて輪にならない事があるので、中心からの距離がそろった線の、角度の合計で見る。照明・床の排水・いす・柱は、外から中へ伸びる口が無い */
function roundsOf(L, Q, sc) {
  const out = [], seen = [];
  for (const d of L) { if (d.L < 0.02 * sc || d.L > 0.09 * sc || d.L / d.S > 1.1 || d.cv < 6 || seen.some(q => Math.hypot(q[0] - d.x, q[1] - d.y) < 0.01 * sc)) continue; seen.push([d.x, d.y]);
    const g = 0.45 * sc, S = Q.box(d.x - g, d.y - g, d.x + g, d.y + g), R = new Map(), far = [];
    for (const s of S) { const ax = s[0] - d.x, ay = s[1] - d.y, bx = s[2] - d.x, by = s[3] - d.y, a = Math.hypot(ax, ay), b = Math.hypot(bx, by);
      if (Math.abs(a - b) <= 0.002 * sc && a >= 0.09 * sc && a <= 0.25 * sc) { const t = Math.abs(Math.atan2(ax * by - ay * bx, ax * bx + ay * by)); if (t < 0.8) { const k = Math.round(a / (0.004 * sc)), i0 = Math.round(Math.atan2(ay + by, ax + bx) * 18 / Math.PI), n = Math.ceil(t * 9 / Math.PI); if (!R.has(k)) R.set(k, new Set()); for (let i = -n; i <= n; i++) R.get(k).add((i0 + i + 72) % 36); } }
      else if (Math.min(a, b) <= 0.045 * sc && Math.max(a, b) >= 0.1 * sc && s[4] <= 0.42 * sc) far.push([a > b ? ax : bx, a > b ? ay : by, a > b ? ax - bx : bx - ax, a > b ? ay - by : by - ay, s[4], Math.max(a, b)]); }
    const k = [...R.keys()].filter(k => new Set([...R.get(k), ...(R.get(k + 1) || [])]).size >= 32).sort((a, b) => b - a)[0]; if (!k) continue; const r = k * 0.004 * sc, rod = far.filter(q => q[5] >= r + 0.02 * sc);
    if (!rod.some((p, i) => rod.some((q, j) => { if (j <= i) return false; const c = (p[2] * q[2] + p[3] * q[3]) / (p[4] * q[4]), w = Math.abs(p[2] * (q[1] - p[1]) - p[3] * (q[0] - p[0])) / p[4]; return c > 0.995 && w >= 0.006 * sc && w <= 0.04 * sc; }))) continue;
    out.push({ b: [d.x - r, d.y - r, d.x + r, d.y + r], w: 2 * r, h: 2 * r, x: d.x, y: d.y }); }
  return out;
}
/* 手前のふちが描いていない鉢（輪にならない）：蛇口の口の先の所で、左右に同じ距離（8〜30cm）・同じ長さ・同じ端のふちの線がある物。一番外の組を鉢の大きさにする */
function sidesOf(p, Q, sc) {
  const v = p.h > p.w, u = v ? 0 : 1, w = 1 - u, ax = v ? p.x : p.y, e = p.end[w], tip = p.b[w] + p.b[w + 2] - e, g = 0.31 * sc, W = v ? Q.box(ax - g, tip - 0.6 * sc, ax + g, tip + 0.6 * sc) : Q.box(tip - 0.6 * sc, ax - g, tip + 0.6 * sc, ax + g), M = new Map();
  for (const s of W) { if (Math.abs(s[u] - s[u + 2]) > 0.003 * sc || s[4] > 0.9 * sc) continue; const d = s[u] - ax; if (Math.abs(d) < 0.08 * sc || Math.abs(d) > 0.3 * sc) continue; const k = Math.round(d / (0.004 * sc)); if (!M.has(k)) M.set(k, []); M.get(k).push([Math.min(s[w], s[w + 2]), Math.max(s[w], s[w + 2])]); }
  /* 同じ所に続く線をつなぎ、蛇口の先を通る1本にする */
  const run = a => { a.sort((x, y) => x[0] - y[0]); let c = null; for (const q of a) { if (c && q[0] <= c[1] + 0.015 * sc) c[1] = Math.max(c[1], q[1]); else { if (c && c[0] <= tip && c[1] >= tip) return c; c = q.slice(); } } return c && c[0] <= tip && c[1] >= tip ? c : null; };
  let best = null; for (const [k, a] of M) { if (k < 0) continue; const x = run(a), y = [-k, -k - 1, -k + 1].map(j => M.get(j)).filter(Boolean).map(run).find(Boolean); if (!x || !y || Math.abs(x[0] - y[0]) > 0.01 * sc || Math.abs(x[1] - y[1]) > 0.01 * sc) continue; const l = x[1] - x[0]; if (l < 0.24 * sc || l > 0.65 * sc) continue; if (!best || k > best.k) best = { k, x }; }
  if (!best) return null; const d = best.k * 0.004 * sc, q = v ? [ax - d, best.x[0], ax + d, best.x[1]] : [best.x[0], ax - d, best.x[1], ax + d]; return { b: q, w: q[2] - q[0], h: q[3] - q[1], x: (q[0] + q[2]) / 2, y: (q[1] + q[3]) / 2 };
}
/* 器具の形の証拠が1つも無い物の番号。証拠：便器の形・便座や小便器の丸い先・台と鉢・鉢と排水や水栓の丸・浴槽の二重のふち。
 * レイヤーのある図面では使わない（証拠が描いていない本物の器具もあり、そこはレイヤーの名前で分かるため） */
function bareOf(I, LL, T, B, F, sc) {
  const ar = b => (b[2] - b[0]) * (b[3] - b[1]), lap = (a, b) => { const x = Math.min(a[2], b[2]) - Math.max(a[0], b[0]), y = Math.min(a[3], b[3]) - Math.max(a[1], b[1]); return x > 0 && y > 0 ? x * y : 0; }, over = (a, b) => lap(a, b) > 0.4 * Math.min(ar(a), ar(b));
  const N = nosesOf(I, sc), dot = o => o.L <= 0.095 * sc && o.S >= 0.015 * sc && o.L / o.S <= 1.35, D = LL.filter(dot), V = LL.filter(o => !dot(o) && o.S >= 0.13 * sc && o.L <= 1.1 * sc && o.fill >= 0.6 && !B.some(c => c.mini && inside(o, c, 0.01 * sc))), out = [];
  /* 二重の形：箱のだいたいを占める形の中に、同じ中心でひと回り小さい形（便座と鉢・四角い小便器・手洗いのふち。八角形・斜めの向き・子ども用の小さい便器も入る）。
   * キッチン・流し台は、四角い鉢と、同じ大きさの輪が2つ以上（こんろ） */
  const W = LL.filter(o => !dot(o) && o.S >= 0.12 * sc && o.L <= 1.1 * sc);
  const ringed = (b, t) => { const m = 0.03 * sc, G = W.filter(o => o.b[0] >= b[0] - m && o.b[1] >= b[1] - m && o.b[2] <= b[2] + m && o.b[3] <= b[3] + m);
    if (t === 'kitchen') { const K = LL.filter(o => o.S >= 0.12 * sc && o.L <= 0.36 * sc && o.L / o.S <= 1.6 && inside(o, { b })); return G.some(o => o.S >= 0.3 * sc && o.L <= 0.95 * sc && o.w * o.h < 0.5 * ar(b) && K.filter(k => !inside(k, o) && K.some(q => q !== k && !inside(q, o) && Math.abs(q.w - k.w) <= 0.01 * sc && Math.abs(q.h - k.h) <= 0.01 * sc && Math.hypot(q.x - k.x, q.y - k.y) >= 0.9 * k.S)).length >= 2); }
    return G.some(o => o.L <= 0.8 * sc && o.w * o.h >= (t === 'toilet' ? 0.2 : 0.3) * ar(b) && G.some(i => i !== o && inside(i, o, 0.02 * sc) && i.w <= 0.93 * o.w && i.h <= 0.93 * o.h && i.w >= 0.4 * o.w && i.h >= 0.4 * o.h && Math.abs(i.x - o.x) <= 0.15 * o.w && Math.abs(i.y - o.y) <= 0.15 * o.h)); };
  /* 図面ごと・棟ごと斜めに描いた所（まわり 1.5m の 80cm 以上の線の、長さで6割以上が斜め）：ここの決まりは縦横の向きの形しか見られないので、「形が無い」とは言わない（縦横の部屋に斜めに置いた椅子は、これに当たらない） */
  const slant = b => { const g = 1.5 * sc; let a = 0, all = 0; for (const s of N.Q.box(b[0] - g, b[1] - g, b[2] + g, b[3] + g)) { if (s[4] < 0.8 * sc) continue; all += s[4]; if (Math.min(Math.abs(s[0] - s[2]), Math.abs(s[1] - s[3])) / s[4] > 0.17) a += s[4]; } return all > 0 && a >= 0.6 * all; };
  for (const x of F) { if (x.how || x.t === 'unknown') continue; const b = x.b, t = x.t, wc = t === 'toilet' || t === 'urinal';
    /* 台・鉢の形は、箱のだいたいを占めているか、箱と同じ形の台が描いてある時だけ（壁や扉ごと囲んだ大きい箱の中に、手洗いが1つある物は、手洗いの方を使う）。小さい丸い流しの付いたミニバーの台は洗面台ではないので、流しの方を使う */
    const own = c => over(c.b, b) && (ar(c.b) >= 0.35 * ar(b) || !c.mini && LL.some(o => o.fill >= 0.9 && o.b.every((v, i) => Math.abs(v - b[i]) <= 0.03 * sc)));
    if (t === 'toilet' ? T.some(c => over(c.b, b)) : t === 'urinal' ? T.some(c => over(c.b, b)) || B.some(own) : B.some(c => c.t !== 'urinal' && own(c))) continue;
    if (slant(b)) continue;
    if (t === 'bath') { if (!tubRim(N.Q, b, sc)) out.push(x.i); continue; }
    /* 箱のどれかの辺ぎわに先があり、箱の外へ向いた丸い先（便座・小便器・D形の手洗い） */
    if ((wc || t === 'sink') && N.some(n => { const q = n.q, e = 0.05 * sc; if (q[0] < b[0] - e || q[0] > b[2] + e || q[1] < b[1] - e || q[1] > b[3] + e) return false; return Math.abs([b[2] - q[0], q[0] - b[0], b[3] - q[1], q[1] - b[1]][n.d]) <= 0.08 * sc; })) continue;
    const m = 0.03 * sc, inb = o => o.b[0] >= b[0] - m && o.b[1] >= b[1] - m && o.b[2] <= b[2] + m && o.b[3] <= b[3] + m, d = D.filter(inb);
    if (d.length && V.some(o => inb(o) && o.w * o.h < 0.92 * ar(b) && d.some(q => Math.max(o.b[0] - q.x, q.x - o.b[2], 0) <= 0.12 * sc && Math.max(o.b[1] - q.y, q.y - o.b[3], 0) <= 0.12 * sc))) continue;
    /* 同じ所に手洗い（蛇口・排水のある鉢）の形があって便座の形が無い物は、手洗いの方を使う */
    if (!(wc && B.some(c => c.t !== 'urinal' && own(c))) && ringed(b, t)) continue;
    out.push(x.i); }
  return out;
}
/* 浴槽のふち：箱の4つの辺の近く（内外 22cm）に、辺と平行な長い線が二重に（1.5cm 以上離れて）あり、中がほとんど空いている（中の線の合計が、辺の合計の半分まで） */
export function tubRim(Q, b, sc = 1) {
  const w = b[2] - b[0], h = b[3] - b[1], g = 0.22 * sc; if (Math.min(w, h) < 0.45 * sc || Math.max(w, h) > 2.2 * sc) return false;
  const W = Q.box(b[0] - g, b[1] - g, b[2] + g, b[3] + g), sides = [[0, b[0]], [0, b[2]], [1, b[1]], [1, b[3]]].map(([u, at]) => { const v = 1 - u, lo = b[v], len = b[v + 2] - lo, M = new Map();
    for (const s of W) { if (Math.abs(s[u] - s[u + 2]) > 0.004 * sc) continue; const k = Math.round((s[u] - at) / (0.005 * sc)); if (Math.abs(k) > 44) continue; const p = Math.max(Math.min(s[v], s[v + 2]), lo), q = Math.min(Math.max(s[v], s[v + 2]), lo + len); if (q > p) { if (!M.has(k)) M.set(k, []); M.get(k).push([p, q]); } }
    const O = []; for (const [k, a] of M) { a.sort((p, q) => p[0] - q[0]); let sum = 0, e = lo; for (const [p, q] of a) { if (q > e) { sum += q - Math.max(p, e); e = q; } } if (sum >= 0.6 * len) O.push(k); } O.sort((p, q) => p - q); return O.filter((k, i) => !i || k - O[i - 1] >= 3).length; });
  const m = 0.24 * Math.min(w, h), I = Q.box(b[0] + m, b[1] + m, b[2] - m, b[3] - m); let sum = 0; for (const s of I) { const x = (s[0] + s[2]) / 2, y = (s[1] + s[3]) / 2; if (x > b[0] + m && x < b[2] - m && y > b[1] + m && y < b[3] - m) sum += s[4]; }
  return sides.filter(n => n >= 2).length >= 3 && Math.min(...sides) >= 1 && sum <= (w + h);
}
/* 図面に足す・直す器具を決める。
 * items：図面の全部の線（[{ p:[[x,y],…] }]・m）。fixtures：今ある器具（画面に出る種類 t・箱 b）。skip：表題欄・表の箱
 * strict：レイヤーの無い図面（PDF）。線の形で決めていない器具（how が無い物）に、その器具の形が1つも見つからない時は bare に番号を入れる（人の絵・机・収納・壁の角など）
 * 戻り：{ bare:[i…], add:[{ t, b, how, form, back? }], fix:[{ i, t, b, back? }] }（fix：形がはっきり違う種類になっている物の直し。t が 'other' の物は、流し台・浴槽の中の鉢を別に数えていた物なので、呼び出す側で1つにまとめる） */
export function findByForm({ items = [], fixtures = [], scale = 1, skip = [], strict = false } = {}) {
  const sc = Number(scale) > 0 ? Number(scale) : 1, I = items.filter(e => e && e.p && e.p.length > 1 && !e.dash), add = [], fix = [];
  const box = b => [Math.min(b[0], b[2]), Math.min(b[1], b[3]), Math.max(b[0], b[2]), Math.max(b[1], b[3])], area = b => (b[2] - b[0]) * (b[3] - b[1]), cross = (a, b) => { const x = Math.min(a[2], b[2]) - Math.max(a[0], b[0]), y = Math.min(a[3], b[3]) - Math.max(a[1], b[1]); return x > 0 && y > 0 ? x * y : 0; };
  const has = (a, x, y) => x > a[0] && x < a[2] && y > a[1] && y < a[3], F = fixtures.map((x, i) => ({ i, t: x && x.t, b: x && x.b ? box(x.b) : null, how: x && x.how })).filter(x => x.b && x.t !== 'other');
  const T = toiletsOf(I, sc), LL = loopsOf(I, 2.4 * sc), B = basinsOf(LL, sc, segGrid(I, 0.2 * sc, 3 * sc), brokenDots(I, sc));
  /* 今は別の決まりで「器具ではない」になっている物（raw＝元の種類）も見る。近くに器具が増えると、その決まりが解けて戻ってくることがある */
  const bare = strict ? bareOf(I, LL, T, B, [...F, ...fixtures.map((x, i) => ({ i, t: x && x.raw, b: x && x.b ? box(x.b) : null, how: x && x.how })).filter(x => x.b && x.t && x.t !== 'other' && fixtures[x.i].t === 'other')], sc) : [], none = new Set(bare); F.forEach(x => { if (none.has(x.i)) x.t = 'other'; });
  const turn = (x, c) => { fix.push({ i: x.i, t: c.t, b: c.b, ...(c.back ? { back: c.back } : {}) }); x.t = c.t; x.b = c.b; };
  /* 「器具ではない」と外していた物が同じ所にあれば、2つ重ねずにそれを直す（まわりに器具が増えると、外す決まりが解けて、同じ所に2つ出ることがある） */
  const O = fixtures.map((x, i) => ({ i, t: 'other', b: x && x.b && (x.t === 'other' || none.has(i)) ? box(x.b) : null })).filter(x => x.b);
  const put = c => { if (add.some(a => cross(a.b, c.b) > 0.15 * Math.min(area(a.b), area(c.b)))) return; const o = O.find(x => x.t === 'other' && cross(x.b, c.b) >= 0.6 * Math.max(area(x.b), area(c.b))); if (o) { turn(o, c); F.push(o); } else add.push({ t: c.t, b: c.b, how: 'form', form: c.form, ...(c.back ? { back: c.back } : {}) }); };
  const drop = x => { fix.push({ i: x.i, t: 'other', b: x.b }); x.t = 'other'; };
  for (const c of [...T, ...B]) { const b = c.b, cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2, me = area(b); if (skip.some(r => has(box(r), cx, cy))) continue;
    const hit = F.filter(x => x.t !== 'other' && cross(x.b, b) > 0.15 * Math.min(area(x.b), me)); if (!hit.length) { put(c); continue; }
    /* 便器の形がはっきりしているのに、手すり・仕切りごと洗面台・浴槽・手洗いと数えている物（便器が箱の中にすっぽり入る） */
    if (c.t === 'toilet') { if (hit.some(x => x.t === 'toilet' || x.t === 'jbowl')) continue; const x = hit.filter(q => cross(q.b, b) >= 0.8 * me || (cross(q.b, b) >= 0.8 * area(q.b) && area(q.b) >= 0.2 * me)).sort((p, q) => area(p.b) - area(q.b))[0]; if (x) turn(x, c); else if (hit.every(q => cross(q.b, b) < 0.3 * me)) put(c); continue; }
    /* 流し台・浴槽・鉢が並ぶ洗面台：中の鉢やこんろだけを、別の器具と数えている物 */
    if (c.t === 'kitchen' || c.t === 'bath' || c.bowls) { if (hit.some(x => x.t === c.t || x.t === 'urinal' || (x.t === 'toilet' && T.some(t => cross(t.b, x.b) > 0.5 * area(t.b))))) continue; const all = hit.every(x => cross(x.b, b) >= 0.7 * area(x.b)); if (!all) continue; hit.sort((p, q) => area(q.b) - area(p.b)); turn(hit[0], c); hit.slice(1).forEach(drop); } }
  const done = new Set(fix.map(x => x.i)); return { add, fix, bare: bare.filter(i => !done.has(i)) };
}
