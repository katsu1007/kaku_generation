/* 名前の無い区画に、名前の候補（guess）と天井高を付ける部品。画面に触らない（kaku_generation・2026-12-28）。
 *
 * headNames：便所の改修の図面には、小さい図を1枚にいくつも並べて、それぞれの図の上に「男子トイレ　CH:2394」と見出しを書いた物がある（図の中には名前が無い）。
 *   見出し（部屋の名前と天井高が横に並ぶ字で、どの部屋の中にも無い物）を、すぐ下（または上）の図の部屋に付ける。
 *   図が縦に何段も並ぶと、見出しは上の図と下の図の両方の近くにある。一番上・一番下の図は片側にしか見出しが無いので、それで「見出しは図の上か下か」を決める。決まらない時は付けない
 * toiletNames：便器・小便器がある、名前の無い区画。小便器があれば「男子トイレ」、便器だけなら「トイレ」（女子とは言い切れない）。
 *   便所の候補に入っている、便器のある小さい区画は「〜 ブース」 */
import { joinTexts, isRoomName, isLabelName, cleanRoomName } from './reader2/text.js';
const pip = (x, y, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
const nk = t => String(t == null ? '' : t).normalize('NFKC').replace(/\s+/g, ''), SIDE = /掃除|清掃|用具|道具|物入|収納|倉庫|ブース|^(PS|EPS|DS|SK|EV|MB)$/i, WC = /便所|トイレ|WC|化粧室/i;
const chOf = t => { const m = /^[※(（]*(?:CH|天井高)[=:≒≈]*([1-5][,.]?\d{1,3})(?:mm)?[)）]*$/i.exec(nk(t)); if (!m) return 0; let v = +m[1].replace(',', ''); if (v > 100) v /= 1000; return v >= 1.5 && v <= 5 ? v : 0; };
const isOut = (off, marks) => i => { const m = marks && (marks[i] || marks[String(i)]); return !!(off && off[i]) || !!(m && m.s === 'out'); };
const own = f => { const n = cleanRoomName(f.name); return n && n.split('・').some(q => isRoomName(q)) ? n : ''; };

/* 戻り：{ faces: { 区画の番号: { guess, ch } }, zones: { 候補の番号: 名前 } }（guess の無い物は天井高だけ） */
export function headNames({ faces = [], texts = [], zones = [], off = {}, marks = null } = {}) {
  const out = isOut(off, marks), r = { faces: {}, zones: {} }, live = (faces || []).filter(f => f && f.poly && f.poly.length > 2 && f.area >= 0.3 && f.area <= 300 && !out(f.i)); if (!live.length) return r;
  const T = joinTexts(texts || []).texts, free = t => !live.some(f => f.area >= 2 && pip(t.x, t.y, f.poly)), C = T.map(t => ({ x: t.x, y: t.y, v: chOf(t.t) })).filter(t => t.v && free(t)); if (!C.length) return r;
  const H = []; for (const t of T) { if (!isRoomName(t.t) || isLabelName(t.t) || SIDE.test(nk(t.t)) || !free(t)) continue; const c = C.filter(c => Math.abs(c.y - t.y) <= 0.3 && Math.abs(c.x - t.x) <= 4).sort((a, b) => Math.abs(a.x - t.x) - Math.abs(b.x - t.x))[0]; if (c && !H.some(h => h.n === t.t && Math.hypot(h.x - t.x, h.y - t.y) < 0.2)) H.push({ n: t.t, x: t.x, y: t.y, v: c.v }); }
  if (!H.length) return r;
  /* 区画を、45cm 以内でつながるかたまり（1つの図）にまとめる */
  const B = live.map(f => { const X = f.poly.map(p => p[0]), Y = f.poly.map(p => p[1]); return [Math.min(...X), Math.min(...Y), Math.max(...X), Math.max(...Y)]; }), par = live.map((_, i) => i), root = i => { while (par[i] !== i) i = par[i] = par[par[i]]; return i; };
  B.forEach((a, i) => B.forEach((b, j) => { if (j > i && Math.max(a[0], b[0]) - Math.min(a[2], b[2]) <= 0.45 && Math.max(a[1], b[1]) - Math.min(a[3], b[3]) <= 0.45) par[root(i)] = root(j); }));
  const G = new Map(); live.forEach((f, i) => { const k = root(i); if (!G.has(k)) G.set(k, { fs: [], b: [1e9, 1e9, -1e9, -1e9] }); const g = G.get(k), b = B[i]; g.fs.push(f); g.b = [Math.min(g.b[0], b[0]), Math.min(g.b[1], b[1]), Math.max(g.b[2], b[2]), Math.max(g.b[3], b[3])]; });
  const D = [...G.values()].filter(g => g.fs.reduce((s, f) => s + f.area, 0) >= 3);
  /* すぐ上・すぐ下の見出し（2.5m まで・間にほかの図が無い） */
  const free2 = (g, h, up) => !D.some(q => q !== g && h.x >= q.b[0] - 0.5 && h.x <= q.b[2] + 0.5 && (up ? q.b[1] >= g.b[3] && q.b[1] < h.y : q.b[3] <= g.b[1] && q.b[3] > h.y));
  D.forEach(g => { const X = H.filter(h => h.x >= g.b[0] - 0.5 && h.x <= g.b[2] + 0.5); g.up = X.filter(h => h.y >= g.b[3] - 0.1 && h.y - g.b[3] <= 2.5 && free2(g, h, true)); g.dn = X.filter(h => h.y <= g.b[1] + 0.1 && g.b[1] - h.y <= 2.5 && free2(g, h, false)); });
  const up = D.filter(g => g.up.length && !g.dn.length).length, dn = D.filter(g => g.dn.length && !g.up.length).length; if (!up === !dn) return r;   // 上だけの図と下だけの図が、両方ある・両方無い時は決めない
  for (const g of D) { const L = up ? g.up : g.dn; if (L.length !== 1) continue; const h = L[0], named = g.fs.some(f => { const n = own(f); return n && !SIDE.test(nk(n)); }), ids = new Set(g.fs.map(f => f.i)), big = Math.max(...g.fs.map(f => f.area));
    g.fs.forEach(f => { const o = { ch: h.v }; if (!named && !own(f) && (f.area >= 3 || f.area === big)) o.guess = h.n; r.faces[f.i] = o; });
    if (!named) (zones || []).forEach((z, k) => { if (!z.name && (z.faces || []).length && z.faces.every(i => ids.has(i))) r.zones[k] = h.n; }); }
  return r;
}

/* 浴槽 b（箱）が、区画 P の浴槽か。真ん中が区画の中か、浴槽の所が丸ごと切り取られていて、箱のふちの3割以上が区画のふちに付いている（6cm 以内＝間に壁が無い）時（担当表46番。廊下の候補から分けたユニットバスが「トイレ」になっていた） */
export function tubIn(b, P) { const x0 = Math.min(b[0], b[2]), x1 = Math.max(b[0], b[2]), y0 = Math.min(b[1], b[3]), y1 = Math.max(b[1], b[3]); if (pip((x0 + x1) / 2, (y0 + y1) / 2, P)) return true;
  const d = (x, y) => { let m = 9; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[j], c = P[i], dx = c[0] - a[0], dy = c[1] - a[1], l = dx * dx + dy * dy, u = l ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / l)) : 0; m = Math.min(m, Math.hypot(x - a[0] - u * dx, y - a[1] - u * dy)); } return m; };
  let n = 0, k = 0; for (const [ax, ay, bx, by] of [[x0, y0, x1, y0], [x1, y0, x1, y1], [x1, y1, x0, y1], [x0, y1, x0, y0]]) { const m = Math.max(1, Math.round(Math.hypot(bx - ax, by - ay) / 0.05)); for (let i = 0; i < m; i++) { k++; if (d(ax + (bx - ax) * (i + 0.5) / m, ay + (by - ay) * (i + 0.5) / m) <= 0.06) n++; } }
  return n >= 0.3 * k; }

