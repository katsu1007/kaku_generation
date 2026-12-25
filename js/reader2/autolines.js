/* 部屋を探す前に線を整える（画面に触らない）。むぎの提案「色・線種・レイヤで整理してから読む」の考えを、
 * レイヤーの名前ではなく線の形で決める形にした（2026-12-24、かつ「確かめてから出してね」）。
 *   1) 図面の枠：図面いちばん外の四角（4辺そろった時だけ）と、その辺に沿った紙いっぱいの長い線（表題欄の区切り・内側の枠）
 *   2) 通り芯：長い線で、端に同じ大きさの丸（番号の丸）が付いていて、その丸が3つ以上ある物。丸の線も外す
 *   3) 外壁：名前で「使わない」になっているまとまりでも、2本線で建物をぐるっと囲んでいれば使う
 * 1)2) は「外す線の番号」、3) は「使うにするまとまりの番号」を返す。決め手が無い物は何もしない。
 *   segs   [[x1, y1, x2, y2, まとまりの番号], …]（m）
 *   groups [{ layer, on }] */
import { findDims, findIslands } from './annot.js';
const len = s => Math.hypot(s[2] - s[0], s[3] - s[1]);

/* 1) 図面の枠 */
export function findFrame(segs, groups) {
  if (!segs.length) return [];
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  segs.forEach(s => { x0 = Math.min(x0, s[0], s[2]); x1 = Math.max(x1, s[0], s[2]); y0 = Math.min(y0, s[1], s[3]); y1 = Math.max(y1, s[1], s[3]); });
  const W = x1 - x0, H = y1 - y0; if (W < 5 || H < 5) return [];
  const tol = Math.max(W, H) * 0.003 + 0.02, on = i => groups[segs[i][4]] && groups[segs[i][4]].on;
  const side = [[], [], [], []], cov = [0, 0, 0, 0];          // 下・上・左・右
  segs.forEach((s, i) => {
    if (!on(i)) return; const l = len(s);
    if (Math.abs(s[1] - y0) < tol && Math.abs(s[3] - y0) < tol) { side[0].push(i); cov[0] += l; }
    else if (Math.abs(s[1] - y1) < tol && Math.abs(s[3] - y1) < tol) { side[1].push(i); cov[1] += l; }
    else if (Math.abs(s[0] - x0) < tol && Math.abs(s[2] - x0) < tol) { side[2].push(i); cov[2] += l; }
    else if (Math.abs(s[0] - x1) < tol && Math.abs(s[2] - x1) < tol) { side[3].push(i); cov[3] += l; }
  });
  if (cov[0] < W * 0.9 || cov[1] < W * 0.9 || cov[2] < H * 0.9 || cov[3] < H * 0.9) return [];   // 4辺そろった四角だけ
  /* 用紙の形（A判・B判は 1:1.41。1.3〜1.55 だけ）。建物の外壁がいちばん外の時に、外壁を枠と見ないため */
  const ratio = Math.max(W, H) / Math.min(W, H); if (ratio < 1.3 || ratio > 1.55) return [];
  const out = new Set(side.flat()), bw = Math.max(W, H) * 0.1;
  /* 辺に沿った紙いっぱいの長い線（辺から 1割以内・辺の長さの 9割以上） */
  segs.forEach((s, i) => {
    if (out.has(i) || !on(i)) return; const l = len(s);
    const hor = Math.abs(s[1] - s[3]) < tol, ver = Math.abs(s[0] - s[2]) < tol;
    if (hor && l >= W * 0.9 && (Math.abs(s[1] - y0) < bw || Math.abs(s[1] - y1) < bw)) out.add(i);
    if (ver && l >= H * 0.9 && (Math.abs(s[0] - x0) < bw || Math.abs(s[0] - x1) < bw)) out.add(i);
  });
  /* 枠の中の線が、枠の辺に3辺以上くっついていたら枠ではない（壁が辺まで来ている＝建物そのもの）。表題欄は2辺までくっつく */
  const m = Math.max(W, H) * 0.005; let touch = [0, 0, 0, 0];
  segs.forEach((s, i) => {
    if (out.has(i) || !on(i)) return;
    [[s[0], s[1]], [s[2], s[3]]].forEach(([x, y]) => { if (y - y0 < m) touch[0] = 1; if (y1 - y < m) touch[1] = 1; if (x - x0 < m) touch[2] = 1; if (x1 - x < m) touch[3] = 1; });
  });
  if (touch[0] + touch[1] + touch[2] + touch[3] >= 3) return [];
  return [...out];
}

