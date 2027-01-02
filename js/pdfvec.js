/* CAD から出した PDF の図面を、中の線と文字のまま読む（かつ「おすすめの順番で進めて」・2026-12-07）。
 * PDF.js で1ページの線（描いた線・塗った形のふち）と文字（中身・位置・大きさ・向き）を取り出し、
 * 縮尺（1/100 など）で実寸の mm に直して DXF の文字にする。あとは DXF と同じ読み取りに渡す（区画・器具・開口は今の決まりのまま）。
 * スキャンした PDF（中身が写真）は線が無いので、今まで通り下に敷いてなぞる。 */

import { shapeOf, both, visibleLines } from './pdfsee.js';
import { shapesOf } from './pdfshape.js';
import { roles, gridLines, dimLegs, chainRuns } from './pdfrole.js';
import { dimSegs } from './dimline.js';
import { dimNet } from './outband.js';
import { penStats, texturePens, tileFills, floating } from './pdfpen.js';

const PT_MM = 25.4 / 72;                     // PDF の1ポイント＝用紙の mm
const SCALES = [10, 20, 30, 50, 60, 80, 100, 150, 200, 250, 300, 400, 500, 600, 1000];   // 1/80 はインテリアの展開図キープランなどで使う（2026-12-22）

/* Safari（iPhone・iPad）は、流れてくるデータを for await で順に読む機能を持っていないので、PDF.js が文字を取り出す所で止まる。無い時だけ足す（PDF.js のファイルは変えない） */
export function streamLoop(R = globalThis.ReadableStream) {
  if (!R || R.prototype[Symbol.asyncIterator]) return;
  Object.defineProperty(R.prototype, Symbol.asyncIterator, { configurable: true, writable: true, value: async function* () {
    const r = this.getReader(); let end = false;
    try { for (;;) { const { done, value } = await r.read(); if (done) { end = true; return; } yield value; } }
    finally { if (!end) await r.cancel().catch(() => {}); r.releaseLock(); }
  } });
}

export async function pdfLib() {
  streamLoop();
  const base = new URL('../vendor/pdfjs/', import.meta.url).href;
  const lib = window.pdfjsLib || (window.pdfjsLib = await import(base + 'pdf.min.mjs'));
  lib.GlobalWorkerOptions.workerSrc = base + 'pdf.worker.min.mjs';
  return { lib, base };
}

const mul = (m, n) => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
const app = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];

