/* 大きい部屋と窓・外壁の間の小さい所（窓台の帯・窓ぎわの棚の箱）を、その部屋の床に足す（N1 の事務所の窓ぎわ・かつの指摘・2026-12-16）。画面に触らない。
 *
 * 窓ぎわの棚の上と窓の線の間の細い帯が別の区画になったり、棚1つ分の箱がどの区画にも入らなかったりする。
 * 区画に入っていない所と、名前の無い小さい区画（1.5㎡ 以下）を合わせたかたまりのうち、次の物だけを、となりの大きい区画（20㎡ 以上）に足す。
 *   ・広さ 2㎡ 以下で、まわりの四角の端に届かない。外（窓の外など）に線をはさんで面するか、そういう所に続く（部屋の中の棚・机の下は見ない）
 *   ・線を1本はさんだとなりにある区画のうち、7割以上が同じ大きい区画（となりの部屋が1つだけ。部屋と部屋の間の壁の中は入らない）
 *   ・厚み 25cm 以上（2本線の壁の中は入らない）、細長い（長さが幅の 1.8 倍以上。柱の四角は入らない）
 *   ・水まわりの器具が中に無い
 * 元の区画は split に覚える（「分ける」で戻せる）。レイヤー名・案件名・区画の番号・座標では決めない。
 * 返す物：{ faces, open, merged: [{ i, from, add }], split } */
import { loopsOf, bridge } from './floorfill.js';

const sArea = P => { let s = 0; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; };
const pArea = P => Math.abs(sArea(P));
const pLen = P => { let s = 0; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; s += Math.hypot(b[0] - a[0], b[1] - a[1]); } return s; };
const bbOf = P => { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; P.forEach(p => { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); }); return [x0, y0, x1, y1]; };
const pip = (x, y, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
const r3 = v => Math.round(v * 1000) / 1000, r2 = v => Math.round(v * 100) / 100;

/* 多角形の中のマスに v を入れる（横の線で切る。only の値のマスだけ） */
function fillScan(g, GW, GH, ox, oy, cs, P, v, only = null) {
  const b = bbOf(P), y0 = Math.max(0, Math.floor((b[1] - oy) / cs)), y1 = Math.min(GH - 1, Math.floor((b[3] - oy) / cs));
  for (let y = y0; y <= y1; y++) { const yy = oy + (y + 0.5) * cs, xs = [];
    for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], c = P[j]; if ((a[1] > yy) !== (c[1] > yy)) xs.push((c[0] - a[0]) * (yy - a[1]) / (c[1] - a[1]) + a[0]); }
    xs.sort((p, q) => p - q);
    for (let k = 0; k + 1 < xs.length; k += 2) { const xa = Math.max(0, Math.ceil((xs[k] - ox) / cs - 0.5)), xb = Math.min(GW - 1, Math.floor((xs[k + 1] - ox) / cs - 0.5));
      for (let x = xa; x <= xb; x++) { const kk = y * GW + x; if (only === null || only.includes(g[kk])) g[kk] = v; } } }
}

