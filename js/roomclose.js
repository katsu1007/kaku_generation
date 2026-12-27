/* 線と扉で閉じた小さい部屋を、中の家具の線を越えて1つの部屋にする（N2 の右上の楕円のテーブルの会議室・2026-12-16）。画面に触らない。
 *
 * 会議室のように、仕切りが1本線の壁で、中にテーブル・椅子が並ぶ部屋は、家具の線で床が細かく割れ、隣の大きい区画が扉の開口から入り込む。
 * 長い線（一直線につながる 80cm 以上）と、同じ直線上の 1.3m 以下のすき間（扉・開口）と、扉の羽根の線だけを仕切りにして、
 * 名前・便器の無い小さい区画（10㎡ 未満）から床を広げる。幅 24cm 未満のすき間（2本線の壁の中など）は越えない。
 *   外へ漏れる（まわり 10m の四角の端に届く）時、広さが 10〜80㎡ でない時、便器などが 2 つ以上・器具が 3 つ以上ある時（トイレ・浴室）は何もしない。
 *   器具 1〜2 個は越える（N2 の会議室では、椅子・ホワイトボードを便器・洗面台と見間違えている）。
 * 中の半分以上が入った区画が 3 つ以上（名前は 1 種類まで）あれば、1つの部屋にまとめる。
 * 部屋に一部が入り込んだ区画（0.5㎡ 以上）は、入り込んだ所を削る（手で囲んだ区画がある時・部屋の3割を超えて重なる時は何もしない）。
 * まとめた部屋には roomClose の印を付ける（後の wallFill で、ほかの部屋にまとめない）。元の区画は split に覚える。
 * レイヤー名・案件名・区画の番号・座標では決めない。
 * 返す物：{ faces, open, merged: [{ i, from, cut }], split } */
import { loopsOf, bridge, keepEdgeRuns } from './floorfill.js';
import { liveOpen } from './openkeys.js';

const pip = (x, y, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
const sArea = P => { let s = 0; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; };
const pArea = P => Math.abs(sArea(P));
const pLen = P => { let s = 0; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; s += Math.hypot(b[0] - a[0], b[1] - a[1]); } return s; };
const bbOf = P => { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; P.forEach(p => { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); }); return [x0, y0, x1, y1]; };
const r3 = v => Math.round(v * 1000) / 1000, r2 = v => Math.round(v * 100) / 100;

/* 一直線につながる線をまとめて、長い線（Lmin 以上）と、同じ直線上の短いすき間（gap 以下）をつなぐ線を返す */
export function longLines(segs = [], { Lmin = 0.8, gap = 1.3 } = {}) {
  const S = [];
  for (const s of segs || []) { if (!s) continue; const L = Math.hypot(s[2] - s[0], s[3] - s[1]); if (L < 1e-3) continue;
    let a = Math.atan2(s[3] - s[1], s[2] - s[0]); if (a < 0) a += Math.PI; if (a >= Math.PI - 1e-3) a = 0;
    const ux = Math.cos(a), uy = Math.sin(a), off = -uy * s[0] + ux * s[1], t0 = ux * s[0] + uy * s[1], t1 = ux * s[2] + uy * s[3];
    S.push({ a, off, t0: Math.min(t0, t1), t1: Math.max(t0, t1) }); }
  /* 向き（0.01rad）と直線の位置（1cm）で組に分ける */
  const G = new Map();
  S.forEach(o => { const k = Math.round(o.a / 0.01) % 315 + ':' + Math.round(o.off / 0.01); let g = G.get(k); if (!g) G.set(k, g = []); g.push(o); });
  const runs = [];
  for (const g of G.values()) { g.sort((p, q) => p.t0 - q.t0); let cur = null;
    for (const o of g) { if (cur && o.t0 <= cur.t1 + 0.02) cur.t1 = Math.max(cur.t1, o.t1); else { if (cur) runs.push(cur); cur = { a: o.a, off: o.off, t0: o.t0, t1: o.t1 }; } }
    if (cur) runs.push(cur); }
  const P = (o, t) => [Math.cos(o.a) * t - Math.sin(o.a) * o.off, Math.sin(o.a) * t + Math.cos(o.a) * o.off];
  const long = runs.filter(o => o.t1 - o.t0 >= Lmin);
  const out = long.map(o => [...P(o, o.t0), ...P(o, o.t1)]);
  /* 同じ直線上の長い線どうしの短いすき間（扉・開口）をつなぐ */
  const H = new Map();
  long.forEach(o => { const k = Math.round(o.a / 0.01) % 315 + ':' + Math.round(o.off / 0.03); let g = H.get(k); if (!g) H.set(k, g = []); g.push(o); });
  for (const g of H.values()) { g.sort((p, q) => p.t0 - q.t0);
    for (let i = 0; i + 1 < g.length; i++) { const p = g[i], q = g[i + 1], d = q.t0 - p.t1; if (d > 0 && d <= gap) out.push([...P(p, p.t1), ...P(p, q.t0)]); } }
  return out;
}