/* 3次曲線が円の一部か（両端と真ん中を通る円に、1/4・3/4 の点も乗るか）。乗れば {x,y,r,a0,sw}（sw は反時計回りの角度） */
function bezArc(P) {
  const B = t => { const u = 1 - t; return [u * u * u * P[0][0] + 3 * u * u * t * P[1][0] + 3 * u * t * t * P[2][0] + t * t * t * P[3][0], u * u * u * P[0][1] + 3 * u * u * t * P[1][1] + 3 * u * t * t * P[2][1] + t * t * t * P[3][1]]; };
  const a = P[0], b = B(.5), c = P[3];
  const d = 2 * (a[0] * (b[1] - c[1]) + b[0] * (c[1] - a[1]) + c[0] * (a[1] - b[1]));
  if (Math.abs(d) < 1e-9) return null;
  const s = v => v[0] * v[0] + v[1] * v[1];
  const x = (s(a) * (b[1] - c[1]) + s(b) * (c[1] - a[1]) + s(c) * (a[1] - b[1])) / d, y = (s(a) * (c[0] - b[0]) + s(b) * (a[0] - c[0]) + s(c) * (b[0] - a[0])) / d;
  const r = Math.hypot(a[0] - x, a[1] - y);
  if (!(r > 0) || [.25, .75].some(t => { const q = B(t); return Math.abs(Math.hypot(q[0] - x, q[1] - y) - r) > Math.max(r * .01, 1e-3); })) return null;
  const ang = q => Math.atan2(q[1] - y, q[0] - x);
  let a0 = ang(a), am = ang(b), a1 = ang(c);
  const norm = v => ((v % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  let sw = norm(a1 - a0); const mid = norm(am - a0);
  if (mid > sw) { sw = sw - 2 * Math.PI; }                     // 時計回り
  if (Math.abs(sw) > 1.9) return null;                          // 1つの3次曲線で円の 1/4 程度まで
  return { x, y, r, a0, sw };
}

/* 道の命令（PDF.js の DrawOPS：0 移る・1 線・2 3次曲線・3 2次曲線・4 閉じる）を線分と円弧にする。
 * 円の一部の曲線は円弧のまま（ドアの開き・便器・丸の見分けに使う）、ほかの曲線は8つに折る */
function pathSegs(data, m, out, arcs, paths = []) {   // paths：ひと続きの道ごとの、線と円弧の数（道の番号＝並びの番号）
  let cx = 0, cy = 0, sx = 0, sy = 0, i = 0, run = null, pid = -1;
  const nx = () => { if (pid < 0) { pid = paths.length; paths.push(0); } return paths[pid]++; };
  const end = () => { if (run) { arcs.push(run); run = null; } };
  const add = (x, y) => { const a = app(m, cx, cy), b = app(m, x, y); if (a[0] !== b[0] || a[1] !== b[1]) { const k = nx(); out.push([a[0], a[1], b[0], b[1], pid, k]); } cx = x; cy = y; };
  while (i < data.length) {
    const op = data[i++];
    if (op === 0) { end(); pid = -1; cx = sx = data[i++]; cy = sy = data[i++]; }
    else if (op === 1) { end(); add(data[i++], data[i++]); }
    else if (op === 2 || op === 3) {
      const p = op === 2 ? [data[i++], data[i++], data[i++], data[i++], data[i++], data[i++]] : [data[i++], data[i++], data[i++], data[i++]];
      const x0 = cx, y0 = cy;
      const P = op === 2 ? [[x0, y0], [p[0], p[1]], [p[2], p[3]], [p[4], p[5]]] : [[x0, y0], [x0 + 2 / 3 * (p[0] - x0), y0 + 2 / 3 * (p[1] - y0)], [p[2] + 2 / 3 * (p[0] - p[2]), p[3] + 2 / 3 * (p[1] - p[3])], [p[2], p[3]]];
      const arc = bezArc(P.map(q => app(m, q[0], q[1])));
      if (arc) {
        const tol = Math.max(arc.r * .01, 1e-3);
        if (run && Math.hypot(run.x - arc.x, run.y - arc.y) < tol && Math.abs(run.r - arc.r) < tol && Math.sign(run.sw) === Math.sign(arc.sw)
          && Math.abs(Math.atan2(Math.sin(run.a0 + run.sw - arc.a0), Math.cos(run.a0 + run.sw - arc.a0))) < .02) run.sw += arc.sw;
        else { end(); const k = nx(); run = { ...arc, pid, k }; }
        cx = P[3][0]; cy = P[3][1];
      } else {
        end();
        for (let k = 1; k <= 8; k++) {
          const t = k / 8, u = 1 - t;
          add(u * u * u * P[0][0] + 3 * u * u * t * P[1][0] + 3 * u * t * t * P[2][0] + t * t * t * P[3][0], u * u * u * P[0][1] + 3 * u * u * t * P[1][1] + 3 * u * t * t * P[2][1] + t * t * t * P[3][1]);
        }
      }
    } else if (op === 4) { end(); add(sx, sy); }
    else break;                                 // 知らない命令はそこで止める
  }
  end();
}

/* 線分を紙（0〜w・0〜h）の中に切る（Liang–Barsky）。全部外なら null */
export function clipSeg(x0, y0, x1, y1, w, h) {
  let t0 = 0, t1 = 1; const dx = x1 - x0, dy = y1 - y0;
  for (const [p, q] of [[-dx, x0], [dx, w - x0], [-dy, y0], [dy, h - y0]]) {
    if (p === 0) { if (q < 0) return null; continue; }
    const r = q / p; if (p < 0) { if (r > t1) return null; if (r > t0) t0 = r; } else { if (r < t0) return null; if (r < t1) t1 = r; }
  }
  if (t0 === 0 && t1 === 1) return [x0, y0, x1, y1];
  return [x0 + dx * t0, y0 + dy * t0, x0 + dx * t1, y0 + dy * t1];
}

/* 点線の種類：無し false・破線 true・一点鎖線や二点鎖線（長い・短いが混ざる4つ以上のくり返し）2 */
const dashOf = a => { const L = a ? [...a].map(Number) : []; if (!L.length || !L.some(x => x > 0)) return false; const on = L.filter((x, i) => i % 2 === 0); return L.length >= 4 && Math.max(...on) > 2 * Math.min(...on) ? 2 : true; };

/* 塗った形のふちを、ひと続きの輪ごとの点の並びに分ける（1つの道に四角がいくつも入っている PDF がある）。点が多い形（字・絵）は使わない */
function loopsOf(ed) { const L = []; let cur = null; for (const q of ed) { const e = cur && cur[cur.length - 1]; if (!e || Math.hypot(e[2] - q[0], e[3] - q[1]) > 1e-6) L.push(cur = []); cur.push(q); } return L.filter(l => l.length >= 3 && l.length <= 40).map(l => l.map(q => [q[0], q[1]])); }
const boxOf = P => [Math.min(...P.map(q => q[0])), Math.min(...P.map(q => q[1])), Math.max(...P.map(q => q[0])), Math.max(...P.map(q => q[1]))];
/* 半透明の塗りは、白い紙に重ねた色で見る */
const onPaper = (h, a) => (a >= .995 ? h.toLowerCase() : '#' + [1, 3, 5].map(i => Math.round(255 - a * (255 - parseInt(h.slice(i, i + 2), 16))).toString(16).padStart(2, '0')).join(''));

/* 1ページをそのまま絵にする（画面に元の図面を出すため。読み取りには使わない）。
 * 線の読み取り（pdfVectors）と同じ用紙のポイントで重なるように、ページの回転が無く、原点が 0 の時だけ作る（それ以外は null）。
 * 長い辺 3200px まで（iPhone の絵の大きさの上限より十分小さい） */
export async function pdfPageImage(file, page = 1) {
  const { lib, base } = await pdfLib();
  const doc = await lib.getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false, cMapUrl: base + 'cmaps/', cMapPacked: true }).promise;
  const pg = await doc.getPage(Math.min(Math.max(1, page), doc.numPages));
  if ((pg.rotate || 0) % 360 || (pg.view && (pg.view[0] || pg.view[1]))) return null;
  const v1 = pg.getViewport({ scale: 1 }), sc = Math.min(4, 3200 / Math.max(v1.width, v1.height)), vp = pg.getViewport({ scale: sc });
  const cv = document.createElement('canvas'); cv.width = Math.round(vp.width); cv.height = Math.round(vp.height);
  const cx = cv.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, cv.width, cv.height);
  await pg.render({ canvasContext: cx, viewport: vp }).promise;
  const src = cv.toDataURL('image/jpeg', 0.72); cv.width = cv.height = 0;
  return { src, w: Math.round(vp.width), h: Math.round(vp.height), pw: v1.width, ph: v1.height };
}

