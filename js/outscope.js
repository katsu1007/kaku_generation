/* 工事の対象外にしておく区画（階段室・エレベーター・PS・EPS）を見分ける（kaku_generation・2026-12-26。KAKU で決めた決まりを写した物）。
 * かつが決めた事（2026-12-24・どの図面でも）：階段室と EV は工事の対象外。PS・EPS も対象外。「工事対象外」と書いてある所も対象外。上の階の PS・EPS・階段・EV と同じ位置・同じ大きさの所も、上から通っているので対象外。
 * 印を付けるだけで、区画は消さない・広さも変えない。「まだ部屋にしていない区画を全部選ぶ」に入れないだけで、タップすれば今まで通り部屋にできる。
 * 見分けるのは、理由を言える物だけ：
 *  1. 中に「階段室」「EV」「PS」などの字があり、ほかの部屋の名前が無い区画（1つにつながった廊下などには付けない）
 *  2. 階段の進む矢印の線が通っている、名前の無い区画（踊り場）
 *  3. 1枚に並べて描いた、ほかの階の 1・2 と同じ位置・同じ大きさの、名前も器具も無い区画（ほかの区画も同じずれで3つ以上重なる時だけ）
 *     （吹抜は使わない。吹抜の下の階には床がある）
 *  4. 窓ぎわの小さいくぼみ（据え付けの所。2026-12-27 に KAKU から写した）：1.3㎡ 未満・奥行 90cm 以下・外の壁ぎわ（部屋の反対側 3m に、区画が1つも無い）・両横は壁の中・名前も器具も扉も無い、が全部そろう物
 *  5. 「吹抜」と書いてある区画（その階には床が無い・2026-12-27。「上部吹抜」は下の階で、床があるので付けない） */
