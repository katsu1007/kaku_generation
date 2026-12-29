/* 凡例の「色の見本」を手がかりに、図面の中の同じ色の所を探す（かつ「凡例のやつも作ってみて」・2026-12-29）。画面に触らない。
 *
 * 床の図などに、色の四角と「緑箇所：○○まで下地見込む」のような説明が付いている事がある。見落とすと、そのまま見積もりから抜ける。
 *   1. 見本を探す：塗った四角のすぐ右に説明の字がある物。家具や床の色に字が乗っているだけの物を拾わないように、
 *      「凡例」の見出しがある・説明の色の言葉（緑箇所など）と塗りの色が合う・同じ大きさの見本が縦に2つ以上並ぶ、のどれかがある時だけ
 *   2. 同じ色で塗った所を集める：細長い物は長さ、広い物は面積。図の端で切れている所は印を付け、初めは数えない（隣の部屋の分かもしれない）
 *   3. 説明の字から、高さ（FL0-2400mm まで）と材料（コンパネなど）を読む。書いていない事は ask（確かめる事）に出す
 * 見せるだけの候補で、人が押すまで明細には入れない。入る物：紙のポイント（y は上向き）。返す物：m */
const PT_MM = 25.4 / 72;
const nk = t => String(t == null ? '' : t).normalize('NFKC').replace(/[〜～]/g, '~').replace(/[‐‑–—−ー]/g, m => (m === 'ー' ? 'ー' : '-')).replace(/\s+/g, ' ').trim();
const rgbOf = h => [1, 3, 5].map(i => parseInt(String(h).slice(i, i + 2), 16));
const near = (a, b) => { const p = rgbOf(a), q = rgbOf(b); return p.every((v, i) => Math.abs(v - q[i]) <= 3); };

/* 色の言葉（見た目の色み・明るさ）。塗りの色と説明の言葉が合うかを見る */
export function colorWord(hex) {
  const [r, g, b] = rgbOf(hex).map(v => v / 255), mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  if (d < .08) return mx > .93 ? '白' : mx < .2 ? '黒' : '灰';
  let h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h = (h * 60 + 360) % 360;
  if (h < 15 || h >= 345) return mx > .85 && mn > .55 ? '桃' : '赤';
  if (h < 45) return mx < .7 ? '茶' : '橙';
  if (h < 70) return '黄'; if (h < 165) return '緑'; if (h < 200) return '水'; if (h < 260) return '青'; if (h < 300) return '紫'; return '桃';
}
const WORDS = [['緑', /緑|グリーン/], ['赤', /赤|レッド/], ['水', /水色|シアン/], ['青', /青|ブルー/], ['黄', /黄|イエロー/], ['橙', /橙|オレンジ|だいだい/], ['桃', /桃|ピンク|マゼンタ/], ['紫', /紫|パープル/], ['茶', /茶|ブラウン/], ['灰', /灰|グレー/], ['黒', /黒|ブラック/]];
const PLACE = '(?:色)?(?:の)?(?:塗り?|塗りつぶし|網掛け?|着色)?(?:の)?(?:箇所|個所|ヶ所|か所|部分|部位|部|範囲|所|壁|線|枠|塗り?)';
/* 「緑箇所」「赤色部分」：説明が言っている色。言っていなければ '' */
export function saidColor(note) { const s = nk(note).replace(/\s/g, ''); for (const [w, re] of WORDS) if (new RegExp(`(?:${re.source})${PLACE}`).test(s)) return w; return ''; }
const KIN = { 水: ['青', '緑'], 青: ['水', '紫'], 紫: ['青', '桃'], 桃: ['赤', '紫'], 赤: ['桃', '橙'], 橙: ['赤', '黄', '茶'], 黄: ['橙', '緑'], 緑: ['黄', '水'], 茶: ['橙', '赤'], 灰: ['黒'], 黒: ['灰'] };
export const sameWord = (said, hex) => { const c = colorWord(hex); return said === c || (KIN[said] || []).includes(c); };