/* 1ページの線と文字（用紙のポイント・y は上向き） */
export async function pdfVectors(file, page = 1, opt = {}) {
  const { lib, base } = await pdfLib();
  const doc = await lib.getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false, cMapUrl: base + 'cmaps/', cMapPacked: true }).promise;
  const pg = await doc.getPage(Math.min(Math.max(1, page), doc.numPages));
  const ol = await pg.getOperatorList(), vp = pg.getViewport({ scale: 1 }), pageA = vp.width * vp.height;
  const O = lib.OPS, segs = [], arcs = [], st = [], paths = [], boxes = [], dots = [], fills = [];
  /* 紙で見えている線だけを読む（js/pdfsee.js）：切り抜きの外・後から塗られて隠れた所・非表示の層・紙と同じ白の線は、線として出さない */
  const tc = await pg.getTextContent();
  /* 文字の下に敷いた白い四角（文字を読みやすくするための物）は、下の壁の線を隠さない。壁はその下も続いているので */
  const tp = tc.items.filter(it => it.str && it.str.trim()).map(it => ({ x: it.transform[4], y: it.transform[5], h: Math.hypot(it.transform[2], it.transform[3]) || it.height || 0 }));
  const underText = P => { const w = P.b[2] - P.b[0], h = P.b[3] - P.b[1], z = Math.min(w, h); return tp.some(t => t.h > 0 && z >= t.h * .7 && z <= t.h * 2.5 && t.x >= P.b[0] - t.h && t.x <= P.b[2] + t.h * .2 && t.y >= P.b[1] - t.h * .3 && t.y <= P.b[3] + t.h * .3); };
  /* 寸法線の端の黒い点（紙で 2.6mm までの丸）は、壁の線の上に乗っているだけなので、下の線を切らない */
  const dotted = P => { const x = P.b[2] - P.b[0], y = P.b[3] - P.b[1]; return !P.rect && x < 2.6 / PT_MM && Math.abs(x - y) < x * .06 && P.ed.length >= 8; };
  const V = visibleLines(), oc = []; let hid = 0, pend = null, occ = null; try { occ = await doc.getOptionalContentConfig(); } catch (e) { occ = null; }
  let m = [1, 0, 0, 1, 0, 0], g = { hx: '#000000', sa: 1, dash: false, lw: 1, white: false, fill: '#000000', pat: false, fa: 1, bm: false, clip: [] }, dark = !!opt.white, inkW = 0, inkB = 0;
  const hex = a => { if (typeof a[0] === 'string' && /^#[0-9a-f]{6}$/i.test(a[0])) return a[0]; const v = [a[0], a[1], a[2]].map(x => +x || 0), k = v.some(x => x > 1) ? 1 : 255; return '#' + v.map(x => Math.max(0, Math.min(255, Math.round(x * k))).toString(16).padStart(2, '0')).join(''); };
  const light = h => Math.min(parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)) >= 251, deep = h => Math.max(parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)) < 90;
  const FILLS = new Set([O.fill, O.eoFill, O.fillStroke, O.eoFillStroke, O.closeFillStroke, O.closeEOFillStroke]), EO = new Set([O.eoFill, O.eoFillStroke, O.closeEOFillStroke]);
  /* 半透明の線は、白い紙に重ねた見た目の色で見る。木の色・石の色のような、薄くて色味の弱い線も「薄い」に入れる（床の柄） */
  const seen9 = (h, al = 1) => { const c = [1, 3, 5].map(i => 1 - al + al * parseInt(h.slice(i, i + 2), 16) / 255), l = .3 * c[0] + .59 * c[1] + .11 * c[2]; return { c, l, tint: Math.max(...c) - Math.min(...c) }; };
  const penC = (h, al) => { const q = seen9(h, al); return q.l > .62 && q.tint >= .15 && q.tint < .4 ? 9 : rgb(...q.c); };
  const rgb = (r, gg, b) => { const c = [r, gg, b].map(v => (v > 1 ? v / 255 : v)); const mx = Math.max(...c), mn = Math.min(...c);
    if (mx - mn < .15) return mx > .7 ? 9 : mx > .45 ? 8 : 7;   // 9＝薄い灰色（床の模様など。黒い壁の線と分ける・2026-12-27）
    const h = c.indexOf(mx); return h === 0 ? 1 : h === 1 ? 3 : 5; };
  for (let k = 0; k < ol.fnArray.length; k++) {
    const fn = ol.fnArray[k], a = ol.argsArray[k];
    if (fn === O.save) st.push([m, g]);
    else if (fn === O.restore) { const s = st.pop(); if (s) [m, g] = s; }
    else if (fn === O.transform) m = mul(m, a);
    else if (fn === O.paintFormXObjectBegin) { st.push([m, g]); if (a && a[0]) m = mul(m, a[0]); }
    else if (fn === O.paintFormXObjectEnd) { const s = st.pop(); if (s) [m, g] = s; }
    else if (fn === O.setStrokeRGBColor) {               // 新しい PDF.js は "#rrggbb" の1つ、古い物は数3つ
      const h = hex(a); g = { ...g, hx: h, white: light(h) };
    }
    else if (fn === O.setFillRGBColor) g = { ...g, fill: hex(a), pat: false };
    else if (fn === O.setFillColorN) g = { ...g, pat: true };                                  // 模様の塗りは下が透ける事があるので、隠すのに使わない
    else if (fn === O.setGState) (a && a[0] || []).forEach(q => { if (q[0] === 'ca') g = { ...g, fa: +q[1] }; else if (q[0] === 'CA') g = { ...g, sa: +q[1] }; else if (q[0] === 'LW') g = { ...g, lw: +q[1] }; else if (q[0] === 'D') g = { ...g, dash: dashOf(q[1] && q[1][0]) }; else if (q[0] === 'BM') g = { ...g, bm: !!q[1] && q[1] !== 'source-over' && q[1] !== 'Normal' }; });
    else if (fn === O.clip) pend = 'nz';
    else if (fn === O.eoClip) pend = 'eo';
    else if (fn === O.beginMarkedContentProps) { let off = false; if (a && a[0] === 'OC' && occ) { try { off = !occ.isVisible(a[1]); } catch (e) { off = false; } } oc.push(off); if (off) hid++; }
    else if (fn === O.beginMarkedContent) oc.push(false);
    else if (fn === O.endMarkedContent) { if (oc.pop()) hid--; }
    else if (fn === O.setLineWidth) g = { ...g, lw: a[0] };
    else if (fn === O.setDash) g = { ...g, dash: dashOf(a && a[0]) };
    else if (fn === O.constructPath) {
      const draw = a[0], data = Array.isArray(a[1]) ? a[1][0] : a[1];
      const cl = pend; pend = null; const was = g.clip;
      if (cl && data) { const P = shapeOf(data, m, cl === 'eo'); if (P) g = { ...g, clip: [...g.clip, P] }; }   // この後に描く物は、この形の中だけ見える
      if (!data || draw === O.endPath || hid) continue;           // 描かない道（切り抜き）・非表示の層は線にしない
      const filled = draw === O.fill || draw === O.eoFill;           // 塗るだけ
      const out = [], ar = []; pathSegs(data, m, out, ar, paths);
      if (filled && out.length) {                                  // 紙いっぱいの塗り（背景）は使わない
        let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; out.forEach(q => { x0 = Math.min(x0, q[0], q[2]); x1 = Math.max(x1, q[0], q[2]); y0 = Math.min(y0, q[1], q[3]); y1 = Math.max(y1, q[1], q[3]); });
        if ((x1 - x0) * (y1 - y0) > pageA * .25) { if ((x1 - x0) * (y1 - y0) > pageA * .8 && !g.pat && g.fa > .5 && deep(g.fill)) dark = true; continue; }   // 黒い紙の図面は、白い線も見える
      }
      if (FILLS.has(draw) && !g.pat && g.fa > .9 && !g.bm) { const P = shapeOf(data, m, EO.has(draw)); if (P && !(light(g.fill) && underText(P)) && !dotted(P)) V.cover(both(P, was)); }   // 不透明な塗りは、先に描いた線を隠す
      if (!filled) { let n = 0; out.forEach(q => { n += Math.hypot(q[2] - q[0], q[3] - q[1]); }); if (g.white) inkW += n; else inkB += n; }
      if (!dark && (filled ? !g.pat && light(g.fill) : g.white)) continue;   // 白い紙の上の白（下を隠すためだけの形）
      /* 線の種類＝色・線の太さ（用紙で 0.1mm ごと）・点線。PDF にはレイヤーが無いので、これで線のまとまりを分ける */
      const wm = Math.max(g.lw * Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2])), 0) * PT_MM, w = wm < .09 ? 0 : Math.max(1, Math.round(wm * 10));   // 0.09mm 未満は W0（ごく細い線）
      const ly = filled ? (!g.pat && seen9(g.fill, g.fa).l > .75 ? 'PDF_FILL9' : 'PDF_FILL') : `PDF_C${penC(g.hx, g.sa)}_W${w}${g.dash ? '_DASH' : ''}`;
      if (FILLS.has(draw) && !g.pat && fills.length < 20000) { const P = shapeOf(data, m, false), c = P && onPaper(g.fill, g.fa); if (c && !light(c)) loopsOf(P.ed).forEach(L => { const b = boxOf(L); fills.push({ c, b, v: was.reduce((v, q) => [Math.max(v[0], q.b[0]), Math.max(v[1], q.b[1]), Math.min(v[2], q.b[2]), Math.min(v[3], q.b[3])], [Math.max(0, b[0]), Math.max(0, b[1]), Math.min(vp.width, b[2]), Math.min(vp.height, b[3])]), pts: L }); }); }   // 凡例の色の見本を探すため（js/legend.js）
      if (filled && !g.pat) { const P = shapeOf(data, m, false); if (P && P.rect) boxes.push({ b: P.b, c: g.fill }); else if (P) { const x = P.b[2] - P.b[0], y = P.b[3] - P.b[1]; if (x > .5 && x < 2.6 / PT_MM && Math.abs(x - y) < x * .06 && (ar.length || P.ed.length >= 8)) dots.push({ x: (P.b[0] + P.b[2]) / 2, y: (P.b[1] + P.b[3]) / 2, r: x / 2 }); } }
      V.add(out, ar, ly, g.dash, was);
    }
  }
  /* 黒い画面の色のまま出した PDF：壁が白い線で、紙では見えなくても図面の中身。白い線が全体の2割を超える時は、白も読む */
  if (!dark && inkW > (inkW + inkB) * .2) return pdfVectors(file, page, { white: true });
  for (const s of V.segs()) segs.push(s); for (const c of V.arcs()) arcs.push(c);
  /* 紙の外の線は捨てる（切り抜きで見えない所まで描いてある PDF がある。見えない線で区画ができないように・2026-12-22）。紙の縁をまたぐ線は縁で切る */
  const pw = vp.width, ph = vp.height, inside = [];
  segs.forEach(s => { const c = clipSeg(s[0], s[1], s[2], s[3], pw, ph); if (c) inside.push([...c, s[4], s[5], c[0] === s[0] && c[1] === s[1] && c[2] === s[2] && c[3] === s[3] ? s[6] : null, s[7]]); });
  segs.length = 0; for (const s of inside) segs.push(s);
  for (let k = arcs.length - 1; k >= 0; k--) { const c = arcs[k]; if (c.x + c.r < 0 || c.x - c.r > pw || c.y + c.r < 0 || c.y - c.r > ph) arcs.splice(k, 1); }
  const texts = tc.items.filter(it => it.str && it.str.trim()).map(it => { const t = it.transform; return { t: it.str.trim(), x: t[4], y: t[5], h: Math.hypot(t[2], t[3]) || it.height || 0, ang: Math.atan2(t[1], t[0]) * 180 / Math.PI }; });
  return { segs, arcs, boxes, dots, fills, texts: texts.filter(t => t.x >= 0 && t.x <= pw && t.y >= 0 && t.y <= ph), paths, pages: doc.numPages, paper: [vp.width * PT_MM, vp.height * PT_MM] };
}

