/* 図面のファイルに書いてある単位が実際と違う時に、器具・扉を拾う線の大きさを、区画の線に合わせる（kaku_generation・2026-12-27）。画面に触らない。
 *
 * 区画の読み取りは、壁の長さや扉の大きさから単位を当て直すが、器具・扉の読み取りはファイルの宣言（$INSUNITS）のまま大きさを決めていた。
 * 「メートル」と書いてあって中身がセンチの DXF では、線が100倍の所に行き、器具も扉も1つも拾えなかった。
 * 区画の線の端（plan）が、図形の点のどれかと重なる割合を数える。今の大きさで2割以上重なれば何もしない。
 * 重ならない時だけ、単位の違い（mm・cm・m・インチ・フィート）でよくある倍率を試し、7割以上が重なる物が1つに決まる時だけ、その倍率を返す。
 * segs：区画の線 [x1,y1,x2,y2]（m）。pts：図形の点（mm）。to：図面の点（m）を区画の向きへ回す関数（回っていない図面では無し）。返す物：倍率（変えない時は 1） */
export const UNIT_K = [0.001, 0.01, 0.1, 10, 100, 1000, 25.4, 2.54, 0.0254, 1 / 25.4, 304.8, 0.3048, 1 / 304.8];
export function unitFactor(segs = [], pts = [], to = null) {
  const key = (x, y) => Math.round(x * 100) + ',' + Math.round(y * 100), ends = new Set();
  const st = Math.max(1, Math.floor(segs.length / 1500)); for (let i = 0; i < segs.length; i += st) { const s = segs[i]; if (!s) continue; ends.add(key(s[0], s[1])); ends.add(key(s[2], s[3])); }
  if (ends.size < 8 || pts.length < 8) return 1;
  const E = [...ends].map(k => k.split(',').map(Number));
  let b = [Infinity, Infinity, -Infinity, -Infinity]; E.forEach(([x, y]) => { b = [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)]; });
  if (b[2] - b[0] < 100 && b[3] - b[1] < 100) return 1;   // 1m より小さい所に集まっている（大きさを比べられない）
  const share = k => { const S = new Set(); for (const p of pts) { let q = [p[0] * k / 1000, p[1] * k / 1000]; if (to) q = to(q); const x = Math.round(q[0] * 100), y = Math.round(q[1] * 100); if (x >= b[0] - 1 && x <= b[2] + 1 && y >= b[1] - 1 && y <= b[3] + 1) S.add(x + ',' + y); }
    let n = 0; for (const [x, y] of E) { let hit = false; for (let i = -1; i <= 1 && !hit; i++) for (let j = -1; j <= 1 && !hit; j++) hit = S.has((x + i) + ',' + (y + j)); if (hit) n++; } return n / E.length; };
  if (share(1) >= 0.2) return 1;
  const R = UNIT_K.map(k => [k, share(k)]).sort((p, q) => q[1] - p[1]);
  return R[0][1] >= 0.7 && R[1][1] < R[0][1] * 0.6 ? R[0][0] : 1;
}
/* 図形（KE_parseDXF の形）の点を集める・倍率をかける */
export function entPoints(ents = [], max = 40000) { const P = []; for (const e of ents) { if (!e || e.k === 'text' || e.k === 'insert') continue; if (e.a) P.push(e.a); if (e.b && e.b.length === 2) P.push(e.b); if (e.pts) for (const p of e.pts) P.push(p); if (P.length > max) break; } return P; }
export function scaleEnts(ents = [], f = 1) { if (f === 1) return ents; const S = p => [p[0] * f, p[1] * f];
  ents.forEach(e => { if (e.a) e.a = S(e.a); if (e.b) e.b = S(e.b); if (e.c) e.c = S(e.c); if (e.r) e.r *= f; if (e.pts) e.pts = e.pts.map(S); if (e.ell) e.ell = e.ell.map(S); if (e.p) e.p = S(e.p); if (e.h) e.h *= f; }); return ents; }
