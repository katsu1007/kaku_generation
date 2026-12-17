// 実図面を読み、「全部部屋にする」をして、部屋ごとの床・壁・巾木・開口を書き出す（実図面の前後比較用・2026-12-17）。
//   KAKU_URL=http://127.0.0.1:8765/ node tests/real/run.cjs 出力フォルダ 図面...
// 出力（部屋・区画の形・線）はお客さんの図面の中身なので、リポジトリに入れない。比べるのは roomdiff.cjs
const { chromium } = require('playwright'); const fs = require('fs');
const [outdir, ...files] = process.argv.slice(2); const BASE = process.env.KAKU_URL || "http://127.0.0.1:8765/"; fs.mkdirSync(outdir, { recursive: true });
(async () => { const b = await chromium.launch();
 for (const f of files) { const pg = await b.newPage({ viewport: { width: 1300, height: 1000 } }); const errs = []; pg.on('pageerror', e => errs.push(String(e).slice(0, 160))); pg.on('console', m => { const t = m.text(); if (t.startsWith('DBG')) console.log(t); });
  const base = BASE; await pg.goto(base); await pg.waitForTimeout(600);
  await pg.evaluate(async () => { const a = await import('./js/app.js'); a.state.settings.noticeSeen = 1; a.state.settings.introSeen = 1; await a.saveSettings(); });
  const pid = await pg.evaluate(async () => { const a = await import('./js/app.js'); const p = a.newProject({ name: 'e' }); await a.flush(); return p.id; });
  await pg.goto(`${base}#/p/${pid}/2`); await pg.waitForTimeout(400);
  await pg.setInputFiles('#dwgFile', f);
  await pg.waitForFunction(() => document.querySelector('#dwgFaces button'), null, { timeout: 900000, polling: 300 }); await pg.waitForTimeout(1500);
  const closeModal = async () => { for (let k = 0; k < 6 && await pg.$('.modal-bg'); k++) { if (await pg.$('#nt_ok')) { await pg.check('#nt_ok'); await pg.click('#nt_go'); await pg.waitForTimeout(300); if (await pg.$('#i_go')) { await pg.click('#i_go'); await pg.waitForTimeout(300); } continue; } const btn = await pg.$('.modal [data-ok]') || await pg.$('.modal [data-cancel]') || await pg.$('.modal button:not([disabled])'); if (!btn) break; await btn.click({ timeout: 5000 }); await pg.waitForTimeout(400); } };
  await closeModal();
  const ok = await pg.evaluate(() => { const h = document.querySelector('#dwgFaces'); if (!h) return false; const x = document.createElement('button'); x.dataset.act = 'lMakeAll'; h.appendChild(x); x.click(); return true; });
  await pg.waitForTimeout(2500); await closeModal();
  const R = await pg.evaluate(async pid => { const a = await import('./js/app.js'); const C = await import('./js/calc.js'); const p = a.state.projects.find(x => x.id === pid), d = p.drawing, F = d.plan.faces;
    const pip = (x, y, poly) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
    const rooms = p.rooms.filter(r => r.src === 'plan').map(r => { const g = C.roomGeom(r); const runs = [];
      r.faces.forEach(i => (d.open[i] || []).forEach(run => { if (run.ty === 'g' && run.len < 0.6) return; const mx = (run.a[0] + run.b[0]) / 2, my = (run.a[1] + run.b[1]) / 2;
        const inner = [0.1, 0.2, 0.35].some(o => { const x = mx + run.n[0] * o, y = my + run.n[1] * o; return r.faces.some(j => { if (j === i) return false; const f = F.find(z => z.i === j); return f && pip(x, y, f.poly); }); });
        if (!inner) runs.push({ f: i, ty: run.ty, len: run.len, a: run.a, b: run.b, n: run.n }); }));
      return { name: r.name, faces: r.faces, floor: g.floor, h: g.h, perim: g.perim, wall: g.wall, base: g.base, open: g.openAuto, runs }; });
    return { rooms, faces: F.map(f => ({ i: f.i, no: f.no, poly: f.poly })), segs: (d.plan.segs || []).length > 400000 ? [] : d.plan.segs, doors: d.doorList || d.doors || null };
  }, pid);
  const S = R.rooms.reduce((s, r) => { s.rooms++; s.wall += r.wall; s.base += r.base; s.floor += r.floor; s.perim += r.perim; if (r.open) { s.d += r.open.doors; s.g += r.open.gaps; } r.runs.forEach(x => { if (x.ty === 'd') s.dl += x.len; else s.gl += x.len; }); return s; }, { rooms: 0, floor: 0, d: 0, g: 0, dl: 0, gl: 0, wall: 0, base: 0, perim: 0 });
  const tag = f.split('/').pop(); fs.writeFileSync(`${outdir}/${tag}.json`, JSON.stringify(R));
  console.log(JSON.stringify({ tag, ok, ...Object.fromEntries(Object.entries(S).map(([k, v]) => [k, Math.round(v * 100) / 100])), errs }));
  await pg.close(); }
 await b.close(); })();
