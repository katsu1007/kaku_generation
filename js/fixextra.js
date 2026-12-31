/* 器具の拾い足し（kaku_generation・2026-12-26）。画面に触らない。読み取り（エンジン）・家具の検出が済んだ後に、次の2つだけ足す。
 *
 * 1. 長い手洗い流し（trough）：長さ 1.5m 以上・奥行 35〜80cm の四角の中に、ひとまわり小さい槽の四角（ふちから 12cm まで・長さの7割以上）が1つあり、
 *    水栓の丸（直径 2.5〜9cm の同じ大きさ）が長い方向に1列、同じ間隔（35〜90cm）で3つ以上並ぶ物。
 *    学校・工場の、蛇口が並ぶステンレスの流し（かつが現場の写真で教えてくれた物）。洗面カウンターは鉢が1つずつ分かれているので当たらない。
 * 2. 名前の書いてある器具の箱：器具の名前（便器・浴槽・KITCHEN・WC・BASIN など）が中に書いてある、器具の大きさの四角。
 *    四角と文字だけで器具を表した簡単な図面（AI が作った図面など）用。部屋の大きさの四角は、大きさの帯で外れる。
 * 足した器具には要確認の印（confirm）を付ける。今ある器具と重なる物は足さない */

const nk = t => String(t || '').normalize('NFKC').replace(/\s+/g, '');
const box = b => [Math.min(b[0], b[2]), Math.min(b[1], b[3]), Math.max(b[0], b[2]), Math.max(b[1], b[3])];
const lap = (a, b) => { const w = Math.min(a[2], b[2]) - Math.max(a[0], b[0]), h = Math.min(a[3], b[3]) - Math.max(a[1], b[1]); return w > 0 && h > 0 ? w * h / Math.min((a[2] - a[0]) * (a[3] - a[1]), (b[2] - b[0]) * (b[3] - b[1])) : 0; };
const TOL = 0.012;

/* 縦横の線だけでできた四角（4辺がそろった物）。家具の検出の箱と、線から直に探した箱の両方を使う */
export function rectsOf(segs = [], min = 0.3, max = 6) {
  const H = [], V = [];
  segs.forEach(s => { const dx = Math.abs(s[2] - s[0]), dy = Math.abs(s[3] - s[1]); if (dy <= TOL / 4 && dx >= min && dx <= max) H.push([Math.min(s[0], s[2]), Math.max(s[0], s[2]), (s[1] + s[3]) / 2]); else if (dx <= TOL / 4 && dy >= min && dy <= max) V.push([Math.min(s[1], s[3]), Math.max(s[1], s[3]), (s[0] + s[2]) / 2]); });
  const key = v => Math.round(v / 0.05), VX = new Map(); V.forEach(v => { const k = key(v[2]) + ':' + key(v[0]); if (!VX.has(k)) VX.set(k, []); VX.get(k).push(v); });
  const getV = (x, y) => { const o = []; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) (VX.get((key(x) + a) + ':' + (key(y) + b)) || []).forEach(v => { if (Math.abs(v[2] - x) <= TOL && Math.abs(v[0] - y) <= TOL) o.push(v); }); return o; };
  const HY = new Map(); H.forEach(h => { const k = key(h[0]) + ':' + key(h[1]); if (!HY.has(k)) HY.set(k, []); HY.get(k).push(h); });
  const out = [], seen = new Set();
  for (const h of H) for (const v of getV(h[0], h[2])) { if (!getV(h[1], h[2]).some(w => Math.abs(w[1] - v[1]) <= TOL)) continue;
    let top = null; for (let a = -1; a <= 1 && !top; a++) for (let b = -1; b <= 1 && !top; b++) top = (HY.get((key(h[0]) + a) + ':' + (key(h[1]) + b)) || []).find(q => Math.abs(q[2] - v[1]) <= TOL && Math.abs(q[0] - h[0]) <= TOL && Math.abs(q[1] - h[1]) <= TOL);
    if (!top) continue; const r = [h[0], h[2], h[1], v[1]], k = r.map(q => q.toFixed(2)).join(','); if (!seen.has(k)) { seen.add(k); out.push(r); } }
  return out;
}

