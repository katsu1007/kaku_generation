/* 壁で囲まれた中を、机・椅子の線を越えて1つの部屋の床にする（かつ「壁の内側は全部床」・N2 の事務所の机の島・2026-12-16）。画面に触らない。
 *
 * 机がずらっと並ぶ事務所では、机・椅子の線で床が細かく割れ、通路はどの区画にも入らず、まわりの大きい区画の「穴」になる。
 * 大きい区画 W（100〜600㎡。机の並ぶ広い所。更衣室の奥のシャワー室などはまとめない）のまわり・穴に、名前・便器の無い区画が 4 つ以上ある時だけ見る。
 * 壁（平行な線が 6〜40cm 離れて並ぶ 2 本線）と扉、残す区画（名前・便器・手で囲んだ・200㎡ 超）だけを仕切りにして、W から床を広げる。
 *   幅 90cm 未満の通り道（扉の開口・壁のすき間）は越えない（仕切りから 45cm を超える所だけで広げて、45cm 戻す）。
 *   W の外の四角の外へは広げない。外へ漏れようとした所が 0.5㎡ を超える時・700㎡ を超える時は、壁が閉じていないとみて何もしない。
 * 広げた床に中の半分以上が入った区画（名前・便器の無い 200㎡ 以下。外への扉があっても、W との間に壁・扉が無ければ同じ部屋）が 4 つ以上あれば W にまとめる。
 * 輪郭・広さは、広げた床と、まとめた区画の元の形を合わせた所から出す（元より床を減らさない。N1 の貸室の窓ぎわ）。
 * 床を広げた後、壁ぎわの細長い家具（棚・カウンター）の下と、柱・壁の角の取り残し（横にも縦にも 50cm 以内で床に届くマス）も床にする。
 * 穴は、残す区画か水まわりの器具が入る物だけ穴のまま（ほかは床）。元の区画は split に覚える（「分ける」で戻せる）。
 * レイヤー名・案件名・区画の番号・座標では決めない。
 * 返す物：{ faces, open, merged: [{ i, from }], split } */
import { loopsOf, bridge, keepEdgeRuns } from './floorfill.js';
import { liveOpen } from './openkeys.js';

const pip = (x, y, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
/* マスの真ん中が形 P の中にあるマスを、行ごとにまとめて回す（pip と同じ式で交わりを出すので、1マスずつ pip で調べたのと同じ結果。速さのため・2026-12-22） */
const scanCells = (P, ox, oy, cs, GW, x0, x1, y0, y1, fn) => { const xs = [];
  for (let y = y0; y <= y1; y++) { const yc = oy + (y + 0.5) * cs; xs.length = 0;
    for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a[1] > yc) !== (b[1] > yc)) xs.push((b[0] - a[0]) * (yc - a[1]) / (b[1] - a[1]) + a[0]); }
    if (!xs.length) continue; xs.sort((u, v) => u - v);
    let p = 0; for (let x = x0; x <= x1; x++) { const xc = ox + (x + 0.5) * cs; while (p < xs.length && xs[p] <= xc) p++; if ((xs.length - p) & 1) fn(y * GW + x); } } };
const sArea = P => { let s = 0; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; };
const pArea = P => Math.abs(sArea(P));
const pLen = P => { let s = 0; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; s += Math.hypot(b[0] - a[0], b[1] - a[1]); } return s; };
const bbOf = P => { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; P.forEach(p => { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); }); return [x0, y0, x1, y1]; };
const r3 = v => Math.round(v * 1000) / 1000, r2 = v => Math.round(v * 100) / 100;
const ctr = f => Number.isFinite(f.cx) ? [f.cx, f.cy] : [f.poly.reduce((t, q) => t + q[0], 0) / f.poly.length, f.poly.reduce((t, q) => t + q[1], 0) / f.poly.length];

