/* 案件の小さい図（最初の画面・案件の一覧）。図面がある案件は図面の線から、無い案件は部屋の寸法から、キャンバスに描く。
 * 見せるための絵だけ。数量の計算には使わない */
const num = v => { const n = parseFloat(v); return isFinite(n) ? n : 0; };

/* 図の範囲：遠くにぽつんとある線で図が点のように小さくならないように、線の端の 1%〜99% を芯にする */
export function picBox(plan) {
  const S = plan.segs || [], ax = [], ay = [], step = Math.max(1, Math.floor(S.length / 6000));
  for (let i = 0; i < S.length; i += step) { ax.push(S[i][0], S[i][2]); ay.push(S[i][1], S[i][3]); }
  (plan.faces || []).forEach(f => f.poly.forEach(q => { ax.push(q[0]); ay.push(q[1]); }));
  if (!ax.length) return null;
  const core = a => { a.sort((p, q) => p - q); const k = Math.floor(a.length * 0.01), lo = a[k], hi = a[a.length - 1 - k], m = (hi - lo) * 0.08; return [Math.max(a[0], lo - m), Math.min(a[a.length - 1], hi + m)]; };
  const [x0, x1] = core(ax), [y0, y1] = core(ay);
  return x1 > x0 && y1 > y0 ? [x0, y0, x1, y1] : null;
}

const inside = (x, y, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > y) !== (P[j][1] > y) && x < (P[j][0] - P[i][0]) * (y - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c; };

/* 壁：7〜21cm 離れた平行な2本線で、間が部屋の中でない所。[x, y, 幅, 高さ]（m・y は上向き） */
export function wallBars(segs, faces) {
  const H = [], V = [], out = [];
  for (const s of segs) {
    if (Math.abs(s[1] - s[3]) < 0.004 && Math.abs(s[0] - s[2]) > 0.1) H.push([s[1], Math.min(s[0], s[2]), Math.max(s[0], s[2])]);
    else if (Math.abs(s[0] - s[2]) < 0.004 && Math.abs(s[1] - s[3]) > 0.1) V.push([s[0], Math.min(s[1], s[3]), Math.max(s[1], s[3])]);
  }
  if (H.length + V.length > 6000) return out;            // 線の多い図面は、線だけで描く（重くしない）
  const bx = faces.map(f => { const a = f.poly.map(q => q[0]), b = f.poly.map(q => q[1]); return [Math.min(...a), Math.min(...b), Math.max(...a), Math.max(...b), f.poly]; });
  const inRoom = (x, y) => bx.some(b => x > b[0] && x < b[2] && y > b[1] && y < b[3] && inside(x, y, b[4]));
  const go = (L, h) => { L.sort((a, b) => a[0] - b[0]);
    for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length && L[j][0] - L[i][0] <= 0.21; j++) {
      const d = L[j][0] - L[i][0]; if (d < 0.07) continue;
      const p = Math.max(L[i][1], L[j][1]), q = Math.min(L[i][2], L[j][2]); if (q - p < 0.12) continue;
      const m = (L[i][0] + L[j][0]) / 2, t = (p + q) / 2; if (inRoom(h ? t : m, h ? m : t)) continue;
      out.push(h ? [p, L[i][0], q - p, d] : [L[i][0], p, d, q - p]);
    } };
  go(H, true); go(V, false);
  return out;
}

/* 寸法だけの案件：部屋を同じ縮尺の四角で横に並べる。広さだけの部屋（L字など）は同じ広さの四角を点線で */
export function roomBoxes(rooms, max = 6, gapMin = 0) {
  const L = [];
  for (const r of rooms || []) {
    let w = num(r.w), d = num(r.d), est = false;
    if (r.shape === 'free' || !(w > 0 && d > 0)) { const a = num(r.area); if (!(a > 0)) continue; w = Math.sqrt(a * 1.5); d = a / w; est = true; }
    if (w > 60 || d > 60) continue;                      // mm で入れてしまった寸法
    L.push({ w, d, est, name: r.name || '' }); if (L.length >= max) break;
  }
  if (!L.length) return null;
  const top = Math.max(...L.map(r => r.d)), gap0 = Math.max(0.5, top * 0.12), gap = Math.max(gap0, gapMin), row = Math.max(gap0 * 2, gapMin), lim = Math.max(top * 2.3, Math.max(...L.map(r => r.w)));
  let x = 0, y = 0, rowH = 0, W = 0;
  L.forEach(r => { if (x > 0 && x + r.w > lim) { y += rowH + row; x = 0; rowH = 0; } r.x = x; r.y = y; x += r.w + gap; rowH = Math.max(rowH, r.d); W = Math.max(W, r.x + r.w); });
  return { list: L, w: W, h: y + rowH };
}