/* 小さい丸（短い線の輪。四角の角の丸みのような、一部だけの弧は長さが足りないので外れる）：[{ x, y, d }] */
export function dotsOf(segs = [], min = 0.025, max = 0.09) {
  const S = segs.filter(s => { const L = Math.hypot(s[2] - s[0], s[3] - s[1]); return L > 1e-4 && L <= max * 0.6; });
  /* 端が 4mm 以内の線をつなぐ。蛇口の先が排水の丸に触れている絵では、それだと丸が蛇口とくっついて丸に見えないので、端がぴったり同じ（0.5mm）線だけをつないだ組も見る（2026-12-27） */
  const group = tol => { const E = new Map(), k = (x, y) => Math.round(x / tol) + ':' + Math.round(y / tol), par = S.map((_, i) => i), f = i => { while (par[i] !== i) i = par[i] = par[par[i]]; return i; };
    S.forEach((s, i) => { for (const [x, y] of [[s[0], s[1]], [s[2], s[3]]]) { const q = k(x, y); if (E.has(q)) par[f(i)] = f(E.get(q)); else E.set(q, i); } });
    const G = new Map(); S.forEach((s, i) => { const r = f(i); let g = G.get(r); if (!g) G.set(r, g = { n: 0, len: 0, b: [Infinity, Infinity, -Infinity, -Infinity] }); g.n++; g.len += Math.hypot(s[2] - s[0], s[3] - s[1]); g.b[0] = Math.min(g.b[0], s[0], s[2]); g.b[1] = Math.min(g.b[1], s[1], s[3]); g.b[2] = Math.max(g.b[2], s[0], s[2]); g.b[3] = Math.max(g.b[3], s[1], s[3]); });
    return [...G.values()].filter(g => { const w = g.b[2] - g.b[0], h = g.b[3] - g.b[1]; return g.n >= 6 && w >= min && w <= max && h >= min && h <= max && Math.abs(w - h) <= 0.25 * Math.max(w, h) && g.len >= 2.6 * Math.max(w, h); }).map(g => ({ x: (g.b[0] + g.b[2]) / 2, y: (g.b[1] + g.b[3]) / 2, d: Math.max(g.b[2] - g.b[0], g.b[3] - g.b[1]) })); };
  const D = group(0.004); group(0.0005).forEach(o => { if (!D.some(q => Math.hypot(q.x - o.x, q.y - o.y) <= 0.01)) D.push(o); });
  return D;
}

export function findTroughs({ segs = [], fixtures = [], scale = 1 } = {}) {
  const sc = Number(scale) > 0 ? Number(scale) : 1, dots = dotsOf(segs, 0.025 * sc, 0.09 * sc); if (dots.length < 3) return [];
  const R = rectsOf(segs, 0.2 * sc, 12 * sc), out = [];
  for (const b of R) { const w = b[2] - b[0], h = b[3] - b[1], L = Math.max(w, h) / sc, S = Math.min(w, h) / sc; if (L < 1.5 || S < 0.35 || S > 0.8) continue; const hz = w > h;
    const D = dots.filter(o => o.x > b[0] && o.x < b[2] && o.y > b[1] && o.y < b[3]); if (D.length < 3) continue;
    /* 槽：ひとまわり小さい四角が1つだけ */
    const inn = R.filter(q => q !== b && q[0] >= b[0] - TOL && q[2] <= b[2] + TOL && q[1] >= b[1] - TOL && q[3] <= b[3] + TOL && lap(q, b) > 0.99 && (hz ? q[2] - q[0] : q[3] - q[1]) < 0.995 * L * sc);
    const vat = inn.filter(q => (hz ? q[2] - q[0] : q[3] - q[1]) >= 0.7 * L * sc && (hz ? q[3] - q[1] : q[2] - q[0]) >= 0.4 * S * sc); if (!vat.length) continue;
    if (inn.filter(q => !vat.includes(q) && (hz ? q[2] - q[0] : q[3] - q[1]) <= 0.6 * L * sc && (hz ? q[2] - q[0] : q[3] - q[1]) >= 0.25 * sc).length >= 2) continue;   // 鉢が分かれている
    /* 水栓：同じ大きさで、長い方向に1列・同じ間隔 */
    let best = 0; for (const o of D) { const row = D.filter(q => Math.abs(q.d - o.d) <= 0.2 * o.d && Math.abs((hz ? q.y : q.x) - (hz ? o.y : o.x)) <= 0.02 * sc).map(q => hz ? q.x : q.y).sort((p, q) => p - q).filter((v, i, A) => !i || v - A[i - 1] > 0.01); if (row.length < 3) continue;
      const g = row.slice(1).map((v, i) => (v - row[i]) / sc), m = g.reduce((s, v) => s + v, 0) / g.length; if (m >= 0.35 && m <= 0.9 && g.every(v => Math.abs(v - m) <= 0.15 * m)) best = Math.max(best, row.length); }
    if (best >= 3) out.push({ t: 'trough', b: b.map(v => Math.round(v * 1000) / 1000), taps: best }); }
  /* 同じ流しの外枠が2本ある時は大きい方。今ある器具と重なる時は、同じ大きさの物（洗面台と読んだ物）だけ置き換える */
  const keep = out.filter(a => !out.some(q => q !== a && lap(a.b, q.b) > 0.8 && (q.b[2] - q.b[0]) * (q.b[3] - q.b[1]) > (a.b[2] - a.b[0]) * (a.b[3] - a.b[1])));
  return keep.map(a => { const hit = (fixtures || []).map((x, k) => [x, k]).filter(([x]) => x && x.b && x.t !== 'other' && lap(box(x.b), a.b) > 0.5); return { ...a, over: hit.map(([, k]) => k) }; });
}

/* 浴槽：入れ子の四角（ふちと内側。すき間 2〜20cm がどの辺にもある）で、長さ 1.0〜2.1m・幅 0.6〜1.2m の物（2026-12-28）。
 * 四角の1辺は、35cm まで途切れていてもよい（中の段・排水口の絵が線をまたぐ）。戻り：いちばん外の四角 [x0, y0, x1, y1] の並び */
