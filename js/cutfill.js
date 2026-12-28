/* 線の無い所でまっすぐ切れている部屋を、その先の壁まで延ばす（ホテルの客室。ソファと敷物のまわりの床がまるごと抜けていた・2026-12-28）。画面に触らない。
 *
 * 読み取りは、壁の端どうしを見えない線でふさいで区画を分ける。部屋の中に向いた壁の端（窓の袖壁・間仕切りの端）があると、部屋の途中で切れることがある。
 * 切れた先が家具の線で細かく割れていると、そこはどの区画にも入らず、床の㎡が足りなくなる。
 *
 * 名前のある 6㎡ 以上の区画の、上下左右の1辺ずつを見て、次が全部そろった時だけ延ばす。
 *   ・そのふちに線が無い（ふちの 2割以下。寸法線・家具として外した線があっても「ある」と見る）
 *   ・その先 0.3〜1.5m に、ふちの幅の 9割以上を通る線（壁）がある
 *   ・両わきの壁の線が、その壁まで続いている（7割以上）
 *   ・延ばす所に、ほかの区画・水まわりの器具・ほかの部屋の名前が無い
 *   ・足す広さが、元の区画の 4割以下
 * 対象外の区画（skip：建物の外・PS・階段など）は延ばさない。
 * 延ばす所は、ふちの幅の中で、どの区画にも入っていない所ぜんぶ（家具の下も床）。元の区画は split に覚える（「分ける」で戻せる）。
 * 返す物：{ faces, open, merged: [{ i, from, add }], split } */
import { loopsOf, bridge, keepEdgeRuns } from './floorfill.js';
import { liveOpen } from './openkeys.js';
import { isRoomName } from './reader2/text.js';

