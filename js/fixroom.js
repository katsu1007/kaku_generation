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
 * 直した物には理由を付け、C・D・E は要確認の印も付ける（黙って消さない）。人が決めた器具（edited・added）・図面の線の形で決めた器具（how。A は除く）には掛けない。
 * 部屋の名前が無い・分からない時は何もしない */

import { slopShape, innards, midLine, isBed, noTableEdge } from './fixextra.js';

const nk = t => String(t || '').normalize('NFKC').replace(/\s+/g, '');
const pip = (x, y, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
const WET = /便所|トイレ|WC|洗面|手洗|脱衣|浴|風呂|シャワー|化粧室|パウダー|toilet|restroom|lavatory|bath|サニタリ/i;
const COOK = /キッチン|台所|厨房|調理|給湯|湯沸|パントリー|配膳|LDK|DK|休憩|食堂|カフェ|調乳|スタッフ|STAFF|kitchen|pantry/i;
const DRY = /寝室|洋室|和室|洋間|子供室|子ども室|居室|居間|客間|書斎|リビング|LDK|DK|ダイニング|事務|会議|応接|打合|商談|執務|役員|社長|診察|相談|面談|待合|受付|教室|保育|遊戯|売場|客席|休憩|食堂|スタッフ|STAFF|ラウンジ|ホール|WIC|クロー?ゼット|納戸|倉庫|物入|押入/i;
const GALLEY = /給湯|湯沸|厨房|調理|台所|パントリー|^(ミニ|システム)?キッチン$|^kitchen$|^pantry$/i;
const REST = /寝室|子供室|子ども室|待合|会議|応接|客席|リビング|LDK/;   // 手洗いがあれば必ず排水・水栓の丸を描く部屋（丸いだけの物は、照明・いす・机）
const MOP = /掃除|用具|清掃|SK|汚物|洗濯場/i;
const SHAMPOO = /シャンプー|サロン|美容|理容/;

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

/* items: [{ t（画面に出す種類）, b, lock（人が決めた器具）, how（線の形で決めた器具） }]。戻り：同じ並びで、直す物だけ { shown, rule, reason, confirm } */
export function roomTypes(items = [], { faces = [], zones = [], texts = [], segs = [], scale = 1 } = {}) {
  const f = Number(scale) > 0 ? Number(scale) : 1, find = roomFinder({ faces, zones, texts, max: 300 * f * f }), sk = (texts || []).filter(t => t && /^S\.?K\.?$/i.test(nk(t.t)));
  const mm = v => Math.round(v * 1000);
  return (items || []).map(a => {
    if (!a || !a.b || a.lock || a.t === 'other' || a.t === 'unknown') return null;
    const w = Math.abs(a.b[2] - a.b[0]) / f, h = Math.abs(a.b[3] - a.b[1]) / f, S = Math.min(w, h), L = Math.max(w, h);
    if (!/^(counter|sink|bath|toilet|urinal)$/.test(a.t)) return null;
    if (a.t === 'sink' && S >= 0.35 && L <= 0.75 && !a.how) { const d = t => Math.max(Math.min(a.b[0], a.b[2]) - t.x, t.x - Math.max(a.b[0], a.b[2]), Math.min(a.b[1], a.b[3]) - t.y, t.y - Math.max(a.b[1], a.b[3]), 0);
      if (sk.some(t => d(t) <= 0.35 * f)) return { shown: 'slop', rule: 'room-sk', confirm: false, reason: 'すぐそばに「SK」の文字があるため、SK（掃除流し）と表示' }; }
    const q = a.how ? null : innards(a.b, segs, f), basin = q && (q.pairs > 0 || q.curves >= 8 || q.inner.some(r => q.dots.some(o => o.x > r[0] && o.x < r[2] && o.y > r[1] && o.y < r[3])));   // basin：鉢・排水・水栓の形がある
    if (q && segs.length) {
      if ((a.t === 'sink' || a.t === 'counter') && slopShape(a.b, segs, f) === 'sk') return { shown: 'slop', rule: 'shape-sk', confirm: false, reason: `ほぼ正方形（${mm(S)}×${mm(L)}mm）の箱の中に、四角い深い槽と真ん中の排水の丸があるため、SK（掃除流し）と表示` };
      if (a.t === 'counter' && !q.pairs && q.curves < 8 && midLine(q)) return { shown: 'other', rule: 'shape-midline', confirm: true, reason: '真ん中に長い線が1本通っていて、鉢や水栓の形が無いため、ハンガーパイプのある収納・ベビーシートなど器具ではない物として表示' };
      if (a.t === 'counter' && !q.pairs && noTableEdge(a.b, segs, f)) return { shown: 'other', rule: 'shape-noedge', confirm: true, reason: '台のふちになる直線が、上下左右のどこにも無いため、会社のマーク・いすなど器具ではない物として表示' };
      if ((a.t === 'counter' || a.t === 'bath') && isBed(q, segs)) return { shown: 'other', rule: 'shape-bed', confirm: true, reason: '長さ 2m 前後の台の片方の端だけに枕の形があるため、寝台（診察台・ベッド）として、器具ではない物として表示' };
      if ((a.t === 'toilet' || a.t === 'bath') && q.pairs > 0 && q.top && (a.t === 'toilet' || q.span <= 0.5) && q.S >= 0.28) return { shown: 'counter', rule: 'shape-basin', confirm: true, reason: `${a.t === 'toilet' ? '外側が四角い台で' : '浴槽の内側の形が無く'}、排水と水栓の丸が組であるため、洗面台と表示` };
    }
    const r = find(a.b); if (!r || !r.names.length || r.area / (f * f) > 300) return null;
    const is = re => r.names.some(n => re.test(n)), nm = re => r.names.find(n => re.test(n)), wet = is(WET);
    const only = !wet && is(GALLEY);   // 流し台しか置かない部屋（給湯室・厨房）：大きさを問わない
    if (a.t === 'counter' && !wet && (only ? L >= 0.4 && S >= 0.3 && S <= 0.8 : L >= 1.1 && S >= 0.55 && S <= 0.76 && is(COOK))) return { shown: 'kitchen', rule: 'room-kitchen', confirm: false, reason: `「${nm(only ? GALLEY : COOK)}」にある長さ ${mm(L)}mm・奥行 ${mm(S)}mm の台なので、キッチン（流し台）と表示` };
    if (a.how) return null;
    if (a.t === 'sink' && S >= 0.42 && L <= 0.75 && is(MOP) && !wet) return { shown: 'slop', rule: 'room-sk', confirm: false, reason: `「${nm(MOP)}」にある ${mm(S)}×${mm(L)}mm の流しなので、SK（掃除流し）と表示` };
    if (a.t === 'bath' && L < 0.75 && is(/便所|トイレ|WC/i)) return { shown: 'toilet', rule: 'room-small-toilet', confirm: true, reason: `「${nm(/便所|トイレ|WC/i)}」にあり、浴槽にしては小さい（${mm(S)}×${mm(L)}mm）ため、幼児用などの便器として表示` };
    if (wet) return null;
    if (a.t === 'urinal' && is(SHAMPOO)) return { shown: 'other', rule: 'room-not-fixture', confirm: true, reason: `「${nm(SHAMPOO)}」にあるため、小便器ではなくシャンプー台など、器具ではない物として表示` };
    if (!is(DRY)) return null;
    const why = `「${nm(DRY)}」にあり`;
    if (a.t === 'bath') return { shown: 'other', rule: 'room-not-fixture', confirm: true, reason: `${why}、浴槽のある部屋ではないため、机・食卓など器具ではない物として表示` };
    if ((a.t === 'toilet' || a.t === 'urinal') && r.area / (f * f) >= 6) return { shown: 'other', rule: 'room-not-fixture', confirm: true, reason: `${why}、便所ではない ${Math.round(r.area / (f * f))}㎡ の部屋なので、椅子など器具ではない物として表示` };
    if (segs.length && ((a.t === 'counter' || (a.t === 'sink' && !q.dots.length)) && !basin || (a.t === 'sink' && !q.dots.length && is(REST)))) return { shown: 'other', rule: 'room-not-fixture', confirm: true, reason: `${why}、中に鉢や水栓の形が無いため、収納・机など器具ではない物として表示` };
    return null;
  });
}
