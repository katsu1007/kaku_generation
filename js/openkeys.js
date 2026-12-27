/* 開口（区画の番号 → 扉・開口の一覧）から、もう無い区画の番号の分を捨てる（2026-12-27）。
 * 新しい区画の番号は「今ある区画の一番大きい番号＋1」で付ける。一番大きい番号の区画が消えた後だと同じ番号をもう一度使うので、
 * 消えた区画の扉が残っていると、新しい区画に付いてしまう（スタッフ室に、離れた女子便所の扉が3つ付いて、壁から余計に引かれていた）。
 * まとめた区画の元の扉は split に別に覚えてあるので、ここで捨てても「分ける」で戻せる。 */
export function liveOpen(faces, open) {
  const S = new Set((faces || []).filter(Boolean).map(f => String(f.i))), out = {};
  for (const k of Object.keys(open || {})) if (S.has(k)) out[k] = open[k];
  return out;
}
