/* 図面の読み込み（JWW・DXF・PDF）。
 * 読み取りの中身は前のKAKUと同じ計算エンジン（js/kaku-engine.html、概算くん）をそのまま使う。
 * 読み取りの精度を変えないため、エンジンには手を入れない。ここでは読み取った区画を新しいKAKUの部屋にするだけ。 */

let enginePromise = null;
export function getEngine() {
  if (enginePromise) return enginePromise;
  enginePromise = new Promise((resolve, reject) => {
    const f = document.createElement('iframe');
    f.title = '図面の読み取り'; f.setAttribute('aria-hidden', 'true');
    f.style.cssText = 'position:absolute;width:0;height:0;border:0;visibility:hidden';
    document.body.appendChild(f);
    fetch('./js/kaku-engine.html').then(r => {
      if (!r.ok) throw new Error('図面の読み取りの部品を読み込めませんでした（' + r.status + '）');
      return r.text();
    }).then(html => {
      f.onload = () => {
        let n = 0;
        const t = setInterval(() => {
          const e = f.contentWindow && f.contentWindow.KakuEngine;
          if (e) { clearInterval(t); resolve(e); }
          else if (++n > 150) { clearInterval(t); reject(new Error('図面の読み取りの部品が起動しませんでした')); }
        }, 100);
      };
      f.srcdoc = html;
    }).catch(e => { enginePromise = null; reject(e); });
  });
  return enginePromise;
}

const q3 = v => Math.round(v * 1000) / 1000;

/* ファイルを読んで、保存できる形の図面（m単位）を返す */
export async function importDrawing(files) {
  const eng = await getEngine();
  const res = await eng.importFiles(files);
  const P = eng.plan();
  if (!P || !P.faces || !P.faces.length) {
    return { plan: null, message: (res && res.message) || '部屋の区画が見つかりませんでした' };
  }
  const plan = {
    segs: P.segs.map(s => s.map(q3)),
    dsegs: (P.dsegs || []).map(s => s.map(q3)),
    faces: P.faces.map(f => ({ i: f.i, name: f.name || '', area: f.area, peri: f.peri, ch: f.ch || 0, poly: f.poly.map(p => [q3(p[0]), q3(p[1])]) })),
    titles: (P.titles || []).slice(0, 40),
    unit: P.unit || '', scale: P.scale || '', defCH: +P.defCH || 0
  };
  orderFaces(plan); plan.order = 2;
  return { plan, message: (res && res.message) || '読み込みました' };
}

/* 区画の番号（前のKAKUの KAKU_orderFaces と同じ）：横に離れた建物ごとにまとめ、その中で上の段から左→右の順 */
export function orderFaces(P) {
  const F = P.faces;
  F.forEach(f => { let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; f.poly.forEach(([x, y]) => { if (x < a) a = x; if (x > c) c = x; if (y < b) b = y; if (y > d) d = y; }); f.bb = [a, b, c, d]; });
  const groups = []; let cur = null, end = -Infinity;
  [...F].sort((p, q) => p.bb[0] - q.bb[0]).forEach(f => { if (!cur || f.bb[0] > end + 0.05) { cur = []; groups.push(cur); end = f.bb[2]; } else end = Math.max(end, f.bb[2]); cur.push(f); });
  const order = [];
  groups.forEach(g => { g.sort((p, q) => q.bb[3] - p.bb[3]); const rows = []; g.forEach(f => { const r = rows.find(r => Math.abs(r.top - f.bb[3]) < 0.3); if (r) r.f.push(f); else rows.push({ top: f.bb[3], f: [f] }); }); rows.forEach(r => { r.f.sort((p, q) => p.bb[0] - q.bb[0]); order.push(...r.f); }); });
  order.forEach((f, k) => { f.no = k + 1; let x = 0, y = 0; f.poly.forEach(p => { x += p[0]; y += p[1]; }); f.cx = q3(x / f.poly.length); f.cy = q3(y / f.poly.length); delete f.bb; });
  P.faces = order;
}

/* 図面に書いてある天井高。「特記なき天井高 CH=…」「CH…（特記以外）」の書き込みがあればそれ（plan.defCH）、
 * 無ければ部屋の中に書いてある天井高のうち面積の一番広い物 */
