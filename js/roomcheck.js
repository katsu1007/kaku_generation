/* 部屋の名前と器具の食い違い（むぎの「食い違いを数える」のメモから・2026-12-30）。画面に触らない。
 *
 * 「男子トイレ」なのに便器が1つも数に入っていない、のような部屋を出す。見せるだけで、数量・金額は変えない（js/workcheck.js から使う）。
 * 理由は、図面に描いてある物を読み取れていない・図面に器具を描いていない・隣の区画に入っている、のどれか。線の数では見分けられなかったので（docs/memo-2026-12-30-claude-code-to-muse-codex.md）、決めつけずに確かめてもらう。
 * 同じ部屋で一部だけ読み取れていない物は、ここでは分からない */
const nk = t => String(t || '').normalize('NFKC').replace(/\s+/g, '');
/* 器具を置く部屋そのものではない名前（前室・廊下・物入など）と、器具の名札（「洗面化粧台」など） */
const NOT_ROOM = /前室|廊下|通路|ホール|倉庫|物入|物置|収納|用具|PS|EPS|テラス|デッキ|改修|工事|図$|台$|便器|カウンター/i;
const KINDS = [
  { key: 'toilet', label: '便器', name: /便所|トイレ|化粧室|^W\.?C\.?\d*$|[^A-Z]W\.?C\.?\d*$|toilet|restroom|lavatory|^(wo)?men('?s)?$/i, not: /洗面化粧|トイレ手洗/, types: ['toilet', 'urinal'] },
  { key: 'bath', label: '浴槽', name: /浴室|風呂|浴場|温泉|露天|ユニットバス|^UB\d*$|[(（]UB[)）]|^bath$/i, not: /シャワー/, types: ['bath'] },
  { key: 'basin', label: '洗面台・手洗い', name: /洗面/, not: /^$/, types: ['counter', 'sink', 'trough'] },
  { key: 'kitchen', label: '流し・キッチン', name: /キッチン|台所|厨房|調理室|給湯室|湯沸|L?DK$|^kitchen/i, not: /^$/, types: ['kitchen', 'sink', 'counter', 'trough'] }
];
/* 名前から、あるはずの器具の種類。1つの名前に2つ以上のこともある（「洗面・トイレ」など） */
export const kindsOfName = name => { const n = nk(name); return !n || n.length > 14 || NOT_ROOM.test(n) ? [] : KINDS.filter(k => k.name.test(n) && !k.not.test(n)); };

/* rooms：[{ id, name, faces: [区画の i] }]、faces：図面の区画 [{ i, poly }]、fixtures：図面の器具 [{ t, b, off }]（off：使わない図・表の中にあって、数に入れない物）。
 * 部屋の四角（まわり 10cm まで）の中に、名前に合う種類の器具が1つも数に入っていない部屋を返す：[{ room, kind, label, off }]（off：使わない図の中にはある）。
 * 浴槽・台の下は床の区画から切り抜かれている事があるので、区画の形ではなく四角で見る。
 * zones：部屋の候補 [{ name, faces }]。便所の通路だけを部屋にしてブースを別の部屋にした時や、名前の字が隣の区画に落ちている時に「無い」と言わないように、同じ候補の区画も合わせて見る */
const M = 0.1, THIN = 0.6;   // THIN：これより細い所は器具を置けない（図の見出しの帯に部屋の名前が付いた物など）ので見ない
/* 台所だけは、線1本で接している隣の区画（1m 以上・間が 5cm まで＝壁の厚みが無い）にキッチンがあれば「無い」と言わない（2026-12-30）。
 * LDK の台所の所だけ別の区画・別の部屋（「KITCHEN」）になっている図面がある。流し・洗面台は、便所の手洗いなどのこともあるので使わない */
const TOUCH = 0.05, TMIN = 1;
const boxOf = P => { const b = [Infinity, Infinity, -Infinity, -Infinity]; P.forEach(q => { b[0] = Math.min(b[0], q[0]); b[1] = Math.min(b[1], q[1]); b[2] = Math.max(b[2], q[0]); b[3] = Math.max(b[3], q[1]); }); return b; };
/* 2つの形が、向かい合う辺どうしで TOUCH までの間で並んでいる長さ */
const beside = (P, Q) => { let s = 0; P.forEach((a, i) => { const c = P[(i + 1) % P.length], L = Math.hypot(c[0] - a[0], c[1] - a[1]); if (L < 0.3) return; const u = [(c[0] - a[0]) / L, (c[1] - a[1]) / L];
  Q.forEach((p, k) => { const q = Q[(k + 1) % Q.length], d = [p, q].map(z => Math.abs((z[0] - a[0]) * u[1] - (z[1] - a[1]) * u[0])); if (Math.max(...d) > TOUCH) return; const t = [p, q].map(z => (z[0] - a[0]) * u[0] + (z[1] - a[1]) * u[1]); s += Math.max(0, Math.min(L, Math.max(...t)) - Math.max(0, Math.min(...t))); }); }); return s; };
const within = (o, b, m) => o.x >= b[0] - m && o.x <= b[2] + m && o.y >= b[1] - m && o.y <= b[3] + m;
const inPoly = (o, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a[1] > o.y) !== (b[1] > o.y) && o.x < (b[0] - a[0]) * (o.y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
const nextKitchen = (ids, F, mid) => { const K = mid.filter(o => o.t === 'kitchen' && !o.off); if (!K.length) return false; const own = [...ids].map(i => F.get(i)).filter(Boolean);
  return [...F.values()].some(f => { if (ids.has(f.i)) return false; const b = boxOf(f.poly); return K.some(o => within(o, b, 0) && inPoly(o, f.poly)) && own.reduce((s, g) => s + beside(g.poly, f.poly), 0) >= TMIN; }); };

export function roomFixtureGaps({ rooms = [], faces = [], fixtures = [], zones = [] } = {}) {
  const F = new Map((faces || []).filter(f => f && f.poly && f.poly.length >= 3).map(f => [f.i, f])), out = [];
  const mid = (fixtures || []).filter(x => x && x.b).map(x => ({ t: x.t, off: !!x.off, x: (x.b[0] + x.b[2]) / 2, y: (x.b[1] + x.b[3]) / 2 }));
  for (const r of rooms || []) {
    const K = kindsOfName(r && r.name); if (!K.length) continue;
    const own = (r.faces || []).filter(i => F.has(i)); if (!own.length) continue;
    const ids = new Set([...own, ...(zones || []).filter(z => (z.faces || []).some(i => own.includes(i))).flatMap(z => z.faces)]);
    const b = boxOf([...ids].flatMap(i => (F.get(i) || { poly: [] }).poly));
    if (Math.min(b[2] - b[0], b[3] - b[1]) < THIN) continue;
    for (const k of K) {
      const L = mid.filter(o => k.types.includes(o.t) && within(o, b, M)); if (!L.some(o => !o.off) && !(k.key === 'kitchen' && nextKitchen(ids, F, mid))) out.push({ room: r, kind: k.key, label: k.label, off: L.length > 0 });
    }
  }
  return out;
}
