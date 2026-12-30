/* ホームと案件一覧 */
import { state, registerView, setTop, go, newProject, opts, render, touch, removeProject, restoreProject, reload } from './app.js';
import { duplicate } from './project.js';
import { totals, check, roomGeom } from './calc.js';
import { paintPics, roomBoxes } from './sheetpic.js';
import { icon, esc, yen, pct, when, toast, modal, $ } from './ui.js';
import { showIntro, showNotice } from './pages.js';

export const STATUS = { draft: ['見積中', 'acc'], sent: ['提出済', 'info'], won: ['受注', 'ok'], lost: ['失注', ''] };

/* 前回のバックアップ（ホームのいちばん上）。まだ無い・7日以上前なら黄色 */
function bkLine() {
  const t = state.settings.lastBackup;
  const days = t ? Math.floor((Date.now() - t) / 86400000) : null;
  const old = !t || days >= 7;
  const txt = !t ? 'まだ書き出していません' : `${new Date(t).toLocaleDateString('ja-JP', { month: 'numeric', day: 'numeric' })}（${days === 0 ? '今日' : days + '日前'}）`;
  return `<div class="bkline${old ? ' warn' : ''}"><span>前回のバックアップ：<b>${txt}</b></span><span class="spacer"></span><button class="linkbtn" id="bkNow">書き出す</button></div>`;
}
function summary(p) {
  const t = totals(p, opts());
  const c = check(p, opts());
  return { t, errors: c.filter(x => x.level === 'error').length, warns: c.filter(x => x.level === 'warn').length };
}

function rowsHtml(list) {
  if (!list.length) return '';
  return list.map(p => {
    const s = summary(p);
    const [lab, cls] = STATUS[p.status] || STATUS.draft;
    const g = Math.max(0, Math.min(100, s.t.grossPct));
    return `<tr class="click" data-open="${esc(p.id)}">
      <td class="pname"><b>${esc(p.name || '名前のない案件')}</b><small>${esc(p.customer || 'お客様 未入力')}${p.address ? '・' + esc(p.address) : ''}</small></td>
      <td class="r money"><b>${yen(s.t.grand)}</b><small class="show-m small muted">${s.t.net > 0 ? '粗利 ' + pct(s.t.grossPct) : ''}</small></td>
      <td class="hide-m"><div class="row" style="gap:8px;flex-wrap:nowrap"><div class="bar" style="width:70px"><i style="width:${g}%;${s.t.grossPct < 15 ? 'background:var(--warn)' : ''}"></i></div><span class="small num">${s.t.net > 0 ? pct(s.t.grossPct) : '—'}</span></div></td>
      <td><span class="pill ${cls}">${lab}</span>${s.errors ? ` <span class="pill bad" title="確認が必要な所">要確認 ${s.errors}</span>` : ''}</td>
      <td class="hide-m small muted">${when(p.updatedAt)}</td>
    </tr>`;
  }).join('');
}
const table = list => `<div class="tablewrap"><table class="list cards">
  <thead><tr><th>案件・お客様</th><th class="r">金額（税込）</th><th class="hide-m">粗利率</th><th>状態</th><th class="hide-m">更新</th></tr></thead>
  <tbody>${rowsHtml(list)}</tbody></table></div>`;