const sArea = P => { let s = 0; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; };
const pLen = P => { let s = 0; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; s += Math.hypot(b[0] - a[0], b[1] - a[1]); } return s; };
const pip = (x, y, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
const r3 = v => Math.round(v * 1000) / 1000, r2 = v => Math.round(v * 100) / 100;
/* 区間の集まりが [a, b] をどれだけ覆うか（0〜1） */
const cover = (R, a, b) => { if (b - a < 1e-6) return 0; let s = 0, at = a; R.map(q => [Math.max(a, q[0]), Math.min(b, q[1])]).filter(q => q[1] > q[0]).sort((p, q) => p[0] - q[0]).forEach(q => { const lo = Math.max(at, q[0]); if (q[1] > lo) { s += q[1] - lo; at = q[1]; } }); return s / (b - a); };

export function cutFill({ faces = [], segs = [], ign = [], open = {}, fixtures = [], texts = [], skip = () => false, cs = 0.03, why = null } = {}) {
  const none = { faces, open, merged: [], split: {} }, F = (faces || []).filter(f => f && Number.isInteger(f.i) && f.poly && f.poly.length >= 3 && f.area > 0);
  if (!F.length || !segs.length) return none;
  /* H[0]：横の線 [x0, x1, y]、H[1]：縦の線 [y0, y1, x] */
  const lines = S => [0, 1].map(u => (S || []).filter(s => s && Math.abs(s[1 - u] - s[3 - u]) <= 0.004 && Math.abs(s[u] - s[u + 2]) >= 0.05).map(s => [Math.min(s[u], s[u + 2]), Math.max(s[u], s[u + 2]), (s[1 - u] + s[3 - u]) / 2]));
  const L = lines(segs), LI = lines(ign), wet = (fixtures || []).filter(x => x && x.b && /^(toilet|urinal|counter|sink|slop|bath|trough|kitchen)$/.test(x.t)).map(x => [(x.b[0] + x.b[2]) / 2, (x.b[1] + x.b[3]) / 2]);
  const out = [], merged = [], split = {}, gone = new Set(), op = liveOpen(faces, open); let next = Math.max(...F.map(f => f.i)) + 1;
  for (const f of F.filter(f => !f.hand && !skip(f.i) && f.area >= 6 && String(f.name || '').trim()).sort((a, b) => b.area - a.area)) {
    const P0 = f.poly, adds = [];
    for (const u of [0, 1]) for (const sg of [1, -1]) {   // u：ふちの向き（0＝横のふち）、sg：外がわの向き
      const v = 1 - u, E = [];
      for (let i = 0; i < P0.length; i++) { const a = P0[i], b = P0[(i + 1) % P0.length]; if (Math.abs(a[v] - b[v]) > 0.03 || Math.abs(a[u] - b[u]) < 0.2) continue;
        const lo = Math.min(a[u], b[u]), hi = Math.max(a[u], b[u]), c = (a[v] + b[v]) / 2, q = [0, 0]; q[u] = (lo + hi) / 2; q[v] = c + sg * 0.04; const q2 = q.slice(); q2[v] = c - sg * 0.04;
        if (pip(q[0], q[1], P0) || !pip(q2[0], q2[1], P0)) continue;
        if (cover([...L[u], ...LI[u]].filter(l => Math.abs(l[2] - c) <= 0.06), lo + 0.03, hi - 0.03) <= 0.2) E.push([lo, hi, c]); }
      if (!E.length) continue;
      const far = E.reduce((m, e) => sg * e[2] > sg * m ? e[2] : m, E[0][2]), G = E.filter(e => Math.abs(e[2] - far) <= 0.2), u0 = Math.min(...G.map(e => e[0])), u1 = Math.max(...G.map(e => e[1])), near = G.reduce((m, e) => sg * e[2] < sg * m ? e[2] : m, far);
      if (u1 - u0 < 1.5) continue;
      const wall = [...new Set(L[u].filter(l => sg * (l[2] - far) >= 0.3 && sg * (l[2] - far) <= 1.5 && l[1] > u0 && l[0] < u1).map(l => l[2]))].sort((a, b) => sg * (a - b)).find(c => cover(L[u].filter(l => Math.abs(l[2] - c) <= 0.02), u0, u1) >= 0.9);
      if (wall == null) continue;
      const side = c => cover(L[v].filter(l => Math.abs(l[2] - c) <= 0.06), Math.min(far, wall), Math.max(far, wall));
      if (side(u0) < 0.7 || side(u1) < 0.7) { if (why) why.push({ i: f.i, stop: '両わき', s: [side(u0), side(u1)] }); continue; }
      const R = [0, 0, 0, 0]; R[u] = u0; R[u + 2] = u1; R[v] = Math.min(near, wall); R[v + 2] = Math.max(near, wall);
      const inR = (x, y) => x > R[0] && x < R[2] && y > R[1] && y < R[3];
      if (wet.some(c => inR(c[0], c[1])) || (texts || []).some(t => t && inR(t.x, t.y) && isRoomName(t.t))) { if (why) why.push({ i: f.i, stop: '器具か名前' }); continue; }
      adds.push({ R, u, v, u0, u1, wall, sg }); }
    if (!adds.length) continue;
    const xs = P0.map(p => p[0]), ys = P0.map(p => p[1]), ox = Math.min(...xs) - 1.6, oy = Math.min(...ys) - 1.6, W = Math.ceil((Math.max(...xs) + 1.6 - ox) / cs), H = Math.ceil((Math.max(...ys) + 1.6 - oy) / cs); if (W * H > 4e6) continue;
    const mask = new Uint8Array(W * H), at = (x, y) => [ox + (x + 0.5) * cs, oy + (y + 0.5) * cs]; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const q = at(x, y); if (pip(q[0], q[1], P0)) mask[y * W + x] = 1; }
    const others = [...F.filter(o => o !== f && !gone.has(o.i)), ...out], n0 = mask.reduce((s, m) => s + m, 0); let n = 0;
    for (const A of adds) { const seed = [], inBand = q => q[A.u] > A.u0 && q[A.u] < A.u1, seen = new Uint8Array(W * H); let hit = 0, tot = 0; const add = [];
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const k = y * W + x, q = at(x, y); if (!(q[0] > A.R[0] && q[0] < A.R[2] && q[1] > A.R[1] && q[1] < A.R[3]) || mask[k]) continue; tot++; if (others.some(o => pip(q[0], q[1], o.poly))) hit++; else { seed.push(k); seen[k] = 1; } }
      if (!tot || hit > tot * 0.03) { if (why) why.push({ i: f.i, stop: 'ほかの区画', hit: hit / tot }); continue; }
      /* 切れ目より部屋の側で、どの区画にも入っていない所（敷物・ソファの下）へも続ける */
      for (let h = 0; h < seed.length; h++) { const k = seed[h]; add.push(k); const x = k % W, y = (k / W) | 0; for (const [xx, yy] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) { const kk = yy * W + xx; if (xx < 0 || yy < 0 || xx >= W || yy >= H || seen[kk] || mask[kk]) continue; const q = at(xx, yy); if (!inBand(q) || A.sg * (q[A.v] - A.wall) > 0) continue; seen[kk] = 1; if (!others.some(o => pip(q[0], q[1], o.poly))) seed.push(kk); } }
      if (add.length > n0 * 0.4) { if (why) why.push({ i: f.i, stop: '広すぎ', add: add.length * cs * cs }); continue; }
      add.forEach(k => { mask[k] = 1; }); n += add.length; }
    if (!n) continue;
    const loops = loopsOf(mask, W, H, ox, oy, cs); if (!loops.length) continue;
    const outer = loops.reduce((m, l) => Math.abs(l.a) > Math.abs(m.a) ? l : m, loops[0]); let P = outer.P; if (sArea(P) < 0) P = P.slice().reverse();
    const holes = loops.filter(l => l !== outer && Math.sign(l.a) !== Math.sign(outer.a) && pip(l.P[0][0], l.P[0][1], outer.P)).map(h => sArea(h.P) > 0 ? h.P.slice().reverse() : h.P), ring = holes.length ? bridge(P, holes) : P;
    const i = next++, k = String(f.i), keep = {}; if (op[k]) { keep[k] = op[k]; const kr = keepEdgeRuns(op[k], [P, ...holes]); if (kr.length) op[String(i)] = kr; delete op[k]; }
    const add = r2(n * cs * cs), nf = { ...f, i, poly: ring.map(p => [r3(p[0]), r3(p[1])]), area: r2(f.area + add), peri: r3(pLen(P)), merged: [f.i], cutFill: { add } }; delete nf.floor;
    gone.add(f.i); out.push(nf); merged.push({ i, from: [f.i], add }); split[i] = { faces: [f], open: keep };
  }
  return merged.length ? { faces: (faces || []).filter(f => !gone.has(f.i)).concat(out), open: op, merged, split } : none;
}
