/* 建物の外の区画を見分ける（かつ「外も区画になってるのやめたい。外周の線を繋げて残りは図枠外の認識にしたい」・2026-12-03）。画面に触らない。
 * 図枠の内側のような大きい区画（300㎡ 超で、中に 10㎡ 以上の区画を3つ以上囲む）がある図面だけ見る（その区画自体は返さない。
 * もともとタップ・全部選ぶから外してある）。
 * 外の帯：区画のふちから外へまっすぐ進み、越える線が1本以下のまま、区画の無い所が 3m 続けば「外に開いている」。
 *   まわりの2割以上が外に開いている区画を外とする（外壁は2本線なので、部屋からは線を2本越える）。
 *   外と見た区画に線1本だけをはさんで まわりの4割以上が接する区画も外（となりの帯へ広げる）。
 * 名前・器具・ドア・部屋名の文字のある区画、200㎡ を超える区画、手で囲んだ区画は外にしない。
 * 壁を1本線で描く図面（2本線が3割未満）ではしない。
 * 返す物：外と見た区画の i の配列 */
import { isRoomName } from './reader2/text.js';
const pip = (x, y, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
const cross = (a, b, c, d) => { const o = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]); const d1 = o(a, b, c), d2 = o(a, b, d), d3 = o(c, d, a), d4 = o(c, d, b); return d1 * d2 <= 0 && d3 * d4 <= 0 && !(d1 === 0 && d2 === 0); };

const perOf = P => { let s = 0; for (let i = 0, j = P.length - 1; i < P.length; j = i++) s += Math.hypot(P[i][0] - P[j][0], P[i][1] - P[j][1]); return s || 1e9; };

const STORE = /^(CL|WIC|SIC|PS|EPS|DS|MB|UB|収納|物入|押入|納戸|パントリー|クロ[ーｰ]?ゼット|キッチン|LDK|DK|浴槽|シャワー|テラス席|バルコニー)$/i;   // 収納・PS などの短い名前（細長い収納が外の帯に見えることがある・2026-12-26）
const ROOMTX = /室|所|庫|ホール|廊下|便所|トイレ|WC|洗面|湯沸|給湯|倉|ロッカ|更衣|事務|会議|応接|休憩|ロビー|玄関|風除|階段/;
const FIRM = /株式会社|有限会社|建築士|事業本部|登録|設計/;   // 表題欄の会社名（「一級建築士事務所」は部屋の名前ではない）
const isStore = t => STORE.test(String(t.t || '').normalize('NFKC').replace(/\s+/g, '')), nameText = (texts, P) => (texts || []).some(t => t && (isStore(t) || (isRoomName(t.t) && !FIRM.test(String(t.t)))) && pip(t.x, t.y, P));
const OUTROOM = /^(屋外|屋上|客室|ウッド|ルーフ)?テラス$|^(屋外|露天|半露天|貸切|客室)(風呂|温泉|浴場)$|^大浴場$/;   // 屋外の部屋の名前（字の全体が同じ時だけ・2026-12-29）
const roomText = (texts, P) => (texts || []).some(t => t && (ROOMTX.test(String(t.t || '')) || isStore(t) || OUTROOM.test(String(t.t || '').normalize('NFKC').replace(/\s+/g, ''))) && pip(t.x, t.y, P));

