/* 図面に書いてある仕上げを、部屋に入れる画面（読み取りは js/finread.js。kaku_generation・2026-12-28）。
 * 図面の字を読んで見せるだけで、チェックした物を人が決めた時だけ ③工事 に入る。今入っている物は、チェックを付け直した時だけ替わる。 */
import { masterItems } from './app.js';
import { modal, esc, toast } from './ui.js';
import { readFinishes, matchFinish, finPlan } from './finread.js';
import { currentFin, applySlot } from './roomfin.js';

const cache = new WeakMap(), kindOf = p => (p.finRead = p.finRead || {});
/* 図面に書いてある仕上げの一覧（同じ図面では1回だけ読む） */
export function drawingFinishes(d) {
  if (!d || !d.plan || !d.src2 || !(d.src2.texts || []).length) return [];
  const c = cache.get(d); if (c && c.t === d.src2.texts && c.f === d.plan.faces && c.o === d.faceOff) return c.L;
  let L = []; try { L = readFinishes({ texts: d.src2.texts, segs: d.plan.segs || [], sheets: (d.analysis && d.analysis.sheets) || [], faces: d.plan.faces || [], off: d.faceOff || {} }); } catch (e) { console.warn('図面に書いてある仕上げを読めませんでした', e); }
  cache.set(d, { t: d.src2.texts, f: d.plan.faces, o: d.faceOff, L }); return L;
}
/* 1つの部屋に付く物。flip：改修前・改修後の区別が書いてない物を、人が「今の仕上げ」と決めた時は、はがす物として読む */
export function finOfRoom(p, r) {
  const d = p.drawing; if (!d || !d.plan || r.src !== 'plan') return null;
  const L = drawingFinishes(d); if (!L.length) return null;
  const f = d.plan.faces.find(f => (r.faces || []).includes(f.i)), g = matchFinish(L, { name: r.name, faces: r.faces || [], at: f && Number.isFinite(f.cx) ? [f.cx, f.cy] : null }, (d.analysis && d.analysis.sheets) || []);
  if (!g || !g.entry) return g; const e = g.entry, one = !e.stated && !(e.old && e.new) && (d.analysis && ((d.analysis.sheets || [])[e.sheet] || {}).kind) !== 'now', flip = one && !!kindOf(p)[e.id];
  return { ...g, one, flip, entry: flip ? { ...e, old: e.new, new: null } : e };
}
const nameOf = (id, M) => { const i = M.find(x => x.id === id); return i ? i.name : ''; };
const BY = { name: '', in: '部屋の中の書き込みから', all: '図面に共通の仕様から' };
export const planOf = (g, M) => finPlan(g.entry, id => M.some(i => i.id === id));

/* 床・壁・天井・巾木の行。cur：今入っている品目（枠ごと） */
function rowsHtml(rows, M, cur, key) {
  return rows.map((q, k) => {
    const ids = Object.entries(q.slots), have = ids.length && ids.every(([s, id]) => cur[s] === id), other = ids.filter(([s, id]) => cur[s] && cur[s] !== id);
    const t = q.old && q.new ? `${esc(q.old)} <span class="muted">→</span> ${esc(q.new)}` : q.old ? `<span class="muted">今：</span>${esc(q.old)}` : esc(q.new);
    const into = ids.map(([s, id]) => `${/D2?$/.test(s) ? '' : '仕上げ '}${esc(nameOf(id, M))}`).join('・');
    const notes = [...(other.length ? [`今は「${other.map(([s]) => nameOf(cur[s], M)).join('・')}」が入っています。チェックすると替わります`] : []), ...q.notes];
    return `<label class="finr${ids.length ? '' : ' off'}"><input type="checkbox" data-fr="${key}:${k}"${ids.length ? '' : ' disabled'}${q.on && !have && !other.length ? ' checked' : ''}><b>${q.part}</b><span><span class="finr-t">${t}</span>${ids.length ? `<span class="finr-i">${have ? '入っています：' : '入る物：'}${into}</span>` : ''}${notes.length ? `<span class="finr-n">${notes.map(esc).join('<br>')}</span>` : ''}</span></label>`;
  }).join('');
}
const headOf = g => [g.entry.names.length ? `「${esc(g.entry.names[0])}」` : g.entry.title ? `「${esc(g.entry.title)}」` : '', BY[g.by]].filter(Boolean).join('　');
const flipHtml = g => (g.one ? `<div class="small muted" style="margin-top:4px">改修前・改修後のどちらかは書いてありません。今は<b>${g.flip ? 'はがす物（今の仕上げ）' : 'これから仕上げる物'}</b>として読んでいます。<button type="button" class="btn sm" data-flip="${esc(g.entry.id)}">${g.flip ? 'これから仕上げる物として読む' : '今の仕上げとして読む'}</button></div>` : '');

