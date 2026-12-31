/* ゾーン分け：開けたフロアを「部屋の候補の範囲」に分ける（表示と部屋作りの下書き。確定ではない）。
 * 実図面（工場A）での測定で分かったことに基づく：
 *   ・壁で囲まれた部屋は今の区画で取れている。開けた場所は線で囲まれていないので、区画が割れる。
 *   ・線を全部壁にすると、ドアや開口から漏れて全体がつながる。家具の線を全部壁にすると割れすぎる。
 * やり方：線の集まりのうち家具サイズの物だけを壁から外す→ドアのある開口をふさぐ→狭い所（くびれ）を
 * 境にする→囲まれた領域を出し、部屋名の文字が複数ある領域は一番近い名前へ陣取りで分ける。
 * 部屋名が無い領域には、仕上げ・天井高の注記があればそれを名前の代わりに使う。
 * 戻り値：[{ name, faces:[区画の i], area（概算㎡）, x, y（名前を出す位置） }]。名前が無い領域は name:''。
 * 面積は格子からの概算で、区画の面積とは別物（見積には使わない）。 */

import { joinTexts, classify, isRoomName, isLabelName, cleanRoomName } from './reader2/text.js';
import { tubIn } from './headname.js';

const NOTE_RE = /^(壁|床|天井|巾木)\s*[:：]|^CH\s*[=＝:：]/i;
/* 画面に出す・部屋に付ける候補の名前：「CH=3012」「壁：クロス」のような注記だけの物は名前にしない（部屋らしさの手がかり roomjudge.js では、注記のある所として使う・2026-12-27） */
export const zoneLabel = z => { const n = String((z && z.name) || ''); return NOTE_RE.test(n.normalize('NFKC')) || classify(n) === 'ch' ? '' : n; };
const SKIP_NAMES = new Set(['事務所棟']);
/* 囲まれた小さい区画の中にある時だけ、名前と見る文字（配管の所・収納・掃除用流しの囲い・ユニットバス。「CL」は中心線の印にも使うので、区画の中だけ） */
const SHAFT_RE = /^(PS|EPS|DS|MB|PB|CL|WIC|SIC|SK|UB)$/;

/* 表・ラベル帯の検出（zones の候補から外すために作った物を、範囲としても返す）。
 * 区画の並び（格子状のマス・材料名だけの大きな四角・表の見出しのある四角）から表の範囲を見つけ、
 * 当てはまる区画の番号を excluded に足し、表の範囲（[x0,y0,x1,y1]）を boxes に集める。
 * boxes は、線から作る補足区画（js/polygonize.js）が表・ラベル帯の中の輪を拾わないために使う。
 * 引数：faces（poly を持つ区画）、texts、fixtures、doors、excluded（最初から外す区画。無ければ空）。
 * 戻り値：{ excluded, boxes }（excluded は渡した Set そのものに足して返す） */
export function detectTableAreas({ faces = [], texts = [], fixtures = [], doors = [], excluded = new Set() } = {}) {
  const F = (faces || []).filter(f => f && f.poly && f.poly.length >= 3);
const boxes = [];
/* 表のマス：小さな四角い区画が縦横そろって格子状に並んだ集まりは、表と見て候補に入れない。
 * 器具・ドアのある区画（トイレのブース等）はマスにしない。1段・1列だけの並びは
 * 部屋やロッカーの並びと区別できないので外さない。近くの集まり同士は1つの表としてまとめる */
{
  const shoeZ = P => Math.abs(P.reduce((s, q, k) => { const n = P[(k + 1) % P.length]; return s + q[0] * n[1] - n[0] * q[1]; }, 0)) / 2;
  const fxPts = (fixtures || []).filter(f => f && (f.b || f.cx != null)).map(f => f.b ? [(f.b[0] + f.b[2]) / 2, (f.b[1] + f.b[3]) / 2] : [f.cx, f.cy]);
  const drPts = (doors || []).filter(d => d && d.c).map(d => d.c);
  const infos = F.map(f => {
    const xs = f.poly.map(q => q[0]), ys = f.poly.map(q => q[1]);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const w = x1 - x0, h = y1 - y0, pa = shoeZ(f.poly);
    return { f, x0, y0, x1, y1, w, h, pa, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, fill: w * h > 0 ? pa / (w * h) : 0 };
  });
  const isCell = c => c.f.poly.length >= 4 && c.f.poly.length <= 6 && c.fill >= 0.9 && c.w <= 6 && c.h <= 3 && c.pa <= 15
    && !fxPts.some(q => q[0] >= c.x0 && q[0] <= c.x1 && q[1] >= c.y0 && q[1] <= c.y1)
    && !drPts.some(q => q[0] >= c.x0 - 0.3 && q[0] <= c.x1 + 0.3 && q[1] >= c.y0 - 0.3 && q[1] <= c.y1 + 0.3);
  const cells = infos.filter(isCell);
  const uf = new Map(cells.map(c => [c.f.i, c.f.i]));
  const find = x => uf.get(x) === x ? x : (uf.set(x, find(uf.get(x))), uf.get(x));
  for (let a = 0; a < cells.length; a++) for (let b = a + 1; b < cells.length; b++) {
    const A = cells[a], B = cells[b];
    const rowMate = Math.abs(A.cy - B.cy) <= 0.3 * Math.min(A.h, B.h) && Math.abs(A.cx - B.cx) <= (A.w + B.w) / 2 + 1.0;
    const colMate = Math.abs(A.cx - B.cx) <= 0.3 * Math.min(A.w, B.w) && Math.abs(A.cy - B.cy) <= (A.h + B.h) / 2 + 1.0;
    if (rowMate || colMate) { const ra = find(A.f.i), rb = find(B.f.i); if (ra !== rb) uf.set(rb, ra); }
  }
  const groups = new Map();
  cells.forEach(c => { const r = find(c.f.i); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(c); });
  const gl = [...groups.values()].filter(g => g.length >= 3).map(g => ({ g, box: [Math.min(...g.map(c => c.x0)), Math.min(...g.map(c => c.y0)), Math.max(...g.map(c => c.x1)), Math.max(...g.map(c => c.y1))] }));
  /* 近い集まり（1.5m以内）は1つの表としてまとめてから判定する */
  const merged = [];
  gl.forEach(o => {
    const hit = merged.find(m => o.box[0] <= m.box[2] + 1.5 && o.box[2] >= m.box[0] - 1.5 && o.box[1] <= m.box[3] + 1.5 && o.box[3] >= m.box[1] - 1.5);
    if (hit) { hit.g.push(...o.g); hit.box = [Math.min(hit.box[0], o.box[0]), Math.min(hit.box[1], o.box[1]), Math.max(hit.box[2], o.box[2]), Math.max(hit.box[3], o.box[3])]; }
    else merged.push({ g: [...o.g], box: [...o.box] });
  });
  for (const m of merged) {
    const rows = new Set(m.g.map(c => Math.round(c.cy * 2) / 2)).size, cols = new Set(m.g.map(c => Math.round(c.cx * 2) / 2)).size;
    if (!(m.g.length >= 8 || (m.g.length >= 5 && rows >= 2 && cols >= 2))) continue;
    /* マスの6割以上に部屋の名前が入っていて、マスが 2m 角より大きい並びは、表ではなく部屋の並び（四角だけで描いた簡単な間取り）。
     * 仕上げ表は、部屋の名前が1列だけで、マスも小さい（kaku_generation・2026-12-26） */
    if (m.g.filter(c => Math.min(c.w, c.h) >= 2 && (texts || []).some(t => t && t.x >= c.x0 && t.x <= c.x1 && t.y >= c.y0 && t.y <= c.y1 && isRoomName(String(t.t || t.s || '')))).length >= m.g.length * 0.6) continue;
    m.g.forEach(c => excluded.add(c.f.i));
    /* 表の外枠らしい区画（マスを5個以上含む四角）も一緒に入れない。
     * 器具・ドア・部屋の名前がある区画は、表の枠ではなく部屋と見て残す */
    for (const c of infos) {
      if (excluded.has(c.f.i) || c.fill < 0.8 || c.pa > 400) continue;
      const inside = m.g.filter(q => q.cx >= c.x0 && q.cx <= c.x1 && q.cy >= c.y0 && q.cy <= c.y1).length;
      if (inside < 5) continue;
      if (fxPts.some(q => q[0] >= c.x0 && q[0] <= c.x1 && q[1] >= c.y0 && q[1] <= c.y1)) continue;
      if (drPts.some(q => q[0] >= c.x0 - 0.3 && q[0] <= c.x1 + 0.3 && q[1] >= c.y0 - 0.3 && q[1] <= c.y1 + 0.3)) continue;
      const hasRoomText = (texts || []).some(t => t && t.x >= c.x0 && t.x <= c.x1 && t.y >= c.y0 && t.y <= c.y1 && classify(String(t.t || t.s || '')) === 'room');
      if (!hasRoomText) excluded.add(c.f.i);
    }
  }
  /* 表が1つの大きな四角にまとまってしまった区画：中にある文字が全部「材料の名前」で、
   * 部屋の名前・仕上げ注記・器具・ドアが無い四角は、仕上げ表などのマスの塊と見る */
  const MAT_RE = /塗装|下地|クロス|タイル|シート|ボード|ケイカル|モルタル|仕上|カーペット|フロア/;
  const FILLER_RE = /^(無し|なし|同上|－|—|-)$/;
  for (const c of infos) {
    if (excluded.has(c.f.i) || c.fill < 0.95 || c.pa < 5 || c.pa > 200 || c.f.poly.length > 8) continue;
    if (fxPts.some(q => q[0] >= c.x0 && q[0] <= c.x1 && q[1] >= c.y0 && q[1] <= c.y1)) continue;
    if (drPts.some(q => q[0] >= c.x0 - 0.3 && q[0] <= c.x1 + 0.3 && q[1] >= c.y0 - 0.3 && q[1] <= c.y1 + 0.3)) continue;
    const ts = (texts || []).filter(t => t && t.x >= c.x0 && t.x <= c.x1 && t.y >= c.y0 && t.y <= c.y1).map(t => String(t.t || t.s || ''));
    if (ts.filter(s => MAT_RE.test(s)).length < 3) continue;
    if (ts.every(s => (MAT_RE.test(s) || FILLER_RE.test(s.trim())) && !NOTE_RE.test(s) && classify(s) !== 'room' && classify(s) !== 'ch')) excluded.add(c.f.i);
  }
  /* 表の見出し（設備機器・仕上げ表など）を含む大きな四角も、表の範囲と見る（器具表・仕上げ表の枠） */
  const HDR_RE = /設備機器|仕上げ表|仕様表|機器表|器具表/;
  for (const c of infos) {
    if (excluded.has(c.f.i) || c.fill < 0.8 || c.pa < 5 || c.pa > 200 || c.f.poly.length > 8) continue;
    if (fxPts.some(q => q[0] >= c.x0 && q[0] <= c.x1 && q[1] >= c.y0 && q[1] <= c.y1)) continue;
    if (drPts.some(q => q[0] >= c.x0 - 0.3 && q[0] <= c.x1 + 0.3 && q[1] >= c.y0 - 0.3 && q[1] <= c.y1 + 0.3)) continue;
    const ts = (texts || []).filter(t => t && t.x >= c.x0 && t.x <= c.x1 && t.y >= c.y0 && t.y <= c.y1).map(t => String(t.t || t.s || ''));
    if (!ts.some(s => HDR_RE.test(s))) continue;
    if (ts.some(s => classify(s) === 'room')) continue;
    excluded.add(c.f.i);
  }
}
  return { excluded, boxes };
}

