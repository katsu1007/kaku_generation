/* 部屋の境目にならない線を、線の形だけで見分ける（画面に触らない・試し）。
 * AutoCAD の BOUNDARY（境界作成）の考え方を参考にした（コードは使っていない）：
 *   - 境界セット：境目を探す時に使う物を選ぶ。寸法・文字のような注記は境目にしない
 *   - 島：囲まれた中にある、閉じた小さな形（家具など）は、部屋の境目ではない
 * 図面ではレイヤーの名前が当てにならないことが多いので、名前ではなく形で決める。
 *   1) 寸法線：両端に斜めの短い線（寸法の止め）か矢印が付いた線と、その端の補助線
 *   2) 家具の島：4本の線だけで閉じた小さな四角（辺 0.35〜3m・4.5㎡以下）。壁の2本線で囲まれた小部屋、中に小さい部屋の名前（PS・収納など）がある物、
 *      角がほかの線の端とくっついている物は除く
 *   segs  [[x1, y1, x2, y2, まとまりの番号], …]（m）
 *   groups [{ on }]
 *   texts [{ t, x, y }]（m） */
const len = s => Math.hypot(s[2] - s[0], s[3] - s[1]);
const dir = s => { const l = len(s) || 1; return [(s[2] - s[0]) / l, (s[3] - s[1]) / l]; };

/* 点 → その点に端がある線（tol 以内） */
function endIndex(segs, ids, tol) {
  const cell = new Map(), key = (x, y) => Math.floor(x / tol) + ',' + Math.floor(y / tol);
  ids.forEach(i => { const s = segs[i]; [[s[0], s[1], 0], [s[2], s[3], 1]].forEach(([x, y, e]) => { const k = key(x, y); if (!cell.has(k)) cell.set(k, []); cell.get(k).push([i, e]); }); });
  return (x, y, own) => {
    const gx = Math.floor(x / tol), gy = Math.floor(y / tol), out = [];
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (const [i, e] of cell.get((gx + dx) + ',' + (gy + dy)) || []) {
      if (i === own) continue; const s = segs[i], px = e ? s[2] : s[0], py = e ? s[3] : s[1];
      if (Math.hypot(px - x, py - y) <= tol) out.push([i, e]);
    }
    return out;
  };
}
/* 点の近くを通る線（中ほども含む） */
function lineIndex(segs, ids, cellSize) {
  const cell = new Map();
  ids.forEach(i => {
    const s = segs[i], a0 = Math.floor(Math.min(s[0], s[2]) / cellSize), a1 = Math.floor(Math.max(s[0], s[2]) / cellSize), b0 = Math.floor(Math.min(s[1], s[3]) / cellSize), b1 = Math.floor(Math.max(s[1], s[3]) / cellSize);
    if ((a1 - a0 + 1) * (b1 - b0 + 1) > 400) return;
    for (let a = a0; a <= a1; a++) for (let b = b0; b <= b1; b++) { const k = a + ',' + b; if (!cell.has(k)) cell.set(k, []); cell.get(k).push(i); }
  });
  return (x, y) => cell.get(Math.floor(x / cellSize) + ',' + Math.floor(y / cellSize)) || [];
}
const distPt = (s, x, y) => { const vx = s[2] - s[0], vy = s[3] - s[1], l2 = vx * vx + vy * vy || 1, t = Math.max(0, Math.min(1, ((x - s[0]) * vx + (y - s[1]) * vy) / l2)); return Math.hypot(s[0] + vx * t - x, s[1] + vy * t - y); };