/* 部屋の仕上げの画面（js/roomfin.js）の上に出す箱。onPick(枠ごとの品目)。部屋がいくつかある時は、全部が同じ書き込みの時だけ出す */
export function mountFinBox(p, rooms, host, onPick) {
  const M = masterItems(), R = rooms.map(id => p.rooms.find(r => r.id === id)).filter(Boolean); if (!host) return;
  const draw = () => {
    const G = R.map(r => finOfRoom(p, r)), g = G[0]; host.innerHTML = '';
    if (G.some(x => x && !x.entry)) { host.innerHTML = `<p class="small muted" style="margin:0 0 8px">図面に似た名前の仕上げが2つ以上あり、どれか決められませんでした（${esc(G.find(x => x && !x.entry).ambiguous.map(e => e.names[0]).join('・'))}）。</p>`; return; }
    if (!g || G.some(x => !x || x.entry.id !== g.entry.id)) { if (G.some(Boolean)) host.innerHTML = '<p class="small muted" style="margin:0 0 8px">図面には、部屋ごとに違う仕上げが書いてあります。②部屋の「図面に書いてある仕上げを入れる」で、部屋ごとに入れられます。</p>'; return; }
    const rows = planOf(g, M); if (!rows.length) return;
    host.innerHTML = `<div class="finbox"><b>図面に書いてある仕上げ</b> <span class="small muted">${headOf(g)}</span>${rowsHtml(rows, M, currentFin(p, R[0].id), 0)}${flipHtml(g)}${g.entry.notes.length ? `<div class="small muted">※${g.entry.notes.map(esc).join('／')}</div>` : ''}<button type="button" class="btn sm primary" data-frset style="margin-top:8px">チェックした物を下に入れる</button></div>`;
    host.querySelector('[data-frset]').onclick = () => { const o = {}; host.querySelectorAll('[data-fr]').forEach(c => { if (c.checked) Object.assign(o, rows[+c.dataset.fr.split(':')[1]].slots); }); if (!Object.keys(o).length) { toast('入れる物にチェックを付けてください', { bad: true }); return; } onPick(o); };
    const fl = host.querySelector('[data-flip]'); if (fl) fl.onclick = () => { kindOf(p)[fl.dataset.flip] = !kindOf(p)[fl.dataset.flip]; draw(); };
  };
  draw();
}

