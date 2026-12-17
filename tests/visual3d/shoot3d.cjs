// 3Dの見た目の比べ方（かつ・2026-12-17）。3Dの画面を毎回同じ向き・同じ大きさで撮って、前と後を比べる。
//   記録する： node tests/visual3d/shoot3d.cjs checkpoint 3D 図面...
//   比べる：   node tests/visual3d/shoot3d.cjs diff 3D 図面...
// 撮った物は tests/visual3d/out/<名前>/（Git に入れない）。お客さんの図面の絵はリポジトリに入れない。
// 3Dの絵と一緒に、数量（部屋ごとの床・壁・巾木・周り・天井高・ドアと開口の数）も記録して比べる。
// 「見た目を変えても、部屋の形・壁・寸法・ドア・数量の拾い出しは変えない」の確かめ用。
// サーバー：KAKU_URL（既定 http://127.0.0.1:8765/）。sh tests/e2e/srv.sh で立てる。
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const [mode, label = '3D', ...files] = process.argv.slice(2);
if (!['checkpoint', 'diff'].includes(mode) || !files.length) { console.log('使い方：node tests/visual3d/shoot3d.cjs checkpoint|diff 名前 図面...'); process.exit(1); }
const BASE = process.env.KAKU_URL || 'http://127.0.0.1:8765/';
const OUT = path.join(__dirname, 'out', label.replace(/[^\w.-]/g, '_')), CP = path.join(OUT, 'checkpoint'), NOW = path.join(OUT, 'now');
const W = 1200, H = 900;

async function shoot(b, file, dir) {
  const pg = await b.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 }); const errs = [];
  pg.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  await pg.goto(BASE); await pg.waitForTimeout(600);
  await pg.evaluate(async () => { const a = await import('./js/app.js'); a.state.settings.noticeSeen = 1; a.state.settings.introSeen = 1; await a.saveSettings(); });
  const pid = await pg.evaluate(async () => { const a = await import('./js/app.js'); const p = a.newProject({ name: 'v3d' }); await a.flush(); return p.id; });
  await pg.goto(`${BASE}#/p/${pid}/2`); await pg.waitForTimeout(400);
  await pg.setInputFiles('#dwgFile', file);
  await pg.waitForFunction(() => document.querySelector('#dwgFaces button'), null, { timeout: 900000, polling: 300 }); await pg.waitForTimeout(1500);
  const closeModal = async () => { for (let k = 0; k < 6 && await pg.$('.modal-bg'); k++) { const btn = await pg.$('.modal [data-ok]') || await pg.$('.modal [data-cancel]') || await pg.$('.modal button:not([disabled])'); if (!btn) break; await btn.click({ timeout: 5000 }); await pg.waitForTimeout(400); } };
  await closeModal();
  await pg.evaluate(() => { const h = document.querySelector('#dwgFaces'); const x = document.createElement('button'); x.dataset.act = 'lMakeAll'; h.appendChild(x); x.click(); });
  await pg.waitForTimeout(2500); await closeModal();
  /* 数量 */
  const Q = await pg.evaluate(async pid => { const a = await import('./js/app.js'); const C = await import('./js/calc.js'); const p = a.state.projects.find(x => x.id === pid);
    const r2 = v => Math.round((v || 0) * 100) / 100;
    return p.rooms.filter(r => r.src === 'plan').map(r => { const g = C.roomGeom(r); return { name: r.name, faces: r.faces, floor: r2(g.floor), wall: r2(g.wall), base: r2(g.base), perim: r2(g.perim), h: r2(g.h), doors: g.openAuto ? g.openAuto.doors : 0, gaps: g.openAuto ? g.openAuto.gaps : 0 }; }); }, pid);
  /* 3D を開いて、高画質の描き終わりまで待つ */
  await pg.evaluate(async pid => { const a = await import('./js/app.js'); const V = await import('./js/view3d.js'); await V.open3D(a.state.projects.find(x => x.id === pid)); }, pid);
  const fr = pg.frames().find(f => /view3d=1/.test(f.url()));
  let t = 0; for (; t < 120; t++) { await pg.waitForTimeout(500); const busy = await fr.evaluate(() => { const e = document.querySelector('#k3d .k3hq'); return !!(e && e.offsetParent && getComputedStyle(e).opacity !== '0' && e.textContent.trim()); }).catch(() => true); if (!busy && t >= 4) break; }
  await pg.waitForTimeout(800);
  const tag = path.basename(file);
  await pg.screenshot({ path: path.join(dir, tag + '.png') });
  fs.writeFileSync(path.join(dir, tag + '.json'), JSON.stringify({ file: tag, rooms: Q, errs }, null, 1));
  await pg.close();
  return { tag, rooms: Q.length, errs, waited: t * 0.5 };
}

