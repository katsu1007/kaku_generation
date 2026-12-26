/* 「工事対象外」と書いてある囲いを、部屋の区画から切り分ける（kaku_generation・2026-12-27。KAKU で決めた決まりを写した物）。
 * かつが決めた事（2026-12-24・どの図面でも）：大きい×印の中に「工事対象外」と書いてある所（ビニルカーテンの囲いなど）は、㎡から外す。
 *   1. 大きい×印（斜めの線2本。点線でもよい）の中に、その字がある所を、すぐ外の線（35cm 以内。カーテンの線）まで広げて囲いにする
 *   2. 囲いの辺のうち、部屋の壁ぎわでない辺で、部屋の区画を切り分ける。切り分けた所は壁ではないので、残りの部屋では「扉の無い開口」にする（壁の㎡に数えない）
 *   3. ×印が無くても、その字だけがある閉じた区画（ほかの部屋の名前・天井高が無い）は対象外（js/outscope.js の側で見る）
 * 「※…は工事対象外」のような注意書きは使わない。切り分けられなかった字は miss で返す（画面で知らせる）
 * 切り分けた囲いの区画には excl: true を付ける（js/outscope.js が「対象外」の印にする）。残りの部屋は、元の区画の番号のまま */
import { traceCells } from './openmerge.js';
import { liveOpen } from './openkeys.js';
export const isExcl = t => { const n = String(t == null ? '' : t).normalize('NFKC').replace(/\s+/g, ''); return /^(本?工事)?対象外(部分|範囲|エリア)?$|^(本?工事)(範囲|区域)外$/.test(n) || /^[^※*は]{1,12}内工事対象外$/.test(n); };
const pip = (x, y, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
const segD = (x, y, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy, t = L ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / L)) : 0; return Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t); };
const edgeD = (x, y, P) => { let m = Infinity; for (let i = 0, j = P.length - 1; i < P.length; j = i++) m = Math.min(m, segD(x, y, P[j], P[i])); return m; };
const polyA = P => { let s = 0; for (let i = 0, j = P.length - 1; i < P.length; j = i++) s += (P[j][0] + P[i][0]) * (P[j][1] - P[i][1]); return Math.abs(s) / 2; };
const polyL = P => P.reduce((s, a, i) => { const b = P[(i + 1) % P.length]; return s + Math.hypot(b[0] - a[0], b[1] - a[1]); }, 0);
const r3 = v => Math.round(v * 1000) / 1000;

/* ×印の囲い：[{ box: [x0, y0, x1, y1], t: 文字 }]。segs は点線も入れた図面の線 */
export function exclBoxes(segs, texts) {
  const T = (texts || []).filter(t => t && isExcl(t.t)); if (!T.length) return [];
  const D = [], A = [[], []];
  for (const s of segs || []) { const x0 = Math.min(s[0], s[2]), x1 = Math.max(s[0], s[2]), y0 = Math.min(s[1], s[3]), y1 = Math.max(s[1], s[3]), w = x1 - x0, h = y1 - y0;
    if (w >= 0.8 && h >= 0.8) D.push({ b: [x0, y0, x1, y1], up: (s[2] - s[0]) * (s[3] - s[1]) > 0 });
    else if (Math.max(w, h) >= 0.1 && Math.min(w, h) <= 0.004) A[w > h ? 0 : 1].push(w > h ? { at: s[1], a: x0, b: x1 } : { at: s[0], a: y0, b: y1 }); }
  const cover = (L, a, b) => { const v = L.map(q => [Math.max(a, q.a), Math.min(b, q.b)]).filter(q => q[1] > q[0]).sort((p, q) => p[0] - q[0]); let t = 0, e = a; v.forEach(([p, q]) => { if (q > e) { t += q - Math.max(p, e); e = q; } }); return t / (b - a); };
  const ar = b => (b[2] - b[0]) * (b[3] - b[1]), out = [];
  for (const t of T) {
    if (out.some(z => t.x > z.box[0] && t.x < z.box[2] && t.y > z.box[1] && t.y < z.box[3])) continue;
    const N = D.filter(d => t.x > d.b[0] - 0.3 && t.x < d.b[2] && t.y > d.b[1] - 0.3 && t.y < d.b[3]); let best = null;
    N.forEach(p => { if (p.up) N.forEach(q => { if (q.up) return; const w = Math.min(p.b[2], q.b[2]) - Math.max(p.b[0], q.b[0]), h = Math.min(p.b[3], q.b[3]) - Math.max(p.b[1], q.b[1]), u = [Math.min(p.b[0], q.b[0]), Math.min(p.b[1], q.b[1]), Math.max(p.b[2], q.b[2]), Math.max(p.b[3], q.b[3])];
      if (w <= 0 || h <= 0 || w * h < ar(u) * 0.6) return; if (!best || ar(u) < ar(best)) best = u; }); });
    if (!best) continue;
    const box = best.slice();
    for (let k = 0; k < 4; k++) { const v = k % 2 ? 0 : 1, a = best[v ? 1 : 0], b = best[v ? 3 : 2], o = k < 2 ? -1 : 1, base = best[k];   // k：0 左・1 下・2 右・3 上
      [...new Set(A[v].filter(q => (q.at - base) * o > 0.01 && (q.at - base) * o <= 0.35).map(q => q.at))].forEach(at => { if ((at - box[k]) * o > 0 && cover(A[v].filter(q => Math.abs(q.at - at) < 0.01), a, b) >= 0.7) box[k] = at; }); }
    out.push({ box, t });
  }
  return out;
}

