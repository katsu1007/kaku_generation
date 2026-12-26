/* 部屋名が2つ以上ある区画を、扉の無い開口で区切る（事務所の玄関ホールと廊下が1つの区画になっていた・2026-12-17）。画面に触らない。
 *
 * 読み取りの部品は、つながった区画に部屋名が2つ以上あると「玄関ホール・廊下」のように並べる。
 * 扉の無い開口（壁の切れ目）でつながった別の部屋が、1つの区画になっている印なので、その開口を壁の線の続きでふさいで区画を分ける。
 *   区切る線の候補：区画の形の内側の角から、角に付いた辺をまっすぐ延ばして、向かいの辺に当たるまでの線（長さ 0.6〜2.5m＝開口の幅）。
 *   区切ってよい印：その線の上に、開口の両側で図面の線が続いている（壁の線が開口をはさんで一直線に並ぶ）。
 *   区切ってよい時：分けた両方に、別々の部屋名の文字が入る（同じ名前が両方に入る・名前の無い方ができる時は区切らない）。
 *   候補が2つ以上ある時は、分けた形の角の数の合計が少ない方（形が素直な方）、同じなら短い方。分けた後も名前が2つ以上ある方は、もう一度見る（3回まで）。
 * レイヤー名・案件名・区画の番号・座標・部屋名の種類では決めない（文字は「どの名前がどこにあるか」だけに使う）。
 * 返す物：{ faces, open, cut: { 元の区画の番号: { face, open, into: [分けた区画の番号] } } } */

import { classify } from './reader2/text.js';
import { liveOpen } from './openkeys.js';

const pip = (x, y, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
const sArea = P => { let s = 0; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; };
const pArea = P => Math.abs(sArea(P));
const pLen = P => { let s = 0; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; s += Math.hypot(b[0] - a[0], b[1] - a[1]); } return s; };
const dSeg = (x, y, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy || 1e-12; const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / L2)); return Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t); };
const r3 = v => Math.round(v * 1000) / 1000;
const norm = s => String(s || '').normalize('NFKC').replace(/\s+/g, '');

/* 同じ向きに並ぶ点・重なった点を取る */
function simplify(P) {
  let Q = P.filter((p, k) => { const q = P[(k + 1) % P.length]; return Math.hypot(q[0] - p[0], q[1] - p[1]) > 1e-4; });
  for (let again = true; again && Q.length > 3;) { again = false;
    for (let k = 0; k < Q.length; k++) { const a = Q[(k + Q.length - 1) % Q.length], b = Q[k], c = Q[(k + 1) % Q.length];
      const cr = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]), L = Math.hypot(b[0] - a[0], b[1] - a[1]) * Math.hypot(c[0] - b[0], c[1] - b[1]) || 1;
      if (Math.abs(cr) / L < 1e-3 && (b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1]) > 0) { Q.splice(k, 1); again = true; break; } } }
  return Q;
}

/* 区画の中の、部屋名ごとの文字の位置。
 * 読み取りの部品が並べた名前（「玄関ホール・廊下」）のほかに、部品が部屋名と見ない文字（「ラウンジ」「待合」など）も、
 * 区画の中にあれば部屋名として見る（廊下とラウンジが1つの 48㎡ になっていた・2026-12-26）。
 * 家具・注意書き・長い文は使わない。切るのは今まで通り、壁の線が開口の両側に続いている所だけ */
const MORE_RE = /ラウンジ|待合|サロン|アルコーブ|ライブラリ|ギャラリー|ロビー|エントランス|売場|打合|商談|コーナー$/;
/* 読み取りの部品が部屋名と見る文字（js/kaku-engine.html の ROOM_RE と同じ物）。この文字は部品が区画の名前に入れているので、ここでは足さない
 * （名前に無い時は、人が名前を付け直した・まとめる時に外した、など理由がある） */