export function nestedTubs(segs = [], scale = 1) {
  const sc = Number(scale) > 0 ? Number(scale) : 1, T2 = 0.02 * sc, line = u => { const v = 1 - u, L = (segs || []).filter(s => s && Math.abs(s[v] - s[v + 2]) <= TOL / 4 && Math.abs(s[u] - s[u + 2]) >= 0.1 * sc && Math.abs(s[u] - s[u + 2]) <= 3 * sc).map(s => [Math.min(s[u], s[u + 2]), Math.max(s[u], s[u + 2]), (s[v] + s[v + 2]) / 2]).sort((a, b) => a[2] - b[2] || a[0] - b[0]);
    const out = []; for (let i = 0; i < L.length;) { let j = i; while (j < L.length && L[j][2] - L[i][2] <= TOL / 4) j++; const G = L.slice(i, j).sort((a, b) => a[0] - b[0]); i = j; out.push(...G); for (let p = 0; p < G.length; p++) for (let q = p + 1; q < G.length; q++) { const g = G[q][0] - G[p][1]; if (g > 0.05 * sc && g <= 0.35 * sc) out.push([G[p][0], G[q][1], G[p][2]]); } }
    return out; };
  const H = line(0).filter(h => h[1] - h[0] >= 0.5 * sc && h[1] - h[0] <= 2.2 * sc), V = line(1).filter(h => h[1] - h[0] >= 0.5 * sc && h[1] - h[0] <= 2.2 * sc), R = [], VB = new Map(), k = v => Math.round(v / 0.05); V.forEach(v => { if (!VB.has(k(v[2]))) VB.set(k(v[2]), []); VB.get(k(v[2])).push(v); });
  const vert = (x, y0, y1) => [-1, 0, 1].some(d => (VB.get(k(x) + d) || []).some(v => Math.abs(v[2] - x) <= T2 && Math.abs(v[0] - y0) <= T2 && Math.abs(v[1] - y1) <= T2)), HB = new Map(); H.forEach(h => { const q = k(h[0]); if (!HB.has(q)) HB.set(q, []); HB.get(q).push(h); });
  H.forEach(a => [-1, 0, 1].forEach(d => (HB.get(k(a[0]) + d) || []).forEach(b => { const w = a[1] - a[0], h = b[2] - a[2]; if (h < 0.5 * sc || h > 2.2 * sc || Math.abs(a[0] - b[0]) > T2 || Math.abs(a[1] - b[1]) > T2 || Math.min(w, h) > 1.25 * sc) return; if (vert(a[0], a[2], b[2]) && vert(a[1], a[2], b[2]) && !R.some(r => Math.abs(r[0] - a[0]) + Math.abs(r[1] - a[2]) + Math.abs(r[2] - a[1]) + Math.abs(r[3] - b[2]) < 0.01)) R.push([a[0], a[2], a[1], b[2]]); })));
  const inR = (o, q) => [q[0] - o[0], q[1] - o[1], o[2] - q[2], o[3] - q[3]].every(v => v >= 0.02 * sc && v <= 0.2 * sc), ok = r => { const w = (r[2] - r[0]) / sc, h = (r[3] - r[1]) / sc, S = Math.min(w, h), L = Math.max(w, h); return L >= 1 && L <= 2.1 && S >= 0.6 && S <= 1.2 && L / S >= 1.15; };
  const T = R.filter(r => ok(r) && R.some(q => q !== r && inR(r, q))); return T.filter(r => !T.some(o => o !== r && inR(o, r)));
}
/* 湯口（ゆぐち）：同じ中心の半円が2つ以上（水の広がり。幅 7〜36cm）。平らな側が浴槽のふちの側、丸い側が湯の側を向く（担当表44番・2026-12-31）。
 * 戻り：[{ x, y（平らな側の真ん中）, dx, dy（丸い側の向き）, w（一番大きい半円の幅） }] */
