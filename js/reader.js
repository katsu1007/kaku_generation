/* 図面の読み取りだけを、ほかの画面（水道概算 suido/）から使うための入口。reader.html の中で動く。
 * 読み取りのやり方をここに写さず、②部屋の「図面を選ぶ」と同じ処理をそのまま動かして、出来た図面だけ返す。
 * なので、本体の読み取りを直すと、水道概算の結果も一緒に変わる。案件は端末のメモリだけに作り、終わったら忘れる */
import { state, newProject, render, flush, removeProject } from './app.js';
import { shownFixtures } from './project.js';

async function readFile(file) {
  const p = newProject({ name: '読み取り' });
  try {
    history.replaceState(null, '', '#/p/' + encodeURIComponent(p.id) + '/2');   // location.hash で変えると、使う側の「戻る」が1回増える
    await render();
    const input = document.querySelector('#dwgFile'); if (!input || !input.onchange) throw new Error('読み取りの画面を開けませんでした');
    await input.onchange({ target: { files: [file], value: '' } });
    const d = p.drawing;
    if (!d || !d.fixtures) { const st = document.querySelector('#dwgStatus'); throw new Error(((st && st.textContent) || '図面を読めませんでした').replace(/^読み込めませんでした：/, '').trim()); }
    return JSON.parse(JSON.stringify({ segs: (d.plan && d.plan.segs) || [], fixtures: shownFixtures(d) }));
  } finally {
    try { await flush(); await removeProject(p); } catch (e) { state.projects = []; }
  }
}
let last = Promise.resolve();
window.__kakuRead = file => { const r = last.then(() => readFile(file)); last = r.catch(() => {}); return r; };   // 1枚ずつ順番に
/* 今どの段階か（使う側の「読み込み中」に出す） */
window.__kakuStep = () => { const e = document.querySelector('#dwgStatus span:nth-child(2)'); return e ? e.textContent.trim() : ''; };
