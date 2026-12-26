/* 線1本だけで部屋から切れている、名前の無い小さい所（和室の畳・ベッドの頭の上・窓ぎわの机の横など）を、その部屋の床に戻す（kaku_generation・2026-12-27）。画面に触らない。
 *
 * 壁は2本線で描くので、線1本をはさんですぐとなり（3.5cm 以内）に部屋の床がある所は、壁ではなく家具・畳・床の見切りの線で切れている。
 * 次の物が全部そろった かたまり（線1本でつながる切れ端の集まり）だけを、となりの部屋に足す。
 *   ・切れ端：3㎡ 以下・名前なし・扉なし・器具なし・×印（パイプスペース）なし・階段の踏み板なし・部屋の名前や天井高の字なし・対象外の印（PS・階段など）なし
 *   ・線1本でつながる部屋が1つだけで、つながる長さが合わせて 50cm 以上。部屋は、切れ端を合わせた広さの1倍以上・200㎡ 以下
 *   ・部屋が便所・シャワー・浴室・更衣室ではない（ブースの仕切りは線1本で描くことがある）。中や 1.2m 以内に便器・小便器が無い
 * 元の区画は split に覚える（「分ける」で戻せる）。レイヤー名・案件名・区画の番号・座標では決めない。
 * 返す物：{ faces, open, merged: [{ i, from, add }], split } */