export function spoutsOf(segs = [], scale = 1) {
  const sc = Number(scale) > 0 ? Number(scale) : 1, S = (segs || []).filter(s => s && Math.hypot(s[2] - s[0], s[3] - s[1]) <= 0.06 * sc && Math.hypot(s[2] - s[0], s[3] - s[1]) > 1e-4), q = 0.002 * sc, E = new Map(), par = S.map((_, i) => i), f = i => { while (par[i] !== i) i = par[i] = par[par[i]]; return i; };
  S.forEach((s, i) => { for (const [x, y] of [[s[0], s[1]], [s[2], s[3]]]) for (const k of [Math.round(x / q) + ':' + Math.round(y / q)]) { if (E.has(k)) par[f(i)] = f(E.get(k)); else E.set(k, i); } });
  const G = new Map(); S.forEach((s, i) => { const r = f(i); let g = G.get(r); if (!g) G.set(r, g = { n: 0, len: 0, b: [Infinity, Infinity, -Infinity, -Infinity], P: [] }); g.n++; g.len += Math.hypot(s[2] - s[0], s[3] - s[1]); g.P.push([s[0], s[1]], [s[2], s[3]]); g.b = [Math.min(g.b[0], s[0], s[2]), Math.min(g.b[1], s[1], s[3]), Math.max(g.b[2], s[0], s[2]), Math.max(g.b[3], s[1], s[3])]; });
  const H = []; for (const g of G.values()) { if (g.n < 6) continue; const w = g.b[2] - g.b[0], h = g.b[3] - g.b[1], hz = w > h, W = Math.max(w, h), D = Math.min(w, h); if (W < 0.07 * sc || W > 0.36 * sc || D < 0.35 * W || D > 0.62 * W || g.len > 1.9 * W || g.len < 1.25 * W) continue;
    /* 円の一部：どの点も、平らな側の真ん中から同じくらいの近さ。丸い側（上下・左右）を決める */
    for (const e of [1, -1]) { const c = hz ? [(g.b[0] + g.b[2]) / 2, e > 0 ? g.b[1] : g.b[3]] : [e > 0 ? g.b[0] : g.b[2], (g.b[1] + g.b[3]) / 2]; if (g.P.every(p => Math.abs(Math.hypot(p[0] - c[0], p[1] - c[1]) - W / 2) <= 0.16 * W)) { H.push({ x: c[0], y: c[1], dx: hz ? 0 : e, dy: hz ? e : 0, w: W }); break; } } }
  const out = []; for (const a of H.sort((p, r) => r.w - p.w)) { if (out.some(o => Math.hypot(o.x - a.x, o.y - a.y) <= 0.05 * sc)) continue; if (H.some(b => b !== a && b.dx === a.dx && b.dy === a.dy && a.w - b.w >= 0.02 * sc && Math.hypot(a.x - b.x, a.y - b.y) <= 0.04 * sc)) out.push(a); }
  return out;
}
/* 湯口の付いた浴槽：湯口のうしろ 5〜40cm に1辺があり、湯口が中に入っている四角（長さ 1.2〜4m・幅 0.8〜2.5m）。ふちを1本線で描いた屋外の温泉など。いちばん小さい四角にする */
export function spoutTubs(segs = [], scale = 1) {
  const sc = Number(scale) > 0 ? Number(scale) : 1, P = spoutsOf(segs, sc), out = []; if (!P.length) return out;
  for (const o of P) { const near = segs.filter(s => s && Math.abs((s[0] + s[2]) / 2 - o.x) <= 4.2 * sc && Math.abs((s[1] + s[3]) / 2 - o.y) <= 4.2 * sc); let best = null;
    for (const b of rectsOf(near, 0.8 * sc, 4 * sc)) { const w = (b[2] - b[0]) / sc, h = (b[3] - b[1]) / sc; if (Math.max(w, h) < 1.2 || Math.min(w, h) > 2.5 || o.x <= b[0] || o.x >= b[2] || o.y <= b[1] || o.y >= b[3]) continue;
      const back = (o.dx > 0 ? o.x - b[0] : o.dx < 0 ? b[2] - o.x : o.dy > 0 ? o.y - b[1] : b[3] - o.y) / sc; if (back < 0.05 || back > 0.4) continue; if (!best || w * h < best.a) best = { a: w * h, b }; }
    if (best && !out.some(q => lap(q, best.b) > 0.5)) out.push(best.b); }
  return out;
}
const BATHROOM = /浴室|風呂|浴場|温泉|露天|ユニットバス|^UB$|[(（]UB[)）]|^bath/i;
/* まだ器具に無い浴槽：「浴室」などの字の近く（2.5m）にある入れ子の四角と、湯口の付いた四角（字が無くてもよい。屋外の温泉など） */
export function findTubs({ segs = [], texts = [], fixtures = [], scale = 1 } = {}) {
  const sc = Number(scale) > 0 ? Number(scale) : 1, L = (texts || []).filter(t => t && BATHROOM.test(nk(t.t)) && nk(t.t).length <= 12), have = b => (fixtures || []).some(x => x && x.b && x.t === 'bath' && lap(box(x.b), b) > 0.3), out = b => ({ t: 'bath', b: b.map(v => Math.round(v * 1000) / 1000) });
  const near = b => L.some(t => Math.hypot(Math.max(b[0] - t.x, t.x - b[2], 0), Math.max(b[1] - t.y, t.y - b[3], 0)) <= 2.5 * sc), S = segs.filter(s => s && near([Math.min(s[0], s[2]), Math.min(s[1], s[3]), Math.max(s[0], s[2]), Math.max(s[1], s[3])]));
  const A = L.length ? nestedTubs(S, sc).filter(b => near(b) && !have(b)) : [];
  return [...A.map(out), ...spoutTubs(segs, sc).filter(b => !have(b) && !A.some(a => lap(a, b) > 0.3)).map(b => ({ ...out(b), built: true }))];
}
/* 見積もりで数える時の種類。造り付けの浴槽（湯口のある屋外の温泉など。built）は、ユニットバスとは別の行にする（'tub'） */
export const countKey = (x, t = x && x.t) => (t === 'bath' && x && x.built ? 'tub' : t);

/* 名前 → 種類と、箱の大きさの帯（短い辺・長い辺 m） */
const LABELS = [
  ['urinal', /^(小便器|URINAL)$/i, 0.25, 0.6, 0.3, 0.8], ['toilet', /^(便器|大便器|洋便器|洋式便器|洋式|和式便器|和便器|WC|W\.C\.?|TOILET)$/i, 0.3, 0.7, 0.45, 1.0],
  ['counter', /^(洗面台|洗面化粧台|洗面カウンター|VANITY|LAVATORY)$/i, 0.35, 0.75, 0.5, 3.0], ['sink', /^(手洗い?器?|洗面器|BASIN|SINK|LAV)$/i, 0.2, 0.65, 0.25, 0.9], ['slop', /^(SK|掃除流し|SLOPSINK)$/i, 0.35, 0.65, 0.4, 0.9],
  ['kitchen', /^(流し台?|キッチン|システムキッチン|ミニキッチン|KITCHEN|KITCHENETTE)$/i, 0.45, 0.85, 0.85, 3.6], ['bath', /^(浴槽|バスタブ|BATH|BATHTUB|TUB)$/i, 0.6, 1.25, 0.85, 1.9]];