const KNOWN_RE = /(厨房|調理場|洗い場|洗場|客席|客室|食堂|ホール|カウンター|パントリー|食品庫|冷蔵室|冷凍室|冷蔵庫|冷凍庫|プレハブ|仕込|下処理|ストック|バックヤード|ゴミ置|ごみ置|機械室|電気室|ロッカー|休憩|更衣|更衣室|休憩室|事務室|控室|通路|LDK|L・?D・?K|DK|LD|リビング|ダイニング|キッチン|台所|洋室|和室|寝室|主寝室|子供室|子ども室|書斎|納戸|WIC|W\.?I\.?C|ウォークイン|ｸﾛｰｾﾞｯﾄ|クローゼット|玄関|ホール|廊下|トイレ|便所|WC|洗面|脱衣|浴室|ユニットバス|居間|応接|事務所|店舗|倉庫|物入|押入|納戸|和洋室|個室|^K$)/i;
const NOT_RE = /受付|カウンター|テーブル|デスク|ソファ|ベンチ|キャビネット|ワゴン|チェア|机|椅子|スツール|棚|箱|ブース|※|工事|撤去|新設|既存|扉|ドア|サッシ|手すり/;
const isRoomText = t => { const n = norm(t); return n.length >= 2 && n.length <= 12 && !KNOWN_RE.test(n) && !NOT_RE.test(n) && !/[0-9]{3,}/.test(n) && (MORE_RE.test(n) || classify(n) === 'room'); };
function namePoints(f, texts) {
  const parts = [...new Set(String(f.name || '').split('・').map(s => s.trim()).filter(Boolean))];
  const inside = (texts || []).filter(t => t && f.poly && pip(+t.x, +t.y, f.poly));
  const has = n => parts.some(p => norm(p).includes(n) || n.includes(norm(p)));
  inside.forEach(t => { const n = norm(t.t); if (isRoomText(t.t) && !has(n)) parts.push(n); });
  if (parts.length < 2) return null;
  const at = parts.map(nm => { const n = norm(nm); return { nm, pts: inside.filter(t => n && norm(t.t).includes(n)).map(t => [+t.x, +t.y]) }; }).filter(o => o.pts.length);
  return at.length >= 2 ? at : null;
}

/* 図面の線が、点 p から向き d に、開口の向こう側（0〜0.5m 先から）で同じ直線上に続いているか */
function lineBeyond(segs, p, d, { from = 0, to = 0.5, minLen = 0.3 } = {}) {
  for (const s of segs) { if (!s) continue; const a = [s[0], s[1]], b = [s[2], s[3]], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < minLen) continue;
    const ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L; if (Math.abs(ux * d[1] - uy * d[0]) > 0.02) continue;
    const off = (a[0] - p[0]) * -d[1] + (a[1] - p[1]) * d[0]; if (Math.abs(off) > 0.02) continue;
    const t0 = (a[0] - p[0]) * d[0] + (a[1] - p[1]) * d[1], t1 = (b[0] - p[0]) * d[0] + (b[1] - p[1]) * d[1];
    const lo = Math.min(t0, t1), hi = Math.max(t0, t1); if (hi >= from + minLen * 0.5 && lo <= to) return true; }
  return false;
}

/* 区画を区切る線の候補（内側の角から辺を延ばす） */
function chords(P, segs, { minW = 0.6, maxW = 2.5 } = {}) {
  const n = P.length, sg = Math.sign(sArea(P)), out = [];
  for (let k = 0; k < n; k++) { const a = P[(k + n - 1) % n], v = P[k], c = P[(k + 1) % n];
    const cr = (v[0] - a[0]) * (c[1] - v[1]) - (v[1] - a[1]) * (c[0] - v[0]); if (cr * sg >= 0) continue; /* 内側の角（へこんだ角）だけ */
    for (const [o, back] of [[a, (k + n - 1) % n], [c, k]]) { const L = Math.hypot(v[0] - o[0], v[1] - o[1]); if (L < 1e-3) continue;
      const d = [(v[0] - o[0]) / L, (v[1] - o[1]) / L];
      /* まっすぐ延ばして、最初に当たる辺 */
      let best = null;
      for (let j = 0; j < n; j++) { if (j === k || (j + 1) % n === k) continue; const p = P[j], q = P[(j + 1) % n];
        const ex = q[0] - p[0], ey = q[1] - p[1], den = d[0] * ey - d[1] * ex; if (Math.abs(den) < 1e-9) continue;
        const t = ((p[0] - v[0]) * ey - (p[1] - v[1]) * ex) / den, u = ((p[0] - v[0]) * d[1] - (p[1] - v[1]) * d[0]) / den;
        if (t > 1e-6 && u >= -1e-9 && u <= 1 + 1e-9 && (!best || t < best.t)) best = { t, j, q: [v[0] + d[0] * t, v[1] + d[1] * t] }; }
      if (!best || best.t < minW || best.t > maxW) continue;
      const m = [(v[0] + best.q[0]) / 2, (v[1] + best.q[1]) / 2]; if (!pip(m[0], m[1], P)) continue;
      /* 壁の線が開口の両側にある：角の手前（角に付いた辺の上）と、当たった所の向こう側 */
      if (!lineBeyond(segs, v, [-d[0], -d[1]], { from: 0, to: 0.05 })) continue;
      if (!lineBeyond(segs, best.q, d, { from: 0, to: 0.5 })) continue;
      out.push({ k, j: best.j, a: v, b: best.q, len: best.t, back }); } }
  return out;
}

