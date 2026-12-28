/* PDF の線を「1つの形」にまとめ直す（かつ「pdfの改善を深掘りしてみようか」・2026-12-27）。
 * CAD の四角・多角形は、PDF の中でもひと続きの道として残っている。1本ずつの線にほどくと、壁に付いた流し台・洗面カウンター・浴槽が
 * 壁の線と見分けられなくなる（正解付き19枚で、DXF なら 181/182 当たる器具が PDF では 130 だった）。
 * ここでは、ひと続きの道・続けて描いた線がつながってできる形を、頂点の並びにして返す。画面に触らない。単位は PDF のポイント */

const J = 0.06;   // 端どうしが同じ点と見る近さ（ポイント。0.02mm）
const near = (a, b) => Math.abs(a[0] - b[0]) <= J && Math.abs(a[1] - b[1]) <= J;

/* 道の切れ端（線・円弧）の並びを、頂点の並び [x, y, ふくらみ] にする。途中で離れていれば null。closed＝最後が最初に戻る */
export function chain(parts) {
  const P = []; let end = null;
  for (const q of parts) {
    const s = q.arc ? [q.arc.x + q.arc.r * Math.cos(q.arc.a0), q.arc.y + q.arc.r * Math.sin(q.arc.a0)] : [q.seg[0], q.seg[1]];
    const e = q.arc ? [q.arc.x + q.arc.r * Math.cos(q.arc.a0 + q.arc.sw), q.arc.y + q.arc.r * Math.sin(q.arc.a0 + q.arc.sw)] : [q.seg[2], q.seg[3]];
    if (end && !near(end, s)) return null;
    P.push([s[0], s[1], q.arc ? Math.tan(q.arc.sw / 4) : 0]); end = e;
  }
  const closed = parts.length > 1 && near(end, P[0]);
  if (!closed) P.push([end[0], end[1], 0]);
  return { pts: P, closed };
}

/* 続けて描いた1本ずつの線（1本＝1つの道で出す CAD がある）が、端どうしつながって元に戻れば、1つの閉じた形。
 * ids＝線ごとの道の番号（描いた順）。返す物：Map(線の番号 → 形の番号)。形は3〜12本、同じ種類の線だけ */
export function loops(segs, single) {
  const o = [];
  for (let i = 0; i < segs.length; i++) {
    if (!single(i)) continue;
    const a = segs[i]; let end = null; const L = [i];
    for (const [s, e] of [[[a[0], a[1]], [a[2], a[3]]], [[a[2], a[3]], [a[0], a[1]]]]) {
      L.length = 1; end = e; let ok = false; const rev = [s === undefined ? 0 : (e[0] === a[0] && e[1] === a[1])];
      for (let j = i + 1; j < segs.length && L.length < 12; j++) {
        if (!single(j) || segs[j][4] !== a[4]) break; const b = segs[j], p = [b[0], b[1]], q = [b[2], b[3]];
        if (near(end, p)) { end = q; rev.push(false); } else if (near(end, q)) { end = p; rev.push(true); } else break;
        L.push(j); if (near(end, s)) { ok = L.length >= 3; break; }
      }
      if (ok) { o.push({ ids: [...L], rev }); i = L[L.length - 1]; break; }
    }
  }
  return o;
}

/* v＝pdfVectors の結果（segs の7つ目・arcs の pid が道の番号、v.paths[番号]＝切れる前の本数）。skip＝読み取りに渡さない線。
 * 返す物：{ polys: [{ pts, closed, ly, dash, segs:[線の番号], arcs:[円弧の番号] }] }。1つでも隠れた・切れた・模様だった形は入れない */
export function shapesOf(v, max, skip = null) {
  const by = new Map(), get = p => { let a = by.get(p); if (!a) by.set(p, a = []); return a; };
  v.segs.forEach((s, i) => { if (s[6] != null) get(s[6]).push({ seg: s, i, k: s[7] }); });
  (v.arcs || []).forEach((c, i) => { if (c.pid != null) get(c.pid).push({ arc: c, i, k: c.k }); });
  const out = [], used = new Set();
  const small = P => { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; P.forEach(q => { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); }); return Math.max(x1 - x0, y1 - y0) <= max; };
  for (const [p, L] of by) {
    const n = (v.paths || [])[p]; if (!(n >= 2) || L.length !== n) continue;
    if (skip && L.some(q => q.seg && skip.has(q.i))) continue;
    L.sort((a, b) => a.k - b.k); if (L.some((q, k) => k && q.k === L[k - 1].k)) continue;
    const c = chain(L); if (!c || !small(c.pts)) continue;
    const f = L[0], ly = f.seg ? f.seg[4] : f.arc.ly, dash = f.seg ? f.seg[5] : f.arc.dash;
    out.push({ ...c, ly, dash, segs: L.filter(q => q.seg).map(q => q.i), arcs: L.filter(q => q.arc).map(q => q.i) }); L.forEach(q => q.seg && used.add(q.i));
  }
  const one = i => { const s = v.segs[i]; return s[6] != null && (v.paths || [])[s[6]] === 1 && !used.has(i) && !(skip && skip.has(i)); };
  for (const { ids, rev } of loops(v.segs, one)) {
    const pts = ids.map((i, k) => { const s = v.segs[i]; return rev[k] ? [s[2], s[3], 0] : [s[0], s[1], 0]; });
    if (small(pts)) out.push({ pts, closed: true, ly: v.segs[ids[0]][4], dash: v.segs[ids[0]][5], segs: ids, arcs: [] });
  }
  return out;
}