export function findLabelled({ segs = [], texts = [], fixtures = [], scale = 1 } = {}) {
  const T = (texts || []).filter(t => t && isFinite(t.x) && isFinite(t.y)).map(t => ({ x: +t.x, y: +t.y, n: nk(t.t) })), L = T.map(t => ({ ...t, k: LABELS.find(l => l[1].test(t.n)) })).filter(t => t.k); if (!L.length) return [];
  const sc = Number(scale) > 0 ? Number(scale) : 1, R = rectsOf(segs, 0.2 * sc, 4 * sc), out = [], hits = b => (fixtures || []).concat(out).some(x => x && x.b && x.t !== 'other' && lap(box(x.b), b) > 0.3);
  for (const t of L) { const [ty, , s0, s1, l0, l1] = t.k; let best = null;
    for (const b of R) { const w = (b[2] - b[0]) / sc, h = (b[3] - b[1]) / sc, S = Math.min(w, h), M = Math.max(w, h); if (S < s0 || S > s1 || M < l0 || M > l1) continue;
      /* 文字の位置は左下のことがあるので、少し外（箱の 15%）まで見る */
      if (t.x < b[0] - 0.15 * w * sc || t.x > b[2] || t.y < b[1] - 0.15 * h * sc || t.y > b[3]) continue; if (!best || w * h < (best[2] - best[0]) * (best[3] - best[1]) / sc / sc) best = b; }
    if (!best || hits(best)) continue;
    /* 中にほかの器具の名前・部屋名がある箱は使わない */
    if (T.some(q => (q.x !== t.x || q.y !== t.y) && q.n && !/^[0-9.,×xXφΦ]+(mm)?$/.test(q.n) && q.x > best[0] && q.x < best[2] && q.y > best[1] && q.y < best[3])) continue;
    out.push({ t: ty, b: best.map(v => Math.round(v * 1000) / 1000), label: t.n }); }
  return out;
}

/* 掃除流し（SK）の形：ほぼ正方形（短い辺 40〜62cm・縦横の比 1.25 まで）の箱の中に、四角い深い槽（箱の広さの 45〜85%・ふちは 3cm 以上）が1つあり、槽の真ん中近くに排水の丸、槽の外に水栓の丸。
 * 手洗器・洗面器は、丸い鉢か、横長の箱なので当たらない。水栓の丸が2つ並ぶ物（オストメイト用の汚物流しなど）は 'ost' と返す。当てはまらない時は null */
export function slopShape(b0, segs = [], scale = 1) {
  const sc = Number(scale) > 0 ? Number(scale) : 1, b = box(b0), w = (b[2] - b[0]) / sc, h = (b[3] - b[1]) / sc, S = Math.min(w, h), L = Math.max(w, h); if (S < 0.4 || S > 0.62 || L / S > 1.25) return null;
  const near = segs.filter(s => Math.min(s[0], s[2]) >= b[0] - TOL && Math.max(s[0], s[2]) <= b[2] + TOL && Math.min(s[1], s[3]) >= b[1] - TOL && Math.max(s[1], s[3]) <= b[3] + TOL); if (near.length < 12) return null;
  const V = rectsOf(near, 0.2 * sc, 1 * sc).filter(q => { const a = (q[2] - q[0]) * (q[3] - q[1]) / (w * h * sc * sc); return a >= 0.45 && a <= 0.85 && Math.min(q[0] - b[0], b[2] - q[2], q[1] - b[1], b[3] - q[3]) >= 0.03 * sc; }); if (V.length !== 1) return null;
  const v = V[0], D = dotsOf(near, 0.02 * sc, 0.09 * sc), cx = (v[0] + v[2]) / 2, cy = (v[1] + v[3]) / 2, inV = o => o.x > v[0] && o.x < v[2] && o.y > v[1] && o.y < v[3];
  if (!D.some(o => Math.hypot(o.x - cx, o.y - cy) <= 0.06 * sc)) return null; const tap = D.filter(o => !inV(o)).length; return tap === 1 ? 'sk' : tap === 2 ? 'ost' : null;
}

/* 器具の絵（drawing.fixG。mm の折れ線で、上下が逆）から、曲線（短い線が6本以上続く折れ線）だけを m の線で取り出す。
 * 楕円・自由曲線（便器・洗面ボウルの丸い形）は、図面の線（plan.segs）には入っていないので、器具の形を見る時に足す。同じ所にもう線がある物は足さない */