/* 説明の中の高さの範囲（mm）。[下, 上] か null。「FL0-2400mmまで」「FL+300~FL+1200」「H=2400」「高さ900まで」。910-1820 のような板の大きさは高さと見ない */
export function heightOf(note) {
  const s = nk(note).replace(/(\d),(?=\d{3})/g, '$1').replace(/\s/g, ''), ok = (a, b) => (b > a && b - a >= 200 && b <= 6000 && a <= 3000 ? [a, b] : null);
  let m = /(?:FL|GL|SL|床上?|高さ|H)[=:]?[±+]?(\d{1,4})(?:mm)?(?:[-~]|から)(?:FL|GL|SL|H)?[±+]?(\d{3,4})(?:mm)?/i.exec(s);
  if (!m) m = /(?:^|[^\d.×xX])[±+]?(\d{1,4})(?:mm)?(?:[-~]|から)[±+]?(\d{3,4})(?:mm)?(?:まで|の高さ|の範囲)/.exec(s);
  if (m) { const v = ok(+m[1], +m[2]); if (v) return v; }
  m = /(?:^|[^A-Za-z×])H[=:]?(\d{3,4})(?!\d)/.exec(s) || /高さ[=:]?(\d{3,4})(?!\d)/.exec(s) || /(?:FL|床上?)[+]?(\d{3,4})(?:mm)?まで/i.exec(s);
  return m ? ok(0, +m[1]) : null;
}

/* 説明の中の材料 → 品目。ask：図面に書いていないので、人が確かめる事 */
export function backingOf(note) {
  const s = nk(note).replace(/\s/g, ''); if (/撤去|解体|はつり|既存(?:のまま|利用)/.test(s)) return null;
  const m = /(?:^|[^A-Za-z])(?:t|厚さ?|ア)[=:]?(\d{1,2}(?:\.\d)?)(?!\d)/i.exec(s) || /(?:コンパネ|合板|ベニヤ|ボード)[^\d]{0,3}(\d{1,2}(?:\.\d)?)(?:mm|ミリ|t)(?!\d)/i.exec(s), t = m ? +m[1] : 0;
  const thick = (have, want) => (!t ? [`厚みは凡例に書いてありません（${want}mm の品目にしています）`] : have.includes(t) ? [] : [`凡例の厚みは ${t}mm ですが、合う品目が無いので ${want}mm の品目にしています`]);
  if (/コンパネ|コンクリートパネル/.test(s)) return { id: 'b-konpa', word: 'コンパネ', ask: thick([12], 12) };
  if (/ラワン/.test(s)) return { id: 'b-lauan', word: 'ラワン合板', ask: thick([5.5], 5.5) };
  if (/合板|ベニヤ/.test(s)) return { id: t === 9 ? 'b-ply9' : 'b-ply12', word: '合板', ask: thick([9, 12], 12) };
  return null;
}

/* 塗った形の長さ・幅・広さ。四角（斜めも）は辺の長さ、ほかは囲む箱の大きさと形の広さ */
const lenOf = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
export function sizeOf(pts) {
  let A = 0; pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]; A += p[0] * q[1] - q[0] * p[1]; }); A = Math.abs(A) / 2;
  if (pts.length === 4) { const a = lenOf(pts[0], pts[1]), b = lenOf(pts[1], pts[2]); if (Math.abs(a - lenOf(pts[2], pts[3])) < .002 + a * .01 && Math.abs(a * b - A) <= A * .02) return { len: Math.max(a, b), wid: Math.min(a, b), area: A, rect: true }; }
  const X = pts.map(p => p[0]), Y = pts.map(p => p[1]), w = Math.max(...X) - Math.min(...X), h = Math.max(...Y) - Math.min(...Y);
  return { len: Math.max(w, h), wid: Math.min(w, h), area: A, rect: false };
}