export function outsideFaces({ faces = [], segs = [], texts = [], fixtures = [], doors = [], regions = [], sheets = [], why = null } = {}) {
  const F = faces.filter(f => f && Number.isInteger(f.i) && f.poly && f.poly.length >= 3 && f.area > 0);
  if (F.length < 3) return [];
  const bb = new Map(F.map(f => { let a = [1e9, 1e9, -1e9, -1e9]; f.poly.forEach(p => { a = [Math.min(a[0], p[0]), Math.min(a[1], p[1]), Math.max(a[2], p[0]), Math.max(a[3], p[1])]; }); return [f, a]; }));
  const inBox = (q, b) => q[0] >= b[0] && q[1] >= b[1] && q[2] <= b[2] && q[3] <= b[3];
  /* ① 図枠の内側 */
  /* 窓ぎわの足し込み（edgefill.js）で増えた分は数えない（足し込みで 300㎡ を越えて、まわりの部屋が外になった。N1 の事務所・2026-12-16） */
  const a0 = f => (f.edgeFill && Number.isFinite(f.edgeFill.a0) ? f.edgeFill.a0 : f.area);
  const wrap = new Set(F.filter(f => a0(f) > 300 && F.filter(h => h !== f && h.area >= 10 && inBox(bb.get(h), bb.get(f))).length >= 3));
  const out = new Set();
  /* 図面の余白：線の広がりの辺の3つ以上にぴったり沿い（6cm 以内）、広がりの6割以上の広さで、5㎡ 以上の部屋のまわりを3方以上囲んでいる区画（小さい事務所の図：閉じていない廊下の字が余白の中にあり、余白が「廊下」270㎡ になっていた・2026-12-27）。名前があっても外 */
  if (segs.length) { let e = [1e9, 1e9, -1e9, -1e9]; for (const q of segs) if (q) e = [Math.min(e[0], q[0], q[2]), Math.min(e[1], q[1], q[3]), Math.max(e[2], q[0], q[2]), Math.max(e[3], q[1], q[3])];
    for (const f of F) { const b = bb.get(f); if (f.hand || f.area < 0.6 * (e[2] - e[0]) * (e[3] - e[1]) || [0, 1, 2, 3].filter(k => Math.abs(b[k] - e[k]) <= 0.06).length < 3) continue;
      /* 部屋（5㎡ 以上）の四角の、上下左右 1.5m 以内の3方以上にこの区画がある＝部屋のまわりをぐるっと囲んでいる */
      const round = h => { const c = bb.get(h), mx = (c[0] + c[2]) / 2, my = (c[1] + c[3]) / 2; return [[c[0], my, -1, 0], [c[2], my, 1, 0], [mx, c[1], 0, -1], [mx, c[3], 0, 1]].filter(([x, y, dx, dy]) => [0.2, 0.4, 0.7, 1, 1.5].some(o => pip(x + dx * o, y + dy * o, f.poly))).length >= 3; };
      if (F.some(h => h !== f && h.area >= 5 && h.area < f.area / 2 && round(h))) { out.add(f); if (why) why.push({ i: f.i, area: Math.round(f.area * 100) / 100, page: 1 }); } } }
  if (!wrap.size) return [...new Set([...[...out].map(f => f.i), ...hullOutside(F, bb, fixtures, doors, regions, sheets, why, texts)])];
  /* 線の索引（1m のマス・線が通るマスだけ） */
  const g = new Map(), add = (x, y, k) => { const key = x * 100003 + y; let a = g.get(key); if (!a) g.set(key, a = []); if (a[a.length - 1] !== k) a.push(k); };
  segs.forEach((q, k) => { if (!q) return; const L = Math.hypot(q[2] - q[0], q[3] - q[1]), n = Math.max(1, Math.ceil(L / 0.1));
    for (let t = 0; t <= n; t++) { const x = Math.floor(q[0] + (q[2] - q[0]) * t / n), y = Math.floor(q[1] + (q[3] - q[1]) * t / n); add(x, y, k); } });
  const crossN = (p, q) => { const seen = new Set(); let n = 0; const xa = Math.floor(Math.min(p[0], q[0])), xb = Math.floor(Math.max(p[0], q[0])), ya = Math.floor(Math.min(p[1], q[1])), yb = Math.floor(Math.max(p[1], q[1]));
    for (let x = xa; x <= xb; x++) for (let y = ya; y <= yb; y++) for (const k of g.get(x * 100003 + y) || []) { if (seen.has(k)) continue; seen.add(k); const s = segs[k]; if (cross(p, q, [s[0], s[1]], [s[2], s[3]])) n++; } return n; };
  /* 2本線の図面か（2本線の長さが3割以上） */
  let pl = 0, tl = 0;
  const step = Math.max(1, Math.floor(segs.length / 4000));
  for (let i = 0; i < segs.length; i += step) { const s = segs[i]; if (!s) continue; const L = Math.hypot(s[2] - s[0], s[3] - s[1]); if (L < 0.3) continue; tl += L;
    const ux = (s[2] - s[0]) / L, uy = (s[3] - s[1]) / L, mx = (s[0] + s[2]) / 2, my = (s[1] + s[3]) / 2;
    let hit = false; for (const d of [0.08, 0.12, 0.18, 0.25, 0.35]) { for (const sg of [1, -1]) { if (crossN([mx, my], [mx - uy * d * sg, my + ux * d * sg]) >= 1) { hit = true; break; } } if (hit) break; }
    if (hit) pl += L; }
  if (!tl || pl < tl * 0.3) return [...out].map(f => f.i);
  const faceAt = (x, y, skip) => { let best = null; for (const f of F) { if (f === skip) continue; const b = bb.get(f); if (x < b[0] || x > b[2] || y < b[1] || y > b[3]) continue; if (pip(x, y, f.poly) && (!best || f.area < best.area)) best = f; } return best; };
  const fx = (fixtures || []).filter(x => x && x.b && x.t !== 'other').map(x => [(x.b[0] + x.b[2]) / 2, (x.b[1] + x.b[3]) / 2]);
  const DR = (doors || []).filter(d => d && d.c);
  /* 区画の索引（2m のマス） */
  const fg = new Map();
  F.forEach(f => { if (wrap.has(f)) return; const b = bb.get(f); for (let x = Math.floor(b[0] / 2); x <= Math.floor(b[2] / 2); x++) for (let y = Math.floor(b[1] / 2); y <= Math.floor(b[3] / 2); y++) { const k = x * 100003 + y; let a = fg.get(k); if (!a) fg.set(k, a = []); a.push(f); } });
  const inFace = (x, y, skip) => { for (const f of fg.get(Math.floor(x / 2) * 100003 + Math.floor(y / 2)) || []) { if (f === skip) continue; const b = bb.get(f); if (x < b[0] || x > b[2] || y < b[1] || y > b[3]) continue; if (pip(x, y, f.poly)) return true; } return false; };
  /* 区画の外へまっすぐ進んで、区画の無い所が 3m 続く所まで、越える線が1本以下なら「外に開いている」 */
  const inWrap = (x, y) => { for (const w of wrap) { const b = bb.get(w); if (x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3] && pip(x, y, w.poly)) return true; } return false; };
  const openOut = (x, y, nx, ny, self) => { let lines = 0, free = 0, px = x, py = y;
    for (let o = 0.05; o <= 40; o += 0.1) { const qx = x + nx * o, qy = y + ny * o; lines += crossN([px, py], [qx, qy]); px = qx; py = qy;
      /* 図枠の内側の区画から出た（図枠の線まで、ほかの区画に入らずに来た）＝建物の外。建物と図枠の間が 3m 無い図面（工場Aの右の帯） */
      if (free >= 0.5 && !inFace(qx, qy, null) && !inWrap(qx, qy)) return true;
      if (lines > 1) return false;
      if (inFace(qx, qy, null)) { if (o > 0.6 || !pip(qx, qy, self.poly)) free = 0; if (!pip(qx, qy, self.poly)) return false; } else if ((free += 0.1) >= 3) return true; }
    return false; };
  const cand = [];
  for (const f of F) {
    if (wrap.has(f) || f.area > 200 || f.hand) continue;
    if (String(f.name || '').trim()) continue;
    if (fx.some(c => pip(c[0], c[1], f.poly)) || DR.some(d => pip(d.c[0], d.c[1], f.poly))) continue;
    if (roomText(texts, f.poly)) continue;
    cand.push(f);
    const P = f.poly; let tot = 0, thin = 0;
    for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[j], b = P[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 0.05) continue;
      let nx = -(b[1] - a[1]) / L, ny = (b[0] - a[0]) / L; const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2; if (pip(mx + nx * 0.02, my + ny * 0.02, P)) { nx = -nx; ny = -ny; }
      const k = Math.max(1, Math.round(L / 0.5));
      for (let s = 0; s < k; s++) { const t = (s + 0.5) / k, w = L / k; tot += w; if (openOut(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, nx, ny, f)) thin += w; } }
    if (tot && thin >= tot * 0.2) { out.add(f); if (why) why.push({ i: f.i, area: Math.round(f.area * 100) / 100, thin: Math.round(thin / tot * 100) }); }
  }
  /* 外と見た区画に、線1本だけをはさんで まわりの4割以上が接する区画も外（となりの帯へ広げる。3回まで） */
  const faceAtP = (x, y, skip) => { let best = null; for (const h of fg.get(Math.floor(x / 2) * 100003 + Math.floor(y / 2)) || []) { if (h === skip) continue; const b = bb.get(h); if (x < b[0] || x > b[2] || y < b[1] || y > b[3]) continue; if (pip(x, y, h.poly) && (!best || h.area < best.area)) best = h; } return best; };
  for (let it = 0; it < 3; it++) { let grew = false;
    for (const f of cand) { if (out.has(f)) continue; const P = f.poly; let tot = 0, adj = 0;
      for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[j], b = P[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 0.05) continue;
        let nx = -(b[1] - a[1]) / L, ny = (b[0] - a[0]) / L; const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2; if (pip(mx + nx * 0.02, my + ny * 0.02, P)) { nx = -nx; ny = -ny; }
        const k = Math.max(1, Math.round(L / 0.5));
        for (let s = 0; s < k; s++) { const t = (s + 0.5) / k, w = L / k, x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t; tot += w;
          for (let o = 0.04; o <= 0.12; o += 0.04) { const h = faceAtP(x + nx * o, y + ny * o, f); if (!h) continue; if (out.has(h) && crossN([x - nx * 0.02, y - ny * 0.02], [x + nx * o, y + ny * o]) <= 1) adj += w; break; } } }
      if (tot && adj >= tot * 0.4) { out.add(f); grew = true; if (why) why.push({ i: f.i, area: Math.round(f.area * 100) / 100, adj: Math.round(adj / tot * 100) }); } }
    if (!grew) break; }
  /* 外の帯にはさまれた小さいかたまり（建物の外の階段・踊り場。かつ「区画ではない」・2026-12-06）：
   * まだ外と見ていない候補の区画を、線1本以下をはさんで接するものどうしでまとめ、まとまりの外まわりから外へ 3m まで進む。
   * 線1本以下で外の区画・区画の無い所に出る所がまわりの半分以上、部屋（外でない区画）に当たる所が3割以下で、
   * 合計 30㎡ 以下なら、まとまりごと外とする */
  const rest = cand.filter(f => !out.has(f)), inRest = new Set(rest), comp = new Map();
  const nbr = (f, x, y, nx, ny) => { for (let o = 0.04; o <= 0.12; o += 0.04) { const h = faceAtP(x + nx * o, y + ny * o, f); if (h) return crossN([x - nx * 0.02, y - ny * 0.02], [x + nx * o, y + ny * o]) <= 1 ? h : null; } return null; };
  const edges = f => { const r = [], P = f.poly; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[j], b = P[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 0.05) continue;
      let nx = -(b[1] - a[1]) / L, ny = (b[0] - a[0]) / L; const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2; if (pip(mx + nx * 0.02, my + ny * 0.02, P)) { nx = -nx; ny = -ny; }
      const k = Math.max(1, Math.round(L / 0.3)); for (let s = 0; s < k; s++) { const t = (s + 0.5) / k; r.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, nx, ny, L / k]); } } return r; };
  rest.forEach(f => { if (comp.has(f)) return; const g = [f]; comp.set(f, g);
    for (let q = 0; q < g.length; q++) for (const [x, y, nx, ny] of edges(g[q])) { const h = nbr(g[q], x, y, nx, ny); if (h && inRest.has(h) && !comp.has(h)) { comp.set(h, g); g.push(h); } } });
  for (let it = 0; it < 4; it++) { let grew = false;
  for (const g of new Set(comp.values())) {
    if (out.has(g[0])) continue;
    if (g.reduce((s, f) => s + f.area, 0) > 30) continue;
    const mine = new Set(g); let tot = 0, outw = 0, inw = 0;
    for (const f of g) for (const [x, y, nx, ny, w] of edges(f)) {
      const h0 = nbr(f, x, y, nx, ny); if (h0 && mine.has(h0)) continue;
      tot += w; let lines = 0, px = x, py = y, free = 0, res = null;
      for (let o = 0.05; o <= 3; o += 0.1) { const qx = x + nx * o, qy = y + ny * o; lines += crossN([px, py], [qx, qy]); px = qx; py = qy;
        if (lines > 2) break;
        const h = faceAtP(qx, qy, null); if (h && (mine.has(h) || inRest.has(h))) { free = 0; continue; }
        if (h && !wrap.has(h)) { res = out.has(h) ? 'o' : lines <= 1 ? 'i' : null; break; }
        if ((free += 0.1) >= 1) { res = 'o'; break; } }
      if (res === 'o') outw += w; else if (res === 'i') inw += w; }
    if (tot && ((outw >= tot * 0.5 && inw <= tot * 0.3) || (outw >= tot * 0.4 && inw <= tot * 0.05))) { g.forEach(f => { out.add(f); inRest.delete(f); if (why) why.push({ i: f.i, area: Math.round(f.area * 100) / 100, grp: Math.round(outw / tot * 100) }); }); grew = true; }
  }
  if (!grew) break; }
  return [...out].map(f => f.i);
}