/* 図面の中の「1/100」「S=1:50」などから縮尺を決める（いちばん多い物。無ければ null） */
export function pdfScale(texts) {
  const n = {};
  texts.forEach(({ t }) => { const s = t.normalize('NFKC'); const re = /(?:^|[^\d./:])1\s*[/:]\s*(\d{2,4})(?![\d./:])/g; let r;   // 日付（2026/1/20）の中の 1/20 は数えない
    while ((r = re.exec(s))) { const v = +r[1]; if (SCALES.includes(v)) n[v] = (n[v] || 0) + 1; } });
  const k = Object.keys(n).sort((a, b) => n[b] - n[a] || Math.abs(a - 100) - Math.abs(b - 100))[0];   // 同じ数なら 1/100 に近い方
  return k ? +k : null;
}

/* 縮尺の文字が無い時に、寸法の数字と寸法線の長さから縮尺を見る（2026-12-22。縮尺の欄が空いた図面があった）。
 * 3〜5桁の数字（mm）の文字ごとに、文字のすぐそば（文字の高さの 2.5 倍以内）にあって文字と同じ向きの線のうち、
 * 文字の真ん中に一番近い線の長さで「数字÷紙の上の長さ」を出し、決まった縮尺に 3% 以内で合う物を数える。
 * 8 個以上あって、縮尺に合った物の6割以上が同じ縮尺の時だけ使う（人が最後に確かめる）。返す物：{ N, votes, of } か null */
