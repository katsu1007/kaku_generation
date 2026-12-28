/* PDF の線に「何の線か」の札を付ける（かつ「pdfの改善を深掘りしてみようか」・2026-12-27）。画面に触らない。
 * DXF・JWW はレイヤーの名前（電気・衛生など）で、照明や器具の線を壁と分けて読める。PDF にはその名前が無いので、形と並び方だけで分ける。
 *   電気：丸の記号（照明・コンセントなど）。同じ記号が、何も無い床の上や壁ぎわにも散らばっている物。
 *         流しの排水口・コンロの丸は、いつも器具の中にだけあるので、ここには入らない
 *   器具：曲線のある小さい形と、それを抱えている四角（流し台・洗面台・浴槽・便器のタンクなど）を、壁の線から分けて1つの物にする。
 *         となり合う物どうしは、札の記号（A・B・C…）を変えて、くっつかないようにする
 * 決め手の無い線には札を付けない（今まで通り）。
 *   items：[{ pts:[[x,y],…]（m）, closed, cv（曲線か）, circ:{x,y,r}（丸の時）, line（1本の線か）, big（扉などの大きい円弧）, door（大きい円弧のうち、扉のように大きく回る物。false＝便器の横などのゆるい曲線） }]
 * 返す物：items と同じ並びの札（'電気'・'器具A'…・null） */

const box = P => { const b = [Infinity, Infinity, -Infinity, -Infinity]; for (const p of P) { if (p[0] < b[0]) b[0] = p[0]; if (p[1] < b[1]) b[1] = p[1]; if (p[0] > b[2]) b[2] = p[0]; if (p[1] > b[3]) b[3] = p[1]; } return b; };
const inB = (a, b, e = 0.01) => a[0] >= b[0] - e && a[1] >= b[1] - e && a[2] <= b[2] + e && a[3] <= b[3] + e;
const hitB = (a, b, e = 0) => a[0] <= b[2] + e && a[2] >= b[0] - e && a[1] <= b[3] + e && a[3] >= b[1] - e;
const segD = (x, y, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy, t = L ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / L)) : 0; return Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy); };
const T = 0.015;                                    // 触れていると見る近さ（m）
const touchPt = (p, o) => { if (p[0] < o.b[0] - T || p[0] > o.b[2] + T || p[1] < o.b[1] - T || p[1] > o.b[3] + T) return false; for (let k = 1; k < o.pts.length; k++) if (segD(p[0], p[1], o.pts[k - 1], o.pts[k]) <= T) return true; return false; };
const touch = (a, b) => hitB(a.b, b.b, T) && (a.pts.some(p => touchPt(p, b)) || b.pts.some(p => touchPt(p, a)));
const inside = (x, y, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };

/* 近くの物だけを見るためのマス（1m） */
function grid(L, C = 1) { const G = new Map(), K = (x, y) => x * 100003 + y;
  L.forEach((o, i) => { for (let x = Math.floor(o.b[0] / C); x <= Math.floor(o.b[2] / C); x++) for (let y = Math.floor(o.b[1] / C); y <= Math.floor(o.b[3] / C); y++) { const k = K(x, y); let a = G.get(k); if (!a) G.set(k, a = []); a.push(i); } });
  return (b, e = T) => { const s = new Set(); for (let x = Math.floor((b[0] - e) / C); x <= Math.floor((b[2] + e) / C); x++) for (let y = Math.floor((b[1] - e) / C); y <= Math.floor((b[3] + e) / C); y++) for (const i of G.get(K(x, y)) || []) if (hitB(L[i].b, b, e)) s.add(i); return s; }; }

