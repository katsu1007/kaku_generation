/* 図面を入れ替える時に、人が入れた物を守る（2026-12-30。バグ探しで見つけた）。画面に触らない計算だけ。tests/reread.test.mjs でテスト。
 * 前は、図面を読み直す（線を外して区画を作り直す時も）・2枚目の図面を読む・図面を消すと、図面に入れた照明・コンセント・壁の解体・カッター・器具が無くなり、
 * その行も、次に図面へ何か入れた時に、知らせもなく見積もりから消えていた（18行 83,236円 → 2行 19,250円）。
 *   ・同じ図面の読み直し：入れた物を引き継いで、形が変わっていない部屋は図面とつないだままにする（carryOver）
 *   ・別の図面・図面を消した時：前の図面で入れた行を、人の行にして残す（freeLines） */

/* 図面に人が入れた物。間取りを直した時（寸法・なぞって作る間取り）も同じ物を引き継ぐ */
export const PLACED = ['walls', 'lights', 'outlets', 'switches', 'link', 'linkVia', 'places', 'hatsu', 'panel', 'panels', 'wireSet', 'wireExtra', 'objOff', 'win3d'];
const copy = v => JSON.parse(JSON.stringify(v));
export function carryPlaced(prev, next) { PLACED.forEach(k => { if (prev && prev[k] != null) next[k] = copy(prev[k]); }); return next; }

/* 入れ替える前に呼ぶ：図面から作った部屋のつながりを外して、前の図面と一緒に覚えておく。
 * 前に消した図面の番号が残っている部屋も外す（残すと、次の図面の関係ない区画が、その部屋の物になる） */
export function unlinkRooms(p) {
  const faces = new Map();
  (p.rooms || []).forEach(r => { if (r.src === 'plan') { faces.set(r.id, r.faces || []); r.src = 'plan-old'; } if (r.src === 'plan-old') delete r.faces; });
  return { d: p.drawing || null, faces };
}

const boxOf = P => { let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; P.forEach(q => { a = Math.min(a, q[0]); b = Math.min(b, q[1]); c = Math.max(c, q[0]); d = Math.max(d, q[1]); }); return [a, b, c, d]; };
/* 前の区画の番号 → 今の区画の番号。同じ場所（外の四角の差が 5cm まで）で、広さも周りも変わっていない区画だけ */
export function matchFaces(prev, next) {
  const Q = (next || []).filter(f => f && f.poly && f.poly.length > 2).map(f => ({ f, b: boxOf(f.poly) })), used = new Set(), M = new Map();
  (prev || []).forEach(f => {
    if (!f || !f.poly || f.poly.length < 3) return;
    const b = boxOf(f.poly), L = f.peri || 0;
    const h = Q.find(q => !used.has(q.f.i) && Math.abs(q.f.area - f.area) <= Math.max(0.02, f.area * 0.002) && Math.abs((q.f.peri || 0) - L) <= Math.max(0.05, L * 0.005) && q.b.every((v, k) => Math.abs(v - b[k]) <= 0.05));
    if (h) { used.add(h.f.i); M.set(f.i, h.f.i); }
  });
  return M;
}

const segKey = s => s.slice(0, 4).map(v => Math.round(v * 1000)).join(',');
/* 中身も同じ図面か（1F と 2F の「平面図.dxf」のように、名前だけ同じ別の図面がある）。文字の半分以上か、線・区画の3割以上が同じ場所にあれば同じ図面。
 * 線を外して作り直した時は、区画も線も大きく変わるので、文字を先に見る */
export function sameContent(a, d) {
  const share = (X, Y, key, min) => { if (X.length < min) return 0; const S = new Set(Y.map(key)); return X.filter(x => S.has(key(x))).length / X.length; };
  const T = q => ((q.src2 && q.src2.texts) || []).filter(t => t && t.t), F = q => (q.reader === 'v2' && q.v1 && q.v1.faces) || (q.plan && q.plan.faces) || [], S = q => (q.plan && q.plan.segs) || [];
  if (!a || !d) return false;
  if (share(T(a), T(d), t => `${t.t}|${Math.round(t.x * 1000)}|${Math.round(t.y * 1000)}`, 3) >= 0.5) return true;
  if (share(S(a), S(d), segKey, 4) >= 0.3) return true;
  const A = F(a).filter(f => f.poly); return A.length > 0 && matchFaces(A, F(d)).size >= A.length * 0.3;
}
/* 自動で置いたスイッチへのつなぎ替え（link）は、区画の番号（a:番号）で覚えている。番号が変わった時に付け直す。無くなった区画の分は、いつもの近いスイッチに戻す */
export function relink(d, M) {
  Object.keys((d && d.link) || {}).forEach(k => { const m = /^a:(.+)$/.exec(d.link[k]); if (!m) return; const t = M.get(+m[1]); if (t !== undefined) { d.link[k] = 'a:' + t; return; } delete d.link[k]; if (d.linkVia) delete d.linkVia[k]; });
}