/* 案件の行：タップで開く。長押し（パソコンは右クリック）で 開く・複製・状態を変える・削除 */
function bindOpen(el) {
  el.querySelectorAll('[data-open]').forEach(tr => {
    let t = null, longed = false, sx = 0, sy = 0;
    const id = tr.dataset.open;
    tr.addEventListener('pointerdown', e => { longed = false; sx = e.clientX; sy = e.clientY; clearTimeout(t); t = setTimeout(() => { longed = true; if (navigator.vibrate) navigator.vibrate(15); rowMenu(id); }, 500); });
    tr.addEventListener('pointermove', e => { if (Math.hypot(e.clientX - sx, e.clientY - sy) > 10) clearTimeout(t); });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(k => tr.addEventListener(k, () => clearTimeout(t)));
    tr.addEventListener('contextmenu', e => { e.preventDefault(); clearTimeout(t); if (!longed) rowMenu(id); longed = true; });
    tr.onkeydown = e => { if (e.key === 'Enter' && e.target === tr) tr.click(); };
    tr.onclick = () => { if (longed) { longed = false; return; } go('#/p/' + encodeURIComponent(id) + '/1'); };
  });
}
function rowMenu(id) {
  const p = state.projects.find(x => x.id === id); if (!p) return;
  const m = modal({ title: p.name || '名前のない案件', body: `<div class="grid" style="gap:8px">
    <button class="btn" data-m="open">${icon('next')}開く</button>
    <button class="btn" data-m="dup">${icon('copy')}複製する</button>
    <label class="f">状態<select class="in" data-m-status>${Object.entries(STATUS).map(([k, v]) => `<option value="${k}" ${(p.status || 'draft') === k ? 'selected' : ''}>${v[0]}</option>`).join('')}</select></label>
    <button class="btn danger" data-m="del">${icon('trash')}この案件を削除する</button></div>` });
  m.el.querySelector('[data-m-status]').onchange = e => { p.status = e.target.value; touch(p); m.el.remove(); render(); toast(`「${STATUS[p.status][0]}」にしました`); };
  m.el.querySelectorAll('[data-m]').forEach(b => b.onclick = async () => {
    const a = b.dataset.m; m.el.remove();
    if (a === 'open') go('#/p/' + encodeURIComponent(id) + '/1');
    if (a === 'dup') duplicate(p);
    if (a === 'del') { await removeProject(p); render(); toast(`「${p.name || '名前のない案件'}」を削除しました`, { action: '元に戻す', ms: 6000, onAction: async () => { await restoreProject(p); render(); } }); }
  });
}

async function create() {
  const p = newProject();
  go('#/p/' + encodeURIComponent(p.id) + '/1');
}