export function closeRooms({ faces = [], segs = [], open = {}, doors = [], fixtures = [], cs = 0.05, why = null } = {}) {
  const F = (faces || []).filter(f => f && Number.isInteger(f.i) && f.poly && f.poly.length >= 3 && f.area > 0);
  const none = { faces, open, merged: [], split: {} };
  if (F.length < 4 || !segs.length) return none;
  const wet = (fixtures || []).filter(x => x && x.b && x.t !== 'other').map(x => Object.assign([(x.b[0] + x.b[2]) / 2, (x.b[1] + x.b[3]) / 2], { t: x.t, b: x.b }));
  const named = f => String(f.name || '').trim();
  const bb = new Map(F.map(f => [f, bbOf(f.poly)]));
  const LL = longLines(segs);
  /* 扉の羽根（開いた時と閉じた時の線） */
  (doors || []).forEach(d => { if (!d || !Array.isArray(d.c) || !Array.isArray(d.m)) return; const r = +d.r || 0; if (!(r >= 0.45 && r <= 1.3)) return;
    const a0 = Math.atan2(d.m[1] - d.c[1], d.m[0] - d.c[0]); for (const s of [-1, 1]) { const a = a0 + s * Math.PI / 4; LL.push([d.c[0], d.c[1], d.c[0] + r * Math.cos(a), d.c[1] + r * Math.sin(a)]); } });
  const taken = new Set(), tried = new Set(), cutF = new Map(), out = [], merged = [], split = {}, op = liveOpen(faces, open);
  let next = Math.max(0, ...F.map(f => f.i)) + 1;
  const small = F.filter(f => !f.hand && !named(f) && f.area < 10).sort((a, b) => a.area - b.area);
  for (const S0 of small) {
    if (taken.has(S0) || tried.has(S0)) continue;
    const b = bb.get(S0), ox = b[0] - 10, oy = b[1] - 10, GW = Math.ceil((b[2] - b[0] + 20) / cs), GH = Math.ceil((b[3] - b[1] + 20) / cs), N = GW * GH;
    if (N > 4e6) continue;
    const X = x => Math.floor((x - ox) / cs), Y = y => Math.floor((y - oy) / cs);
    const g = new Uint8Array(N);
    for (const s of LL) { if (Math.max(s[0], s[2]) < ox || Math.min(s[0], s[2]) > ox + GW * cs || Math.max(s[1], s[3]) < oy || Math.min(s[1], s[3]) > oy + GH * cs) continue;
      const L = Math.hypot(s[2] - s[0], s[3] - s[1]), n = Math.max(1, Math.ceil(L / (cs * 0.4)));
      for (let k = 0; k <= n; k++) { const x = X(s[0] + (s[2] - s[0]) * k / n), y = Y(s[1] + (s[3] - s[1]) * k / n); if (x >= 0 && y >= 0 && x < GW && y < GH) g[y * GW + x] = 1; } }
    const dist = new Float32Array(N);
    for (let k = 0; k < N; k++) dist[k] = g[k] ? 0 : 1e9;
    for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) { const k = y * GW + x; if (!dist[k]) continue; let d = dist[k];
      if (x > 0) d = Math.min(d, dist[k - 1] + 1); if (y > 0) { d = Math.min(d, dist[k - GW] + 1); if (x > 0) d = Math.min(d, dist[k - GW - 1] + 1.414); if (x < GW - 1) d = Math.min(d, dist[k - GW + 1] + 1.414); } dist[k] = d; }
    for (let y = GH - 1; y >= 0; y--) for (let x = GW - 1; x >= 0; x--) { const k = y * GW + x; if (!dist[k]) continue; let d = dist[k];
      if (x < GW - 1) d = Math.min(d, dist[k + 1] + 1); if (y < GH - 1) { d = Math.min(d, dist[k + GW] + 1); if (x < GW - 1) d = Math.min(d, dist[k + GW + 1] + 1.414); if (x > 0) d = Math.min(d, dist[k + GW - 1] + 1.414); } dist[k] = d; }
    const rr = 0.12 / cs;
    /* 種：S0 の中で、仕切りから 12cm を超えるマス */
    let seed = -1; { const x0 = Math.max(0, X(b[0])), x1 = Math.min(GW - 1, X(b[2])), y0 = Math.max(0, Y(b[1])), y1 = Math.min(GH - 1, Y(b[3])); let best = rr;
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const k = y * GW + x; if (dist[k] > best && pip(ox + (x + 0.5) * cs, oy + (y + 0.5) * cs, S0.poly)) { best = dist[k]; seed = k; } } }
    if (seed < 0) { tried.add(S0); continue; }
    const core = new Uint8Array(N), cq = [seed]; core[seed] = 1; let edge = false;
    for (let h = 0; h < cq.length && !edge; h++) { const k = cq[h], x = k % GW, y = (k / GW) | 0;
      if (x === 0 || y === 0 || x === GW - 1 || y === GH - 1) { edge = true; break; }
      for (const k2 of [k - 1, k + 1, k - GW, k + GW]) if (!core[k2] && dist[k2] > rr) { core[k2] = 1; cq.push(k2); } }
    /* 広がった所の区画は、もう試したことにする */
    const mark = () => { for (const o of small) { if (tried.has(o)) continue; const q = bb.get(o); if (q[2] < ox || q[0] > ox + GW * cs || q[3] < oy || q[1] > oy + GH * cs) continue;
      const c = [(q[0] + q[2]) / 2, (q[1] + q[3]) / 2], x = X(c[0]), y = Y(c[1]); if (x >= 0 && y >= 0 && x < GW && y < GH && core[y * GW + x]) tried.add(o); } tried.add(S0); };
    if (edge) { mark(); continue; }
    /* 戻す：芯から 12cm 以内の、線でないマス */
    const R = new Uint8Array(N), q = [], dd = new Float32Array(N).fill(1e9);
    cq.forEach(k => { R[k] = 1; dd[k] = 0; q.push(k); });
    for (let h = 0; h < q.length; h++) { const k = q[h];
      for (const k2 of [k - 1, k + 1, k - GW, k + GW]) { if (R[k2] || g[k2]) continue; const d2 = dd[k] + 1; if (d2 > rr + 1) continue; dd[k2] = d2; R[k2] = 1; q.push(k2); } }
    const rA = q.length * cs * cs;
    mark();
    const rep = { seed: S0.i, area: r2(rA) };
    if (rA < 10 || rA > 80) { if (why) why.push({ ...rep, skipped: 'size' }); continue; }
    const inR = (x, y) => { const xx = X(x), yy = Y(y); return xx >= 0 && yy >= 0 && xx < GW && yy < GH && R[yy * GW + xx] === 1; };
    /* 水まわり：便器・小便器・SK・浴槽が 2 つ以上か、器具が 3 つ以上ならトイレ・浴室とみてまとめない（N1 のトイレ。N2 の会議室の椅子・ホワイトボードの見間違い 1〜2 個は越える） */
    const wetL = wet.filter(c => inR(c[0], c[1])), wetIn = wetL.length;
    if (wetL.filter(c => /^(toilet|urinal|slop|bath)$/.test(c.t)).length >= 2 || wetIn >= 3) { if (why) why.push({ ...rep, skipped: 'wet', wetIn }); continue; }
    /* 区画ごとに、部屋に入ったマスの割合 */
    const share = o => { const q2 = bb.get(o); let n = 0, m = 0; const st = Math.max(cs, Math.sqrt((q2[2] - q2[0]) * (q2[3] - q2[1]) / 400));
      for (let x = q2[0] + st / 2; x < q2[2]; x += st) for (let y = q2[1] + st / 2; y < q2[3]; y += st) { if (!pip(x, y, o.poly)) continue; n++; if (inR(x, y)) m++; }
      return { n, m, a: n ? m / n : 0, ov: n ? o.area * m / n : 0 }; };
    const box = [ox, oy, ox + GW * cs, oy + GH * cs];
    const cand = F.filter(o => !taken.has(o) && (() => { const q2 = bb.get(o); return q2[2] >= box[0] && q2[0] <= box[2] && q2[3] >= box[1] && q2[1] <= box[3]; })()).map(o => ({ o, s: share(o) })).filter(c => c.s.m > 0);
    const inn = cand.filter(c => c.s.a >= 0.5).map(c => c.o), part = cand.filter(c => c.s.a < 0.5 && c.s.ov >= 0.5).map(c => c.o);
    const names = new Set(inn.map(named).filter(Boolean));
    if (inn.length < 3 || names.size > 1 || inn.some(o => o.hand || o.area > rA * 0.7) || part.some(o => o.hand)) { if (why) why.push({ ...rep, inn: inn.length, part: part.length, skipped: 'faces' }); continue; }
    /* 部屋の輪郭：広げた床と、まとめた区画の元の形と、それに接する線のマス（壁の面まで） */
    const mask = new Uint8Array(N); for (let h = 0; h < q.length; h++) mask[q[h]] = 1;
    for (const o of inn) { const q2 = bb.get(o), x0 = Math.max(0, X(q2[0])), x1 = Math.min(GW - 1, X(q2[2])), y0 = Math.max(0, Y(q2[1])), y1 = Math.min(GH - 1, Y(q2[3]));
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const k = y * GW + x; if (!mask[k] && pip(ox + (x + 0.5) * cs, oy + (y + 0.5) * cs, o.poly)) mask[k] = 1; } }
    for (let h = 0; h < q.length; h++) { const k = q[h]; for (const k2 of [k - 1, k + 1, k - GW, k + GW]) if (g[k2] === 1) mask[k2] = 1; }
    const loops = loopsOf(mask, GW, GH, ox, oy, cs); if (!loops.length) continue;
    const outer = loops.reduce((m, l) => Math.abs(l.a) > Math.abs(m.a) ? l : m, loops[0]);
    let P = outer.P; if (sArea(P) < 0) P = P.slice().reverse();
    const area = pArea(P);
    /* 入り込んだ区画を削る */
    const cuts = [];
    for (const o of part) { const cur = cutF.get(o) || o, q2 = bbOf(cur.poly), ox2 = q2[0] - cs, oy2 = q2[1] - cs, W2 = Math.ceil((q2[2] - q2[0]) / cs) + 3, H2 = Math.ceil((q2[3] - q2[1]) / cs) + 3;
      if (W2 * H2 > 4e6) { cuts.length = 0; break; }
      const m2 = new Uint8Array(W2 * H2); let before = 0, after = 0;
      for (let y = 0; y < H2; y++) for (let x = 0; x < W2; x++) { const px = ox2 + (x + 0.5) * cs, py = oy2 + (y + 0.5) * cs; if (!pip(px, py, cur.poly)) continue; before++; if (pip(px, py, P)) continue; m2[y * W2 + x] = 1; after++; }
      const L2 = loopsOf(m2, W2, H2, ox2, oy2, cs); if (!L2.length) { cuts.length = 0; break; }
      const o2 = L2.reduce((m, l) => Math.abs(l.a) > Math.abs(m.a) ? l : m, L2[0]);
      let P2 = o2.P; if (sArea(P2) < 0) P2 = P2.slice().reverse();
      const holes = L2.filter(l => l !== o2 && Math.sign(l.a) !== Math.sign(o2.a) && pip(l.P[0][0], l.P[0][1], o2.P)).map(h => sArea(h.P) > 0 ? h.P.slice().reverse() : h.P);
      const ring = holes.length ? bridge(P2, holes) : P2;
      const lost = (before - after) * cs * cs;
      cuts.push({ o, cur, poly: ring.map(p => [r3(p[0]), r3(p[1])]), area: r2(Math.max(0.01, cur.area - lost)), peri: r3(pLen(P2)), lost: r2(lost) }); }
    if (part.length && cuts.length !== part.length) { if (why) why.push({ ...rep, skipped: 'cut' }); continue; }
    /* 部屋の3割を超えて重なる区画がある時は、区画どうしが重なっている所（大きい区画の形が中の部屋を囲んでいる）とみて何もしない */
    if (cuts.some(c => c.lost > area * 0.3)) { if (why) why.push({ ...rep, skipped: 'overlap', cut: cuts.map(c => [c.o.i, c.lost]) }); continue; }
    const i = next++, keepOpen = {}, runs = [];
    inn.forEach(f => { taken.add(f); const k = String(f.i); if (op[k]) { keepOpen[k] = op[k]; runs.push(...op[k]); } delete op[k]; });
    /* まとめた部屋の開口：元の区画の開口のうち、部屋のふちにある物を残す（前は全部消えていて、会議室のドアが壁から引かれなかった・2026-12-19） */
    { const kr = keepEdgeRuns(runs, [P]); if (kr.length) op[String(i)] = kr; }
    let sx = 0, sy = 0; P.forEach(p => { sx += p[0]; sy += p[1]; });
    const base = inn.find(named) || inn.reduce((m, f) => f.area > m.area ? f : m, inn[0]);
    const nf = { ...base, i, poly: P.map(p => [r3(p[0]), r3(p[1])]), area: r2(area), peri: r3(pLen(P)), cx: r3(sx / P.length), cy: r3(sy / P.length), merged: inn.map(f => f.i), islands: inn.length - 1, roomClose: { from: inn.map(f => f.i), before: r2(inn.reduce((s, f) => s + f.area, 0)) } };
    if (!pip(nf.cx, nf.cy, nf.poly)) { const k = cq[(cq.length / 2) | 0]; nf.cx = r3(ox + ((k % GW) + 0.5) * cs); nf.cy = r3(oy + (((k / GW) | 0) + 0.5) * cs); }
    delete nf.floor; delete nf.wallFill;
    out.push(nf); split[i] = { faces: inn, open: keepOpen };
    const cutIds = [];
    for (const c of cuts) { const orig = c.o, prev = cutF.get(orig); const j = prev ? prev.i : next++;
      const cf = { ...c.cur, i: j, poly: c.poly, area: c.area, peri: c.peri, roomCut: { from: orig.i, lost: r2(((prev && prev.roomCut && prev.roomCut.lost) || 0) + c.lost) } };
      delete cf.floor;
      if (!pip(cf.cx, cf.cy, cf.poly)) { const P2 = c.poly; cf.cx = r3(P2.reduce((s, p) => s + p[0], 0) / P2.length); cf.cy = r3(P2.reduce((s, p) => s + p[1], 0) / P2.length); }
      cutF.set(orig, cf); cutIds.push(j);
      if (!prev) { split[j] = { faces: [orig], open: op[String(orig.i)] ? { [String(orig.i)]: op[String(orig.i)] } : {} }; if (op[String(orig.i)]) { op[String(j)] = op[String(orig.i)]; delete op[String(orig.i)]; } } }
    merged.push({ i, from: inn.map(f => f.i), cut: cutIds });
    if (why) why.push({ ...rep, i, wetIn, inn: inn.map(f => f.i), cut: cuts.map(c => [c.o.i, c.lost]), area2: r2(area) });
  }
  if (!merged.length) return none;
  return { faces: (faces || []).filter(f => !taken.has(f)).map(f => cutF.get(f) || f).concat(out), open: op, merged, split };
}