/* 図枠の内側の大きい区画が無い図面（便所A：図面の外の帯・見出しの帯・図と図の間が区画になる。かつ「図面外も区画になってるよ」・2026-12-07）。
 * 器具・ドアの入っている区画を「建物の中の印」にして、互いに 1m 以内でつながる印の区画ごとに、その点を全部囲む凸の形（建物の外形のめやす）を作る。
 * 器具もドアも入っていない区画で、細い（幅 1.2m 以下）か小さい（2㎡ 以下）物のうち、中の点の7割以上がどの外形にも入らず、2割5分以上が図（シート）の中の外形を全部囲む四角からはみ出す物を外とする（表・表題欄の中の器具は印にしない。名前のある区画は幅 0.5m 以下の見出しの帯だけ）。
 * 印の区画が3つ未満の図面ではしない */
function hullOutside(F, bb, fixtures, doors, regions, sheets, why, texts = []) {
  const inR = (x, y) => (regions || []).some(r => r && r.box && (r.type === 'table' || r.type === 'title') && x >= r.box[0] && x <= r.box[2] && y >= r.box[1] && y <= r.box[3]);
  const pts = [];
  (fixtures || []).forEach(x => { if (x && x.b && x.t !== 'other') { const c = [(x.b[0] + x.b[2]) / 2, (x.b[1] + x.b[3]) / 2]; if (!inR(c[0], c[1])) pts.push(c); } });
  (doors || []).forEach(d => { if (d && d.c && !inR(d.c[0], d.c[1])) pts.push(d.m ? [(d.c[0] + d.m[0]) / 2, (d.c[1] + d.m[1]) / 2] : d.c); });
  const smallest = (x, y) => { let best = null; for (const f of F) { const b = bb.get(f); if (x < b[0] || x > b[2] || y < b[1] || y > b[3]) continue; if (pip(x, y, f.poly) && (!best || f.area < best.area)) best = f; } return best; };
  const mark = new Set(); pts.forEach(c => { const f = smallest(c[0], c[1]); if (f && f.area <= 200) mark.add(f); });
  if (mark.size < 3) return [];
  /* 印の区画を 1m 以内でつなぐ */
  const M = [...mark], grp = new Map(), near = (a, b) => { const p = bb.get(a), q = bb.get(b); return p[0] - 1 <= q[2] && q[0] - 1 <= p[2] && p[1] - 1 <= q[3] && q[1] - 1 <= p[3]; };
  M.forEach(f => { if (grp.has(f)) return; const g = [f]; grp.set(f, g); for (let k = 0; k < g.length; k++) for (const h of M) if (!grp.has(h) && near(g[k], h)) { grp.set(h, g); g.push(h); } });
  const hull = P => { const Q = [...P].sort((a, b) => a[0] - b[0] || a[1] - b[1]); if (Q.length < 3) return null; const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const lo = [], up = []; for (const p of Q) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
    for (let i = Q.length - 1; i >= 0; i--) { const p = Q[i]; while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); }
    return lo.slice(0, -1).concat(up.slice(0, -1)); };
  const H = [...new Set(grp.values())].map(g => hull(g.flatMap(f => f.poly))).filter(Boolean);
  const inH = (x, y) => H.some(h => pip(x, y, h));
  /* 図（シート）ごとの、建物の外形を全部囲む四角。外の帯はこの四角からはみ出す（建物と建物の間の廊下・階段は四角の中なので外にしない） */
  const SB = (sheets || []).filter(t => t && t.box && t.kind !== 'table').map(t => t.box);
  const hb = h => { let a = [1e9, 1e9, -1e9, -1e9]; h.forEach(p => { a = [Math.min(a[0], p[0]), Math.min(a[1], p[1]), Math.max(a[2], p[0]), Math.max(a[3], p[1])]; }); return a; };
  const HB = H.map(hb), sheetOf = (x, y) => SB.findIndex(b => x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3]);
  const boxOf = new Map(), outerBox = k => { if (boxOf.has(k)) return boxOf.get(k); let a = null;
    HB.forEach(b => { const cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2; if (sheetOf(cx, cy) !== k) return; a = a ? [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])] : b.slice(); });
    boxOf.set(k, a); return a; };
  const out = [];
  for (const f of F) {
    if (mark.has(f) || f.hand || f.area > 200) continue;
    if (pts.some(c => pip(c[0], c[1], f.poly))) continue;
    /* 外の帯は細い（おおよその幅 1.2m 以下）か小さい（2㎡ 以下）。名前のある区画は細い帯（見出しの帯・幅 0.5m 以下）だけ */
    const w = 2 * f.area / perOf(f.poly);
    if (w > 1.2 && f.area > 2) continue;
    if (w > 0.5 && (String(f.name || '').trim() || nameText(texts, f.poly))) continue;   // 名前の候補に入らない字（CL＝クローゼット・英語の部屋名など）も見る（家の端の収納が「建物の外」になっていた・2026-12-27）
    const b = bb.get(f), st = Math.max(0.05, Math.sqrt((b[2] - b[0]) * (b[3] - b[1]) / 400));
    let n = 0, o = 0, beyond = 0;
    for (let x = b[0] + st / 2; x < b[2]; x += st) for (let y = b[1] + st / 2; y < b[3]; y += st) { if (!pip(x, y, f.poly)) continue; n++; if (!inH(x, y)) o++;
      const ob = outerBox(sheetOf(x, y)); if (!ob || x < ob[0] || x > ob[2] || y < ob[1] || y > ob[3]) beyond++; }
    if (n && o >= n * 0.7 && beyond >= n * 0.25) { out.push(f.i); if (why) why.push({ i: f.i, area: Math.round(f.area * 100) / 100, hull: Math.round(o / n * 100) }); }
  }
  return out;
}

