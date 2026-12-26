/* 1つの台に並んだ洗面ボウルを、洗面台1台にまとめる（画面に触らない。2026-12-27）。
 * ボウル（丸や角丸の鉢）だけが器具として拾われると、ボウル2つの洗面化粧台1台を「洗面台2台」と数えてしまう
 * （かつが確かめた図面の1階：ボウルが2つの洗面化粧台1台）。
 * 台と見るのは、次が全部そろった時だけ：
 *   ・両方とも、ボウルだけの大きさ（30〜56cm・ほぼ正方形）で、横にまっすぐ並び、間が 1.2m まで
 *   ・ボウルの手前と奥の両方（20cm 以内）に、全部のボウルにかかる線がある（台の手前のふちと、壁または台の奥のふち）
 *   ・ボウルの間に、奥行の半分を超える仕切りの線が無い（壁をはさんだ男女の洗面器をまとめない）
 * 奥の線1本だけでは、壁に別々に付いた洗面器かもしれないのでまとめない。
 *   fixtures：器具の並び（{ t, b:[x0,y0,x1,y1] }・m）  segs：図面の線（[x0,y0,x1,y1,…]・m）  scale：図面の寸法の倍率
 * 戻り：{ fixtures, n }（n：まとめた台の数。無ければ元の並びのまま）。まとめた台には bowls（ボウルの数）を付ける */
export function mergeBowls(fixtures, segs, scale = 1) {
  const F = fixtures || [], k = scale > 0 ? scale : 1, bowl = [];
  F.forEach((x, i) => { if (!x || !x.b || x.t !== 'counter' || x.bowls) return; const w = (x.b[2] - x.b[0]) * k, h = (x.b[3] - x.b[1]) * k; if (Math.min(w, h) >= 0.3 && Math.max(w, h) <= 0.56 && Math.max(w, h) <= Math.min(w, h) * 1.25) bowl.push(i); });
  if (bowl.length < 2) return { fixtures: F, n: 0 };
  const lines = (segs || []).filter(q => q && (Math.abs(q[2] - q[0]) < 0.005 / k) !== (Math.abs(q[3] - q[1]) < 0.005 / k)).map(q => [Math.min(q[0], q[2]), Math.min(q[1], q[3]), Math.max(q[0], q[2]), Math.max(q[1], q[3])]);
  const mid = b => [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];
  const tableOf = (a, c) => {
    for (const [u, v] of [[0, 1], [1, 0]]) {   // u：並ぶ向き、v：奥行の向き
      if (Math.abs(mid(a)[v] - mid(c)[v]) > 0.05 / k) continue;
      const lo = Math.min(a[u], c[u]), hi = Math.max(a[u + 2], c[u + 2]), v0 = Math.min(a[v], c[v]), v1 = Math.max(a[v + 2], c[v + 2]), g0 = Math.min(a[u + 2], c[u + 2]), g1 = Math.max(a[u], c[u]);
      if (g1 - g0 > 1.2 / k || g1 < g0) continue;
      const along = lines.filter(q => q[v + 2] - q[v] < 0.005 / k && q[u] <= lo && q[u + 2] >= hi);
      const L = along.filter(q => q[v] <= v0 && q[v] >= v0 - 0.2 / k).sort((p, q) => q[v] - p[v])[0], R = along.filter(q => q[v] >= v1 && q[v] <= v1 + 0.2 / k).sort((p, q) => p[v] - q[v])[0];
      if (!L || !R) continue;
      if (lines.some(q => q[u + 2] - q[u] < 0.005 / k && q[u] > g0 - 0.02 / k && q[u] < g1 + 0.02 / k && Math.min(q[v + 2], v1) - Math.max(q[v], v0) > (v1 - v0) / 2)) continue;
      const t = []; t[v] = L[v]; t[v + 2] = R[v];
      /* 台の左右のはしは、手前と奥をつなぐ線（壁か台の横のふち）。無ければ、両方の線が通っている所まで（ボウルから 1.2m まで） */
      const cross = lines.filter(q => q[u + 2] - q[u] < 0.005 / k && q[v] <= t[v] + 0.03 / k && q[v + 2] >= t[v + 2] - 0.03 / k);
      const l = cross.filter(q => q[u] <= lo).map(q => q[u]), r = cross.filter(q => q[u] >= hi).map(q => q[u]);
      t[u] = Math.max(L[u], R[u], lo - 1.2 / k, ...l); t[u + 2] = Math.min(L[u + 2], R[u + 2], hi + 1.2 / k, ...r);
      return t;
    }
    return null;
  };
  const G = [];
  for (let i = 0; i < bowl.length; i++) for (let j = i + 1; j < bowl.length; j++) {
    const t = tableOf(F[bowl[i]].b, F[bowl[j]].b); if (!t) continue;
    const g = G.filter(q => q.m.has(bowl[i]) || q.m.has(bowl[j]));
    if (!g.length) { G.push({ b: t, m: new Set([bowl[i], bowl[j]]) }); continue; }
    g[0].m.add(bowl[i]); g[0].m.add(bowl[j]); g.slice(1).forEach(q => { q.m.forEach(x => g[0].m.add(x)); G.splice(G.indexOf(q), 1); });
    [0, 1].forEach(a => { g[0].b[a] = Math.min(g[0].b[a], t[a], ...g.map(q => q.b[a])); g[0].b[a + 2] = Math.max(g[0].b[a + 2], t[a + 2], ...g.map(q => q.b[a + 2])); });
  }
  if (!G.length) return { fixtures: F, n: 0 };
  const head = new Map(), gone = new Set();
  G.forEach(g => { const I = [...g.m].sort((a, b) => a - b); head.set(I[0], g); I.slice(1).forEach(i => gone.add(i)); });
  const out = []; F.forEach((x, i) => { if (gone.has(i)) return; const g = head.get(i); if (!g) { out.push(x); return; } const { sf, ...rest } = x; out.push({ ...rest, b: g.b.map(v => Math.round(v * 1000) / 1000), bowls: g.m.size }); });
  return { fixtures: out, n: G.length };
}

/* 種類 t の中の、ボウルが2つ以上の台を「ボウル2つの台 1台」のように書く（無ければ空） */
export const bowlNote = list => { const c = {}; (list || []).forEach(x => { if (x && x.bowls > 1) c[x.bowls] = (c[x.bowls] || 0) + 1; }); return Object.entries(c).map(([b, n]) => `ボウル${b}つの台 ${n}台`).join('・'); };