import { classify, isRoomName } from './reader2/text.js';
import { isExcl } from './exclzone.js';
const pip = (x, y, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
const nm = t => String(t == null ? '' : t).normalize('NFKC').replace(/\s+/g, '');
const STAIR_RE = /^(屋?[内外]?(避難)?階段[室A-Z0-9１-９]*|階段・?踊り?場|踊り?場|STAIRS?|STAIRCASE)$/i, EV_RE = /^(EV|ELV|E\.V\.?|エレベーター?)$/i, PS_RE = /^(PS|EPS|P\.S\.?|PS[・/,]EPS|EPS[・/,]PS|パイプ(スペース|シャフト))$/i, VOID_RE = /^(吹き?抜け?|吹き?抜け?部分?|VOID|ボイド)$/i;
export const scopeKind = t => { const n = nm(t); return STAIR_RE.test(n) ? 'stair' : EV_RE.test(n) ? 'ev' : PS_RE.test(n) ? 'ps' : VOID_RE.test(n) ? 'void' : ''; };
const NAME = { stair: '階段', ev: 'エレベーター', ps: 'PS・EPS（配管・電気の通り道）', void: '吹抜' };

const pathsOf = new WeakMap();   // 階段の線は図面ごとに1回だけ探す（区画を直すたびに探し直さない）
export function outOfScope({ faces = [], texts = [], fixtures = [], segs = [], off = {}, open = {}, doors = [] } = {}) {
  const M = {}, P = (faces || []).filter(f => f && f.poly && f.poly.length >= 3 && !f.hand).slice().sort((a, b) => a.area - b.area), T = (texts || []).filter(t => t && t.t != null && isFinite(t.x) && isFinite(t.y));
  const put = (f, k, why) => { M[f.i] = { s: 'out', type: k, why }; };
  const kidsOf = f => P.filter(g => g !== f && g.area < f.area * 0.9 && pip(g.cx, g.cy, f.poly));
  /* その区画の中（中の小さい区画は除く）に書いてある、階段・EV・PS ではない部屋の名前・天井高 */
  const R = T.filter(t => !scopeKind(t.t) && (isRoomName(t.t) || classify(t.t) === 'ch')), memoO = new Map();   // 部屋の名前・天井高の字（1回だけ選り分ける）
  const other = f => { if (memoO.has(f)) return memoO.get(f); let v = String(f.name || '').split('・').some(n => n && !scopeKind(n) && isRoomName(n));
    if (!v) { const Q = R.filter(t => pip(t.x, t.y, f.poly)), K = Q.length ? kidsOf(f) : []; v = Q.some(t => !K.some(g => pip(t.x, t.y, g.poly))); }
    memoO.set(f, v); return v; };
  const hit = new Map();
  for (const t of T) { const k = scopeKind(t.t); if (!k) continue; const f = P.find(q => pip(t.x, t.y, q.poly)); if (f && !hit.has(f)) hit.set(f, k); }
  P.forEach(f => { const k = f.name && !hit.has(f) ? scopeKind(f.name) : ''; if (k) hit.set(f, k); });
  /* 図面に「工事対象外」と書いてある所：切り分けた囲い（js/exclzone.js の excl）と、その字だけがある閉じた区画 */
  P.forEach(f => { if (f.excl) put(f, 'excl', '図面に「工事対象外」と書いてある所です（㎡に入れません）'); });
  for (const t of T) { if (!isExcl(t.t)) continue; const f = P.find(q => pip(t.x, t.y, q.poly)); if (f && !M[f.i] && !nm(f.name) && f.area <= 200 && !other(f)) put(f, 'excl', '図面に「工事対象外」と書いてある所です（㎡に入れません）'); }
  hit.forEach((k, f) => { if (M[f.i] || f.area > (k === 'ps' ? 10 : k === 'void' ? 200 : 40) || other(f)) return; put(f, k, k === 'void' ? '吹抜です。この階には床が無いので、工事の対象外にしています（壁や天井を工事する時は、タップして部屋にしてください）' : NAME[k] + 'です（工事の対象外にしています）'); });
  let S = segs && segs.length ? pathsOf.get(segs) : []; if (!S) { S = stairPaths(segs); pathsOf.set(segs, S); }
  if (S.length) P.forEach(f => {
    if (M[f.i] || nm(f.name) || other(f)) return;
    const inside = Math.max(...S.map(L => L.reduce((n, s) => { const l = Math.hypot(s[2] - s[0], s[3] - s[1]), k = Math.max(1, Math.ceil(l / 0.05)); let c = 0; for (let i = 0; i < k; i++) { const u = (i + 0.5) / k; if (pip(s[0] + (s[2] - s[0]) * u, s[1] + (s[3] - s[1]) * u, f.poly)) c++; } return n + l * c / k; }, 0)));
    if (inside < 0.5 || f.area > inside * 3) return;   // 線が入口をかすめただけの広い所には付けない
    put(f, 'stair', '階段の進む向きの矢印が通っています（階段・踊り場と見て、工事の対象外にしています）');
  });
  /* 上下の階で同じ場所 */
  const box = f => { const xs = f.poly.map(q => q[0]), ys = f.poly.map(q => q[1]); return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]; };
  const B = P.filter(f => f.area >= 1.3).map(f => ({ f, b: box(f) })), near = (a, b, dx, dy, tol) => Math.abs(a[0] + dx - b[0]) <= tol && Math.abs(a[1] + dy - b[1]) <= tol && Math.abs(a[2] + dx - b[2]) <= tol && Math.abs(a[3] + dy - b[3]) <= tol;
  const src = B.filter(q => M[q.f.i] && M[q.f.i].type !== 'void'), memo = new Map();
  const same = (dx, dy) => { const key = Math.round(dx * 5) + ',' + Math.round(dy * 5); if (!memo.has(key)) memo.set(key, B.filter(a => B.some(b => b !== a && near(a.b, b.b, dx, dy, 0.25))).length); return memo.get(key); };
  if (src.length) B.forEach(q => {
    if (nm(q.f.name) || M[q.f.i] || q.f.area > 40 || other(q.f)) return;
    if ((fixtures || []).some(x => x && x.b && x.t !== 'other' && pip((x.b[0] + x.b[2]) / 2, (x.b[1] + x.b[3]) / 2, q.f.poly))) return;
    const m = src.find(a => { const w = a.b[2] - a.b[0], h = a.b[3] - a.b[1], W = q.b[2] - q.b[0], H = q.b[3] - q.b[1]; if (Math.abs(w - W) > 0.25 || Math.abs(h - H) > 0.25) return false;
      const dx = q.b[0] - a.b[0], dy = q.b[1] - a.b[1]; return Math.hypot(dx, dy) > 5 && same(dx, dy) - 1 >= 3; });
    if (m) put(q.f, M[m.f.i].type, 'ほかの階の同じ場所が' + NAME[M[m.f.i].type] + 'です（工事の対象外にしています）');
  });
  /* 窓ぎわの小さいくぼみ。「区画ではない」にした外の帯は、区画が無いのと同じに見る */
  const live = P.filter(f => !off[f.i]), LB = live.map(f => [f, box(f)]);
  const inBox = (x, y, b, m = 0) => x >= b[0] - m && x <= b[2] + m && y >= b[1] - m && y <= b[3] + m;
  live.forEach(f => {
    if (!(f.area < 1.3) || nm(f.name) || M[f.i]) return; const b = box(f); if (Math.min(b[2] - b[0], b[3] - b[1]) > 0.9) return;
    if (T.some(t => (isRoomName(t.t) || scopeKind(t.t)) && inBox(t.x, t.y, b)) || (fixtures || []).some(x => x && x.b && x.t !== 'other' && inBox((x.b[0] + x.b[2]) / 2, (x.b[1] + x.b[3]) / 2, b))) return;
    if ((open[f.i] || open[String(f.i)] || []).some(r => r && r.ty === 'd') || (doors || []).some(d => d && d.c && (inBox(d.c[0], d.c[1], b, 0.15) || d.m && inBox((d.c[0] + d.m[0]) / 2, (d.c[1] + d.m[1]) / 2, b, 0.15)))) return;
    const mx = (b[0] + b[2]) / 2, my = (b[1] + b[3]) / 2, near2 = LB.filter(([g, q]) => g !== f && q[0] < b[2] + 3.1 && q[2] > b[0] - 3.1 && q[1] < b[3] + 3.1 && q[3] > b[1] - 3.1);
    const at = (x, y) => near2.find(([g]) => pip(x, y, g.poly)), w = b[2] - b[0], h = b[3] - b[1];
    /* 部屋の側（ふちの外 20cm までに 4㎡ 以上の区画）の反対側 3m に区画が無く、くぼみの両横（30cm まで）は壁の中（区画が無い）で、少なくとも片方の横は部屋の内側の壁が続いている（部屋の側の区画がくぼみの端より先まである）。
     * 家具で切れた部屋の中の切れ端（ベッドの頭の上・机の所）は、横が部屋の床か、部屋の端の壁なので当たらない */
    /* 横に並んだ、同じ奥行の小さいくぼみ（窓が続く所）は壁と同じに見る */
    const twin = ([g, q], dx) => g.area < 1.3 && !nm(g.name) && (dx ? Math.abs(q[0] - b[0]) < 0.1 && Math.abs(q[2] - b[2]) < 0.1 : Math.abs(q[1] - b[1]) < 0.1 && Math.abs(q[3] - b[3]) < 0.1);
    const ok = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => {
      const ex = dx > 0 ? b[2] : dx < 0 ? b[0] : mx, ey = dy > 0 ? b[3] : dy < 0 ? b[1] : my, ox = dx > 0 ? b[0] : dx < 0 ? b[2] : mx, oy = dy > 0 ? b[1] : dy < 0 ? b[3] : my;
      const g = [0.08, 0.14, 0.2].map(d => at(ex + dx * d, ey + dy * d)).find(Boolean); if (!g || g[0].area < 4) return false;
      for (let d = 0.1; d <= 3; d += 0.1) if (at(ox - dx * d, oy - dy * d)) return false;
      const half = (dx ? h : w) / 2, L = [1, -1].map(k => { const px = dx ? 0 : k, py = dx ? k : 0; if ([0.08, 0.18, 0.3].some(d => { const q = at(mx + px * (half + d), my + py * (half + d)); return q && !twin(q, dx); })) return 0;
        return [0.2, 0.3].every(d => { const q = [ex + dx * 0.2 + px * (half + d), ey + dy * 0.2 + py * (half + d)]; return pip(q[0], q[1], g[0].poly); }) ? 2 : 1; });
      return L[0] && L[1] && (L[0] === 2 || L[1] === 2);
    });
    if (!ok) return;
    put(f, 'nook', '窓ぎわ・外の壁ぎわの小さいくぼみです（据え付けの所と見て、工事の対象外にしています）');
  });
  return M;
}

