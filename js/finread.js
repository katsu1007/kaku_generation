/* 図面に書いてある仕上げ（床・壁・天井・巾木）を読む。画面に触らない（kaku_generation・2026-12-28）。
 *
 * 本物の改修の図面には、部屋ごとの仕上げが「改修前・改修後」の両方で書いてある事が多い。書き方は次の3通り。
 *   箱：部屋の名前の下に「床：カーペット」「壁：クロス」「天井：岩綿吸音板」が縦に並ぶ（≪改修前≫≪改修後≫で2組並ぶ事もある）
 *   表：「床・巾木・壁・天井」の見出しが横に並び、「既設」「改修後」の行がある
 *   仕様表：「床・壁・天井・巾木」が縦に並び、右に材料が書いてある（部屋の名前は無い。図の全部に共通の仕様）
 * 改修前＝何をはがすか、改修後＝何を貼るか。読んだ物は見せるだけで、人が決めるまで明細には入れない。
 * 材料の言葉から品目を選ぶ所（toItem）で、図面に書いていない事（クロスの等級・塗料の種類など）を選んだ時は、必ず「確かめてください」の印（ask）を付ける。 */
import { joinTexts, isRoomName } from './reader2/text.js';

export const PARTS = ['床', '壁', '天井', '巾木'];
const nk = t => String(t == null ? '' : t).normalize('NFKC').replace(/[〜～]/g, '~').replace(/\s+/g, ' ').trim(), tight = t => nk(t).replace(/\s+/g, '');
const KEY = /^[・※■●]?(床|壁|天井|巾木)(?:仕上げ?)?\s*[:：]\s*(\S.*)$/, HEAD = /^(床|壁|天井|巾木)(?:仕上げ?)?(?:[、,・].{0,8})?(?:\([^)]*\))?$/;
const OLD = /^(?:改修前|既設|既存|現況|現状|変更前)(?:仕上げ?|仕様)?$/, NEW = /^(?:改修後|新設|計画|変更後|改修案|新規)(?:仕上げ?|仕様)?$/;
const bare = t => tight(t).replace(/^[≪《<【\[(「■●○◎*]+|[≫》>】\])」■●]+$/g, '');
export const stateOf = t => { const s = bare(t); return OLD.test(s) ? 'old' : NEW.test(s) ? 'new' : ''; };
const med = L => { const S = L.slice().sort((a, b) => a - b); return S.length ? S[S.length >> 1] : 0; };

/* 「廊下・階段室」：1つの箱に部屋がいくつか書いてある時は分ける */
const namesOf = t => { const w = nk(t).replace(/[・、]+$/, ''), L = splitNames(w); return L.length > 1 ? [w, ...L] : L; };   // 「総務・経理」のように、つないだ名前で1つの部屋の事もあるので、元の名前も残す
const splitNames = t => nk(t).split(/[・、\/／](?![^(（]*[)）])/).map(s => s.trim()).filter(Boolean);