export function cutExcluded({ faces = [], open = {}, segs = [], texts = [], off = {} } = {}) {
  const T = (texts || []).filter(t => t && isExcl(t.t) && isFinite(t.x) && isFinite(t.y)), res = { faces, open, cuts: [], miss: [] }; if (!T.length) return res;
  const Z = exclBoxes(segs, T); let F = (faces || []).slice(), op = liveOpen(faces, open), nextI = Math.max(-1, ...F.map(f => +f.i || 0)) + 1, nextNo = Math.max(0, ...F.map(f => +f.no || 0)) + 1;
  for (const z of Z) { const [bx0, by0, bx1, by1] = z.box, bA = (bx1 - bx0) * (by1 - by0);
    for (const f of F.slice()) { if (!f || !f.poly || f.poly.length < 3 || off[f.i] || f.excl) continue;
      const P = f.poly, xs = P.map(p => p[0]), ys = P.map(p => p[1]), X0 = Math.min(...xs), X1 = Math.max(...xs), Y0 = Math.min(...ys), Y1 = Math.max(...ys); if (X0 >= bx1 || X1 <= bx0 || Y0 >= by1 || Y1 <= by0 || polyA(P) > 400) continue;
      /* 切り分ける線：囲いの辺のうち、すぐ外（20〜50cm）も同じ区画の中が続いている辺（壁ぎわの辺は、外が区画の外になる）。両端は、60cm 以内に区画のふちがあれば、そこまで延ばす */
      const cut = []; [[bx0, by0, bx0, by1, -1, 0], [bx1, by0, bx1, by1, 1, 0], [bx0, by0, bx1, by0, 0, -1], [bx0, by1, bx1, by1, 0, 1]].forEach(([a, b, c, d, ox, oy]) => { const s = [a, b, c, d], n = 24, v = a === c ? 1 : 0; let inn = 0;
        for (let k = 0; k < n; k++) { const u = (k + 0.5) / n, x = a + (c - a) * u, y = b + (d - b) * u; if ([0.2, 0.36, 0.5].filter(t => pip(x + ox * t, y + oy * t, P)).length >= 2 && [0.1, 0.25].some(t => pip(x - ox * t, y - oy * t, P))) inn++; }
        if (inn < n * 0.4) return;
        const q = s.slice(), at = (x, d) => { let u = 0; const X = v ? s[0] : x, Y = v ? x : s[1]; while (u <= 0.62) { if (!pip(v ? X : X + d * u, v ? Y + d * u : Y, P)) return x + d * u; u += 0.02; } return x; };
        q[v] = at(s[v], -1); q[v + 2] = at(s[v + 2], 1); cut.push(q); });
      const cs = Math.max(0.02, Math.max(X1 - X0, Y1 - Y0) / 1500), x0 = X0 - cs * 2, y0 = Y0 - cs * 2, W = Math.ceil((X1 - x0) / cs) + 3, H = Math.ceil((Y1 - y0) / cs) + 3, m = new Uint8Array(W * H); let all = 0;
      for (let j = 0; j < H; j++) { const y = y0 + (j + 0.5) * cs, xx = []; for (let i = 0, k = P.length - 1; i < P.length; k = i++) { const p = P[i], q = P[k]; if ((p[1] > y) !== (q[1] > y)) xx.push(p[0] + (y - p[1]) * (q[0] - p[0]) / (q[1] - p[1])); } xx.sort((a, b) => a - b);
        for (let t = 0; t + 1 < xx.length; t += 2) for (let i = Math.max(0, Math.ceil((xx[t] - x0) / cs - 0.5)); i <= Math.min(W - 1, Math.floor((xx[t + 1] - x0) / cs - 0.5)); i++) { m[j * W + i] = 1; all++; } }
      /* マスを囲いの側（2）と部屋の側（1）に分ける：囲いの箱の中と、箱と壁の間のすき間（35cm まで）を、切り分ける線を越えない所まで広げる */
      const side = (x, y) => cut.every(c => { const v = c[0] === c[2] ? 0 : 1, at = c[v], o = v ? (Math.abs(at - by0) < 1e-6 ? 1 : -1) : (Math.abs(at - bx0) < 1e-6 ? 1 : -1); return ((v ? y : x) - at) * o >= 0; });
      let zn = 0; for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { if (!m[j * W + i]) continue; const x = x0 + (i + 0.5) * cs, y = y0 + (j + 0.5) * cs; if (x >= bx0 - 0.36 && x <= bx1 + 0.36 && y >= by0 - 0.36 && y <= by1 + 0.36 && side(x, y)) { m[j * W + i] = 2; zn++; } }
      const zA = zn * cs * cs; if (zA < 0.5 || zA < bA * 0.2 && zA < all * cs * cs * 0.9) continue;
      if (zn >= all * 0.9) { F = F.map(g => (g === f ? { ...f, excl: true } : g)); res.cuts.push({ i: f.i, whole: true, area: f.area }); z.done = true; continue; }
      if (!cut.length) continue;
      const trace = k => traceCells((i, j) => i >= 0 && j >= 0 && i < W && j < H && m[j * W + i] === k, W, H, x0, y0, cs), PR = trace(1), PZ = trace(2); if (!PR || !PZ || PR.length < 4 || PZ.length < 4) continue;
      /* 角を、元の角・切り分ける線の角と、線が区画のふちに当たる所にそろえる（マスの段を残さない） */
      const K = P.map(p => p.slice()); cut.forEach(c => { K.push([c[0], c[1]], [c[2], c[3]]); cut.forEach(d => { if (c[0] === c[2] && d[1] === d[3]) K.push([c[0], d[1]]); }); });
      const tidy = Q => { const S = Q.map(p => { let b = null, d = cs * 2.3; K.forEach(k => { const e = Math.hypot(k[0] - p[0], k[1] - p[1]); if (e < d) { d = e; b = k; } }); return b ? [r3(b[0]), r3(b[1])] : p; }).filter((p, i, L) => { const q = L[(i + 1) % L.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-3; }); return S.length >= 4 && Math.abs(polyA(S) - polyA(Q)) <= polyA(Q) * 0.02 + 0.05 ? S : Q; };
      const pr = tidy(PR), pz = tidy(PZ), aR = r3(f.area * (1 - zn / all)), aZ = r3(f.area * zn / all), ctr = Q => { let x = 0, y = 0; Q.forEach(q => { x += q[0]; y += q[1]; }); return [r3(x / Q.length), r3(y / Q.length)]; };
      const { merged: _m, name: _n, i: _i, no: _no, floor: _f, ...rest } = f, cR = pip(f.cx, f.cy, pr) ? [f.cx, f.cy] : ctr(pr), id = nextI++;
      const R = { ...f, area: aR, peri: r3(polyL(pr)), poly: pr, cx: cR[0], cy: cR[1], exclCut: true }, E = { ...rest, i: id, no: nextNo++, name: '', area: aZ, peri: r3(polyL(pz)), poly: pz, cx: r3((bx0 + bx1) / 2), cy: r3((by0 + by1) / 2), excl: true };
      /* 開口：元の開口は近いふちの方へ。切り分けた所は、壁ではないので両方に「扉の無い開口」を足す */
      const old = op[f.i] || op[String(f.i)] || []; op[f.i] = []; op[id] = []; old.forEach(o => { const x = (o.a[0] + o.b[0]) / 2, y = (o.a[1] + o.b[1]) / 2; op[edgeD(x, y, pr) <= edgeD(x, y, pz) ? f.i : id].push(o); });
      [[f.i, pr], [id, pz]].forEach(([k, Q]) => Q.forEach((a, n) => { const b = Q[(n + 1) % Q.length]; cut.forEach(s => { const v = s[0] === s[2] ? 1 : 0, w = 1 - v; if (Math.abs(a[w] - b[w]) > 0.03 || Math.abs((a[w] + b[w]) / 2 - s[w]) > 0.05) return;
        const p = Math.max(Math.min(a[v], b[v]), Math.min(s[v], s[v + 2])), q = Math.min(Math.max(a[v], b[v]), Math.max(s[v], s[v + 2])); if (q - p < 0.1) return;
        const at = x => (v ? [r3(s[w]), r3(x)] : [r3(x), r3(s[w])]), md = (p + q) / 2, o = pip(...(v ? [s[w] + 0.06, md] : [md, s[w] + 0.06]), Q) ? -1 : 1; op[k].push({ ty: 'g', len: Math.round((q - p) * 100) / 100, a: at(p), b: at(q), n: v ? [o, 0] : [0, o], cut: 1 }); }); }));
      F = F.map(g => (g === f ? R : g)).concat([E]); res.cuts.push({ i: f.i, into: id, area: aZ }); z.done = true; } }
  if (res.cuts.length) { res.faces = F; res.open = op; }
  /* 部屋の中に字があるのに、切り分けられなかった所 */
  const inZ = t => Z.some(z => z.done && t.x > z.box[0] - 0.3 && t.x < z.box[2] + 0.3 && t.y > z.box[1] - 0.3 && t.y < z.box[3] + 0.3);
  T.forEach(t => { if (inZ(t)) return; const f = F.filter(g => g && g.poly && g.poly.length >= 3 && !off[g.i] && !g.excl && pip(t.x, t.y, g.poly)).sort((a, b) => a.area - b.area)[0]; if (f) res.miss.push({ i: f.i, x: t.x, y: t.y, t: t.t }); });
  return res;
}