export function dimScale(v, written) {
  const T = (v.texts || []).map(t => ({ ...t, n: +String(t.t).normalize('NFKC').replace(/,/g, '') })).filter(t => /^\d{3,5}$/.test(String(t.t).normalize('NFKC').replace(/,/g, '')) && t.h > 0);
  if (T.length < (written ? 5 : 8)) return null;
  const S = v.segs.filter(s => s[4] !== 'PDF_FILL').map(s => { const L = Math.hypot(s[2] - s[0], s[3] - s[1]); return { s, L, mx: (s[0] + s[2]) / 2, my: (s[1] + s[3]) / 2, a: Math.atan2(s[3] - s[1], s[2] - s[0]) }; }).filter(o => o.L > 0);
  const G = new Map(), C = 20, key = (x, y) => Math.floor(x / C) * 100003 + Math.floor(y / C);
  S.forEach(o => { const k = key(o.mx, o.my); if (!G.has(k)) G.set(k, []); G.get(k).push(o); });
  const votes = {}, tight = {}, spot = new Set(); let of = 0;
  T.forEach(t => { const a = t.ang * Math.PI / 180, ux = Math.cos(a), uy = Math.sin(a), w = t.h * 0.55 * String(t.n).length;
    const cx = t.x + ux * w / 2 - uy * t.h / 2, cy = t.y + uy * w / 2 + ux * t.h / 2, R = t.h * 2.5;
    let best = null, bd = Infinity; const fit = new Set(), sp = [t.n, Math.round(cx / 15), Math.round(cy / 15)].join(), first = !spot.has(sp); spot.add(sp);
    for (let gx = Math.floor((cx - R) / C); gx <= Math.floor((cx + R) / C); gx++) for (let gy = Math.floor((cy - R) / C); gy <= Math.floor((cy + R) / C); gy++) (G.get(gx * 100003 + gy) || []).forEach(o => {
      const da = Math.abs(Math.sin(o.a - a)); if (da > 0.05) return;
      const ox = cx - o.s[0], oy = cy - o.s[1], ex = (o.s[2] - o.s[0]) / o.L, ey = (o.s[3] - o.s[1]) / o.L, along = ox * ex + oy * ey, perp = Math.abs(ox * ey - oy * ex);
      if (along < -t.h || along > o.L + t.h || perp > R || o.L < w) return;
      if (first) SCALES.forEach(q => { if (Math.abs(t.n / (o.L * PT_MM) / q - 1) < .005) fit.add(q); });
      if (perp < bd) { bd = perp; best = o; } });
    fit.forEach(q => (tight[q] = tight[q] || []).push(t.n));
    if (!best) return; of++;
    const N = t.n / (best.L * PT_MM), hit = SCALES.find(s => Math.abs(N / s - 1) < 0.03);
    if (hit) votes[hit] = (votes[hit] || 0) + 1; });
  const k = Object.keys(votes).sort((a, b) => votes[b] - votes[a])[0];
  const all = Object.values(votes).reduce((a, b) => a + b, 0);
  if (k && votes[k] >= 8 && votes[k] >= all * 0.6 && votes[k] >= of * 0.25) return { N: +k, votes: votes[k], of };   // 木目などの近くの線に当たって外れる数字もあるので、合った物の中の6割以上
  if (!written) return null;
  /* 図面に縮尺（written）が書いてあって、寸法の数字が少ない図面（キープランなど。書いてある縮尺と紙が合っていない図面があった。2026-12-27）：
   * 0.5% 以内でぴったり合う数字が5か所以上・違う数字が4つ以上あって、ほかの縮尺で合う数字がその3分の1以下の時だけ */
  const O = Object.keys(tight).sort((a, b) => tight[b].length - tight[a].length), w = O[0]; if (!w || tight[w].length < 5 || new Set(tight[w]).size < 4) return null;
  return O[1] && tight[O[1]].length > tight[w].length / 3 ? null : { N: +w, votes: tight[w].length, of: Math.max(of, tight[w].length) };
}