import { polyUnion } from './openmerge.js';
import { treadRows } from './facemerge.js';
import { keepEdgeRuns } from './floorfill.js';
import { isRoomName, classify } from './reader2/text.js';
const pip = (x, y, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
const bbOf = P => P.reduce((q, p) => [Math.min(q[0], p[0]), Math.min(q[1], p[1]), Math.max(q[2], p[0]), Math.max(q[3], p[1])], [Infinity, Infinity, -Infinity, -Infinity]);
const pArea = P => { let s = 0; for (let i = 0, j = P.length - 1; i < P.length; j = i++) s += (P[j][0] + P[i][0]) * (P[j][1] - P[i][1]); return Math.abs(s) / 2; };
const pLen = P => P.reduce((s, a, i) => { const b = P[(i + 1) % P.length]; return s + Math.hypot(b[0] - a[0], b[1] - a[1]); }, 0);
const r2 = v => Math.round(v * 100) / 100, r3 = v => Math.round(v * 1000) / 1000;
const WETROOM = /便所|トイレ|WC|W\.C|化粧室|手洗|シャワー|浴室|風呂|更衣|脱衣|ブース|PS|EPS|EV|階段/i, SHAFT = /^(PS|EPS|DS|MB|EV|ELV|UB)$/i;

export function mergeShards({ faces = [], open = {}, segs = [], fixtures = [], doors = [], texts = [], off = {}, marks = null, maxA = 3, tol = 0.035, why = null } = {}) {
  const none = { faces, open, merged: [], split: {} }, out = f => { const m = marks && (marks[f.i] || marks[String(f.i)]); return !!(off && off[f.i]) || !!(m && m.s === 'out'); };
  const F = (faces || []).filter(f => f && Number.isInteger(f.i) && f.poly && f.poly.length >= 3 && f.area > 0 && !out(f)).map(f => ({ f, b: bbOf(f.poly) })); if (F.length < 2 || !segs.length) return none;
  const nm = f => String(f.name || '').normalize('NFKC').trim(), no = (c, r) => { if (why) why.push({ i: c.f.i, area: r2(c.f.area), r }); return false; };
  const inB = (x, y, b, m = 0) => x >= b[0] - m && x <= b[2] + m && y >= b[1] - m && y <= b[3] + m;
  const fx = (fixtures || []).filter(x => x && x.b && x.t !== 'other').map(x => ({ t: x.t, x: (x.b[0] + x.b[2]) / 2, y: (x.b[1] + x.b[3]) / 2 })), rows = treadRows(segs);
  const cross = b => { const w = b[2] - b[0], h = b[3] - b[1], L = segs.filter(s => Math.min(s[0], s[2]) >= b[0] - 0.06 && Math.max(s[0], s[2]) <= b[2] + 0.06 && Math.min(s[1], s[3]) >= b[1] - 0.06 && Math.max(s[1], s[3]) <= b[3] + 0.06 && Math.abs(s[2] - s[0]) >= w * 0.6 && Math.abs(s[3] - s[1]) >= h * 0.6); return L.some(s => (s[2] - s[0]) * (s[3] - s[1]) > 0) && L.some(s => (s[2] - s[0]) * (s[3] - s[1]) < 0); };
  const inside = (c, x, y) => inB(x, y, c.b) && pip(x, y, c.f.poly);
  const isShard = c => { const f = c.f; if (f.area > maxA || f.area < 0.15 || f.hand || nm(f)) return false;
    if ((open[f.i] || open[String(f.i)] || []).some(r => r && r.ty === 'd')) return no(c, 'door');
    if ((doors || []).some(d => d && d.c && (+d.r || 0) >= 0.5 && inB(d.c[0], d.c[1], c.b, 0.25))) return no(c, 'door arc');
    if (fx.some(x => inB(x.x, x.y, c.b))) return no(c, 'fixture');
    if (fx.some(x => (x.t === 'toilet' || x.t === 'urinal') && inB(x.x, x.y, c.b, 1.2))) return no(c, 'near toilet');
    if ((texts || []).some(t => t && SHAFT.test(String(t.t).normalize('NFKC').replace(/[\s.]/g, '')) && inB(t.x, t.y, c.b))) return no(c, 'shaft');
    if ((texts || []).some(t => t && inside(c, t.x, t.y) && (isRoomName(t.t) || classify(t.t) === 'ch'))) return no(c, 'room text');
    if ((texts || []).some(t => t && /^(UP|DN|DOWN|上[がり]*る?|下[りが]*る?|昇|降)$/i.test(String(t.t).normalize('NFKC').replace(/\s/g, '')) && inB(t.x, t.y, c.b, 1))) return no(c, 'stair text');
    if (rows.some(r => inB(r.cx, r.cy, c.b, 0.3))) return no(c, 'stair');
    if (cross(c.b)) return no(c, 'cross');
    return true; };
  const S = F.filter(isShard); if (!S.length) return none; const isS = new Set(S);
  /* 図枠の内側・建物の外まわり（ほかの区画をいくつも囲む物）は、入れる先にしない */
  const wraps = c => c.f.area > 60 && F.filter(o => o !== c && !isS.has(o) && o.f.area >= 1 && o.f.area < c.f.area && inside(c, (o.b[0] + o.b[2]) / 2, (o.b[1] + o.b[3]) / 2)).length >= 3;
  /* となり：ふちを 5cm おきに見て、線1本の向こう（3.5cm 以内）にある一番小さい区画 */
  const link = new Map(); for (const c of S) { const P = c.f.poly, near = F.filter(o => o !== c && o.b[0] < c.b[2] + 0.1 && o.b[2] > c.b[0] - 0.1 && o.b[1] < c.b[3] + 0.1 && o.b[3] > c.b[1] - 0.1), v = new Map();
    P.forEach((a, i) => { const b = P[(i + 1) % P.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 0.05) return; const n = Math.max(1, Math.round(L / 0.05)), ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L;
      for (let k = 0; k < n; k++) { const x = a[0] + ux * L * (k + 0.5) / n, y = a[1] + uy * L * (k + 0.5) / n, o = pip(x - uy * 0.01, y + ux * 0.01, P) ? -1 : 1; let g = null; for (const q of near) if ((!g || q.f.area < g.f.area) && inside(q, x - uy * o * tol, y + ux * o * tol)) g = q; if (g) v.set(g, (v.get(g) || 0) + L / n); } });
    link.set(c, v); }
  /* 壁のへこみ（配管・物入れの箱など）：部屋との境の線が、切れ端の両側へ 30cm 以上、部屋の壁としてまっすぐ続いている。部屋の外なので足さない */
  const niche = (c, R) => { const P = R.f.poly; return P.some((a, i) => { const b = P[(i + 1) % P.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 1.2) return false; const ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L, n = Math.round(L / 0.05), o = pip((a[0] + b[0]) / 2 - uy * 0.01, (a[1] + b[1]) / 2 + ux * 0.01, P) ? -1 : 1; let k0 = -1, k1 = -1;
    for (let k = 0; k <= n; k++) { const x = a[0] + ux * L * k / n - uy * o * tol, y = a[1] + uy * L * k / n + ux * o * tol; if (inside(c, x, y)) { if (k0 < 0) k0 = k; k1 = k; } }
    return k0 >= 0 && (k1 - k0) * 0.05 >= 0.4 && k0 * 0.05 >= 0.3 && (n - k1) * 0.05 >= 0.3; }); };
  /* 切れ端のかたまり（線1本で 40cm 以上つながる切れ端どうし） */
  const seen = new Set(), taken = new Set(), res = [], merged = [], split = {}, op = { ...(open || {}) }, plan = new Map(); let next = Math.max(-1, ...faces.map(f => +f.i || 0)) + 1;
  for (const c0 of S) { if (seen.has(c0)) continue; const G = [c0]; seen.add(c0); for (let h = 0; h < G.length; h++) link.get(G[h]).forEach((l, q) => { if (isS.has(q) && !seen.has(q) && Math.max(l, link.get(q).get(G[h]) || 0) >= 0.4) { seen.add(q); G.push(q); } });
    const v = new Map(); G.forEach(c => link.get(c).forEach((l, q) => { if (!isS.has(q)) v.set(q, (v.get(q) || 0) + l); })); const T = [...v].filter(([, l]) => l >= 0.2).sort((a, b) => b[1] - a[1]), sum = G.reduce((s, c) => s + c.f.area, 0);
    if (!T.length || T[0][1] < 0.5) { no(c0, 'no room ' + r2(T.length ? T[0][1] : 0)); continue; }
    const R = T[0][0]; if (T.length > 1) { no(c0, 'rooms ' + T.map(t => t[0].f.i + ':' + r2(t[1])).join(' ')); continue; }
    if (R.f.area > 200 || R.f.area < sum || R.f.hand || wraps(R)) { no(c0, 'room size ' + r2(R.f.area)); continue; }
    if (G.some(c => niche(c, R))) { no(c0, 'niche'); continue; }
    if (WETROOM.test(nm(R.f)) || (texts || []).some(t => t && WETROOM.test(String(t.t).normalize('NFKC')) && inside(R, t.x, t.y)) && R.f.area < 40) { no(c0, 'wet'); continue; }
    if (fx.some(x => (x.t === 'toilet' || x.t === 'urinal') && inside(R, x.x, x.y))) { no(c0, 'wet fx'); continue; }
    if (!plan.has(R)) plan.set(R, []); plan.get(R).push(...G); }
  for (const [R, G] of plan) { const mem = [R.f, ...G.map(c => c.f)], sum = mem.reduce((s, f) => s + f.area, 0), geo = mem.reduce((s, f) => s + pArea(f.poly), 0), P = polyUnion(mem.map(f => f.poly), 0.06);
    if (!P || P.length < 4 || pArea(P) > geo * 1.06 + 0.3 || pArea(P) < geo * 0.97) { no(R, 'union ' + (P ? r2(pArea(P)) : 0) + '/' + r2(geo)); continue; }
    const i = next++, keep = {}, runs = []; mem.forEach(f => { taken.add(f); const k = String(f.i); if (op[k]) { keep[k] = op[k]; runs.push(...op[k]); } delete op[k]; });
    const kr = keepEdgeRuns(runs, [P], 0.15); if (kr.length) op[String(i)] = kr;
    const nf = { ...R.f, i, area: r2(sum), poly: P, peri: r3(pLen(P)), merged: mem.map(f => f.i), shards: G.length }; delete nf.floor;
    res.push(nf); merged.push({ i, from: mem.map(f => f.i), add: r2(sum - R.f.area) }); split[i] = { faces: mem, open: keep };
    if (why) why.push({ i: R.f.i, area: r2(R.f.area), r: 'OK ← ' + G.map(c => c.f.i + ':' + r2(c.f.area)).join(' ') }); }
  if (!merged.length) return none;
  return { faces: faces.filter(f => !taken.has(f)).concat(res), open: op, merged, split };
}

/* 器具（浴槽・流し・洗面台など）の中だけにある区画は、部屋ではなく器具の内側の線でできた物なので、まわりの部屋の区画に入れる（kaku_generation・2026-12-27）。
 * 浴槽の内側が「浴室」という区画になり、浴室の本体には名前が付いていなかった。
 * 条件：区画の8割以上が1つの器具の箱の中・区画は 2.5㎡ 以下・その器具の箱のまわり（箱から 5〜12cm 外）にある区画が1つだけ（まわりの点の4割以上がその区画で、ほかの区画は1割まで）・その区画は 200㎡ 以下（図枠の大きい区画には入れない）。
 * 広さは、まわりの部屋の形の中に入っていれば足さない（部屋にする時に、器具の下は js/roomshell.js が足す）。名前は、まわりの部屋に無ければ移す。
 * 返す物：{ faces, open, merged: [{ i, from }], split }（まとめた区画の番号は新しく付ける） */
export function mergeInFixture({ faces = [], open = {}, fixtures = [], off = {} } = {}) {
  const none = { faces, open, merged: [], split: {} }, F = (faces || []).filter(f => f && Number.isInteger(f.i) && f.poly && f.poly.length >= 3 && f.area > 0 && !(off && off[f.i])).map(f => ({ f, b: bbOf(f.poly) }));
  const inB = (x, y, b, m = 0) => x >= b[0] - m && x <= b[2] + m && y >= b[1] - m && y <= b[3] + m, X = (fixtures || []).filter(x => x && x.b && x.t !== 'other').map(x => [Math.min(x.b[0], x.b[2]), Math.min(x.b[1], x.b[3]), Math.max(x.b[0], x.b[2]), Math.max(x.b[1], x.b[3])]);
  const plan = new Map();
  for (const c of F) { if (c.f.area > 2.5 || c.f.hand) continue; const b = c.b, st = Math.max(0.02, Math.sqrt((b[2] - b[0]) * (b[3] - b[1])) / 25);
    const box = X.find(q => { if (q[0] > b[2] || q[2] < b[0] || q[1] > b[3] || q[3] < b[1]) return false; let n = 0, m = 0; for (let x = b[0] + st / 2; x < b[2]; x += st) for (let y = b[1] + st / 2; y < b[3]; y += st) if (pip(x, y, c.f.poly)) { n++; if (inB(x, y, q, 0.02)) m++; } return n > 0 && m >= n * 0.8; }); if (!box) continue;
    const hit = new Map(); let n = 0; const ask = (x, y, dx, dy) => { n++; for (const o of [0.05, 0.12]) { let g = null; for (const q of F) if (q !== c && inB(x + dx * o, y + dy * o, q.b) && (!g || q.f.area < g.f.area) && pip(x + dx * o, y + dy * o, q.f.poly)) g = q; if (g) { hit.set(g, (hit.get(g) || 0) + 1); return; } } };
    for (let x = box[0] + 0.05; x < box[2]; x += 0.1) { ask(x, box[1], 0, -1); ask(x, box[3], 0, 1); } for (let y = box[1] + 0.05; y < box[3]; y += 0.1) { ask(box[0], y, -1, 0); ask(box[2], y, 1, 0); }
    const T = [...hit].sort((p, q) => q[1] - p[1]); if (!T.length || T[0][1] < n * 0.4 || (T[1] && T[1][1] > n * 0.1) || T[0][0].f.area < c.f.area || T[0][0].f.area > 200 || T[0][0].f.hand) continue;
    if (!plan.has(T[0][0])) plan.set(T[0][0], []); plan.get(T[0][0]).push(c); }
  const drop = new Set([...plan.values()].flat()), merged = [], split = {}, op = { ...(open || {}) }, taken = new Set(), res = []; let next = Math.max(-1, ...faces.map(f => +f.i || 0)) + 1;
  for (const [R, G] of plan) { if (drop.has(R)) continue; const i = next++, mem = [R.f, ...G.map(c => c.f)], keep = {}; mem.forEach(f => { taken.add(f); const k = String(f.i); if (op[k]) keep[k] = op[k]; delete op[k]; }); if (keep[String(R.f.i)]) op[String(i)] = keep[String(R.f.i)];
    const nm = [R.f, ...G.map(c => c.f)].map(f => String(f.name || '').trim()).find(Boolean) || '', ch = Math.max(...mem.map(f => +f.ch || 0));
    res.push({ ...R.f, i, name: nm, ...(ch > 0 ? { ch } : {}), merged: mem.map(f => f.i) }); merged.push({ i, from: mem.map(f => f.i) }); split[i] = { faces: mem, open: keep }; }
  if (!merged.length) return none;
  return { faces: faces.filter(f => !taken.has(f)).concat(res), open: op, merged, split };
}