/* 2) 通り芯と番号の丸 */
export function findGrid(segs, groups, { minLen = 6, rMin = 0.2, rMax = 1.6 } = {}) {
  const cell = 0.5, pts = new Map(), K = (a, b) => a + ',' + b;
  segs.forEach((s, i) => { if (len(s) < 0.6) [[s[0], s[1]], [s[2], s[3]]].forEach(p => { const k = K(Math.floor(p[0] / cell), Math.floor(p[1] / cell)); if (!pts.has(k)) pts.set(k, []); pts.get(k).push([p[0], p[1], i]); }); });
  const around = (cx, cy) => { const o = []; for (let gx = Math.floor((cx - 2) / cell); gx <= Math.floor((cx + 2) / cell); gx++) for (let gy = Math.floor((cy - 2) / cell); gy <= Math.floor((cy + 2) / cell); gy++) { const a = pts.get(K(gx, gy)); if (a) o.push(...a); } return o; };
  /* きれいな丸：輪の上に 16〜60 点、内側（真ん中のそば以外）にほかの点がほとんど無い。切れ目の大きさと向きも返す */
  const ring = (cx, cy) => {
    const P = around(cx, cy), d0 = P.map(p => Math.hypot(p[0] - cx, p[1] - cy)), ds = d0.filter(d => d >= rMin && d <= rMax);
    if (ds.length < 10 || ds.length > 300) return null;
    let best = null; ds.forEach(d => { const n = ds.filter(e => Math.abs(e - d) <= d * 0.06).length; if (n >= 16 && (!best || n > best.n)) best = { r: d, n }; });
    if (!best || best.n > 60 || d0.filter(e => e > 0.15 && e < best.r * 0.85).length > 6) return null;
    const on = P.filter((p, k) => Math.abs(d0[k] - best.r) <= best.r * 0.06), ang = on.map(p => Math.atan2(p[1] - cy, p[0] - cx)).sort((a, b) => a - b);
    let gap = ang[0] + 2 * Math.PI - ang[ang.length - 1], mid = ang[ang.length - 1] + gap / 2;
    for (let k = 1; k < ang.length; k++) if (ang[k] - ang[k - 1] > gap) { gap = ang[k] - ang[k - 1]; mid = (ang[k] + ang[k - 1]) / 2; }
    return { ...best, gap, mid, segs: [...new Set(on.map(p => p[2]))] };
  };
  const cand = [];
  segs.forEach((s, i) => {
    const g = groups[s[4]]; if (!g || !g.on) return; const l = len(s); if (l < minLen) return;
    const ux = (s[2] - s[0]) / l, uy = (s[3] - s[1]) / l;
    for (const [ex, ey, sg] of [[s[2], s[3], 1], [s[0], s[1], -1]]) {
      for (let k = 0; k <= 32; k++) {
        const t = k * 0.05, b = ring(ex + sg * ux * t, ey + sg * uy * t); if (!b) continue;
        /* 切れ目は、線がつながる側だけ 140°まで開いてよい（丸を線の所で切って描く図面がある）。ほかは 40°まで */
        const to = Math.atan2(-sg * uy, -sg * ux), dm = Math.abs(((b.mid - to + 3 * Math.PI) % (2 * Math.PI)) - Math.PI);
        const okGap = b.gap <= Math.PI * 40 / 180 || (b.gap <= Math.PI * 140 / 180 && dm <= Math.PI * 30 / 180);
        if (okGap && (Math.abs(b.r - t) <= Math.max(0.06, b.r * 0.1) || (t === 0 && b.gap <= Math.PI * 40 / 180))) { cand.push({ i, r: b.r, ring: b.segs }); return; }
      }
    }
  });
  /* 同じ大きさの丸が3つ以上（通り芯はくり返す） */
  const ok = cand.filter(c => cand.filter(o => Math.abs(o.r - c.r) <= 0.03).length >= 3);
  return { lines: ok.map(c => c.i), rings: [...new Set(ok.flatMap(c => c.ring))].filter(i => !ok.some(c => c.i === i)) };
}

