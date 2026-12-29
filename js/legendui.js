/* 凡例の色から見つけた所を、図面の下に出す（読み取りは js/legend.js。kaku_generation・2026-12-29）。
 * 図面には赤い枠と番号を出し、下の一覧で1か所ずつ「数える・数えない」を選ぶ。「③工事に入れる」を押すまで、明細には何も入らない。
 * 読んだ物は drawing.plan.legend（書き換えない）、人が決めた事は drawing.legendUse[id]（元に戻すが効く） */
import { masterItems } from './app.js';
import { esc, fmt, yen, toast } from './ui.js';
import { CATEGORIES } from './master-data.js';
import { legendQty } from './legend.js';
import { sheetsOf } from './sheets.js';
import { userCoef } from './symscale.js';
import { pip } from './lighting.js';

const open = new Set();   // 一覧を開いている案件（画面だけの事なので保存しない）
export const legendList = d => (d && d.plan && Array.isArray(d.plan.legend) ? d.plan.legend : []);
export const LABOR = 'w-bW';
/* 初めは数えない所と、その訳（印の真ん中が、使わない図・工事対象外の範囲の中） */
const WHY = { cut: '図の端で切れています。隣の部屋の分かもしれないので、数えていません', sheet: '使わない図の中なので、数えていません', zone: '工事対象外の範囲の中なので、数えていません' };
function qtyOf(d, e) {
  const S = sheetsOf(d).filter(x => !x.use).map(x => x.box), Z = d.outZones || [];
  const out = m => { const x = m.q.reduce((s, q) => s + q[0], 0) / m.q.length, y = m.q.reduce((s, q) => s + q[1], 0) / m.q.length; return S.some(b => x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3]) ? 'sheet' : Z.some(z => z.poly && pip(x, y, z.poly)) ? 'zone' : ''; };
  return legendQty(e, (d.legendUse || {})[e.id], { k: userCoef(d) || 1, out });
}
/* 決めた事と、数えた結果。itemId：人が選んだ物が無ければ、凡例の字から読んだ物 */
export function legendState(d, e) {
  const use = (d.legendUse || {})[e.id] || {}, M = masterItems(), id = use.item != null ? use.item : (e.item || {}).id || '', it = M.find(i => i.id === id) || null, Q = qtyOf(d, e);
  const qty = it && /^(m|ｍ|M)$/.test(it.unit || '') ? Q.len : it && /^(㎡|m2)$/.test(it.unit || '') ? Q.area : 0;
  return { use, it, Q, qty, on: !!use.on };
}
/* ③工事に入れる物（syncDemoLines が呼ぶ）。add(鍵, 品目, 数量, 規格の後ろの字, { loss }) */
export function legendLines(d, add) {
  legendList(d).forEach(e => { const s = legendState(d, e); if (!s.on || !s.it || !(s.qty > 0)) return;
    const note = `凡例の色 ${s.Q.n}か所 ${e.kind === 'line' ? `長さ${fmt(s.Q.len)}m${s.Q.h ? `×高さ${fmt(s.Q.h)}m` : ''}` : '面積'}`;
    add('lg|' + e.id, s.it.id, s.qty, note, { loss: s.it.kind !== 'labor' }); if (s.use.labor && s.Q.area > 0) add('lgw|' + e.id, LABOR, s.Q.area, note); });
}