/* 区画の形を、角 k と辺 j の上の点 b を結ぶ線で2つに分ける */
function cutPoly(P, ch) {
  const n = P.length, A = [ch.a], B = [ch.b];
  for (let i = (ch.k + 1) % n; ; i = (i + 1) % n) { A.push(P[i]); if (i === ch.j) break; }
  A.push(ch.b);
  for (let i = (ch.j + 1) % n; i !== ch.k; i = (i + 1) % n) B.push(P[i]);
  B.push(ch.a);
  return [simplify(A), simplify(B)];
}

function splitOne(poly, at, segs, depth) {
  const P = simplify(poly); if (P.length < 4 || depth > 3) return [{ poly: P, at }];
  let best = null;
  for (const ch of chords(P, segs)) { const [A, B] = cutPoly(P, ch); if (A.length < 3 || B.length < 3) continue;
    const aA = pArea(A), aB = pArea(B); if (aA < 1.5 || aB < 1.5 || Math.abs(aA + aB - pArea(P)) > 0.01 * pArea(P) + 0.01) continue;
    const inA = at.filter(o => o.pts.every(p => pip(p[0], p[1], A))), inB = at.filter(o => o.pts.every(p => pip(p[0], p[1], B)));
    if (!inA.length || !inB.length || inA.length + inB.length !== at.length) continue; /* 同じ名前が両方にある・どちらにも入りきらない名前がある */
    const score = A.length + B.length;
    if (!best || score < best.score - 1e-9 || (score === best.score && ch.len < best.ch.len - 1e-9)) best = { score, ch, A, B, inA, inB }; }
  if (!best) return [{ poly: P, at }];
  const go = (Q, a2) => a2.length >= 2 ? splitOne(Q, a2, segs, depth + 1) : [{ poly: Q, at: a2 }];
  return go(best.A, best.inA).concat(go(best.B, best.inB)).map(r => ({ ...r, chords: (r.chords || []).concat([best.ch]) }));
}