/* 丸の記号のうち、床の上や壁ぎわにも散らばっている物（天井の照明・コンセントなど） */
export function roundMarks(items, near) {
  const out = new Set(), C = [];
  items.forEach((o, i) => { if (o.circ && o.circ.r >= 0.03 && o.circ.r <= 0.26) C.push(i); });
  const own = new Set(), sym = [];
  C.sort((a, b) => items[b].circ.r - items[a].circ.r).forEach(i => { if (own.has(i)) return; const c = items[i].circ, inn = []; own.add(i);
    for (const j of near(items[i].b, 0)) { if (j === i || !inB(items[j].b, items[i].b, 0.004)) continue; inn.push(j); if (items[j].circ) own.add(j); }
    /* 記号の種類＝外の丸の大きさ＋中にある丸の大きさ＋中の線の数 */
    const key = [Math.round(c.r * 200), ...inn.filter(j => items[j].circ).map(j => Math.round(items[j].circ.r * 200)).sort((p, q) => p - q), 'L' + inn.filter(j => !items[j].circ).length].join('/');
    sym.push({ i, inn, key, c }); });
  const by = new Map(); sym.forEach(s => { if (!by.has(s.key)) by.set(s.key, []); by.get(s.key).push(s); });
  for (const L of by.values()) { if (L.length < 3) continue;
    /* 小さい形（3.7m まで）の中・ふちに無い＝何も無い所にある */
    const free = L.filter(s => { for (const j of near(items[s.i].b)) { const o = items[j]; if (j === s.i || s.inn.includes(j) || o.line || o.big) continue; if (o.closed && inside(s.c.x, s.c.y, o.pts)) return false; if (!o.closed && inB(items[s.i].b, o.b)) return false; if (touch(items[s.i], o)) return false; } return true; });
    if (free.length >= 2 && free.length >= L.length * 0.25) L.forEach(s => { out.add(s.i); s.inn.forEach(j => out.add(j)); }); }
  return out;
}

/* 図面の傾き（いちばん長さの多い線の向き。0〜90度を1度ごと）。まっすぐなら 0。斜めに置いた図面は、まっすぐに直してから箱で比べる */
export function tilt(items) {
  const H = new Array(90).fill(0); items.forEach(o => { for (let k = 1; k < o.pts.length; k++) { const dx = o.pts[k][0] - o.pts[k - 1][0], dy = o.pts[k][1] - o.pts[k - 1][1], L = Math.hypot(dx, dy); if (L >= .3) H[Math.round(((Math.atan2(dy, dx) * 180 / Math.PI) % 90 + 90) % 90) % 90] += L; } });
  const m = H.indexOf(Math.max(...H)); if (m <= 1 || m >= 89 || H[m] < 1.5 * (H[0] + H[1] + H[89])) return 0;
  let sx = 0, sy = 0; items.forEach(o => { for (let k = 1; k < o.pts.length; k++) { const dx = o.pts[k][0] - o.pts[k - 1][0], dy = o.pts[k][1] - o.pts[k - 1][1], L = Math.hypot(dx, dy); if (L < .3) continue; const a = ((Math.atan2(dy, dx) * 180 / Math.PI) % 90 + 90) % 90; if (Math.abs(a - m) > 1.5) continue; sx += L * Math.cos(a * Math.PI / 45); sy += L * Math.sin(a * Math.PI / 45); } });
  return Math.atan2(sy, sx) / 2;
}

/* 蛍光灯：細長い四角（幅 8〜40cm・長さ 0.5〜1.42m・3倍以上）の真ん中に、幅の半分〜1.2倍の丸 */
export function longLamps(items, near) {
  const out = new Set();
  items.forEach((o, i) => { if (!o.closed || o.cv || o.pts.length > 6) return; const w = o.b[2] - o.b[0], h = o.b[3] - o.b[1], s = Math.min(w, h), l = Math.max(w, h); if (s < .08 || s > .4 || l < .5 || l > 1.42 || l < 3 * s) return; const x = (o.b[0] + o.b[2]) / 2, y = (o.b[1] + o.b[3]) / 2;
    const C = [...near(o.b, 0)].filter(j => items[j].circ && Math.hypot(items[j].circ.x - x, items[j].circ.y - y) <= .03 && 2 * items[j].circ.r >= s / 2 && 2 * items[j].circ.r <= s * 1.2); if (C.length) { out.add(i); C.forEach(j => out.add(j)); } });
  return out;
}

const WET = /トイレ|便所|化粧室|WC|W\.C|洗面|手洗|給湯|湯沸|キッチン|厨房|調理|SK|掃除|清掃|汚物|多目的|浴室|脱衣|洗濯|シャワー|台所|TOILET/i;
/* 曲線を使わず、四角と多角形だけで描いた器具：外の四角（奥行 28cm〜1.05m）の中に、離れて入った四角（槽・ボウル）がある物と、四角いタンクに付いた多角形（便器）。
 * 棚や机にも同じ形があるので、一番近い部屋の名前が水まわりの物だけにする。水まわりに3つ以上あって、ほかの種類の線で家具が描いてある図面は、
 * その種類の線が衛生器具の線と分かるので、同じ種類の物は部屋の名前によらず入れる */