export function computeZones({ segs = [], faces = [], texts = [], doors = [], marks = null, fixtures = [] } = {}) {
  const F = (faces || []).filter(f => f && f.poly && f.poly.length >= 3);
  if (!F.length || !segs.length) return [];
  /* 表・表題欄・図枠と確定した区画（reader2 の印で s:'out'）は、部屋の候補に入れない。
   * 印が無い・保留（hold）の区画は今まで通り（分からない物を勝手に外さない） */
  const excluded = new Set();
  if (marks) for (const f of F) { const m = marks[f.i] || marks[String(f.i)]; if (m && m.s === 'out' && (m.type === 'table' || m.type === 'title' || m.type === 'frame')) excluded.add(f.i); }
  detectTableAreas({ faces: F, texts, fixtures, doors, excluded });

  /* 1) 線を端点の近さで集まりに分け、家具サイズの集まりを壁から外す */
  const uf = new Int32Array(segs.length).map((_, i) => i);
  const find = x => uf[x] === x ? x : (uf[x] = find(uf[x]));
  /* マスは x の番号 → y の番号 → 線の番号（文字のキーを作らない分だけ速い。入る順・中身は前と同じ） */
  const grid = new Map();
  const cellAt = (ax, ay) => { const m = grid.get(ax); return m ? m.get(ay) : undefined; };
  segs.forEach((s, i) => { for (const [x, y] of [[s[0], s[1]], [s[2], s[3]]]) { const ax = Math.round(x / 0.045) + 0, ay = Math.round(y / 0.045) + 0; let m = grid.get(ax); if (!m) grid.set(ax, m = new Map()); let a = m.get(ay); if (!a) m.set(ay, a = []); a.push(i); } });
  segs.forEach((s, i) => {
    for (const [x, y] of [[s[0], s[1]], [s[2], s[3]]]) {
      const ax = Math.round(x / 0.045), ay = Math.round(y / 0.045);
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const j of cellAt(ax + a + 0, ay + b + 0) || []) {
        if (j <= i) continue; const t = segs[j];
        const d = Math.min(Math.hypot(s[0] - t[0], s[1] - t[1]), Math.hypot(s[0] - t[2], s[1] - t[3]), Math.hypot(s[2] - t[0], s[3] - t[1]), Math.hypot(s[2] - t[2], s[3] - t[3]));
        if (d <= 0.045) { const ri = find(i), rj = find(j); if (ri !== rj) uf[rj] = ri; }
      }
    }
  });
  const cstat = new Map();
  segs.forEach((s, i) => { const r = find(i); if (!cstat.has(r)) cstat.set(r, { n: 0, b: [1e9, 1e9, -1e9, -1e9] }); const c = cstat.get(r); c.n++; c.b[0] = Math.min(c.b[0], s[0], s[2]); c.b[1] = Math.min(c.b[1], s[1], s[3]); c.b[2] = Math.max(c.b[2], s[0], s[2]); c.b[3] = Math.max(c.b[3], s[1], s[3]); });
  const isFurn = r => { const c = cstat.get(r); const w = c.b[2] - c.b[0], h = c.b[3] - c.b[1]; return c.n <= 400 && Math.min(w, h) <= 2.0 && Math.max(w, h) <= 7.2; };
  const wallSegs = segs.filter((s, i) => !isFurn(find(i)));

  /* 2) 格子に壁を描く（ドアのある開口はふさぐ）。大きすぎる図面は格子を粗くする */
  let gx = 1e9, gy = 1e9, gx2 = -1e9, gy2 = -1e9;
  for (const f of F) for (const q of f.poly) { gx = Math.min(gx, q[0]); gy = Math.min(gy, q[1]); gx2 = Math.max(gx2, q[0]); gy2 = Math.max(gy2, q[1]); }
  gx -= 0.5; gy -= 0.5; gx2 += 0.5; gy2 += 0.5;
  let CS = 0.05;
  let W = Math.ceil((gx2 - gx) / CS), H = Math.ceil((gy2 - gy) / CS);
  if (W * H > 6000000) { CS = 0.1; W = Math.ceil((gx2 - gx) / CS); H = Math.ceil((gy2 - gy) / CS); }
  const wall = new Uint8Array(W * H);
  const drawSeg = (x0, y0, x1, y1) => {
    const len = Math.hypot(x1 - x0, y1 - y0), n = Math.max(1, Math.ceil(len / (CS * 0.5)));
    for (let k = 0; k <= n; k++) { const cx = Math.floor((x0 + (x1 - x0) * k / n - gx) / CS), cy = Math.floor((y0 + (y1 - y0) * k / n - gy) / CS); if (cx >= 0 && cx < W && cy >= 0 && cy < H) wall[cy * W + cx] = 1; }
  };
  wallSegs.forEach(s => drawSeg(s[0], s[1], s[2], s[3]));
  (doors || []).forEach(d => { if (d && d.c && d.m) drawSeg(d.c[0], d.c[1], d.m[0], d.m[1]); });
  const dilate = (src, rounds) => {
    let cur = src;
    for (let r = 0; r < rounds; r++) {
      const nx = new Uint8Array(cur);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (cur[y * W + x]) {
        if (x > 0) nx[y * W + x - 1] = 1; if (x < W - 1) nx[y * W + x + 1] = 1;
        if (y > 0) nx[(y - 1) * W + x] = 1; if (y < H - 1) nx[(y + 1) * W + x] = 1;
      }
      cur = nx;
    }
    return cur;
  };
  const wall2 = dilate(wall, 1);
  const labelOpen = walls => {
    const label = new Int32Array(W * H).fill(-1), areas = [];
    const stack = [];
    for (let s = 0; s < W * H; s++) {
      if (walls[s] || label[s] >= 0) continue;
      const id = areas.length; let area = 0; stack.push(s); label[s] = id;
      while (stack.length) { const c = stack.pop(); area++; const x = c % W, y = (c / W) | 0;
        if (x > 0 && !walls[c - 1] && label[c - 1] < 0) { label[c - 1] = id; stack.push(c - 1); }
        if (x < W - 1 && !walls[c + 1] && label[c + 1] < 0) { label[c + 1] = id; stack.push(c + 1); }
        if (y > 0 && !walls[c - W] && label[c - W] < 0) { label[c - W] = id; stack.push(c - W); }
        if (y < H - 1 && !walls[c + W] && label[c + W] < 0) { label[c + W] = id; stack.push(c + W); } }
      areas.push(area * CS * CS);
    }
    return { label, areas };
  };
  let { label, areas } = labelOpen(wall2);

  /* 3) くびれ：壁から2セル以上離れた所（部屋の内側）が2つ以上に分かれる領域は、その間を境にする */
  {
    const ero = labelOpen(dilate(wall, 2));
    const groups = new Map();   // 本来の領域 → 内側のまとまりの数（0.5㎡以上）
    for (let c = 0; c < W * H; c++) {
      const a = label[c], b = ero.label[c];
      if (a < 0 || b < 0 || ero.areas[b] < 0.5) continue;
      if (!groups.has(a)) groups.set(a, new Set());
      groups.get(a).add(b);
    }
    const split = new Set([...groups.entries()].filter(([, s]) => s.size >= 2).map(([a]) => a));
    if (split.size) {
      const wall3 = new Uint8Array(wall2);
      const bigEro = new Set();
      ero.areas.forEach((a, i) => { if (a >= 0.5) bigEro.add(i); });
      for (let c = 0; c < W * H; c++) if (label[c] >= 0 && split.has(label[c]) && !bigEro.has(ero.label[c])) wall3[c] = 1;
      ({ label, areas } = labelOpen(wall3));
    }
  }

  /* 4) 種：部屋名の文字。無い領域は仕上げ・天井高の注記を使う。
   * 部屋名は小さな囲みの中に書かれている事が多いので、その場合は近く（1.5m以内）の
   * 一番大きい領域の種にする（名前の囲みと、名前が指す床は別物） */
  const J = joinTexts(texts || []);
  const cellOf = (x, y) => { const cx = Math.floor((x - gx) / CS), cy = Math.floor((y - gy) / CS); return (cx < 0 || cx >= W || cy < 0 || cy >= H) ? -1 : label[cy * W + cx]; };
  const compFaces = new Map();
  const compFaceArea = new Map();
  for (const f of F) { if (excluded.has(f.i)) continue; const c = cellOf(f.cx, f.cy); if (c >= 0) { compFaces.set(c, (compFaces.get(c) || 0) + 1); compFaceArea.set(c, (compFaceArea.get(c) || 0) + (+f.area || 0)); } }
  const roomSeeds = new Map(), noteSeeds = new Map();
  for (const t of J.texts) {
    const c = cellOf(t.x, t.y); if (c < 0) continue;
    if (isRoomName(t.t) && !SKIP_NAMES.has(t.t)) {
      let comp = c, cell = Math.floor((t.y - gy) / CS) * W + Math.floor((t.x - gx) / CS);
      /* 小さい囲みの中の名前は、その名前が指す大きな床の種にする。
       * 条件：自分の領域が10㎡未満／移す先が3倍以上大きい／移す先が0.8m以内に接している。
       * ただし、自分の領域が壁で囲まれた小さい部屋（0.6㎡以上で、区画が領域の半分以上・2倍以下：浴室・便所・玄関など）なら移さない。
       * 区画が領域の2倍より大きい時は、部屋の中に描いた名前の枠なので今まで通り移す（0530 の応接室：枠 2.75㎡ に区画 18㎡）
       * （kaku_generation・2026-12-21。寮の浴室や住宅の便所の名前が、廊下や隣の広い部屋に移っていた） */
      const cfa = compFaceArea.get(c) || 0;
      const walledRoom = areas[c] >= 0.6 && (cfa >= Math.max(0.8, areas[c] * 0.5) && cfa <= areas[c] * 2 || F.some(f => !excluded.has(f.i) && f.area >= 0.8 && f.area <= areas[c] * 2 && inPoly(t.x, t.y, f.poly)));
      if (!walledRoom && (!(areas[c] >= 3 && compFaces.get(c)) || areas[c] < 10)) {
        const R = Math.ceil(1.5 / CS), ccx = Math.floor((t.x - gx) / CS), ccy = Math.floor((t.y - gy) / CS);
        let bestComp = -1, bestArea = 0, bestCell = -1, bestD = Infinity;
        for (let yy = ccy - R; yy <= ccy + R; yy++) for (let xx = ccx - R; xx <= ccx + R; xx++) {
          if (xx < 0 || xx >= W || yy < 0 || yy >= H) continue;
          const dd = Math.hypot(xx - ccx, yy - ccy); if (dd > R) continue;
          const c2 = label[yy * W + xx];
          if (c2 < 0 || !compFaces.get(c2)) continue;
          if (areas[c2] > bestArea || (areas[c2] === bestArea && dd < bestD)) { bestArea = areas[c2]; bestComp = c2; bestCell = yy * W + xx; bestD = dd; }
        }
        const ownOk = areas[c] >= 3 && compFaces.get(c);
        /* 文字を囲む区画（0.8㎡以上で一番小さい物）があれば、その区画の床が一番多く入っている領域に移す（階段の線で区切られた中の「階段」を、
         * 近くの一番広い領域ではなく、階段の区画の床に付ける。kaku_generation・2026-12-21） */
        if (!ownOk) {
          let ff = null; for (const f of F) { if (excluded.has(f.i) || !(f.area >= 0.8) || (ff && f.area >= ff.area) || !inPoly(t.x, t.y, f.poly)) continue; ff = f; }
          if (ff) {
            let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; ff.poly.forEach(q => { x0 = Math.min(x0, q[0]); y0 = Math.min(y0, q[1]); x1 = Math.max(x1, q[0]); y1 = Math.max(y1, q[1]); });
            const cnt = new Map(), cel = new Map(), st = Math.max(1, Math.floor(Math.max(x1 - x0, y1 - y0) / CS / 60));
            for (let cy = Math.max(0, Math.floor((y0 - gy) / CS)); cy <= Math.min(H - 1, Math.floor((y1 - gy) / CS)); cy += st)
              for (let cx = Math.max(0, Math.floor((x0 - gx) / CS)); cx <= Math.min(W - 1, Math.floor((x1 - gx) / CS)); cx += st) {
                const k = cy * W + cx, l = label[k]; if (l < 0 || l === c || !compFaces.get(l) || !inPoly(gx + (cx + 0.5) * CS, gy + (cy + 0.5) * CS, ff.poly)) continue;
                cnt.set(l, (cnt.get(l) || 0) + 1);
                const dd = (gx + (cx + 0.5) * CS - t.x) ** 2 + (gy + (cy + 0.5) * CS - t.y) ** 2; if (!cel.has(l) || dd < cel.get(l)[1]) cel.set(l, [k, dd]);   // 文字にいちばん近いマスを種にする
              }
            if (cnt.size) { const l = [...cnt.entries()].sort((a, b) => b[1] - a[1])[0][0]; bestComp = l; bestCell = cel.get(l)[0]; bestArea = areas[l]; bestD = 0; }
          }
        }
        if (bestComp >= 0 && bestComp !== c && (!ownOk || (bestArea >= areas[c] * 3 && bestD * CS <= 0.8))) { comp = bestComp; cell = bestCell; }
      }
      if (!roomSeeds.has(comp)) roomSeeds.set(comp, []);
      roomSeeds.get(comp).push({ t: t.t, x: t.x, y: t.y, cell });
    }
    else if (NOTE_RE.test(t.t) || classify(t.t) === 'ch') { if (!noteSeeds.has(c)) noteSeeds.set(c, []); noteSeeds.get(c).push(t); }
  }

  /* 4.5) 名前の付いた区画（WIC・物入など。区画の中の文字から読んだ名前）が、別の名前の部屋と同じ領域にある時は、その区画の名前も種にする
   * （寝室とつながったWICが、寝室に入ってしまわないように。文字の種が無い領域でも、違う名前の区画が2つ以上あれば同じにする。kaku_generation・2026-12-21） */
  {
    const named = new Map();
    for (const f of F) {
      if (excluded.has(f.i) || !f.name || !(f.area >= 0.8) || SKIP_NAMES.has(f.name) || !/^(room|other)$/.test(classify(f.name))) continue;
      const c = cellOf(f.cx, f.cy); if (c < 0) continue;
      const cell = Math.floor((f.cy - gy) / CS) * W + Math.floor((f.cx - gx) / CS); if (label[cell] !== c) continue;
      if (!named.has(c)) named.set(c, []); named.get(c).push({ t: f.name, x: f.cx, y: f.cy, cell, cap: +f.area });
    }
    for (const [c, L] of named) {
      const rs = roomSeeds.get(c) || [];
      const add = L.filter(q => !rs.some(t => t.t.includes(q.t) || q.t.includes(t.t)));
      if (!add.length) continue;
      if (!rs.length && new Set(L.map(q => q.t)).size < 2) continue;
      if (!roomSeeds.has(c)) roomSeeds.set(c, []);
      roomSeeds.get(c).push(...add.filter((q, k) => add.findIndex(r => r.t === q.t) === k));
    }
  }
  /* 5) 領域ごとにゾーンを作る（名前が複数なら陣取り） */
  const zoneCell = new Int32Array(W * H).fill(-1);
  const capOf = new Map();   // 区画の名前だけを種にしたゾーン → その区画の広さ（それより2倍以上大きい区画は取らない）
  const zones = [];
  const comps = new Map();
  for (let c = 0; c < W * H; c++) if (label[c] >= 0) { if (!comps.has(label[c])) comps.set(label[c], []); comps.get(label[c]).push(c); }
  for (const [comp, cells] of comps) {
    let rs = roomSeeds.get(comp) || [];
    /* 区画の中心が無い領域も、1㎡以上で部屋名の文字があればゾーンにする（扉の線で玄関が2つに分かれた時など。区画は下の 6) で中の広さで決まる） */
    if (!compFaces.get(comp) && !(rs.length && areas[comp] >= 1)) continue;
    /* 2㎡未満の領域は、まわりの部屋に寄せる（ブースの断片など）。ただし壁で囲まれた名前のある小部屋（寮の便所・玄関など）は、
     * 文字の名前か区画の名前（部屋名の物）を種にして自分のゾーンにする（kaku_generation・2026-12-21） */
    if (areas[comp] < 2) {
      if (!(areas[comp] >= 0.6 && ((compFaceArea.get(comp) || 0) >= Math.max(0.5, areas[comp] * 0.5) || rs.length && areas[comp] >= 1))) continue;
      if (!rs.length) { const nf = F.find(f => !excluded.has(f.i) && f.name && /^(room|other)$/.test(classify(f.name)) && !SKIP_NAMES.has(f.name) && cellOf(f.cx, f.cy) === comp); if (nf) rs = [{ t: nf.name, x: nf.cx, y: nf.cy, cell: Math.floor((nf.cy - gy) / CS) * W + Math.floor((nf.cx - gx) / CS) }]; }
      if (!rs.length) continue;
    }
    const names = [...new Set(rs.map(t => t.t))];
    let made = [];
    if (names.length === 1) {
      /* 種が1つだけの領域：種から 15m 以内だけをその名前のゾーンにし、残りは名前なしにする
       * （種が1つしか無い広い領域を、更衣室のような小さい部屋の名前で全部塗らないため） */
      const lim = Math.round(15 / CS);
      const dist = new Int32Array(W * H).fill(-1);
      const queue = [];
      rs.forEach(t => { if (label[t.cell] === comp && dist[t.cell] < 0) { dist[t.cell] = 0; queue.push(t.cell); } });
      let head = 0;
      while (head < queue.length) {
        const cc = queue[head++], x = cc % W, y = (cc / W) | 0, d = dist[cc];
        if (d >= lim) continue;
        for (const [nx, ny] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) {
          if (nx < 0 || nx >= W || ny < 0 || ny >= H) continue;
          const nc = ny * W + nx;
          if (label[nc] === comp && dist[nc] < 0) { dist[nc] = d + 1; queue.push(nc); }
        }
      }
      const mine = cells.filter(c => dist[c] >= 0), rest = cells.filter(c => dist[c] < 0);
      made = [{ name: names[0], cells: mine, sx: rs[0].x, sy: rs[0].y }];
      if (rest.length * CS * CS >= 5) made.push({ name: '', cells: rest, sx: null, sy: null });
    } else if (names.length >= 2) {
      const byName = new Map();   // 名前 → {name, cells, sx, sy, id}（この領域内だけの仮番号で陣取り）
      const queue = [];
      rs.forEach(t => {
        if (!byName.has(t.t)) byName.set(t.t, { name: t.t, cells: [], sx: t.x, sy: t.y, id: byName.size, cap: t.cap || 0 });
        const e = byName.get(t.t); if (!t.cap) e.cap = 0; else if (e.cap) e.cap = Math.max(e.cap, t.cap);
        if (label[t.cell] === comp && zoneCell[t.cell] < 0) { zoneCell[t.cell] = e.id; e.cells.push(t.cell); queue.push(t.cell); }
      });
      let head = 0;
      while (head < queue.length) {
        const cc = queue[head++], x = cc % W, y = (cc / W) | 0, z = zoneCell[cc];
        const e = [...byName.values()].find(v => v.id === z); if (!e) continue;
        for (const [nx, ny] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) {
          if (nx < 0 || nx >= W || ny < 0 || ny >= H) continue;
          const nc = ny * W + nx;
          if (label[nc] === comp && zoneCell[nc] < 0) { zoneCell[nc] = z; e.cells.push(nc); queue.push(nc); }
        }
      }
      made = [...byName.values()].filter(z => z.cells.length * CS * CS >= 1);
    } else {
      const ns = noteSeeds.get(comp) || [];
      let nm = '';
      if (ns.length) { const cnt = {}; ns.forEach(t => { cnt[t.t] = (cnt[t.t] || 0) + 1; }); nm = Object.entries(cnt).sort((a, b) => b[1] - a[1])[0][0]; }
      made = [{ name: nm, cells, sx: null, sy: null }];
    }
    for (const z of made) {
      const idx = zones.length;
      z.cells.forEach(c => { zoneCell[c] = idx; });
      let sx = z.sx, sy = z.sy;
      if (sx == null) { let ax = 0, ay = 0; const step = Math.max(1, Math.floor(z.cells.length / 400)); let n = 0; for (let k = 0; k < z.cells.length; k += step) { ax += (z.cells[k] % W); ay += ((z.cells[k] / W) | 0); n++; } sx = gx + (ax / n + 0.5) * CS; sy = gy + (ay / n + 0.5) * CS; }
      zones.push({ name: z.name, faces: [], area: Math.round(z.cells.length * CS * CS * 10) / 10, x: Math.round(sx * 100) / 100, y: Math.round(sy * 100) / 100 });
      if (z.cap) capOf.set(idx, z.cap);
    }
  }

  /* 6) 区画をゾーンへ：区画の中を格子で数え、一番多く入ったゾーンに決める
   * （中心だけだと、入れ子の大きい区画や家具の輪の区画を取りこぼすため）。
   * 200㎡を超える大枠の区画（図全体の輪など）は、どのゾーンにも入れない */
  const pip = (x, y, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
  const faceZone = new Map();
  for (const f of F) {
    if (excluded.has(f.i)) continue;
    if (f.area != null && f.area > 200) continue;
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    f.poly.forEach(q => { x0 = Math.min(x0, q[0]); y0 = Math.min(y0, q[1]); x1 = Math.max(x1, q[0]); y1 = Math.max(y1, q[1]); });
    const cnt = new Map();
    const step = Math.max(1, Math.floor(Math.max(x1 - x0, y1 - y0) / CS / 60));
    for (let cy = Math.max(0, Math.floor((y0 - gy) / CS)); cy <= Math.min(H - 1, Math.floor((y1 - gy) / CS)); cy += step)
      for (let cx = Math.max(0, Math.floor((x0 - gx) / CS)); cx <= Math.min(W - 1, Math.floor((x1 - gx) / CS)); cx += step) {
        const z = zoneCell[cy * W + cx];
        if (z < 0) continue;
        if (pip(gx + (cx + 0.5) * CS, gy + (cy + 0.5) * CS, f.poly)) cnt.set(z, (cnt.get(z) || 0) + 1);
      }
    if (!cnt.size) continue;
    /* 区画の名前だけを種にしたゾーン（WICなど）は、その区画の2倍より大きい区画を取らない（名前の無い廊下が、隣の小さい便所の名前に取られないように） */
    const best = ([...cnt.entries()].sort((a, b) => b[1] - a[1]).find(([z]) => !(capOf.has(z) && +f.area > capOf.get(z) * 2)) || [-1])[0];
    if (best < 0) continue;
    if (zones[best]) { zones[best].faces.push(f.i); faceZone.set(f.i, best); }
  }
  /* 6.5) 残った小区画の吸収：小さい成分（2㎡未満）に落ちてゾーンに入れなかった
   * 小区画は、近く（2.5m以内）の割当済み区画のゾーンへ寄せる。机まわりの
   * ポケットやブースの断片が、周りの部屋の候補から漏れないようにするため。
   * 吸収の起点は元の割当だけ（吸収した区画からは連鎖させない） */
  const byI = new Map(F.map(f => [f.i, f]));
  const anchors = [...faceZone.entries()];
  for (const f of F) {
    if (faceZone.has(f.i) || excluded.has(f.i)) continue;
    if (f.area != null && f.area > 10) continue;
    let bz = -1, bd = 2.5;
    for (const [ai, az] of anchors) {
      const a = byI.get(ai); if (!a || a.cx == null) continue;
      const d = Math.hypot(a.cx - f.cx, a.cy - f.cy);
      if (d < bd) { bd = d; bz = az; }
    }
    if (bz >= 0 && zones[bz]) { zones[bz].faces.push(f.i); faceZone.set(f.i, bz); }
  }
  /* 6.6) 便所のブースの取り残し：中心の近さ（2.5m）では届かない、広い便所の端のブースは、扉でつながる便所の候補に入れる
   * （名前の無い 0.4〜3㎡ の区画で、扉の線がその区画と、便所の名前の候補に入った区画の、両方のふちから 25cm 以内にある時だけ。kaku_generation・2026-12-27） */
  {
    const edgeD = (x, y, P) => { let m = Infinity; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], dx = b[0] - a[0], dy = b[1] - a[1], q = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1))); m = Math.min(m, Math.hypot(a[0] + dx * q - x, a[1] + dy * q - y)); } return m; };
    const wc = [...faceZone.entries()].filter(([, z]) => zones[z] && /便所|トイレ|化粧室|WC/i.test(nkey(zones[z].name)));
    if (wc.length) for (const f of F) {
      if (faceZone.has(f.i) || excluded.has(f.i) || f.name || !(f.area >= 0.4 && f.area <= 3)) continue;
      if (J.texts.some(t => isRoomName(t.t) && !/便所|トイレ|化粧室|WC/i.test(nkey(t.t)) && inPoly(t.x, t.y, f.poly))) continue;
      const D = (doors || []).filter(d => d && d.c && d.m).map(d => [(d.c[0] + d.m[0]) / 2, (d.c[1] + d.m[1]) / 2]).filter(q => edgeD(q[0], q[1], f.poly) <= 0.25); if (!D.length) continue;
      const h = wc.find(([i]) => i !== f.i && D.some(q => edgeD(q[0], q[1], byI.get(i).poly) <= 0.25));
      if (h) { zones[h[1]].faces.push(f.i); zones[h[1]].area = Math.round((zones[h[1]].area + f.area) * 10) / 10; faceZone.set(f.i, h[1]); }
    }
  }
  /* 区画 f のふちが、同じ候補の区画と、線の無い所（40cm 以上）でつながっていないか */
  const gapFree = (f, L) => {
    const cross = (a, b, s) => { const o = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]), c = [s[0], s[1]], d = [s[2], s[3]]; return o(a, b, c) * o(a, b, d) <= 0 && o(c, d, a) * o(c, d, b) <= 0; };
    for (let i = 0; i < f.poly.length; i++) {
      const a = f.poly[i], b = f.poly[(i + 1) % f.poly.length], n = Math.hypot(b[0] - a[0], b[1] - a[1]); if (n < 0.4) continue;
      const nx = -(b[1] - a[1]) / n, ny = (b[0] - a[0]) / n; let run = 0;
      for (let q = 0.05; q < n; q += 0.1) {
        const p = [a[0] + (b[0] - a[0]) * q / n, a[1] + (b[1] - a[1]) * q / n];
        const free = [1, -1].some(k => { const u = [p[0] + nx * 0.3 * k, p[1] + ny * 0.3 * k], v = [p[0] - nx * 0.08 * k, p[1] - ny * 0.08 * k]; return !inPoly(u[0], u[1], f.poly) && L.some(g => g && inPoly(u[0], u[1], g.poly)) && !segs.some(s => cross(v, u, s)); });
        run = free ? run + 0.1 : 0; if (run >= 0.4) return false;
      }
    }
    return true;
  };
  /* 6.7) 自分の名前を持つ区画は、名前の違う部屋に入れない（2㎡未満の便所・PS・汚物処理などが、隣の廊下に寄せられていた。kaku_generation・2026-12-26）。
   * 使う名前：区画の中の文字（部屋の名前・PS・収納の CL）か、区画の名前（部屋の名前の物）。大きい区画の中に小さい区画がある時は、一番小さい区画の名前にする。
   * 名前の違う区画が2つ以上あるゾーンだけで、ゾーンの名前と違う名前の区画を抜き出す。名前の無い区画は動かさない（家具で切れた床かもしれないので） */
  {
    const live = F.filter(f => !excluded.has(f.i) && f.area >= 0.8 && f.area <= 200), own = ownNames(live, J.texts), key = nkey;
    /* 0.5〜3㎡ の区画に「洗面」「脱衣」とだけ書いてあって、違う名前の部屋の候補に入っている時も、自分の名前の部屋にする（寮の部屋の洗面。扉で仕切られた区画だけ。扉の無い手洗いの所は、便所の候補のまま） */
    for (const f of F) {
      if (excluded.has(f.i) || own.has(f.i) || !(f.area >= 0.5 && f.area <= 3)) continue;
      const T = J.texts.filter(t => inPoly(t.x, t.y, f.poly)), w = T.find(t => /^(洗面|脱衣|洗面脱衣)$/.test(nkey(t.t))); if (!w || T.some(t => t !== w && isRoomName(t.t))) continue;
      const z = zones[faceZone.get(f.i)]; if (!z || !z.name || z.faces.length < 2 || /洗面|脱衣/.test(z.name)) continue;
      if (!gapFree(f, z.faces.filter(i => i !== f.i).map(i => byI.get(i)))) continue;
      own.set(f.i, [w.t]); live.push(f);
    }
    const add = f => { zones.push({ name: own.get(f.i)[0], faces: [f.i], area: Math.round(f.area * 10) / 10, x: Math.round(f.cx * 100) / 100, y: Math.round(f.cy * 100) / 100 }); faceZone.set(f.i, zones.length - 1); };
    /* どの候補にも入らなかった区画でも、名前があれば候補にする（壁の線が1本ずつ離れていて家具と見られた図面・2㎡未満の収納など） */
    for (const f of live) if (own.has(f.i) && !faceZone.has(f.i)) add(f);
    zones.slice().forEach(z => {
      const L = z.faces.filter(i => own.has(i)); if (!L.length) return;
      /* 名前の無い候補（天井高・仕上げの注記を名前の代わりにした物も）は、その床の半分以上が1つの名前の区画なら、その名前にする */
      if (!z.name || NOTE_RE.test(z.name) || classify(z.name) === 'ch') {
        const all = z.faces.reduce((t, i) => t + (+byI.get(i).area || 0), 0), top = L.slice().sort((a, b) => byI.get(b).area - byI.get(a).area)[0];
        if (byI.get(top).area >= all * 0.5) z.name = own.get(top)[0];
      }
      if (z.faces.length < 2) return;
      const zn = key(z.name), out = L.filter(i => !own.get(i).some(n => key(n) === zn)); if (!out.length) return;
      if (out.length === z.faces.length) out.shift();   // 全部は抜かない
      const by = new Map(); out.forEach(i => { const k = key(own.get(i)[0]); if (!by.has(k)) by.set(k, []); by.get(k).push(i); });
      for (const [, I] of by) for (const i of I) { const f = byI.get(i); z.faces = z.faces.filter(q => q !== i); z.area = Math.max(0, Math.round((z.area - f.area) * 10) / 10); add(f); }
    });
  }
  /* 区画が入らないゾーンは、広い開けた場所の目印としてだけ残す（20㎡以上）。
   * 件数の上限（60）は区画なしゾーンにだけ効かせ、区画が入ったゾーンは
   * 上限で切り捨てない（実図面では区画ありゾーンだけで60を超えるため） */
  const withFaces = zones.filter(z => z.faces.length);
  const noFaces = zones.filter(z => !z.faces.length && z.area >= 20)
    .sort((a, b) => b.area - a.area).slice(0, Math.max(0, 60 - withFaces.length));
  return [...withFaces, ...noFaces]
    .sort((a, b) => ((b.faces.length > 0) - (a.faces.length > 0)) || ((b.name !== '') - (a.name !== '')) || (b.area - a.area));
}