/* 見本の右の説明（1行ずつ）。同じ行で分かれた字はつなぐ。左の端がそろった行だけ */
function notesOf(b, T) {
  const w = b[2] - b[0], C = T.filter(t => Math.abs(t.ang || 0) < 2 && t.h > 0 && t.x >= b[2] - t.h * .3 && t.x - b[2] <= Math.max(w * 1.2, 12 / PT_MM) && t.y + t.h * .5 >= b[1] - t.h * .8 && t.y + t.h * .5 <= b[3] + t.h * .8).sort((p, q) => p.x - q.x || q.y - p.y);
  if (!C.length) return null;
  const x0 = C[0].x, h = C[0].h, wide = t => [...nk(t.t)].reduce((s, c) => s + (c.charCodeAt(0) < 256 ? .55 : 1), 0) * t.h;
  const rows = C.filter(t => Math.abs(t.x - x0) <= h * 1.2 && t.h > h * .6 && t.h < h * 1.7).sort((p, q) => q.y - p.y);
  const L = rows.map(r => { let s = String(r.t).trim(), e = r.x + wide(r); T.filter(t => t !== r && Math.abs(t.ang || 0) < 2 && Math.abs(t.y - r.y) <= r.h * .3 && t.x > r.x).sort((p, q) => p.x - q.x).forEach(t => { if (t.x - e <= r.h * 1.6 && t.x - e >= -r.h * 2.5) { s += String(t.t).trim(); e = t.x + wide(t); } }); return s; });
  return { x: x0, h, lines: L, y0: rows[rows.length - 1].y, y1: rows[0].y + h };
}