function rectUnits(items, near, core, E, texts) {
  const w = o => o.b[2] - o.b[0], h = o => o.b[3] - o.b[1], mn = o => Math.min(w(o), h(o)), mx = o => Math.max(w(o), h(o)), ok = i => !core.has(i) && !E.has(i) && items[i].closed && !items[i].cv && !items[i].big;
  const lab = (texts || []).filter(t => t.t.length >= 2 && !/^[\d,.\-+φΦ×xX=:：\/ ]+$|CH\s*[=＝:：≒]|^[XY]\d+$/.test(t.t)), U = [], used = new Set();
  const wet = b => { const x = (b[0] + b[2]) / 2, y = (b[1] + b[3]) / 2; let best = null, d = 4; lab.forEach(t => { const e = Math.hypot(t.x - x, t.y - y); if (e < d) { d = e; best = t; } }); return !!best && WET.test(best.t); };
  const L = items.map((o, i) => i).filter(ok).sort((a, b) => mx(items[b]) * mn(items[b]) - mx(items[a]) * mn(items[a]));
  for (const i of L) { const o = items[i]; if (used.has(i)) continue; const m = mn(o), M = mx(o), nv = o.pts.length - 1;
    if (nv >= 7 && nv <= 24 && m >= .28 && M <= .75) { const tank = [...near(o.b)].find(j => ok(j) && j !== i && items[j].pts.length === 5 && mn(items[j]) >= .1 && mx(items[j]) >= .3 && mx(items[j]) <= .6 && !inB(items[j].b, o.b) && touch(items[j], o)); if (tank == null) continue;
      const ids = [i, tank, ...[...near(o.b)].filter(j => j !== i && ok(j) && inB(items[j].b, o.b))]; ids.forEach(j => used.add(j)); U.push({ ids, ly: o.ly, b: o.b }); continue; }
    if (nv !== 4 || m < .28 || m > 1.05 || M > 3.7) continue;
    const inn = [...near(o.b)].filter(j => j !== i && ok(j) && !used.has(j) && inB(items[j].b, o.b)), deep = inn.filter(j => inB(items[j].b, o.b, -.02) && mn(items[j]) >= .12 && mx(items[j]) <= 1.8 && w(items[j]) * h(items[j]) <= .85 * w(o) * h(o)); if (!deep.length) continue;
    [i, ...inn].forEach(j => used.add(j)); U.push({ ids: [i, ...inn], ly: o.ly, b: o.b }); }
  U.forEach(u => { u.wet = wet(u.b); }); const n = {}; U.forEach(u => { if (u.wet) n[u.ly] = (n[u.ly] || 0) + 1; });
  const plain = {}; L.forEach(i => { if (mn(items[i]) >= .3 && mx(items[i]) <= 3) plain[items[i].ly] = (plain[items[i].ly] || 0) + 1; });
  const san = ly => n[ly] >= 3 && Object.keys(plain).some(k => k !== ly && plain[k] >= 3);
  return U.filter(u => u.wet || san(u.ly));
}