/* 同じ図面を読み直した時：前の図面（was＝unlinkRooms の戻り）から p.drawing へ引き継ぐ。
 * 同じ名前でも中身が別の図面なら、何もせず null を返す。戻り { same：つないだままの部屋, cut：形が変わって外れた部屋 } */
export function carryOver(p, was) {
  const a = was.d, d = p.drawing; if (!sameContent(a, d)) return null;
  const M = matchFaces(a.plan && a.plan.faces, d.plan && d.plan.faces);
  carryPlaced(a, d);
  const res = { same: [], cut: [] };
  (p.rooms || []).forEach(r => {
    const F = was.faces.get(r.id); if (!F || !F.length) return;
    const to = F.map(i => M.get(i)); if (to.includes(undefined)) { res.cut.push(r); return; }
    r.faces = to; r.src = 'plan'; res.same.push(r);
  });
  const linked = new Set(res.same.map(r => r.id));
  /* 照明：つながりが外れた部屋の物は、部屋の印を外す（残すと、部屋を作り直して並べた時に、前の照明の上に重なる） */
  (d.lights || []).forEach(x => { if (x.room && !linked.has(x.room)) x.room = null; if (x.face != null) { if (M.has(x.face)) x.face = M.get(x.face); else delete x.face; } });
  relink(d, M);
  /* 線を選んで入れた壁は、線の番号で覚えている。線を外すと番号がずれるので、同じ場所の線の番号に直す（無くなった線がある時は、真ん中の場所を覚える。階ごとの内訳で使う） */
  const S = (a.plan && a.plan.segs) || [], at = new Map();
  ((d.plan && d.plan.segs) || []).forEach((s, i) => { const k = segKey(s); if (!at.has(k)) at.set(k, i); });
  (d.walls || []).forEach(w => {
    if (!Array.isArray(w.segs)) return; const old = w.segs.map(i => S[i]).filter(Boolean), n = old.length * 2;
    w.segs = old.map(s => at.get(segKey(s))).filter(i => i !== undefined);
    if (w.segs.length < old.length) w.at = [old.reduce((t, q) => t + q[0] + q[2], 0) / n, old.reduce((t, q) => t + q[1] + q[3], 0) / n];
  });
  (d.places || []).forEach(x => { delete x.segs; delete x.faces; });      // 並べた時に選んだ線・区画の番号（置いた場所は pts にある）
  /* 隣にまとめた区画・使わない図 */
  if (a.faceJoin) { const J = {}; Object.entries(a.faceJoin).forEach(([k, v]) => { const x = M.get(+k), y = M.get(+v); if (x !== undefined && y !== undefined) J[x] = y; }); if (Object.keys(J).length) d.faceJoin = { ...(d.faceJoin || {}), ...J }; }
  if (a.sheetUse) d.sheetUse = { ...copy(a.sheetUse), ...(d.sheetUse || {}) };
  return res;
}

/* 前の図面（d）で入れた行を、人の行にして残す（図面を直しても、もう変わらない）。電気の図面から数えた行（el|）は、図面とは別に覚えているのでそのまま。
 *   oldPlan：前の図面の名前（数量の根拠に出す）、oldKey：前の自動の印（カッターの行を廃材に数えないため）
 *   oldWall：壁ごとに入れた行。その部屋の壁の行から、同じ分を引き続ける */
export function freeLines(p, d) {
  const name = (d && d.fileName) || '前の図面', W = new Map(((d && d.walls) || []).map(w => [w.id, w])); let n = 0;
  p.lines = (p.lines || []).map(l => {
    const k = l.fromDemo || ''; if ((!k && !l.fromFix && !l.fixOf) || /^el\|/.test(k)) return l;
    const { fromDemo, fromFix, fixOf, auto, ...o } = l; o.oldPlan = name; if (k) o.oldKey = k; n++;
    const m = /^(w|wm|wb|wf)\|([^|]+)(?:\|(\d+))?$/.exec(k), w = m && W.get(m[2]);
    if (w && w.room && !w.hang) o.oldWall = { room: w.room, g: m[1] === 'w' ? 'demo' : m[1] === 'wm' ? 'demo' + (+m[3] + 2) : m[1] === 'wb' ? 'base' : 'fin', a: Number(auto && auto.qty != null ? auto.qty : l.qty) || 0 };
    return o;
  });
  delete p.noAuto; delete p.fixNone;
  return n;
}
/* 図面を消したのを取り消した時：人の行にした行を、消す前の行へ戻す（後から足した行・消した行はそのまま） */
export function unfreeLines(p, before) { const M = new Map(before.map(l => [l.id, l])); p.lines = p.lines.map(l => (l.oldPlan && M.get(l.id)) || l); }

/* 前の図面の部屋と、今の図面の部屋が2重になっていそうな物（名前が同じで、広さが 3% 以内） */
export function doubledRooms(rooms) {
  const now = (rooms || []).filter(r => r.src === 'plan'), used = new Set();
  return (rooms || []).filter(r => r.src === 'plan-old' && r.name && Number(r.area) > 0).filter(r => { const h = now.find(q => !used.has(q) && q.name === r.name && Math.abs(q.area - r.area) <= r.area * 0.03); if (h) used.add(h); return !!h; });
}
