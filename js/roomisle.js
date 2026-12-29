/* 部屋の真ん中に置いた台（低いテーブル・ベッドなど）が、1つの部屋として数えられていたのを、まわりの部屋に戻す（2026-12-29）。画面に触らない。
 *
 * 台の上に「リビング」「BED1」のような字が書いてあると、台の四角がその名前の部屋になっていた。床が2重に数えられ、部屋の名前も片方が消える。
 * 次が全部そろった時だけ戻す。
 *   ・名前のある 2.5㎡ 以下の区画で、扉・水まわりの器具が無い
 *   ・すぐ外（4cm・12cm）も、30cm 外も、ほとんど（9割）が同じ1つの区画＝壁に付いていない・2本線の壁で囲まれていない
 *   ・まわりの区画は、台の4倍以上・200㎡ 以下で、名前がある。手で囲んだ区画・対象外の区画ではない
 *   ・名前が、囲いのある所（便所・浴室・PS・EV・階段・収納・電話ブースなど）ではない。×印の線が無い
 * まわりの区画が台の所まで塗ってある時は、広さを足さない。抜けている時は、部屋にする時に js/roomshell.js が足す。
 * 名前は、台の名前が部屋の名前（リビングなど）の時だけ「・」でつなぐ（図面に書いてある順）。
 * 元の区画は split に覚える（「分ける」で戻せる）。レイヤー名・案件名・区画の番号・座標では決めない。
 * 返す物：{ faces, open, merged: [{ i, from }], split, names: { 新しい番号: 名前 } } */