export function roles(items, texts = []) {
  const th = tilt(items); if (th) { const c = Math.cos(-th), n = Math.sin(-th), R = p => [p[0] * c - p[1] * n, p[0] * n + p[1] * c]; items = items.map(o => { const q = o.circ && R([o.circ.x, o.circ.y]); return { ...o, pts: o.pts.map(R), circ: q ? { x: q[0], y: q[1], r: o.circ.r } : null }; }); texts = texts.map(t => { const q = R([t.x, t.y]); return { ...t, x: q[0], y: q[1] }; }); }
  items.forEach(o => { o.b = box(o.pts); });
  const tag = new Array(items.length).fill(null), near = grid(items);
  const E = roundMarks(items, near); longLamps(items, near).forEach(i => E.add(i)); E.forEach(i => { tag[i] = '電気'; });
  const par = items.map((_, i) => i), f = i => { while (par[i] !== i) { par[i] = par[par[i]]; i = par[i]; } return i; }, join = (i, j) => { par[f(i)] = f(j); };
  const w = o => o.b[2] - o.b[0], h = o => o.b[3] - o.b[1], mn = o => Math.min(w(o), h(o)), mx = o => Math.max(w(o), h(o));
  const cur = i => !E.has(i) && items[i].cv && !items[i].big && !items[i].line, box4 = i => !E.has(i) && items[i].closed && !items[i].cv && mn(items[i]) >= 0.1 && mn(items[i]) <= 1.0;
  const core = new Set();
  items.forEach((o, i) => { if (!cur(i)) return; core.add(i);
    for (const j of near(o.b)) { if (j === i || E.has(j)) continue; const q = items[j];
      if (cur(j)) { if (q.closed && inB(o.b, q.b) && mn(q) <= 1.0) join(i, j); else if (j > i && !(o.closed && q.closed) && !(o.circ || q.circ) && touch(o, q)) join(i, j); }   // 閉じた曲線どうしの重なり（机の上の物と椅子など）は別の物。まるい照明などが器具のふちに重なる時も別（中に入っている丸は、下の「箱の中に入る物」で入る）
      else if (box4(j)) { if (inB(o.b, q.b) || (mx(q) <= 0.7 && touch(o, q))) { join(i, j); core.add(j); } } } });
  /* 鉢がカウンターから手前へはみ出した洗面：中に小さい丸（排水口。半径 3.5cm まで）がある閉じた曲線が、四角に重なっている */
  items.forEach((o, i) => { if (!cur(i) || !o.closed || mx(o) < .2 || mx(o) > .7) return; const N = near(o.b); if (![...N].some(j => j !== i && items[j].circ && items[j].circ.r <= .035 && inB(items[j].b, o.b, 0))) return;
    for (const j of N) if (box4(j) && mn(items[j]) >= .2 && mx(items[j]) >= .4 && o.pts.some(p => inside(p[0], p[1], items[j].pts))) { join(i, j); core.add(j); } });
  /* 円弧・開いた曲線の端から続く線（便器・小便器を円弧と線で描いた物）：端どうしをたどって、同じ物か小さい四角（タンク）に戻る所までを1つの物にする。
     戻らない線（壁へ続く線など）は入れない */
  const ends = o => [o.pts[0], o.pts[o.pts.length - 1]], eq = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) <= 0.006, link = i => !E.has(i) && !items[i].closed && !items[i].big && mx(items[i]) <= 0.9;
  items.forEach((o, i) => { if (!cur(i) || o.closed) return;
    for (const j of near(o.b)) { const q = items[j]; if (j !== i && !E.has(j) && !q.line && !q.big && !cur(j) && mx(q) <= 0.9 && ends(o).every(z => touchPt(z, q))) { join(i, j); core.add(j); } }   // 両端が同じ形に付いている円弧（四角い背＋丸い前の小便器）
    for (const p0 of ends(o)) { let p = p0, ok = null; const path = [], seen = new Set([i]);
      for (let n = 0; n < 8 && ok == null; n++) {
        let nx = null;
        for (const j of near([p[0], p[1], p[0], p[1]])) { if (seen.has(j) || E.has(j)) continue; const q = items[j];
          if (n && (core.has(j) || (q.closed && box4(j) && mx(q) <= 0.7)) && touchPt(p, q)) { ok = j; break; }
          if (link(j)) { const e = ends(q); if (eq(e[0], p)) { if (nx == null || cur(j)) nx = [j, e[1]]; } else if (eq(e[1], p)) { if (nx == null || cur(j)) nx = [j, e[0]]; } } }
        if (ok != null) break; if (n && ends(o).some(z => z !== p0 && eq(z, p))) { ok = i; break; }
        if (!nx) break; path.push(nx[0]); seen.add(nx[0]); p = nx[1]; }
      if (ok == null) continue; let b = o.b; [...path, ok].forEach(j => { const z = items[j].b; b = [Math.min(b[0], z[0]), Math.min(b[1], z[1]), Math.max(b[2], z[2]), Math.max(b[3], z[3])]; }); if (Math.max(b[2] - b[0], b[3] - b[1]) > 1.2) continue;
      [...path, ok].forEach(j => { join(i, j); core.add(j); }); } });
  /* 細切れの線の島（本物の PDF の便器・2026-12-27）：メーカーの細かい図は、丸み・ゆるい曲線・0.1mm の切れ端が何十本もつながって1つの物になっている。
   * 曲線から、端が触れている同じ種類（色・太さ）の短い線（90cm まで）をたどって、全部で 1m におさまり、曲線だけで島の大きさの6割以上（縦も横も）を占めていれば1つの物。壁の線は長いので、たどらない。
   * 種類を見るのは、便器の背中と、壁のくぼみの線が同じ所に重なっている事があるため */
  const seenI = new Set(), piece = i => !E.has(i) && (!items[i].big || items[i].door === false) && !items[i].closed && mx(items[i]) <= 0.9;
  items.forEach((o, i) => { if (seenI.has(i) || !cur(i) || o.closed || mx(o) < .04) return; const I = [i], st = [i], b = o.b.slice(); let ok = true; seenI.add(i);
    while (st.length && ok) { const k = st.pop(), q = items[k]; for (const j of near(q.b)) { if (j === k || !piece(j) || items[j].ly !== o.ly) continue; const z = items[j]; if (seenI.has(j)) { if (!I.includes(j) && (ends(q).some(p => touchPt(p, z)) || ends(z).some(p => touchPt(p, q)))) { ok = false; break; } continue; }
        if (!ends(q).some(p => touchPt(p, z)) && !ends(z).some(p => touchPt(p, q))) continue;
        seenI.add(j); I.push(j); st.push(j); b[0] = Math.min(b[0], z.b[0]); b[1] = Math.min(b[1], z.b[1]); b[2] = Math.max(b[2], z.b[2]); b[3] = Math.max(b[3], z.b[3]); if (Math.max(b[2] - b[0], b[3] - b[1]) > 1) { ok = false; break; } } }
    if (!ok || I.length < 3) return; const c = [Infinity, Infinity, -Infinity, -Infinity]; I.forEach(j => { if (!cur(j)) return; const z = items[j].b; c[0] = Math.min(c[0], z[0]); c[1] = Math.min(c[1], z[1]); c[2] = Math.max(c[2], z[2]); c[3] = Math.max(c[3], z[3]); });
    if (c[2] - c[0] < (b[2] - b[0]) * .6 || c[3] - c[1] < (b[3] - b[1]) * .6) return; I.forEach(j => { join(i, j); core.add(j); }); });
  /* 曲線を抱えた四角の中の、四角・多角形 */
  items.forEach((o, i) => { if (!core.has(i) || !o.closed || o.cv) return; for (const j of near(o.b)) if (j !== i && !E.has(j) && !items[j].line && !items[j].big && !core.has(j) && inB(items[j].b, o.b)) { join(i, j); core.add(j); } });
  const RU = new Set(); rectUnits(items, near, core, E, texts).forEach(u => u.ids.forEach(j => { join(u.ids[0], j); core.add(j); RU.add(j); }));
  /* 1本ずつの線：器具の四角の中にある物・両端が同じ器具に触れている物（90cm まで） */
  const add = [];
  items.forEach((o, i) => { if (!o.line || E.has(i) || mx(o) > 3.7) return; const [p, q] = [o.pts[0], o.pts[o.pts.length - 1]]; let u = null;
    for (const j of near(o.b)) { if (!core.has(j)) continue; const c = items[j]; if (c.closed && inB(o.b, c.b, 0.005) && [p, q].every(z => inside(z[0], z[1], c.pts) || touchPt(z, c))) { u = j; break; } }
    if (u == null && mx(o) <= 0.9) { const at = z => { const s = new Set(); for (const j of near([z[0], z[1], z[0], z[1]])) if (core.has(j) && touchPt(z, items[j])) s.add(f(j)); return s; }; const A = at(p), B = at(q); for (const r of A) if (B.has(r)) { u = r; break; } }
    if (u != null) add.push([i, u]); });
  add.forEach(([i, u]) => { join(i, u); core.add(i); });
  /* ほかの物の箱の中にすっぽり入る物（便器の鉢の内側の線など）は、その物に入れる */
  const units = () => { const U = new Map(); core.forEach(i => { const r = f(i); if (!U.has(r)) U.set(r, { b: [Infinity, Infinity, -Infinity, -Infinity], ids: [] }); const u = U.get(r), b = items[i].b; u.ids.push(i); u.b = [Math.min(u.b[0], b[0]), Math.min(u.b[1], b[1]), Math.max(u.b[2], b[2]), Math.max(u.b[3], b[3])]; }); return [...U.values()]; };
  { const V = units(), g = grid(V), A = u => (u.b[2] - u.b[0]) * (u.b[3] - u.b[1]); V.forEach((u, k) => { let best = null; for (const j of g(u.b)) if (j !== k && inB(u.b, V[j].b) && A(V[j]) > A(u) && Math.min(V[j].b[2] - V[j].b[0], V[j].b[3] - V[j].b[1]) <= 1.0 && (best == null || A(V[j]) < A(V[best]))) best = j; if (best != null) join(u.ids[0], V[best].ids[0]); }); }
  /* 細い帯（幅 15cm 未満・長さが幅の3倍以上）は、壁の中の断熱材・下地の線なので、器具にしない */
  /* 開いた円弧が1つか2つだけの物（敷物・家具の角の丸みなど）も、それだけでは器具と言えない */
  const L = units().filter(u => { if (u.ids.length <= 2 && u.ids.every(i => !items[i].closed && !items[i].line)) return false; const x = u.b[2] - u.b[0], y = u.b[3] - u.b[1]; return !(Math.min(x, y) < .15 && Math.max(x, y) > 3 * Math.min(x, y)); }).sort((a, b) => a.b[0] - b.b[0]), nu = grid(L);
  L.forEach((u, k) => { const used = new Set(); for (const j of nu(u.b, 0.05)) if (j !== k && L[j].c != null) used.add(L[j].c); let c = 0; while (used.has(c)) c++; u.c = c; const nm = u.ids.some(i => RU.has(i)) && !u.ids.some(i => items[i].cv) ? '衛生' : '器具'; u.ids.forEach(i => { tag[i] = nm + String.fromCharCode(65 + Math.min(c, 25)); }); });
  return tag;
}

