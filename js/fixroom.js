/* 部屋の名前で器具の種類を直す（表示だけの層。js/typefix.js の後に掛ける。kaku_generation・2026-12-26）。画面に触らない。
 *
 * 読み取りは器具の種類を箱の大きさで決めるので、休憩室のミニキッチンを洗面台、寝室のワードローブを洗面台、食卓を浴槽と言うことがある。
 * 器具のある部屋（まわりの床の区画と、その部屋の候補の名前）が分かれば、次の物だけ直す。
 *   A. 洗面台 → キッチン：台所・休憩室など（便所・洗面・脱衣などの名前が無い部屋）にある、長さ 1.1m 以上・奥行 55〜75cm の台。給湯室・湯沸室・厨房では、もっと小さい台・流しだけの箱も
 *   B. 手洗い → SK：掃除用具・汚物処理などの部屋にある 43cm 以上の流し、または箱のすぐそばに「SK」の文字がある物
 *      部屋が分からなくても、箱の中の形が SK（四角い深い槽と真ん中の排水の丸。js/fixextra.js の slopShape）の物も SK
 *   C. 洗面台・浴槽・便器・小便器 → 器具ではない：寝室・和室・LDK・事務室・診察室などにあり、中に鉢・水栓の曲線が無い物（浴槽は食卓・座卓の大きさなので曲線を見ない）
 *   D. 浴槽 → 便器：便所にある、長い辺 75cm 未満の「浴槽」（幼児用の便器。浴槽は小さい物でも 80cm ある）
 *   E. 部屋に関係なく、箱の中の形で：真ん中に長い線が通る台（収納・ベビーシート）・枕のある寝台・ふちの直線が無い物（会社のマーク・いす）は器具ではない。丸い形が無く、排水と水栓の丸が組である「便器・浴槽」は洗面台
 *      （2026-12-27 に足した物：直径 52cm 以上の丸だけの箱＝洗濯機・照明、辺が開いた扉の板の線の箱、四辺がそろわない箱＝机といすの重なり、肉厚の分だけ離れた二重の正方形で中が空の箱＝角形鋼管の柱）
 *   F. 同じ部屋に、鉢・水栓・排水を描いた洗面台・流しがあるのに、その箱の中には何も描いていない洗面台・手洗い・SK（ごみ箱・ベビーチェア・おむつ替え台・手の乾燥機など・2026-12-27）は器具ではない
 *   G. 名前の無い所（部屋の名前が分からない時）は、いちばん近い部屋の名前の字で見る（2026-12-28）：テラス・バルコニーの「便器・小便器」（椅子）、浴室・温泉の「小便器」（湯につかる人の絵）、
 *      図面に便所の字があるのに、まわり 4m には無く、リビングなどがいちばん近い「便器」（椅子）、浴室の字が図面にあるのに 2.5m より遠い、中が空の四角の「浴槽」（テレビ台・棚）
 *   H. 入れ子の四角の浴槽（js/fixextra.js の findTubs）が見つかった部屋の、ほかの「浴槽」（洗い場の人の絵）と、浴槽の中にある小さい器具（段・排水口）
 * 直した物には理由を付け、C 〜 H は要確認の印も付ける（黙って消さない）。人が決めた器具（edited・added）・図面の線の形で決めた器具（how。A は除く）には掛けない。
 * 部屋の名前が無い・分からない時は何もしない */

import { isRoomName } from './reader2/text.js';
import { slopShape, innards, midLine, isBed, noTableEdge, tubeColumn, nestedTubs } from './fixextra.js';