/* ---- 箱 ---- */
function blocks(T) {
  const K = T.map(t => { const m = KEY.exec(nk(t.t)); return m ? { ...t, part: m[1], v: m[2].trim() } : null; }).filter(Boolean).sort((a, b) => b.y - a.y), used = new Set(), G = [];
  for (const a of K) { if (used.has(a)) continue;
    const g = [a]; used.add(a);
    for (;;) { const last = g[g.length - 1], gap = g.length > 1 ? g[0].y - g[1].y : 0.8;
      const n = K.filter(k => !used.has(k) && Math.abs(k.x - a.x) <= 0.4 && last.y - k.y > 0.03 && last.y - k.y <= Math.min(1.6, Math.max(gap * 2.3, 0.3)) && !g.some(q => q.part === k.part)).sort((p, q) => q.y - p.y)[0];
      /* 間に別の状態の見出し（≪改修後≫）がはさまる時は、別の組 */
      if (!n || T.some(t => stateOf(t.t) && Math.abs(t.x - a.x) <= 1 && t.y < last.y - 0.02 && t.y > n.y + 0.02)) break;
      g.push(n); used.add(n); }
    G.push(g); }
  /* 図を重ねて2回描いた字（同じ所の同じ組）は1つに */
  const seen = new Set(), L = [];
  for (const g of G) { const key = g.map(k => `${Math.round(k.x * 5)},${Math.round(k.y * 5)},${k.part}`).join('|'); if (seen.has(key)) continue; seen.add(key);
    const sp = g.length > 1 ? med(g.slice(1).map((k, i) => g[i].y - k.y)) : 0.3, x = g[0].x, y1 = g[0].y, y0 = g[g.length - 1].y;
    const up = T.filter(t => t.y > y1 + 0.02 && t.y - y1 <= sp * 4 + 0.1 && Math.abs(t.x - x) <= Math.max(1.2, sp * 4) && !KEY.test(nk(t.t))).sort((a, b) => a.y - b.y);
    const st = up.find(t => stateOf(t.t) && t.y - y1 <= sp * 2.2 && Math.abs(t.x - x) <= Math.max(0.6, sp * 2)), top = st ? st.y : y1;
    const nm = up.filter(t => t !== st && t.y > top + 0.02 && t.y - top <= sp * 3 && isNameLine(t.t))[0];
    let names = []; if (nm) { const row = T.filter(t => Math.abs(t.y - nm.y) <= sp * 0.35 && t.x >= nm.x - 0.05 && t.x - nm.x <= Math.max(3, sp * 10) && !stateOf(t.t) && !/^[\d,.]+$/.test(tight(t.t))).sort((a, b) => a.x - b.x); names = namesOf(row.map(t => nk(t.t)).join('')); }
    const parts = {}; g.forEach(k => { parts[k.part] = { t: k.v }; });
    const notes = T.filter(t => /^※/.test(nk(t.t)) && Math.abs(t.x - x) <= 0.5 && t.y < y1 && t.y > y0 - sp * 1.3).map(t => nk(t.t).replace(/^※/, ''));
    L.push({ kind: 'box', names, state: st ? stateOf(st.t) : '', parts, notes, x, y: y1, y0, sp }); }
  /* 名前は上の組（改修前）にだけ書いてある：すぐ上の組の名前を継ぐ */
  L.sort((a, b) => b.y - a.y);
  for (const e of L) if (!e.names.length && e.state) { const u = L.filter(o => o !== e && o.names.length && Math.abs(o.x - e.x) <= 0.4 && o.y0 > e.y && o.y0 - e.y <= e.sp * 5 && o.state !== e.state).sort((a, b) => a.y0 - b.y0)[0]; if (u) e.names = u.names; }
  return L;
}
const isNameLine = t => { const s = nk(t); if (!s || stateOf(s) || /^[\d,.\-~×xX]+$/.test(tight(s))) return false; return splitNames(s).some(n => isRoomName(n) || isRoomName(n.replace(/\(.*?\)/g, ''))); };