/* 通り芯：同じ大きさの丸（半径 2〜9mm・紙の上）が3つ以上あって、中に短い番号（X1・①・い など4字まで）が入り、丸の真ん中へ向かう長い線（3m 以上）が付いている物。
 * 丸と線と、その線と同じ通りに乗った同じ種類の線（点線を1本ずつの線にして出す CAD がある）を返す。
 *   L：線 [{ a:[x,y], b:[x,y], ly, i }]、C：丸 [{ x, y, r, i }]、T：文字 [{ t, x, y, h }]（m）。mm＝紙の 1mm が何 m か */
export function gridLines(L, C, T, mm) {
  const out = { lines: new Set(), rings: new Set() };
  const lab = C.filter(c => c.r >= 2 * mm && c.r <= 9 * mm && T.some(t => t.t.length <= 4 && !/^\d{3,}$/.test(t.t) && Math.abs(t.x + t.h * .3 * t.t.length - c.x) <= c.r && Math.abs(t.y + t.h * .4 - c.y) <= c.r * .8));
  const ok = []; const long = L.map(s => ({ ...s, l: Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]) }));
  lab.forEach(c => { for (const s of long) { if (s.l < .15) continue; const ux = (s.b[0] - s.a[0]) / s.l, uy = (s.b[1] - s.a[1]) / s.l;
      if (Math.abs((c.x - s.a[0]) * uy - (c.y - s.a[1]) * ux) > c.r * .12 + .005) continue;                       // 丸の真ん中を向いている
      const d = Math.min(Math.hypot(s.a[0] - c.x, s.a[1] - c.y), Math.hypot(s.b[0] - c.x, s.b[1] - c.y)); if (Math.abs(d - c.r) > c.r * .15 + .01) continue;
      /* 同じ通りに乗った同じ種類の線を合わせて、3m 以上 */
      const run = long.filter(q => q.ly === s.ly && Math.abs((q.a[0] - s.a[0]) * uy - (q.a[1] - s.a[1]) * ux) <= .006 && Math.abs((q.b[0] - s.a[0]) * uy - (q.b[1] - s.a[1]) * ux) <= .006);
      const P = run.flatMap(q => [q.a, q.b]).map(p => (p[0] - s.a[0]) * ux + (p[1] - s.a[1]) * uy), span = Math.max(...P) - Math.min(...P); if (span < 3 || run.reduce((n, q) => n + q.l, 0) < span * .35) continue;
      ok.push({ c, run }); break; } });
  const good = ok.filter(o => ok.filter(q => Math.abs(q.c.r - o.c.r) <= o.c.r * .06).length >= 3);
  good.forEach(o => { out.rings.add(o.c.i); o.run.forEach(q => out.lines.add(q.i)); });
  /* 線の付いていない同じ大きさの番号の丸も、通り芯の丸 */
  if (good.length) lab.forEach(c => { if (good.some(o => Math.abs(o.c.r - c.r) <= c.r * .06)) out.rings.add(c.i); });
  return out;
}