/* 線と文字を、縮尺 1/N の実寸（mm）の DXF の文字にする */
/* 床の柄のペン（js/pdfpen.js）：種類の名前 → 札。pat は、もう床の模様と分かっている線の番号 */
export function texturesOf(v, N, pat = null) { const k = PT_MM * N / 1000; return texturePens(penStats(v.segs.filter((s, i) => !(pat && pat.has(i))).map(s => ({ a: [s[0] * k, s[1] * k], b: [s[2] * k, s[3] * k], ly: s[4] })))); }

export function vectorsToDxf(v, N, skip = null, tex = null) {   // skip＝読み取りに渡さない線の番号（床の模様）、tex＝床の柄のペン（texturesOf）
  const k = PT_MM * N, f = x => (Math.round(x * k * 1000) / 1000).toString(), L = [];
  const p = (c, x) => L.push(String(c), String(x));
  p(0, 'SECTION'); p(2, 'HEADER'); p(9, '$INSUNITS'); p(70, 4); p(0, 'ENDSEC');
  p(0, 'SECTION'); p(2, 'ENTITIES');
  const seen = new Set(), inPoly = new Set(), arcPoly = new Set();
  /* 四角・多角形は1つの形のまま渡す（3.7m まで。壁のような大きい形は今まで通り1本ずつ）。大きい円弧は扉の開きかもしれないので、形に入れない */
  const PL = shapesOf(v, 3700 / k, skip).filter(q => !q.arcs.some(i => v.arcs[i].r * k >= 440)), at = new Map(), dupP = new Set();
  PL.forEach(q => { if (q.segs.length) at.set(Math.min(...q.segs), q); q.segs.forEach(i => inPoly.add(i)); q.arcs.forEach(i => arcPoly.add(i)); });
  /* 線の札（js/pdfrole.js）：照明などの丸の記号と、器具の線を、壁の線と別の名前にする */
  const tagP = new Map(), tagS = new Map(), tagA = new Map(), M = k / 1000, lyr = (ly, t = tex && tex.get(ly)) => (t ? (/^(器具|衛生)/.test(t) ? 'PDF_' + t : ly + '_' + t) : ly);
  const TX = v.texts.map(t => { const w = t.h * M * .5 * String(t.t).normalize('NFKC').length, a = t.ang * Math.PI / 180; return { t: String(t.t).normalize('NFKC').trim(), x: t.x * M, y: t.y * M, h: t.h * M, mx: t.x * M + Math.cos(a) * w / 2 - Math.sin(a) * t.h * M / 2, my: t.y * M + Math.sin(a) * w / 2 + Math.cos(a) * t.h * M / 2 }; });
  /* 寸法線の端の黒い点（紙で 2.6mm までの、同じ大きさの塗りつぶした丸が6つ以上）と、1枚ずつ塗った床のタイル */
  try {
    const mm = N / 1000, D = (v.dots || []).filter(d => v.dots.filter(q => Math.abs(q.r - d.r) < d.r * .05).length >= 6), on = (x, y) => D.some(d => Math.abs(x - d.x) <= d.r * 1.05 && Math.abs(y - d.y) <= d.r * 1.05);
    if (D.length) { v.segs.forEach((s, i) => { if (on(s[0], s[1]) && on(s[2], s[3]) && Math.hypot(s[2] - s[0], s[3] - s[1]) <= D[0].r * 2.2) tagS.set(i, '寸法'); }); v.arcs.forEach((c, i) => { if (D.some(d => Math.hypot(c.x - d.x, c.y - d.y) < d.r * .3 && Math.abs(c.r - d.r) < d.r * .2)) tagA.set(i, '寸法'); }); PL.forEach(q => { if (q.pts.every(a => on(a[0], a[1])) && q.pts.every(a => Math.hypot(a[0] - q.pts[0][0], a[1] - q.pts[0][1]) <= D[0].r * 2.2)) tagP.set(q, '寸法'); }); }
    const TL = tileFills((v.boxes || []).map(o => ({ b: o.b.map(x => x * M), c: o.c })), mm); if (TL.length) { const e = .003, hit = (x, y) => TL.some(b => x >= b[0] - e && x <= b[2] + e && y >= b[1] - e && y <= b[3] + e && Math.min(x - b[0], b[2] - x, y - b[1], b[3] - y) <= e);
      v.segs.forEach((s, i) => { if (/^PDF_FILL/.test(s[4]) && hit(s[0] * M, s[1] * M) && hit(s[2] * M, s[3] * M)) tagS.set(i, 'ハッチ'); }); PL.forEach(q => { if (/^PDF_FILL/.test(q.ly) && q.pts.every(a => hit(a[0] * M, a[1] * M))) tagP.set(q, 'ハッチ'); }); }
  } catch (e) { console.warn('点・タイルを見分けられませんでした', e); }
  /* 通り芯・一点鎖線・寸法線：部屋の区切りではない（線が部屋を横切ると、部屋が割れる） */
  try {
    const mm = N / 1000, S = v.segs.map((s, i) => ({ a: [s[0] * M, s[1] * M], b: [s[2] * M, s[3] * M], ly: s[4], i })), free = i => !inPoly.has(i) && !tagS.has(i) && !(skip && skip.has(i));
    const C = (v.arcs || []).map((c, i) => ({ x: c.x * M, y: c.y * M, r: c.r * M, i, full: Math.abs(c.sw) > 2 * Math.PI - .02 })).filter(c => c.full && !arcPoly.has(c.i));
    const F = S.filter(s => free(s.i)), put = (i, t) => { if (!tagS.has(i)) tagS.set(i, t); };
    const g = gridLines(F, C, TX, mm); g.lines.forEach(i => put(i, '通り芯')); g.rings.forEach(i => tagA.set(i, '通り芯'));
    F.forEach(s => { if (v.segs[s.i][5] === 2) put(s.i, '通り芯'); }); chainRuns(F, mm).forEach(k => put(F[k].i, '通り芯'));
    const Q = F.filter(s => !tagS.has(s.i)), q = Q.map(s => [...s.a, ...s.b]), tx = TX.map(t => ({ t: t.t, x: t.mx, y: t.my })), D = new Set([...dimSegs(q, tx), ...dimNet(q, tx).dims]);
    dimLegs(Q, D, mm).forEach(k => put(Q[k].i, '寸法')); D.forEach(k => put(Q[k].i, '寸法'));
  } catch (e) { console.warn('通り芯・寸法線を見分けられませんでした', e); }
  try {
    const arcPts = c => { const n = Math.max(6, Math.ceil(Math.abs(c.sw) / (Math.PI / 12))); return Array.from({ length: n + 1 }, (_, i) => [(c.x + c.r * Math.cos(c.a0 + c.sw * i / n)) * M, (c.y + c.r * Math.sin(c.a0 + c.sw * i / n)) * M]); };
    const bent = P => { let n = 0; for (let i = 1; i < P.length; i++) { const dx = Math.abs(P[i][0] - P[i - 1][0]), dy = Math.abs(P[i][1] - P[i - 1][1]), L = Math.hypot(dx, dy); if (L > 0 && L < .1 && dx > L * .05 && dy > L * .05) n++; } return n; };
    const I = [], ref = [];
    PL.forEach(q => { if (tagP.has(q)) return; const P = []; q.pts.forEach((a, i) => { P.push([a[0] * M, a[1] * M]); const b = q.pts[(i + 1) % q.pts.length]; if (a[2] && (q.closed || i + 1 < q.pts.length)) { const th = 4 * Math.atan(a[2]), dx = b[0] - a[0], dy = b[1] - a[1], cl = Math.hypot(dx, dy); if (cl) { const hh = (cl / 2) / Math.tan(th / 2), cx = (a[0] + b[0]) / 2 - dy / cl * hh, cy = (a[1] + b[1]) / 2 + dx / cl * hh; P.push(...arcPts({ x: cx, y: cy, r: Math.hypot(a[0] - cx, a[1] - cy), a0: Math.atan2(a[1] - cy, a[0] - cx), sw: th }).slice(1, -1)); } } });
      if (q.closed) P.push(P[0]); I.push({ ly: q.ly, pts: P, closed: q.closed, cv: q.pts.some(a => a[2]) || bent(P) >= 4 }); ref.push([tagP, q]); });
    (v.arcs || []).forEach((c, i) => { if (arcPoly.has(i) || tagA.has(i)) return; const r = c.r * M, full = Math.abs(c.sw) > 2 * Math.PI - .02; I.push({ ly: c.ly, pts: arcPts(c), closed: full, cv: true, big: r >= .44, door: r >= .44 && r <= 1.4 && !full && Math.abs(c.sw) >= 1.2, circ: full ? { x: c.x * M, y: c.y * M, r } : null }); ref.push([tagA, i]); });
    v.segs.forEach((s, i) => { if (inPoly.has(i) || tagS.has(i) || (skip && skip.has(i))) return; I.push({ ly: s[4], pts: [[s[0] * M, s[1] * M], [s[2] * M, s[3] * M]], closed: false, line: true }); ref.push([tagS, i]); });
    roles(I, TX.map(t => ({ t: t.t, x: t.mx, y: t.my }))).forEach((t, i) => { if (t) ref[i][0].set(ref[i][1], t); });
    /* 部屋の中に浮いている敷物・ベッドなど */
    const no = ly => tex && tex.has(ly), lyOf = i => { const [m, z] = ref[i]; return (m === tagP ? z.ly : m === tagA ? v.arcs[z].ly : v.segs[z][4]) || ''; }, J = I.map((o, i) => i).filter(i => !ref[i][0].has(ref[i][1]) && !no(lyOf(i)));
    const FL = floating(J.map(i => ({ P: I[i].pts, arc: !!I[i].door, soft: /^PDF_FILL9/.test(lyOf(i)) })), TX.map(t => ({ t: t.t, x: t.mx, y: t.my }))); FL.forEach(k => ref[J[k]][0].set(ref[J[k]][1], '家具'));
  } catch (e) { console.warn('線の札を付けられませんでした', e); }
  const poly = q => { const ky = q.pts.map(a => Math.round(a[0] * 50) + ',' + Math.round(a[1] * 50)).sort().join(';'); if (dupP.has(ky)) return; dupP.add(ky);
    p(0, 'LWPOLYLINE'); p(8, lyr(q.ly, tagP.get(q))); if (q.dash) p(6, 'DASHED'); p(90, q.pts.length); p(70, q.closed ? 1 : 0); q.pts.forEach(a => { p(10, f(a[0])); p(20, f(a[1])); if (a[2]) p(42, Math.round(a[2] * 1e6) / 1e6); }); };
  /* 同じ所に線と塗りのふちが重なっている時は、壁になりうる濃い線の方を残す（床の柄のペン・薄い塗りのふちは後に回す） */
  const late = ly => tex && tex.has(ly);
  PL.forEach(q => { if (!q.segs.length && !late(q.ly)) poly(q); }); PL.forEach(q => { if (!q.segs.length && late(q.ly)) poly(q); });
  const each = f => { v.segs.forEach((s, i) => { if (!late(s[4])) f(s, i); }); if (tex && tex.size) v.segs.forEach((s, i) => { if (late(s[4])) f(s, i); }); };
  each((s, i) => {
    if (skip && skip.has(i)) return;
    if (inPoly.has(i)) { const q = at.get(i); if (q) poly(q); seen.add([s[0], s[1], s[2], s[3]].map(x => Math.round(x * 100)).join(',')); return; }
    const key = [s[0], s[1], s[2], s[3]].map(x => Math.round(x * 100)).join(','), rev = [s[2], s[3], s[0], s[1]].map(x => Math.round(x * 100)).join(',');
    if (seen.has(key) || seen.has(rev)) return; seen.add(key);            // 線と塗りで同じふちを二重にしない
    p(0, 'LINE'); p(8, lyr(s[4], tagS.get(i))); if (s[5]) p(6, 'DASHED'); p(10, f(s[0])); p(20, f(s[1])); p(11, f(s[2])); p(21, f(s[3]));
  });
  const deg = r => Math.round(r * 180 / Math.PI * 1000) / 1000;
  const seenA = new Set();
  (v.arcs || []).forEach((c, i) => {
    if (arcPoly.has(i)) return;
    const ak = [c.x, c.y, c.r].map(x => Math.round(x * 100)).join(',') + ',' + Math.round((c.sw > 0 ? c.a0 : c.a0 + c.sw) * 100) + ',' + Math.round(Math.abs(c.sw) * 100);
    if (seenA.has(ak)) return; seenA.add(ak);                            // 塗りと線で同じ円弧を二重にしない
    if (Math.abs(c.sw) > 2 * Math.PI - .02) { p(0, 'CIRCLE'); p(8, lyr(c.ly, tagA.get(i))); p(10, f(c.x)); p(20, f(c.y)); p(40, f(c.r)); return; }
    const s0 = c.sw > 0 ? c.a0 : c.a0 + c.sw, s1 = s0 + Math.abs(c.sw);   // DXF の円弧は反時計回り
    /* 器具の札が付いた、ゆるい曲線（便器の横など。半径 44cm 以上で、扉のように大きくは回らない物）は折れ線で書く。
     * 前のKAKUの器具の見分けは、大きい円弧を扉と見て外すので、便器の前と後ろが別々になっていた（本物の PDF・2026-12-27） */
    if (/^(器具|衛生)/.test(tagA.get(i) || '') && c.r * M >= .44 && Math.abs(c.sw) < 1.2) { const n = Math.max(4, Math.ceil(Math.abs(c.sw) / (Math.PI / 36)));
      p(0, 'LWPOLYLINE'); p(8, lyr(c.ly, tagA.get(i))); if (c.dash) p(6, 'DASHED'); p(90, n + 1); p(70, 0); for (let k = 0; k <= n; k++) { const a = c.a0 + c.sw * k / n; p(10, f(c.x + c.r * Math.cos(a))); p(20, f(c.y + c.r * Math.sin(a))); } return; }
    p(0, 'ARC'); p(8, lyr(c.ly, tagA.get(i))); if (c.dash) p(6, 'DASHED'); p(10, f(c.x)); p(20, f(c.y)); p(40, f(c.r)); p(50, deg(s0)); p(51, deg(s1));
  });
  v.texts.forEach(t => { p(0, 'TEXT'); p(8, 'PDF_TEXT'); p(10, f(t.x)); p(20, f(t.y)); p(40, f(t.h || 2)); p(1, t.t.replace(/[\r\n]+/g, ' ')); if (Math.abs(t.ang) > .5) p(50, (Math.round(t.ang * 100) / 100).toString()); });
  p(0, 'ENDSEC'); p(0, 'EOF');
  return L.join('\n') + '\n';
}