/* 線でゾーンを分ける：区画の中心が線のどちら側にあるかで分ける。
 * faces: [{i, cx, cy}]、pts: [[x,y],...]（2点以上）。戻り値 [Aの i一覧, Bの i一覧] */
export function splitFacesByLine(faces = [], pts = []) {
  if (!pts || pts.length < 2) return [(faces || []).map(f => f.i), []];
  const side = (x, y) => {
    let best = null, bd = Infinity;
    for (let k = 0; k < pts.length - 1; k++) {
      const [ax, ay] = pts[k], [bx, by] = pts[k + 1];
      const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy || 1;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / L2));
      const px = ax + dx * t, py = ay + dy * t, d = Math.hypot(x - px, y - py);
      if (d < bd) { bd = d; best = dx * (y - ay) - dy * (x - ax); }
    }
    return (best || 0) >= 0 ? 0 : 1;
  };
  const A = [], B = [];
  (faces || []).forEach(f => { (side(f.cx, f.cy) === 0 ? A : B).push(f.i); });
  return [A, B];
}

const inPoly = (x, y, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
const nkey = t => String(t || '').normalize('NFKC').replace(/\s+/g, '').toUpperCase();
/* 区画の自分の名前：区画の中の文字（部屋の名前・PS・収納の CL。大きい区画の中に小さい区画がある時は、一番小さい区画の物）か、区画の名前（部屋の名前の物）。区画の番号 → 名前の並び */
function ownNames(live, texts) {
  const own = new Map();
  for (const t of texts) {
    const n = nkey(t.t); if (!(isRoomName(t.t) || SHAFT_RE.test(n)) || SKIP_NAMES.has(t.t)) continue;
    let ff = null; for (const f of live) if ((!ff || f.area < ff.area) && inPoly(t.x, t.y, f.poly)) ff = f;
    if (!ff || SHAFT_RE.test(n) && ff.area > (n === 'SK' ? 3 : 10)) continue;
    if (!own.has(ff.i)) own.set(ff.i, []); own.get(ff.i).push(t.t);
  }
  for (const f of live) if (!own.has(f.i) && f.name && isRoomName(f.name) && !SKIP_NAMES.has(f.name)) own.set(f.i, [f.name]);
  return own;
}
/* 候補を作った後に足した区画（補足区画など）の仕上げ（kaku_generation・2026-12-26）：
 * 1. どの候補にも入っていない、名前のある区画を候補に足す（家具と見られて区画に出ていなかった浴室など）
 * 2. ほかの区画の中に書いてある部屋の名前を、隣の区画の名前から外す（「洗面脱衣室・浴室」→「洗面脱衣室」。浴室の区画が後からできた時）
 * 「区画ではない」にした区画（off）・表や表題欄（marks）は見ない。戻り：{ zones, faces, added: [区画の番号], renamed: [区画の番号] } */
const APPLIANCE = /^(冷蔵庫|冷凍庫|冷凍冷蔵庫|洗濯機|乾燥機|食洗機|製氷機|コピー機|複合機|自販機|自動販売機|金庫|券売機)[0-9]*$/;   // 部屋の名前の字がほかに無ければ、そのまま（食品工場の「冷蔵庫」は部屋）
const WC_NAME = /^(男子|女子|男|女|来客用?|多目的|身障者)?(便所|トイレ|WC|手洗い?)$/i;
export function nameLate({ zones = [], faces = [], texts = [], off = {}, marks = null, fixtures = [] } = {}) {
  /* 4. 40㎡ を超える部屋に便所の名前だけが付いていて、中に便器も小便器も無い時は、入口の所に書いてある隣の便所の名前（待合室に「男子トイレ」）。名前を外す */
  const wcC = (fixtures || []).filter(x => x && x.b && /^(toilet|urinal)$/.test(x.t)).map(x => [(x.b[0] + x.b[2]) / 2, (x.b[1] + x.b[3]) / 2]), wrong = new Set((faces || []).filter(f => f && f.poly && f.area > 40 && f.name && String(f.name).split('・').every(n => WC_NAME.test(nkey(n))) && !wcC.some(c => inPoly(c[0], c[1], f.poly))).map(f => f.i));
  /* 5. 便所の候補に、便器の無い 40㎡ を超える区画が一緒に入っている時は、その区画を別の候補に分ける（待合室と、その奥の「女子トイレ」） */
  { const byI = new Map((faces || []).filter(Boolean).map(f => [f.i, f])), Zn = [], got = [];
    for (const z of zones || []) { const big = WC_NAME.test(nkey(z.name)) && (z.faces || []).length > 1 ? z.faces.filter(i => { const f = byI.get(i); return f && f.poly && f.area > 40 && !wcC.some(c => inPoly(c[0], c[1], f.poly)); }) : [];
      if (!big.length || big.length === z.faces.length) { Zn.push(z); continue; }
      const rest = z.faces.filter(i => !big.includes(i)); Zn.push({ ...z, faces: rest, area: Math.round(rest.reduce((a, i) => a + ((byI.get(i) || {}).area || 0), 0) * 10) / 10 });
      for (const i of big) { const f = byI.get(i); got.push(i); Zn.push({ name: f.name && !WC_NAME.test(nkey(f.name)) ? f.name : '', faces: [i], area: Math.round(f.area * 10) / 10, x: Math.round(f.cx * 100) / 100, y: Math.round(f.cy * 100) / 100 }); } }
    if (got.length) { const o = nameLate({ zones: Zn, faces, texts, off, marks, fixtures }); return { ...o, renamed: [...new Set([...got, ...o.renamed])] }; } }
  if (wrong.size) { const o = nameLate({ zones: zones.map(z => ((z.faces || []).some(i => wrong.has(i)) && z.name && WC_NAME.test(nkey(z.name)) ? { ...z, name: '' } : z)), faces: faces.map(f => (f && wrong.has(f.i) ? { ...f, name: '' } : f)), texts: (texts || []).filter(t => !(t && WC_NAME.test(nkey(t.t)) && faces.some(f => f && wrong.has(f.i) && inPoly(t.x, t.y, f.poly)))), off, marks }); return { ...o, renamed: [...new Set([...wrong, ...o.renamed])] }; }
  const out = i => { const m = marks && (marks[i] || marks[String(i)]); return !!(off && off[i]) || !!(m && m.s === 'out' && /^(table|title|frame)$/.test(m.type)); };
  const live = (faces || []).filter(f => f && f.poly && f.poly.length >= 3 && !out(f.i) && f.area >= 0.8 && f.area <= 200), J = joinTexts(texts || []), own = ownNames(live, J.texts);
  const inZone = new Set((zones || []).flatMap(z => z.faces || [])), add = live.filter(f => own.has(f.i) && !inZone.has(f.i) && J.texts.some(t => own.get(f.i).includes(t.t) && inPoly(t.x, t.y, f.poly)));   // 後から足すのは、文字が中にある区画だけ
  const Z = add.map(f => ({ name: own.get(f.i)[0], faces: [f.i], area: Math.round(f.area * 10) / 10, x: Math.round(f.cx * 100) / 100, y: Math.round(f.cy * 100) / 100 })), renamed = [];
  /* 名前の文字が、その区画の中に無く、ほかの区画の中にだけある時に外す。全部は外さない */
  const at = new Map(); for (const t of J.texts) { let ff = null; for (const f of live) if ((!ff || f.area < ff.area) && inPoly(t.x, t.y, f.poly)) ff = f; if (ff) { const k = nkey(t.t); if (!at.has(k)) at.set(k, new Set()); at.get(k).add(ff.i); } }
  const whole = new Set(); for (const t of J.texts) if (String(t.t).includes('・')) for (const f of live) if (f.name && nkey(f.name) === nkey(t.t) && inPoly(t.x, t.y, f.poly)) whole.add(f.i + '|' + nkey(t.t));   // 「洗面・ランドリー」と続けて書いてある名前は分けない
  const G = (faces || []).map(f => { const p = String((f && f.name) || '').split('・'); if (p.length < 2) return f; if (whole.has(f.i + '|' + nkey(f.name))) return f; const keep = p.filter(n => { const h = at.get(nkey(n)); return !h || h.has(f.i); }); if (!keep.length || keep.length === p.length) return f; renamed.push(f.i); return { ...f, name: keep.join('・') }; });
  /* 3. 名前の無い 1〜12㎡ の部屋に「洗面」「脱衣」とだけ書いてある時は、それを部屋の名前にする（器具の札と見て名前にしていなかった） */
  const wash = new Map(); for (const t of J.texts) { const s = String(t.t || '').normalize('NFKC').replace(/\s/g, ''); if (!/^(洗面|脱衣|洗面脱衣)$/.test(s)) continue; let ff = null; for (const f of live) if ((!ff || f.area < ff.area) && inPoly(t.x, t.y, f.poly)) ff = f;
    /* 洗面台の箱の上に書いてある時は、箱の所だけ区画の形が欠けている：形の外枠の中で、20cm 以内にふちがある区画 */
    if (!ff) ff = live.find(f => { const xs = f.poly.map(p => p[0]), ys = f.poly.map(p => p[1]); if (t.x < Math.min(...xs) || t.x > Math.max(...xs) || t.y < Math.min(...ys) || t.y > Math.max(...ys)) return false;
      return f.poly.some((a, k) => { const b = f.poly[(k + 1) % f.poly.length], dx = b[0] - a[0], dy = b[1] - a[1], q = Math.max(0, Math.min(1, ((t.x - a[0]) * dx + (t.y - a[1]) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(a[0] + dx * q - t.x, a[1] + dy * q - t.y) <= 0.2; }); });
    if (ff && !ff.name && ff.area >= 1 && ff.area <= 12) wash.set(ff.i, s); }
  const Zs = (Z.length ? [...zones, ...Z] : zones).map(z => { if (z.name) return z; const k = (z.faces || []).find(i => wash.has(i)); return k == null || (z.faces || []).some(i => (faces.find(f => f.i === i) || {}).name) ? z : { ...z, name: wash.get(k) }; });
  /* 6. 名前の無い区画・家具や家電の札（「受付カウンター」「冷蔵庫」）だけが名前になっている区画の中に、部屋の名前の字があれば、それを名前にする（後からまとめた区画は番号が新しく、名前の提案が付いていない・2026-12-27） */
  const inName = new Map(); for (const f of live) { const nm = cleanRoomName(f.name); if (nm && !APPLIANCE.test(nkey(nm))) continue;
    const u = [...new Set(J.texts.filter(t => isRoomName(t.t) && !isLabelName(t.t) && !SKIP_NAMES.has(t.t) && !SHAFT_RE.test(nkey(t.t)) && at.get(nkey(t.t)) && at.get(nkey(t.t)).has(f.i) && inPoly(t.x, t.y, f.poly)).map(t => t.t))]; if (u.length && u.length <= 2 && !(f.name && u.join('・') === f.name)) inName.set(f.i, u.join('・')); }
  const named = new Set(); Zs.forEach((z, n) => { if (z.name && !(zones[n] || {}).name && n < (zones || []).length) (z.faces || []).forEach(i => { if (wash.has(i)) named.add(i); }); });
  const G2 = named.size || inName.size ? G.map(f => (named.has(f.i) ? { ...f, name: wash.get(f.i) } : inName.has(f.i) ? { ...f, name: inName.get(f.i) } : f)) : G;
  return { zones: Z.length || named.size ? Zs : zones, faces: renamed.length || named.size || inName.size ? G2 : faces, added: add.map(f => f.i), renamed: [...new Set([...renamed, ...named, ...inName.keys()])] };
}

/* 部屋のすぐ外に、部屋の名前と天井の高さが並べて書いてある時（窓の外の「待合室　CH:2980」）、名前の無い区画の「名前の候補」（guess）と天井高にする（kaku_generation・2026-12-27）。
 * 名前と CH の字が横に並んでいて（上下 30cm・4m 以内）、どちらもどの区画の中にも無く、区画のふちから 1.3m 以内。そういう見出しが区画のまわり 3m に2つ以上ある時は決めない（上の図の見出しと下の図の見出し）。
 * 戻り：{ 区画の番号: { guess, ch } } */
export function nameNear({ faces = [], texts = [], off = {}, marks = null } = {}) {
  const out = i => { const m = marks && (marks[i] || marks[String(i)]); return !!(off && off[i]) || !!(m && m.s === 'out'); }, J = joinTexts(texts || []).texts, P = (faces || []).filter(f => f && f.poly && f.poly.length >= 3 && f.area <= 200), live = P.filter(f => !out(f.i) && f.area >= 2), r = {};
  const inAny = t => live.some(f => inPoly(t.x, t.y, f.poly)), dist = (t, f) => { let d = 1e9; f.poly.forEach((a, k) => { const b = f.poly[(k + 1) % f.poly.length], dx = b[0] - a[0], dy = b[1] - a[1], q = Math.max(0, Math.min(1, ((t.x - a[0]) * dx + (t.y - a[1]) * dy) / (dx * dx + dy * dy || 1))); d = Math.min(d, Math.hypot(a[0] + dx * q - t.x, a[1] + dy * q - t.y)); }); return d; };
  const CH = J.map(t => { const m = /^[※(（]*(?:CH|天井高)[=:≒≈]*([1-5][,.]?\d{1,3})(?:mm)?[)）]*$/i.exec(nkey(t.t)); if (!m) return null; let v = +m[1].replace(',', ''); if (v > 100) v /= 1000; return v >= 1.5 && v <= 5 ? { x: t.x, y: t.y, v } : null; }).filter(t => t && !inAny(t));
  if (!CH.length) return r;
  const H = []; for (const t of J) { if (!isRoomName(t.t) || SKIP_NAMES.has(t.t) || SHAFT_RE.test(nkey(t.t)) || inAny(t)) continue; const c = CH.filter(c => Math.abs(c.y - t.y) <= 0.3 && Math.abs(c.x - t.x) <= 4).sort((a, b) => Math.abs(a.x - t.x) - Math.abs(b.x - t.x))[0]; if (c) H.push({ t, c }); }
  for (const f of live) { if (f.name || f.guess || f.area < 8) continue; const h = H.map(h => ({ h, d: Math.min(dist(h.t, f), dist(h.c, f)) })).filter(o => o.d <= 3);
    if (h.length !== 1 || h[0].d > 1.3 || live.some(g => g !== f && Math.min(dist(h[0].h.t, g), dist(h[0].h.c, g)) < h[0].d && g.area >= 8)) continue;
    r[f.i] = { guess: h[0].h.t.t, ch: h[0].h.c.v }; }
  return r;
}

/* 札の点（cx・cy。番号と名前を出す所で、「ほかの区画の中に入っているか」の見分けにも使う）が、形の外にある区画は、中へ移す。
 * 札は角の点の平均なので、L字の部屋や、後からまとめた区画では外に出る（45㎡ の部屋の名前が 5m 離れた隣の部屋に出ていた。バグ探し・2026-12-30） */
export function fixLabels(faces = []) {
  let n = 0; const F = faces.map(f => { if (!f || !f.poly || f.poly.length < 3 || inPoly(f.cx, f.cy, f.poly)) return f; const c = labelPt(f.poly, [f.cx, f.cy]); if (!c) return f; n++; return { ...f, cx: Math.round(c[0] * 1000) / 1000, cy: Math.round(c[1] * 1000) / 1000 }; });
  return n ? F : faces;
}
/* 札の点：形の中で、ふちから 1.2m（狭い部屋は、いちばん広い所の7割）離れた点のうち、near にいちばん近い所 */
export function labelPt(P, near) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; P.forEach(p => { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }); if (!(x1 > x0) || !(y1 > y0)) return null;
  const dist = (x, y) => { let m = Infinity; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[j], b = P[i], dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy, t = l ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / l)) : 0; m = Math.min(m, Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy)); } return m; };
  for (const n of [28, 84]) { const sx = (x1 - x0) / n, sy = (y1 - y0) / n, L = []; for (let x = x0 + sx / 2; x < x1; x += sx) for (let y = y0 + sy / 2; y < y1; y += sy) if (inPoly(x, y, P)) L.push([x, y, dist(x, y)]); if (!L.length) continue;   // 細い区画は、細かい目でもう一度探す
    const need = Math.min(1.2, Math.max(...L.map(q => q[2])) * 0.7); let best = null, bd = Infinity; for (const q of L) { if (q[2] < need) continue; const d = near && Number.isFinite(near[0]) ? Math.hypot(q[0] - near[0], q[1] - near[1]) : -q[2]; if (d < bd) { bd = d; best = q; } } return [best[0], best[1]]; }
  return null;
}