/* 1) 寸法線 */
export function findDims(segs, groups) {
  const on = i => groups[segs[i][4]] && groups[segs[i][4]].on;
  const ids = segs.map((_, i) => i).filter(on), near = lineIndex(segs, ids, 0.5);
  const isShort = l => l >= 0.04 && l <= 0.45;
  /* 端 (x,y) に、線の向き u に対して斜め（30〜60度）の短い線が、真ん中を端に置いて付いている＝止め。または、端から開く2本の短い線＝矢印 */
  const capAt = (i, x, y, u) => {
    let tick = null; const arrow = [];
    for (const j of near(x, y)) {
      if (j === i) continue; const t = segs[j], l = len(t); if (!isShort(l)) continue;
      const v = dir(t), c = Math.abs(u[0] * v[0] + u[1] * v[1]);
      const mx = (t[0] + t[2]) / 2, my = (t[1] + t[3]) / 2;
      if (c > 0.5 && c < 0.87 && Math.hypot(mx - x, my - y) <= Math.max(0.02, l * 0.15)) tick = j;
      else if (c >= 0.82 && c < 0.99 && (Math.hypot(t[0] - x, t[1] - y) < 0.01 || Math.hypot(t[2] - x, t[3] - y) < 0.01)) arrow.push(j);
    }
    if (tick != null) return [tick];
    return arrow.length >= 2 ? arrow : null;
  };
  const out = new Set(), lines = [];
  ids.forEach(i => {
    const s = segs[i], l = len(s); if (l < 0.3) return; const u = dir(s);
    const a = capAt(i, s[0], s[1], u), b = capAt(i, s[2], s[3], u); if (!a || !b) return;
    lines.push(i); out.add(i); a.concat(b).forEach(j => out.add(j));
  });
  /* 補助線：寸法線の端を直角に通る、2.5m までの線（壁の線は長いか、2本線なので入れない） */
  lines.forEach(i => {
    const s = segs[i], u = dir(s);
    [[s[0], s[1]], [s[2], s[3]]].forEach(([x, y]) => {
      for (const j of near(x, y)) {
        if (out.has(j)) continue; const t = segs[j], l = len(t); if (l < 0.05 || l > 2.5) continue;
        const v = dir(t); if (Math.abs(u[0] * v[0] + u[1] * v[1]) > 0.05) continue;
        if (distPt(t, x, y) > 0.02) continue;
        /* 補助線は寸法線より少しだけ先に出る（0.3m まで）か、ちょうど止まる */
        const along = [(t[0] - x) * v[0] + (t[1] - y) * v[1], (t[2] - x) * v[0] + (t[3] - y) * v[1]];
        const over = Math.min(Math.abs(Math.min(...along)), Math.abs(Math.max(...along)));
        if (Math.min(...along) < -0.005 && Math.max(...along) > 0.005 && over > 0.3) continue;
        out.add(j);
      }
    });
  });
  return { off: [...out], lines };
}