/* ---- 表 ---- 見出し（床・壁・天井が横に並ぶ）。列の境目は縦の罫線、無い時は見出しの並びで決める */
function tables(T, segs) {
  const H = T.filter(t => HEAD.test(tight(t.t))).map(t => ({ ...t, part: HEAD.exec(tight(t.t))[1] })), out = [], seen = new Set();
  for (const f of H.filter(h => h.part === '床')) {
    const row = p => H.filter(h => h.part === p && Math.abs(h.y - f.y) <= 0.3 && h.x > f.x && h.x - f.x <= 25).sort((a, b) => a.x - b.x)[0], w = row('壁'), c = row('天井'), b = row('巾木'); if (!w || !c) continue;
    const key = `${Math.round(f.x * 5)},${Math.round(f.y * 5)}`; if (seen.has(key)) continue; seen.add(key);
    const hs = [f, w, c, ...(b && b.x < c.x + 25 ? [b] : [])].sort((p, q) => p.x - q.x), xl = f.x - 9, xr = c.x + 6;
    const V = [...new Set(segs.filter(s => s && Math.abs(s[0] - s[2]) <= 0.01 && s[0] > xl && s[0] < xr && Math.min(s[1], s[3]) < f.y - 0.1 && Math.max(s[1], s[3]) > f.y + 0.05).map(s => Math.round(s[0] * 50) / 50))].sort((p, q) => p - q);
    const iv = x => { let k = 0; while (k < V.length && V[k] <= x) k++; return k; }, lined = new Set(hs.map(h => iv(h.x))).size === hs.length && V.length > hs.length && hs.every(h => iv(h.x) > 0);
    const others = T.filter(t => Math.abs(t.y - f.y) <= 0.3 && t.x > xl && t.x < xr + 6 && !hs.some(h => Math.abs(h.x - t.x) < 0.01)).map(t => ({ x: t.x, part: '' })), cols = [...hs, ...others].sort((p, q) => p.x - q.x);
    const partOf = x => { if (lined) { const k = iv(x), h = hs.find(q => iv(q.x) === k); return h ? h.part : ''; } const h = cols.find(q => q.x >= x - 0.3); return h ? h.part : ''; };
    const left = lined ? V[iv(f.x) - 1] : f.x - 2.5;
    /* 行：床の列より左にある「既設・改修後」。無い表は、部屋の名前の行 */
    const L0 = T.filter(t => t.x > xl && t.x < left + 0.05 && t.y < f.y - 0.05).sort((p, q) => q.y - p.y), S = L0.filter(t => stateOf(t.t)), N = L0.filter(t => !stateOf(t.t) && (isNameLine(t.t) || splitNames(t.t).some(n => /スペース$|待合$|ロビー$|ホール$|コーナー$/.test(n))));
    /* 見出しの上に部屋の名前がある表（部屋ごとに見出しが付く）と、間に部屋の名前の段がはさまる表 */
    const wide = T.filter(t => t.x > xl && t.x < xr && t.y <= f.y + 1.2 && isNameLine(t.t) && !KEY.test(nk(t.t)) && !partText(t.t)), rows = S.length ? S : N; if (!rows.length) continue;
    let last = f.y; const R = []; const gaps = rows.slice(1).map((r, i) => rows[i].y - r.y).filter(g => g > 0.05), mg = med(gaps) || 1.2;
    for (const r of rows) { if (last - r.y > Math.max(3, mg * 3)) break; if (R.length && Math.abs(R[R.length - 1].y - r.y) < 0.05) continue; R.push(r); last = r.y; }
    R.forEach((r, i) => {
      const HL = segs.filter(s => s && Math.abs(s[1] - s[3]) <= 0.01 && Math.min(s[0], s[2]) <= f.x && Math.max(s[0], s[2]) >= f.x && s[1] < f.y).map(s => s[1]), above = HL.filter(y => y > r.y), below = HL.filter(y => y <= r.y);
      const nx = R[i + 1], pv = R[i - 1], yl0 = below.length ? Math.max(...below) : null, yl1 = above.length ? Math.min(...above) : null;
      /* 罫線が、となりの行の見出しより向こうにある時（既設と改修後の間に横線が無い表）は、見出しの高さで分ける */
      const y1 = yl1 != null && yl1 - r.y <= mg * 1.5 && !(pv && yl1 >= pv.y) ? yl1 : r.y + mg * 0.25, y0 = yl0 != null && r.y - yl0 <= mg * 2.5 && !(nx && yl0 <= nx.y) ? yl0 : (nx ? nx.y : r.y - mg) + mg * 0.25, parts = {}, notes = [];
      T.filter(t => t.y < y1 && t.y > y0 && t.x >= left - 0.05 && t.x < xr).sort((p, q) => q.y - p.y || p.x - q.x).forEach(t => { const p = partOf(t.x), v = nk(t.t); if (!p || /^[-ー−]+$/.test(v)) return; if (/^※/.test(v)) { (parts[p] || (parts[p] = { t: '' })).sub = v.replace(/^※\s*/, ''); return; } parts[p] = { ...(parts[p] || {}), t: (parts[p] && parts[p].t ? parts[p].t + ' ' : '') + v }; });
      const nm = (S.length ? [...N, ...wide] : [r]).filter(t => t.y >= r.y - mg * 0.35).sort((p, q) => p.y - q.y)[0], names = nm ? namesOf(nm.t) : [];
      if (PARTS.some(p => parts[p] && parts[p].t)) out.push({ kind: 'table', names, state: S.length ? stateOf(r.t) : '', parts, notes, x: r.x, y: r.y, y0 }); });
  }
  return out;
}
const partText = t => HEAD.test(tight(t)) || /タイル|クロス|塗装|シート|吸音|カーペット|巾木|ボード/.test(t);