const chip = c => `<i class="lgd-c" style="background:${/^#[0-9a-f]{6}$/i.test(c) ? c : '#888'}"></i>`;
function section(d, e) {
  const { use, it, Q, qty, on } = legendState(d, e), line = e.kind === 'line', cats = line ? ['board', 'wall', 'paint'] : ['fbase', 'floor', 'board', 'ceil', 'wall', 'paint'], M = masterItems();
  const opts = cats.map(c => { const L = M.filter(i => i.cat === c && /^(㎡|m2|m)$/.test(i.unit || '')); return L.length ? `<optgroup label="${esc((CATEGORIES.find(x => x[0] === c) || [])[1] || '')}">${L.map(i => `<option value="${esc(i.id)}"${it && i.id === it.id ? ' selected' : ''}>${esc(i.name)}${i.spec ? ' ' + esc(i.spec) : ''}（${yen(i.price)}/${esc(i.unit)}）</option>`).join('')}</optgroup>` : ''; }).join('');
  const mark = m => `<label class="lgd-m${m.on ? '' : ' off'}"><input type="checkbox" data-lgm="${m.i}"${m.on ? ' checked' : ''}><b>${m.i + 1}</b><span>${line ? fmt(m.len) + 'm' : fmt(m.area) + '㎡'}${m.why && !m.on ? `<small>${WHY[m.why]}</small>` : ''}</span></label>`;
  const labor = M.find(i => i.id === LABOR), ask = [...(e.item && it && it.id === e.item.id ? e.item.ask : []), ...(line && !Q.h ? ['高さは凡例に書いてありません。高さを入れてください'] : []), ...(!it ? ['入れる品目を選んでください'] : [])];
  const sum = line ? `${Q.n} か所・長さ <b>${fmt(Q.len)}m</b> × 高さ <input class="in lgd-h" type="number" inputmode="decimal" step="0.1" min="0" value="${Q.h || ''}" data-lgh aria-label="高さ（m）"> m ＝ <b>${fmt(Q.area)}㎡</b>` : `${Q.n} か所・面積 <b>${fmt(Q.area)}㎡</b>`;
  return `<section class="finsec" data-lg="${esc(e.id)}"><div class="lgd-h1">${chip(e.c)}<span>${e.notes.map((t, i) => (i ? esc(t) : `<b>${esc(t)}</b>`)).join('<br>')}</span></div>
    <div class="lgd-ms">${Q.marks.map(mark).join('')}</div><div class="lgd-sum">${sum}</div>
    <label class="f" style="margin-top:8px">入れる品目<select class="in" data-lgi><option value="">選んでください</option>${opts}</select></label>
    ${line && labor ? `<label class="lgd-w"><input type="checkbox" data-lgw${use.labor ? ' checked' : ''}><span>貼る手間も入れる（${esc(labor.name)} ${yen(labor.price)}/${esc(labor.unit)}）</span></label>` : ''}
    ${ask.length ? `<p class="small" style="margin:8px 0 0">${ask.map(esc).join('。')}。</p>` : ''}
    <div class="row" style="margin-top:10px;gap:8px;align-items:center;flex-wrap:wrap">${on ? `<span class="small">③工事に入っています：<b>${esc((it || {}).name || '')} ${fmt(qty)}${esc((it || {}).unit || '')}</b>（ロスを足す前）</span><button class="btn sm" data-lgoff>③工事から外す</button>` : `<button class="btn primary sm" data-lgon>③工事に入れる</button><span class="small muted">今ある壁のボードの行からは引きません。</span>`}</div></section>`;
}
/* 図面の下の帯。押すと一覧が開き、図面に番号が出る */
export function legendRow(p) {
  const d = p.drawing, L = legendList(d); if (!L.length) return '';
  const isOpen = open.has(p.id), n = L.reduce((s, e) => { const Q = qtyOf(d, e); return s + (Q.marks.filter(m => !m.why).length || Q.marks.length); }, 0), inN = L.filter(e => legendState(d, e).on).length;
  return `<div class="finbar"><span>${L.map(e => chip(e.c)).join('')} 凡例の色と同じ所が ${n} か所あります${inN ? `<span class="small muted">（③工事に入れています）</span>` : ''}</span><button class="btn sm" id="lgdOpen" aria-expanded="${isOpen}">${isOpen ? '閉じる' : '図面で見る'}</button></div>
    ${isOpen ? `<div id="lgdBox"><p class="small muted" style="margin:0 0 8px">凡例の説明と、同じ色で塗ってある所を図面から探しました。図面の赤い枠と番号を見て、違う所はチェックを外してください。</p>${L.map(e => section(d, e)).join('')}</div>` : ''}`;
}
/* 図面に重ねる枠と番号（一覧を開いている時だけ） */
export function legendMarks(p, lw = 0.02) {
  const d = p.drawing; if (!open.has(p.id)) return '';
  const M = legendList(d).flatMap(e => qtyOf(d, e).marks.map(m => { const X = m.q.map(q => q[0]), Y = m.q.map(q => q[1]); return { m, c: e.c, x0: Math.min(...X), x1: Math.max(...X), y0: Math.min(...Y), y1: Math.max(...Y) }; }));
  const col = m => (m.on ? 'var(--bad)' : '#8a93a0');
  const box = o => `<polygon points="${o.m.q.map(q => q[0] + ',' + -q[1]).join(' ')}" fill="${o.c}" fill-opacity="${o.m.on ? .75 : .25}" stroke="${col(o.m)}" stroke-width="2" vector-effect="non-scaling-stroke"${o.m.on ? '' : ' stroke-dasharray="5 4"'}/>`;
  /* 番号は、横長は上・縦長は右。すぐ上（右）に別の所がある時は、下（左）に出す。枠に隠れないように、枠を全部描いた後に出す */
  const num = o => { const tall = o.y1 - o.y0 > o.x1 - o.x0, gap = lw * 34, hit = M.some(q => q !== o && (tall ? q.x0 >= o.x1 - lw && q.x0 - o.x1 < gap && q.y0 < o.y1 && q.y1 > o.y0 : q.y0 >= o.y1 - lw && q.y0 - o.y1 < gap && q.x0 < o.x1 && q.x1 > o.x0));
    const at = tall ? `x="${hit ? o.x0 - lw * 5 : o.x1 + lw * 5}" y="${-(o.y0 + o.y1) / 2}" text-anchor="${hit ? 'end' : 'start'}" dominant-baseline="central"` : `x="${(o.x0 + o.x1) / 2}" y="${hit ? -o.y0 + lw * 5 : -o.y1 - lw * 5}" text-anchor="middle"${hit ? ' dominant-baseline="hanging"' : ''}`;
    return `<text ${at} data-px="14" font-weight="700" fill="${col(o.m)}" stroke="var(--bg)" paint-order="stroke">${o.m.i + 1}</text>`; };
  return M.map(box).join('') + M.map(num).join('');
}
/* 押した時の動き。apply()：明細を作り直して保存、redraw()：帯と図の印だけ描き直す */
export function bindLegend(host, p, { apply, redraw }) {
  if (!host) return;
  const set = (id, f) => { const d = p.drawing, U = { ...(d.legendUse || {}) }, u = { ...(U[id] || {}) }; f(u); U[id] = u; d.legendUse = U; apply(); redraw(); };
  const flip = (list, i, yes) => { const S = new Set(list || []); if (yes) S.add(i); else S.delete(i); return [...S].sort((a, b) => a - b); };
  host.onclick = ev => { const b = ev.target.closest('button'); if (!b) return;
    if (b.id === 'lgdOpen') { if (open.has(p.id)) open.delete(p.id); else open.add(p.id); redraw(); return; }
    const s = b.closest('[data-lg]'); if (!s) return; const e = legendList(p.drawing).find(x => x.id === s.dataset.lg); if (!e) return;
    if (b.hasAttribute('data-lgon')) { const t = legendState(p.drawing, e); if (!t.it) { toast('入れる品目を選んでください', { bad: true }); return; } if (!t.Q.n) { toast('数える所にチェックを付けてください', { bad: true }); return; } if (!(t.qty > 0)) { toast('高さを入れてください', { bad: true }); return; }
      set(e.id, u => { u.on = true; }); toast(`「${t.it.name}」${fmt(t.qty)}${t.it.unit} を③工事に入れました`); }
    if (b.hasAttribute('data-lgoff')) { set(e.id, u => { u.on = false; }); toast('③工事から外しました'); } };
  host.onchange = ev => { const c = ev.target, s = c.closest('[data-lg]'); if (!s) return; const id = s.dataset.lg, e = legendList(p.drawing).find(x => x.id === id); if (!e) return;
    if (c.dataset.lgm != null) { const i = +c.dataset.lgm, held = !!(qtyOf(p.drawing, e).marks[i] || {}).why; set(id, u => { if (held) u.add = flip(u.add, i, c.checked); else u.off = flip(u.off, i, !c.checked); }); }
    else if (c.hasAttribute('data-lgh')) set(id, u => { const v = Number(c.value); if (v > 0) u.h = Math.min(v, 20); else delete u.h; });
    else if (c.hasAttribute('data-lgi')) set(id, u => { u.item = c.value; });
    else if (c.hasAttribute('data-lgw')) set(id, u => { u.labor = c.checked; }); };
}