registerView('home', async el => {
  setTop(new Date().toLocaleDateString('ja-JP', { month: 'long', day: 'numeric', weekday: 'short' }));
  const ps = state.projects;
  const open = ps.filter(p => p.status === 'draft' || p.status === 'sent' || !p.status);
  const sums = ps.map(p => ({ p, ...summary(p) }));
  const openSum = sums.filter(x => open.includes(x.p)).reduce((s, x) => s + x.t.grand, 0);
  const withNet = sums.filter(x => x.t.net > 0);
  const avgGross = withNet.length ? withNet.reduce((s, x) => s + x.t.grossPct, 0) / withNet.length : 0;
  const errs = sums.reduce((s, x) => s + x.errors, 0);
  const thisMonth = ps.filter(madeThisMonth).length;
  const last = ps[0];
  const feed = ps.flatMap(p => [
    { t: p.updatedAt, txt: `「${p.name || '名前のない案件'}」を更新`, id: p.id },
    ...(p.history || []).map(hh => ({ t: hh.at, txt: `「${p.name}」の見積書 第${hh.no}版を出しました（${yen(hh.grand)}）`, id: p.id }))
  ]).filter(x => x.t).sort((a, b) => b.t - a.t).slice(0, 7);

  const lt = last ? sums.find(x => x.p === last) : null;
  const lOpt = opts(), floor = last ? (last.rooms || []).reduce((t, r) => t + (roomGeom(r, lOpt).floor || 0), 0) : 0;
  const lName = last ? esc(last.name || '名前のない案件') : '';
  const pic = last && ((last.drawing && last.drawing.plan) || roomBoxes(last.rooms));
  el.innerHTML = `
    ${ps.length ? bkLine() : ''}
    <div class="hm">
      <section class="hsheet" aria-label="前回の続き">
        ${last ? `${pic ? `<button class="hpic" id="aPic" aria-label="${lName} を開く"><canvas data-pic="${esc(last.id)}" data-big></canvas></button>` : '<div class="hnopic">図面も部屋の寸法も、まだ入っていません</div>'}
        <div class="tb"><div class="w"><small>前回の続き</small><b>${lName}</b></div>
          <div><small>床面積</small><b class="num">${floor > 0 ? floor.toFixed(1) + '㎡' : '—'}</b></div>
          <div><small>見積（税込）</small><b class="money">${yen(lt.t.grand)}</b></div>
          <div><small>状態</small><b>${(STATUS[last.status] || STATUS.draft)[0]}</b></div></div>
        <button class="hgo" id="aLast">続きを開く</button>`
    : `<canvas class="hdemo" data-pic="demo" data-big></canvas>
        <div class="tb"><div class="w"><small>図は例です</small><b>まだ案件がありません</b></div></div>
        <button class="hgo" id="sampleBtn">見本の案件で試してみる</button>`}
      </section>
      <div class="hside">
        <div class="htwo"><button id="newBtn">新しい見積もり</button><button id="aDwg">図面から拾う</button></div>
        ${ps.length ? `<div class="hsum">
          <button data-kpi="open"><span>見積中・提出済 ${open.length}件</span><b class="money">${yen(openSum)}</b></button>
          <button data-kpi="err"><span>確認が必要な所</span><b class="num${errs ? ' mark' : ''}">${errs ? errs + 'か所' : 'なし'}</b></button>
          <button data-kpi="gross"><span>平均の粗利率</span><b class="num${avgGross < 15 && withNet.length ? ' mark' : ''}">${withNet.length ? pct(avgGross) : '—'}</b></button>
          <button data-kpi="month"><span>今月作った案件</span><b class="num">${thisMonth}件</b></button>
        </div>` : ''}
        ${ps.length > 1 ? `<div class="hlh"><h2>ほかの案件</h2><a href="#/projects">すべて見る（${ps.length}件）</a></div>
        <div class="hlist">${ps.slice(1, 7).map(p => { const s = sums.find(x => x.p === p), [lab] = STATUS[p.status] || STATUS.draft;
      return `<div class="hrow" role="button" tabindex="0" data-open="${esc(p.id)}"><canvas data-pic="${esc(p.id)}"></canvas><span><b>${esc(p.name || '名前のない案件')}</b><small>${esc(p.customer || 'お客様 未入力')}・${when(p.updatedAt)}</small><span class="m"><i class="${s.errors ? 'mark' : ''}">${s.errors ? `要確認 ${s.errors}か所` : lab}</i><strong class="money">${yen(s.t.grand)}</strong></span></span></div>`; }).join('')}</div>` : ''}
        <label class="hopen">ファイルから案件を開く<input type="file" id="openKaku" hidden></label>
${feed.length ? `<details class="hfeed"><summary>最近の動き</summary><div class="feed">${feed.map(f => `<div><time>${when(f.t)}</time><span>${esc(f.txt)}</span></div>`).join('')}</div></details>` : ''}
      </div>
    </div>`;
  paintPics(el, id => (id === 'demo' ? { rooms: [{ name: '6帖の部屋', w: 3.64, d: 2.73 }] } : ps.find(p => p.id === id)));
  $('#newBtn').onclick = create;
  const bk = $('#bkNow'); if (bk) bk.onclick = async () => { const { backupNow } = await import('./pages.js'); if (await backupNow()) render(); };
  $('#aDwg').onclick = () => { const p = newProject(); go('#/p/' + encodeURIComponent(p.id) + '/2'); };
  el.querySelectorAll('[data-kpi]').forEach(b => b.onclick = () => {
    const k = b.dataset.kpi;
    /* 確認が必要な案件が1件だけなら、その案件の「④確認」へ直接 */
    if (k === 'err') {
      const bad = sums.filter(x => x.errors);
      if (bad.length === 1) { go('#/p/' + encodeURIComponent(bad[0].p.id) + '/4'); return; }
    }
    state.listFilter = { q: '', status: k === 'open' ? 'open' : k === 'err' ? 'err' : k === 'month' ? 'month' : 'all', sort: k === 'gross' ? 'gross' : 'new' };
    go('#/projects');
  });
  if (last) { const o1 = () => go('#/p/' + encodeURIComponent(last.id) + '/1'); $('#aLast').onclick = o1; if ($('#aPic')) $('#aPic').onclick = o1; }
  const sb = $('#sampleBtn'); if (sb) sb.onclick = async () => { const { addSample } = await import('./pages.js'); addSample(); };
  const ok = $('#openKaku'); if (ok) ok.onchange = async e => {
    const files = await Promise.all([...e.target.files].map(async f => ({ name: f.name, text: await f.text() }))); e.target.value = '';
    try { const sy = await import('./sync.js'); const got = await sy.openProjectFiles(files);
      if (!got.length) { if (!got.stopped) toast('KAKU の案件のファイル（.kaku.json）ではありませんでした', { bad: true }); return; }
      await reload(); toast(`${got.length} 件の案件を開きました`); if (got.length === 1) go('#/p/' + encodeURIComponent(got[0].id) + '/1'); else render();
    } catch (er) { toast('開けませんでした：' + (er.message || er), { bad: true }); }
  };
  bindOpen(el);
  if (!state.settings.noticeSeen) showNotice(() => { if (!state.settings.introSeen) showIntro(); });
  else if (!state.settings.introSeen) showIntro();
});

