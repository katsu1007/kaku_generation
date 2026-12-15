/* 扉の無い開口の見直し（画面に触らない）。
 * 前のKAKUの開口探しは、区画の形（格子でなぞった輪郭）の辺に壁の線が無い所を開口にする。区画の形が壁から 5〜15cm 離れていると、
 * 壁があるのに「扉の無い開口」になり、壁の㎡が少なく出る（便所の壁・ブースの仕切りなど）。
 * 開口のすぐ横（15cm 以内）に壁の線（平行な相方が 2〜40cm 離れてある線）があり、開口の両端より 5cm 先まで続いている物は、開口にしない。
 * 本物の開口は、その所で壁の線が切れているので当たらない（床の見切りの線は 1本で相方が無いので壁と見ない）。扉（ty 'd'）は見ない */
export function wallCover(run, segs, idx, D = 0.15, ext = 0.05) {
  const dx = run.b[0] - run.a[0], dy = run.b[1] - run.a[1], L = Math.hypot(dx, dy); if (!(L > 0)) return 0; const ux = dx / L, uy = dy / L;
  const lo0 = -ext, hi0 = L + ext, P = [];
  for (const k of idx(run, D + 0.45)) { const s = segs[k]; const sx = s[2] - s[0], sy = s[3] - s[1], sl = Math.hypot(sx, sy); if (sl < 0.05) continue;
    if (Math.abs(ux * sy - uy * sx) / sl > 0.05) continue;
    const d1 = (s[0] - run.a[0]) * -uy + (s[1] - run.a[1]) * ux, d2 = (s[2] - run.a[0]) * -uy + (s[3] - run.a[1]) * ux; if (Math.max(Math.abs(d1), Math.abs(d2)) > D + 0.4) continue;
    const t1 = (s[0] - run.a[0]) * ux + (s[1] - run.a[1]) * uy, t2 = (s[2] - run.a[0]) * ux + (s[3] - run.a[1]) * uy;
    P.push({ off: (d1 + d2) / 2, near: Math.max(Math.abs(d1), Math.abs(d2)) <= D, lo: Math.min(t1, t2), hi: Math.max(t1, t2) }); }
  const ov = (p, a, b) => Math.max(0, Math.min(b, p.hi) - Math.max(a, p.lo));
  const iv = [];
  for (const c of P) { if (!c.near) continue; const lo = Math.max(lo0, c.lo), hi = Math.min(hi0, c.hi); if (!(hi > lo)) continue;
    if (P.some(p => p !== c && Math.abs(p.off - c.off) >= 0.02 && Math.abs(p.off - c.off) <= 0.40 && ov(p, lo, hi) >= 0.5 * (hi - lo))) iv.push([lo, hi]); }
  iv.sort((a, b) => a[0] - b[0]); let c = 0, e = lo0; for (const [a, b] of iv) { if (b > e) { c += b - Math.max(a, e); e = b; } }
  return c / (hi0 - lo0);
}

/* open：区画ごとの開口（drawing.open）。segs：図面の線。戻り：{ open（壁に沿った扉の無い開口を除いた物）, n：除いた数, len：除いた長さ（m） } */
export function dropWallGaps(open, segs, { min = 0.9 } = {}) {
  const res = { open, n: 0, len: 0 };
  if (!open || !segs || !segs.length) return res;
  const CS = 1, grid = new Map();
  segs.forEach((s, k) => { if (!s) return; const x0 = Math.floor(Math.min(s[0], s[2]) / CS), x1 = Math.floor(Math.max(s[0], s[2]) / CS), y0 = Math.floor(Math.min(s[1], s[3]) / CS), y1 = Math.floor(Math.max(s[1], s[3]) / CS);
    if ((x1 - x0 + 1) * (y1 - y0 + 1) > 400) { (grid.get('big') || grid.set('big', []).get('big')).push(k); return; }
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) { const key = x + ':' + y; let a = grid.get(key); if (!a) grid.set(key, a = []); a.push(k); } });
  const idx = (run, m) => { const out = new Set(grid.get('big') || []); const x0 = Math.floor((Math.min(run.a[0], run.b[0]) - m) / CS), x1 = Math.floor((Math.max(run.a[0], run.b[0]) + m) / CS), y0 = Math.floor((Math.min(run.a[1], run.b[1]) - m) / CS), y1 = Math.floor((Math.max(run.a[1], run.b[1]) + m) / CS);
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (const k of grid.get(x + ':' + y) || []) out.add(k); return out; };
  const out = {};
  Object.entries(open).forEach(([k, rs]) => { out[k] = (rs || []).filter(r => {
    if (!r || r.ty !== 'g' || !r.a || !r.b) return true;
    if (wallCover(r, segs, idx) >= min) { res.n++; res.len += +r.len || 0; return false; }
    return true; }); });
  res.open = out; res.len = Math.round(res.len * 100) / 100;
  return res;
}