/* ---- 仕様表 ---- 「床・壁・天井・巾木」が縦に並び、右に材料 */
function specs(T) {
  const K = T.filter(t => /^(床|壁|天井|巾木)$/.test(tight(t.t))).map(t => ({ ...t, part: tight(t.t) })).sort((a, b) => b.y - a.y), used = new Set(), out = [];
  for (const a of K.filter(k => k.part === '床')) { if (used.has(a)) continue;
    const g = [a]; for (const p of ['壁', '天井', '巾木']) { const last = g[g.length - 1], n = K.filter(k => k.part === p && !used.has(k) && Math.abs(k.x - a.x) <= 0.35 && last.y - k.y > 0.05 && last.y - k.y <= 1.6).sort((x, y) => y.y - x.y)[0]; if (n) g.push(n); }
    if (g.length < 3) continue; g.forEach(k => used.add(k));
    const sp = med(g.slice(1).map((k, i) => g[i].y - k.y)), parts = {};
    const right = T.filter(t => t.x > a.x + 0.15 && t.x - a.x <= Math.max(2.5, sp * 8) && t.y <= a.y + sp * 0.6 && t.y >= g[g.length - 1].y - sp * 0.6 && !g.includes(t));
    const x1 = right.length ? Math.min(...right.map(t => t.x)) : 0;
    right.filter(t => t.x - x1 <= 0.4).sort((p, q) => q.y - p.y).forEach(t => { const k = g.slice().sort((p, q) => Math.abs(p.y - t.y) - Math.abs(q.y - t.y))[0], v = nk(t.t); parts[k.part] = { t: (parts[k.part] ? parts[k.part].t + ' ' : '') + v }; });
    const hd = T.filter(t => t.y > a.y + 0.05 && t.y - a.y <= sp * 2.6 && t.x > a.x - 1 && t.x - a.x <= 3.5 && /仕様|仕上|現況|既設|改修|プラン|計画/.test(nk(t.t))).sort((p, q) => p.y - q.y)[0], h = hd ? nk(hd.t) : '';
    if (Object.keys(parts).length >= 2) out.push({ kind: 'spec', names: [], title: h, state: /現況|現状|既設|既存|改修前/.test(h) ? 'old' : 'new', parts, notes: [], x: a.x, y: a.y, y0: g[g.length - 1].y }); }
  return out;
}