export function curvesOf(path, segs = []) {
  const out = []; if (!path) return out; const k = (x, y) => Math.round(x / 0.004) + ':' + Math.round(y / 0.004), have = new Set(segs.filter(s => Math.abs(s[2] - s[0]) < 0.13 && Math.abs(s[3] - s[1]) < 0.13).map(s => k((s[0] + s[2]) / 2, (s[1] + s[3]) / 2)));
  const near = (x, y) => { const a = Math.round(x / 0.004), b = Math.round(y / 0.004); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) if (have.has((a + i) + ':' + (b + j))) return true; return false; };
  for (const m of String(path).split('M')) { if (!m) continue; const v = m.match(/-?\d+(?:\.\d+)?/g); if (!v || v.length < 14) continue; let x = +v[0], y = +v[1]; const L = [];
    for (let i = 2; i + 1 < v.length; i += 2) { const u = x + +v[i], w = y + +v[i + 1]; if (u !== x || w !== y) L.push([x / 1000, -y / 1000, u / 1000, -w / 1000]); x = u; y = w; }
    if (L.length < 6 || L.some(s => Math.hypot(s[2] - s[0], s[3] - s[1]) > 0.13) || !L.some(s => Math.abs(s[2] - s[0]) > 0.002 && Math.abs(s[3] - s[1]) > 0.002)) continue;
    if (L.filter(s => near((s[0] + s[2]) / 2, (s[1] + s[3]) / 2)).length > L.length / 2) continue; out.push(...L); }
  return out;
}

/* 器具の箱の中にある物：{ dots（排水・水栓の小さい丸）, pairs（短い方向に 8〜35cm 離れて組になった丸＝排水と水栓）, curves（丸以外の曲線の刻みの数。鉢の形）, big（直径 52cm 以上の丸の数。鉢ではない）, slant（曲線の刻みと長い斜めの線の数）, inner（中の四角）, top（四角い台に排水・水栓の丸が2つ以上ある）, span（中の形で一番長い物の、箱の長さに対する割合）, lines（中の長い線）}
 * 箱のふちをまたぐ丸・曲線（壁のコンセントの記号・重なった椅子など）は数えない */
export function innards(b0, segs = [], scale = 1) {
  const sc = Number(scale) > 0 ? Number(scale) : 1, b = box(b0), m = 0.01 * sc, hz = b[2] - b[0] >= b[3] - b[1], g = 0.15 * sc;
  const near = segs.filter(s => Math.max(s[0], s[2]) >= b[0] - g && Math.min(s[0], s[2]) <= b[2] + g && Math.max(s[1], s[3]) >= b[1] - g && Math.min(s[1], s[3]) <= b[3] + g);
  const isIn = q => q[0] >= b[0] - m && q[2] <= b[2] + m && q[1] >= b[1] - m && q[3] <= b[3] + m;
  const dots = dotsOf(near, 0.02 * sc, 0.09 * sc).filter(o => isIn([o.x - o.d / 2, o.y - o.d / 2, o.x + o.d / 2, o.y + o.d / 2]));
  let pairs = 0; const used = new Set(); dots.forEach((o, i) => dots.forEach((q, j) => { if (j <= i || used.has(i) || used.has(j)) return; const a = Math.abs(hz ? o.x - q.x : o.y - q.y), c = Math.abs(hz ? o.y - q.y : o.x - q.x); if (a <= 0.02 * sc && c >= 0.08 * sc && c <= 0.35 * sc) { used.add(i); used.add(j); pairs++; } }));
  /* 曲線の刻み（6cm 未満の線・斜めなら 13cm 未満）を、つながった組にして、箱からはみ出す組と小さい丸の組は外す */
  const S = near.filter(s => { const dx = Math.abs(s[2] - s[0]), dy = Math.abs(s[3] - s[1]), L = Math.hypot(dx, dy); return L > 1e-4 && (L < 0.06 * sc || (L < 0.13 * sc && dx > 0.002 && dy > 0.002)); }), E = new Map(), par = S.map((_, i) => i), f = i => { while (par[i] !== i) i = par[i] = par[par[i]]; return i; };
  S.forEach((s, i) => [[s[0], s[1]], [s[2], s[3]]].forEach(([x, y]) => { const k = Math.round(x / 0.004) + ':' + Math.round(y / 0.004); if (E.has(k)) par[f(i)] = f(E.get(k)); else E.set(k, i); }));
  const G = new Map(); S.forEach((s, i) => { const r = f(i); let q = G.get(r); if (!q) G.set(r, q = { n: 0, len: 0, b: [Infinity, Infinity, -Infinity, -Infinity] }); q.n++; q.len += Math.hypot(s[2] - s[0], s[3] - s[1]); q.b = [Math.min(q.b[0], s[0], s[2]), Math.min(q.b[1], s[1], s[3]), Math.max(q.b[2], s[0], s[2]), Math.max(q.b[3], s[1], s[3])]; });
  let curves = 0, fil = 0, span = 0, big = 0; const fb = [Infinity, Infinity, -Infinity, -Infinity]; for (const q of G.values()) { const w = q.b[2] - q.b[0], h = q.b[3] - q.b[1], M = Math.max(w, h), e = 0.02 * sc; if (!isIn(q.b)) continue; const closed = q.len >= 2.6 * M, even = Math.abs(w - h) <= 0.25 * M;
    if (q.n >= 6 && closed && even && M <= 0.22 * sc) continue;   // 直径 22cm までの丸は、水栓・コンセントなどの記号やごみ箱（丸い鉢は 28cm くらいから）
    if (!closed && even && M <= 0.09 * sc) { if (q.b[0] > b[0] + e && q.b[2] < b[2] - e && q.b[1] > b[1] + e && q.b[3] < b[3] - e) { fil++; fb[0] = Math.min(fb[0], q.b[0]); fb[1] = Math.min(fb[1], q.b[1]); fb[2] = Math.max(fb[2], q.b[2]); fb[3] = Math.max(fb[3], q.b[3]); } continue; }   // 角の丸み。外側の角の物は数えない（内側に4つあれば、角の丸い鉢）
    if (q.n >= 6 && closed && Math.abs(w - h) <= 0.08 * M && M >= 0.52 * sc) { big++; continue; }
    if ([...G.values()].some(o => { const W = o.b[2] - o.b[0], H = o.b[3] - o.b[1]; return o !== q && o.n >= 6 && Math.max(W, H) >= 0.52 * sc && Math.abs(W - H) <= 0.08 * W && o.len >= 2.6 * W && Math.hypot(o.b[0] + o.b[2] - q.b[0] - q.b[2], o.b[1] + o.b[3] - q.b[1] - q.b[3]) <= 0.06 * sc; })) continue;   // 大きい丸と中心が同じ丸（洗濯機の中の円）   // 直径 52cm 以上の丸は、洗面の鉢ではない（丸い鉢は大きくても 50cm。洗濯機・天井の照明・丸いす・2026-12-27）
    curves += q.n; span = Math.max(span, M); }
  if (fil >= 4) { curves += 8; span = Math.max(span, fb[2] - fb[0], fb[3] - fb[1]); }
  const A = (b[2] - b[0]) * (b[3] - b[1]), rects = rectsOf(near, 0.12 * sc, 12 * sc).filter(isIn), inner = rects.filter(q => (q[2] - q[0]) * (q[3] - q[1]) < 0.93 * A);
  /* 台：箱の6割以上の四角で、その中に排水・水栓の丸が2つ以上ある（四角い台に鉢がある洗面台。便器の外側は四角ではない） */
  const top = rects.some(q => (q[2] - q[0]) * (q[3] - q[1]) >= 0.6 * A && dots.filter(o => o.x > q[0] && o.x < q[2] && o.y > q[1] && o.y < q[3]).length >= 2);
  const lines = near.filter(s => isIn([Math.min(s[0], s[2]), Math.min(s[1], s[3]), Math.max(s[0], s[2]), Math.max(s[1], s[3])]) && Math.hypot(s[2] - s[0], s[3] - s[1]) >= 0.3 * sc);
  /* 丸い形・斜めの線がどれだけあるか（曲線の刻みと、箱の中に収まる長い斜めの線）。「丸い形が無い」と言う時だけに使う。図面ごと回っている時は全部が斜めになる */
  const slant = curves + near.filter(s => Math.abs(s[2] - s[0]) > 0.01 * sc && Math.abs(s[3] - s[1]) > 0.01 * sc && Math.hypot(s[2] - s[0], s[3] - s[1]) >= 0.13 * sc && isIn([Math.min(s[0], s[2]), Math.min(s[1], s[3]), Math.max(s[0], s[2]), Math.max(s[1], s[3])])).length;
  /* 箱の3つの辺に重なる四角は、台そのもの（浴槽の内側は、どの辺からも離れている）なので、中の形の大きさには数えない */
  const shell = q => [q[0] - b[0], q[1] - b[1], b[2] - q[2], b[3] - q[3]].filter(v => Math.abs(v) <= 0.015 * sc).length >= 3;
  inner.filter(q => !shell(q)).forEach(q => { span = Math.max(span, q[2] - q[0], q[3] - q[1]); });
  return { dots, pairs, curves, big, slant, top, span: span / Math.max(b[2] - b[0], b[3] - b[1]), inner, lines, hz, S: Math.min(b[2] - b[0], b[3] - b[1]) / sc, L: Math.max(b[2] - b[0], b[3] - b[1]) / sc, b, sc };
}
/* 角形鋼管の柱（肉厚の分だけ離れた二重の正方形で、中に何も描いていない物・2026-12-27）。洗面台・流しは、中に排水・水栓の丸か鉢の形がある。
 * 通り芯のような、箱をはみ出して通る長い線は、中の物と見ない */