/* 壁の線：平行（向きの差 3° 以内）な線が 6〜40cm 離れて、短い方の半分以上（または 50cm 以上）重なって並ぶ線 */
export function wallSegs(segs = [], box = null) {
  const S = [];
  segs.forEach((s, k) => { if (!s) return; const L = Math.hypot(s[2] - s[0], s[3] - s[1]); if (L < 0.25) return;
    if (box && (Math.max(s[0], s[2]) < box[0] || Math.min(s[0], s[2]) > box[2] || Math.max(s[1], s[3]) < box[1] || Math.min(s[1], s[3]) > box[3])) return;
    S.push({ k, s, L, ux: (s[2] - s[0]) / L, uy: (s[3] - s[1]) / L }); });
  const C = 0.5, G = new Map(), key = (x, y) => x * 100003 + y;
  S.forEach((o, j) => { const n = Math.max(1, Math.ceil(o.L / C)); const seen = new Set();
    for (let t = 0; t <= n; t++) { const x = Math.floor((o.s[0] + (o.s[2] - o.s[0]) * t / n) / C), y = Math.floor((o.s[1] + (o.s[3] - o.s[1]) * t / n) / C);
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) { const kk = key(x + dx, y + dy); if (seen.has(kk)) continue; seen.add(kk); let a = G.get(kk); if (!a) G.set(kk, a = []); a.push(j); } } });
  const wall = new Set();
  S.forEach((o, j) => { if (wall.has(o.k)) return; const n = Math.max(1, Math.ceil(o.L / C)), cand = new Set();
    for (let t = 0; t <= n; t++) { const x = Math.floor((o.s[0] + (o.s[2] - o.s[0]) * t / n) / C), y = Math.floor((o.s[1] + (o.s[3] - o.s[1]) * t / n) / C); (G.get(key(x, y)) || []).forEach(m => cand.add(m)); }
    for (const m of cand) { if (m === j) continue; const q = S[m];
      if (Math.abs(o.ux * q.uy - o.uy * q.ux) > 0.05) continue;
      const d1 = Math.abs((q.s[0] - o.s[0]) * -o.uy + (q.s[1] - o.s[1]) * o.ux), d2 = Math.abs((q.s[2] - o.s[0]) * -o.uy + (q.s[3] - o.s[1]) * o.ux);
      if (Math.min(d1, d2) < 0.06 || Math.max(d1, d2) > 0.4) continue;
      const t1 = (q.s[0] - o.s[0]) * o.ux + (q.s[1] - o.s[1]) * o.uy, t2 = (q.s[2] - o.s[0]) * o.ux + (q.s[3] - o.s[1]) * o.uy;
      const ov = Math.min(o.L, Math.max(t1, t2)) - Math.max(0, Math.min(t1, t2));
      if (ov >= Math.min(0.5, 0.5 * Math.min(o.L, q.L))) { wall.add(o.k); wall.add(q.k); break; } } });
  return wall;
}