export function splitByNames({ faces = [], open = {}, segs = [], texts = [], off = {} } = {}) {
  const res = { faces, open, cut: {} };
  let nextI = Math.max(-1, ...faces.map(f => +f.i || 0)) + 1, nextNo = Math.max(0, ...faces.map(f => +f.no || 0)) + 1;
  const add = [], drop = new Set(), op = liveOpen(faces, open);
  for (const f of faces) {
    if (!f || !f.poly || f.poly.length < 4 || off[f.i] || f.roomClose) continue;
    const at = namePoints(f, texts); if (!at) continue;
    const pieces = splitOne(f.poly, at, segs, 0); if (pieces.length < 2) continue;
    const A0 = pArea(f.poly), ratio = A0 > 0 && f.area > 0 && f.area / A0 >= 0.9 && f.area / A0 <= 1.3 ? f.area / A0 : 1;
    const allCuts = []; pieces.forEach(pc => (pc.chords || []).forEach(c => { if (!allCuts.includes(c)) allCuts.push(c); }));
    const runs = (open || {})[f.i] || [];
    const nf = pieces.map((pc, k) => { const { i: _i, no: _no, name: _n, area: _a, peri: _p, poly: _q, cx: _x, cy: _y, ...rest } = f;
      const lp = pc.at[0].pts[0];
      return { ...rest, i: nextI++, no: k ? nextNo++ : f.no, name: pc.at.map(o => o.nm).join('・'), area: r3(pArea(pc.poly) * ratio), peri: r3(pLen(pc.poly)), poly: pc.poly.map(p => [r3(p[0]), r3(p[1])]), cx: r3(lp[0]), cy: r3(lp[1]), nameCut: f.i }; });
    /* 開口：元の区画の開口は、いちばん近い辺のある方へ。区切った線は、両方に扉の無い開口として足す（壁に数えない） */
    const near = (P, x, y) => { let d = Infinity; for (let k = 0; k < P.length; k++) d = Math.min(d, dSeg(x, y, P[k], P[(k + 1) % P.length])); return d; };
    nf.forEach(g => { op[g.i] = []; });
    runs.forEach(r => { const mx = (r.a[0] + r.b[0]) / 2, my = (r.a[1] + r.b[1]) / 2; let bi = 0, bd = Infinity; nf.forEach((g, k) => { const d = near(g.poly, mx, my); if (d < bd) { bd = d; bi = k; } }); op[nf[bi].i].push(r); });
    allCuts.forEach(c => { const L = c.len, ux = (c.b[0] - c.a[0]) / L, uy = (c.b[1] - c.a[1]) / L, mx = (c.a[0] + c.b[0]) / 2, my = (c.a[1] + c.b[1]) / 2;
      nf.forEach(g => { if (near(g.poly, mx, my) > 0.02) return; let nn = [-uy, ux]; if (pip(mx + nn[0] * 0.05, my + nn[1] * 0.05, g.poly)) nn = [uy, -ux];
        op[g.i].push({ ty: 'g', len: r3(L), a: [r3(c.a[0]), r3(c.a[1])], b: [r3(c.b[0]), r3(c.b[1])], n: [r3(nn[0]), r3(nn[1])], cut: 1 }); }); });
    delete op[f.i]; drop.add(f.i); add.push(...nf);
    res.cut[f.i] = { face: { ...f }, open: runs, into: nf.map(g => g.i) };
  }
  if (!add.length) return res;
  res.faces = faces.filter(f => !drop.has(f.i)).concat(add); res.open = op;
  return res;
}

/* ゾーン（部屋の候補の範囲・名前）に入っていた元の区画を、分けた区画に付け替える。ゾーンの名前と同じ名前の区画だけ。どれも合わなければ全部。
 * 名前のある区画がどのゾーンにも入らなくなった時（「廊下」のゾーンから分けた「ラウンジ」など）は、その区画のゾーンを足す（足りないと、部屋の候補に出てこない。2026-12-26） */
export function rezoneCut(zones = [], cut = {}, faces = [], newId = null) {
  const byI = new Map(faces.map(f => [f.i, f])), had = new Set((zones || []).flatMap(z => z.faces || []));
  const out = (zones || []).map(z => { const fs = z.faces || []; if (!fs.some(i => cut[i])) return z;
    const zn = norm(z.name);
    return { ...z, faces: [...new Set(fs.flatMap(i => { if (!cut[i]) return [i]; const into = cut[i].into, hit = into.filter(j => zn && String((byI.get(j) || {}).name || '').split('・').some(s => norm(s) === zn)); return hit.length ? hit : into; }))] }; });
  const now = new Set(out.flatMap(z => z.faces || []));
  Object.keys(cut).forEach(k => { const c = cut[k]; if (!had.has(+k) && !had.has(k)) return;
    c.into.forEach(j => { const f = byI.get(j); if (!f || !f.name || now.has(j)) return;
      out.push({ id: newId ? newId() : 'zcut' + j, fixed: false, name: String(f.name), faces: [j], area: Math.round(f.area * 10) / 10, x: f.cx, y: f.cy }); }); });
  return out;
}