export function planCH(plan) {
  if (!plan || !plan.faces) return 0;
  if (+plan.defCH > 0) return +plan.defCH;
  const n = {};
  plan.faces.forEach(f => { const v = +f.ch || 0; if (v > 0) n[v] = (n[v] || 0) + Math.max(+f.area || 0, 0.01); });
  let best = 0, bn = 0;
  Object.keys(n).forEach(k => { const v = +k; if (n[k] > bn || (n[k] === bn && v > best)) { best = v; bn = n[k]; } });
  return best;
}

/* いくつかの区画を1部屋にまとめた時の面積と周長（前のKAKUの KAKU_groupGeom と同じ計算：
 * 面積は合計、周長は外まわり＝各区画の周長の合計 − 向かい合って接している辺の長さ×2） */
export function groupGeom(faces) {
  const r2 = v => Math.round((+v || 0) * 100) / 100;
  let area = 0, peri = 0;
  faces.forEach(f => { area += f.area; peri += f.peri; });
  const ccw = P => { let a = 0; for (let k = 0; k < P.length; k++) { const p = P[k], q = P[(k + 1) % P.length]; a += p[0] * q[1] - q[0] * p[1]; } return a < 0 ? P.slice().reverse() : P; };
  const E = faces.map(f => { const P = ccw(f.poly); return P.map((p, k) => [p, P[(k + 1) % P.length]]); });
  let shared = 0;
  for (let a = 0; a < E.length; a++) for (let b = a + 1; b < E.length; b++) E[a].forEach(([p, q]) => E[b].forEach(([u, v]) => {
    const dx = q[0] - p[0], dy = q[1] - p[1], L = Math.hypot(dx, dy); if (L < 1e-6) return;
    const ex = dx / L, ey = dy / L; const ux = v[0] - u[0], uy = v[1] - u[1], L2 = Math.hypot(ux, uy); if (L2 < 1e-6) return;
    if (Math.abs(ex * uy / L2 - ey * ux / L2) > 0.02) return; if (ex * ux + ey * uy >= 0) return;
    if (ex * (u[1] - p[1]) - ey * (u[0] - p[0]) > 0.005) return; const dist = Math.abs((u[0] - p[0]) * ey - (u[1] - p[1]) * ex); if (dist > 0.04) return;
    const t1 = (u[0] - p[0]) * ex + (u[1] - p[1]) * ey, t2 = (v[0] - p[0]) * ex + (v[1] - p[1]) * ey;
    const ov = Math.min(L, Math.max(t1, t2)) - Math.max(0, Math.min(t1, t2)); if (ov > 0) shared += ov;
  }));
  return { area: r2(area), perim: r2(Math.max(0, peri - 2 * shared)) };
}

/* 部屋にした区画のまとまりの中の「穴」（机・椅子・棚などで切れて、どの区画にも入らなかった所）を、床として数える（かつ「黒いところも床判定にしたい」）。
 * まとめた区画の形を細かいマスに塗り、図面の線を壁としてマスに描き、外（まわりのふち・ほかの区画）から線を越えずにたどれないマスを穴とする。
 * 机の線で囲まれた所（机の下）も穴になる。器具（便器・洗面台など）が入っている所と、床に面していない所（壁で囲まれた別の小部屋）は穴にしない。壁の2本線の間（壁の厚み）は細いので穴にしない（30cm 幅が取れない所は捨てる）。0.3㎡ 未満の穴も捨てる。
 * 戻り：{ area（穴の広さ ㎡）, cs（マスの大きさ m）, runs: [[x0, x1, y], …]（穴を横に並んだマスの帯で。絵に出す用） } */