export function wallFill({ faces = [], segs = [], open = {}, fixtures = [], furn = [], cs = 0.05, why = null } = {}) {
  const F = (faces || []).filter(f => f && Number.isInteger(f.i) && f.poly && f.poly.length >= 3 && f.area > 0);
  const none = { faces, open, merged: [], split: {} };
  if (F.length < 5 || !segs.length) return none;
  const wet = (fixtures || []).filter(x => x && x.b && x.t !== 'other').map(x => [(x.b[0] + x.b[2]) / 2, (x.b[1] + x.b[3]) / 2]);
  const wc = (fixtures || []).filter(x => x && x.b && /^(toilet|urinal|slop)$/.test(x.t)).map(x => [(x.b[0] + x.b[2]) / 2, (x.b[1] + x.b[3]) / 2]);
  const hasDoor = f => (open[String(f.i)] || []).some(r => r && r.ty === 'd');
  const named = f => !!String(f.name || '').trim();
  const hasWc = f => wc.some(c => pip(c[0], c[1], f.poly));
  const bb = new Map(F.map(f => [f, bbOf(f.poly)]));
  const keep = f => f.hand || f.roomClose || named(f) || hasWc(f) || f.area > 200;   /* roomClose：線と扉で閉じた部屋（js/roomclose.js） */
  const doors = []; Object.values(open || {}).forEach(rs => (rs || []).forEach(r => { if (r && r.ty === 'd' && r.a && r.b) doors.push([r.a[0], r.a[1], r.b[0], r.b[1]]); }));
  const taken = new Set(), out = [], merged = [], split = {}, op = liveOpen(faces, open);
  let next = Math.max(0, ...F.map(f => f.i)) + 1;
  for (const W of [...F].sort((a, b) => b.area - a.area)) {
    if (taken.has(W) || W.hand || W.area < 100 || W.area > 600) continue;   /* 机の並ぶ広い所だけ（更衣室の奥のシャワー室などをまとめない）。広い区画の中の「便器」は椅子の見間違いのことがある（N2）ので見ない */
    const b = bb.get(W);
    /* W のまわり・穴にある、まとめられそうな区画 */
    const near = F.filter(o => o !== W && !taken.has(o) && !keep(o) && (() => { const c = ctr(o); return c[0] >= b[0] && c[0] <= b[2] && c[1] >= b[1] && c[1] <= b[3] && !pip(c[0], c[1], W.poly); })());
    if (near.length < 4) continue;
    const ox = b[0] - 1, oy = b[1] - 1, GW = Math.ceil((b[2] - b[0] + 2) / cs), GH = Math.ceil((b[3] - b[1] + 2) / cs);
    if (GW * GH > 6e6) continue;
    const X = x => Math.floor((x - ox) / cs), Y = y => Math.floor((y - oy) / cs);
    const g = new Uint8Array(GW * GH);   /* 0＝床になれる・1＝壁・扉・2＝残す区画 */
    const fillPoly = (P, v) => { const q = bbOf(P), x0 = Math.max(0, X(q[0])), x1 = Math.min(GW - 1, X(q[2])), y0 = Math.max(0, Y(q[1])), y1 = Math.min(GH - 1, Y(q[3]));
      scanCells(P, ox, oy, cs, GW, x0, x1, y0, y1, k => { if (!g[k]) g[k] = v; }); };
    const box = [ox, oy, ox + GW * cs, oy + GH * cs];
    const barrier = F.filter(o => o !== W && (taken.has(o) || keep(o)) && (() => { const q = bb.get(o); return q[2] >= box[0] && q[0] <= box[2] && q[3] >= box[1] && q[1] <= box[3]; })());
    barrier.forEach(o => fillPoly(o.poly, 2));
    const WS = wallSegs(segs, box);
    const line = s => { const L = Math.hypot(s[2] - s[0], s[3] - s[1]), n = Math.max(1, Math.ceil(L / (cs * 0.4)));
      for (let k = 0; k <= n; k++) { const x = X(s[0] + (s[2] - s[0]) * k / n), y = Y(s[1] + (s[3] - s[1]) * k / n); if (x >= 0 && y >= 0 && x < GW && y < GH && g[y * GW + x] !== 2) g[y * GW + x] = 1; } };
    WS.forEach(k => line(segs[k]));
    doors.forEach(line);
    /* W の中から床を広げる */
    const seeds = []; { const x0 = Math.max(0, X(b[0])), x1 = Math.min(GW - 1, X(b[2])), y0 = Math.max(0, Y(b[1])), y1 = Math.min(GH - 1, Y(b[3]));
      scanCells(W.poly, ox, oy, cs, GW, x0, x1, y0, y1, k => { if (!g[k]) seeds.push(k); }); }
    if (!seeds.length) continue;
    /* 幅 90cm 未満の通り道（扉の開口・壁のすき間）は越えない：仕切りからの距離が 45cm を超えるマスだけで広げ、後で 45cm 戻す */
    const N = GW * GH, dist = new Float32Array(N);
    for (let k = 0; k < N; k++) dist[k] = g[k] ? 0 : 1e9;
    for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) { const k = y * GW + x; if (!dist[k]) continue; let d = dist[k];
      if (x > 0) d = Math.min(d, dist[k - 1] + 1); if (y > 0) { d = Math.min(d, dist[k - GW] + 1); if (x > 0) d = Math.min(d, dist[k - GW - 1] + 1.414); if (x < GW - 1) d = Math.min(d, dist[k - GW + 1] + 1.414); } dist[k] = d; }
    for (let y = GH - 1; y >= 0; y--) for (let x = GW - 1; x >= 0; x--) { const k = y * GW + x; if (!dist[k]) continue; let d = dist[k];
      if (x < GW - 1) d = Math.min(d, dist[k + 1] + 1); if (y < GH - 1) { d = Math.min(d, dist[k + GW] + 1); if (x < GW - 1) d = Math.min(d, dist[k + GW + 1] + 1.414); if (x > 0) d = Math.min(d, dist[k + GW - 1] + 1.414); } dist[k] = d; }
    const rr = 0.45 / cs;
    /* 床は W の外の四角（＋5cm）の外へは広げない（外壁が2本線で描かれていない所から外へ漏れても、外は足さない）。漏れた量は数える */
    const xa = X(b[0] - 0.05), xb = X(b[2] + 0.05), ya = Y(b[1] - 0.05), yb = Y(b[3] + 0.05);
    const inBox = k => { const x = k % GW, y = (k / GW) | 0; return x >= xa && x <= xb && y >= ya && y <= yb; };
    const core = new Uint8Array(N), cq = [];
    seeds.forEach(k => { if (dist[k] > rr) { core[k] = 1; cq.push(k); } });
    let leak = 0;
    for (let h = 0; h < cq.length; h++) { const k = cq[h];
      for (const k2 of [k - 1, k + 1, k - GW, k + GW]) { if (k2 < 0 || k2 >= N || core[k2] || dist[k2] <= rr) continue; if (!inBox(k2)) { leak++; continue; } core[k2] = 1; cq.push(k2); } }
    /* 戻す：芯から 45cm 以内の、仕切りでないマス。W の中のマスは全部入れる */
    const R = new Uint8Array(N), q = [], dd = new Float32Array(N).fill(1e9);
    cq.forEach(k => { R[k] = 1; dd[k] = 0; q.push(k); });
    for (let h = 0; h < q.length; h++) { const k = q[h];
      for (const k2 of [k - 1, k + 1, k - GW, k + GW]) { if (k2 < 0 || k2 >= N || R[k2] || g[k2] || !inBox(k2)) continue; const d2 = dd[k] + 1; if (d2 > rr + 1) continue; dd[k2] = d2; R[k2] = 1; q.push(k2); } }
    seeds.forEach(k => { if (!R[k]) { R[k] = 1; q.push(k); } });
    /* 壁ぎわの細長い家具（棚・カウンター。幅 30〜70cm・長さが幅の2倍以上）の下と、その手前のすき間も床にする（N2 の窓ぎわの棚。棚の手前の2本線を壁と見てしまう） */
    for (const fu of furn || []) { if (!fu || !fu.closed || !fu.b || fu.n > 40) continue; const fb = fu.b, w = fb[2] - fb[0], h = fb[3] - fb[1], sh = Math.min(w, h), lo = Math.max(w, h);
      if (sh < 0.3 || sh > 0.7 || lo < sh * 2 || fb[0] < b[0] - 0.7 || fb[2] > b[2] + 0.7 || fb[1] < b[1] - 0.7 || fb[3] > b[3] + 0.7) continue;
      const hor = w >= h, A = hor ? [fb[0], fb[2]] : [fb[1], fb[3]], C = hor ? [fb[1], fb[3]] : [fb[0], fb[2]];
      const at = (u, v) => { const x = X(hor ? u : v), y = Y(hor ? v : u); return x >= 0 && y >= 0 && x < GW && y < GH ? y * GW + x : -1; };
      const frac = (v0, v1) => { let n = 0, m = 0; for (let u = A[0] + cs / 2; u < A[1]; u += cs) for (let v = v0; v <= v1; v += cs) { const k = at(u, v); if (k < 0) continue; n++; if (R[k]) m++; } return n ? m / n : 0; };
      const lowF = frac(C[0] - 0.3, C[0] - 0.05), highF = frac(C[1] + 0.05, C[1] + 0.3);
      if (Math.max(lowF, highF) < 0.25 || Math.min(lowF, highF) > 0.05) continue;
      { const far = lowF > highF ? [C[1] + 0.05, C[1] + 0.25] : [C[0] - 0.25, C[0] - 0.05]; let n = 0, m = 0; for (let u = A[0] + cs / 2; u < A[1]; u += cs) for (let v = far[0]; v <= far[1]; v += cs) { const k = at(u, v); if (k < 0) continue; n++; if (g[k] === 2) m++; } if (n && m > n * 0.05) continue; }
      /* 手前（床の側 30cm）から奥へ、家具の奥半分にある線（奥の壁）の手前までを床にする */
      const fr = lowF > highF ? -1 : 1, back = fr < 0 ? C[1] : C[0], front = fr < 0 ? C[0] : C[1];
      for (let u = A[0] + cs / 2; u < A[1]; u += cs) { const col = [];
        for (let v = front + fr * 0.3; fr < 0 ? v < back : v > back; v -= fr * cs) { const k = at(u, v); if (k < 0 || g[k] === 2) break; if (g[k] === 1 && Math.abs(v - back) < sh / 2) break; if (!R[k]) col.push(k); }
        col.forEach(k => { R[k] = 1; q.push(k); }); } }
    /* 角の取り残し：横にも縦にも 50cm 以内で床に届く、床でないマスを床にする（柱・壁の角が斜めに欠ける所。エレベーターの中・机の間のように、片方の向きでしか床に届かない所は入れない） */
    { const reach = 0.5 / cs, add = [];
      const hit = (k, dk, sx) => { let x = k % GW; for (let t = 1; t <= reach; t++) { const k2 = k + dk * t; x += sx; if (k2 < 0 || k2 >= N || x < 0 || x >= GW) return false; if (R[k2]) return true; if (g[k2]) return false; } return false; };
      for (let k = 0; k < N; k++) { if (R[k] || g[k] || !inBox(k)) continue; if ((hit(k, 1, 1) || hit(k, -1, -1)) && (hit(k, GW, 0) || hit(k, -GW, 0))) add.push(k); }
      add.forEach(k => { R[k] = 1; q.push(k); }); }
    const wPA = pArea(W.poly), rA = q.length * cs * cs;
    const rep = { W: W.i, area: r2(W.area), poly: r2(wPA), near: near.length, filled: r2(rA), leak };
    if (leak * cs * cs > 0.5 || rA > 700) { if (why) why.push({ ...rep, skipped: rA > 700 ? 'tooBig' : 'leak' }); continue; }
    /* 床に入った区画：中のマスの半分以上が床 */
    const abs = near.filter(o => { const q2 = bb.get(o); let n = 0, m = 0; const st = Math.max(cs, Math.sqrt((q2[2] - q2[0]) * (q2[3] - q2[1]) / 200));
      for (let x = q2[0] + st / 2; x < q2[2]; x += st) for (let y = q2[1] + st / 2; y < q2[3]; y += st) { if (!pip(x, y, o.poly)) continue; n++; const xx = X(x), yy = Y(y); if (xx >= 0 && yy >= 0 && xx < GW && yy < GH && R[yy * GW + xx]) m++; }
      return n && m >= n * 0.5; });
    if (abs.length < 4) { if (why) why.push({ ...rep, abs: abs.length, skipped: 'few' }); continue; }
    /* 床の輪郭：床のマスと、それに接する壁のマス（壁の面まで） */
    const mask = new Uint8Array(GW * GH); for (let h = 0; h < q.length; h++) mask[q[h]] = 1;
    /* まとめた区画と W の中は、床が届かなかった所（窓台の2本線と壁の間など）も床に入れる（元の区画より床を減らさない） */
    for (const o of [W, ...abs]) { const q2 = bbOf(o.poly), x0 = Math.max(0, X(q2[0])), x1 = Math.min(GW - 1, X(q2[2])), y0 = Math.max(0, Y(q2[1])), y1 = Math.min(GH - 1, Y(q2[3]));
      scanCells(o.poly, ox, oy, cs, GW, x0, x1, y0, y1, k => { if (!mask[k] && g[k] !== 2) mask[k] = 1; }); }
    for (let h = 0; h < q.length; h++) { const k = q[h]; for (const k2 of [k - 1, k + 1, k - GW, k + GW]) if (g[k2] === 1) mask[k2] = 1; }
    const loops = loopsOf(mask, GW, GH, ox, oy, cs); if (!loops.length) continue;
    const outer = loops.reduce((m, l) => Math.abs(l.a) > Math.abs(m.a) ? l : m, loops[0]);
    const keepHole = h => barrier.some(o => { const c = ctr(o); return pip(c[0], c[1], h.P); }) || wet.some(c => pip(c[0], c[1], h.P));
    const holes = loops.filter(l => l !== outer && Math.sign(l.a) !== Math.sign(outer.a) && pip(l.P[0][0], l.P[0][1], outer.P) && keepHole(l));
    let P = outer.P; if (sArea(P) < 0) P = P.slice().reverse();
    const HP = holes.map(h => sArea(h.P) > 0 ? h.P.slice().reverse() : h.P);
    const area = pArea(P) - HP.reduce((s, h) => s + pArea(h), 0);
    const ring = HP.length ? bridge(P, HP) : P;
    const i = next++, mem = [W, ...abs], keepOpen = {}, runs = [];
    mem.forEach(f => { taken.add(f); const k = String(f.i); if (op[k]) { keepOpen[k] = op[k]; runs.push(...op[k]); } delete op[k]; });
    /* 開口：W とまとめた区画の開口のうち、新しい部屋のふち（外まわり・残した穴）にある物を残す。前は W の分だけ残して、まとめた区画の外へのドアが消え、部屋の中になった開口は残っていた（2026-12-19） */
    { const kr = keepEdgeRuns(runs, [P, ...HP]); if (kr.length) op[String(i)] = kr; }
    let sx = 0, sy = 0; P.forEach(p => { sx += p[0]; sy += p[1]; });
    const nf = { ...W, i, poly: ring.map(p => [r3(p[0]), r3(p[1])]), area: r2(area), peri: r3(pLen(P)), cx: r3(sx / P.length), cy: r3(sy / P.length), merged: mem.map(f => f.i), islands: abs.length, wallFill: { from: mem.map(f => f.i), before: r2(W.area + abs.reduce((s, f) => s + f.area, 0)) } };
    if (!pip(nf.cx, nf.cy, nf.poly)) { const k = q[(q.length / 2) | 0]; nf.cx = r3(ox + ((k % GW) + 0.5) * cs); nf.cy = r3(oy + (((k / GW) | 0) + 0.5) * cs); }
    delete nf.floor;
    out.push(nf); merged.push({ i, from: mem.map(f => f.i) }); split[i] = { faces: mem, open: keepOpen };
    if (why) why.push({ ...rep, abs: abs.length, absA: r2(abs.reduce((s, f) => s + f.area, 0)), area2: r2(area), i });
  }
  if (!merged.length) return none;
  return { faces: (faces || []).filter(f => !taken.has(f)).concat(out), open: op, merged, split };
}