export function edgeFill({ faces = [], segs = [], open = {}, fixtures = [], cs = 0.05, why = null } = {}) {
  const F = (faces || []).filter(f => f && Number.isInteger(f.i) && f.poly && f.poly.length >= 3 && f.area > 0);
  const none = { faces, open, merged: [], split: {} };
  if (F.length < 2 || !segs.length) return none;
  const wet = (fixtures || []).filter(x => x && x.b && x.t !== 'other').map(x => [(x.b[0] + x.b[2]) / 2, (x.b[1] + x.b[3]) / 2]);
  const named = f => !!String(f.name || '').trim();
  const bb = new Map(F.map(f => [f, bbOf(f.poly)]));
  const isSmall = f => !f.hand && !named(f) && f.area <= 1.5;
  const taken = new Set(), out = [], merged = [], split = {}, op = { ...open };
  let next = Math.max(0, ...F.map(f => f.i)) + 1;
  for (const B of F.filter(f => !f.hand && f.area >= 20).sort((a, b) => b.area - a.area)) {
    if (taken.has(B)) continue;
    const b = bb.get(B), ox = b[0] - 0.8, oy = b[1] - 0.8, GW = Math.ceil((b[2] - b[0] + 1.6) / cs), GH = Math.ceil((b[3] - b[1] + 1.6) / cs), N = GW * GH;
    if (N > 6e6) continue;
    const box = [ox, oy, ox + GW * cs, oy + GH * cs], inBox = q => q[2] >= box[0] && q[0] <= box[2] && q[3] >= box[1] && q[1] <= box[3];
    /* 0＝区画の外・1＝線・2＝ほかの区画・3＝B・4＝小さい区画 */
    const g = new Uint8Array(N), near = F.filter(o => o !== B && !taken.has(o) && inBox(bb.get(o)));
    const smalls = near.filter(isSmall);
    near.filter(o => !isSmall(o)).forEach(o => fillScan(g, GW, GH, ox, oy, cs, o.poly, 2));
    fillScan(g, GW, GH, ox, oy, cs, B.poly, 3, [0]);
    const own = new Map();   /* 小さい区画のマス → 区画 */
    smalls.forEach(o => { fillScan(g, GW, GH, ox, oy, cs, o.poly, 5, [0]); const q = bb.get(o), xa = Math.max(0, Math.floor((q[0] - ox) / cs)), xb = Math.min(GW - 1, Math.floor((q[2] - ox) / cs)), ya = Math.max(0, Math.floor((q[1] - oy) / cs)), yb = Math.min(GH - 1, Math.floor((q[3] - oy) / cs));
      for (let y = ya; y <= yb; y++) for (let x = xa; x <= xb; x++) { const k = y * GW + x; if (g[k] === 5) { g[k] = 4; own.set(k, o); } } });
    for (const s of segs) { if (!s || Math.max(s[0], s[2]) < box[0] || Math.min(s[0], s[2]) > box[2] || Math.max(s[1], s[3]) < box[1] || Math.min(s[1], s[3]) > box[3]) continue;
      const L = Math.hypot(s[2] - s[0], s[3] - s[1]), n = Math.max(1, Math.ceil(L / (cs * 0.4)));
      for (let k = 0; k <= n; k++) { const x = Math.floor((s[0] + (s[2] - s[0]) * k / n - ox) / cs), y = Math.floor((s[1] + (s[3] - s[1]) * k / n - oy) / cs); if (x >= 0 && y >= 0 && x < GW && y < GH) { const kk = y * GW + x; if (g[kk] === 0 || g[kk] === 4) g[kk] = 1; } } }
    /* かたまり（区画の外か小さい区画のマス）に分ける。四角の端に届くかたまりは「外」 */
    const seen = new Uint8Array(N), ext = new Uint8Array(N), comps = [], addCells = [], from = new Set(), acc = new Uint8Array(N);
    for (let k0 = 0; k0 < N; k0++) { if (seen[k0] || (g[k0] !== 0 && g[k0] !== 4)) continue;
      const comp = [k0]; seen[k0] = 1; let edge = false;
      for (let h = 0; h < comp.length; h++) { const k = comp[h], x = k % GW, y = (k / GW) | 0;
        if (x === 0 || y === 0 || x === GW - 1 || y === GH - 1) edge = true;
        for (const [k2, ok] of [[k - 1, x > 0], [k + 1, x < GW - 1], [k - GW, y > 0], [k + GW, y < GH - 1]]) if (ok && !seen[k2] && (g[k2] === 0 || g[k2] === 4)) { seen[k2] = 1; comp.push(k2); } }
      if (edge) comp.forEach(k => { ext[k] = 1; }); else if (comp.length * cs * cs <= 2 && comp.length >= 4) comps.push(comp); }
    const nearTo = (comp, arr, r) => comp.some(k => { const x = k % GW, y = (k / GW) | 0; for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { const xx = x + dx, yy = y + dy; if (xx >= 0 && yy >= 0 && xx < GW && yy < GH && arr[yy * GW + xx]) return true; } return false; });
    let dB = null; const distB = () => { if (dB) return dB; dB = new Uint16Array(N).fill(65535);   /* B のマスからの距離（マス・8方向の近似） */
      for (let k = 0; k < N; k++) if (g[k] === 3) dB[k] = 0;
      for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) { const k = y * GW + x; let v = dB[k]; if (x > 0) v = Math.min(v, dB[k - 1] + 1); if (y > 0) { v = Math.min(v, dB[k - GW] + 1); if (x > 0) v = Math.min(v, dB[k - GW - 1] + 1); if (x < GW - 1) v = Math.min(v, dB[k - GW + 1] + 1); } dB[k] = v; }
      for (let y = GH - 1; y >= 0; y--) for (let x = GW - 1; x >= 0; x--) { const k = y * GW + x; let v = dB[k]; if (x < GW - 1) v = Math.min(v, dB[k + 1] + 1); if (y < GH - 1) { v = Math.min(v, dB[k + GW] + 1); if (x < GW - 1) v = Math.min(v, dB[k + GW + 1] + 1); if (x > 0) v = Math.min(v, dB[k + GW - 1] + 1); } dB[k] = v; }
      return dB; };
    const ok = comp => {
      /* となり：かたまりのふちのマスから上下左右へ、線を越えて（20cm まで）最初に当たる物。B か、ほかの区画か */
      let nB = 0, nO = 0; const inC = new Set(comp);
      for (const k of comp) { const x = k % GW, y = (k / GW) | 0;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { if (inC.has(k + dx + dy * GW)) continue;
          for (let t = 1; t <= 4; t++) { const xx = x + dx * t, yy = y + dy * t; if (xx < 0 || yy < 0 || xx >= GW || yy >= GH) break; const v = g[yy * GW + xx]; if (v === 1) continue; if (v === 3) nB++; else if (v === 2) nO++; break; } } }
      if (!nB || nB < (nB + nO) * 0.7) return false;
      /* B から離れすぎない（どのマスも B から 1m 以内。壁の中のすき間が遠くまで続いている時に、そこまで部屋にしない。0530 の事務所・2026-12-16） */
      const D = distB(); if (comp.some(k => D[k] > 20)) return false;
      /* 厚みと細長さ */
      let x0 = GW, x1 = 0, y0 = GH, y1 = 0; comp.forEach(k => { const x = k % GW, y = (k / GW) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); });
      const w = (x1 - x0 + 1) * cs, h = (y1 - y0 + 1) * cs, sh = Math.min(w, h), lo = Math.max(w, h);
      let thick = 0; { /* かたまりの中で、外から一番遠いマスまでの距離（マス） */
        const d = new Map(); const q = comp.filter(k => [k - 1, k + 1, k - GW, k + GW].some(k2 => !inC.has(k2))); q.forEach(k => d.set(k, 1));
        for (let hh = 0; hh < q.length; hh++) { const k = q[hh]; for (const k2 of [k - 1, k + 1, k - GW, k + GW]) if (inC.has(k2) && !d.has(k2)) { d.set(k2, d.get(k) + 1); q.push(k2); } }
        d.forEach(v => { if (v > thick) thick = v; }); }
      if (thick * 2 * cs < 0.25 || lo < sh * 1.8) return false;
      if (wet.some(c => { const x = Math.floor((c[0] - ox) / cs), y = Math.floor((c[1] - oy) / cs); return inC.has(y * GW + x); })) return false;
      return true; };
    const take = comp => { comp.forEach(k => { addCells.push(k); acc[k] = 1; const o = own.get(k); if (o) from.add(o); }); };
    /* 1回目：外（窓の外など）に線をはさんで面する所（20cm 以内）。2回目：1回目に足した所に線をはさんで続く所（10cm 以内。窓台の帯の下の棚の箱） */
    const rest = comps.filter(c => { if (nearTo(c, ext, 4) && ok(c)) { take(c); return false; } return true; });
    rest.forEach(c => { if (nearTo(c, acc, 2) && ok(c)) take(c); });
    if (!addCells.length) continue;
    /* B のマスと、足すマスと、その間の線のマス */
    const mask = new Uint8Array(N); for (let k = 0; k < N; k++) if (g[k] === 3) mask[k] = 1;
    addCells.forEach(k => { mask[k] = 1; });
    let addN = addCells.length;
    for (const k of addCells) for (const k2 of [k - 1, k + 1, k - GW, k + GW]) { if (k2 < 0 || k2 >= N || g[k2] !== 1 || mask[k2]) continue;
      const x = k2 % GW; if ([k2 - 1, k2 + 1, k2 - GW, k2 + GW, k2 - 2, k2 + 2, k2 - 2 * GW, k2 + 2 * GW].some(k3 => k3 >= 0 && k3 < N && g[k3] === 3 && Math.abs((k3 % GW) - x) <= 2)) { mask[k2] = 1; addN++; } }
    const loops = loopsOf(mask, GW, GH, ox, oy, cs); if (!loops.length) continue;
    const outer = loops.reduce((m, l) => Math.abs(l.a) > Math.abs(m.a) ? l : m, loops[0]);
    let P = outer.P; if (sArea(P) < 0) P = P.slice().reverse();
    const holes = loops.filter(l => l !== outer && Math.sign(l.a) !== Math.sign(outer.a) && pip(l.P[0][0], l.P[0][1], outer.P)).map(h => sArea(h.P) > 0 ? h.P.slice().reverse() : h.P);
    const ring = holes.length ? bridge(P, holes) : P;
    const mem = [B, ...from], i = next++, keepOpen = {};
    mem.forEach(f => { taken.add(f); const k = String(f.i); if (op[k]) keepOpen[k] = op[k]; });
    [...from].forEach(f => { delete op[String(f.i)]; });
    if (op[String(B.i)]) { op[String(i)] = op[String(B.i)]; delete op[String(B.i)]; }
    const fromA = [...from].reduce((s, f) => s + f.area, 0), add = addN * cs * cs;
    const nf = { ...B, i, poly: ring.map(p => [r3(p[0]), r3(p[1])]), area: r2(B.area + add), peri: r3(pLen(P)), merged: mem.map(f => f.i), edgeFill: { from: mem.map(f => f.i), add: r2(add), smallA: r2(fromA), a0: B.area } };
    if (!pip(nf.cx, nf.cy, nf.poly)) { const c = P.reduce((s, p) => [s[0] + p[0] / P.length, s[1] + p[1] / P.length], [0, 0]); nf.cx = r3(c[0]); nf.cy = r3(c[1]); }
    delete nf.floor;
    out.push(nf); merged.push({ i, from: mem.map(f => f.i), add: r2(add), a0: r2(B.area) }); split[i] = { faces: mem, open: keepOpen };
    if (why) why.push({ B: B.i, i, from: [...from].map(f => f.i), add: r2(add), area: r2(nf.area), polyA: r2(pArea(P)) });
  }
  if (!merged.length) return none;
  return { faces: (faces || []).filter(f => !taken.has(f)).concat(out), open: op, merged, split };
}

