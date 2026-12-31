/* 開口（区画の番号 → 扉・開口の一覧）から、もう無い区画の番号の分を捨てる（2026-12-27）。
 * 新しい区画の番号は「今ある区画の一番大きい番号＋1」で付ける。一番大きい番号の区画が消えた後だと同じ番号をもう一度使うので、
 * 消えた区画の扉が残っていると、新しい区画に付いてしまう（スタッフ室に、離れた女子便所の扉が3つ付いて、壁から余計に引かれていた）。
 * まとめた区画の元の扉は split に別に覚えてあるので、ここで捨てても「分ける」で戻せる。 */
export function liveOpen(faces, open) {
  const S = new Set((faces || []).filter(Boolean).map(f => String(f.i))), out = {};
  for (const k of Object.keys(open || {})) if (S.has(k)) out[k] = open[k];
  return out;
}

/* 前のKAKUの開口探し（KX_openScan）を、必ず調べ直させる（2026-12-30）。裏の読み取りの画面の中で動かす文。
 * KX_openScan は、線・区画・ドアの数と、最初と最後の線が同じなら、前に調べた結果をそのまま返す。
 * 同じ図面を別の読み方で読むと線は同じなので、区画の数までたまたま同じだと、前の区画の扉・開口が、同じ番号の別の部屋に付いてしまう
 * （客席の入口が、5m 離れた洗面所に付いて壁から引かれていた）。先に空の図面を1回調べさせて、覚えた結果を捨ててから調べる。 */
export const FRESH_SCAN = `window.__kxScan=P=>{if(typeof KX_openScan!=='function')return{};const keep=KAKU_plan;try{KAKU_plan={segs:[[0,0,0,0]],faces:[]};KX_openScan();KAKU_plan=P;return KX_openScan()||{}}finally{KAKU_plan=keep}}`;
