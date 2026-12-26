/* 寸法線を見分けて、寸法線でふたをされた区画を外す（かつ「寸法線で区画ができてしまうバグを見直す」・2026-12-15）。画面に触らない。
 * 寸法線：長さ 1m 以上の1本の線で、
 *   ・線の中ほど（両端から1割より内側）・線から 0.6m 以内に、線の長さと同じ数字（3% か 3cm 以内。「3,190」「3190」の形）がある
 *   ・両端に、線をまたぐ短い線（引き出し線・矢印の斜線。線と平行でない物）が 5cm 以内を通る
 *   ・5〜40cm 横に平行な線が線の3割以上ない（壁の2本線ではない）
 * 寸法線でふたをされた区画：まわりの2割以上が寸法線の辺で、その辺の外 30cm に、ほかの区画（200㎡ 以下・外の印の無い物）が無い。
 *   広さ 0.4〜200㎡、手で囲んだ区画は見ない。
 *   （建物の外壁と寸法線の間の帯・寸法線と詳細図の間の所。今までの dimFaces は数字が2つ以上並ぶ辺だけを見ていた） */
import { dimNet } from './outband.js';
const pip = (P, x, y) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
const DIM = /^\d{1,3}(,\d{3})+$|^\d{3,5}$/;

export function dimSegs(segs = [], texts = [], { close = false } = {}) {
  const T = (texts || []).map(t => { const s = String((t && t.t) || '').trim(); return { s, v: +s.replace(/,/g, '') / 1000, x: +t.x, y: +t.y }; })
    .filter(t => DIM.test(t.s) && t.v >= 0.3 && isFinite(t.x) && isFinite(t.y));
  if (!T.length) return [];
  const C = 2, G = new Map();
  for (const t of T) { const k = Math.floor(t.x / C) * 100003 + Math.floor(t.y / C); let a = G.get(k); if (!a) G.set(k, a = []); a.push(t); }
  const cand = [], on = new Map();
  segs.forEach((s, i) => { if (!s) return; const L = Math.hypot(s[2] - s[0], s[3] - s[1]); if (L < 1) return;
    const ux = (s[2] - s[0]) / L, uy = (s[3] - s[1]) / L, mx = (s[0] + s[2]) / 2, my = (s[1] + s[3]) / 2, r = L / 2 + 1;
    for (let gx = Math.floor((mx - r) / C); gx <= Math.floor((mx + r) / C); gx++) for (let gy = Math.floor((my - r) / C); gy <= Math.floor((my + r) / C); gy++) for (const t of G.get(gx * 100003 + gy) || []) {
      if (Math.abs(t.v - L) > Math.max(0.03, L * 0.03)) continue;
      const u = (t.x - s[0]) * ux + (t.y - s[1]) * uy, d = Math.abs((t.x - s[0]) * -uy + (t.y - s[1]) * ux);
      if (d <= 0.6 && u >= L * 0.1 && u <= L * 0.9) { cand.push(i); if (close) on.set(i, [t, d]); return; } } });
  if (!cand.length) return [];
  /* 線の索引（両端と中点の 1m のマス） */
  const SI = new Map();
  segs.forEach((s, k) => { if (!s) return; for (const p of [[s[0], s[1]], [s[2], s[3]], [(s[0] + s[2]) / 2, (s[1] + s[3]) / 2]]) { const key = Math.floor(p[0]) * 100003 + Math.floor(p[1]); let a = SI.get(key); if (!a) SI.set(key, a = new Set()); a.add(k); } });
  const near = (x, y) => { const r = new Set(); for (let gx = Math.floor(x) - 1; gx <= Math.floor(x) + 1; gx++) for (let gy = Math.floor(y) - 1; gy <= Math.floor(y) + 1; gy++) for (const k of SI.get(gx * 100003 + gy) || []) r.add(k); return r; };
  const out = [];
  for (const i of cand) { const s = segs[i], L = Math.hypot(s[2] - s[0], s[3] - s[1]), ux = (s[2] - s[0]) / L, uy = (s[3] - s[1]) / L;
    const endOk = (x, y) => { for (const k of near(x, y)) { if (k === i) continue; const q = segs[k], dx = q[2] - q[0], dy = q[3] - q[1], l = Math.hypot(dx, dy); if (l < 0.02) continue;
      if (Math.abs((dx * ux + dy * uy) / l) > 0.9) continue;
      const t = Math.max(0, Math.min(1, ((x - q[0]) * dx + (y - q[1]) * dy) / (l * l))); if (Math.hypot(q[0] + dx * t - x, q[1] + dy * t - y) <= 0.05) return true; } return false; };
    if (!endOk(s[0], s[1]) || !endOk(s[2], s[3])) continue;
    let w = 0;
    for (const k of near((s[0] + s[2]) / 2, (s[1] + s[3]) / 2)) { if (k === i) continue; const q = segs[k];
      const d1 = (q[0] - s[0]) * -uy + (q[1] - s[1]) * ux, d2 = (q[2] - s[0]) * -uy + (q[3] - s[1]) * ux; if (Math.abs(d1 - d2) > 0.02 || Math.abs(d1) < 0.05 || Math.abs(d1) > 0.4) continue;
      /* 数字がこの線に乗っていて（15cm 以内）、横の線からは離れている時は、横の線は測っている壁の方（2026-12-27） */
      if (on.has(i)) { const [t, d] = on.get(i), l = Math.hypot(q[2] - q[0], q[3] - q[1]); if (d <= 0.15 && Math.abs((t.x - q[0]) * (q[3] - q[1]) - (t.y - q[1]) * (q[2] - q[0])) / (l || 1) >= d + 0.15) continue; }
      const t1 = (q[0] - s[0]) * ux + (q[1] - s[1]) * uy, t2 = (q[2] - s[0]) * ux + (q[3] - s[1]) * uy; w += Math.max(0, Math.min(L, Math.max(t1, t2)) - Math.max(0, Math.min(t1, t2))); }
    if (w >= L * 0.3) continue;
    out.push(i); }
  return out;
}

