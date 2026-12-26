/* 図に「カウンター」と書いてある台の下を、その部屋の床に入れる（かつが KAKU で決めた事「流し・洗面台などの下も部屋の床」・kaku_generation へは 2026-12-27）。
 * 受付の窓口の台のように、台の手前の線で部屋の区画が切れて、台の下が床に入っていない所だけを足す。
 * 台：試しの区画（家具の線を外して探した区画）か今の区画のうち、奥行 25〜65cm・長さが奥行の2倍以上・2㎡ まで・ほぼ四角（外の四角の7割以上）で、「カウンター」の字が中か 30cm 以内にある物。
 * 足す先：台の長い辺の片側（12cm まで）の7割以上に接する部屋（2〜200㎡）。長い辺の両側に部屋がある時（部屋と部屋の間のカウンター）は、どちらの床か決められないので足さない。
 * 返す物：{ faces, open, merged: [{ i, from, add }], split }（区画の番号は新しく付ける。split に元を覚えるので「分ける」で戻せる） */
import { polyUnion } from './openmerge.js';
import { liveOpen } from './openkeys.js';

const pip = (x, y, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
const bbOf = P => { const a = [1e9, 1e9, -1e9, -1e9]; P.forEach(p => { a[0] = Math.min(a[0], p[0]); a[1] = Math.min(a[1], p[1]); a[2] = Math.max(a[2], p[0]); a[3] = Math.max(a[3], p[1]); }); return a; };
const pArea = P => { let a = 0; P.forEach((p, i) => { const q = P[(i + 1) % P.length]; a += p[0] * q[1] - q[0] * p[1]; }); return Math.abs(a) / 2; };
const pLen = P => P.reduce((s, p, i) => { const q = P[(i + 1) % P.length]; return s + Math.hypot(q[0] - p[0], q[1] - p[1]); }, 0);
const r2 = v => Math.round(v * 100) / 100;

export function counterFloor({ faces = [], v2faces = [], open = {}, texts = [], off = {}, marks = {} } = {}) {
  const none = { faces, open, merged: [], split: {} };
  const words = (texts || []).filter(t => t && /カウンター/.test(String(t.t || '').normalize('NFKC'))); if (!words.length) return none;
  const isOut = f => !!((off && off[f.i]) || (marks && marks[f.i] && marks[f.i].s === 'out')), F = (faces || []).filter(f => f && f.poly && f.poly.length >= 3 && f.area > 0), bb = new Map(F.map(f => [f, bbOf(f.poly)]));
  const at = (x, y, skip) => { let g = null; for (const f of F) { if (f === skip || isOut(f) || f.area > 200) continue; const b = bb.get(f); if (x < b[0] || x > b[2] || y < b[1] || y > b[3] || (g && f.area >= g.area)) continue; if (pip(x, y, f.poly)) g = f; } return g; };
  const tops = [];
  for (const [f, own] of [...F.map(f => [f, true]), ...(v2faces || []).filter(f => f && f.poly && f.poly.length >= 3).map(f => [f, false])]) {
    const b = bbOf(f.poly), w = b[2] - b[0], h = b[3] - b[1], lo = Math.min(w, h), hi = Math.max(w, h); if (lo < 0.25 || lo > 0.65 || hi < lo * 2 || w * h > 2.2 || pArea(f.poly) < w * h * 0.7 || (own && (isOut(f) || f.hand || f.name && !/カウンター/.test(String(f.name).normalize('NFKC'))))) continue;
    if (!words.some(t => t.x > b[0] - 0.3 && t.x < b[2] + 0.3 && t.y > b[1] - 0.3 && t.y < b[3] + 0.3)) continue;
    if (!own && at((b[0] + b[2]) / 2, (b[1] + b[3]) / 2, null)) continue;   // もう床に入っている
    if (tops.some(o => Math.max(o.b[0], b[0]) < Math.min(o.b[2], b[2]) && Math.max(o.b[1], b[1]) < Math.min(o.b[3], b[3]))) continue;
    tops.push({ f, b, own, along: w >= h }); }
  if (!tops.length) return none;
  let next = Math.max(-1, ...faces.map(f => (f && Number.isInteger(f.i) ? f.i : -1)), ...(v2faces || []).map(f => (f && Number.isInteger(f.i) ? f.i : -1))) + 1;
  const plan = new Map();
  for (const t of tops) { const b = t.b, side = [new Map(), new Map()], n = 20;
    for (let k = 0; k < n; k++) for (const s of [0, 1]) { const q = (k + 0.5) / n, x = t.along ? b[0] + (b[2] - b[0]) * q : s ? b[2] : b[0], y = t.along ? (s ? b[3] : b[1]) : b[1] + (b[3] - b[1]) * q;
      for (const o of [0.04, 0.08, 0.12]) { const g = at(t.along ? x : x + (s ? o : -o), t.along ? y + (s ? o : -o) : y, t.own ? t.f : null); if (g) { side[s].set(g, (side[s].get(g) || 0) + 1); break; } } }
    const best = side.map(m => [...m].sort((a, b) => b[1] - a[1])[0] || [null, 0]), k = best[0][1] >= best[1][1] ? 0 : 1, R = best[k][0];
    if (!R || best[k][1] < n * 0.7 || R.area < 2 || R.hand || (best[1 - k][0] && best[1 - k][0] !== R && best[1 - k][1] >= n * 0.3)) continue;
    if (!plan.has(R)) plan.set(R, []); plan.get(R).push(t); }
  const used = new Set(), res = [], merged = [], split = {}, op = liveOpen(faces, open);
  for (const [R, T] of plan) { if (used.has(R) || T.some(t => used.has(t.f))) continue;
    const P = polyUnion([R.poly, ...T.map(t => t.f.poly)], 0.12), P0 = polyUnion([R.poly], 0.12), add = P ? pArea(P) - pArea(P0 || R.poly) : 0, cap = T.reduce((s, t) => s + (t.b[2] - t.b[0] + 0.12) * (t.b[3] - t.b[1] + 0.12), 0);
    if (!P || P.length < 4 || add <= 0 || add > cap + 0.1) continue;
    const mem = [R, ...T.filter(t => t.own).map(t => t.f)], i = next++, keep = {}; mem.forEach(f => { used.add(f); if (op[String(f.i)]) keep[f.i] = op[String(f.i)]; });
    const runs = op[String(R.i)] || []; mem.forEach(f => delete op[String(f.i)]); if (runs.length) op[String(i)] = runs;
    const nf = { ...R, i, area: r2(R.area + add), poly: P, peri: r2(pLen(P)), merged: mem.map(f => f.i), counter: r2(add) }; delete nf.floor;
    res.push(nf); merged.push({ i, from: mem.map(f => f.i), add: r2(add) }); split[i] = { faces: mem, open: keep }; }
  return merged.length ? { faces: faces.filter(f => !used.has(f)).concat(res), open: op, merged, split } : none;
}