/* fixtures：画面に出す種類（{ t, b }）。戻り：headNames と同じ形（guess だけ） */
export function toiletNames({ faces = [], zones = [], fixtures = [], off = {}, marks = null, names = {} } = {}) {
  const out = isOut(off, marks), r = { faces: {}, zones: {} }, live = (faces || []).filter(f => f && f.poly && f.poly.length > 2 && f.area >= 0.3 && f.area <= 120 && !out(f.i)).sort((a, b) => a.area - b.area), F = new Map(live.map(f => [f.i, f]));
  const has = new Map(), tub = new Set(), at = b => { const x = (b[0] + b[2]) / 2, y = (b[1] + b[3]) / 2; return live.find(f => pip(x, y, f.poly)); };
  (fixtures || []).forEach(x => { if (!x || !x.b || !/^(toilet|urinal|bath)$/.test(x.t) || x.ask) return; const f = at(x.b) || (x.t === 'bath' ? live.find(f => tubIn(x.b, f.poly)) : null); if (!f) return; if (x.t === 'bath') { tub.add(f.i); return; } const e = has.get(f.i) || { toilet: 0, urinal: 0 }; e[x.t]++; has.set(f.i, e); }); tub.forEach(i => { if (has.has(i) && !has.get(i).urinal) { const f = F.get(i); if (!names[f.i] && !names[String(f.i)] && !own(f) && !f.guess && f.area <= 8) r.faces[i] = { guess: '浴室・トイレ' }; } has.delete(i); });   // 浴槽と便器が同じ所にある（ホテルのユニットバス）
  if (!has.size) return r;
  const nameOf = f => (names[f.i] || names[String(f.i)] || own(f) || f.guess || ''), kind = L => (L.some(i => has.get(i) && has.get(i).urinal) ? '男子トイレ' : 'トイレ'), done = new Set();
  (zones || []).forEach((z, k) => { const L = (z.faces || []).filter(i => F.has(i)); if (!L.some(i => has.has(i))) return;
    const main = L.map(i => F.get(i)).sort((a, b) => b.area - a.area)[0], zn = z.name || nameOf(main) || ''; if (zn && !WC.test(nk(zn))) return;
    const n = zn ? cleanRoomName(zn) || zn : kind(L); if (!z.name) r.zones[k] = n;
    L.forEach(i => { const f = F.get(i); if (nameOf(f) || done.has(i)) return; done.add(i); if (f === main) r.faces[i] = { guess: zn && L.length > 1 && has.has(i) && f.area <= 2.2 ? n + ' ブース' : n }; else if (has.has(i) && f.area <= 3.5 && main.area > f.area * 1.3) r.faces[i] = { guess: n + ' ブース' }; }); });
  has.forEach((e, i) => { const f = F.get(i); if (!done.has(i) && !nameOf(f) && !(zones || []).some(z => z.name && (z.faces || []).includes(i))) r.faces[i] = { guess: kind([i]) }; });
  return r;
}