/* 今月作った案件か */
function madeThisMonth(p) { const a = new Date(p.createdAt), b = new Date(); return a.getMonth() === b.getMonth() && a.getFullYear() === b.getFullYear(); }

registerView('projects', async el => {
  setTop('案件');
  const st = state.listFilter || (state.listFilter = { q: '', status: 'all', sort: 'new' });
  const draw = () => {
    const q = st.q.trim().toLowerCase();
    const stOk = p => st.status === 'all' ? true
      : st.status === 'open' ? ['draft', 'sent'].includes(p.status || 'draft')
        : st.status === 'month' ? madeThisMonth(p) : st.status === 'err' ? check(p, opts()).some(c => c.level === 'error')
          : (p.status || 'draft') === st.status;
    let list = state.projects.filter(p => stOk(p) &&
      (!q || [p.name, p.customer, p.address, p.number].join(' ').toLowerCase().includes(q)));
    if (st.sort === 'old') list = [...list].sort((a, b) => a.updatedAt - b.updatedAt);
    if (st.sort === 'name') list = [...list].sort((a, b) => (a.name || '').localeCompare(b.name || '', 'ja'));
    if (st.sort === 'amt') list = [...list].sort((a, b) => totals(b, opts()).grand - totals(a, opts()).grand);
    if (st.sort === 'gross') list = [...list].sort((a, b) => { const ta = totals(a, opts()), tb = totals(b, opts()); return (ta.net > 0 ? ta.grossPct : 999) - (tb.net > 0 ? tb.grossPct : 999); });
    $('#plist').innerHTML = (st.status !== 'all' || st.sort !== 'new' ? `<div class="row small muted" style="padding:6px 10px">${{ open: '見積中・提出済の案件', month: '今月作った案件', err: '確認が必要な所がある案件', draft: '見積中の案件', sent: '提出済の案件', won: '受注の案件', lost: '失注の案件' }[st.status] || 'すべての案件'}${st.sort === 'gross' ? '（粗利率が低い順）' : ''}：${list.length} 件<span class="spacer"></span><button class="btn sm ghost" id="clr">条件を外す</button></div>` : '') +
      (list.length ? table(list) : `<div class="empty"><b>${state.projects.length ? '当てはまる案件がありません' : 'まだ案件がありません'}</b></div>`);
    const c = $('#clr'); if (c) c.onclick = () => { st.status = 'all'; st.sort = 'new'; render(); };
    bindOpen($('#plist'));
  };
  el.innerHTML = `
    <div class="row" style="margin-bottom:14px">
      <div class="unitwrap" style="flex:1;min-width:220px"><input class="in" id="q" type="search" placeholder="案件名・お客様・住所・番号で探す" value="${esc(st.q)}" enterkeyhint="search"><span>${icon('search')}</span></div>
      <select class="in" id="fs" style="width:auto"><option value="all">すべての状態</option><option value="open" ${st.status === 'open' ? 'selected' : ''}>見積中・提出済</option><option value="month" ${st.status === 'month' ? 'selected' : ''}>今月作った案件</option>${Object.entries(STATUS).map(([k, [l]]) => `<option value="${k}" ${st.status === k ? 'selected' : ''}>${l}</option>`).join('')}<option value="err" ${st.status === 'err' ? 'selected' : ''}>確認が必要な案件</option></select>
      <select class="in" id="so" style="width:auto"><option value="new">更新が新しい順</option><option value="old" ${st.sort === 'old' ? 'selected' : ''}>更新が古い順</option><option value="name" ${st.sort === 'name' ? 'selected' : ''}>案件名の順</option><option value="amt" ${st.sort === 'amt' ? 'selected' : ''}>金額が高い順</option><option value="gross" ${st.sort === 'gross' ? 'selected' : ''}>粗利率が低い順</option></select>
      <button class="btn primary" id="newBtn">${icon('plus')}新しい見積もり</button>
    </div>
    <div class="card" style="padding:8px" id="plist"></div>`;
  $('#q').oninput = e => { st.q = e.target.value; draw(); };
  $('#fs').onchange = e => { st.status = e.target.value; draw(); };
  $('#so').onchange = e => { st.sort = e.target.value; draw(); };
  $('#newBtn').onclick = create;
  draw();
});