/* 部屋の名前の芯：階・棟の頭と「室・所・スペース」などの尻を取って比べる。便所の書き方はそろえる */
export function nameCore(t) {
  let s = tight(t).replace(/\([^)]*\)/g, '').replace(/^(?:本館|別館|新館|旧館|本社|[A-Z]棟)?(?:B?\d{1,2}(?:階|F))?/i, '').replace(/お客様|来客用?/, '');
  if (/^(WC|トイレ|便所|化粧室|お?手洗い?)$/i.test(s)) return 'WC';
  for (let k = 0; k < 3; k++) s = s.replace(/(?:室|所|場|スペース|コーナー|エリア|ルーム|ホール)$/, '') || s;
  return s;
}
const wcSex = t => { const s = tight(t); return /男|\bM\b|[(（/]M/.test(s) ? 'm' : /女|\bW\b|[(（/][WF]/.test(s) ? 'w' : ''; }, isWC = t => /WC|トイレ|便所|化粧室/i.test(tight(t));
/* 2つの名前の近さ：3＝同じ、2＝芯が同じ、1＝片方がもう片方で終わる（「1階ロビー 事務所スペース」と「事務スペース」）、0＝別 */
export function nameFit(a, b) {
  const p = tight(a).replace(/\((?:M\/W|W\/M|男女)\)/i, ''), q = tight(b).replace(/\((?:M\/W|W\/M|男女)\)/i, ''); if (!p || !q) return 0; if (p === q) return 3;
  if (isWC(p) && isWC(q)) { const u = wcSex(p), v = wcSex(q); return u && v && u !== v ? 0 : 2; }
  const m = /^男女(.+)$/; for (const [x, y] of [[p, q], [q, p]]) { const g = m.exec(x); if (g && new RegExp('^(?:男子?|女子?)' + g[1].replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$').test(y)) return 2; }
  const c = nameCore(p), d = nameCore(q); if (c && c === d) return 2;
  if (c.length >= 2 && d.length >= 2 && !/[A-Z0-9]$/i.test(c + d) && (c.endsWith(d) || d.endsWith(c))) return 1;
  return 0;
}

/* 図面の字から、書いてある仕上げを全部読む。戻り：[{ id, names, title, kind, old, new, notes, at }]（old・new：{ 床: { t, sub }, … }。old＝改修前、new＝改修後） */
export function readFinishes({ texts = [], segs = [], sheets = [], faces = [], off = {} } = {}) {
  const A = (texts || []).filter(t => t && isFinite(t.x) && isFinite(t.y) && nk(t.t)).map(t => ({ t: nk(t.t), x: +t.x, y: +t.y })), T = joinTexts(A).texts; if (A.length < 3) return [];
  /* 表と仕様表は、つなぐ前の字も使う（縦に並んだ「床」「壁」を1つの言葉につないでしまうため） */
  const U = [...A, ...T.filter(t => t.from)], E = [...blocks(T), ...tables(U, segs || []), ...specs(A)];
  /* 図の見出し（「現況図」）の中にある、改修前・改修後の書いていない組は、改修前 */
  const now = e => { const k = sheetAt(sheets, e.x, e.y); return k >= 0 && sheets[k].kind === 'now'; };
  const out = [];
  for (const e of E) {
    let old = null, nw = null;
    if (e.state === 'old') old = e.parts; else if (e.state === 'new') nw = e.parts;
    else { /* 「Pタイル→フロアタイル」のように、前と後が1行に書いてある物 */
      PARTS.forEach(p => { const v = e.parts[p]; if (!v) return; const m = /^(.*?)\s*(?:→|⇒|->|=>)\s*(.+)$/.exec(v.t); if (m) { if (m[1]) (old || (old = {}))[p] = { t: m[1] }; (nw || (nw = {}))[p] = { ...v, t: m[2] }; } else if (now(e)) (old || (old = {}))[p] = v; else (nw || (nw = {}))[p] = v; }); }
    /* 同じ部屋の、改修前と改修後を1つにまとめる */
    const mate = e.state && out.find(o => o.kind === e.kind && (e.state === 'old' ? !o.old : !o.new) && o.stated && (e.names.length ? o.names.join() === e.names.join() && Math.abs(o.at[0] - e.x) < 1 : e.kind === 'spec'));
    if (mate) { if (old) mate.old = old; if (nw) mate.new = nw; mate.notes.push(...e.notes); if (e.title && mate.title && mate.title !== e.title) mate.title += '・' + e.title; continue; }
    out.push({ id: 'n' + out.length, kind: e.kind, names: e.names, title: e.title || '', old, new: nw, notes: e.notes.slice(), at: [e.x, e.y], stated: !!e.state, sheet: sheetAt(sheets, e.x, e.y) });
  }
  /* どの部屋の中に書いてあるか（外の大きい区画・「区画ではない」所は除く） */
  const live = (faces || []).filter(f => f && f.poly && f.poly.length > 2 && f.area <= 300 && !(off || {})[f.i]).sort((a, b) => a.area - b.area);
  out.forEach(e => { const f = live.find(f => pip(e.at[0], e.at[1], f.poly)); e.face = f ? f.i : null; });
  return out;
}

/* 図（図枠）の番号。どの図にも入っていなければ -1 */
const sheetAt = (sheets, x, y) => (sheets || []).findIndex(s => s && Array.isArray(s.box) && x >= s.box[0] && x <= s.box[2] && y >= s.box[1] && y <= s.box[3]);
const pip = (x, y, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
const fitOf = (e, name) => Math.max(0, ...e.names.map(n => nameFit(n, name || '')));

/* ---- 部屋とのつなぎ ---- room：{ name, faces（区画の番号）, at（部屋の中の点） }。戻り：{ entry, by }（by：'name'＝名前、'in'＝部屋の中の書き込み、'all'＝図に共通の仕様）か null。
 * 同じくらい近い物が2つあって中身が違う時は決めない（{ entry: null, ambiguous }）。
 * 箱は、同じ図の中の部屋にだけ使う（1階の箱を、2階の似た名前の部屋に使わない）。別の図の物は、現況図にある同じ名前の部屋の「改修前」だけ */
const sig = e => PARTS.map(p => [e.old, e.new].map(v => (v && v[p] ? v[p].t : '')).join('>')).join('|');
export function matchFinish(entries, room, sheets = []) {
  const L = entries || [], rs = room.at ? sheetAt(sheets, room.at[0], room.at[1]) : -1, inside = e => e.face != null && (room.faces || []).includes(e.face);
  const near = e => e.kind !== 'box' || e.sheet < 0 || rs < 0 || e.sheet === rs, far = (e, f) => !near(e) && f === 3 && !e.new && (sheets[e.sheet] || {}).kind === 'now';
  const N = L.map(e => { const f = fitOf(e, room.name); return { e, s: !f ? 0 : near(e) ? f * 10 + (inside(e) ? 5 : 0) + (e.old && e.new ? 2 : 0) : far(e, f) ? 5 : 0 }; }).filter(q => q.s > 0).sort((a, b) => b.s - a.s);
  let got = null;
  if (N.length) { const top = N.filter(q => q.s === N[0].s); if (new Set(top.map(q => sig(q.e))).size > 1) return { entry: null, ambiguous: top.map(q => q.e) }; got = { entry: N[0].e, by: 'name' }; }
  /* 部屋の名前の無い書き込み：部屋の中の物（「床：塗装塗分け」）、どの部屋の中でもない所に2つ以上並べて書いてある物（その図の部屋に共通） */
  const plain = L.filter(e => !e.names.length && e.kind !== 'spec'), I = plain.filter(inside), G = plain.filter(e => e.face == null && e.sheet === rs && PARTS.filter(p => (e.new && e.new[p]) || (e.old && e.old[p])).length >= 2), all = L.filter(e => e.kind === 'spec');
  if (!got && I.length) got = { entry: I[0], by: 'in' };
  if (!got && G.length === 1) got = { entry: G[0], by: 'all' };
  if ((!got || got.by === 'in') && all.length === 1) { const g = all[0]; got = { entry: got ? { ...g, id: g.id + '+' + got.entry.id, old: mix(g.old, got.entry.old), new: mix(got.entry.new, g.new) } : g, by: 'all' }; }
  return got;
}
/* 仕上げの箱にだけ部屋の名前が書いてある図：どの部屋にも付いていない箱が1つ、名前の無い 8㎡ 以上の区画が1つだけの時、その名前を候補にする。
 * 箱は部屋のま横か、ま上・ま下（12m まで）にある物だけ。戻り：{ 区画の番号: 名前 } */
export function namesFromBoxes(entries, faces, { off = {}, names = {}, sheets = [], marks = null } = {}) {
  const r = {}, out = i => { const m = marks && (marks[i] || marks[String(i)]); return !!(off || {})[i] || !!(m && m.s === 'out'); }; (sheets || []).forEach((S, k) => {
    const live = (faces || []).filter(f => f && f.poly && f.poly.length > 2 && f.area <= 300 && !out(f.i) && Number.isFinite(f.cx) && sheetAt(sheets, f.cx, f.cy) === k), nm = f => names[f.i] || names[String(f.i)] || (isRoomName(f.name) ? f.name : '');
    const B = (entries || []).filter(e => e.kind === 'box' && e.names.length && e.sheet === k && e.face == null && !live.some(f => nm(f) && String(nm(f)).split('・').some(n => fitOf(e, n)))), U = live.filter(f => f.area >= 8 && !nm(f));
    if (B.length !== 1 || U.length !== 1) return; const [x, y] = B[0].at, X = U[0].poly.map(p => p[0]), Y = U[0].poly.map(p => p[1]), dx = Math.max(Math.min(...X) - x, x - Math.max(...X), 0), dy = Math.max(Math.min(...Y) - y, y - Math.max(...Y), 0);
    if (Math.min(dx, dy) === 0 && Math.max(dx, dy) <= 12) r[U[0].i] = B[0].names[0]; });
  return r;
}
const mix = (a, b) => { if (!a || !b) return a || b; const o = {}; PARTS.forEach(p => { if (a[p] || b[p]) o[p] = a[p] && b[p] ? { t: a[p].t + ' ' + b[p].t, sub: a[p].sub || b[p].sub } : a[p] || b[p]; }); return o; };

/* ---- 材料の言葉 → 品目 ---- 戻り：{ id, ask }。ask：図面に書いていない事を選んだ時の「確かめてください」の文。id が '' は「入れない」、null は「合う品目が無い」 */
const OF = { oldF: [[/塗装|塗床|防塵|コンクリート|モルタル|土間/, '', '塗装・下地のままなので、解体は入れません'], [/タイルカーペット/, 'w-dF-tc'], [/カーペット|じゅうたん|絨毯/, 'w-dF-carpet'], [/フロ[アー]+タイル|P[・.]?タイル|塩ビ.?タイル/i, 'w-dFloor', 'フロアタイル・Pタイルの解体は品目に無いので「一般」にしています'], [/長尺|シート|CF|クッション/i, 'w-dF-cf'], [/フローリング|縁甲板|木質/, 'w-dF-fl'], [/畳/, 'w-dF-tatami'], [/タイル|石貼|御影/, 'w-dF-tile']],
  newF: [[/フロ[アー]+タイル|P[・.]?タイル|塩ビ.?タイル/i, 'f-ft'], [/タイルカーペット/, 'f-tc'], [/長尺/, 'f-ls'], [/CF|クッション/i, 'f-cf'], [/フローリング/, 'f-fl', 'フローリングの種類は書いていません'], [/600角|600[×x*]600/i, 'f-tile600'], [/300角|300[×x*]300/i, 'f-tile300'], [/エポキシ/, 'f-epx'], [/ウレタン/, 'f-pu'], [/塗装|塗床|塗替/, 'f-pu', '塗料の種類は書いていないので「ウレタン」にしています']],
  oldW: [[/クロス|壁紙/, 'w-dW-cloth'], [/タイル/, 'w-dW-tile'], [/板張|羽目|腰板/, 'w-dW-wood'], [/化粧板|パネル|ボード|PB|ケイカル|セラール/i, 'w-dW-board'], [/塗装|EP|モルタル|コンクリート|漆喰/i, '', '塗装・下地のままなので、解体は入れません']],
  newW: [[/セラール/, 'wl-panel', 'セラール（不燃化粧板）は品目に無いので、近い「キッチンパネル」にしています'], [/キッチンパネル/, 'wl-panel'], [/化粧ケイカル/, 'wl-kkc'], [/クロス|壁紙/, 'wl-cloth', 'クロスの等級は書いていないので「量産品」にしています'], [/タイル/, 'wl-tile'], [/珪藻土/, 'wl-keiso'], [/漆喰/, 'wl-shikkui'], [/AEP/i, 'wl-aep'], [/EP/i, 'wl-ep'], [/塗装|塗替/, 'wl-ep', '塗料の種類は書いていないので「EP」にしています'], [/化粧板|化粧合板/, 'wl-ply', '化粧板の種類は書いていないので「化粧合板」にしています']],
  oldC: [[/岩綿|吸音|ジプトーン|ソーラトン/, 'w-dC-gyp'], [/クロス/, 'w-dC-cloth'], [/板張/, 'w-dC-wood'], [/ケイカル|ボード|PB/i, 'w-dC-board'], [/塗装|EP/i, '', '塗装のままなので、解体は入れません']],
  newC: [[/岩綿|ソーラトン/, 'c-sol9', '厚みは書いていないので「9mm」にしています'], [/ジプトーンライト/, 'c-gypL'], [/ジプトーン/, 'c-gyp33'], [/クロス/, 'c-cloth', 'クロスの等級は書いていないので「量産品」にしています'], [/化粧ケイカル/, 'c-kkc'], [/AEP/i, 'c-aep'], [/EP/i, 'c-ep'], [/塗装|塗替/, 'c-ep', '塗料の種類は書いていないので「EP」にしています']],
  newB: [[/ソフト|ビニル|ビニール/, 't-hsoft'], [/無垢/, 't-hsolid'], [/木製|木巾木|MDF/i, 't-hmdf']] };
const MAIN = t => nk(t).replace(/\([^)]*\)/g, ' '), SUB = t => { const m = /\(([^)]*)\)/.exec(nk(t)); return m && !/F☆|JIS/.test(m[1]) ? m[1] : ''; };
export const toItem = (kind, text) => { const s = MAIN(text); for (const [re, id, ask] of OF[kind] || []) if (re.test(s)) return { id, ask: ask || '' }; return { id: null, ask: '' }; };
const KEEP = /既設のまま|既存のまま|現状(?:のまま)?$|そのまま|既設利用|既設再利用|既存利用|流用/, OVER = /上施工|上貼|重ね貼|カバー工法/, NONE = /^(?:無し|なし|無|-|—)$/;
const KEYS = { 床: ['F', 'fD', 'fF'], 壁: ['W', 'wD', 'wF'], 天井: ['C', 'cD', 'cF'], 巾木: ['B', '', 'bF'] };

/* 1つの部屋に入れる物を、床・壁・天井・巾木ごとに決める。has(id)：単価マスターにその品目があるか。
 * 戻り：[{ part, old, new（書いてある字）, slots: { 枠: 品目id }, on（はじめからチェックを付けるか）, notes: [文] }] */
export function finPlan(entry, has = () => true) {
  if (!entry) return []; const both = !!(entry.old && entry.new);
  return PARTS.map(part => {
    const o = entry.old && entry.old[part], n = entry.new && entry.new[part]; if (!o && !n) return null;
    const [K, dk, fk] = KEYS[part], slots = {}, notes = [], ot = o ? o.t : '', nt = n ? n.t : ''; let on = true;
    const put = (k, r, t) => { if (!r) return; if (r.id && has(r.id)) { slots[k] = r.id; if (r.ask) notes.push(r.ask); } else if (r.id === '') { if (r.ask) notes.push(r.ask); } else notes.push(`「${t}」に合う品目がありません。部屋の「仕上げ」の欄で選んでください`); };
    const keep = nt && KEEP.test(nt), paint = /塗装|塗替|EP/i.test(nt), redo = /塗替|塗分|塗り分|塗り替|張替|貼替|張り替|貼り替|取替|新設|新規|更新/.test(nt);
    if (n && !NONE.test(nt)) { if (keep && !paint) notes.push('既設のまま使うと書いてあるので、入れません'); else put(fk, toItem('new' + K, nt), nt); }
    if (o && dk && !NONE.test(ot)) {
      if (both && !n) notes.push('改修後の仕上げが書いてないので、解体は入れません');
      else if (keep) { if (paint) notes.push('既設の上に塗ると書いてあるので、解体は入れません'); }
      else if (OVER.test(nt)) notes.push('既設の上に貼ると書いてあるので、解体は入れません');
      else put(dk, toItem('old' + K, ot), ot); }
    /* 改修前と改修後が同じ材料：替えない所かもしれないので、はじめはチェックを外しておく */
    if (o && n && !keep && !redo) { const a = toItem('new' + K, ot).id, b = toItem('new' + K, nt).id; if ((a && a === b && !(/P[・.]?タイル/i.test(ot) && !/P[・.]?タイル/i.test(nt))) || MAIN(ot).trim() === MAIN(nt).trim()) { on = false; notes.unshift('改修前と同じ材料です。新しく替える時だけチェックしてください'); } }
    for (const v of [n, o]) { const q = v && (SUB(v.t) || v.sub); if (q) notes.push(`「${q}」とも書いてあります。その分は入っていません`); }
    if (/OA/.test(nt)) notes.push('OAフロアは品目に無いので、入っていません');
    if (!Object.keys(slots).length) on = false;
    return { part, old: ot, new: nt, slots, on, notes: [...new Set(notes)] };
  }).filter(Boolean);
}