/* fills：塗った形 [{ c:'#rrggbb', b:[x0,y0,x1,y1], v:見えている箱（切り抜きの後）, pts:[[x,y]…] }]、texts：[{ t, x, y, h, ang }]、N：縮尺の分母 */
export function legendColors({ fills = [], texts = [] }, N) {
  const mm = PT_MM, k = PT_MM * N / 1000, out = []; if (!(N > 0) || !fills.length || !texts.length) return out;
  const T = texts.filter(t => t && t.t && Number.isFinite(t.x)), title = T.filter(t => /^[【\[(<《]?\s*(?:凡\s*例|色\s*凡\s*例|LEGEND|凡例[（(].*|.{0,8}凡例)\s*[】\])>》]?$/i.test(nk(t.t)));
  /* 見本らしい四角：紙で 3〜40mm × 2〜25mm。白・白に近い色は見ない */
  const cand = []; fills.forEach((f, i) => { const b = f.b, w = (b[2] - b[0]) * mm, h = (b[3] - b[1]) * mm; if (!f.pts || f.pts.length !== 4 || !sizeOf(f.pts).rect) return;
    if (w < 3 || w > 40 || h < 2 || h > 25 || w / h > 8 || h / w > 2.5 || Math.min(...rgbOf(f.c)) > 240 || cut(f) < .97) return;
    const n = notesOf(b, T); if (!n || (n.lines.join('').match(/[ぁ-んァ-ヶ一-龠]/g) || []).length < 2) return; cand.push({ i, f, b, w, h, n }); });
  const groups = cand.map(a => cand.filter(o => Math.abs(o.b[0] - a.b[0]) * mm <= 1 && Math.abs(o.w - a.w) <= a.w * .1 && Math.abs(o.h - a.h) <= a.h * .1 && Math.abs(o.b[1] - a.b[1]) * mm <= 90));
  const real = cand.filter((a, j) => { const said = saidColor(a.n.lines.join(' ')); if (said && !sameWord(said, a.f.c)) return false;
    a.why = said ? 'word' : title.some(t => t.y >= a.b[1] - 2 / mm && (t.y - a.b[3]) * mm <= 60 && (a.b[0] - t.x) * mm <= 60 && (t.x - a.n.x) * mm <= 80) ? 'title' : new Set(groups[j].map(o => o.f.c)).size >= 2 ? 'stack' : ''; return !!a.why; });
  const inKey = f => real.some(a => f.b[0] >= a.b[0] - 1 / mm && f.b[2] <= a.n.x + 60 / mm && f.b[1] >= Math.min(a.b[1], a.n.y0) - 1 / mm && f.b[3] <= Math.max(a.b[3], a.n.y1) + 1 / mm);
  const seen = [];
  for (const a of real) { if (seen.some(c => near(c, a.f.c))) continue; seen.push(a.f.c);
    if (real.some(o => o !== a && near(o.f.c, a.f.c) && o.n.lines.join() !== a.n.lines.join())) continue;   // 同じ色の見本が2つあって説明が違う時は、どちらか分からないので出さない
    const M = [], same = (p, q) => p.every((v, i) => Math.abs(v - q[i]) * mm <= .3), holds = (p, q) => q[0] >= p[0] - .3 / mm && q[1] >= p[1] - .3 / mm && q[2] <= p[2] + .3 / mm && q[3] <= p[3] + .3 / mm;
    fills.filter((f, i) => i !== a.i && near(f.c, a.f.c) && !inKey(f) && cut(f) > .02).sort((p, q) => (q.b[2] - q.b[0]) * (q.b[3] - q.b[1]) - (p.b[2] - p.b[0]) * (p.b[3] - p.b[1])).forEach(f => {
      const s = sizeOf(f.pts), len = s.len * k, wid = s.wid * k, area = s.area * k * k; if (len < .1 || area < .003) return;
      if (M.some(o => same(o.f.b, f.b) || (o.s.rect && s.rect && o.box && holds(o.f.b, f.b)))) return;       // 同じ所に2回塗った物・大きい塗りの中の物
      M.push({ f, s, box: Math.abs((f.b[2] - f.b[0]) * (f.b[3] - f.b[1]) - s.area) <= s.area * .02, len, wid, area, cut: cut(f) < .97 }); });
    if (!M.length) continue;
    /* 上から・左から番号を付ける。端で切れている所（初めは数えない所）は最後の番号にする */
    M.sort((p, q) => { if (p.cut !== q.cut) return p.cut ? 1 : -1; const dy = q.f.b[3] - p.f.b[3]; return Math.abs(dy) * k > .5 ? dy : p.f.b[0] - q.f.b[0]; });
    const note = a.n.lines.join(' '), r3 = v => Math.round(v * 1000) / 1000, bar = m => m.wid <= .25 && m.len >= m.wid * 2.5, line = M.filter(bar).length * 2 >= M.length;
    out.push({ id: a.f.c.slice(1), c: a.f.c, notes: a.n.lines, why: a.why, kind: line ? 'line' : 'area', range: heightOf(note), item: backingOf(note), marks: M.map(m => ({ q: m.f.pts.map(p => [r3(p[0] * k), r3(p[1] * k)]), len: r3(m.len), wid: r3(m.wid), area: r3(m.area), ...(m.cut ? { cut: true } : {}) })) });
  }
  return out;
}
/* 塗った形のうち、紙で見えている割合（箱の広さで） */
function cut(f) { const v = f.v || f.b, a = (f.b[2] - f.b[0]) * (f.b[3] - f.b[1]); return a > 0 && v[2] > v[0] && v[3] > v[1] ? (v[2] - v[0]) * (v[3] - v[1]) / a : 0; }

/* 初めから数える所の数（端で切れている所のほか）。全部が切れている時は、その数 */
export const legendCount = e => e.marks.filter(m => !m.cut).length || e.marks.length;

/* 人が決めた事（use：{ on, item, h, off:[番号], add:[番号] }）を合わせて、数える所と数量を出す。
 * 端で切れている所・out の所は、add に入れた時だけ数える。h（m）が空の時は、凡例に書いてある高さ。
 * k：人が決めた縮尺の直し（実寸＝図面で測った長さ×k）、out(印)：初めは数えない訳（使わない図の中など。無ければ ''） */
export function legendQty(e, use = {}, { k = 1, out = () => '' } = {}) {
  const off = new Set(use.off || []), add = new Set(use.add || []), M = e.marks.map((m, i) => { const why = m.cut ? 'cut' : out(m) || ''; return { ...m, len: m.len * k, wid: m.wid * k, area: m.area * k * k, i, why, on: why ? add.has(i) : !off.has(i) }; }), on = M.filter(m => m.on), r3 = v => Math.round(v * 1000) / 1000;
  const h = Number(use.h) > 0 ? Number(use.h) : e.range ? (e.range[1] - e.range[0]) / 1000 : 0, len = r3(on.reduce((s, m) => s + m.len, 0)), flat = r3(on.reduce((s, m) => s + m.area, 0));
  return { marks: M, n: on.length, len, h, area: e.kind === 'line' ? r3(len * h) : flat, skip: M.filter(m => m.why && !m.on).length };
}
