/* 自動で作り直す行に、人が直した所を引き継ぐ（2026-12-30。バグ探しで見つけた）。
 * 図面の壁の解体・照明・配線・置いた器具・電気・凡例の行（fromDemo）、図面の器具の行（fromFix）、配管の継手など（parent）は、
 * 図面や設定を触るたびに作り直す。引き継がないと、直した名前・原価・品番・確認済みの印が黙って元に戻る。
 * 画面に触らない計算だけ。tests/autoline.test.mjs でテスト。 */
const TEXT = ['name', 'spec', 'unit', 'kind'], OWN = ['price', 'cost', 'loss', 'code', 'ok'];

/* old：前の行（無ければ undefined）、line：新しく作った行（qty は図面の数）。どちらも書き換えない。
 *   ・品目が同じ時だけ引き継ぐ（壁の解体を「クロス剥がしのみ」に変えたのに、前の解体の単価のままだった）
 *   ・自動で付けた字と数を auto に覚えておき、それと違っていれば人が直した物として残す。規格の「長さ×高さ」は図面を直すと変わるので、直していなければ新しい字
 *   ・数は、図面の数が前と同じ間だけ人の数を残す。図面の数が変わったら、新しい数 */
export function keepEdits(old, line) {
  const auto = { qty: line.qty }; TEXT.forEach(k => { auto[k] = line[k]; });
  const out = { ...line, auto }; if (!old) return out;
  out.id = old.id;
  if (old.itemId !== line.itemId) return out;
  OWN.forEach(k => { if (old[k] !== undefined && old[k] !== '') out[k] = old[k]; });
  if (!old.auto) return out;                       // 前の版で作った行は、直したかどうかが分からない
  TEXT.forEach(k => { if (old[k] !== old.auto[k]) out[k] = old[k]; });
  if (!line.basis && old.basis) out.basis = old.basis;                                       // 数え方を「部屋から」に変えていた行
  else if (!line.basis && old.qty !== old.auto.qty && old.auto.qty === line.qty) out.qty = old.qty;
  return out;
}

/* 作り直した行（made）を入れ替える。isAuto：作り直す行か。前からある行は元の場所のまま、新しい行は作った並びで1つ前の行のすぐ後ろ。
 * 前は毎回いちばん後ろに付け直していたので、図面を触るたびに見積もりの並びが変わっていた */
export function swapLines(lines, isAuto, made) {
  const byId = new Map(made.map(l => [l.id, l])), out = [];
  lines.forEach(l => { const m = isAuto(l) ? byId.get(l.id) : l; if (m && !out.includes(m)) out.push(m); });
  made.forEach((l, k) => {
    if (out.includes(l)) return;
    if (k) { out.splice(out.indexOf(made[k - 1]) + 1, 0, l); return; }
    const next = made.find(x => out.includes(x));
    out.splice(next ? out.indexOf(next) : out.length, 0, l);
  });
  return out;
}

/* 行のコピー：作り直す印を外して、人の行にする（付けたままだと、図面を触った時・器具を入れ直した時に、コピーした行が消える）。
 * 確認済みの印も外す（まだ確かめていない行なので）。fixOf：図面の器具の数を2つの品目に分けた時に、合わせて数えるための覚え */
export function copyLine(l, id) {
  const c = JSON.parse(JSON.stringify(l)); c.id = id;
  if (c.fromFix) c.fixOf = c.fromFix;
  ['fromDemo', 'fromFix', 'parent', 'auto', 'ok', 'oldPlan', 'oldKey', 'oldWall'].forEach(k => { delete c[k]; });      // old…：前の図面で入れた行の印（js/reread.js）
  return c;
}
/* 前の版でコピーした行（同じ印が2つ以上ある）は、2つ目からを人の行にする（書き換える） */
export function freeCopies(lines) {
  const seen = new Set();
  lines.forEach(l => { if (!l.fromDemo) return; if (seen.has(l.fromDemo)) { delete l.fromDemo; delete l.auto; } else seen.add(l.fromDemo); });
}

/* 人が消した行の覚え（off：{ 印: その時の品目と図面の数 }）。同じ間は入れ直さない。壁の解体の種類や図面の数が変わったら、また入れる（入れ忘れの方が困るので） */
export const markOf = (itemId, qty) => `${itemId || ''}|${Number(qty) || 0}`;
export const offMark = l => markOf(l.itemId, l.auto && l.auto.qty != null ? l.auto.qty : l.qty);
export const isOff = (off, key, mark) => !!off && off[key] !== undefined && off[key] === mark;

/* 明細の数を、階ごとの数（counts）の割合で分ける。足すと必ず明細の数と同じになる
 * （前は階ごとに四捨五入していたので、5台の洗面台が内訳では6台になっていた）。数が1つも無ければ null */
export function splitQty(qty, counts) {
  const all = counts.reduce((s, n) => s + n, 0), q = Number(qty) || 0; if (!(all > 0) || !(q > 0)) return null;
  const u = Number.isInteger(q) ? 1 : 1000, Q = Math.round(q * u), raw = counts.map(n => Q * n / all), out = raw.map(v => Math.floor(v + 1e-9));
  let left = Q - out.reduce((s, n) => s + n, 0);
  raw.map((v, i) => [v - out[i], i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]).forEach(([, i]) => { if (left > 0 && counts[i] > 0) { out[i]++; left--; } });
  return out.map(v => v / u);
}
