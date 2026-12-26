/* 寸法線を見分ける部品（dimNet。js/dimline.js が使う）と、図の横に置いた表・凡例のマスを見分ける部品（tableFaces）（kaku_generation・2026-12-26）。画面に触らない */
const pip = (x, y, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
const key = (a, b) => a * 100003 + b, mid = L => L.length ? L.slice().sort((a, b) => a - b)[L.length >> 1] : 0;
const DIM2 = /^\d{1,3}(,\d{3})+$|^\d{2,5}$/;

/* 寸法線を見分ける：60cm 以上の線で、横（60cm 以内）の寸法の数字が、線をまたぐ短い線・端の間の長さと同じ（1.5% か 1.2cm 以内）で、その真ん中あたりにある物が2つ以上、
 * または1つで線の8割以上。数字は一番近い線の物だけ数える。壁の2本線になっている線は外す。
 * 数字がいくつも並ぶ1本の線（3600・1800・3600）と、区切りごとにばらした線（50・850・70 …）も見つける。返す物：{ dims: Set }（線の番号） */
export function dimNet(segs = [], texts = []) {
  const D = (texts || []).map(t => { const s = String((t && t.t) || '').normalize('NFKC').trim(); return { v: DIM2.test(s) ? +s.replace(/,/g, '') / 1000 : 0, x: +t.x, y: +t.y }; }).filter(t => t.v >= 0.03 && isFinite(t.x) && isFinite(t.y)), dims = new Set(); if (D.length < 2) return { dims };
  const G = new Map(), len = s => Math.hypot(s[2] - s[0], s[3] - s[1]);
  segs.forEach((s, k) => { if (!s) return; const L = len(s); if (L < 0.03) return; const n = Math.max(1, Math.ceil(L / 0.4)); let last; for (let t = 0; t <= n; t++) { const q = key(Math.floor(s[0] + (s[2] - s[0]) * t / n), Math.floor(s[1] + (s[3] - s[1]) * t / n)); if (q === last) continue; last = q; let a = G.get(q); if (!a) G.set(q, a = []); a.push(k); } });
  const around = (x, y, r) => { const o = new Set(); for (let gx = Math.floor(x - r); gx <= Math.floor(x + r); gx++) for (let gy = Math.floor(y - r); gy <= Math.floor(y + r); gy++) for (const k of G.get(key(gx, gy)) || []) o.add(k); return o; };
  /* 線ごとの区切り（またぐ線・端が付く線の所） */
  const cutsOf = new Map(), cuts = i => { if (cutsOf.has(i)) return cutsOf.get(i); const s = segs[i], L = len(s), ux = (s[2] - s[0]) / L, uy = (s[3] - s[1]) / L, C = [], seen = new Set();
    for (let t = 0; t <= L + 0.5; t += 0.5) for (const k of around(s[0] + ux * Math.min(t, L), s[1] + uy * Math.min(t, L), 0.06)) { if (k === i || seen.has(k)) continue; seen.add(k); const q = segs[k], l = len(q), c = Math.abs(((q[2] - q[0]) * ux + (q[3] - q[1]) * uy) / l); if (c > 0.9) continue;
      const a = (q[0] - s[0]) * -uy + (q[1] - s[1]) * ux, b = (q[2] - s[0]) * -uy + (q[3] - s[1]) * ux; if (Math.min(Math.abs(a), Math.abs(b)) > 0.06 && a * b > 0) continue; const r = a === b ? 0 : Math.max(0, Math.min(1, a / (a - b))), u = (q[0] + (q[2] - q[0]) * r - s[0]) * ux + (q[1] + (q[3] - q[1]) * r - s[1]) * uy; if (u > -0.06 && u < L + 0.06) C.push([u, k, c]); }
    C.push([0, -1, 0], [L, -1, 0]); C.sort((p, q) => p[0] - q[0]); cutsOf.set(i, C); return C; };
  const hit = new Map();
  D.forEach(t => { const L0 = []; for (const i of around(t.x, t.y, 0.6)) { const s = segs[i], L = len(s); if (L < Math.max(0.6, t.v * 0.98)) continue; const ux = (s[2] - s[0]) / L, uy = (s[3] - s[1]) / L, d = Math.abs((t.x - s[0]) * -uy + (t.y - s[1]) * ux), u = (t.x - s[0]) * ux + (t.y - s[1]) * uy; if (d <= 0.6 && u >= -0.1 && u <= L + 0.1) L0.push([d, i, u]); }
    L0.sort((a, b) => a[0] - b[0]);
    for (const [, i, u] of L0.slice(0, 4)) { const C = cuts(i), tol = Math.max(0.012, t.v * 0.015); let ok = null; for (const [a] of C) { if (a > u + 0.1) break; const b = C.find(c => Math.abs(c[0] - a - t.v) <= tol); if (b && Math.abs((a + b[0]) / 2 - u) <= Math.max(0.12, t.v * 0.35)) { ok = [a, b[0]]; break; } } if (ok) { if (!hit.has(i)) hit.set(i, []); hit.get(i).push(ok); break; } } });
  hit.forEach((H, i) => { const L = len(segs[i]), sum = H.reduce((n, h) => n + h[1] - h[0], 0), uniq = new Set(H.map(h => Math.round(h[0] * 20))); if (L >= 0.6 && (uniq.size >= 2 && sum >= Math.min(L * 0.3, 3) || sum >= L * 0.8)) dims.add(i); });
  /* 壁の2本線（5〜36cm 横に、3割以上並ぶ平行な線）を寸法線にしない */
  const paired = (i, skip) => { const s = segs[i], L = len(s), ux = (s[2] - s[0]) / L, uy = (s[3] - s[1]) / L; let w = 0; for (const k of around((s[0] + s[2]) / 2, (s[1] + s[3]) / 2, 0.5)) { if (k === i || skip.has(k)) continue; const q = segs[k], a = (q[0] - s[0]) * -uy + (q[1] - s[1]) * ux, b = (q[2] - s[0]) * -uy + (q[3] - s[1]) * ux; if (Math.abs(a - b) > 0.02 || Math.abs(a) < 0.045 || Math.abs(a) > 0.36) continue; const t1 = (q[0] - s[0]) * ux + (q[1] - s[1]) * uy, t2 = (q[2] - s[0]) * ux + (q[3] - s[1]) * uy; w += Math.max(0, Math.min(L, Math.max(t1, t2)) - Math.max(0, Math.min(t1, t2))); } return w >= L * 0.3; };
  [...dims].forEach(i => { if (paired(i, dims)) dims.delete(i); });
  /* 区切りごとにばらした寸法線（50・850・70 …）：寸法線の端から同じ向きにまっすぐ続く線も寸法線 */
  for (const i of dims) { const s = segs[i], L = len(s), ux = (s[2] - s[0]) / L, uy = (s[3] - s[1]) / L; for (const [x, y] of [[s[0], s[1]], [s[2], s[3]]]) for (const k of around(x, y, 0.02)) { if (dims.has(k)) continue; const q = segs[k], l = len(q); if (Math.abs(((q[2] - q[0]) * ux + (q[3] - q[1]) * uy) / l) < 0.9995) continue; if (Math.min(Math.hypot(q[0] - x, q[1] - y), Math.hypot(q[2] - x, q[3] - y)) > 0.01 || paired(k, dims)) continue; if (cuts(k).filter(c => c[1] >= 0 && c[2] < 0.05).length < 2) continue; hit.set(k, [[0, l]]); dims.add(k); } }
  return { dims };
}

/* 図の横の表・凡例（席数・収納量・仕上げの表）のマス。罫線の一部だけが区画になって、表の見分け（zones.js・frame.js）に当たらなかった物。
 * 壁を2本線で描いた図面（部屋の名前か器具のある区画の、まわりの4割以上が2本線の壁。真ん中の値）だけで働く。
 * 互いに 60cm 以内で隣り合う区画のかたまりで、どれも壁に接しておらず（まわりの 15% 未満）、短い辺が 1.5m 以下で、器具もドアも無く、中に字が2つ以上ある物。
 * 仕上げ表のマスには部屋の名前が書いてあるので、名前があっても外す（離れて建つ物置などは、短い辺が 1.5m より大きいので残る）。手で囲んだ区画がまじるかたまりは外さない。返す物：区画の i の配列 */
export function tableFaces({ faces = [], segs = [], texts = [], fixtures = [], doors = [], off = {} } = {}) {
  const F = faces.filter(f => f && f.poly && f.poly.length > 2 && f.area > 0 && f.area <= 300 && !off[f.i]).sort((a, b) => a.area - b.area); if (F.length < 4) return [];
  const G = new Map(), FG = new Map(), bb = new Map(), R = new Map();
  segs.forEach((s, k) => { if (!s) return; const L = Math.hypot(s[2] - s[0], s[3] - s[1]); if (L < 0.08) return; const n = Math.max(1, Math.ceil(L / 0.2)); let last;
    for (let t = 0; t <= n; t++) { const q = key(Math.floor((s[0] + (s[2] - s[0]) * t / n) * 2), Math.floor((s[1] + (s[3] - s[1]) * t / n) * 2)); if (q === last) continue; last = q; let a = G.get(q); if (!a) G.set(q, a = []); a.push(k); } });
  F.forEach(f => { const xs = f.poly.map(q => q[0]), ys = f.poly.map(q => q[1]), b = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]; bb.set(f, b);
    for (let x = Math.floor(b[0] / 2); x <= Math.floor(b[2] / 2); x++) for (let y = Math.floor(b[1] / 2); y <= Math.floor(b[3] / 2); y++) { const k = key(x, y); let a = FG.get(k); if (!a) FG.set(k, a = []); a.push(f); } });
  const at = (x, y, skip) => { for (const f of FG.get(key(Math.floor(x / 2), Math.floor(y / 2))) || []) { if (f === skip) continue; const b = bb.get(f); if (x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3] && pip(x, y, f.poly)) return f; } return null; };
  for (const f of F) { const P = f.poly, o = { wall: 0, adj: new Set() }; let tot = 0;
    for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[j], b = P[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 0.05) continue;
      const ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L; let nx = -uy, ny = ux; if (pip((a[0] + b[0]) / 2 + nx * 0.02, (a[1] + b[1]) / 2 + ny * 0.02, P)) { nx = -nx; ny = -ny; }
      const k = Math.max(1, Math.round(L / 0.3)), w = L / k;
      for (let s = 0; s < k; s++) { const x = a[0] + ux * w * (s + 0.5), y = a[1] + uy * w * (s + 0.5), seen = new Set(); tot += w; let lo = 9, hi = -9;
        /* 区画のふちから外へ 36cm までに、ふちに沿う線が 4.5cm 以上離れて2本あれば壁 */
        for (let gx = Math.floor((x - 0.4) * 2); gx <= Math.floor((x + 0.4) * 2); gx++) for (let gy = Math.floor((y - 0.4) * 2); gy <= Math.floor((y + 0.4) * 2); gy++) for (const q of G.get(key(gx, gy)) || []) { if (seen.has(q)) continue; seen.add(q);
          const z = segs[q], l = Math.hypot(z[2] - z[0], z[3] - z[1]), vx = (z[2] - z[0]) / l, vy = (z[3] - z[1]) / l; if (Math.abs(vx * ux + vy * uy) < 0.94) continue;
          const d = ((z[0] - x) * -vy + (z[1] - y) * vx) / (nx * -vy + ny * vx); if (d < -0.06 || d > 0.36) continue; const u = (x + nx * d - z[0]) * vx + (y + ny * d - z[1]) * vy; if (u < -0.02 || u > l + 0.02) continue; lo = Math.min(lo, d); hi = Math.max(hi, d); }
        for (let o2 = 0.05; o2 <= 0.6; o2 += 0.1) { const h = at(x + nx * o2, y + ny * o2, f); if (h) { o.adj.add(h); break; } }
        if (hi - lo >= 0.045) o.wall += w; } }
    if (tot) { o.wall /= tot; R.set(f, o); } }
  const has = new Map(), put = (x, y, k) => { const f = F.find(q => R.has(q) && pip(x, y, q.poly)); if (!f) return; let o = has.get(f); if (!o) has.set(f, o = {}); o[k] = (o[k] || 0) + 1; }, H = f => has.get(f) || {};
  (texts || []).forEach(t => { if (t && String(t.t == null ? '' : t.t).trim() && isFinite(t.x) && isFinite(t.y)) put(+t.x, +t.y, 'n'); });
  (fixtures || []).forEach(x => { if (x && x.b && x.t !== 'other') put((x.b[0] + x.b[2]) / 2, (x.b[1] + x.b[3]) / 2, 'fx'); });
  (doors || []).forEach(d => { if (d && d.c) put(d.m ? (d.c[0] + d.m[0]) / 2 : d.c[0], d.m ? (d.c[1] + d.m[1]) / 2 : d.c[1], 'door'); });
  const known = F.filter(f => R.has(f) && (f.name || H(f).fx)); if (known.length < 3 || mid(known.map(f => R.get(f).wall)) < 0.4) return [];
  const link = new Map([...R.keys()].map(f => [f, new Set(R.get(f).adj)])); link.forEach((S, f) => S.forEach(h => link.has(h) && link.get(h).add(f)));
  const out = [], seen = new Set();
  for (const f of link.keys()) { if (seen.has(f)) continue; const g = [f]; seen.add(f); for (let q = 0; q < g.length; q++) link.get(g[q]).forEach(h => { if (link.has(h) && !seen.has(h)) { seen.add(h); g.push(h); } });
    if (g.some(m => { const b = bb.get(m); return m.hand || R.get(m).wall >= 0.15 || H(m).fx || H(m).door || Math.min(b[2] - b[0], b[3] - b[1]) > 1.5; }) || g.reduce((n, m) => n + (H(m).n || 0), 0) < 2) continue;
    g.forEach(m => out.push(m.i)); }
  return out;
}