/* 寸法線の端から出る引き出し線：寸法線（dim）の端を横切り、そこから紙の 5mm 以内で終わっている、直角の線。壁の線はその先も続いているので入らない */
export function dimLegs(L, dim, mm) {
  const E = [], out = new Set(), G = new Map(), K = (x, y) => Math.floor(x) * 100003 + Math.floor(y);
  dim.forEach(i => { const s = L[i], l = Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]) || 1; [s.a, s.b].forEach(p => E.push({ p, ux: (s.b[0] - s.a[0]) / l, uy: (s.b[1] - s.a[1]) / l })); });
  L.forEach((s, i) => { if (dim.has(i)) return; for (const p of [s.a, s.b]) { const k = K(p[0], p[1]); let a = G.get(k); if (!a) G.set(k, a = []); a.push(i); } });
  E.forEach(({ p, ux, uy }) => { for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (const i of G.get(K(p[0] + x, p[1] + y)) || []) { const s = L[i], l = Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]); if (l < 1e-4) continue;
      const vx = (s.b[0] - s.a[0]) / l, vy = (s.b[1] - s.a[1]) / l; if (Math.abs(vx * ux + vy * uy) > .05) continue;
      if (Math.abs((p[0] - s.a[0]) * vy - (p[1] - s.a[1]) * vx) > .006) continue; const t = (p[0] - s.a[0]) * vx + (p[1] - s.a[1]) * vy; if (t < -.006 || t > l + .006) continue;
      if (Math.min(t, l - t) <= 5 * mm && l <= 400 * mm) out.add(i); } });
  return out;
}

