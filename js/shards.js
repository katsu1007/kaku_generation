/* 線1本だけで部屋から切れている、名前の無い小さい所（和室の畳・ベッドの頭の上・窓ぎわの机の横など）を、その部屋の床に戻す（kaku_generation・2026-12-27）。画面に触らない。
 *
 * 壁は2本線で描くので、線1本をはさんですぐとなり（3.5cm 以内）に部屋の床がある所は、壁ではなく家具・畳・床の見切りの線で切れている。
 * 次の物が全部そろった かたまり（線1本でつながる切れ端の集まり）だけを、となりの部屋に足す。
 *   ・切れ端：3㎡ 以下・名前なし・扉なし・器具なし・×印（パイプスペース）なし・階段の踏み板なし・部屋の名前や天井高の字なし・対象外の印（PS・階段など）なし
 *   ・線1本でつながる部屋が1つだけで、つながる長さが合わせて 50cm 以上。部屋は、切れ端を合わせた広さの1倍以上・200㎡ 以下
 *   ・部屋が便所・シャワー・浴室・更衣室ではない（ブースの仕切りは線1本で描くことがある）。中や 1.2m 以内に便器・小便器が無い
 * 器具の帯：小便器・洗面台・流し・掃除流しだけが並んだ細い区画（奥行 85cm まで・名前なし・扉なし）は、便所でも、線1本で長い方の6割以上つながる部屋が1つだけなら、その部屋の床に入れる
 *   （かつが KAKU で決めた事「流し・洗面台・SK・小便器の下も、その部屋の床」。小便器の前の見切りの線で便所の床が切れていた・2026-12-27）。便器のある所（ブース）は入れない。
 * 元の区画は split に覚える（「分ける」で戻せる）。レイヤー名・案件名・区画の番号・座標では決めない。
 * 返す物：{ faces, open, merged: [{ i, from, add }], split } */