const nk = t => String(t || '').normalize('NFKC').replace(/\s+/g, '');
const pip = (x, y, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
const WET = /便所|トイレ|WC|洗面|手洗|脱衣|浴|風呂|シャワー|化粧室|パウダー|toilet|restroom|lavatory|bath|サニタリ|vanity|温泉|露天/i;
const COOK = /キッチン|台所|厨房|調理|給湯|湯沸|パントリー|配膳|LDK|DK|休憩|食堂|カフェ|調乳|スタッフ|STAFF|kitchen|pantry/i;
const DRY = /寝室|洋室|和室|洋間|子供室|子ども室|居室|居間|客間|書斎|リビング|LDK|DK|ダイニング|事務|会議|応接|打合|商談|執務|役員|社長|診察|相談|面談|待合|受付|教室|保育|遊戯|売場|客席|休憩|食堂|スタッフ|STAFF|ラウンジ|ホール|WIC|クロー?ゼット|納戸|倉庫|物入|押入|テラス|バルコニー|ベランダ|デッキ/i;
const GALLEY = /給湯|湯沸|厨房|調理|台所|パントリー|^(ミニ|システム)?キッチン$|^kitchen$|^pantry$/i;
const REST = /寝室|子供室|子ども室|待合|会議|応接|客席|リビング|LDK/;   // 手洗いがあれば必ず排水・水栓の丸を描く部屋（丸いだけの物は、照明・いす・机）
const MOP = /掃除|用具|清掃|SK|汚物|洗濯場/i;
const SHAMPOO = /シャンプー|サロン|美容|理容/;
const OUTDOOR = /テラス|バルコニー|ベランダ|デッキ|terrace|balcony/i, BATHROOM = /浴室|風呂|浴場|温泉|露天|ユニットバス|^UB$|[(（]UB[)）]|^bath/i, TOILET = /便所|トイレ|WC|化粧室|toilet|restroom|lavatory/i;
const LAUNDRY = /ランドリー|洗濯室|洗濯場|乾燥室|laundry/i;

/* 器具のまわりの部屋を探す：箱の外 8・20cm の所の区画を、候補（ゾーン）の名前で数えて、一番多い部屋。区画の中の文字も名前に足す。
 * max（㎡）を超える区画は、建物の外まわり・図枠の内側かもしれないので、部屋と見ない */
export function roomFinder({ faces = [], zones = [], texts = [], max = 300 } = {}) {
  const F = (faces || []).filter(f => f && f.poly && f.poly.length >= 3 && f.area > 0 && f.area <= max).map(f => { const b = [Infinity, Infinity, -Infinity, -Infinity]; f.poly.forEach(p => { b[0] = Math.min(b[0], p[0]); b[1] = Math.min(b[1], p[1]); b[2] = Math.max(b[2], p[0]); b[3] = Math.max(b[3], p[1]); }); return { f, b }; });
  const zof = new Map(); (zones || []).forEach((z, k) => (z.faces || []).forEach(i => zof.set(i, k)));
  const at = (x, y) => { let m = null; for (const q of F) if (x >= q.b[0] && x <= q.b[2] && y >= q.b[1] && y <= q.b[3] && (!m || q.f.area < m.area) && pip(x, y, q.f.poly)) m = q.f; return m; };
  const wordsIn = new Map(), words = f => { if (!wordsIn.has(f.i)) wordsIn.set(f.i, (texts || []).filter(t => t && isFinite(t.x) && isFinite(t.y) && pip(+t.x, +t.y, f.poly)).map(t => nk(t.t)).filter(t => t.length <= 14)); return wordsIn.get(f.i); };
  return b => {
    const x0 = Math.min(b[0], b[2]), x1 = Math.max(b[0], b[2]), y0 = Math.min(b[1], b[3]), y1 = Math.max(b[1], b[3]), cnt = new Map();
    const hit = (x, y, w) => { const f = at(x, y); if (!f) return; const k = zof.has(f.i) ? 'z' + zof.get(f.i) : 'f' + f.i; let e = cnt.get(k); if (!e) cnt.set(k, e = { n: 0, fs: new Map(), z: zof.has(f.i) ? zones[zof.get(f.i)] : null }); e.n += w; e.fs.set(f, (e.fs.get(f) || 0) + w); };
    hit((x0 + x1) / 2, (y0 + y1) / 2, 2);
    for (const o of [0.08, 0.2]) for (const t of [0.2, 0.5, 0.8]) { const x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t; hit(x, y0 - o, 1); hit(x, y1 + o, 1); hit(x0 - o, y, 1); hit(x1 + o, y, 1); }
    const L = [...cnt.values()].sort((p, q) => q.n - p.n); if (!L.length || (L[1] && L[1].n > L[0].n * 0.7)) return null;   // 2つの部屋に同じくらい接している時は決めない
    const e = L[0], f = [...e.fs].sort((p, q) => q[1] - p[1])[0][0], names = [e.z && e.z.name, f.name, ...words(f)].map(nk).filter(Boolean);
    return { name: nk((e.z && e.z.name) || f.name), names, area: e.z ? (e.z.faces || []).reduce((s, i) => { const q = F.find(o => o.f.i === i); return s + (q ? q.f.area : 0); }, 0) : f.area, face: f };
  };
}

/* 箱の辺が、開いた扉の板の線に重なっている（壁の端と扉の板で四角に見える所）。doors: [{ c（吊元）, m（弧の真ん中）, r }] */
function leafEdge(b0, doors, f) {
  const b = [Math.min(b0[0], b0[2]), Math.min(b0[1], b0[3]), Math.max(b0[0], b0[2]), Math.max(b0[1], b0[3])], m = 0.03 * f;
  return (doors || []).some(o => { if (!o || !o.c || !o.m || !(o.r >= 0.5 * f)) return false; const a0 = Math.atan2(o.m[1] - o.c[1], o.m[0] - o.c[0]);
    return [-1, 1].some(s => { let g = a0 + s * Math.PI / 4; const q = Math.round(g / (Math.PI / 2)) * Math.PI / 2; if (Math.abs(g - q) < 0.15) g = q; const e = [o.c[0] + o.r * Math.cos(g), o.c[1] + o.r * Math.sin(g)];
      return [0, 1].some(u => { const v = 1 - u; if (Math.abs(e[v] - o.c[v]) > m) return false; const lo = Math.min(e[u], o.c[u]), hi = Math.max(e[u], o.c[u]);   // u：板の向き
        return [b[v], b[v + 2]].some(c => Math.abs(c - o.c[v]) <= m) && lo >= b[u] - 0.05 * f && hi <= b[u + 2] + 0.05 * f && hi - lo >= (b[u + 2] - b[u]) * 0.8; }); }); });
}
/* 箱の四辺に線がどれだけ乗っているか。端まで通っている辺（85%以上）が1つだけで、残りの3辺がどれも途中まで（15〜85%）なら、1つの台の輪郭ではない（L字の台でも2辺は端まで通る） */
function raggedBox(b0, segs, f) {
  const b = [Math.min(b0[0], b0[2]), Math.min(b0[1], b0[3]), Math.max(b0[0], b0[2]), Math.max(b0[1], b0[3])], m = 0.03 * f;
  const side = (u, c) => { const v = 1 - u, lo = b[u], hi = b[u + 2], L = []; for (const s of segs) { if (Math.abs(s[v] - s[v + 2]) > 0.01 * f || Math.abs(s[v] - c) > m) continue; const p = Math.max(lo, Math.min(s[u], s[u + 2])), q = Math.min(hi, Math.max(s[u], s[u + 2])); if (q > p) L.push([p, q]); }
    L.sort((p, q) => p[0] - q[0]); let t = 0, e = lo; for (const [p, q] of L) { if (q <= e) continue; t += q - Math.max(e, p); e = q; } return t / (hi - lo); };
  const C = [side(0, b[1]), side(0, b[3]), side(1, b[0]), side(1, b[2])]; return C.filter(v => v >= 0.85).length === 1 && C.filter(v => v > 0.15 && v < 0.85).length === 3;
}
/* items: [{ t（画面に出す種類）, b, lock（人が決めた器具）, how（線の形で決めた器具） }]。戻り：同じ並びで、直す物だけ { shown, rule, reason, confirm } */
export function roomTypes(items = [], { faces = [], zones = [], texts = [], segs = [], doors = [], scale = 1 } = {}) {
  const f = Number(scale) > 0 ? Number(scale) : 1, find = roomFinder({ faces, zones, texts, max: 300 * f * f }), sk = (texts || []).filter(t => t && /^S\.?K\.?$/i.test(nk(t.t)));
  const mm = v => Math.round(v * 1000);
  const known = n => WET.test(n) || DRY.test(n) || COOK.test(n) || MOP.test(n) || SHAMPOO.test(n) || LAUNDRY.test(n) || isRoomName(n);
  let labs = null; const labels = () => labs || (labs = (texts || []).filter(t => t && isFinite(t.x) && isFinite(t.y)).map(t => ({ n: nk(t.t), x: +t.x, y: +t.y })).filter(t => t.n.length >= 2 && t.n.length <= 12 && known(t.n)));
  const far = (t, b) => Math.hypot(Math.max(Math.min(b[0], b[2]) - t.x, t.x - Math.max(b[0], b[2]), 0), Math.max(Math.min(b[1], b[3]) - t.y, t.y - Math.max(b[1], b[3]), 0)) / f;
  const byLabel = (a, q, r) => {
    const L = labels().map(t => ({ n: t.n, d: far(t, a.b) })).sort((p, o) => p.d - o.d), n0 = L[0] && L[0].d <= 4 ? L[0].n : '', other = why => ({ shown: 'other', rule: 'label-not-fixture', confirm: true, reason: `${why}ため、器具ではない物として表示` });
    if (a.t === 'bath') { const B = L.filter(o => BATHROOM.test(o.n)); return B.length && B[0].d > 2.5 && q && segs.length && !q.curves && !q.dots.length && !q.inner.length ? other('「' + B[0].n + '」から離れた所にある、中に何も描いていない四角の') : null; }
    if (a.t === 'sink') return n0 && (/温泉|露天/.test(n0) || OUTDOOR.test(n0)) && q && segs.length && !q.dots.length ? other(`「${n0}」のそばにあり、排水や水栓の丸が無く、湯口などと見られる`) : null;
    if (!n0 || (a.t !== 'toilet' && a.t !== 'urinal')) return null;
    if (OUTDOOR.test(n0)) return other(`「${n0}」のそばにあり、椅子などと見られる`);
    if (a.t === 'urinal') return BATHROOM.test(n0) ? other(`「${n0}」のそばにあり、湯につかる人の絵などと見られる`) : null;
    return DRY.test(n0) && L.some(o => TOILET.test(o.n)) && !L.some(o => o.d <= 4 && WET.test(o.n)) && !(r && r.area / (f * f) <= 3.5) ? other(`いちばん近い部屋の名前が「${n0}」で、まわりに便所の字が無く、椅子などと見られる`) : null;
  };
  const R = (items || []).map(a => {
    if (!a || !a.b || a.lock || a.t === 'other' || a.t === 'unknown') return null;
    const w = Math.abs(a.b[2] - a.b[0]) / f, h = Math.abs(a.b[3] - a.b[1]) / f, S = Math.min(w, h), L = Math.max(w, h);
    if (!/^(counter|sink|bath|toilet|urinal)$/.test(a.t)) return null;
    if (a.t === 'sink' && S >= 0.35 && L <= 0.75 && !a.how) { const d = t => Math.max(Math.min(a.b[0], a.b[2]) - t.x, t.x - Math.max(a.b[0], a.b[2]), Math.min(a.b[1], a.b[3]) - t.y, t.y - Math.max(a.b[1], a.b[3]), 0);
      if (sk.some(t => d(t) <= 0.35 * f)) return { shown: 'slop', rule: 'room-sk', confirm: false, reason: 'すぐそばに「SK」の文字があるため、SK（掃除流し）と表示' }; }
    const q = a.how ? null : innards(a.b, segs, f), basin = q && (q.pairs > 0 || q.curves >= 8 || q.inner.some(r => q.dots.some(o => o.x > r[0] && o.x < r[2] && o.y > r[1] && o.y < r[3])));   // basin：鉢・排水・水栓の形がある
    if (q && segs.length) {
      if ((a.t === 'sink' || a.t === 'counter') && slopShape(a.b, segs, f) === 'sk') return { shown: 'slop', rule: 'shape-sk', confirm: false, reason: `ほぼ正方形（${mm(S)}×${mm(L)}mm）の箱の中に、四角い深い槽と真ん中の排水の丸があるため、SK（掃除流し）と表示` };
      if (/^(counter|sink|toilet)$/.test(a.t) && tubeColumn(a.b, segs, f)) return { shown: 'other', rule: 'shape-tube', confirm: true, reason: `${mm(S)}mm 角の二重の正方形で、中に鉢や水栓の形が無いため、角形鋼管の柱として、器具ではない物として表示` };
      if (a.t === 'counter' && !q.pairs && q.curves < 8 && midLine(q)) return { shown: 'other', rule: 'shape-midline', confirm: true, reason: '真ん中に長い線が1本通っていて、鉢や水栓の形が無いため、ハンガーパイプのある収納・ベビーシートなど器具ではない物として表示' };
      if (a.t === 'counter' && !q.pairs && noTableEdge(a.b, segs, f)) return { shown: 'other', rule: 'shape-noedge', confirm: true, reason: '台のふちになる直線が、上下左右のどこにも無いため、会社のマーク・いすなど器具ではない物として表示' };
      if (a.t === 'counter' && q.big && !q.pairs && q.curves < 8) return { shown: 'other', rule: 'shape-bigcircle', confirm: true, reason: '箱の中が、直径 52cm 以上の大きい丸だけ（洗面の鉢より大きい）のため、洗濯機・天井の照明・いすなど器具ではない物として表示' };
      if ((a.t === 'counter' || a.t === 'sink') && !q.pairs && q.curves < 8 && leafEdge(a.b, doors, f)) return { shown: 'other', rule: 'shape-doorleaf', confirm: true, reason: '箱の辺が、開いた扉の板の線のため、器具ではない物として表示' };
      if (a.t === 'counter' && !q.pairs && raggedBox(a.b, segs, f)) return { shown: 'other', rule: 'shape-ragged', confirm: true, reason: '箱の四辺のうち、線が端まで通っている辺が1つしか無い（ほかの3辺は途中まで）ため、机といすなど重なった家具として、器具ではない物として表示' };
      if ((a.t === 'counter' || a.t === 'bath') && isBed(q, segs)) return { shown: 'other', rule: 'shape-bed', confirm: true, reason: '長さ 2m 前後の台の片方の端だけに枕の形があるため、寝台（診察台・ベッド）として、器具ではない物として表示' };
      if ((a.t === 'toilet' || a.t === 'bath') && q.pairs > 0 && q.top && (a.t === 'toilet' || q.span <= 0.5) && q.S >= 0.28) return { shown: 'counter', rule: 'shape-basin', confirm: true, reason: `${a.t === 'toilet' ? '外側が四角い台で' : '浴槽の内側の形が無く'}、排水と水栓の丸が組であるため、洗面台と表示` };
    }
    const r = find(a.b);
    /* G：部屋の名前が分からない所 */
    if (!a.how && !(r && r.names.some(known))) { const g = byLabel(a, q, r); if (g) return g; }
    if (!r || !r.names.length || r.area / (f * f) > 300) return null;
    const is = re => r.names.some(n => re.test(n)), nm = re => r.names.find(n => re.test(n)), wet = is(WET);
    const only = !wet && is(GALLEY);   // 流し台しか置かない部屋（給湯室・厨房）：大きさを問わない
    if (a.t === 'counter' && !wet && (only ? L >= 0.4 && S >= 0.3 && S <= 0.8 : L >= 1.1 && S >= 0.55 && S <= 0.76 && is(COOK))) return { shown: 'kitchen', rule: 'room-kitchen', confirm: false, reason: `「${nm(only ? GALLEY : COOK)}」にある長さ ${mm(L)}mm・奥行 ${mm(S)}mm の台なので、キッチン（流し台）と表示` };
    if (a.how) return null;
    if (a.t === 'sink' && S >= 0.42 && L <= 0.75 && is(MOP) && !wet) return { shown: 'slop', rule: 'room-sk', confirm: false, reason: `「${nm(MOP)}」にある ${mm(S)}×${mm(L)}mm の流しなので、SK（掃除流し）と表示` };
    if (a.t === 'bath' && L < 0.75 && is(/便所|トイレ|WC/i)) return { shown: 'toilet', rule: 'room-small-toilet', confirm: true, reason: `「${nm(/便所|トイレ|WC/i)}」にあり、浴槽にしては小さい（${mm(S)}×${mm(L)}mm）ため、幼児用などの便器として表示` };
    if (a.t === 'counter' && !q.pairs && is(LAUNDRY) && !is(/洗面|脱衣/)) return { shown: 'other', rule: 'room-not-fixture', confirm: true, reason: `「${nm(LAUNDRY)}」にあり、排水と水栓の丸が組で無いため、洗濯機・乾燥機など器具ではない物として表示` };
    if (a.t === 'urinal' && is(BATHROOM) && !is(TOILET)) return { shown: 'other', rule: 'room-not-fixture', confirm: true, reason: `「${nm(BATHROOM)}」にあるため、小便器ではなく人の絵・椅子など、器具ではない物として表示` };
    if (wet) return null;
    if (a.t === 'urinal' && is(SHAMPOO)) return { shown: 'other', rule: 'room-not-fixture', confirm: true, reason: `「${nm(SHAMPOO)}」にあるため、小便器ではなくシャンプー台など、器具ではない物として表示` };
    if (segs.length && a.t === 'counter' && q && !q.dots.length && is(/玄関|廊下/) && !is(COOK)) return { shown: 'other', rule: 'room-not-fixture', confirm: true, reason: `「${nm(/玄関|廊下/)}」にあり、排水や水栓の丸が無いため、靴箱・棚など器具ではない物として表示` };
    if (!is(DRY)) return null;
    const why = `「${nm(DRY)}」にあり`;
    if (a.t === 'bath') return { shown: 'other', rule: 'room-not-fixture', confirm: true, reason: `${why}、浴槽のある部屋ではないため、机・食卓など器具ではない物として表示` };
    if ((a.t === 'toilet' || a.t === 'urinal') && r.area / (f * f) >= 6) return { shown: 'other', rule: 'room-not-fixture', confirm: true, reason: `${why}、便所ではない ${Math.round(r.area / (f * f))}㎡ の部屋なので、椅子など器具ではない物として表示` };
    if (segs.length && ((a.t === 'counter' || (a.t === 'sink' && !q.dots.length)) && !basin || (a.t === 'sink' && !q.dots.length && is(REST)))) return { shown: 'other', rule: 'room-not-fixture', confirm: true, reason: `${why}、中に鉢や水栓の形が無いため、収納・机など器具ではない物として表示` };
    return null;
  });
  if (!segs.length) return R;
  /* テレビ：「65inch」「TV」の字がそばにあり、中に何も描いていない「浴槽」は、テレビの台 */
  const tv = (texts || []).filter(t => t && /^(?:TV|テレビ|(?:[3-9]\d|1\d\d)(?:inch|インチ|型|")(?:TV|テレビ)?)$/i.test(nk(t.t)));
  if (tv.length) (items || []).forEach((a, k) => { if (!a || !a.b || a.lock || a.how || a.t !== 'bath' || R[k] || !tv.some(t => far(t, a.b) <= 0.5)) return; const q = innards(a.b, segs, f); if (!q.curves && !q.dots.length && !q.inner.length) R[k] = { shown: 'other', rule: 'tv', confirm: true, reason: 'そばに「' + nk(tv.find(t => far(t, a.b) <= 0.5).t) + '」の字があり、中に何も描いていないため、テレビの台など器具ではない物として表示' }; });
  /* 同じ絵（裏返しも）：字のそばで椅子と分かった「便器・小便器」と、大きさも曲線の数も同じで、便所と名前の付いた部屋に無い物は、同じ椅子 */
  const G1 = (items || []).map((a, k) => k).filter(k => R[k] && /^(label|room)-not-fixture$/.test(R[k].rule) && /^(toilet|urinal)$/.test(items[k].t) && OUTDOOR.test(R[k].reason));
  if (G1.length) { const sig = b => { const q = innards(b, segs, f); return [q.S, q.L, q.curves]; }, K = G1.map(k => sig(items[k].b)); (items || []).forEach((a, k) => { if (!a || !a.b || a.lock || a.how || R[k] || !/^(toilet|urinal)$/.test(a.t)) return; const o = find(a.b); if (o && o.names.some(n => WET.test(n))) return; const g = sig(a.b); if (g[2] >= 8 && K.some(z => Math.abs(z[0] - g[0]) <= 0.01 && Math.abs(z[1] - g[1]) <= 0.01 && Math.abs(z[2] - g[2]) <= 0.05 * g[2])) R[k] = { shown: 'other', rule: 'same-as-chair', confirm: true, reason: '屋外にある椅子などと同じ絵のため、器具ではない物として表示' }; }); }
  /* H：入れ子の四角の浴槽がある浴室。すぐそば（1.5m）の、入れ子の四角でない「浴槽」と、浴槽の中の小さい器具 */
  (items || []).forEach(t => { if (!t || !t.b || t.t !== 'bath' || !t.how) return; const B = [Math.min(t.b[0], t.b[2]), Math.min(t.b[1], t.b[3]), Math.max(t.b[0], t.b[2]), Math.max(t.b[1], t.b[3])], size = b => Math.abs((b[2] - b[0]) * (b[3] - b[1]));
    items.forEach((a, k) => { if (!a || a === t || !a.b || a.lock || a.how || (R[k] && R[k].shown === 'other')) return; const b = a.b, cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2;
      if (/^(toilet|urinal|sink|counter|slop)$/.test(a.t) && cx > B[0] && cx < B[2] && cy > B[1] && cy < B[3] && size(b) <= size(B) * 0.3) R[k] = { shown: 'other', rule: 'in-tub', confirm: true, reason: '浴槽の中にある小さい形のため、段・排水口など器具ではない物として表示' };
      else if (a.t === 'bath') { const g = Math.hypot(Math.max(B[0] - Math.max(b[0], b[2]), Math.min(b[0], b[2]) - B[2], 0), Math.max(B[1] - Math.max(b[1], b[3]), Math.min(b[1], b[3]) - B[3], 0)) / f, m = 0.1 * f;
        if (g > 0 && g <= 1.5 && !nestedTubs(segs.filter(s => Math.min(s[0], s[2]) >= Math.min(b[0], b[2]) - m && Math.max(s[0], s[2]) <= Math.max(b[0], b[2]) + m && Math.min(s[1], s[3]) >= Math.min(b[1], b[3]) - m && Math.max(s[1], s[3]) <= Math.max(b[1], b[3]) + m), f).length) R[k] = { shown: 'other', rule: 'beside-tub', confirm: true, reason: 'すぐそばに浴槽の形（入れ子の四角）があり、この箱はその形でないため、洗い場の人の絵・椅子など器具ではない物として表示' }; } }); });
  /* F：同じ部屋の洗面台・流しどうしで、描き方を比べる。1つでも中を描いてある部屋で、中が空の箱は器具ではない（図面全体が箱だけで描いてある時は、比べる相手が無いので何もしない） */
  const T = (items || []).map((a, k) => (a && a.b && a.t !== 'other' && a.t !== 'unknown' ? (R[k] && R[k].shown) || a.t : '')), rooms = new Map();
  T.forEach((t, k) => { if (!/^(counter|sink|slop|trough|kitchen)$/.test(t)) return; const r = find(items[k].b); if (!r) return; const q = innards(items[k].b, segs, f), zi = (zones || []).findIndex(z => (z.faces || []).includes(r.face.i)), key = zi >= 0 ? 'z' + zi : 'f' + r.face.i;
    if (!rooms.has(key)) rooms.set(key, []); rooms.get(key).push({ k, t, some: q.pairs > 0 || q.curves >= 8 || q.dots.length > 0, full: q.pairs > 0 || q.curves >= 8 || (q.dots.length > 0 && q.inner.length > 0), bare: !q.dots.length && !q.curves && !q.big && !q.inner.length && !q.slant && !q.lines.some(s => { const v = Math.abs(s[0] - s[2]) < Math.abs(s[1] - s[3]) ? 0 : 1, c = (s[v] + s[v + 2]) / 2; return c > q.b[v] + 0.03 * f && c < q.b[v + 2] - 0.03 * f; }) }); });   // bare：箱のふちの線は数えない
  rooms.forEach(L => { if (!L.some(e => e.full)) return; L.forEach(e => { const a = items[e.k]; if (!e.bare || a.lock || a.how || !/^(counter|sink|slop)$/.test(e.t) || (R[e.k] && R[e.k].rule === 'room-sk')) return;
    R[e.k] = { shown: 'other', rule: 'room-bare', confirm: true, reason: '同じ部屋のほかの洗面台・流しには鉢や水栓が描いてあるのに、この箱の中には何も描いていないため、ごみ箱・ベビーチェア・おむつ替え台など器具ではない物として表示' }; }); });
  /* F2：部屋に比べる相手が無い時は、図面全体で比べる。図面のほかの洗面台・手洗い（3台以上）には全部、鉢・水栓・排水の丸のどれかが描いてあって、中が空の台が1つだけ、しかもほかの台の 1.5 倍以上長い時。
   * 「洗面」「便所」などの名前がある部屋では使わない（鉢の線が抜けただけの本物の洗面台がある。担当表44番・2026-12-31） */
  { const E = [...rooms.values()].flat().filter(e => /^(counter|sink)$/.test(e.t) && !(R[e.k] && R[e.k].shown === 'other')), O = E.filter(e => !e.some), e = O[0], a = e && items[e.k], len = b => Math.max(Math.abs(b[2] - b[0]), Math.abs(b[3] - b[1]));
    if (O.length === 1 && E.length >= 4 && e.bare && e.t === 'counter' && !a.lock && !a.how && E.every(x => x === e || len(a.b) >= 1.5 * len(items[x.k].b)) && !find(a.b).names.some(n => WET.test(n) || GALLEY.test(n) || COOK.test(n))) R[e.k] = { shown: 'other', rule: 'sheet-bare', confirm: true, reason: `図面のほかの洗面台・手洗い ${E.length - 1} 台には全部、鉢や水栓などが描いてあるのに、この長い箱の中だけ何も描いていないため、棚・収納・流しなど、洗面台ではない物として表示` }; }
  return R;
}
