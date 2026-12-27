/* 全部ガラスの自動ドア（風除室など）を、端から端まで壁から引く開口にする（かつが KAKU で決めた事「全部ガラスの自動ドア＝両側の動かないガラスも含めて、端から端まで壁から引く」・2026-12-24。
 * KAKU の js/reader2/lines.js の自分たちの部品を、カクジェネの形に合わせて移した物・2026-12-27）。画面に触らない。
 *
 * 自動ドアと見るのは、次が全部そろった所だけ（窓は割り付けか印のどちらかしか無い）：
 *   ・端のそろった平行な2本線の枠（長さ 1.5〜8m・間 3〜15cm）
 *   ・枠のちょうど真ん中に、枠を直角に横切る印の線（両側へ 5cm 以上出る）
 *   ・枠の中のガラスの線の切れ目が、真ん中から左右対称（両側の動かないガラスと、真ん中の動く扉）
 *   ・枠に開き戸の吊元が無い（開き戸と横のガラスは、どこまで引くか決められないので入れない）
 * 平面図では高さが分からないので、床から天井までの開口（扉の無い開口と同じ引き方）にする。印は glass: true。 */
import { liveOpen } from './openkeys.js';
export function glassDoors(segs = [], hinges = []) {
  const out = [];
  [0, 1].forEach(v => { const w = 1 - v, L = [], T = [];
    segs.forEach((s, i) => { if (!s) return; const dv = Math.abs(s[v] - s[v + 2]), dw = Math.abs(s[w] - s[w + 2]);
      if (dw < 0.004 && dv > 0.2 && dv <= 8) L.push([Math.min(s[v], s[v + 2]), Math.max(s[v], s[v + 2]), s[w]]);
      else if (dv < 0.004 && dw > 0.1 && dw < 1.2) T.push([s[v], Math.min(s[w], s[w + 2]), Math.max(s[w], s[w + 2]), i]); });
    const B = L.filter(l => l[1] - l[0] >= 1.5).sort((x, y) => x[2] - y[2]);
    B.forEach((x, i) => { for (let j = i + 1; j < B.length && B[j][2] - x[2] <= 0.15; j++) { const y = B[j];
      if (y[2] - x[2] < 0.03 || Math.abs(x[0] - y[0]) > 0.02 || Math.abs(x[1] - y[1]) > 0.02) continue;
      const [a, b] = x, m = (a + b) / 2; if (!T.some(t => Math.abs(t[0] - m) < 0.03 && t[1] < x[2] - 0.05 && t[2] > y[2] + 0.05)) continue;
      const cut = L.filter(l => l[2] > x[2] + 0.003 && l[2] < y[2] - 0.003 && l[0] >= a - 0.03 && l[1] <= b + 0.03).flatMap(l => [l[0], l[1]]).filter(c => c > a + 0.2 && c < b - 0.2);
      if (!cut.some(c => c < m - 0.2 && cut.some(d => Math.abs(2 * m - c - d) < 0.03))) continue;
      const o = out.find(o => o.v === v && Math.abs(o.a - a) < 0.05 && Math.abs(o.b - b) < 0.05 && x[2] - o.q <= 0.15);
      if (o) o.q = Math.max(o.q, y[2]); else out.push({ v, a, b, p: x[2], q: y[2] }); } }); });
  return out.filter(o => !hinges.some(h => h[o.v] > o.a - 0.05 && h[o.v] < o.b + 0.05 && h[1 - o.v] > o.p - 0.2 && h[1 - o.v] < o.q + 0.2));
}

/* 自動ドアに面した区画の辺を、端から端まで開口にする。辺が段になっていても1か所。重なる今の開口・扉は入れ替える（二重に引かない）。
 * 戻り：{ open（新しい入れ物）, n（足した数）} */
export function glassOpenings({ faces = [], open = {}, segs = [], doors = [], off = {} } = {}) {
  const G = glassDoors(segs, (doors || []).filter(d => d && d.c).map(d => d.c)); if (!G.length) return { open, n: 0 };
  const r3 = x => Math.round(x * 1000) / 1000, op = liveOpen(faces, open); let n0 = 0;
  (faces || []).forEach(f => { const P = (f && f.poly) || []; if (P.length < 3 || off[f.i] || f.area > 400) return; let area = 0; P.forEach((a, k) => { const b = P[(k + 1) % P.length]; area += a[0] * b[1] - b[0] * a[1]; });
    G.forEach(g => { const { v } = g, w = 1 - v, S = { 1: [], '-1': [] };
      P.forEach((a, k) => { const b = P[(k + 1) % P.length]; if (Math.abs(a[w] - b[w]) > 0.02 || Math.abs(a[v] - b[v]) < 0.05) return;
        const n = Math.sign((b[v] - a[v]) * area) * (v ? 1 : -1), d = n > 0 ? g.p - a[w] : a[w] - g.q; if (d < -(g.q - g.p) - 0.02 || d > 0.25) return;   // n：区画の外を向く向き
        const p = Math.max(g.a, Math.min(a[v], b[v])), q = Math.min(g.b, Math.max(a[v], b[v])); if (q - p > 0.03) S[n].push([p, q, a[w]]); });
      [1, -1].forEach(n => { const E = S[n]; if (!E.length) return; const lo = Math.min(...E.map(e => e[0])), hi = Math.max(...E.map(e => e[1])), sum = E.reduce((t, e) => t + e[1] - e[0], 0); if (hi - lo < 0.3 || sum < (hi - lo) * 0.7) return;
        const at = E.reduce((x, e) => (e[1] - e[0] > x[1] - x[0] ? e : x))[2], pt = x => (v ? [at, x] : [x, at]).map(r3);
        const on = r => { if (!r || !r.a || !r.b) return false; const c = (r.a[v] + r.b[v]) / 2; return c > lo - 0.05 && c < hi + 0.05 && Math.abs((r.a[w] + r.b[w]) / 2 - at) < 0.3 && Math.abs(r.a[w] - r.b[w]) < 0.1; };
        op[f.i] = (op[f.i] || []).filter(r => !on(r)).concat({ ty: 'g', cut: true, glass: true, len: Math.round((hi - lo) * 100) / 100, a: pt(lo), b: pt(hi), n: v ? [n, 0] : [0, n] }); n0++; }); }); });
  return { open: op, n: n0, doors: G };
}