import { polyUnion } from './openmerge.js';
import { treadRows } from './facemerge.js';
import { keepEdgeRuns } from './floorfill.js';
import { isRoomName, classify } from './reader2/text.js';
import { liveOpen } from './openkeys.js';
const pip = (x, y, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
const bbOf = P => P.reduce((q, p) => [Math.min(q[0], p[0]), Math.min(q[1], p[1]), Math.max(q[2], p[0]), Math.max(q[3], p[1])], [Infinity, Infinity, -Infinity, -Infinity]);
const pArea = P => { let s = 0; for (let i = 0, j = P.length - 1; i < P.length; j = i++) s += (P[j][0] + P[i][0]) * (P[j][1] - P[i][1]); return Math.abs(s) / 2; };
const pLen = P => P.reduce((s, a, i) => { const b = P[(i + 1) % P.length]; return s + Math.hypot(b[0] - a[0], b[1] - a[1]); }, 0);
const r2 = v => Math.round(v * 100) / 100, r3 = v => Math.round(v * 1000) / 1000;
const WETROOM = /便所|トイレ|WC|W\.C|化粧室|手洗|シャワー|浴室|風呂|更衣|脱衣|ブース|PS|EPS|EV|階段/i, SHAFT = /^(PS|EPS|DS|MB|EV|ELV|UB)$/i;

export function mergeShards({ faces = [], open = {}, segs = [], fixtures = [], doors = [], texts = [], off = {}, marks = null, maxA = 3, tol = 0.035, why = null, last = false } = {}) {
  const none = { faces, open, merged: [], split: {} }, out = f => { const m = marks && (marks[f.i] || marks[String(f.i)]); return !!(off && off[f.i]) || !!(m && m.s === 'out'); };
  const F = (faces || []).filter(f => f && Number.isInteger(f.i) && f.poly && f.poly.length >= 3 && f.area > 0 && !out(f)).map(f => ({ f, b: bbOf(f.poly) })); if (F.length < 2 || !segs.length) return none;
  const nm = f => String(f.name || '').normalize('NFKC').trim(), no = (c, r) => { if (why) why.push({ i: c.f.i, area: r2(c.f.area), r }); return false; };
  const inB = (x, y, b, m = 0) => x >= b[0] - m && x <= b[2] + m && y >= b[1] - m && y <= b[3] + m;
  const fx = (fixtures || []).filter(x => x && x.b && x.t !== 'other').map(x => ({ t: x.t, x: (x.b[0] + x.b[2]) / 2, y: (x.b[1] + x.b[3]) / 2 })), rows = treadRows(segs);
  const cross = b => { const w = b[2] - b[0], h = b[3] - b[1], L = segs.filter(s => Math.min(s[0], s[2]) >= b[0] - 0.06 && Math.max(s[0], s[2]) <= b[2] + 0.06 && Math.min(s[1], s[3]) >= b[1] - 0.06 && Math.max(s[1], s[3]) <= b[3] + 0.06 && Math.abs(s[2] - s[0]) >= w * 0.6 && Math.abs(s[3] - s[1]) >= h * 0.6); return L.some(s => (s[2] - s[0]) * (s[3] - s[1]) > 0) && L.some(s => (s[2] - s[0]) * (s[3] - s[1]) < 0); };
  const inside = (c, x, y) => inB(x, y, c.b) && pip(x, y, c.f.poly);
  const isShard = c => { const f = c.f; if (f.area > maxA || f.area < 0.15 || f.hand || nm(f)) return false;
    if ((open[f.i] || open[String(f.i)] || []).some(r => r && r.ty === 'd')) return no(c, 'door');
    const own = fx.filter(x => inside(c, x.x, x.y)), lo = Math.min(c.b[2] - c.b[0], c.b[3] - c.b[1]), hi = Math.max(c.b[2] - c.b[0], c.b[3] - c.b[1]);
    if (own.length && lo <= 0.85 && lo >= 0.25 && f.area >= lo * hi * 0.7 && own.every(x => /^(urinal|counter|sink|slop|trough)$/.test(x.t)) && !(texts || []).some(t => t && inside(c, t.x, t.y) && (isRoomName(t.t) || SHAFT.test(String(t.t).normalize('NFKC').replace(/[\s.]/g, ''))))) { c.strip = hi; return true; }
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
  const FR = new Map(), frame = q => { if (!FR.has(q)) FR.set(q, wraps(q)); return FR.get(q); };   // 図枠の内側は、最後の段（last。対象外の印が全部付いた後）では、となりの部屋とも数えない（机の形の区画が「部屋2つに接する」と見られて残っていた・2026-12-27）
  const hit = (x0, y0, x1, y1, e) => { const d = (ax, ay, bx, by, px, py) => (bx - ax) * (py - ay) - (by - ay) * (px - ax); return d(x0, y0, x1, y1, e[0], e[1]) * d(x0, y0, x1, y1, e[2], e[3]) <= 0 && d(e[0], e[1], e[2], e[3], x0, y0) * d(e[0], e[1], e[2], e[3], x1, y1) <= 0; };
  /* となり：ふちを 5cm おきに見て、線1本の向こう（3.5cm 以内）にある一番小さい区画 */
  const link = new Map(); for (const c of S) { const P = c.f.poly, near = F.filter(o => o !== c && o.b[0] < c.b[2] + 0.2 && o.b[2] > c.b[0] - 0.2 && o.b[1] < c.b[3] + 0.2 && o.b[3] > c.b[1] - 0.2), v = new Map();
    const SG = last ? segs.filter(q => q && Math.max(q[0], q[2]) > c.b[0] - 0.2 && Math.min(q[0], q[2]) < c.b[2] + 0.2 && Math.max(q[1], q[3]) > c.b[1] - 0.2 && Math.min(q[1], q[3]) < c.b[3] + 0.2) : [];
    P.forEach((a, i) => { const b = P[(i + 1) % P.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 0.05) return; const n = Math.max(1, Math.round(L / 0.05)), ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L;
      for (let k = 0; k < n; k++) { const x = a[0] + ux * L * (k + 0.5) / n, y = a[1] + uy * L * (k + 0.5) / n, o = pip(x - uy * 0.01, y + ux * 0.01, P) ? -1 : 1; let g = null; for (const q of near) if ((!g || q.f.area < g.f.area) && inside(q, x - uy * o * tol, y + ux * o * tol)) g = q; if (last && g && frame(g)) g = null; if (g) v.set(g, (v.get(g) || 0) + L / n);
        /* 最後の段：間に線が1本も無くて、形のすき間が 15cm までなら、線1本の向こうと同じにつながっていると見る（イスとテーブルの間でくびれて切れた窓ぎわ。自動車学校の受付） */
        else if (last) for (const t of [0.07, 0.11, 0.15]) { const X = x - uy * o * t, Y = y + ux * o * t; for (const q of near) if (!frame(q) && (!g || q.f.area < g.f.area) && inside(q, X, Y)) g = q; if (!g) continue;
          const xi = x + uy * o * 0.02, yi = y - ux * o * 0.02; if (!SG.some(e => hit(xi, yi, X, Y, e))) { v.set(g, (v.get(g) || 0) + L / n); c.gap = (c.gap || 0) + L / n; } break; } } });
    link.set(c, v); }
  /* 壁のへこみ（配管・物入れの箱など）：部屋との境の線が、切れ端の両側へ 30cm 以上、部屋の壁としてまっすぐ続いている。部屋の外なので足さない */
  const niche = (c, R) => { const P = R.f.poly; return P.some((a, i) => { const b = P[(i + 1) % P.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 1.2) return false; const ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L, n = Math.round(L / 0.05), o = pip((a[0] + b[0]) / 2 - uy * 0.01, (a[1] + b[1]) / 2 + ux * 0.01, P) ? -1 : 1; let k0 = -1, k1 = -1;
    for (let k = 0; k <= n; k++) { const x = a[0] + ux * L * k / n - uy * o * tol, y = a[1] + uy * L * k / n + ux * o * tol; if (inside(c, x, y)) { if (k0 < 0) k0 = k; k1 = k; } }
    return k0 >= 0 && (k1 - k0) * 0.05 >= 0.4 && k0 * 0.05 >= 0.3 && (n - k1) * 0.05 >= 0.3; }); };
  /* 切れ端のかたまり（線1本で 40cm 以上つながる切れ端どうし） */
  const seen = new Set(), taken = new Set(), res = [], merged = [], split = {}, op = liveOpen(faces, open), plan = new Map(); let next = Math.max(-1, ...faces.map(f => +f.i || 0)) + 1;
  for (const c0 of S) { if (seen.has(c0)) continue; const G = [c0]; seen.add(c0); for (let h = 0; h < G.length; h++) link.get(G[h]).forEach((l, q) => { if (isS.has(q) && !seen.has(q) && !c0.strip && !q.strip && Math.max(l, link.get(q).get(G[h]) || 0) >= 0.4) { seen.add(q); G.push(q); } });
    const v = new Map(); G.forEach(c => link.get(c).forEach((l, q) => { if (!isS.has(q) && !(last && frame(q))) v.set(q, (v.get(q) || 0) + l); })); const T = [...v].filter(([, l]) => l >= 0.2).sort((a, b) => b[1] - a[1]), sum = G.reduce((s, c) => s + c.f.area, 0);
    if (!T.length || T[0][1] < 0.5) { no(c0, 'no room ' + r2(T.length ? T[0][1] : 0)); continue; }
    const R = T[0][0]; if (T.length > 1) { no(c0, 'rooms ' + T.map(t => t[0].f.i + ':' + r2(t[1])).join(' ')); continue; }
    if (R.f.area > 200 || R.f.area < sum || R.f.hand || wraps(R)) { no(c0, 'room size ' + r2(R.f.area)); continue; }
    if (c0.strip) { if (T[0][1] < c0.strip * 0.6 || [...v.values()].reduce((p, l) => p + l, 0) - T[0][1] > 0.15) { no(c0, 'strip ' + r2(T[0][1])); continue; } if (!plan.has(R)) plan.set(R, []); plan.get(R).push(c0); continue; }
    if (G.some(c => niche(c, R))) { no(c0, 'niche'); continue; }
    if (WETROOM.test(nm(R.f)) || (texts || []).some(t => t && WETROOM.test(String(t.t).normalize('NFKC')) && inside(R, t.x, t.y)) && R.f.area < 40) { no(c0, 'wet'); continue; }
    if (!(last && R.f.area >= 40) && fx.some(x => (x.t === 'toilet' || x.t === 'urinal') && inside(R, x.x, x.y))) { no(c0, 'wet fx'); continue; }   // 最後の段では、40㎡ 以上の部屋は、椅子を便器と見間違えていることがある（便所そのものではない）
    if (!plan.has(R)) plan.set(R, []); plan.get(R).push(...G); }
  for (const [R, G] of plan) { const mem = [R.f, ...G.map(c => c.f)], sum = mem.reduce((s, f) => s + f.area, 0), geo = mem.reduce((s, f) => s + pArea(f.poly), 0), gap = G.reduce((s, c) => s + (c.gap || 0), 0), P = polyUnion(mem.map(f => f.poly), gap >= 0.4 ? 0.16 : 0.06);
    if (!P || P.length < 4 || pArea(P) > geo * 1.06 + 0.3 + gap * 0.15 || pArea(P) < geo * 0.97) { no(R, 'union ' + (P ? r2(pArea(P)) : 0) + '/' + r2(geo)); continue; }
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
  const drop = new Set([...plan.values()].flat()), merged = [], split = {}, op = liveOpen(faces, open), taken = new Set(), res = []; let next = Math.max(-1, ...faces.map(f => +f.i || 0)) + 1;
  for (const [R, G] of plan) { if (drop.has(R)) continue; const i = next++, mem = [R.f, ...G.map(c => c.f)], keep = {}; mem.forEach(f => { taken.add(f); const k = String(f.i); if (op[k]) keep[k] = op[k]; delete op[k]; }); if (keep[String(R.f.i)]) op[String(i)] = keep[String(R.f.i)];
    const nm = [R.f, ...G.map(c => c.f)].map(f => String(f.name || '').trim()).find(Boolean) || '', ch = Math.max(...mem.map(f => +f.ch || 0));
    res.push({ ...R.f, i, name: nm, ...(ch > 0 ? { ch } : {}), merged: mem.map(f => f.i) }); merged.push({ i, from: mem.map(f => f.i) }); split[i] = { faces: mem, open: keep }; }
  if (!merged.length) return none;
  return { faces: faces.filter(f => !taken.has(f)).concat(res), open: op, merged, split };
}

/* 扉の振れる所（吊元から円弧の中）。扉は壁を突き抜けて振れないので、振れる所の中は1つの部屋 */
const swingIn = (q, x, y) => { const D = Math.hypot(x - q.c[0], y - q.c[1]); if (D > q.r * 1.03) return false; const a = Math.atan2(y - q.c[1], x - q.c[0]) - Math.atan2(q.m[1] - q.c[1], q.m[0] - q.c[0]); return Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < Math.PI / 4 + 0.07; };
const isDoor = q => !!(q && q.c && q.m && q.r >= 0.5 && q.r <= 1.3);

/* 扉の振れる所が2つの区画にまたがる時は、同じ部屋なので1つにする（開いた扉の板や円弧の線で、部屋の入口わきが別の区画に切れていた。サロンの便所・家の洗面所。kaku_generation・2026-12-27）。
 * 条件：振れる所の1割以上が両方の区画に入っている・小さい方は 1.5㎡ 以下で器具が無い（便器のブースは部屋のまま）・合わせて 40㎡ 以下・部屋の名前が違わない・手で囲んだ区画や対象外の印ではない・2つが 12cm 以内でとなり合う。
 * 返す物は mergeShards と同じ */
export function mergeSwing({ faces = [], open = {}, doors = [], fixtures = [], off = {}, marks = null } = {}) {
  const none = { faces, open, merged: [], split: {} }, out = f => { const m = marks && (marks[f.i] || marks[String(f.i)]); return !!(off && off[f.i]) || !!(m && m.s === 'out'); }, nm = f => String(f.name || '').normalize('NFKC').replace(/\s/g, '');
  const F = (faces || []).filter(f => f && Number.isInteger(f.i) && f.poly && f.poly.length >= 3 && f.area > 0 && f.area <= 40 && !f.hand && !out(f)).map(f => ({ f, b: bbOf(f.poly) })), res = [], merged = [], split = {}, taken = new Set(), op = liveOpen(faces, open); let next = Math.max(-1, ...faces.map(f => +f.i || 0)) + 1;
  const inside = (c, x, y) => x >= c.b[0] && x <= c.b[2] && y >= c.b[1] && y <= c.b[3] && pip(x, y, c.f.poly), fx = (fixtures || []).filter(x => x && x.b && x.t !== 'other').map(x => [(x.b[0] + x.b[2]) / 2, (x.b[1] + x.b[3]) / 2]);
  for (const q of (doors || []).filter(isDoor)) { const N = F.filter(c => !taken.has(c.f) && c.b[0] < q.c[0] + q.r && c.b[2] > q.c[0] - q.r && c.b[1] < q.c[1] + q.r && c.b[3] > q.c[1] - q.r); if (N.length < 2) continue;
    const g = Math.atan2(q.m[1] - q.c[1], q.m[0] - q.c[0]), hit = new Map(); let n = 0; for (let i = 1; i < 10; i++) for (let j = 1; j < 10; j++) { const r = q.r * Math.sqrt(i / 10), a = g + (j / 10 - 0.5) * Math.PI / 2, x = q.c[0] + r * Math.cos(a), y = q.c[1] + r * Math.sin(a); n++; let h = null; for (const c of N) if ((!h || c.f.area < h.f.area) && inside(c, x, y)) h = c; if (h) hit.set(h, (hit.get(h) || 0) + 1); }
    const T = [...hit].filter(([, k]) => k >= n * 0.1).map(([c]) => c).sort((a, b) => a.f.area - b.f.area); if (T.length !== 2) continue; const [A, B] = T;
    if (A.f.area > 1.5 || A.f.area + B.f.area > 40 || (nm(A.f) && nm(B.f) && nm(A.f) !== nm(B.f)) || fx.some(p => inside(A, p[0], p[1]))) continue;
    const mem = [B.f, A.f], geo = pArea(A.f.poly) + pArea(B.f.poly), P = polyUnion(mem.map(f => f.poly), 0.12); if (!P || P.length < 4 || pArea(P) > geo * 1.15 + 0.1 || pArea(P) < geo * 0.97) continue;
    const i = next++, keep = {}, runs = []; mem.forEach(f => { taken.add(f); const k = String(f.i); if (op[k]) { keep[k] = op[k]; runs.push(...op[k]); } delete op[k]; });
    const kr = keepEdgeRuns(runs, [P], 0.1); if (kr.length) op[String(i)] = kr;
    const nf = { ...B.f, i, name: B.f.name || A.f.name || '', area: r2(pArea(P)), poly: P, peri: r3(pLen(P)), merged: mem.map(f => f.i) }; if (!(+nf.ch > 0) && +A.f.ch > 0) nf.ch = A.f.ch; delete nf.floor;
    res.push(nf); merged.push({ i, from: mem.map(f => f.i) }); split[i] = { faces: mem, open: keep }; }
  if (!merged.length) return none;
  return { faces: faces.filter(f => !taken.has(f)).concat(res), open: op, merged, split };
}

/* 広さのほとんど（9割以上）が扉の振れる所だけの、名前も器具も無い区画の番号。壁で囲まれた所ではなく、建物の外へ開く扉の円弧と板で囲まれただけなので、部屋ではない（学校の昇降口の外。2026-12-27） */
export function swingOnly({ faces = [], doors = [], fixtures = [], off = {} } = {}) {
  const Q = (doors || []).filter(isDoor); if (!Q.length) return [];
  return (faces || []).filter(f => { if (!f || !f.poly || f.poly.length < 3 || f.area > 3.5 || f.hand || (off && off[f.i]) || String(f.name || '').trim()) return false; const b = bbOf(f.poly), N = Q.filter(q => q.c[0] > b[0] - q.r - 0.1 && q.c[0] < b[2] + q.r + 0.1 && q.c[1] > b[1] - q.r - 0.1 && q.c[1] < b[3] + q.r + 0.1); if (!N.length) return false;
    if ((fixtures || []).some(x => x && x.b && x.t !== 'other' && pip((x.b[0] + x.b[2]) / 2, (x.b[1] + x.b[3]) / 2, f.poly))) return false;
    let n = 0, m = 0; for (let i = 0; i < 20; i++) for (let j = 0; j < 20; j++) { const x = b[0] + (b[2] - b[0]) * (i + 0.5) / 20, y = b[1] + (b[3] - b[1]) * (j + 0.5) / 20; if (!pip(x, y, f.poly)) continue; n++; if (N.some(q => swingIn(q, x, y))) m++; }
    return n > 0 && m >= n * 0.9; }).map(f => f.i);
}

/* 部屋の途中を横切る線（梁の線・天井の見切り・寸法の補助線）で2つに切れた部屋を1つに戻す（工場の2階の廊下。kaku_generation・2026-12-27）。
 * 理屈：壁は2本線で描き、となりの部屋の床の真ん中には続かない。1本の線が、2つの区画の境（両側 3.5cm 以内がそれぞれの区画）になっていて、
 * しかも同じ線が、どこかの部屋の床の中（両側とも同じ区画）を 1m 以上通っている時は、その線は壁ではない。
 * 条件：境の長さ 1m 以上で、小さい方の区画の、線に沿った幅の6割以上・境に扉も開口も無い・名前や部屋の字が違わない・どちらも便器が無い・対象外の印が無い・手で囲んだ区画ではない・階段ではない・合わせて 200㎡ 以下。
 * 返す物は mergeShards と同じ */
export function mergeThrough({ faces = [], open = {}, segs = [], fixtures = [], texts = [], off = {}, marks = null, tol = 0.035, why = null } = {}) {
  const none = { faces, open, merged: [], split: {} }, out = f => { const m = marks && (marks[f.i] || marks[String(f.i)]); return !!(off && off[f.i]) || !!(m && m.s === 'out'); };
  const V = (faces || []).filter(f => f && Number.isInteger(f.i) && f.poly && f.poly.length >= 3 && f.area > 0).map(f => ({ f, b: bbOf(f.poly) })); if (V.length < 2) return none;
  const inside = (c, x, y) => x >= c.b[0] && x <= c.b[2] && y >= c.b[1] && y <= c.b[3] && pip(x, y, c.f.poly), nm = f => String(f.name || '').normalize('NFKC').trim();
  const G = new Map(); V.forEach(c => { for (let x = Math.floor(c.b[0]); x <= Math.floor(c.b[2]); x++) for (let y = Math.floor(c.b[1]); y <= Math.floor(c.b[3]); y++) { const k = x + ',' + y; if (!G.has(k)) G.set(k, []); G.get(k).push(c); } });
  const at = (x, y) => { let g = null; for (const c of G.get(Math.floor(x) + ',' + Math.floor(y)) || []) if ((!g || c.f.area < g.f.area) && inside(c, x, y)) g = c; return g; };
  const rows = treadRows(segs), pairs = new Map();
  for (const s of segs) { if (!s) continue; const L = Math.hypot(s[2] - s[0], s[3] - s[1]); if (L < 2.5) continue; const ux = (s[2] - s[0]) / L, uy = (s[3] - s[1]) / L, n = Math.round(L / 0.1), P = new Map(); let mid = 0;
    for (let k = 0; k < n; k++) { const t = L * (k + 0.5) / n, x = s[0] + ux * t, y = s[1] + uy * t, a = at(x - uy * tol, y + ux * tol), b = at(x + uy * tol, y - ux * tol); if (!a || !b) continue; if (a === b) { if (a.f.area <= 200) mid += 0.1; continue; } const [p, q] = a.f.i < b.f.i ? [a, b] : [b, a], key = p.f.i + '-' + q.f.i; if (!P.has(key)) P.set(key, { p, q, t: [] }); P.get(key).t.push(t); }
    if (mid < 1) continue;
    P.forEach((v, key) => { const len = v.t.length * 0.1; if (len >= 1 && (!pairs.has(key) || pairs.get(key).len < len)) pairs.set(key, { ...v, len, s, ux, uy, mid }); }); }
  const has = (c, t) => (fixtures || []).some(x => x && x.b && x.t === t && inside(c, (x.b[0] + x.b[2]) / 2, (x.b[1] + x.b[3]) / 2)), word = c => new Set((texts || []).filter(t => t && inside(c, t.x, t.y) && isRoomName(t.t)).map(t => String(t.t).normalize('NFKC').trim()));
  const taken = new Set(), res = [], merged = [], split = {}, op = liveOpen(faces, open); let next = Math.max(-1, ...faces.map(f => +f.i || 0)) + 1;
  for (const v of [...pairs.values()].sort((a, b) => b.len - a.len)) { const { p, q, s, ux, uy } = v, no = r => { if (why) why.push({ i: p.f.i + '-' + q.f.i, area: r2(p.f.area) + '+' + r2(q.f.area), r: r + ' 境' + r2(v.len) + ' 床の中' + r2(v.mid) }); };
    if (taken.has(p.f) || taken.has(q.f)) continue; if ([p, q].some(c => out(c.f) || c.f.hand || c.f.area < 0.8)) { no('対象外'); continue; } if (p.f.area + q.f.area > 200) { no('広い'); continue; }
    const S = p.f.area < q.f.area ? p : q, T = S.f.poly.map(a => (a[0] - s[0]) * ux + (a[1] - s[1]) * uy), w = Math.max(...T) - Math.min(...T); if (v.len < 0.6 * w) { no('短い ' + r2(w)); continue; }
    if (nm(p.f) && nm(q.f) && nm(p.f) !== nm(q.f)) { no('名前'); continue; } const wp = word(p), wq = word(q); if (wp.size && wq.size && ![...wp].some(t => wq.has(t))) { no('部屋の字'); continue; }
    if (has(p, 'toilet') || has(q, 'toilet')) { no('便器'); continue; } if (rows.some(r => inside(p, r.cx, r.cy) || inside(q, r.cx, r.cy))) { no('階段'); continue; }
    const on = r => r && r.a && r.b && Math.abs(((r.a[0] + r.b[0]) / 2 - s[0]) * -uy + ((r.a[1] + r.b[1]) / 2 - s[1]) * ux) <= 0.12 && Math.abs((r.b[0] - r.a[0]) * ux + (r.b[1] - r.a[1]) * uy) >= 0.8 * Math.hypot(r.b[0] - r.a[0], r.b[1] - r.a[1]); if ([p, q].some(c => (op[String(c.f.i)] || []).some(on))) { no('開口'); continue; }
    const mem = [p.f, q.f], sum = p.f.area + q.f.area, geo = pArea(p.f.poly) + pArea(q.f.poly), P = polyUnion(mem.map(f => f.poly), 0.06); if (!P || P.length < 4 || pArea(P) > geo * 1.06 + 0.3 || pArea(P) < geo * 0.97) { no('形'); continue; }
    const i = next++, keep = {}, runs = []; mem.forEach(f => { taken.add(f); const k = String(f.i); if (op[k]) { keep[k] = op[k]; runs.push(...op[k]); } delete op[k]; }); const kr = keepEdgeRuns(runs, [P], 0.15); if (kr.length) op[String(i)] = kr;
    const base = nm(p.f) ? p.f : nm(q.f) ? q.f : p.f.area >= q.f.area ? p.f : q.f, nf = { ...base, i, area: r2(sum), poly: P, peri: r3(pLen(P)), merged: mem.map(f => f.i) }; delete nf.floor; res.push(nf); merged.push({ i, from: mem.map(f => f.i), add: r2(Math.min(p.f.area, q.f.area)) }); split[i] = { faces: mem, open: keep }; no('OK'); }
  if (!merged.length) return none;
  return { faces: faces.filter(f => !taken.has(f)).concat(res), open: op, merged, split };
}