export function tubeColumn(b0, segs = [], scale = 1) {
  const sc = Number(scale) > 0 ? Number(scale) : 1, b = box(b0), W = b[2] - b[0], H = b[3] - b[1]; if (Math.abs(W - H) > 0.015 * sc || W < 0.1 * sc || W > 0.65 * sc) return false;
  const I = segs.filter(s => s && Math.max(s[0], s[2]) > b[0] - 0.01 * sc && Math.min(s[0], s[2]) < b[2] + 0.01 * sc && Math.max(s[1], s[3]) > b[1] - 0.01 * sc && Math.min(s[1], s[3]) < b[3] + 0.01 * sc && Math.hypot(s[2] - s[0], s[3] - s[1]) <= W * 1.5);
  /* 辺ごとに、辺から d だけ内側にある、辺に平行な線の長さ（辺の長さに対する割合） */
  const on = (k, d0, d1) => { const u = k < 2 ? 0 : 1, v = 1 - u, c = [b[1], b[3], b[0], b[2]][k], g = k % 2 ? -1 : 1, M = new Map(); for (const s of I) { if (Math.abs(s[v] - s[v + 2]) > 0.002 * sc) continue; const d = (s[v] - c) * g; if (d < d0 * sc || d > d1 * sc) continue; const q = Math.round(d / (0.002 * sc)); M.set(q, (M.get(q) || 0) + Math.abs(s[u] - s[u + 2])); }
    return [...M].filter(e => e[1] >= 0.6 * W).map(e => e[0] * 0.002).sort((p, q) => p - q); };
  const O = [0, 1, 2, 3].map(k => on(k, -0.006, 0.004)), N = [0, 1, 2, 3].map(k => on(k, 0.005, 0.045)); if (O.some(q => !q.length) || N.some(q => q.length !== 1)) return false;
  const t = N.map(q => q[0]); if (Math.max(...t) - Math.min(...t) > 0.0045) return false;
  const e = (Math.max(...t) + 0.03) * sc, x0 = b[0] + e, y0 = b[1] + e, x1 = b[2] - e, y1 = b[3] - e;
  return x1 > x0 && !I.some(s => Math.max(s[0], s[2]) > x0 && Math.min(s[0], s[2]) < x1 && Math.max(s[1], s[3]) > y0 && Math.min(s[1], s[3]) < y1);
}
/* 真ん中に長い線が1本通っている（ハンガーパイプのある収納・ベビーシート・引き違いの戸棚）。鉢があれば線は通らない */
export const midLine = q => q.S >= 0.4 && q.L >= 0.7 && q.lines.some(s => { const v = q.hz ? [s[1], s[3], s[0], s[2], q.b[1], q.b[3]] : [s[0], s[2], s[1], s[3], q.b[0], q.b[2]], c = (v[4] + v[5]) / 2; return Math.abs(v[0] - v[1]) <= 0.01 * q.sc && Math.abs(v[0] - c) <= 0.06 * q.S * q.sc && Math.abs(v[2] - v[3]) >= 0.7 * q.L * q.sc; });
/* 寝台（診察台・ベッド）：長さ 1.75〜2.2m・幅 0.6〜1.5m の箱の片方の端だけに、幅いっぱい（7割5分以上）の枕の形がある。排水・水栓の丸は無い */
export function isBed(q, segs = []) {
  if (q.L < 1.75 || q.L > 2.2 || q.S < 0.6 || q.S > 1.5 || q.dots.length) return false; const b = q.b, m = 0.02 * q.sc, I = segs.filter(s => { const x0 = Math.min(s[0], s[2]), x1 = Math.max(s[0], s[2]), y0 = Math.min(s[1], s[3]), y1 = Math.max(s[1], s[3]); return x0 > b[0] + m && x1 < b[2] - m && y0 > b[1] + m && y1 < b[3] - m; }); if (I.length < 4) return false;
  const e = I.reduce((o, s) => [Math.min(o[0], s[0], s[2]), Math.min(o[1], s[1], s[3]), Math.max(o[2], s[0], s[2]), Math.max(o[3], s[1], s[3])], [Infinity, Infinity, -Infinity, -Infinity]);
  const [a0, a1, c0, c1, B0, B1] = q.hz ? [e[0], e[2], e[1], e[3], b[0], b[2]] : [e[1], e[3], e[0], e[2], b[1], b[3]], L = q.L * q.sc;
  return c1 - c0 >= 0.75 * q.S * q.sc && a1 - a0 >= 0.1 * L && a1 - a0 <= 0.32 * L && (a0 - B0 <= 0.1 * L || B1 - a1 <= 0.1 * L);
}