/* 名前の違う部屋・壁の向こうの部屋が、1つの候補に入っているのを分ける（担当表44番・2026-12-31）。
 * 候補を作った後に、切れ端をまとめたり名前を付けたりして区画が変わるので、最後にもう一度見る（「ランドリー」が「WC」の候補に入ったままだった）。
 * 分けるのは、線の無い所（40cm 以上。扉は閉まっている物として見る）でつながっていない区画だけ：
 *   1. 候補と違う名前の区画（0.8㎡ 以上）。同じ名前でも、それぞれに名前の書いてある 3㎡ 以上の部屋（2つある「BEDROOM」。廊下・便所・階段は別）
 *   2. 名前の無い 3㎡ 以上の区画（廊下の候補に入っていた、寮の浴室や 35㎡ の部屋）。便所の候補（ブースと手洗いの所）・階段の候補・器具が半分以上を占める区画（浴槽の所）は分けない。
 *      廊下の候補では、器具の無い幅 2.5m 以下の区画も、廊下の続きと見て分けない
 *   3. 便所の名前でない候補（洗面所・浴室・廊下・用具庫）の中の、便器が1つだけある 6㎡ までの区画（担当表46番）。洗面所の中のガラスのトイレ、廊下の候補に入っていたユニットバスなど。
 *      小便器のある候補と、部屋の名前が無くて便器が2つ以上ある候補（名前の無い便所のブース）は分けない（CH2400・床：〜 のような注記は、部屋の名前ではない）。ただし浴槽のある候補からは分ける
 * 人が直した候補（fixed）は変えない。戻り：{ zones, parted: [分けた区画の番号] } */