import { liveOpen } from './openkeys.js';
import { isRoomName } from './reader2/text.js';
const pip = (x, y, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
const bbOf = P => P.reduce((q, p) => [Math.min(q[0], p[0]), Math.min(q[1], p[1]), Math.max(q[2], p[0]), Math.max(q[3], p[1])], [Infinity, Infinity, -Infinity, -Infinity]);
const key = t => String(t || '').normalize('NFKC').replace(/\s+/g, '').toUpperCase();
/* 壁や扉で囲ってあるのがふつうの所。部屋の真ん中にあっても、台ではない */
const BOXED = /便所|トイレ|WC|W\.C|化粧室|手洗|洗面|脱衣|更衣|シャワー|浴|風呂|SHOWER|BATH|TOILET|LAV|PS|EPS|DS|MB|EV|ELV|エレベ|LIFT|階段|STAIR|吹抜|収納|物入|押入|納戸|倉庫|庫$|クロ[ーｰ]?ゼット|CLOSET|WIC|SIC|パントリー|機械|電気室|ブース|BOOTH|喫煙|授乳|試着|フィッティング|風除|SK/i;

export function mergeIsles({ faces = [], open = {}, segs = [], fixtures = [], texts = [], skip = () => false, why = null } = {}) {
  const none = { faces, open, merged: [], split: {}, names: {} };
  const F = (faces || []).filter(f => f && Number.isInteger(f.i) && f.poly && f.poly.length >= 3 && f.area > 0).map(f => ({ f, b: bbOf(f.poly) }));
  const wet = (fixtures || []).filter(x => x && x.b && !/^(other|unknown)$/.test(x.t)).map(x => [(x.b[0] + x.b[2]) / 2, (x.b[1] + x.b[3]) / 2]), plan = new Map();
  const at = (x, y, c) => { let g = null; for (const q of F) if (q !== c && x >= q.b[0] && x <= q.b[2] && y >= q.b[1] && y <= q.b[3] && (!g || q.f.area < g.f.area) && pip(x, y, q.f.poly)) g = q; return g; };
  for (const c of F) { const f = c.f, b = c.b, nm = key(f.name), no = r => { if (why) why.push({ i: f.i, name: f.name, r }); };
    if (!nm || f.hand || f.area > 2.5 || skip(f.i)) continue;
    if (BOXED.test(nm)) { no('囲いのある所'); continue; }
    if ((open[f.i] || open[String(f.i)] || []).some(r => r && r.ty === 'd')) { no('扉'); continue; }
    if (wet.some(([x, y]) => x > b[0] && x < b[2] && y > b[1] && y < b[3])) { no('器具'); continue; }
    /* ふちを 5cm おきに見て、外がわ 4・12・30cm にある区画を数える */
    const v = [new Map(), new Map(), new Map()], P = f.poly; let n = 0;
    P.forEach((a, i) => { const d = P[(i + 1) % P.length], L = Math.hypot(d[0] - a[0], d[1] - a[1]); if (L < 0.04) return; const m = Math.max(1, Math.round(L / 0.05)), ux = (d[0] - a[0]) / L, uy = (d[1] - a[1]) / L, o = pip((a[0] + d[0]) / 2 - uy * 0.01, (a[1] + d[1]) / 2 + ux * 0.01, P) ? -1 : 1;
      for (let k = 0; k < m; k++) { const x = a[0] + ux * L * (k + 0.5) / m, y = a[1] + uy * L * (k + 0.5) / m; n++; [0.04, 0.12, 0.3].forEach((t, q) => { const g = at(x - uy * o * t, y + ux * o * t, c); if (g) v[q].set(g, (v[q].get(g) || 0) + 1); }); } });
    if (!n) continue; const R = [...v[1]].sort((p, q) => q[1] - p[1]).map(p => p[0])[0]; if (!R) { no('まわりに区画が無い'); continue; }
    const s = v.map(m => (m.get(R) || 0) / n); if (s.some(q => q < 0.9)) { no('まわり ' + s.map(q => q.toFixed(2)).join(' ')); continue; }
    if (R.f.hand || skip(R.f.i) || !key(R.f.name) || BOXED.test(key(R.f.name)) || R.f.area < f.area * 4 || R.f.area > 200) { no('まわりの区画'); continue; }
    const w = b[2] - b[0], h = b[3] - b[1], D = (segs || []).filter(q => q && Math.min(q[0], q[2]) >= b[0] - 0.06 && Math.max(q[0], q[2]) <= b[2] + 0.06 && Math.min(q[1], q[3]) >= b[1] - 0.06 && Math.max(q[1], q[3]) <= b[3] + 0.06 && Math.abs(q[2] - q[0]) >= w * 0.6 && Math.abs(q[3] - q[1]) >= h * 0.6);
    if (D.some(q => (q[2] - q[0]) * (q[3] - q[1]) > 0) && D.some(q => (q[2] - q[0]) * (q[3] - q[1]) < 0)) { no('×印'); continue; }
    if (!plan.has(R)) plan.set(R, []); plan.get(R).push(c); }
  if (!plan.size) return none;
  const op = liveOpen(faces, open), gone = new Set(), out = [], merged = [], split = {}, names = {}; let next = Math.max(...F.map(q => q.f.i)) + 1;
  const pos = t => { const k = (texts || []).findIndex(q => q && key(q.t) === key(t)); return k < 0 ? 1e9 : k; };
  for (const [R, G] of plan) { const i = next++, mem = [R.f, ...G.map(c => c.f)], keep = {}; mem.forEach(f => { gone.add(f); const k = String(f.i); if (op[k]) keep[k] = op[k]; delete op[k]; }); if (keep[String(R.f.i)]) op[String(i)] = keep[String(R.f.i)];
    /* 「BEDROOM 1」の中の「BED1」のように、まわりの名前に入っている物は足さない */
    const r0 = key(R.f.name), add = G.map(c => c.f.name).filter(t => isRoomName(t) && !r0.includes(key(t)) && !r0.startsWith(key(t).replace(/[0-9]+$/, '')));
    const name = [R.f.name, ...add].map((t, k) => ({ t, k, p: pos(t) })).sort((a, b) => a.p - b.p || a.k - b.k).map(q => q.t).join('・');
    out.push({ ...R.f, i, name, merged: mem.map(f => f.i), isles: G.length }); merged.push({ i, from: mem.map(f => f.i) }); split[i] = { faces: mem, open: keep }; names[i] = name; }
  return { faces: (faces || []).filter(f => !gone.has(f)).concat(out), open: op, merged, split, names };
}