/* 3) 外壁：使わないまとまりのうち、2本線で建物を囲んでいる物 */
export function findOuterWalls(segs, groups, skip = new Set()) {
  const by = new Map();
  segs.forEach((s, i) => { if (skip.has(i) || len(s) < 2) return; const g = groups[s[4]]; if (!g || g.on || /点線/.test(g.layer || '')) return; if (!by.has(s[4])) by.set(s[4], []); by.get(s[4]).push(s); });
  /* 使っている線の広がり（外す線は除く） */
  let X0 = Infinity, Y0 = Infinity, X1 = -Infinity, Y1 = -Infinity;
  segs.forEach((s, i) => { if (skip.has(i)) return; const g = groups[s[4]]; if (!g || !g.on || len(s) < 0.3) return; X0 = Math.min(X0, s[0], s[2]); X1 = Math.max(X1, s[0], s[2]); Y0 = Math.min(Y0, s[1], s[3]); Y1 = Math.max(Y1, s[1], s[3]); });
  const onArea = (X1 - X0) * (Y1 - Y0); if (!(onArea > 0)) return [];
  const out = [];
  by.forEach((L, gi) => {
    const tot = L.reduce((t, s) => t + len(s), 0); if (tot < 30) return;
    /* 2本線：平行（1°以内）で 5〜40cm 離れ、半分以上重なる相手がいる長さの割合 */
    let dbl = 0;
    L.forEach(s => {
      const l = len(s), ux = (s[2] - s[0]) / l, uy = (s[3] - s[1]) / l;
      const hit = L.some(o => {
        if (o === s) return false; const ol = len(o), vx = (o[2] - o[0]) / ol, vy = (o[3] - o[1]) / ol;
        if (Math.abs(ux * vy - uy * vx) > 0.0175) return false;
        const d = Math.abs((o[0] - s[0]) * uy - (o[1] - s[1]) * ux); if (d < 0.05 || d > 0.4) return false;
        const a = (o[0] - s[0]) * ux + (o[1] - s[1]) * uy, b = (o[2] - s[0]) * ux + (o[3] - s[1]) * uy;
        return Math.min(l, Math.max(a, b)) - Math.max(0, Math.min(a, b)) >= Math.min(l, ol) * 0.5;
      });
      if (hit) dbl += l;
    });
    if (dbl < tot * 0.6) return;
    /* 囲んでいる：線の広がりが使っている線の広がりの 25% 以上で、広がりの周りの 6割以上を線が通っている */
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    L.forEach(s => { x0 = Math.min(x0, s[0], s[2]); x1 = Math.max(x1, s[0], s[2]); y0 = Math.min(y0, s[1], s[3]); y1 = Math.max(y1, s[1], s[3]); });
    const w = x1 - x0, h = y1 - y0; if (w * h < onArea * 0.25) return;
    const e = Math.max(0.5, Math.max(w, h) * 0.02); let edge = 0;
    L.forEach(s => {
      const hor = Math.abs(s[1] - s[3]) < 0.05, ver = Math.abs(s[0] - s[2]) < 0.05;
      if ((hor && (Math.abs(s[1] - y0) < e || Math.abs(s[1] - y1) < e)) || (ver && (Math.abs(s[0] - x0) < e || Math.abs(s[0] - x1) < e))) edge += len(s);
    });
    if (edge / 2 >= (w + h) * 2 * 0.6) out.push(gi);          // 2本線なので半分にして比べる
  });
  return out;
}

/* まとめ：{ off：外す線の番号, on：使うにするまとまりの番号, frame・grid・rings：数 } */
export function autoLines({ segs = [], groups = [], texts = [] } = {}, opt = {}) {
  const frame = findFrame(segs, groups), grid = findGrid(segs, groups);
  const off = new Set([...frame, ...grid.lines, ...grid.rings]);
  const on = findOuterWalls(segs, groups, off);
    /* 寸法線と家具の島（js/reader2/annot.js）は、ここでは外さずに候補として返す。
   * 外して良くなったかは、区画を探した後に確かめて（legacy.js）、悪くなる時は使わない */
  let annot = null;
  if (opt.annot) {
    const g2 = groups.map(g => ({ ...g })); on.forEach(gi => { g2[gi].on = true; });
    const d = findDims(segs, g2), r = findIslands(segs, g2, texts);
    annot = { dims: d.off.filter(i => !off.has(i)), nDims: d.lines.length, isl: r.list.map(x => ({ c: x.c, b: x.b, s: x.s.filter(i => !off.has(i)) })) };
  }
  return { off: [...off], on, frame: frame.length, grid: grid.lines.length, rings: grid.rings.length, annot };
}