/* 返す物：寸法線でふたをされた区画の i の配列（off は外の印の付いた区画 { i: true }） */
/* 寸法線は、上の物に、1本の線に数字がいくつも並ぶ物・区切りごとにばらした物（js/outband.js の dimNet）も足して見る（2026-12-26） */
export function dimOutFaces({ off = {}, ...I } = {}) {
  /* 寸法線が2段・3段の時は、外した帯の内側にもう1本帯がある。外した所を区画の無い所と見て、増えなくなるまで繰り返す（4回まで） */
  const all = [], o = { ...off }, ids = [...new Set([...dimSegs(I.segs, I.texts, { close: true }), ...dimNet(I.segs, I.texts).dims])]; if (!ids.length) return [];
  for (let n = 0; n < 4; n++) { const L = dimOutOnce({ ...I, off: o, ids }); if (!L.length) break; L.forEach(i => { o[i] = true; all.push(i); }); }
  return all;
}
function dimOutOnce({ faces = [], segs = [], off = {}, minShare = 0.2, ids = [] }) {
  const DS = ids.map(i => segs[i]);
  const F = faces.filter(f => f && Number.isInteger(f.i) && f.poly && f.poly.length >= 3 && f.area > 0);
  const bb = new Map(F.map(f => { let a = [1e9, 1e9, -1e9, -1e9]; f.poly.forEach(p => { a = [Math.min(a[0], p[0]), Math.min(a[1], p[1]), Math.max(a[2], p[0]), Math.max(a[3], p[1])]; }); return [f, a]; }));
  const live = F.filter(g => !off[g.i] && g.area <= 200);
  const faceAt = (x, y, skip) => live.some(g => { if (g === skip) return false; const b = bb.get(g); return x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3] && pip(g.poly, x, y); });
  /* まわりのうち、5cm 以内に沿う線が1本も無い長さ */
  let BG = null; const bare = P => { if (!BG) { BG = new Map(); segs.forEach((s, k) => { if (!s) return; const n = Math.max(1, Math.ceil(Math.hypot(s[2] - s[0], s[3] - s[1]) / 0.4)); let last; for (let t = 0; t <= n; t++) { const q = Math.floor(s[0] + (s[2] - s[0]) * t / n) * 100003 + Math.floor(s[1] + (s[3] - s[1]) * t / n); if (q === last) continue; last = q; let a = BG.get(q); if (!a) BG.set(q, a = []); a.push(k); } }); }
    let n = 0; for (let k = 0; k < P.length; k++) { const a = P[k], b = P[(k + 1) % P.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 0.05) continue; const ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L, m = Math.max(1, Math.round(L / 0.2));
      for (let i = 0; i < m; i++) { const x = a[0] + ux * L * (i + 0.5) / m, y = a[1] + uy * L * (i + 0.5) / m; let hit = false; for (let gx = Math.floor(x - 0.05); gx <= Math.floor(x + 0.05) && !hit; gx++) for (let gy = Math.floor(y - 0.05); gy <= Math.floor(y + 0.05) && !hit; gy++) for (const q of BG.get(gx * 100003 + gy) || []) { const s = segs[q], l = Math.hypot(s[2] - s[0], s[3] - s[1]); if (l < 0.03) continue; const vx = (s[2] - s[0]) / l, vy = (s[3] - s[1]) / l; if (Math.abs(vx * ux + vy * uy) < 0.9) continue; const d = Math.abs((x - s[0]) * -vy + (y - s[1]) * vx), u = (x - s[0]) * vx + (y - s[1]) * vy; if (d <= 0.05 && u >= -0.05 && u <= l + 0.05) { hit = true; break; } } if (!hit) n += L / m; } }
    return n; };
  const out = [];
  for (const f of F) { if (off[f.i] || f.hand || f.area < 0.4 || f.area > 200) continue;
    const P = f.poly, b0 = bb.get(f);
    const ds = DS.filter(s => Math.max(s[0], s[2]) >= b0[0] - 0.05 && Math.min(s[0], s[2]) <= b0[2] + 0.05 && Math.max(s[1], s[3]) >= b0[1] - 0.05 && Math.min(s[1], s[3]) <= b0[3] + 0.05);
    if (!ds.length) continue;
    let per = 0, dl = 0;
    for (let k = 0; k < P.length; k++) { const a = P[k], b = P[(k + 1) % P.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]); per += L; if (L < 0.3) continue;
      const ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L; let nx = -uy, ny = ux;
      if (pip(P, (a[0] + b[0]) / 2 + nx * 0.05, (a[1] + b[1]) / 2 + ny * 0.05)) { nx = -nx; ny = -ny; }
      let cov = 0;
      for (const s of ds) { const d1 = (s[0] - a[0]) * nx + (s[1] - a[1]) * ny, d2 = (s[2] - a[0]) * nx + (s[3] - a[1]) * ny; if (Math.abs(d1) > 0.055 || Math.abs(d2) > 0.055) continue;   // 区画の形はマス目からなので、線から 5cm までずれる
        const t1 = (s[0] - a[0]) * ux + (s[1] - a[1]) * uy, t2 = (s[2] - a[0]) * ux + (s[3] - a[1]) * uy; cov += Math.max(0, Math.min(L, Math.max(t1, t2)) - Math.max(0, Math.min(t1, t2))); }
      if (cov < L * 0.8) continue;
      /* 辺の外 30cm（1/4・1/2・3/4 の所）にほかの区画があれば、部屋の中を通る寸法線なので数えない */
      let other = 0; for (const q of [0.25, 0.5, 0.75]) if (faceAt(a[0] + (b[0] - a[0]) * q + nx * 0.3, a[1] + (b[1] - a[1]) * q + ny * 0.3, f)) other++;
      if (other >= 2) continue;
      dl += L; }
    /* 寸法線の辺が少なくても（1割2分以上）、残りのほとんどに線が無い（引き出し線の間の帯。横は見えない境目だけ）なら、部屋ではない：寸法線＋線の無い所がまわりの6割以上 */
    if (per > 0 && (dl / per >= minShare || (dl / per >= 0.12 && (dl + bare(P)) / per >= 0.6))) out.push(f.i); }
  return out;
}