const HALL_RE = /廊下|通路|ホール|HALL|CORRIDOR|ロビー|前室/i, WC_RE = /便所|トイレ|化粧室|手洗|WC|TOILET|RESTROOM|LAVATORY/i, STAIR_RE = /階段|STAIR|EV|エレベ/i;
export function partZones({ zones = [], faces = [], texts = [], segs = [], open = {}, off = {}, marks = null, fixtures = [] } = {}, id = null) {
  const out = i => { const m = marks && (marks[i] || marks[String(i)]); return !!(off && off[i]) || !!(m && m.s === 'out'); }, byI = new Map((faces || []).filter(f => f && f.poly && f.poly.length >= 3).map(f => [f.i, f]));
  const T = joinTexts(texts || []).texts.filter(t => isRoomName(t.t) && !isLabelName(t.t) && !SKIP_NAMES.has(t.t) && !SHAFT_RE.test(nkey(t.t))), all = [...byI.values()], loose = T.filter(t => !all.some(f => inPoly(t.x, t.y, f.poly)));
  /* 家具の上に書いた名前（ベッドの上の「BEDROOM」）：区画の穴の中にある字。16方向に 2.5m まで見て、最初に当たる区画がほとんど同じ物 */
  const over = new Map(); for (const t of loose) { const hit = new Map(); for (let k = 0; k < 16; k++) { const c = Math.cos(k * Math.PI / 8), s = Math.sin(k * Math.PI / 8); for (let r = 0.1; r <= 2.5; r += 0.1) { const f = all.find(f => inPoly(t.x + c * r, t.y + s * r, f.poly)); if (f) { hit.set(f.i, (hit.get(f.i) || 0) + 1); break; } } }
    const top = [...hit.entries()].sort((a, b) => b[1] - a[1])[0]; if (top && top[1] >= 14 && !over.has(top[0])) over.set(top[0], t.t); }
  const nameOf = f => (f.name ? String(f.name).split('・').filter(n => isRoomName(n) && !isLabelName(n)) : over.has(f.i) ? [over.get(f.i)] : []), same = (a, b) => { a = nkey(a); b = nkey(b); return !!a && !!b && (a.includes(b) || b.includes(a)); };
  const narrow = f => { let w = Infinity; f.poly.forEach((a, i) => { const b = f.poly[(i + 1) % f.poly.length], n = Math.hypot(b[0] - a[0], b[1] - a[1]); if (n < 0.3) return; const c = (b[0] - a[0]) / n, s = (b[1] - a[1]) / n, V = f.poly.map(p => p[1] * c - p[0] * s); w = Math.min(w, Math.max(...V) - Math.min(...V)); }); return w <= 2.5; };
  const inside = f => (fixtures || []).filter(x => x && x.b && x.t !== 'other' && inPoly((x.b[0] + x.b[2]) / 2, (x.b[1] + x.b[3]) / 2, f.poly)), size = x => Math.abs((x.b[2] - x.b[0]) * (x.b[3] - x.b[1]));
  const parted = [], Z = [], late = [];
  const doorsOf = f => (open[f.i] || []).filter(r => r && r.ty === 'd' && r.a && r.b).map(r => [r.a[0], r.a[1], r.b[0], r.b[1]]);
  for (const z of zones || []) {
    const L = (z.faces || []).filter(i => byI.has(i) && !out(i)).map(i => byI.get(i)); Z.push(z); if (z.fixed || L.length < 2) continue;
    /* 線の無い所でつながっている区画どうしを1組にする */
    const box = f => { const xs = f.poly.map(p => p[0]), ys = f.poly.map(p => p[1]); return [Math.min(...xs) - 0.35, Math.min(...ys) - 0.35, Math.max(...xs) + 0.35, Math.max(...ys) + 0.35]; }, B = L.map(box), g = L.map((_, k) => k), root = k => (g[k] === k ? k : (g[k] = root(g[k])));
    const near = (i, j) => !(i === j || root(i) === root(j) || B[i][2] < B[j][0] || B[j][2] < B[i][0] || B[i][3] < B[j][1] || B[j][3] < B[i][1]), link = S => L.forEach((f, i) => L.forEach((h, j) => { if (near(i, j) && joined(f, [h], S, [...doorsOf(f), ...doorsOf(h)])) g[root(i)] = root(j); }));
    link(segs);
    /* タイルの目地で切れているだけの所（外のテラスの端の1列）は、つながっている物とする（担当表45番） */
    if (L.some((_, k) => root(k) !== root(0))) { const J = tileJoints(segs, [Math.min(...B.map(b => b[0])), Math.min(...B.map(b => b[1])), Math.max(...B.map(b => b[2])), Math.max(...B.map(b => b[3]))]); if (J.size) link(segs.filter(s => !J.has(s))); }
    const by = new Map(); L.forEach((f, k) => { const r = root(k); if (!by.has(r)) by.set(r, []); by.get(r).push(f); }); if (by.size < 2) continue;
    const zn = zoneLabel(z), zk = nkey(zn), G = [...by.values()].map(F => ({ F, area: F.reduce((t, f) => t + f.area, 0), names: [...new Set(F.flatMap(nameOf))] }));
    const kin = G.filter(c => zn && c.names.some(n => same(n, zn))), main = (kin.length ? kin : G).reduce((p, q) => (q.area > p.area ? q : p)), fixedKind = HALL_RE.test(zn) || WC_RE.test(zk) || STAIR_RE.test(zk);
    const Xz = L.flatMap(inside), nWC = Xz.filter(x => x.t === 'toilet').length, room = !!zn && isRoomName(zn) && !isLabelName(zn) && !NOTE_RE.test(zn);
    const wcRoom = c => { const X = c.F.flatMap(inside); return !WC_RE.test(zk) && !STAIR_RE.test(zk) && c.area >= 0.8 && c.area <= 6 && X.filter(x => x.t === 'toilet').length === 1 && !Xz.some(x => x.t === 'urinal') && (room || nWC === 1 || Xz.some(x => x.t === 'bath' && !X.includes(x))); };
    const go = G.filter(c => { if (c === main) return false;
      if (wcRoom(c)) return true;
      if (kin.includes(c)) return c.area >= 3 && !fixedKind;
      if (zn && c.names.length) return c.area >= 0.8;
      if (c.names.length || c.F.some(f => f.name) || c.area < 3 || WC_RE.test(zk) || STAIR_RE.test(zk)) return false;
      const X = c.F.flatMap(inside); return !(X.some(x => size(x) >= 0.5 * c.area) || HALL_RE.test(zn) && !X.length && c.F.every(narrow)); });
    if (!go.length) continue;
    const S = new Set(go.flatMap(c => c.F.map(f => f.i))), sum = I => Math.round(I.reduce((t, i) => t + (byI.has(i) ? byI.get(i).area : 0), 0) * 10) / 10, keep = z.faces.filter(i => !S.has(i)); Z[Z.length - 1] = { ...z, faces: keep, area: sum(keep) };
    for (const c of go) { const I = c.F.map(f => f.i), f = c.F.reduce((p, q) => (q.area > p.area ? q : p)); parted.push(...I); const o = { ...(id ? { id: id(), fixed: false } : {}), name: c.names.slice(0, 2).join('・') || (wcRoom(c) && !c.F.some(f => (fixtures || []).some(x => x && x.b && x.t === 'bath' && tubIn(x.b, f.poly))) ? 'トイレ' : ''), faces: I, area: sum(I), x: f.cx, y: f.cy }; (o.name ? Z : late).push(o); }
  }
  /* 壁の向こうの小さい床（窓の内側の細い帯・入口のくぼみ）が離れた部屋の候補に入っているのを、線1本で接している部屋の候補へ移す（担当表45番）。
   * 名前の無い 3㎡ 未満の区画で、自分の候補の区画とはつながっても接してもいず、3倍以上広い1つの区画に、まわりの4割以上で接している物だけ */
  const Y = (parted.length ? [...Z, ...late] : zones || []).map(z => ({ z, I: z.faces || [] })), moved = [], tot = I => Math.round(I.reduce((t, i) => t + (byI.has(i) ? byI.get(i).area : 0), 0) * 10) / 10;
  for (const y of Y) {
    if (y.z.fixed) continue; const L = y.I.filter(i => byI.has(i) && !out(i)).map(i => byI.get(i)); if (L.length < 2) continue;
    const top = L.reduce((p, q) => (q.area > p.area ? q : p)); if (!top.name && top.area < 3) continue;   // 切れ端どうしの候補は見ない
    for (const f of L) {
      if (f === top || f.name || f.area >= 3 || f.area < 0.3) continue; const c = touching(f, all.filter(g => g !== f && !out(g.i))), rest = L.filter(g => g !== f && y.I.includes(g.i)); if (rest.some(g => c.has(g.i))) continue;
      const [g, len] = [...c].sort((p, q) => q[1] - p[1])[0] || []; if (g == null || len < 0.4 * c.per || byI.get(g).area < 3 * f.area || joined(f, rest, segs, doorsOf(f))) continue;
      const to = Y.find(o => o !== y && !o.z.fixed && o.I.includes(g)); if (!to) continue;
      y.I = y.I.filter(i => i !== f.i); to.I = to.I.includes(f.i) ? to.I : [...to.I, f.i]; moved.push(f.i);
    }
  }
  return { zones: moved.length ? Y.map(({ z, I }) => (I === z.faces || !z.faces ? z : { ...z, faces: I, area: tot(I) })) : parted.length ? Y.map(y => y.z) : zones, parted, moved };
}
/* 区画 f のふちに、線1本（5cm まで）で接している区画と、その長さ。per：f のまわりの長さ */
function touching(f, L) {
  const M = new Map(), xs = f.poly.map(p => p[0]), ys = f.poly.map(p => p[1]), near = L.filter(g => { const X = g.poly.map(p => p[0]), Y = g.poly.map(p => p[1]); return Math.max(...X) >= Math.min(...xs) - 0.1 && Math.min(...X) <= Math.max(...xs) + 0.1 && Math.max(...Y) >= Math.min(...ys) - 0.1 && Math.min(...Y) <= Math.max(...ys) + 0.1; }); M.per = 0;
  f.poly.forEach((a, k) => { const b = f.poly[(k + 1) % f.poly.length], n = Math.hypot(b[0] - a[0], b[1] - a[1]); M.per += n; if (n < 0.05) return; const nx = -(b[1] - a[1]) / n, ny = (b[0] - a[0]) / n;
    for (let t = 0.05; t < n; t += 0.1) for (const s of [1, -1]) { const x = a[0] + (b[0] - a[0]) * t / n + nx * s * 0.05, y = a[1] + (b[1] - a[1]) * t / n + ny * s * 0.05; if (inPoly(x, y, f.poly)) continue; const g = near.find(g => inPoly(x, y, g.poly)); if (g) M.set(g.i, (M.get(g.i) || 0) + 0.1); } });
  return M;
}
/* 範囲 B の中の、タイルの目地の線（縦・横の線だけ）。次が全部そろった線：
 *   ・同じ長さだけ並ぶ平行な線が、同じ間（20cm〜1m・ちがい 12% まで）であと2本ある（両どなり、または片側に続けて2本）
 *   ・直角の線が3本以上、同じ間で、1本のままこの線の両側へ間の半分以上突き抜けている（壁の線は、両側の部屋の目地がそこで止まるので当たらない）
 * 戻り：目地の線の Set（segs の中の物そのもの） */