/* ②部屋の一覧の上に出すボタン。図面の仕上げが付く部屋が無ければ、何も出さない */
export function finCount(p) { return p.rooms.filter(r => { const g = finOfRoom(p, r); return g && g.entry; }).length; }
export function finBar(p) {
  const n = finCount(p); if (!n) return '';
  return `<div class="finbar"><span>図面に仕上げが書いてあります（${n} 部屋）</span><button class="btn sm" id="finAll">図面に書いてある仕上げを入れる</button></div>`;
}
/* 「女子更衣室・男子更衣室（2部屋）」。同じ名前は1つに */
const roomsText = R => { const N = [...new Set(R.map(r => r.name))]; return N.slice(0, 5).join('・') + (N.length > 5 ? ' ほか' : '') + (R.length > 1 ? `（${R.length} 部屋）` : ''); };
/* 部屋ごとに見て、まとめて入れる画面 */
export function openDrawingFin(p, { onDone } = {}) {
  const M = masterItems(); let L = [];
  const m = modal({ title: '図面に書いてある仕上げを入れる', wide: true, body: '<div data-list></div>', foot: '<button class="btn" data-no>やめる</button><button class="btn primary" data-ok>入れる</button>' }), box = m.el.querySelector('[data-list]');
  const count = () => { const n = box.querySelectorAll('[data-fr]:checked').length; m.el.querySelector('[data-ok]').textContent = n ? `チェックした ${n} 件を入れる` : '入れる'; };
  const draw = keep => {
    /* 同じ書き込みで、今入っている物も同じ部屋は、1つにまとめて見せる */
    L = []; p.rooms.forEach(r => { const g = finOfRoom(p, r); if (!g || !g.entry) return; const rows = planOf(g, M), cur = currentFin(p, r.id); if (!rows.length) return;
      const key = g.entry.id + '|' + rows.flatMap(q => Object.keys(q.slots)).map(s => cur[s] || '').join(','), o = L.find(x => x.key === key); if (o) o.rs.push(r); else L.push({ key, rs: [r], g, rows, cur }); });
    const none = p.rooms.filter(r => r.src === 'plan' && !L.some(x => x.rs.includes(r)));
    box.innerHTML = `<p class="small muted" style="margin-top:0">図面の字から読みました。チェックした物が③工事に入ります。改修前＝はがす物、改修後＝仕上げです。図面の字と違っていないか見てください。</p>
      ${L.map((x, k) => `<section class="finsec"><div><b>${esc(roomsText(x.rs))}</b> <span class="small muted">${headOf(x.g)}</span></div>${rowsHtml(x.rows, M, x.cur, k)}${flipHtml(x.g)}${x.g.entry.notes.length ? `<div class="small muted">※${x.g.entry.notes.map(esc).join('／')}</div>` : ''}</section>`).join('')}
      ${none.length ? `<p class="small muted">仕上げが見つからなかった部屋：${esc(none.slice(0, 12).map(r => r.name).join('・'))}${none.length > 12 ? ` ほか${none.length - 12}部屋` : ''}</p>` : ''}`;
    if (keep) box.querySelectorAll('[data-fr]').forEach(c => { if (!c.disabled && keep.has(c.dataset.fr)) c.checked = keep.get(c.dataset.fr); });
    box.querySelectorAll('[data-flip]').forEach(b => { b.onclick = () => { const id = b.dataset.flip, K = new Map(); box.querySelectorAll('[data-fr]').forEach(c => { if (L[+c.dataset.fr.split(':')[0]].g.entry.id !== id) K.set(c.dataset.fr, c.checked); }); kindOf(p)[id] = !kindOf(p)[id]; draw(K); }; });
    count();
  };
  box.addEventListener('change', count); draw();
  m.el.querySelector('[data-no]').onclick = () => m.close();
  m.el.querySelector('[data-ok]').onclick = () => {
    const C = [...box.querySelectorAll('[data-fr]:checked')]; if (!C.length) { toast('入れる物にチェックを付けてください', { bad: true }); return; }
    const rooms = new Set(); C.forEach(c => { const [a, b] = c.dataset.fr.split(':').map(Number), x = L[a]; x.rs.forEach(r => rooms.add(r.id)); Object.entries(x.rows[b].slots).forEach(([s, id]) => applySlot(p, x.rs.map(r => r.id), s, id)); });
    m.el.remove(); toast(`${rooms.size} 部屋に、図面の仕上げを入れました（③工事に入りました）`); onDone && onDone();
  };
}