const css = (el, k) => getComputedStyle(el).getPropertyValue(k).trim();
const memo = new WeakMap();                              // 図面ごとに1回だけ調べる
function prep(d) {
  let m = memo.get(d.plan);
  if (!m) { const box = picBox(d.plan); m = { box, walls: box ? wallBars(d.plan.segs || [], d.plan.faces || []) : [] }; memo.set(d.plan, m); }
  return m;
}

/* 案件の図を描く。big＝最初の画面の大きい図（寸法・部屋の名前も付ける）。描けたら true */
export function drawPic(cv, p, big) {
  const f = '"Hiragino Sans","Noto Sans JP",sans-serif';
  const d = p.drawing, plan = d && d.plan && ((d.plan.segs || []).length || (d.plan.faces || []).length) ? d.plan : null;
  const m = plan ? prep(d) : null, rb0 = m && m.box ? null : roomBoxes(p.rooms);
  if (!(m && m.box) && !rb0) return false;
  const W = cv.clientWidth, pad = big ? 22 : 3;
  /* 大きい図は部屋の左と上に寸法を書くので、隣の部屋と 34px は空ける（寸法の字が隣の部屋に重ならないように） */
  let rb = rb0;
  const size = (bw, bh) => big ? Math.round(Math.min(W * (window.innerWidth > 900 ? 0.72 : 1), Math.max(W * 0.46, (W - pad * 2) * bh / bw + pad * 2 + (rb ? 26 : 0)))) : cv.clientHeight;
  const padT = pad + (rb && big ? 18 : 0), padX = pad + (rb && big ? 16 : 0), scale = (bw, bh) => Math.min((W - padX * 2) / bw, (size(bw, bh) - padT - pad) / bh);
  if (rb && big) for (let i = 0; i < 12; i++) rb = roomBoxes(p.rooms, 6, 34 / scale(rb.w, rb.h));
  const bw = rb ? rb.w : m.box[2] - m.box[0], bh = rb ? rb.h : m.box[3] - m.box[1], H = size(bw, bh);
  if (big) cv.style.height = H + 'px';
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
  const g = cv.getContext('2d'), ink = css(cv, '--text'), mid = css(cv, '--muted'), tint = css(cv, '--room');
  g.scale(dpr, dpr); g.lineCap = 'round';
  const s = scale(bw, bh), ox = (W - bw * s) / 2, oy = padT + (H - padT - pad - bh * s) / 2;
  if (rb) {
    g.textAlign = 'center'; g.textBaseline = 'middle';
    rb.list.forEach(r => {
      const x = ox + r.x * s, y = oy + r.y * s, w = r.w * s, h = r.d * s;
      g.fillStyle = tint; g.fillRect(x, y, w, h);
      g.strokeStyle = ink; g.lineWidth = big ? 4 : 2; g.setLineDash(r.est ? [6, 5] : []); g.lineCap = 'butt'; g.strokeRect(x, y, w, h); g.setLineDash([]);
      if (!big) return;
      const fit = (t, max) => { let q = t; while (q.length > 1 && g.measureText(q).width > max) q = q.slice(0, -1); return q === t ? t : q.length > 2 ? q.slice(0, -1) + '…' : ''; };   // 1文字も入らない時は書かない
      g.fillStyle = ink; /* 狭い部屋は、字を少し小さくしてから省く（前は「廊下」「WC」も消えていた） */
      for (const z of [13, 12, 11, 10]) { g.font = `600 ${z}px ${f}`; if (g.measureText(r.name).width <= w - 6) break; }
      g.fillText(fit(r.name, w - 6), x + w / 2, y + h / 2 - (h > 48 ? 9 : 0));
      if (h > 48) { g.font = `13px ${f}`; g.fillText((r.w * r.d).toFixed(1) + '㎡', x + w / 2, y + h / 2 + 10); }
      if (r.est) return;
      g.strokeStyle = g.fillStyle = mid; g.lineWidth = 1; g.font = `12px ${f}`;
      const tw = Math.round(r.w * 1000).toLocaleString('ja-JP'), td = Math.round(r.d * 1000).toLocaleString('ja-JP');
      g.beginPath(); g.moveTo(x, y - 10); g.lineTo(x + w, y - 10); g.moveTo(x - 10, y); g.lineTo(x - 10, y + h); g.stroke();
      [[x, y - 10], [x + w, y - 10], [x - 10, y], [x - 10, y + h]].forEach(q => { g.beginPath(); g.arc(q[0], q[1], 2, 0, 7); g.fill(); });
      /* 部屋の辺より長い字は出さない（隣の寸法と重なるため） */
      if (g.measureText(tw).width <= w + 8) g.fillText(tw, x + w / 2, y - 20);
      if (g.measureText(td).width > h + 8) return;
      g.save(); g.translate(x - 20, y + h / 2); g.rotate(-Math.PI / 2); g.fillText(td, 0, 0); g.restore();
    });
    return true;
  }
  const [x0, , , y1] = m.box, X = x => ox + (x - x0) * s, Y = y => oy + (y1 - y) * s;
  g.save(); g.beginPath(); g.rect(0, 0, W, H); g.clip();
  /* 部屋にした区画（まだ1つも無い時は、見つけた区画）を淡く塗る */
  const used = new Set((p.rooms || []).flatMap(r => r.faces || [])), F = (plan.faces || []).filter(f => !used.size || used.has(f.i));
  const mk = (d.analysis && d.analysis.marks) || {};     // 図枠・表題欄など、部屋でないと分かっている区画は塗らない
  g.fillStyle = tint;
  F.forEach(f => { if (!used.size && mk[f.i]) return; g.beginPath(); f.poly.forEach((q, i) => (i ? g.lineTo(X(q[0]), Y(q[1])) : g.moveTo(X(q[0]), Y(q[1])))); g.closePath(); g.fill(); });
  /* 線：長い線は濃く、短い線（家具・器具・文字の飾り）は細く淡く */
  const long = new Path2D(), short = new Path2D(), cut = big ? 0.9 : 1.2, min = 0.6 / s;
  for (const q of plan.segs || []) { const l = Math.hypot(q[2] - q[0], q[3] - q[1]); if (l < min) continue; const P = l >= cut ? long : short; P.moveTo(X(q[0]), Y(q[1])); P.lineTo(X(q[2]), Y(q[3])); }
  const many = (plan.segs || []).length > 12000;
  g.strokeStyle = mid; g.globalAlpha = many ? 0.45 : 0.9; g.lineWidth = big ? 0.7 : 0.4; g.stroke(short); g.globalAlpha = 1;
  if (d.fixG && big) { g.save(); g.translate(X(0), Y(0)); g.scale(s / 1000, s / 1000); g.lineWidth = 0.6 * 1000 / s; g.globalAlpha = many ? 0.6 : 0.9; try { g.stroke(new Path2D(d.fixG)); } catch (e) { /* 器具の絵が読めない時は線だけ */ } g.restore(); }
  g.strokeStyle = ink; g.lineWidth = many ? (big ? 0.6 : 0.35) : big ? 1 : 0.6; g.stroke(long);
  g.fillStyle = ink; m.walls.forEach(w => { g.fillRect(X(w[0]) - 0.3, Y(w[1] + w[3]) - 0.3, w[2] * s + 0.6, w[3] * s + 0.6); });
  g.restore();
  return true;
}

/* 見えている図だけ、順に描く（一覧に案件が多くても画面を止めない） */
export function paintPics(root, find) {
  const cvs = [...root.querySelectorAll('canvas[data-pic]')];
  let i = 0;
  const next = () => { const cv = cvs[i++]; if (!cv) return; if (cv.isConnected) { const p = find(cv.dataset.pic); if (p) { try { if (!drawPic(cv, p, cv.hasAttribute('data-big'))) cv.classList.add('none'); } catch (e) { console.warn('図を描けませんでした', e); cv.classList.add('none'); } } } (window.requestIdleCallback || setTimeout)(next); };
  next();
}