/* 台の外側の辺（箱の4つの辺のうち、縦横の線で6割以上なぞれる物）が1つも無い：会社のマーク・いす・植木など。洗面台は、壁か台のふちの直線が必ずある。
 * まわりの長い線が斜めばかりの図面（回して描いた図面）では分からないので false。大きい台（2m 超）も、線が途中で切れることがあるので見ない */
export function noTableEdge(b0, segs = [], scale = 1) {
  const sc = Number(scale) > 0 ? Number(scale) : 1, b = box(b0), W = b[2] - b[0], H = b[3] - b[1], m = 0.03 * sc, g = 1.5 * sc; if (Math.max(W, H) > 2 * sc) return false; let up = 0, sl = 0; const I = [[], [], [], []];
  for (const s of segs) { const x0 = Math.min(s[0], s[2]), x1 = Math.max(s[0], s[2]), y0 = Math.min(s[1], s[3]), y1 = Math.max(s[1], s[3]); if (x1 < b[0] - g || x0 > b[2] + g || y1 < b[1] - g || y0 > b[3] + g) continue; const L = Math.hypot(x1 - x0, y1 - y0), hz = y1 - y0 <= 0.003 * sc, vt = x1 - x0 <= 0.003 * sc;
    if (L >= 0.3 * sc) { if (hz || vt) up += L; else sl += L; } if (L < 0.02 * sc) continue;
    if (hz) { const a = Math.max(b[0], x0), c = Math.min(b[2], x1); if (c > a) { if (Math.abs(s[1] - b[1]) < m) I[0].push([a, c]); if (Math.abs(s[1] - b[3]) < m) I[1].push([a, c]); } }
    else if (vt) { const a = Math.max(b[1], y0), c = Math.min(b[3], y1); if (c > a) { if (Math.abs(s[0] - b[0]) < m) I[2].push([a, c]); if (Math.abs(s[0] - b[2]) < m) I[3].push([a, c]); } } }
  if (up < 2 * sc || up < sl * 2) return false;
  return I.every((L, k) => { L.sort((p, q) => p[0] - q[0]); let t = 0, e = -Infinity; for (const [a, c] of L) { t += Math.max(0, c - Math.max(a, e)); e = Math.max(e, c); } return t < 0.6 * (k < 2 ? W : H); });
}