/* 部屋の中を通る寸法線（2026-12-15）：部屋の内のり寸法などで、線の上（15cm 以内・中ほど）に長さとぴったり同じ数字（1cm 以内）があり、
 * 壁の2本線ではなく、少なくとも片方の端が壁（2本線）の線に 5cm 以内で突き当たる線（または、そういう線が2本以上まっすぐつながる物。2026-12-26）。
 * そのうち、線の両側（15cm）がちがう区画（どちらも 200㎡ 以下）で、その境目が 2m 以上続く線だけ返す（区画をまとめる時に境目の線と見ない）。
 * all：両側の区画を見ずに、寸法線と分かった物を全部返す（家具の下の床をたどる時。js/floorfill.js・2026-12-27）
 * 返す物：segs の番号の配列 */
export function innerDimSegs(segs = [], texts = [], faces = [], { minRun = 2, all = false } = {}) {
  const T = (texts || []).map(t => { const s = String((t && t.t) || '').trim(); return { s, v: +s.replace(/,/g, '') / 1000, x: +t.x, y: +t.y }; })
    .filter(t => DIM.test(t.s) && t.v >= 1 && isFinite(t.x) && isFinite(t.y));
  if (!T.length) return [];
  const C = 2, G = new Map();
  for (const t of T) { const k = Math.floor(t.x / C) * 100003 + Math.floor(t.y / C); let a = G.get(k); if (!a) G.set(k, a = []); a.push(t); }
  const SI = new Map();
  segs.forEach((s, k) => { if (!s) return; const L = Math.hypot(s[2] - s[0], s[3] - s[1]), n = Math.max(1, Math.ceil(L));
    for (let j = 0; j <= n; j++) { const key = Math.floor(s[0] + (s[2] - s[0]) * j / n) * 100003 + Math.floor(s[1] + (s[3] - s[1]) * j / n); let a = SI.get(key); if (!a) SI.set(key, a = new Set()); a.add(k); } });
  const near = (x, y) => { const r = new Set(); for (let gx = Math.floor(x) - 1; gx <= Math.floor(x) + 1; gx++) for (let gy = Math.floor(y) - 1; gy <= Math.floor(y) + 1; gy++) for (const k of SI.get(gx * 100003 + gy) || []) r.add(k); return r; };
  const pairShare = k => { const s = segs[k], L = Math.hypot(s[2] - s[0], s[3] - s[1]); if (L < 0.05) return 0; const ux = (s[2] - s[0]) / L, uy = (s[3] - s[1]) / L; let w = 0;
    for (const j of near((s[0] + s[2]) / 2, (s[1] + s[3]) / 2)) { if (j === k) continue; const q = segs[j];
      const d1 = (q[0] - s[0]) * -uy + (q[1] - s[1]) * ux, d2 = (q[2] - s[0]) * -uy + (q[3] - s[1]) * ux; if (Math.abs(d1 - d2) > 0.02 || Math.abs(d1) < 0.05 || Math.abs(d1) > 0.4) continue;
      const t1 = (q[0] - s[0]) * ux + (q[1] - s[1]) * uy, t2 = (q[2] - s[0]) * ux + (q[3] - s[1]) * uy; w += Math.max(0, Math.min(L, Math.max(t1, t2)) - Math.max(0, Math.min(t1, t2))); }
    return w / L; };
  /* 横 5〜40cm に平行な線がある所の割合（重なりは1回だけ数える） */
  const pairCover = k => { const s = segs[k], L = Math.hypot(s[2] - s[0], s[3] - s[1]), ux = (s[2] - s[0]) / L, uy = (s[3] - s[1]) / L, n = Math.max(4, Math.round(L / 0.1)), on = new Uint8Array(n), seen = new Set();
    for (let u = 0; u <= L; u += 1) for (const j of near(s[0] + ux * u, s[1] + uy * u)) { if (j === k || seen.has(j)) continue; seen.add(j); const q = segs[j], d1 = (q[0] - s[0]) * -uy + (q[1] - s[1]) * ux, d2 = (q[2] - s[0]) * -uy + (q[3] - s[1]) * ux; if (Math.abs(d1 - d2) > 0.02 || Math.abs(d1) < 0.05 || Math.abs(d1) > 0.4) continue;
      const t1 = (q[0] - s[0]) * ux + (q[1] - s[1]) * uy, t2 = (q[2] - s[0]) * ux + (q[3] - s[1]) * uy; for (let i = Math.max(0, Math.floor(Math.min(t1, t2) / L * n)); i < Math.min(n, Math.ceil(Math.max(t1, t2) / L * n)); i++) on[i] = 1; }
    return on.reduce((a, b) => a + b, 0) / n; };
  const F = (faces || []).filter(f => f && f.poly && f.poly.length >= 3 && f.area > 0 && f.area <= 200);
  const bb = new Map(F.map(f => { let a = [1e9, 1e9, -1e9, -1e9]; f.poly.forEach(p => { a = [Math.min(a[0], p[0]), Math.min(a[1], p[1]), Math.max(a[2], p[0]), Math.max(a[3], p[1])]; }); return [f, a]; }));
  const faceAt = (x, y) => { let best = null; for (const f of F) { const b = bb.get(f); if (x < b[0] || x > b[2] || y < b[1] || y > b[3]) continue; if (pip(f.poly, x, y) && (!best || f.area < best.area)) best = f; } return best; };
  const out = [], D = [];
  segs.forEach((s, i) => { if (!s) return; const L = Math.hypot(s[2] - s[0], s[3] - s[1]); if (L < 1) return;
    const ux = (s[2] - s[0]) / L, uy = (s[3] - s[1]) / L, mx = (s[0] + s[2]) / 2, my = (s[1] + s[3]) / 2, r = L / 2 + 1;
    let hit = false;
    for (let gx = Math.floor((mx - r) / C); gx <= Math.floor((mx + r) / C) && !hit; gx++) for (let gy = Math.floor((my - r) / C); gy <= Math.floor((my + r) / C) && !hit; gy++) for (const t of G.get(gx * 100003 + gy) || []) {
      if (Math.abs(t.v - L) > 0.01) continue;
      const u = (t.x - s[0]) * ux + (t.y - s[1]) * uy, d = Math.abs((t.x - s[0]) * -uy + (t.y - s[1]) * ux);
      if (d <= 0.15 && u >= L * 0.1 && u <= L * 0.9) { hit = true; break; } }
    if (!hit || pairCover(i) >= 0.7) return;   // 長さが数字とぴったりなので、横に階段の線などが6割ほど並んでいても寸法線と見る（壁の2本線はほぼ全部に並ぶ）
    D.push(i); });
  const wallEnd = (i, x, y) => { const s = segs[i], L = Math.hypot(s[2] - s[0], s[3] - s[1]), ux = (s[2] - s[0]) / L, uy = (s[3] - s[1]) / L; for (const k of near(x, y)) { if (k === i) continue; const q = segs[k], dx = q[2] - q[0], dy = q[3] - q[1], l = Math.hypot(dx, dy);
      if (l < 0.3 || Math.abs((dx * ux + dy * uy) / l) > 0.2) continue;
      const t = Math.max(0, Math.min(1, ((x - q[0]) * dx + (y - q[1]) * dy) / (l * l))); if (Math.hypot(q[0] + dx * t - x, q[1] + dy * t - y) > 0.05) continue;
      if (pairShare(k) >= 0.3) return true; } return false; };
  /* 端が壁に突き当たる物か、数字とぴったりの線が2本以上まっすぐつながる物（5,120 と 6,873 のように続けて描いた寸法線。壁の線がこうなることはまず無い） */
  const ends = i => { const s = segs[i]; return [[s[0], s[1]], [s[2], s[3]]]; }, dirOf = i => { const s = segs[i], L = Math.hypot(s[2] - s[0], s[3] - s[1]); return [(s[2] - s[0]) / L, (s[3] - s[1]) / L]; };
  const chained = i => D.some(k => { if (k === i || !long(k)) return false; const a = dirOf(i), b = dirOf(k); return Math.abs(a[0] * b[0] + a[1] * b[1]) > 0.9995 && ends(i).some(p => ends(k).some(q => Math.hypot(p[0] - q[0], p[1] - q[1]) <= 0.02)); });
  /* 机と机の間の寸法（1,800・1,400…）：数字とぴったりの線が、間を空けて同じ1本の線の上（3cm 以内）に3本以上並ぶ物（2026-12-27。0530 の事務所が、机の間の寸法線で割れていた）。1m 以上の線から見る */
  const lineUp = i => { const s = segs[i], d = dirOf(i), m = [(s[0] + s[2]) / 2, (s[1] + s[3]) / 2]; return D.filter(k => { const q = segs[k], b = dirOf(k), n = [(q[0] + q[2]) / 2 - m[0], (q[1] + q[3]) / 2 - m[1]]; return Math.abs(d[0] * b[0] + d[1] * b[1]) > 0.9995 && Math.abs(-n[0] * d[1] + n[1] * d[0]) <= 0.03 && Math.hypot(n[0], n[1]) <= 12; }).reduce((t, k) => { const u = segs[k][0] * d[0] + segs[k][1] * d[1]; return t.some(v => Math.abs(v - u) < 0.1) ? t : [...t, u]; }, []).length >= 3; };
  const long = i => { const s = segs[i]; return Math.hypot(s[2] - s[0], s[3] - s[1]) >= minRun; }, rowD = new Set(D.filter(lineUp));
  const ok = new Set(D.filter(i => rowD.has(i) || long(i) && (ends(i).some(p => wallEnd(i, p[0], p[1])) || chained(i))));
  if (all) return [...ok];
  D.forEach(i => { if (!ok.has(i)) return; const s = segs[i], L = Math.hypot(s[2] - s[0], s[3] - s[1]), ux = (s[2] - s[0]) / L, uy = (s[3] - s[1]) / L;
    /* 両側の区画がちがう所の長さ */
    const nx = -uy, ny = ux, runs = new Map(); const n = Math.max(4, Math.round(L / 0.25));
    for (let j = 0; j < n; j++) { const q = (j + 0.5) / n, x = s[0] + (s[2] - s[0]) * q, y = s[1] + (s[3] - s[1]) * q;
      const a = faceAt(x + nx * 0.15, y + ny * 0.15), b = faceAt(x - nx * 0.15, y - ny * 0.15); if (!a || !b || a === b) continue;
      const key = a.i < b.i ? a.i + '|' + b.i : b.i + '|' + a.i; runs.set(key, (runs.get(key) || 0) + L / n); }
    if ([...runs.values()].some(v => v >= (rowD.has(i) ? 0.8 : minRun))) out.push(i); });
  return out;
}