export function tileJoints(segs = [], B = null) {
  const R = new Set(), T = 0.004, V = [new Map(), new Map()];   // V[0]＝縦の線（位置＝x）、V[1]＝横の線（位置＝y）
  for (const s of segs || []) { if (!s) continue; const dx = Math.abs(s[2] - s[0]), dy = Math.abs(s[3] - s[1]), k = dx <= T && dy >= 0.3 ? 0 : dy <= T && dx >= 0.3 ? 1 : -1; if (k < 0) continue; const at = (s[k] + s[k + 2]) / 2, a = Math.min(s[1 - k], s[3 - k]), b = Math.max(s[1 - k], s[3 - k]);
    if (B && (at < B[k] || at > B[k + 2] || b < B[1 - k] || a > B[3 - k])) continue; const q = Math.round(at / 0.01); if (!V[k].has(q)) V[k].set(q, { at, R: [], S: [] }); const o = V[k].get(q); o.R.push([a, b]); o.S.push(s); }
  const L = V.map(M => [...M.values()].map(o => { const r = []; o.R.sort((p, q) => p[0] - q[0]).forEach(([a, b]) => { const t = r[r.length - 1]; if (t && a <= t[1] + 0.15) t[1] = Math.max(t[1], b); else r.push([a, b]); }); return { ...o, r }; }).sort((p, q) => p.at - q.at));   // 家具で途切れた目地は 15cm までつなぐ
  if (L[0].length < 3 || L[1].length < 3) return R;
  const has = (o, a, b) => o.r.some(q => Math.min(q[1], b) - Math.max(q[0], a) >= 0.8 * (b - a)), eq = (p, q) => Math.abs(p - q) <= 0.12 * Math.max(p, q);
  for (const k of [0, 1]) for (const o of L[k]) for (const s of o.S) {   // 調べる線は、つなぐ前の物（その先の浴槽の線とつながると、長さが合わなくなる）
    const a = Math.min(s[1 - k], s[3 - k]), b = Math.max(s[1 - k], s[3 - k]);
    if (b - a < 0.6 || o.S.some(t => t !== s && Math.min(b, Math.max(t[1 - k], t[3 - k])) - Math.max(a, Math.min(t[1 - k], t[3 - k])) > 0.5)) continue;   // 目地の上に、もう1本線を重ねてある所（方眼の上に描いた壁など）は使わない
    const P = L[k].filter(q => q !== o && Math.abs(q.at - o.at) <= 2.1 && has(q, a, b)).map(q => q.at - o.at), up = P.filter(d => d >= 0.2 && d <= 1), dn = P.filter(d => d <= -0.2 && d >= -1).map(d => -d);
    const step = up.find(d => dn.some(e => eq(d, e)) || P.some(e => e > d && eq(e - d, d))) || dn.find(d => P.some(e => -e > d && eq(-e - d, d))); if (!step) continue;
    const C = L[1 - k].filter(q => q.at > a && q.at < b && q.R.some(r => r[0] <= o.at - step / 2 && r[1] >= o.at + step / 2)).map(q => q.at);
    if (C.some((c, i) => i && C[i + 1] != null && c - C[i - 1] >= 0.2 && C[i + 1] - c <= 1 && eq(c - C[i - 1], C[i + 1] - c))) R.add(s);
  }
  return R;
}
/* 造り付けの浴槽（湯口のある温泉。js/fixextra.js の built）と、その洗い場を1つの候補にする（担当表45番）。
 * 壁の向こうの室内の浴室と1つの候補になっていたり、名前の書いてある洗い場（「屋外温泉」）と別の候補になっていた。
 *   浴槽の区画：浴槽が半分以上入っていて、区画の半分以上が浴槽の物
 *   洗い場：浴槽のふちから 22cm まで（ふちの石の幅。壁は 26cm 以上あった）の所に、辺の 1/4 以上並んでいる、候補に入っている区画
 * どれかが浴室・温泉の名前の候補の物なら、その候補へ。無ければ名前の無い候補にする。人が直した候補は変えない。戻り：{ zones, tubs: [組にした区画の番号の並び] } */
