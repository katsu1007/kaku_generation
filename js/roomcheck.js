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
export function roomFixtureGaps({ rooms = [], faces = [], fixtures = [], zones = [] } = {}) {
  const F = new Map((faces || []).filter(f => f && f.poly && f.poly.length >= 3).map(f => [f.i, f])), out = [];
  const mid = (fixtures || []).filter(x => x && x.b).map(x => ({ t: x.t, off: !!x.off, x: (x.b[0] + x.b[2]) / 2, y: (x.b[1] + x.b[3]) / 2 }));
  for (const r of rooms || []) {
    const K = kindsOfName(r && r.name); if (!K.length) continue;
    const own = (r.faces || []).filter(i => F.has(i)); if (!own.length) continue;
    const ids = new Set([...own, ...(zones || []).filter(z => (z.faces || []).some(i => own.includes(i))).flatMap(z => z.faces)]);
    let b = [Infinity, Infinity, -Infinity, -Infinity]; ids.forEach(i => (F.get(i) || { poly: [] }).poly.forEach(q => { b = [Math.min(b[0], q[0]), Math.min(b[1], q[1]), Math.max(b[2], q[0]), Math.max(b[3], q[1])]; }));
    if (Math.min(b[2] - b[0], b[3] - b[1]) < THIN) continue;
    for (const k of K) {
      const L = mid.filter(o => k.types.includes(o.t) && o.x >= b[0] - M && o.x <= b[2] + M && o.y >= b[1] - M && o.y <= b[3] + M); if (!L.some(o => !o.off)) out.push({ room: r, kind: k.key, label: k.label, off: L.length > 0 });
    }
  }
  return out;
}