/* 一点鎖線・二点鎖線（芯の線・想像線）を、1本ずつの線にばらして出した物：同じ通りに「長い・短い・長い・短い」が同じすき間でくり返す。
 * 7本以上続き、長い線の間の短い線の数（1か2）がほとんど同じ物だけ。壁の線・破線（同じ長さのくり返し）は入らない */
export function chainRuns(L, mm) {
  const out = new Set(), G = new Map();
  L.forEach((s, i) => { let dx = s.b[0] - s.a[0], dy = s.b[1] - s.a[1]; const l = Math.hypot(dx, dy); if (l < 1e-5 || l > 60 * mm) return; if (l < .8 * mm) return;
    if (dx < -1e-9 || (Math.abs(dx) <= 1e-9 && dy < 0)) { dx = -dx; dy = -dy; } const a = Math.atan2(dy, dx), k = Math.round(a * 180 / Math.PI * 2) / 2, c = Math.cos(k * Math.PI / 180), n = Math.sin(k * Math.PI / 180), off = Math.round((-(s.a[0] + s.b[0]) / 2 * n + (s.a[1] + s.b[1]) / 2 * c) / .004), key = s.ly + '|' + k + '|' + off;
    const p = s.a[0] * c + s.a[1] * n, q = s.b[0] * c + s.b[1] * n; let A = G.get(key); if (!A) G.set(key, A = []); A.push([Math.min(p, q), Math.max(p, q), i]); });
  for (const A of G.values()) { if (A.length < 7) continue; A.sort((p, q) => p[0] - q[0]); let run = [];
    const flush = () => { if (run.length >= 7) { const len = run.map(r => r[1] - r[0]), big = len.slice().sort((a, b) => b - a)[Math.floor(len.length * .2)], isL = len.map(l => l >= big * .6), sh = len.filter((l, i) => !isL[i]);
        if (sh.length && Math.max(...sh) <= big * .4) { const cnt = []; let n = 0, st = false; isL.forEach(v => { if (v) { if (st) cnt.push(n); st = true; n = 0; } else n++; }); const m = cnt.length ? cnt.slice().sort((a, b) => a - b)[cnt.length >> 1] : 0;
          if (cnt.length >= 3 && (m === 1 || m === 2) && cnt.filter(v => v === m).length >= cnt.length * .8) run.forEach(r => out.add(r[2])); } } run = []; };
    for (const r of A) { const g = run.length ? r[0] - run[run.length - 1][1] : 0; if (run.length && (g < .2 * mm || g > 4 * mm)) flush(); run.push(r); } flush(); }
  return out;
}