/* 線の無い所で大きい部屋にくっついている、名前の無い小さい区画を、その部屋にまとめる（N2 の窓ぎわ・2026-12-16）。
 * 窓ぎわの足し込み・壁ぎわの足し込みで部屋が広がると、間に線の無い隣の区画とくっつくことがある（前は少しすき間があったので、まとめていなかった）。
 *   ・小さい区画：名前が無い・手で作っていない・広さ 1.5〜15㎡・中に器具もドアも無い
 *   ・大きい部屋：20㎡ 以上で、小さい区画の 2 倍以上。足し込みで広がった部屋だけ
 *   ・小さい区画のふちのうち、線をはさまずに（10cm 以内で）その部屋に接している所が 1m 以上、かつまわりの 15% 以上
 * 1 回で 1 つの部屋に 1 つだけまとめる（呼ぶ側でくり返す）。返す物：{ faces, open, merged: [{ i, from }], split } */
export function joinOpen({ faces = [], segs = [], open = {}, fixtures = [], doors = [], cs = 0.05, why = null } = {}) {
  const F = (faces || []).filter(f => f && Number.isInteger(f.i) && f.poly && f.poly.length >= 3 && f.area > 0);
  const none = { faces, open, merged: [], split: {} };
  if (F.length < 2 || !segs.length) return none;
  const named = f => !!String(f.name || '').trim();
  const bb = new Map(F.map(f => [f, bbOf(f.poly)]));
  const pts = [...(fixtures || []).filter(x => x && x.b && x.t !== 'other').map(x => [(x.b[0] + x.b[2]) / 2, (x.b[1] + x.b[3]) / 2]), ...(doors || []).filter(d => d && d.c).map(d => d.c)];
  /* 大きい部屋は、足し込み（窓ぎわ・壁ぎわ）で広がった物だけ（広がってくっついた所だけを見る。もとから接していた区画は今まで通り） */
  const big = F.filter(f => f.area >= 20 && (f.edgeFill || f.wallFill || f.joinOpen));
  const taken = new Set(), out = [], merged = [], split = {}, op = { ...open };
  let next = Math.max(0, ...F.map(f => f.i)) + 1;
  const segIn = box => segs.filter(s => s && !(Math.max(s[0], s[2]) < box[0] || Math.min(s[0], s[2]) > box[2] || Math.max(s[1], s[3]) < box[1] || Math.min(s[1], s[3]) > box[3]));
  const lineCells = (g, GW, GH, ox, oy, box) => { for (const s of segIn(box)) { const L = Math.hypot(s[2] - s[0], s[3] - s[1]), n = Math.max(1, Math.ceil(L / (cs * 0.4)));
    for (let k = 0; k <= n; k++) { const x = Math.floor((s[0] + (s[2] - s[0]) * k / n - ox) / cs), y = Math.floor((s[1] + (s[3] - s[1]) * k / n - oy) / cs); if (x >= 0 && y >= 0 && x < GW && y < GH) g[y * GW + x] = 1; } } };
  const cands = F.filter(f => !f.hand && !named(f) && f.area >= 1.5 && f.area <= 15 && !pts.some(c => pip(c[0], c[1], f.poly))).sort((a, b) => b.area - a.area);
  for (const S of cands) {
    if (taken.has(S)) continue;
    const b = bb.get(S), ox = b[0] - 0.3, oy = b[1] - 0.3, GW = Math.ceil((b[2] - b[0] + 0.6) / cs), GH = Math.ceil((b[3] - b[1] + 0.6) / cs), N = GW * GH;
    if (N > 2e6) continue;
    const box = [ox, oy, ox + GW * cs, oy + GH * cs];
    const near = big.filter(o => o !== S && o.area >= S.area * 2 && !taken.has(o) && (() => { const q = bb.get(o); return q[2] >= box[0] && q[0] <= box[2] && q[3] >= box[1] && q[1] <= box[3]; })());
    if (!near.length) continue;
    /* 0＝区画の外・1＝線・2＝S・3 以上＝となりの大きい区画（near の順） */
    const g = new Uint8Array(N);
    near.forEach((o, k) => fillScan(g, GW, GH, ox, oy, cs, o.poly, 3 + Math.min(k, 250)));
    fillScan(g, GW, GH, ox, oy, cs, S.poly, 2);
    lineCells(g, GW, GH, ox, oy, box);
    const cnt = new Map(); let tot = 0;
    for (let k = 0; k < N; k++) { if (g[k] !== 2) continue; const x = k % GW, y = (k / GW) | 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const k1 = (y + dy) * GW + x + dx; if (x + dx < 0 || y + dy < 0 || x + dx >= GW || y + dy >= GH || g[k1] === 2) continue;
        tot++; for (let t = 1; t <= 2; t++) { const xx = x + dx * t, yy = y + dy * t; if (xx < 0 || yy < 0 || xx >= GW || yy >= GH) break; const v = g[yy * GW + xx]; if (v === 1) break; if (v >= 3) { cnt.set(v, (cnt.get(v) || 0) + 1); break; } } } }
    let bv = 0, bn = 0; cnt.forEach((n, v) => { if (n > bn) { bn = n; bv = v; } });
    if (!bv || bn * cs < 1.0 || bn < tot * 0.15) continue;
    const B = near[bv - 3];
    /* 2 つを合わせた形 */
    const q = bb.get(B), ux = Math.min(q[0], b[0]) - 0.2, uy = Math.min(q[1], b[1]) - 0.2, UW = Math.ceil((Math.max(q[2], b[2]) - Math.min(q[0], b[0]) + 0.4) / cs), UH = Math.ceil((Math.max(q[3], b[3]) - Math.min(q[1], b[1]) + 0.4) / cs);
    if (UW * UH > 8e6) continue;
    const m = new Uint8Array(UW * UH); fillScan(m, UW, UH, ux, uy, cs, B.poly, 1); fillScan(m, UW, UH, ux, uy, cs, S.poly, 2);
    const ln = new Uint8Array(UW * UH); lineCells(ln, UW, UH, ux, uy, [b[0] - 0.3, b[1] - 0.3, b[2] + 0.3, b[3] + 0.3]);
    /* 間の線の無いすき間（2 マスまで）もつなぐ */
    const fillK = [];
    for (let y = Math.max(0, Math.floor((b[1] - 0.2 - uy) / cs)); y <= Math.min(UH - 1, Math.floor((b[3] + 0.2 - uy) / cs)); y++) for (let x = Math.max(0, Math.floor((b[0] - 0.2 - ux) / cs)); x <= Math.min(UW - 1, Math.floor((b[2] + 0.2 - ux) / cs)); x++) {
      const k = y * UW + x; if (m[k] || ln[k]) continue; let hasS = false, hasB = false;
      for (let d = -2; d <= 2; d++) { for (const kk of [y * UW + x + d, (y + d) * UW + x]) { if (kk < 0 || kk >= UW * UH) continue; if (m[kk] === 2) hasS = true; if (m[kk] === 1) hasB = true; } }
      if (hasS && hasB) fillK.push(k); }
    fillK.forEach(k => { m[k] = 3; });
    for (let k = 0; k < m.length; k++) if (m[k]) m[k] = 1;
    const loops = loopsOf(m, UW, UH, ux, uy, cs); if (!loops.length) continue;
    const outer = loops.reduce((a, l) => Math.abs(l.a) > Math.abs(a.a) ? l : a, loops[0]);
    let P = outer.P; if (sArea(P) < 0) P = P.slice().reverse();
    if (pArea(P) < (B.area + S.area) * 0.9) continue;   /* つながらなかった */
    const holes = loops.filter(l => l !== outer && Math.sign(l.a) !== Math.sign(outer.a) && pip(l.P[0][0], l.P[0][1], outer.P)).map(h => sArea(h.P) > 0 ? h.P.slice().reverse() : h.P);
    const ring = holes.length ? bridge(P, holes) : P;
    const mem = [B, S], i = next++, keepOpen = {};
    mem.forEach(f => { taken.add(f); const k = String(f.i); if (op[k]) keepOpen[k] = op[k]; });
    delete op[String(S.i)];
    if (op[String(B.i)]) { op[String(i)] = op[String(B.i)]; delete op[String(B.i)]; }
    const add = fillK.length * cs * cs;
    const nf = { ...B, i, poly: ring.map(p => [r3(p[0]), r3(p[1])]), area: r2(B.area + S.area + add), peri: r3(pLen(P)), merged: mem.map(f => f.i), joinOpen: { from: mem.map(f => f.i), open: r2(bn * cs), a0: [B.joinOpen, B.edgeFill].map(e => e && e.a0).find(Number.isFinite) ?? B.area } };
    if (!pip(nf.cx, nf.cy, nf.poly)) { const c = P.reduce((s, p) => [s[0] + p[0] / P.length, s[1] + p[1] / P.length], [0, 0]); nf.cx = r3(c[0]); nf.cy = r3(c[1]); }
    delete nf.floor; delete nf.edgeFill;
    out.push(nf); merged.push({ i, from: mem.map(f => f.i) }); split[i] = { faces: mem, open: keepOpen };
    if (why) why.push({ B: B.i, S: S.i, i, open: r2(bn * cs), tot: r2(tot * cs), area: r2(nf.area) });
  }
  if (!merged.length) return none;
  return { faces: (faces || []).filter(f => !taken.has(f)).concat(out), open: op, merged, split };
}