/* 寸法線でふたをされた区画（Codex の検証・2026-12-08。教習所Aの別館：図面の上が描かれておらず、寸法線が区画を閉じていた）。
 * 区画の辺（1.5m 以上）が、図面の線と重なり（3cm 以内・8割以上）、その線の外側 0.5m 以内（外側 5〜40cm に平行な線が3割以上ある＝壁の2本線は除く）に、辺の上に寸法の数字（2〜7桁）が
 * 2つ以上並び、数字の合計が辺の長さの ±12% に入る時、その区画は寸法線で閉じた所とみる（部屋の壁は寸法の数字の鎖には乗らない）。
 * 200㎡ を超える区画・手で囲んだ区画はしない。返す物：区画の i の配列 */
export function dimFaces({ faces = [], segs = [], texts = [] } = {}) {
  const DIM = /^\d{1,3}(,\d{3})*$|^\d{2,5}$/;
  const T = texts.map(t => ({ v: +String(t.t || '').trim().replace(/,/g, ''), s: String(t.t || '').trim(), x: +t.x, y: +t.y }))
    .filter(t => DIM.test(t.s) && t.v >= 50 && t.v <= 99999 && isFinite(t.x) && isFinite(t.y));
  if (T.length < 2) return [];
  const out = [];
  for (const f of faces) {
    if (!f || !Number.isInteger(f.i) || !f.poly || f.poly.length < 3 || f.hand || !(f.area > 0) || f.area > 200) continue;
    const P = f.poly; let cx = 0, cy = 0; P.forEach(p => { cx += p[0]; cy += p[1]; }); cx /= P.length; cy /= P.length;
    let hit = false;
    for (let k = 0; k < P.length && !hit; k++) {
      const a = P[k], b = P[(k + 1) % P.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 1.5) continue;
      const ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L;
      /* 外向き（区画のまん中と反対側） */
      let nx = -uy, ny = ux; if ((cx - a[0]) * nx + (cy - a[1]) * ny > 0) { nx = -nx; ny = -ny; }
      /* 外側 0.5m 以内（先に安い方から見る）・辺の上に並ぶ寸法の数字 */
      const on = T.filter(t => { const d = (t.x - a[0]) * nx + (t.y - a[1]) * ny, u = (t.x - a[0]) * ux + (t.y - a[1]) * uy; return d > 0 && d <= 0.5 && u >= -0.2 && u <= L + 0.2; });
      if (on.length < 2) continue;
      const sum = on.reduce((s, t) => s + t.v, 0) / 1000;
      if (Math.abs(sum - L) > L * 0.12) continue;
      /* 辺に重なる線（平行・3cm 以内）の重なりの長さ */
      let cov = 0;
      for (const s of segs) { if (!s) continue; const d1 = (s[0] - a[0]) * nx + (s[1] - a[1]) * ny, d2 = (s[2] - a[0]) * nx + (s[3] - a[1]) * ny;
        if (Math.abs(d1) > 0.03 || Math.abs(d2) > 0.03) continue;
        const t1 = (s[0] - a[0]) * ux + (s[1] - a[1]) * uy, t2 = (s[2] - a[0]) * ux + (s[3] - a[1]) * uy;
        cov += Math.max(0, Math.min(L, Math.max(t1, t2)) - Math.max(0, Math.min(t1, t2))); }
      if (cov < L * 0.8) continue;
      /* 外側 5〜40cm に平行な線が辺の3割以上ある＝壁の2本線（寸法線ではない） */
      let wall = 0;
      for (const s of segs) { if (!s) continue; const d1 = (s[0] - a[0]) * nx + (s[1] - a[1]) * ny, d2 = (s[2] - a[0]) * nx + (s[3] - a[1]) * ny;
        if (Math.abs(d1 - d2) > 0.02 || d1 < 0.05 || d1 > 0.4) continue;
        const t1 = (s[0] - a[0]) * ux + (s[1] - a[1]) * uy, t2 = (s[2] - a[0]) * ux + (s[3] - a[1]) * uy;
        wall += Math.max(0, Math.min(L, Math.max(t1, t2)) - Math.max(0, Math.min(t1, t2))); }
      if (wall >= L * 0.3) continue;
      hit = true;
    }
    if (hit) out.push(f.i);
  }
  return out;
}