const TUB_RE = /温泉|露天|浴|風呂|BATH/i, RIM = 0.22;
export function tubZones({ zones = [], faces = [], fixtures = [], off = {} } = {}, id = null) {
  const F = (faces || []).filter(f => f && f.poly && f.poly.length >= 3), byI = new Map(F.map(f => [f.i, f])), live = f => !(off && off[f.i]), tubs = []; let Z = zones || [];
  const at = (x, y) => F.find(f => inPoly(x, y, f.poly)), sum = I => Math.round(I.reduce((t, i) => t + (byI.has(i) ? byI.get(i).area : 0), 0) * 10) / 10;
  for (const x of fixtures || []) {
    if (!x || !x.b || !x.built || x.off) continue; const b = [Math.min(x.b[0], x.b[2]), Math.min(x.b[1], x.b[3]), Math.max(x.b[0], x.b[2]), Math.max(x.b[1], x.b[3])], w = b[2] - b[0], h = b[3] - b[1], N = 20, own = new Map(), side = new Map();
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { const f = at(b[0] + w * (i + 0.5) / N, b[1] + h * (j + 0.5) / N); if (f) own.set(f, (own.get(f) || 0) + 1 / N / N); }
    for (const [ox, oy, ux, uy, l] of [[b[0], b[1], -1, 0, h], [b[2], b[1], 1, 0, h], [b[0], b[1], 0, -1, w], [b[0], b[3], 0, 1, w]]) { const H = new Map(), M = 40; for (let i = 0; i < M; i++) { const t = l * (i + 0.5) / M; for (let d = 0.01; d <= RIM; d += 0.01) { const f = at(ox + ux * d + (ux ? 0 : t), oy + uy * d + (ux ? t : 0)); if (f) { H.set(f, (H.get(f) || 0) + 1 / M); break; } } } H.forEach((v, f) => side.set(f, Math.max(side.get(f) || 0, v))); }
    const zoneOf = i => Z.find(z => (z.faces || []).includes(i)), tub = [...own].filter(([f, v]) => v >= 0.5 && v * w * h >= 0.5 * f.area && live(f)).map(e => e[0]), wash = [...side].filter(([f, v]) => v >= 0.25 && !tub.includes(f) && live(f) && zoneOf(f.i)).map(e => e[0]);
    const G = [...tub, ...wash].map(f => f.i), from = [...new Set(G.map(zoneOf).filter(Boolean))]; if (!tub.length || !from.length || from.some(z => z.fixed)) continue;
    const rest = z => z.faces.filter(i => !G.includes(i) && byI.has(i) && live(byI.get(i))), named = G.map(i => byI.get(i)).filter(f => TUB_RE.test(nkey(f.name))).map(f => zoneOf(f.i)).find(z => z && TUB_RE.test(nkey(zoneLabel(z))));
    const home = named || from.find(z => !rest(z).length) || null; if (home && from.length === 1 && G.every(i => home.faces.includes(i)) && (named || !rest(home).length)) continue;   // もう1つの候補になっている
    const take = [...G, ...from.filter(z => z !== home && !rest(z).length).flatMap(z => z.faces)], S = new Set(take);
    Z = Z.map(z => { if (z === home) { const I = [...new Set([...z.faces, ...take])]; return { ...z, faces: I, area: sum(I.filter(i => byI.has(i) && live(byI.get(i)))) }; } if (!from.includes(z)) return z; const I = z.faces.filter(i => !S.has(i)); return I.length ? { ...z, faces: I, area: sum(I) } : null; }).filter(Boolean);
    if (!home) { const f = G.map(i => byI.get(i)).reduce((p, q) => (q.area > p.area ? q : p)); Z = [...Z, { ...(id ? { id: id(), fixed: false } : {}), name: '', faces: take, area: sum(take), x: f.cx, y: f.cy }]; }
    tubs.push(G);
  }
  return { zones: Z, tubs };
}
/* 区画 f のふちが、L の区画と、線の無い所（40cm 以上）でつながっているか。doors：扉の線（閉まっている物として見る） */
function joined(f, L, segs, doors = []) {
  const xs = f.poly.map(p => p[0]), ys = f.poly.map(p => p[1]), B = [Math.min(...xs) - 0.5, Math.min(...ys) - 0.5, Math.max(...xs) + 0.5, Math.max(...ys) + 0.5], S = [...(segs || []), ...doors].filter(s => Math.max(s[0], s[2]) >= B[0] && Math.min(s[0], s[2]) <= B[2] && Math.max(s[1], s[3]) >= B[1] && Math.min(s[1], s[3]) <= B[3]);
  const o = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]), cross = (a, b, s) => { const c = [s[0], s[1]], d = [s[2], s[3]]; return o(a, b, c) * o(a, b, d) <= 0 && o(c, d, a) * o(c, d, b) <= 0; };
  for (let i = 0; i < f.poly.length; i++) {
    const a = f.poly[i], b = f.poly[(i + 1) % f.poly.length], n = Math.hypot(b[0] - a[0], b[1] - a[1]); if (n < 0.4) continue; const nx = -(b[1] - a[1]) / n, ny = (b[0] - a[0]) / n; let run = 0;
    for (let q = 0.05; q < n; q += 0.1) { const p = [a[0] + (b[0] - a[0]) * q / n, a[1] + (b[1] - a[1]) * q / n];
      const free = [1, -1].some(k => { const u = [p[0] + nx * 0.3 * k, p[1] + ny * 0.3 * k], v = [p[0] - nx * 0.08 * k, p[1] - ny * 0.08 * k]; return !inPoly(u[0], u[1], f.poly) && L.some(g => inPoly(u[0], u[1], g.poly)) && !S.some(s => cross(v, u, s)); });
      run = free ? run + 0.1 : 0; if (run >= 0.4) return true; } }
  return false;
}