/* 2 枚の絵の違う所を赤くした絵を作る（ブラウザの中で数える） */
async function pixDiff(b, a, c, out) {
  const pg = await b.newPage(); const u = f => 'data:image/png;base64,' + fs.readFileSync(f).toString('base64');
  const r = await pg.evaluate(async ([A, B]) => {
    const load = s => new Promise(res => { const i = new Image(); i.onload = () => res(i); i.src = s; });
    const [x, y] = await Promise.all([load(A), load(B)]); const w = x.width, h = x.height;
    const cv = n => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
    const ca = cv(), cb = cv(), cd = cv(); ca.getContext('2d').drawImage(x, 0, 0); cb.getContext('2d').drawImage(y, 0, 0);
    const da = ca.getContext('2d').getImageData(0, 0, w, h).data, db = cb.getContext('2d').getImageData(0, 0, w, h).data;
    const g = cd.getContext('2d'), o = g.createImageData(w, h); let n = 0;
    for (let k = 0; k < da.length; k += 4) { const d = Math.abs(da[k] - db[k]) + Math.abs(da[k + 1] - db[k + 1]) + Math.abs(da[k + 2] - db[k + 2]); const gray = (db[k] + db[k + 1] + db[k + 2]) / 3 * 0.35 + 160;
      if (d > 30) { n++; o.data[k] = 230; o.data[k + 1] = 30; o.data[k + 2] = 30; } else { o.data[k] = o.data[k + 1] = o.data[k + 2] = gray; } o.data[k + 3] = 255; }
    g.putImageData(o, 0, 0); return { n, tot: w * h, png: cd.toDataURL('image/png') };
  }, [u(a), u(c)]);
  fs.writeFileSync(out, Buffer.from(r.png.split(',')[1], 'base64')); await pg.close();
  return { changed: r.n, pct: Math.round(r.n / r.tot * 10000) / 100 };
}

function qtyDiff(A, B) {
  const key = r => (r.name || '') + '|' + r.faces.join('/');
  const ma = new Map(A.rooms.map(r => [key(r), r])), mb = new Map(B.rooms.map(r => [key(r), r])), out = [];
  ma.forEach((r, k) => { const s = mb.get(k); if (!s) { out.push('なくなった部屋：' + k); return; }
    for (const f of ['floor', 'wall', 'base', 'perim', 'h', 'doors', 'gaps']) if (Math.abs((r[f] || 0) - (s[f] || 0)) > 0.005) out.push(`${r.name} の ${f}：${r[f]} → ${s[f]}`); });
  mb.forEach((r, k) => { if (!ma.has(k)) out.push('増えた部屋：' + k); });
  return out;
}

(async () => {
  const dir = mode === 'checkpoint' ? CP : NOW; fs.mkdirSync(dir, { recursive: true });
  if (mode === 'diff' && !fs.existsSync(CP)) { console.log('先に checkpoint を撮ってください：' + CP); process.exit(1); }
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  let bad = 0;
  for (const f of files) {
    const s = await shoot(b, f, dir);
    if (mode === 'checkpoint') { console.log(`記録した：${s.tag}（部屋 ${s.rooms}・待ち ${s.waited}秒${s.errs.length ? '・エラー ' + s.errs.join(' / ') : ''}）`); continue; }
    const a = path.join(CP, s.tag + '.png'); if (!fs.existsSync(a)) { console.log(`${s.tag}：checkpoint に無い`); bad++; continue; }
    const px = await pixDiff(b, a, path.join(dir, s.tag + '.png'), path.join(dir, s.tag + '.diff.png'));
    const q = qtyDiff(JSON.parse(fs.readFileSync(path.join(CP, s.tag + '.json'))), JSON.parse(fs.readFileSync(path.join(dir, s.tag + '.json'))));
    if (q.length) bad++;
    console.log(`${s.tag}：絵の違い ${px.pct}%（${px.changed} 点）・数量 ${q.length ? '違う ' + q.length + ' 件' : '同じ'}${s.errs.length ? '・エラー ' + s.errs.join(' / ') : ''}`);
    q.slice(0, 20).forEach(x => console.log('   ' + x));
  }
  await b.close(); process.exit(bad ? 2 : 0);
})();