/* 部屋の無い所に取り残された小さい区画（4㎡ 以下・名前なし・器具なし・扉なし）の番号（2026-12-27）。どちらかに当たる物：
 *   ・ひとりぼっち：まわり（35cm 先まで）に、ほかの部屋の区画がほとんど無い（1割2分まで）。バルコニーの寸法線の間・外壁と寸法線の間・EV の中の三角
 *   ・ふたが線1本：まわりの4割以上が、線1本だけ（5〜45cm 外に平行な線が無い）で、その外 1m に何も無い。建物の外壁は2本線で描くので、線1本で外に面した所は部屋ではない（外の柱・寸法線の帯・戸袋の囲い）
 * 壁を線1本で描く図面（4㎡ 以上の部屋の3割以上が、まわりの3割5分以上で線1本だけで外に面している）では、後の方は使わない。人が「元に戻す」で戻せる */
export function loneFaces({ faces = [], segs = [], fixtures = [], open = {}, off = {} } = {}) {
  const A0 = (faces || []).filter(f => f && Number.isInteger(f.i) && f.poly && f.poly.length >= 3 && f.area > 0 && !(off && off[f.i])).map(f => { const b = [1e9, 1e9, -1e9, -1e9]; f.poly.forEach(p => { b[0] = Math.min(b[0], p[0]); b[1] = Math.min(b[1], p[1]); b[2] = Math.max(b[2], p[0]); b[3] = Math.max(b[3], p[1]); }); return { f, b, P: f.poly }; });
  const at = (c, x, y) => { if (x < c.b[0] || x > c.b[2] || y < c.b[1] || y > c.b[3]) return false; let r = false; const P = c.P; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) r = !r; } return r; };
  /* 図枠の内側・建物の外まわりの大きい区画（ほかの区画を8つ以上囲む）は、部屋と数えない */
  const F = A0.filter(c => c.f.area < 60 || A0.filter(g => g !== c && g.f.area < c.f.area && g.f.area >= 0.5 && at(c, g.P[0][0], g.P[0][1]) && at(c, g.P[2][0], g.P[2][1])).length < 8); if (F.length < 3) return [];
  const fx = (fixtures || []).filter(x => x && x.b && x.t !== 'other').map(x => [(x.b[0] + x.b[2]) / 2, (x.b[1] + x.b[3]) / 2]), cand = c => c.f.area <= 4 && !c.f.hand && !String(c.f.name || '').trim() && !(open[c.f.i] || []).some(r => r && r.ty === 'd') && !fx.some(p => at(c, p[0], p[1]));
  const C = new Set(F.filter(cand)); if (!C.size) return [];
  const G = new Map(); (segs || []).forEach(s => { if (!s) return; const l = Math.hypot(s[2] - s[0], s[3] - s[1]); if (l < 0.2) return; const n = Math.ceil(l / 0.5); let last; for (let t = 0; t <= n; t++) { const k = Math.floor(s[0] + (s[2] - s[0]) * t / n) * 100003 + Math.floor(s[1] + (s[3] - s[1]) * t / n); if (k === last) continue; last = k; let a = G.get(k); if (!a) G.set(k, a = new Set()); a.add(s); } });
  const near = (x, y) => { const r = new Set(); for (let i = Math.floor(x - 0.5); i <= Math.floor(x + 0.5); i++) for (let j = Math.floor(y - 0.5); j <= Math.floor(y + 0.5); j++) (G.get(i * 100003 + j) || []).forEach(s => r.add(s)); return r; };
  /* 辺を 10cm おきに見る：[まわりの長さ, 部屋に面した長さ, 線1本で外に面した長さ] */
  const look = c => { let n = 0, room = 0, bare = 0; const R = [c.b[0] - 1.1, c.b[1] - 1.1, c.b[2] + 1.1, c.b[3] + 1.1], N = F.filter(g => g !== c && g.b[0] < R[2] && g.b[2] > R[0] && g.b[1] < R[3] && g.b[3] > R[1]);
    c.P.forEach((a, i) => { const b = c.P[(i + 1) % c.P.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 0.02) return; n += L; const ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L; let wx = -uy, wy = ux; if (at(c, (a[0] + b[0]) / 2 + wx * 0.01, (a[1] + b[1]) / 2 + wy * 0.01)) { wx = -wx; wy = -wy; } const q = Math.max(1, Math.round(L / 0.1));
      for (let t = 0; t < q; t++) { const x = a[0] + ux * L * (t + 0.5) / q, y = a[1] + uy * L * (t + 0.5) / q; let d = 9; for (let o = 0.05; o <= 1.001 && d > 8; o += 0.05) if (N.some(g => (o <= 0.35 + 1e-6 && !C.has(g) || o > 0.05) && at(g, x + wx * o, y + wy * o) && (!C.has(g) || o > 0.35))) d = o; if (d <= 0.35 + 1e-6) room += L / q; if (d < 8 || L < 0.3) continue;
        let wall = false; for (const s of near(x, y)) { const l = Math.hypot(s[2] - s[0], s[3] - s[1]), vx = (s[2] - s[0]) / l, vy = (s[3] - s[1]) / l; if (Math.abs(vx * ux + vy * uy) < 0.98) continue; const p = (x - s[0]) * vx + (y - s[1]) * vy; if (p < 0 || p > l) continue; const o = (s[0] + vx * p - x) * wx + (s[1] + vy * p - y) * wy; if (o > 0.05 && o < 0.45) { wall = true; break; } } if (!wall) bare += L / q; } });
    return [n, room, bare]; };
  const big = F.filter(c => !C.has(c) && c.f.area >= 4), thin = big.filter(c => { const [n, , b] = look(c); return b >= n * 0.35; }).length, one = big.length < 2 || thin >= big.length * 0.3;
  return [...C].filter(c => { const [n, r, b] = look(c); return r <= n * 0.12 || (!one && b >= n * 0.4); }).map(c => c.f.i);
}