/* 階段の進む線：矢印で終わる縦・横につながった線で、同じ間隔（20〜35cm）に並ぶ踏み板を5本以上、真ん中寄りで横切る物。「階段」の字が無くても、階段と踊り場が分かる。
 * 両端が矢印の線（寸法線）は使わない。戻り：[[[x1, y1, x2, y2], …], …] */
export function stairPaths(segs) {
  const E = new Map(), K = (x, y) => Math.round(x * 50) + ',' + Math.round(y * 50), len = s => Math.hypot(s[2] - s[0], s[3] - s[1]);
  segs.forEach((s, i) => { [[s[0], s[1], 0], [s[2], s[3], 1]].forEach(([x, y, e]) => { const k = K(x, y); if (!E.has(k)) E.set(k, []); E.get(k).push([i, e, x, y]); }); });
  const at = (x, y) => { const o = [], a = Math.round(x * 50), b = Math.round(y * 50); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) (E.get((a + i) + ',' + (b + j)) || []).forEach(q => { if (Math.hypot(q[2] - x, q[3] - y) <= 0.01) o.push(q); }); return o; };
  const axis = s => Math.abs(s[3] - s[1]) <= 0.004 ? 0 : Math.abs(s[2] - s[0]) <= 0.004 ? 1 : -1, other = (s, e) => e ? [s[0], s[1]] : [s[2], s[3]];
  /* 矢印：線の端に、後ろへ開く短い斜めの線が両側に1本ずつ */
  const arrow = (i, x, y) => { const s = segs[i], v = axis(s), l = len(s), back = Math.hypot(s[0] - x, s[1] - y) < 0.011 ? [s[2] - s[0], s[3] - s[1]] : [s[0] - s[2], s[1] - s[3]], side = { 1: [], '-1': [] };
    at(x, y).forEach(([j, e]) => { if (j === i) return; const q = segs[j], m = len(q); if (m < 0.04 || m > 0.4 || axis(q) >= 0) return; const o = other(q, e), dx = o[0] - x, dy = o[1] - y, c = (dx * back[0] + dy * back[1]) / (m * l); if (c < 0.6) return; side[(v ? dx : dy) > 0 ? 1 : -1].push(j); });
    return side[1].length && side[-1].length ? [...side[1], ...side[-1]] : null; };
  const flat = [[], []]; segs.forEach(s => { const v = axis(s), l = len(s); if (v >= 0 && l >= 0.6 && l <= 4) flat[v].push(v ? [s[0], Math.min(s[1], s[3]), Math.max(s[1], s[3])] : [s[1], Math.min(s[0], s[2]), Math.max(s[0], s[2])]); });
  const treads = s => { const v = axis(s), w = 1 - v, c = s[w], a = Math.min(s[v], s[v + 2]), b = Math.max(s[v], s[v + 2]), P = [...new Set(flat[w].filter(q => q[0] >= a - 0.02 && q[0] <= b + 0.02 && c - q[1] >= 0.15 && q[2] - c >= 0.15).map(q => Math.round(q[0] * 1000) / 1000))].sort((x, y) => x - y);
    return P.some((p, i) => P.slice(i + 1).some(q => { const d = q - p; if (d < 0.2 || d > 0.35) return false; let n = 2; while (P.some(r => Math.abs(r - p - d * n) <= 0.012)) n++; return n >= 5; })); };
  const out = [], used = new Set();
  segs.forEach((s, i) => { if (axis(s) < 0 || len(s) < 0.3 || used.has(i)) return;
    [0, 1].forEach(e => { const x = s[e * 2], y = s[e * 2 + 1], A = arrow(i, x, y); if (!A || used.has(i)) return;
      const chain = [i]; let cur = i, p = other(s, e);
      for (let k = 0; k < 6; k++) { const n = at(...p).filter(([j]) => !chain.includes(j) && axis(segs[j]) >= 0 && axis(segs[j]) !== axis(segs[cur]) && len(segs[j]) >= 0.3); if (n.length !== 1) break; cur = n[0][0]; chain.push(cur); p = other(segs[cur], n[0][1]); }
      if (arrow(cur, ...p) || !chain.some(j => len(segs[j]) >= 1 && treads(segs[j]))) return;
      chain.forEach(j => used.add(j));
      out.push(chain.map(j => segs[j].slice(0, 4))); }); });
  return out;
}