/* 1つの区画が2つ以上の候補に入っている時に、1つの候補にする（バグ探し・2026-12-30）。
 * 切れ端をまとめて1つの区画にすると、切れ端を持っていた候補が全部、そのまとめた区画を持つ。同じ部屋が名前違い・名前なしで何回も一覧に出て、
 * 2つ目を部屋にすると、1つ目で作った部屋が消えていた（事務所A の 128.62㎡ が「営業課」「施工管理課」「事務」の3つに出ていた）。
 *  ・区画が全部ほかの候補に入っている候補は、その候補に合わせる（名前は「・」でつなぐ）
 *  ・一部だけ重なる時は、名前のある候補に残す。どちらもある時は、その区画が占める割合が大きい方
 *  ・人が直した候補（fixed）は変えない。そこに入っている区画は、ほかの候補から外す
 * 広さと札の位置は、今の区画から出し直す。区画の無い候補（開けた場所の下書き）はそのまま */
export function tidyZones(zones = [], faces = []) {
  const byI = new Map((faces || []).filter(Boolean).map(f => [f.i, f])), area = L => L.reduce((s, i) => s + (+(byI.get(i) || {}).area || 0), 0), clean = s => String(s || '').normalize('NFKC').replace(/\s+/g, '');
  const Z = (zones || []).map(z => ({ z, had: (z.faces || []).length > 0, F: [...new Set((z.faces || []).filter(i => byI.has(i)))], names: zoneLabel(z) ? [z.name] : [] }));
  const live = Z.filter(o => o.had), fixed = new Set(live.filter(o => o.z.fixed).flatMap(o => o.F)); live.forEach(o => { if (!o.z.fixed) o.F = o.F.filter(i => !fixed.has(i)); });
  const auto = live.filter(o => !o.z.fixed && o.F.length).sort((a, b) => b.F.length - a.F.length || b.names.length - a.names.length || Z.indexOf(a) - Z.indexOf(b)), keep = [];
  for (const o of auto) { const h = keep.find(k => o.F.every(i => k.F.includes(i))); if (!h) { keep.push(o); continue; } h.join = h.join || [h]; h.join.push(o); o.F = []; }
  for (const h of keep) if (h.join) { const L = h.join.sort((a, b) => Z.indexOf(a) - Z.indexOf(b)).flatMap(o => o.names), N = L.filter((n, k) => !L.some((m, j) => j !== k && (clean(m) === clean(n) ? j < k : clean(m).includes(clean(n))))); h.names = N; }
  for (const i of new Set(keep.flatMap(o => o.F))) { const own = keep.filter(o => o.F.includes(i)); if (own.length < 2) continue; const best = own.reduce((a, b) => { const na = a.names.length > 0, nb = b.names.length > 0; if (na !== nb) return nb ? b : a; return area([i]) / area(b.F) > area([i]) / area(a.F) ? b : a; }); own.forEach(o => { if (o !== best) o.F = o.F.filter(k => k !== i); }); }
  return Z.filter(o => !o.had || o.z.fixed || o.F.length).map(({ z, had, F, names, join }) => { if (!had || z.fixed || !F.length) return z;
    const r = { ...z, faces: F, area: Math.round(area(F) * 10) / 10 }; if (join && names.length) r.name = names.slice(0, 3).join('・');
    if (!F.some(i => inPoly(z.x, z.y, byI.get(i).poly))) { const f = byI.get(F.reduce((a, b) => (area([b]) > area([a]) ? b : a))); r.x = f.cx; r.y = f.cy; }
    return r; });
}

/* 区画をまとめた時の、ゾーンの区画の付け替え。fs：このゾーンの区画の番号、to：元の番号→まとめた区画の番号、zones：付け替える前の全部のゾーン、faces：まとめる前の区画。
 * まとめた区画の広さの大半を別のゾーンが持っていて、このゾーンに入っていたのが半分より少ない時は入れない（応接室の隅の 0.7㎡ の切れ端が廊下にまとまって、廊下 110㎡ が応接室にも入っていた。kaku_generation・2026-12-27）。
 * このゾーンの区画が無くなる時は、今まで通り入れる */
export function moveZone(fs, to, zones = [], faces = []) {
  const A = new Map(faces.filter(f => f).map(f => [f.i, +f.area || 0])), own = (z, n) => (z || []).reduce((s, i) => s + (to.get(i) === n ? A.get(i) || 0 : 0), 0), all = n => { let s = 0; to.forEach((v, k) => { if (v === n) s += A.get(k) || 0; }); return s; };
  const small = new Set([...new Set(fs.filter(i => to.has(i)).map(i => to.get(i)))].filter(n => !fs.includes(n) && own(fs, n) < 0.5 * all(n) && zones.some(z => own(z.faces, n) > 0.5 * all(n))));
  const go = i => (to.has(i) ? to.get(i) : i), out = [...new Set(fs.map(go).filter(i => !small.has(i)))]; return out.length ? out : [...new Set(fs.map(go))];
}