const WET_FIX = new Set(['toilet', 'urinal', 'counter', 'sink', 'slop', 'trough', 'bath']);
/* 大きくても下を床に数える器具（洗面台・ステンレスの長い流し） */
const WET_UNDER = new Set(['counter', 'trough']);
const WET_NAME = /トイレ|便所|WC|洗面|浴室|脱衣|シャワー|化粧室|手洗|風呂|給湯|湯沸/i;
const pipH = (x, y, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
/* opt.name：部屋の名前（水まわりの部屋か見る用）。opt.gaps：部屋の区画ごとの「壁ぎわのすき間」（js/wallgap.js の floorGapOf）の輪 { i：区画の番号, rings }。そこはもう床に足してあるので、水まわりの部屋では穴に数えない */
export function roomHoles(faces, others = [], segs = [], fixtures = [], opt = {}) {
  const F = faces.filter(f => f && f.poly && f.poly.length >= 3);
  if (!F.length) return { area: 0, cs: 0, runs: [] };
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  F.forEach(f => f.poly.forEach(q => { if (q[0] < x0) x0 = q[0]; if (q[0] > x1) x1 = q[0]; if (q[1] < y0) y0 = q[1]; if (q[1] > y1) y1 = q[1]; }));
  const cs = Math.max(0.04, Math.max(x1 - x0, y1 - y0) / 600);
  x0 -= cs * 4; y0 -= cs * 4; x1 += cs * 4; y1 += cs * 4;
  const W = Math.ceil((x1 - x0) / cs), H = Math.ceil((y1 - y0) / cs);
  if (W * H > 4e6) return { area: 0, cs: 0, runs: [] };
  const g = new Uint8Array(W * H);   // 1＝まとめた区画、2＝ほかの区画、4＝線（壁・机の縁）
  const fill = (P, v, only) => {
    let py0 = Infinity, py1 = -Infinity; P.forEach(q => { if (q[1] < py0) py0 = q[1]; if (q[1] > py1) py1 = q[1]; });
    const r0 = Math.max(0, Math.floor((py0 - y0) / cs)), r1 = Math.min(H - 1, Math.ceil((py1 - y0) / cs));
    for (let r = r0; r <= r1; r++) {
      const y = y0 + (r + 0.5) * cs, xs = [];
      for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a[1] > y) !== (b[1] > y)) xs.push(a[0] + (y - a[1]) * (b[0] - a[0]) / (b[1] - a[1])); }
      xs.sort((p, q) => p - q);
      for (let k = 0; k + 1 < xs.length; k += 2) { const c0 = Math.max(0, Math.ceil((xs[k] - x0) / cs - 0.5)), c1 = Math.min(W - 1, Math.floor((xs[k + 1] - x0) / cs - 0.5)); for (let c = c0; c <= c1; c++) { const id = r * W + c; if (!only || g[id] === 0) g[id] = v; } }
    }
  };
  F.forEach(f => fill(f.poly, 1));
  const gapI = new Map();   // 区画の番号 → すき間の広さ
  /* 水まわりの部屋（60㎡ 以下で、区画の名前がトイレ・便所・洗面・浴室など）か。マスごとに、どの区画か（細い帯が区画と区画の間か見る用） */
  /* 図面の器具は、実図面では机・椅子・ソファを便器・浴槽と見間違えていることが多い（社長室・応接室に「浴槽」「小便器」）ので、器具では決めず、区画の名前で決める */
  /* 部屋の名前（opt.name。ゾーンから作った部屋は、区画に名前が無くてもゾーンの名前がある）も見る（kaku_generation・2026-12-21） */
  const wet = F.reduce((s2, f) => s2 + (+f.area || 0), 0) <= 60 && (F.some(f => WET_NAME.test(String(f.name || '').normalize('NFKC'))) || WET_NAME.test(String(opt.name || '').normalize('NFKC')));
  const fid = wet ? new Int32Array(W * H) : null;
  if (wet) F.forEach((f, k) => { let py0 = Infinity, py1 = -Infinity; f.poly.forEach(q => { if (q[1] < py0) py0 = q[1]; if (q[1] > py1) py1 = q[1]; });
    for (let r = Math.max(0, Math.floor((py0 - y0) / cs)); r <= Math.min(H - 1, Math.ceil((py1 - y0) / cs)); r++) for (let c = 0; c < W; c++) { const id = r * W + c; if (g[id] === 1 && !fid[id] && pipH(x0 + (c + 0.5) * cs, y0 + (r + 0.5) * cs, f.poly)) fid[id] = k + 1; } });
  /* 水まわりの部屋：壁ぎわのすき間（もう床に足してある所）も床のマスにする（二重に数えない。2026-12-21） */
  if (wet) (opt.gaps || []).forEach(o => { if (!o || !F.some(f => f.i === o.i)) return; let ga = 0; (o.rings || []).forEach(P => { if (P && P.length >= 3) { fill(P, 1, true); let a = 0; for (let i = 0, j = P.length - 1; i < P.length; j = i++) a += (P[j][0] + P[i][0]) * (P[j][1] - P[i][1]); ga += Math.abs(a) / 2; } }); if (ga > 0) gapI.set(o.i, ga); });
  others.forEach(o => { if (!o || !o.poly || o.poly.length < 3) return; let ox0 = Infinity, ox1 = -Infinity, oy0 = Infinity, oy1 = -Infinity; o.poly.forEach(q => { ox0 = Math.min(ox0, q[0]); ox1 = Math.max(ox1, q[0]); oy0 = Math.min(oy0, q[1]); oy1 = Math.max(oy1, q[1]); });
    if (ox1 < x0 || ox0 > x1 || oy1 < y0 || oy0 > y1) return; if (ox0 <= x0 + cs * 5 && ox1 >= x1 - cs * 5 && oy0 <= y0 + cs * 5 && oy1 >= y1 - cs * 5) return; fill(o.poly, 2, true); });
  /* 線をマスに描く（まとめた区画・ほかの区画の上には描かない） */
  segs.forEach(sg => { const ax = sg[0], ay = sg[1], bx = sg[2], by = sg[3]; if (Math.max(ax, bx) < x0 || Math.min(ax, bx) > x1 || Math.max(ay, by) < y0 || Math.min(ay, by) > y1) return;
    const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / (cs * 0.5)));
    for (let t = 0; t <= n; t++) { const x = ax + (bx - ax) * t / n, y = ay + (by - ay) * t / n, c = Math.floor((x - x0) / cs), r = Math.floor((y - y0) / cs); if (c < 0 || r < 0 || c >= W || r >= H) continue; const id = r * W + c; if (g[id] === 0) g[id] = 4; } });
  /* 細いすき間（40cm 未満）でつながっている所もふさぐ：まとめた区画を 40cm 広げてから縮める */
  const k = Math.max(1, Math.round(0.4 / cs));
  const pass = (src, horiz, grow, kk) => { const out = new Uint8Array(W * H), n = horiz ? W : H, m = horiz ? H : W;
    for (let a = 0; a < m; a++) { const pre = new Int32Array(n + 1);
      for (let b = 0; b < n; b++) pre[b + 1] = pre[b] + (src[horiz ? a * W + b : b * W + a] === 1 ? 1 : 0);
      for (let b = 0; b < n; b++) { const lo = Math.max(0, b - kk), hi = Math.min(n - 1, b + kk), cnt = pre[hi + 1] - pre[lo];
        out[horiz ? a * W + b : b * W + a] = grow ? (cnt > 0 ? 1 : 0) : (cnt === 2 * kk + 1 ? 1 : 0); } }
    return out; };
  const m1 = new Uint8Array(W * H); for (let id = 0; id < W * H; id++) m1[id] = g[id] === 1 ? 1 : 0;
  const closed = pass(pass(pass(pass(m1, true, true, k), false, true, k), true, false, k), false, false, k);
  for (let id = 0; id < W * H; id++) if (closed[id] === 1 && g[id] === 0) g[id] = 3;
  /* まわりのふちと「ほかの区画」から、線を越えずにたどる */
  const st = [];
  for (let c = 0; c < W; c++) st.push(c, (H - 1) * W + c);
  for (let r = 0; r < H; r++) st.push(r * W, r * W + W - 1);
  for (let id = 0; id < W * H; id++) if (g[id] === 2) st.push(id);
  const seen = new Uint8Array(W * H);
  while (st.length) { const id = st.pop(); if (seen[id] || g[id] === 1 || g[id] === 3 || g[id] === 4) continue; seen[id] = 1; const r = (id / W) | 0, c = id - r * W;
    if (c > 0) st.push(id - 1); if (c < W - 1) st.push(id + 1); if (r > 0) st.push(id - W); if (r < H - 1) st.push(id + W); }
  /* 穴の候補（たどれなかった空きのマス）。つながりごとに、30cm 幅が取れて 0.3㎡ 以上の物だけ穴にする */
  const cand = new Uint8Array(W * H); for (let id = 0; id < W * H; id++) cand[id] = (g[id] === 0 || g[id] === 3) && !seen[id] ? 1 : 0;
  /* 水まわりの部屋：区画と区画の間の線のマス（ブースの仕切り・ブースの前の線）も候補にする（まとめた区画を広げて縮めた所の中の線だけ） */
  if (wet) { const inFix = new Uint8Array(W * H);
    fixtures.forEach(x => { if (!x || !x.b || x.t === 'other') return; const c0 = Math.max(0, Math.floor((Math.min(x.b[0], x.b[2]) - x0) / cs)), c1 = Math.min(W - 1, Math.floor((Math.max(x.b[0], x.b[2]) - x0) / cs)), r0 = Math.max(0, Math.floor((Math.min(x.b[1], x.b[3]) - y0) / cs)), r1 = Math.min(H - 1, Math.floor((Math.max(x.b[1], x.b[3]) - y0) / cs));
      for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) inFix[r * W + c] = 1; });
    for (let id = 0; id < W * H; id++) if (g[id] === 4 && closed[id] === 1 && !inFix[id]) { cand[id] = 1; g[id] = 3; } }
  const k2 = Math.max(1, Math.round(0.15 / cs)), core = pass(pass(cand, true, false, k2), false, false, k2);
  const lab = new Int32Array(W * H), ok = [false], sizes = [0], thin = [false];
  for (let id = 0; id < W * H; id++) { if (!cand[id] || lab[id]) continue; const L = sizes.length; let cnt = 0, fat = false, n3 = 0; const q = [id]; lab[id] = L;
    while (q.length) { const c0 = q.pop(); cnt++; if (core[c0]) fat = true; if (g[c0] === 3) n3++; const r = (c0 / W) | 0, c = c0 - r * W;
      for (const nb of [c > 0 ? c0 - 1 : -1, c < W - 1 ? c0 + 1 : -1, r > 0 ? c0 - W : -1, r < H - 1 ? c0 + W : -1]) if (nb >= 0 && !lab[nb] && cand[nb]) { lab[nb] = L; q.push(nb); } }
    sizes.push(cnt); ok.push(fat && cnt * cs * cs >= 0.3); thin.push(wet && !fat && n3 >= cnt * 0.6); }
  /* 水まわりの部屋だけ（2026-12-19）：
   *   ①区画と区画の間の細い帯（ブースの仕切り・ブースの前の帯。まとめた区画を広げて縮めた所が6割以上で、まわりに区画が2つ以上ある物）も床に数える
   *   ②器具の所（器具の外の四角に半分以上が入るかたまり）は、器具1つ分の合計が 0.5㎡ 以下なら床に数える（積算で 0.5㎡ 以下の欠けは引かない考え方）。
   *     洗面台・長い流しの下は、0.5㎡ を超えても床に数える（2026-12-21 かつの答え：長い洗面カウンターの下も水回りの部屋の床）。浴槽など、ほかの大きい器具の所は今まで通り数えない
   * 水まわりでない部屋は今まで通り */
  const fixKeep = new Set(), wetAdd = new Set();
  if (wet) {
    for (let L = 1; L < sizes.length; L++) if (thin[L]) { ok[L] = true; wetAdd.add(L); }
    const fixL = new Set();
    fixtures.forEach(x => { if (!x || !x.b || !WET_FIX.has(x.t)) return; const bx0 = Math.min(x.b[0], x.b[2]), bx1 = Math.max(x.b[0], x.b[2]), by0 = Math.min(x.b[1], x.b[3]), by1 = Math.max(x.b[1], x.b[3]);
      const c0 = Math.max(0, Math.floor((bx0 - x0) / cs)), c1 = Math.min(W - 1, Math.floor((bx1 - x0) / cs)), r0 = Math.max(0, Math.floor((by0 - y0) / cs)), r1 = Math.min(H - 1, Math.floor((by1 - y0) / cs)); if (c0 > c1 || r0 > r1) return;
      const inB = new Map(); for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) { const L = lab[r * W + c]; if (L) inB.set(L, (inB.get(L) || 0) + 1); }
      const Ls = [...inB].filter(([L, n]) => n * 2 >= sizes[L]).map(([L]) => L); if (!Ls.length) return;
      const A = Ls.reduce((s2, L) => s2 + sizes[L], 0) * cs * cs; const keep = A <= 0.5 || WET_UNDER.has(x.t); Ls.forEach(L => { fixL.add(L); ok[L] = keep; if (keep) { fixKeep.add(L); wetAdd.add(L); } else wetAdd.delete(L); }); });
    /* 細い帯はマスごとに見る：まわり 24cm（3マス以上）に別の区画が2つ以上ある所だけ（部屋のまわりの壁の線のマスは数えない）。
     * 前は 3マス（12cm）で、幅 18cm ほどの帯（大便器のブースと小便器の間）の、片方の区画に近い列を捨てていた（kaku_generation・2026-12-22） */
    const left = new Int32Array(sizes.length), RB = Math.max(3, Math.round(0.24 / cs));
    for (let id = 0; id < W * H; id++) { const L = lab[id]; if (!L || !thin[L] || fixL.has(L)) continue; const r = (id / W) | 0, c = id - r * W; let a = 0, two = false;
      for (let dr = -RB; dr <= RB && !two; dr++) for (let dc = -RB; dc <= RB; dc++) { const rr = r + dr, cc = c + dc; if (rr < 0 || cc < 0 || rr >= H || cc >= W) continue; const v = fid[rr * W + cc]; if (!v) continue; if (!a) a = v; else if (v !== a) { two = true; break; } }
      if (two) left[L]++; else lab[id] = 0; }
    for (let L = 1; L < sizes.length; L++) if (thin[L] && !fixL.has(L) && !left[L]) ok[L] = false;
    /* ③区画の形が角を切った所（線で仕切られていないのに、区画の形の外になった所。給湯室の流し台の脇など）：
     *   細くて上の決まりで捨てた穴のうち、線をはさまずに部屋の床のマスにじかに 30cm 以上接していて、0.05㎡ 以上の物は床に数える（kaku_generation・2026-12-21） */
    const touch = new Int32Array(sizes.length);
    for (let id = 0; id < W * H; id++) { const L = lab[id]; if (!L || ok[L] || fixL.has(L)) continue; const r = (id / W) | 0, c = id - r * W;
      if ((c > 0 && g[id - 1] === 1) || (c < W - 1 && g[id + 1] === 1) || (r > 0 && g[id - W] === 1) || (r < H - 1 && g[id + W] === 1)) touch[L]++; }
    for (let L = 1; L < sizes.length; L++) if (!ok[L] && !fixL.has(L) && touch[L] * cs >= 0.3 && sizes[L] * cs * cs >= 0.05) { ok[L] = true; wetAdd.add(L); }
  }
  /* 部屋の床に面していない穴（壁で囲まれた別の小部屋・パイプスペースなど）は数えない。
     穴のまわり 5マスのうち、線と細い所（壁の厚み）以外のマスの 3割以上がまとめた区画（床）である物だけ。机は机の縁の線の向こうがすぐ床 */
  { /* 線1本をはさんで隣り合う穴（机の中の仕切りで分かれた所）は1つのかたまりとして見る */
    const par = sizes.map((_, i) => i), fd = i => { while (par[i] !== i) { par[i] = par[par[i]]; i = par[i]; } return i; };
    for (let id = 0; id < W * H; id++) { if (g[id] !== 4) continue; const r = (id / W) | 0, c = id - r * W; let a = 0;
      for (let dr = -4; dr <= 4; dr++) for (let dc = -4; dc <= 4; dc++) { const rr = r + dr, cc = c + dc; if (rr < 0 || cc < 0 || rr >= H || cc >= W) continue; const L = lab[rr * W + cc]; if (!L || !ok[L]) continue; if (!a) a = L; else { const x = fd(a), y = fd(L); if (x !== y) par[x] = y; } } }
    const tot = new Float64Array(sizes.length), flo = new Float64Array(sizes.length), R = 5;
    for (let id = 0; id < W * H; id++) { const L = lab[id]; if (!L) continue; const P = fd(L), r = (id / W) | 0, c = id - r * W;
      if (c > 0 && c < W - 1 && r > 0 && r < H - 1 && lab[id - 1] === L && lab[id + 1] === L && lab[id - W] === L && lab[id + W] === L) continue;   // ふちのマスだけ見る
      for (let dr = -R; dr <= R; dr++) for (let dc = -R; dc <= R; dc++) { const rr = r + dr, cc = c + dc; if (rr < 0 || cc < 0 || rr >= H || cc >= W) continue; const j = rr * W + cc; if (g[j] === 4 || (lab[j] && (!ok[lab[j]] || fd(lab[j]) === P))) continue; tot[P]++; if (g[j] === 1 || g[j] === 3) flo[P]++; } }
    for (let L = 1; L < sizes.length; L++) { const P = fd(L); if (ok[L] && !(tot[P] > 0 && flo[P] / tot[P] >= 0.3)) ok[L] = false; } }
  /* 器具（便器・洗面台など）の中心が入る穴は数えない（器具の下は今まで通り床にしない。現場トイレの数字を変えないため） */
  fixtures.forEach(x => { if (!x || !x.b || x.t === 'other') return; const c = Math.floor(((x.b[0] + x.b[2]) / 2 - x0) / cs), r = Math.floor(((x.b[1] + x.b[3]) / 2 - y0) / cs); if (c < 0 || r < 0 || c >= W || r >= H) return; const L = lab[r * W + c]; if (L > 0 && !fixKeep.has(L)) ok[L] = false; });
  const runs = []; let n = 0;
  for (let r = 0; r < H; r++) { let s0 = -1; for (let c = 0; c <= W; c++) { const hole = c < W && lab[r * W + c] > 0 && ok[lab[r * W + c]]; if (hole) { n++; if (s0 < 0) s0 = c; } else if (s0 >= 0) { runs.push([+(x0 + s0 * cs).toFixed(3), +(x0 + c * cs).toFixed(3), +(y0 + r * cs).toFixed(3)]); s0 = -1; } } }
  /* 足した所は、区画の広さに既に入っている分を引く（2026-12-21）。
   * 区画の広さ（area）には、形（poly）の外にある器具の中の小さい囲みなどが足してあることがあり、そのまま足すと同じ所を二重に数える
   * （平屋住宅のトイレ：形 3.28㎡・広さ 3.48㎡ に便器の所を足して 4.15㎡ になっていた。部屋の外の四角は 3.78㎡）。
   * 水まわりでない部屋も同じ（2026-12-26。ホールの舞台・階段の踏み板・倉庫の棚の所を二重に数えて、30.8㎡ のホールが 36㎡ になっていた）。引くのは足した分まで。
   * 壁ぎわのすき間がある区画は、すき間の方で、すき間の広さまで引いてある（js/wallgap.js の gapAddArea）ので、ここでは残りだけ引く */
  let extra = 0;
  if (n) { let dbl = F.reduce((t, f) => { let a = 0; const P = f.poly; for (let i = 0, j = P.length - 1; i < P.length; j = i++) a += (P[j][0] + P[i][0]) * (P[j][1] - P[i][1]); return t + Math.max(0, (+f.area || 0) - Math.abs(a) / 2 - (gapI.get(f.i) || 0)); }, 0);
    /* 広さに入っているかけら（opt.parts：[x, y, 広さ]。部品が一緒に数えた棚・器具など）のうち、足した所の外・形の外にある物は、同じ所ではないので引かない
     * （事務所：壁ぎわの棚・複合機は広さに入っていて、足したのは机の下。引きすぎて 10.35㎡ が 8.81㎡ になっていた。正しいのは 10.2㎡。2026-12-26） */
    (opt.parts || []).forEach(o => { const c = Math.floor((o[0] - x0) / cs), r = Math.floor((o[1] - y0) / cs), L = c >= 0 && r >= 0 && c < W && r < H ? lab[r * W + c] : 0;
      if (!(L > 0 && ok[L]) && !F.some(f => pipH(o[0], o[1], f.poly))) dbl -= +o[2] || 0; });
    extra = Math.min(n * cs * cs, Math.max(0, dbl)); }
  return { area: Math.max(0, Math.round((n * cs * cs - extra) * 100) / 100), cs: +cs.toFixed(4), runs };
}