/* 画面に描く時の線の濃さ（種類の名前 → 0 薄い・1 ふつう・2 太い）。紙と同じように、薄い色・細い線は薄く、太い線は太く見せる（2026-12-27）。
 * 太さは図面ごとに違うので、線の長さで重みを付けた真ん中の太さと比べる */
export function penOf(v) {
  const len = new Map(), w = ly => { const r = /_W(\d+)/.exec(ly); return r ? +r[1] : null; };
  v.segs.forEach(s => { len.set(s[4], (len.get(s[4]) || 0) + Math.hypot(s[2] - s[0], s[3] - s[1])); }); (v.arcs || []).forEach(c => { if (!len.has(c.ly)) len.set(c.ly, 0); });
  const L = [...len].filter(q => w(q[0]) != null).sort((a, b) => w(a[0]) - w(b[0])), all = L.reduce((n, q) => n + q[1], 0); let sum = 0, mid = 0; for (const q of L) { sum += q[1]; if (sum >= all / 2) { mid = w(q[0]); break; } }
  const o = {}; for (const ly of len.keys()) { const x = w(ly); o[ly] = /^PDF_C9_/.test(ly) ? 0 : x == null ? 1 : x >= Math.max(mid * 1.8, mid + 1.5) ? 2 : /^PDF_C8_/.test(ly) || x <= mid * .5 - .5 ? 0 : 1; }
  return o;
}

/* 線が少ない PDF（スキャン・写真）は線として読まない */
export const isVectorPdf = v => v && v.segs.length >= 50;

export { SCALES as PDF_SCALES };
