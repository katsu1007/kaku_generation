/* 器具と同じレイヤーに区画の線を引いた図面の直し（画面に触らない計算だけ）。
 * 線で囲んだ便所のブースは、囲みの線と中の便器がひとまとまりになって、「浴槽」と数えられたり、何も数えられずに消えたりする。
 * 囲みの線を外してもう一度見分け、線に囲まれていた・触れていた器具だけ、1つずつ差し替える（本物の浴槽や、ほかの器具はそのまま残す）。
 * build：前のKAKUの器具の見分け（KF_build）。ents は mm、faces は m */
export function rebuildBooths(ents, faces, first, build) {
  if (!first || !first.fx) return first;
  const M = p => [p[0] / 1000, p[1] / 1000], E = [], S = [];
  /* 縦・横のまっすぐな線だけを見る（手で引いた線の少しの傾きは許す）。v：縦、at：場所、lo〜hi：端から端 */
  const seg = (a, b) => { const dx = Math.abs(a[0] - b[0]), dy = Math.abs(a[1] - b[1]), v = dx < Math.max(0.01, dy * 0.06), h = dy < Math.max(0.01, dx * 0.06); if (v === h) return null; const k = v ? 1 : 0; return { v, at: (a[1 - k] + b[1 - k]) / 2, lo: Math.min(a[k], b[k]), hi: Math.max(a[k], b[k]), ends: [a, b] }; };
  const ring = P => P.forEach((q, i) => { const e = seg(q, P[(i + 1) % P.length]); if (e) E.push(e); });
  first.fx.forEach(x => { if (x.t === 'bath') ring([[x.b[0], x.b[1]], [x.b[2], x.b[1]], [x.b[2], x.b[3]], [x.b[0], x.b[3]]]); }); (faces || []).forEach(f => ring(f.poly));
  ents.forEach((e, i) => {
    if (e.k === 'line') { const q = seg(M(e.a), M(e.b)); if (q && q.hi - q.lo >= 0.6) S.push({ ...q, i, ly: e.ly || '' }); return; }
    if (e.k !== 'poly' || e.bul || !e.pts || e.pts.length > 12) return;
    const P = e.pts.map(M), n = P.length, shut = e.closed || n > 3 && Math.hypot(P[0][0] - P[n - 1][0], P[0][1] - P[n - 1][1]) < 0.01;
    for (let j = 0; j < (e.closed ? n : n - 1); j++) { const q = seg(P[j], P[(j + 1) % n]); if (q && q.hi - q.lo >= 0.6) S.push({ ...q, i, j, ly: e.ly || '', shut }); }
  });
  /* 囲みの線：浴槽と見た四角か区画の辺に長さの8割以上が重なる線、閉じた形の辺、両端がほかの長い線の端と直角に合う線 */
  const along = q => E.some(e => e.v === q.v && Math.abs(e.at - q.at) <= 0.03 && Math.min(q.hi, e.hi + 0.03) - Math.max(q.lo, e.lo - 0.03) >= (q.hi - q.lo) * 0.8);
  const GAP = 0.08, key = (x, y) => Math.round(x / GAP) + ',' + Math.round(y / GAP), at = {};
  S.forEach(q => q.ends.forEach(([x, y]) => { (at[key(x, y)] = at[key(x, y)] || []).push({ q, x, y }); }));
  const corner = (q, [x, y]) => { for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if ((at[key(x + a * GAP, y + b * GAP)] || []).some(o => o.q.v !== q.v && o.q.ly === q.ly && Math.hypot(o.x - x, o.y - y) <= GAP)) return true; return false; };
  const cutS = S.filter(q => q.shut || along(q) || corner(q, q.ends[0]) && corner(q, q.ends[1])); if (!cutS.length) return first;
  const byE = new Map(); cutS.forEach(q => { if (!byE.has(q.i)) byE.set(q.i, new Set()); byE.get(q.i).add(q.j); });
  const left = ents.flatMap((e, i) => { const c = byE.get(i); if (!c) return [e]; if (e.k === 'line') return [];
    const n = e.pts.length, out = []; for (let j = 0; j < (e.closed ? n : n - 1); j++) if (!c.has(j)) out.push({ k: 'line', ly: e.ly, a: e.pts[j], b: e.pts[(j + 1) % n], dash: e.dash }); return out; }), next = build(left);
  if (!next || !next.fx) return first;
  /* 器具の3方以上に、外した線があるか（真ん中から 1.8m まで） */
  const boxed = x => { const c = [(x.b[0] + x.b[2]) / 2, (x.b[1] + x.b[3]) / 2], d = new Set();
    cutS.forEach(q => { if (q.ly !== (x.ly || '')) return; const o = q.v ? c[1] : c[0], g = q.at - (q.v ? c[0] : c[1]); if (o > q.lo && o < q.hi && Math.abs(g) <= 1.8 && Math.abs(g) > 0.1) d.add((q.v ? 'v' : 'h') + (g > 0)); }); return d.size >= 3; };
  /* 便器は先が丸いので、手前の角が2つとも空く。流しの槽（四角と排水口）は4つの角が埋まるので、便器にしない */
  const round = x => { const b = x.b, C = [[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]]], on = [0, 0, 0, 0], hit = (p, q) => C.forEach((c, i) => { const dx = q[0] - p[0], dy = q[1] - p[1], l = dx * dx + dy * dy, t = l ? Math.max(0, Math.min(1, ((c[0] - p[0]) * dx + (c[1] - p[1]) * dy) / l)) : 0; if (Math.hypot(p[0] + dx * t - c[0], p[1] + dy * t - c[1]) <= 0.05) on[i] = 1; });
    left.forEach(e => { if ((e.ly || '') !== (x.ly || '')) return; const P = (e.k === 'line' ? [e.a, e.b] : e.k === 'circle' && e.ell ? e.ell : /^(poly|arc)$/.test(e.k) ? e.pts || [] : []).map(M); if (!P.length || P.some(p => p[0] < b[0] - 0.03 || p[0] > b[2] + 0.03 || p[1] < b[1] - 0.03 || p[1] > b[3] + 0.03)) return;
      for (let i = 1; i < P.length; i++) hit(P[i - 1], P[i]); if (e.closed) hit(P[P.length - 1], P[0]); });
    return on.some((v, i) => !v && !on[(i + 1) % 4]); };
  const MIS = /^(bath|slop|unknown)$/;     // 囲みと一緒に見て、便器を見間違えることがある種類
  const over = (a, b) => Math.min(a.b[2], b.b[2]) - Math.max(a.b[0], b.b[0]) > 0.02 && Math.min(a.b[3], b.b[3]) - Math.max(a.b[1], b.b[1]) > 0.02;
  const area = b => (b[2] - b[0]) * (b[3] - b[1]);
  /* 差し替えてよい組：浴槽などと見間違えた便器／便器の中にすっぽり入る物（タンクの手洗いなど）／囲みごと浴槽と見られた、ずっと小さい SK・洗面台・小便器（本物の浴槽の内側の線は、浴槽とほぼ同じ大きさ） */
  const swap = (o, x) => x.t === 'toilet' ? MIS.test(o.t) || o.t !== 'toilet' && o.b[0] >= x.b[0] - 0.03 && o.b[1] >= x.b[1] - 0.03 && o.b[2] <= x.b[2] + 0.03 && o.b[3] <= x.b[3] + 0.03 : o.t === 'bath' && area(x.b) <= area(o.b) * 0.6;
  /* 外した線が触れていた物（線でほかの物とつながって、見分けられなくなっていた） */
  const touched = x => cutS.some(q => q.ly === (x.ly || '') && (q.v ? q.at > x.b[0] - 0.03 && q.at < x.b[2] + 0.03 && q.lo < x.b[3] && q.hi > x.b[1] : q.at > x.b[1] - 0.03 && q.at < x.b[3] + 0.03 && q.lo < x.b[2] && q.hi > x.b[0]));
  /* 確かな差し替え：囲まれていた便器と、浴槽と見られていた囲みの中の物。これがあった図面だけ、ほかの巻き込まれた物も足す（洗面台は家具と形が似ているので、囲まれていた時だけ）。
   * 足すのは、見間違いが実際にあった（または囲まれた物が3つ以上出てきた）図面で、その器具から 5m 以内の物だけ。離れた所の物は、後の段（形の辞書など）に任せる */
  const KIND = /^(slop|urinal|counter|sink)$/, free = x => first.fx.every(o => !over(o, x) || swap(o, x));
  const sure = next.fx.filter(x => free(x) && (x.t === 'toilet' ? boxed(x) && round(x) : KIND.test(x.t) && boxed(x) && first.fx.some(o => over(o, x)))); if (!sure.length) return first;
  const clear = sure.length >= 3 || sure.some(x => first.fx.some(o => over(o, x))), near = x => sure.some(s => Math.hypot(Math.max(0, s.b[0] - x.b[2], x.b[0] - s.b[2]), Math.max(0, s.b[1] - x.b[3], x.b[1] - s.b[3])) <= 5);
  const add = [...sure, ...next.fx.filter(x => clear && !sure.includes(x) && near(x) && KIND.test(x.t) && free(x) && !sure.some(o => over(o, x)) && (boxed(x) || x.t !== 'counter' && touched(x)))];
  /* 同じ種類が重なる時は、囲みを外した方の形を使う */
  const kept = first.fx.filter(o => !add.some(x => over(o, x))), same = next.fx.filter(x => KIND.test(x.t) && boxed(x) && !add.includes(x) && !add.some(o => over(o, x)) && kept.some(o => over(o, x)) && kept.every(o => !over(o, x) || o.t === x.t));
  const fx = [...kept.filter(o => !same.some(x => over(o, x))), ...add, ...same].map((x, i) => ({ ...x, id: 'f' + (i + 1) }));
  return { ...first, fx };     // 図に薄く描く線などは、元の図面のまま
}