/* 2) 家具の島 */
export function findIslands(segs, groups, texts) {
  const on = i => groups[segs[i][4]] && groups[segs[i][4]].on;
  const T = 0.01, ok = l => l >= 0.349 && l <= 3.0;
  const ids = segs.map((_, i) => i).filter(i => on(i) && ok(len(segs[i])));
  const at = endIndex(segs, ids, T), all = segs.map((_, i) => i).filter(on), near = lineIndex(segs, all, 0.5);
  const other = (i, e) => { const s = segs[i]; return e ? [s[0], s[1]] : [s[2], s[3]]; };
  const perp = (i, j) => { const a = dir(segs[i]), b = dir(segs[j]); return Math.abs(a[0] * b[0] + a[1] * b[1]) < 0.02; };
  const rects = new Map();
  ids.forEach(i => {
    const s = segs[i];
    for (const [j, ej] of at(s[2], s[3], i)) {
      if (!perp(i, j)) continue; const C = other(j, ej);
      for (const [k, ek] of at(C[0], C[1], j)) {
        if (k === i || !perp(j, k)) continue; const D = other(k, ek);
        for (const [l, el] of at(D[0], D[1], k)) {
          if (l === i || l === j || !perp(k, l)) continue; const A = other(l, el);
          if (Math.hypot(A[0] - s[0], A[1] - s[1]) > T) continue;
          /* 同じ四角を、重なった線（隣の机と共有する辺など）で何度も数えない：角の位置で1つにする。線はまとめて外す */
          const key = [[s[0], s[1]], [s[2], s[3]], C, D].map(p => Math.round(p[0] * 100) + ':' + Math.round(p[1] * 100)).sort().join(',');
          if (!rects.has(key)) rects.set(key, [i, j, k, l]); else rects.get(key).push(i, j, k, l);
        }
      }
    }
  });
  /* 辺が「壁らしい」：辺に重なる長い線が無く、外側 5〜35cm に平行な線が辺の8割以上ある */
  const wallish = (i, cx, cy) => {
    const s = segs[i], u = dir(s), L = len(s), n = [-u[1], u[0]];
    const mx = (s[0] + s[2]) / 2, my = (s[1] + s[3]) / 2, side = Math.sign((mx - cx) * n[0] + (my - cy) * n[1]) || 1;
    let cov = 0, onTop = false;
    const cand = new Set(); for (let t = 0; t <= 4; t++) { const px = s[0] + (s[2] - s[0]) * t / 4, py = s[1] + (s[3] - s[1]) * t / 4; for (let d = 0; d <= 0.4; d += 0.1) near(px + n[0] * side * d, py + n[1] * side * d).forEach(j => cand.add(j)); }
    cand.forEach(j => {
      if (j === i) return; const t = segs[j], v = dir(t); if (Math.abs(u[0] * v[0] + u[1] * v[1]) < 0.999) return;
      const d = ((t[0] - s[0]) * n[0] + (t[1] - s[1]) * n[1]) * side;
      const a = [(t[0] - s[0]) * u[0] + (t[1] - s[1]) * u[1], (t[2] - s[0]) * u[0] + (t[3] - s[1]) * u[1]];
      const ov = Math.max(0, Math.min(L, Math.max(...a)) - Math.max(0, Math.min(...a)));
      if (Math.abs(d) < 0.01 && len(t) > L + 0.05 && ov >= L * 0.95) onTop = true;
      /* 壁の向こうの線は、辺の両端より先まで続いている（並んだ椅子どうしのような同じ長さの線は壁ではない） */
      if (d >= 0.05 && d <= 0.35 && Math.min(...a) < -0.04 && Math.max(...a) > L + 0.04) cov += ov;
    });
    return !onTop && cov >= L * 0.8;
  };
  /* 中に小さい部屋の名前（PS・収納・便所など）があれば、1本線で描いた小部屋として残す。事務室・会議室のような名前が机の上に書いてあるのは家具として外す */
  const SMALL = /(P\.?S|E\.?P\.?S|D\.?S|M\.?B|シャフト|収納|物入|押入|倉庫|納戸|クローゼット|W\.?I\.?C|^CL$|WC|便所|トイレ|ブース|S\.?K|掃除|点検|床下|ロッカー|更衣|シャワー|浴室|UB|洗面|脱衣|EV|エレベ|階段|風除)/i;
  const textIn = (x0, y0, x1, y1) => (texts || []).some(t => t.x > x0 && t.x < x1 && t.y > y0 && t.y < y1 && SMALL.test(String(t.t || '').replace(/\s+/g, '')));
  const out = new Set(), found = [], list = []; let nIsl = 0;
  const box = r => { const P = r.slice(0, 4).flatMap(i => [[segs[i][0], segs[i][1]], [segs[i][2], segs[i][3]]]), xs = P.map(p => p[0]), ys = P.map(p => p[1]); return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]; };
  const R = [...rects.values()], B = R.map(box);
  /* 四角の中に、少し小さい四角（3〜35cm 内側）がある＝2本線で描いた箱（独立柱・PS の壁など）。どちらも外さない */
  const dbl = new Set();
  B.forEach((a, i) => B.forEach((b, j) => { if (i === j) return; const d = [b[0] - a[0], b[1] - a[1], a[2] - b[2], a[3] - b[3]]; if (d.every(v => v >= 0.03 && v <= 0.35)) { dbl.add(i); dbl.add(j); } }));
  R.forEach((r, ri) => {
    if (dbl.has(ri)) return;
    const r4 = r.slice(0, 4), P = r4.flatMap(i => [[segs[i][0], segs[i][1]], [segs[i][2], segs[i][3]]]);
    const L0 = len(segs[r4[0]]), L1 = len(segs[r4[1]]); if (L0 * L1 > 4.5) return;
    const cx = P.reduce((t, p) => t + p[0], 0) / P.length, cy = P.reduce((t, p) => t + p[1], 0) / P.length;
    if (r4.filter(i => wallish(i, cx, cy)).length >= 3) return;      // 壁で囲まれた小部屋
    const xs = P.map(p => p[0]), ys = P.map(p => p[1]);
    if (textIn(Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys))) return;
    found.push([...new Set(r)]);
  });
  /* 角が、ほかの線（壁など）の端とくっついている四角は外さない。外すと壁の線の端がむき出しになり、
     出入口をふさぐ見えない線が、その端どうしをつないでしまうため（厨房の壁ぎわの台で起きた） */
  const cand = new Set(found.flat()), ends = endIndex(segs, all, T);
  found.forEach(r => {
    const hit = r.some(i => { const s = segs[i]; return [[s[0], s[1]], [s[2], s[3]]].some(([x, y]) => ends(x, y, i).some(([j]) => !cand.has(j))); });
    if (!hit) { r.forEach(i => out.add(i)); nIsl++; const xs = r.flatMap(i => [segs[i][0], segs[i][2]]), ys = r.flatMap(i => [segs[i][1], segs[i][3]]); list.push({ c: [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2], b: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)], s: r }); }
  });
  return { off: [...out], rects: nIsl, list };
}
