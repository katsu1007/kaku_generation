/* 器具とドア・開口の読み取り。
 * 前のKAKU（old/）の読み取りの部分を、画面に出さずに裏で動かして結果だけもらう。
 * 読み取りの精度を変えないため、前のKAKUのコードには手を入れない（テスト図面22枚と実図面で同じ結果になることを確かめてある）。
 * 前のKAKUの保存場所には、作業用の案件と図面を残さない（読み終わったら消す）。 */
import { uncoverRooms } from './swallow.js';
import { furnitureComponents } from './lineroles.js';
import { stitchTexts } from './textstitch.js';
import { dropTwins, twinNames } from './reader2/text.js';
import { pairDoorArcs, widenDoorRuns } from './doorpair.js';
import { autoLines } from './reader2/autolines.js';
import { rebuildBooths } from './boothlines.js';
import { unitFactor, entPoints, scaleEnts } from './unitfit.js';
import { FRESH_SCAN } from './openkeys.js';

/* 区画の線で囲んだ器具（便所のブースなど）を、囲みの線を外して見分け直す（裏で動かす読み取りの中だけで包む。前のKAKUのファイルは変えない） */
function wrapBuild(W) {
  try {
    W.__kxBuild0 = W.eval('KF_build');
    W.__kxBuild = (ents, P, fac, roles) => { const first = W.__kxBuild0(ents, P, fac, roles); try { return rebuildBooths(ents, P && P.faces, first, e => W.__kxBuild0(e, P, fac, roles)); } catch (e) { console.warn('器具の見分け直しに失敗', e); return first; } };
    W.eval('KF_build=window.__kxBuild');
  } catch (e) { console.warn('器具の見分け直しを用意できませんでした', e); }
}

/* 図面に書いてある単位が実際と違う時、器具・扉の線の大きさを区画の線に合わせる（js/unitfit.js。裏で動かす読み取りの中だけで包む） */
function wrapUnits(W) {
  try {
    W.__kxUnits0 = W.eval('KE_scaleUnits');
    W.__kxUnits = R => { const f = W.__kxUnits0(R); try { const P = W.eval('typeof KAKU_plan!=="undefined"&&KAKU_plan'); if (!P || !P.segs || !P.segs.length || !R || !R.ents) return f;
      const rot = W.KF_angle ? W.KF_angle(P) : 0, k = unitFactor(P.segs, entPoints(R.ents), rot ? q => W.KF_L(q, rot) : null); if (k === 1) return f; scaleEnts(R.ents, k); return f * k; } catch (e) { console.warn('単位を合わせられませんでした', e); return f; } };
    W.eval('KE_scaleUnits=window.__kxUnits');
  } catch (e) { console.warn('単位を合わせる用意ができませんでした', e); }
}

let readerPromise = null;
export function getReader() {
  if (readerPromise) return readerPromise;
  readerPromise = new Promise((resolve, reject) => {
    const f = document.createElement('iframe');
    f.title = '器具の読み取り'; f.setAttribute('aria-hidden', 'true');
    f.style.cssText = 'position:absolute;left:-9999px;top:0;width:1200px;height:800px;border:0;visibility:hidden';
    f.src = './old/index.html?reader=1';
    document.body.appendChild(f);
    let n = 0;
    const t = setInterval(() => {
      try {
        const W = f.contentWindow;
        const ef = W && W.document && W.document.getElementById('engineFrame');
        /* 部品が最後まで開いてから使う（遅い端末では、途中で始めると後ろの方の部品がまだ無い） */
        if (ef && ef.contentWindow && ef.contentWindow.KakuEngine && typeof W.runDrawingImport === 'function' && W.document.readyState !== 'loading' && W.eval('typeof KF_build') === 'function') { clearInterval(t); wrapBuild(W); wrapUnits(W); W.eval(FRESH_SCAN); resolve(W); return; }
      } catch (e) { clearInterval(t); readerPromise = null; reject(new Error('器具の読み取りの部品を開けませんでした：' + e.message)); return; }
      if (++n > 300) { clearInterval(t); readerPromise = null; reject(new Error('器具の読み取りの部品が起動しませんでした')); }
    }, 100);
  });
  return readerPromise;
}

const wait = (fn, ms) => new Promise(res => { const t0 = Date.now(); const t = setInterval(() => { let v; try { v = fn(); } catch (e) { v = null; } if (v || Date.now() - t0 > ms) { clearInterval(t); res(v); } }, 100); });

/* JWW・DXF を読んで、図面（区画）・器具・ドア・開口を返す。
 * 前のKAKUの変数（KAKU_plan・current・data など）は let で宣言されていて window から見えないので、
 * 前のKAKUの中で式を評価して読み書きする（W.eval） */
export async function readWithFixtures(file, opt = {}) {
  /* 進み具合を画面に出す（opt.step）。出した後、画面が描き直せるように少しだけ待つ */
  const step = async msg => { if (!opt.step) return; try { opt.step(msg); } catch (e) { /* 表示だけなので続ける */ }
    await new Promise(r => requestAnimationFrame(() => setTimeout(r, 0))); };
  await step('読み取りの準備をしています');
  const W = await getReader();
  const G = code => W.eval(code);
  const before = G('data.map(p=>p.id)');
  G('newProject()');
  const tmpId = G('current&&current.id');
  try {
    const tab = W.document.querySelector('.tab[data-tab=drawing]'); if (tab) tab.click();
    const dt = new W.DataTransfer();
    dt.items.add(new W.File([await file.arrayBuffer()], file.name, { type: file.type || 'application/octet-stream' }));
    W.document.getElementById('file').files = dt.files;
    await step('線を読んで、部屋の区画を探しています');
    try { const E0 = W.document.getElementById('engineFrame').contentWindow; E0.eval('try{if(typeof RG!=="undefined"&&RG)delete RG.userOff}catch(e){}'); E0.__kxUO = null; E0.KAKU_unitForce = opt.unit || null; } catch (e) { /* 前の図面の「外した線」を持ち越さない */ }
    G('KAKU_plan=null;KAKU_fix=null;runDrawingImport()');
    /* 前のKAKUが区画を見つけられずに終わった時（単位が合わない・線が無いなど）は、90秒待たずにその知らせを返す */
    const stOf = () => { const e = W.document.getElementById('drawingStatus'); return e ? e.textContent || '' : ''; };
    const ok = await wait(() => G('KAKU_plan') || (stOf() && !/解析中/.test(stOf()) ? 'end' : null), 90000);
    if (!ok) throw new Error('図面を読めませんでした（時間切れ）');
    if (ok === 'end') throw new Error(stOf().replace(/\s*\/\s*部屋候補が見つかりませんでした$/, '') || '図面から区画を見つけられませんでした');
    await wait(() => G('KAKU_fix'), 8000);
    /* かつが「線を外す」で外した線（opt.lineOff：keys＝同じ種類の線〈レイヤー｜色｜線種〉、segs＝その線だけ〈図面の座標〉）。
     * 外してから区画を探し直し、前のKAKUの図面（KAKU_plan）もそれに入れ替える。後の新しい読み取り（試し）の探し直しにも効く */
    const LO = opt.lineOff || null;
    /* 部屋を探す前に線を整える（js/reader2/autolines.js・2026-12-24）：図面の枠と通り芯（番号の丸も）を外し、名前で外れていた外壁の2本線を使う。
     * レイヤーの名前ではなく線の形で決める。見つからなければ何もしない。人が「外す」にした種類は使うに戻さない */
    let AUTO = null;
    if (opt.autoLines !== false) { try {
      const E = W.document.getElementById('engineFrame').contentWindow;
      const raw = JSON.parse(E.eval(`(()=>{const M=rgM(),ix=new Map(RG.groups.map((g,i)=>[g.key,i])),q=v=>Math.round(v*1000)/1000;
        return JSON.stringify({groups:RG.groups.map(g=>({layer:g.layer,key:g.key,on:!!g.on})),texts:(RG.texts||[]).slice(0,4000).map(t=>({t:String(t.t||''),x:q(t.x*M),y:q(t.y*M)})),segs:RG.segs.map(s=>{const i=ix.get(gkey(s));return [q(s[1]*M),q(s[2]*M),q(s[3]*M),q(s[4]*M),i==null?-1:i]})})})()`));
      const a = autoLines(raw), K = new Set((LO && LO.keys) || []), on = a.on.filter(gi => !K.has(raw.groups[gi].key));
      if (a.off.length || on.length) AUTO = { off: a.off, on: on.map(gi => raw.groups[gi].key), info: { frame: a.frame, grid: a.grid, rings: a.rings, marks: a.marks, tiles: a.tiles || 0, walls: on.map(gi => raw.groups[gi].layer) } };
    } catch (e) { console.warn('線を整えられませんでした', e); AUTO = null; } }
    if (AUTO || (LO && ((LO.keys || []).length || (LO.segs || []).length || (LO.use || []).length))) { try {
      await step(LO ? '外した線を除いて、区画を探し直しています' : '図面の枠・通り芯を除いて、区画を探しています');
      const E = W.document.getElementById('engineFrame').contentWindow; E.__kxUO = { keys: (LO && LO.keys) || [], segs: (LO && LO.segs) || [], use: ((LO && LO.use) || []).concat(AUTO ? AUTO.on : []), auto: AUTO ? AUTO.off : [] };
      E.eval(`(()=>{const U=window.__kxUO,M=rgM(),q=v=>Math.round(v*1000)/1000,K=new Set(U.keys),k2=(a,b)=>{const x=q(a[0])+','+q(a[1]),y=q(b[0])+','+q(b[1]);return x<y?x+';'+y:y+';'+x};
        const ON=new Set(U.use||[]);RG.groups.forEach(g=>{if(K.has(g.key))g.on=false;else if(ON.has(g.key))g.on=true});const want=new Set(U.segs.map(s=>k2([s[0],s[1]],[s[2],s[3]]))),so=new Set();
        if(want.size)RG.segs.forEach((s,i)=>{if(want.has(k2(KAKU_rerot([s[1]*M,s[2]*M],M),KAKU_rerot([s[3]*M,s[4]*M],M))))so.add(i)});
        (U.auto||[]).forEach(i=>so.add(i));RG.userOff=so;rgCompute()})()`);
      const eng = await W.eval('waitEngine()'); const P = eng.plan && eng.plan(); if (P && P.faces) W.KAKU_preparePlan(P);
    } catch (e) { console.warn('外した線で区画を探し直せませんでした', e); } }
    await step('器具・ドア・開口を調べています');
    const R = G(`(()=>{const P=KAKU_plan,F=KAKU_fix,q=v=>Math.round(v*1000)/1000;
      const plan={segs:P.segs.map(s=>s.map(q)),dsegs:(P.dsegs||[]).map(s=>s.map(q)),gsegs:(P.gsegs||[]).map(s=>s.map(q)),
        faces:P.faces.map(f=>({i:f.i,name:f.name||'',area:f.area,peri:f.peri,ch:f.ch||0,poly:f.poly.map(p=>[q(p[0]),q(p[1])]),...(f.ps&&f.ps.length?{ps:f.ps}:{})})),titles:(P.titles||[]).slice(0,40),unitEst:P.unitEst||null,defCH:+P.defCH||0};
      let fixtures=[],open={};
      if(F&&F.fx){fixtures=F.fx.map(x=>{let o=null;try{o=KF_OUT[x.t]?KF_outPt(x):null}catch(e){}return{t:x.t,b:KF_gbox(x.b).map(q),back:KF_gback(x.back)||'',out:o?o.map(q):null}});
        const O=window.__kxScan(KAKU_plan);
        Object.keys(O).forEach(k=>{open[k]=O[k].filter(r=>!(r.ty==='g'&&r.len<0.6)).map(r=>({ty:r.ty,len:Math.round(r.len*100)/100,a:r.a.map(q),b:r.b.map(q),n:r.n.map(q)}))})}
      return JSON.stringify({plan,fixtures,open,doors:F&&F.doors?F.doors.length:0,doorList:(F&&F.doors||[]).filter(d=>d&&d.c).map(d=>({c:KF_G(d.c).map(q),m:KF_G(d.m||d.c).map(q),r:+d.r||0.8})),fixG:F&&F.g||'',fixGd:F&&F.gd||''})})()`);
    const out = JSON.parse(R);
    if (AUTO) out.autoLines = AUTO.info;
    /* 画面に出す線：読み取りの部品は線が9,000本を超えると「何本かおきに1本」に間引いて渡してくる（壁が途切れて見える・タップできない）。
     * 読み取りに使った線を全部もらって入れ替える。開口（扉の無い開口）の計算は前のKAKUの中で今まで通り間引いた線のまま行うので、数字は変わらない */
    try {
      const E = W.document.getElementById('engineFrame').contentWindow;
      const all = JSON.parse(E.eval(`(()=>{if(!RG||!RG.faces||!RG.faces.length)return'null';const M=rgM(),on=new Set(RG.groups.filter(g=>g.on).map(g=>g.key)),q=v=>Math.round(v*1000)/1000,o=[];
        RG.segs.forEach((s,i)=>{if(!on.has(gkey(s)))return;if(RG.autoHatch&&RG.hatch&&RG.hatch.has(i))return;if(RG.userOff&&RG.userOff.has(i))return;const a=KAKU_rerot([s[1]*M,s[2]*M],M),b=KAKU_rerot([s[3]*M,s[4]*M],M);o.push([q(a[0]),q(a[1]),q(b[0]),q(b[1])])});
        return JSON.stringify(o)})()`));
      if (Array.isArray(all) && all.length > out.plan.segs.length) { out.plan.segsThin = out.plan.segs.length; out.plan.segs = all; }
      /* 線ごとの種類（レイヤー｜色｜線種。「線を外す」で同じ種類の線をまとめて外すのに使う）と、外した線（薄く出す） */
      const GK = JSON.parse(E.eval(`(()=>{const M=rgM(),on=new Set(RG.groups.filter(g=>g.on).map(g=>g.key)),q=v=>Math.round(v*1000)/1000,k=[],ix=new Map(),sg=[],sa=[],off=[],ign=[],U=window.__kxUO&&new Set(window.__kxUO.keys||[]);
        RG.segs.forEach((s,i)=>{const g=gkey(s);if(RG.autoHatch&&RG.hatch&&RG.hatch.has(i))return;const user=(RG.userOff&&RG.userOff.has(i))||(U&&U.has(g));
          if(!ix.has(g)){ix.set(g,k.length);k.push(g)}const a=KAKU_rerot([s[1]*M,s[2]*M],M),b=KAKU_rerot([s[3]*M,s[4]*M],M);
          if(on.has(g)){sa.push(ix.get(g));if(!user)sg.push(ix.get(g))}
          else if(!user){if(ign.length<20000)ign.push([q(a[0]),q(a[1]),q(b[0]),q(b[1]),ix.get(g)]);return}
          if(user&&off.length<20000)off.push([q(a[0]),q(a[1]),q(b[0]),q(b[1])])});return JSON.stringify({k,sg,sa,off,ign})})()`));
      /* 画面に出す線（plan.segs）には、1本だけ外した線と、自動で外した照明・引き出し線なども残っている。その分だけ数が合わず、種類の無い図面になっていた
       * （本物の図面のほとんどで「同じ種類を全部外す」が出ず、1本外した後は、ほかの部屋の読み方まで変わる事があった。2026-12-30） */
      const SG = GK && [GK.sa, GK.sg].find(v => Array.isArray(v) && v.length === out.plan.segs.length), lamps = !!(AUTO && AUTO.off.length);
      /* 照明などを自動で外した図面は、画面の「線を外す」だけに使う（plan.kinds）。読み取りの直しは、この図面では種類と使わなかった線を見ない形で確かめてある
       * （渡すと、ホテルAの居間・トイレと、電気のレイヤーがある平面図の器具の数が悪くなった） */
      if (SG && lamps) out.plan.kinds = { gk: GK.k, sg: SG, ign: GK.ign || [] };
      else if (SG) { out.plan.gk = GK.k; out.plan.sg = SG; }
      if (GK && GK.off && GK.off.length) out.plan.offSegs = GK.off;
      /* 読み取りが使わなかった線（寸法・図枠・家具などと見て外したレイヤーの線）。「線を外す・対象外」で薄く出し、種類ごとに使うに戻せる */
      if (GK && GK.ign && GK.ign.length && out.plan.gk) out.plan.ignSegs = GK.ign;
      /* 線のままの PDF：線ごとの濃さ（plan.pen。plan.segs と同じ順の 0・1・2）と、読み取りに使っていない床の模様（plan.patSegs）。画面の描き方だけに使う */
      if (file.pdfView) { try {
        E.__kxPV = file.pdfView; const M2 = JSON.parse(E.eval(`(()=>{const M=rgM(),q=v=>Math.round(v*1000)/1000,P=window.__kxPV,o={};RG.segs.forEach(s=>{const c=P.pen[String(gkey(s)).split('|')[0]];if(c==null||c===1)return;const a=KAKU_rerot([s[1]*M,s[2]*M],M),b=KAKU_rerot([s[3]*M,s[4]*M],M);o[[q(a[0]),q(a[1]),q(b[0]),q(b[1])].join()]=c});
          return JSON.stringify({o,pat:P.pat.map(s=>{const a=KAKU_rerot([s[0],s[1]],M),b=KAKU_rerot([s[2],s[3]],M);return [q(a[0]),q(a[1]),q(b[0]),q(b[1])]})})})()`)); delete E.__kxPV;
        out.plan.pen = out.plan.segs.map(s => M2.o[s.join()] ?? M2.o[[s[2], s[3], s[0], s[1]].join()] ?? 1).join('');
        if (M2.pat.length) out.plan.patSegs = M2.pat;
        /* 元の図面の絵：読み取りが図の向きを直した時も同じように回す。絵のピクセル (u,v) → 画面 (x,-y) の行列 */
        const IM = file.pdfView.img;
        if (IM) { const T = JSON.parse(E.eval(`JSON.stringify([[0,0],[1,0],[0,1]].map(p=>KAKU_rerot(p,rgM())))`)), e = T[0][0], f = T[0][1], a = T[1][0] - e, b = T[1][1] - f, c = T[2][0] - e, d = T[2][1] - f, S = IM.s;
          out.plan.pdfImg = { src: IM.src, w: IM.w, h: IM.h, m: [a * S, -b * S, -c * S, d * S, c * IM.hm + e, -(d * IM.hm + f)] }; }
        /* 凡例の色の見本と同じ色の所：図の向きを直した時は、位置も同じように直す */
        if (file.pdfView.legend) { E.__kxLG = file.pdfView.legend.map(e => e.marks.map(m => m.q)); const Q = JSON.parse(E.eval('(()=>{const M=rgM(),q=v=>Math.round(v*1000)/1000;return JSON.stringify(window.__kxLG.map(e=>e.map(m=>m.map(p=>KAKU_rerot(p,M).map(q)))))})()')); delete E.__kxLG; out.plan.legend = file.pdfView.legend.map((e, i) => ({ ...e, marks: e.marks.map((m, j) => ({ ...m, q: Q[i][j] })) })); }
      } catch (e2) { console.warn('PDF の線の濃さをもらえませんでした', e2); } }
      try { E.eval('delete window.__kxUO'); } catch (e2) { /* 次の読み込みに持ち越さない */ }
    } catch (e) { console.warn('図面の線を全部もらえませんでした（間引いた線で続けます）', e); }
    /* 図面の文字（新しい読み取り js/reader2 が使う）。読み取りの部品の中身を「読むだけ」で、今の読み取りの結果は変えない。取れなくても読み込みは続ける */
    try {
      const E = W.document.getElementById('engineFrame').contentWindow;
      out.texts = JSON.parse(E.eval(`JSON.stringify((RG.texts||[]).map(t=>{const M=rgM(),p=KAKU_rerot([t.x*M,t.y*M],M);return{t:String(t.t||'').trim(),x:Math.round(p[0]*1000)/1000,y:Math.round(p[1]*1000)/1000}}).filter(t=>t.t).slice(0,4000))`));
    } catch (e) { out.texts = []; }
    /* 図面の長い縦・横の線（1m以上。図枠を探すのに使う）。画面に出す線（plan.segs）は数が多い図面では間引いてあるので、間引く前の線から取る */
    try {
      const E = W.document.getElementById('engineFrame').contentWindow;
      out.longSegs = JSON.parse(E.eval(`(()=>{const M=rgM(),o=[];RG.segs.forEach(s=>{const a=KAKU_rerot([s[1]*M,s[2]*M],M),b=KAKU_rerot([s[3]*M,s[4]*M],M),dx=Math.abs(b[0]-a[0]),dy=Math.abs(b[1]-a[1]);if(Math.max(dx,dy)<1||Math.min(dx,dy)>0.01)return;o.push([a[0],a[1],b[0],b[1]].map(v=>Math.round(v*1000)/1000))});return JSON.stringify(o.slice(0,60000))})()`));
    } catch (e) { out.longSegs = []; }
    /* 器具の形の材料：線のグループのON/OFFに関係なく、図面の線を全部もらう。
     * 器具のレイヤーは区画探しのグループから外れていることがあり（点線名でもない
     * グループは plan.segs にも plan.dsegs にも残らない）、plan の線だけでは器具の
     * 輪郭が無い図面がある（学園Aがそうだった）。ハッチングの線は
     * 形ではないので除く。使うのは js/fixshape.js の特徴取り出しだけで、線そのものは
     * 案件に覚えない（特徴だけを器具に付け足す）。多すぎる図面では無しにして、
     * 呼び出し側は plan の線で代用する */
    try {
      const E = W.document.getElementById('engineFrame').contentWindow;
      const allS = JSON.parse(E.eval(`(()=>{if(!RG||!RG.segs)return'null';const M=rgM(),q=v=>Math.round(v*1000)/1000,o=[];RG.segs.forEach((s,i)=>{if(RG.autoHatch&&RG.hatch&&RG.hatch.has(i))return;const a=KAKU_rerot([s[1]*M,s[2]*M],M),b=KAKU_rerot([s[3]*M,s[4]*M],M);o.push([q(a[0]),q(a[1]),q(b[0]),q(b[1])])});return JSON.stringify(o)})()`));
      if (Array.isArray(allS) && allS.length && allS.length <= 150000) out.allSegs = allS;
    } catch (e) { console.warn('器具の形の材料を取れませんでした', e); }
    /* 電気の拾いの材料：レイヤー名つきの線（電気系レイヤーの物だけ）と、全レイヤーの本数・長さ・外形。
     * 読み取りには使わない（js/eleccount.js が、電気の図だと分かった面の中でだけ数える）。
     * 線そのものは案件に覚えず、数えた結果（drawing.elec）だけを覚える。
     * レイヤー名の正規表現は js/eleccount.js の ELEC_LAYER_RE と同じ物を使うこと */
    out.lyr = null;
    try {
      const E = W.document.getElementById('engineFrame').contentWindow;
      const lyr = JSON.parse(E.eval(`(()=>{if(!RG||!RG.segs)return'null';const M=rgM(),q=v=>Math.round(v*1000)/1000,st={},o=[];const RE=/ELEC|LITE|LIGHT|POWR|POWER|SWITCH|FIXT|ALRM|FIRE|電気|照明|電源|感知|防災|スイッチ|コンセント/i;
        RG.segs.forEach((s,i)=>{if(RG.autoHatch&&RG.hatch&&RG.hatch.has(i))return;const ly=String(s[0]||'');const a=KAKU_rerot([s[1]*M,s[2]*M],M),b=KAKU_rerot([s[3]*M,s[4]*M],M);const t=st[ly]||(st[ly]={n:0,len:0,x0:Infinity,y0:Infinity,x1:-Infinity,y1:-Infinity});t.n++;t.len+=Math.hypot(b[0]-a[0],b[1]-a[1]);t.x0=Math.min(t.x0,a[0],b[0]);t.y0=Math.min(t.y0,a[1],b[1]);t.x1=Math.max(t.x1,a[0],b[0]);t.y1=Math.max(t.y1,a[1],b[1]);
          if(RE.test(ly)&&o.length<60000)o.push([ly,q(a[0]),q(a[1]),q(b[0]),q(b[1])])});
        return JSON.stringify({stats:Object.entries(st).map(([layer,v])=>({layer,n:v.n,len:Math.round(v.len*100)/100,box:[q(v.x0),q(v.y0),q(v.x1),q(v.y1)]})),segs:o})})()`));
      if (lyr) out.lyr = lyr;
    } catch (e) { console.warn('電気の材料を取れませんでした', e); }
    /* 器具の救済の材料：壁のレイヤー（長い直線が長さの6割以上）なのに扉の円弧もあるレイヤーは、壁も器具も同じレイヤーに描く図面の物。
     * 読み取り（KF_build）は壁のレイヤーを丸ごと外すので、そのレイヤーの器具が消えてしまう。ここでは材料（そのレイヤーの図形と
     * レイヤーの役割）だけをもらって、器具の判定はアプリ側（js/fixrescue.js）に任せる。取れなくても読み込みは続ける */
    out.rescue = null;
    try {
      await step('器具の取りこぼしが無いか調べています');
      G(`window.__kxRescue='__pending';window.__kxDoorArcs='__pending';window.__kxForm=null;(async()=>{try{
        const inp=document.getElementById('file'),file=inp&&inp.files&&inp.files[0];
        if(!file){window.__kxRescue='null';window.__kxDoorArcs='null';return}
        const nm=(file.name||'').toLowerCase();let R=null;
        if(/\\.dxf$/.test(nm)){const buf=await file.arrayBuffer();let str;try{str=new TextDecoder('utf-8',{fatal:true}).decode(buf)}catch(e){str=new TextDecoder('shift_jis').decode(buf)}R=KE_parseDXF(str)}
        else{const buf=await file.arrayBuffer();R=await KE_parseJWW(buf,{blocks:true})}
        if(!R||!R.ents||!R.ents.length){window.__kxRescue='null';window.__kxDoorArcs='null';return}
        KE_scaleUnits(R);const fac=1/1000;let rot=0;try{rot=(KAKU_fix&&KAKU_fix.rot)||0}catch(e){}
        if(!rot){try{rot=KF_angle(KAKU_plan)||0}catch(e){}}
        if(rot){const T=p=>{const q=KF_L([p[0]/1000,p[1]/1000],rot);return[q[0]*1000,q[1]*1000]};R.ents.forEach(e=>{['a','b','c','p'].forEach(k=>{if(e[k]&&e[k].length===2)e[k]=T(e[k])});if(e.pts)e.pts=e.pts.map(T);if(e.ell)e.ell=e.ell.map(T)})}
        let roles={};try{const c=KE_classify(R.ents,R.ltab||{});Object.keys(c).forEach(k=>roles[k]=c[k].role)}catch(e){}
        const P=KF_P();let X0=Infinity,Y0=Infinity,X1=-Infinity,Y1=-Infinity;
        P.segs.forEach(s=>{X0=Math.min(X0,s[0],s[2]);X1=Math.max(X1,s[0],s[2]);Y0=Math.min(Y0,s[1],s[3]);Y1=Math.max(Y1,s[1],s[3])});
        X0-=.3;Y0-=.3;X1+=.3;Y1+=.3;
        const L=[],st={},doorLy=new Set(),doorArcs=[];const q3=v=>Math.round(v*1000)/1000;
        R.ents.forEach(e=>{if(e.k==='text'||e.k==='insert'||e.k==='solid')return;let pts=null,cv=0;
          if(e.k==='line')pts=[e.a,e.b];
          else if(e.k==='poly')pts=e.closed&&e.pts.length>2?[...e.pts,e.pts[0]]:e.pts;
          else if(e.k==='arc'){pts=e.pts||[];if(e.r*fac>=.45&&e.r*fac<=1.25&&Math.abs(Math.abs(e.sweep||0)-90)<25&&!KF_SKIP.test(e.ly||''))doorLy.add(e.ly||'')}
          else if(e.k==='circle'&&e.ell)pts=e.ell;
          else if(e.k==='circle'){const cc=e.c,r=e.r*fac;if(!(r>0))return;const nn=r<.05?8:16;pts=Array.from({length:nn+1},(_,k)=>[cc[0]+e.r*Math.cos(k*2*Math.PI/nn),cc[1]+e.r*Math.sin(k*2*Math.PI/nn)])}
          if(!pts||pts.length<2)return;
          const m=pts.map(p=>[p[0]*fac,p[1]*fac]);
          if(e.k==='line'){if(KF_bent(m))cv=1}else if(e.k==='poly'){if(e.bul||KF_bent(m)>=4)cv=1}else cv=1;
          let b=[Infinity,Infinity,-Infinity,-Infinity];m.forEach(p=>{b=[Math.min(b[0],p[0]),Math.min(b[1],p[1]),Math.max(b[2],p[0]),Math.max(b[3],p[1])]});
          if(b[0]<X0||b[2]>X1||b[1]<Y0||b[3]>Y1)return;
          const s=st[e.ly||'']||(st[e.ly||'']={t:0,l:0,n:0});
          for(let k=1;k<m.length;k++){const d=Math.hypot(m[k][0]-m[k-1][0],m[k][1]-m[k-1][1]);s.t+=d;if(d>=1.2&&!cv){s.l+=d;s.n++}}
          /* ドア円弧のペア化（js/doorpair.js）の材料：読み取りのドア検出（半径0.45〜1.25）より
           * 広い範囲の円弧を、中心・半径・端点（m。傾いた図面では元の向きに戻す）で集める。使うのはペア化だけで、救済には影響しない */
          if(e.k==='arc'){const rr=e.r*fac,sww=Math.abs(e.sweep||0);if(rr>=.30&&rr<=1.45&&sww>=65&&sww<=115&&!KF_SKIP.test(e.ly||'')&&e.c&&m.length>=2)doorArcs.push({c:KF_G([e.c[0]*fac,e.c[1]*fac],rot).map(q3),r:q3(rr),a:KF_G(m[0],rot).map(q3),b:KF_G(m[m.length-1],rot).map(q3)})}
          L.push(e)});
        window.__kxDoorArcs=JSON.stringify(doorArcs);
        /* 形で器具を探す部品（js/fixform.js）の材料：字・寸法・電気などのレイヤーを除いた全部の線を、折れ線（m・図面の向き）で渡す */
        window.__kxForm=L.filter(e=>!KF_SKIP.test(e.ly||'')).map(e=>{let p;if(e.k==='line')p=[e.a,e.b];else if(e.k==='poly')p=e.closed&&e.pts.length>2?[...e.pts,e.pts[0]]:e.pts;else if(e.k==='circle'){p=e.ell||null;if(!p){const r=e.r,nn=r*fac<.05?12:32;p=Array.from({length:nn+1},(_,k)=>[e.c[0]+r*Math.cos(k*2*Math.PI/nn),e.c[1]+r*Math.sin(k*2*Math.PI/nn)])}}else p=e.pts||[];return{ly:e.ly||'',dash:!!e.dash,p:p.map(v=>KF_G([v[0]*fac,v[1]*fac],rot))}});
        const FURN=/家具|什器|備品|データ|デスク|FURN|DATA/i;
        const cand=new Set(Object.keys(st).filter(ly=>{const s=st[ly];return s.n>=6&&s.t>0&&s.l/s.t>=.6&&doorLy.has(ly)&&!KF_SKIP.test(ly)&&!FURN.test(ly)}));
        if(!cand.size){window.__kxRescue='null';return}
        const q=v=>v;
        const ents=L.filter(e=>cand.has(e.ly||'')).map(e=>{const o={k:e.k,ly:e.ly||''};
          if(e.k==='line'){o.a=e.a.map(q);o.b=e.b.map(q)}
          else if(e.k==='poly'){o.pts=e.pts.map(p=>p.map(q));o.closed=!!e.closed;if(e.bul)o.bul=true}
          else if(e.k==='arc'){o.pts=(e.pts||[]).map(p=>p.map(q));if(e.c)o.c=e.c.map(q);o.r=e.r;o.sweep=e.sweep}
          else if(e.k==='circle'){if(e.c)o.c=e.c.map(q);o.r=e.r;if(e.ell)o.ell=e.ell.map(p=>p.map(q))}
          return o});
        window.__kxRescue=JSON.stringify({ents,roles,rot});
      }catch(e){window.__kxRescue='null';window.__kxDoorArcs='null'}})()`);
      const rj = await wait(() => { const v = G('window.__kxRescue'); return (typeof v === 'string' && v !== '__pending') ? v : null; }, 90000);
      if (rj && rj !== 'null') { try { out.rescue = JSON.parse(rj); } catch (e) { out.rescue = null; } }
      const fm = G('window.__kxForm'); if (Array.isArray(fm)) out.form = fm;   // 案件には覚えない（読み込みの間だけ使う）
    } catch (e) { console.warn('器具の救済の材料を取れませんでした', e); out.rescue = null; }
    /* ドア円弧のペア化（親子ドア・両開き）：救済の材料取りのついでに集めた円弧からペアを作り、
     * openScan のドアランをペア全幅に広げる（js/doorpair.js）。小さい扉（375〜400mm）は
     * 読み取りのドア検出の半径下限（0.45m）未満で doorList に入らず、親子ドアが片開きとして
     * 引かれていたのを直す。材料が取れない・ペアが無ければ従来通り（out.open は不変） */
    out.doorPairs = [];
    try {
      const aj = G('window.__kxDoorArcs');
      const arcs = (typeof aj === 'string' && aj !== '__pending' && aj !== 'null') ? JSON.parse(aj) : null;
      if (arcs && arcs.length) {
        const pairs = pairDoorArcs(arcs);
        if (pairs.length) {
          out.doorPairs = pairs.map(p => ({ kind: p.kind, w: p.w, big: { c: p.big.c, r: p.big.r }, small: { c: p.small.c, r: p.small.r }, mid: p.mid }));
          out.open = widenDoorRuns(out.open, out.doorPairs).open;
        }
      }
    } catch (e) { console.warn('ドアのペア化に失敗', e); }
    /* 新しい読み取り・段階3：線のまとまりの「使う・使わない」を選び直して、同じ区画探しをもう一度回す。
     * opt.regroup(out, raw) が「使わないにするまとまりの番号」を返した時だけ回す。回した後は元の選び方に戻して探し直すので、今の読み取りの結果は変わらない。
     * 開口（ドア・扉の無い開口）は、前のKAKUの調べ方に、探し直した区画を一時的に渡して出す */
    if (opt.regroup) {
      await step('新しい読み取り（試し）の区画を探しています');
      try {
        const E = W.document.getElementById('engineFrame').contentWindow;
        const raw = JSON.parse(E.eval(`(()=>{const M=rgM(),ix=new Map(RG.groups.map((g,i)=>[g.key,i])),q=v=>Math.round(v*1000)/1000;
          return JSON.stringify({groups:RG.groups.map(g=>({layer:g.layer,on:!!g.on})),segs:RG.segs.map(s=>{const a=KAKU_rerot([s[1]*M,s[2]*M],M),b=KAKU_rerot([s[3]*M,s[4]*M],M),i=ix.get(gkey(s));return [q(a[0]),q(a[1]),q(b[0]),q(b[1]),i==null?-1:i]})})})()`));
        const rg = opt.regroup(out, raw) || [];
        /* 返す物：外すまとまりの番号の配列、または { groups：外すまとまり, segs：外す線の番号（家具と見た線・js/lineroles.js） } */
        const useK = new Set((opt.lineOff && opt.lineOff.use) || []), keyOf = JSON.parse(E.eval('JSON.stringify(RG.groups.map(g=>g.key))'));
        const off = (Array.isArray(rg) ? rg : (rg.groups || [])).filter(i => raw.groups[i] && raw.groups[i].on && !useK.has(keyOf[i]));   // 人が「使う」に戻した種類は外さない
        E.__kxFurn = Array.isArray(rg) ? [] : (rg.segs || []);
        /* 壁らしくない1本線（机・椅子・テーブル・器具など）も外す（rgSingleLines。2本線の壁の図面だけ）。外した本数は out.single に */
        E.__kxOff = off;
        /* 終わったら元の区画に戻す。前はもう一度区画を探し直していた（同じ線・同じ選び方なので結果は同じ）が、時間が掛かるので、
         * 区画を探す前の結果（rgCompute が書き換える RG の値）を取っておいて、そのまま戻す（kaku_generation・2026-12-01） */
        const compute = () => E.eval(`(()=>{const keep=RG.groups.map(g=>g.on),snap={grid:RG.grid,faces:RG.faces,msg:RG.msg,vlines:RG.vlines,used:RG.used,nHatch:RG.nHatch,nDoor:RG.nDoor,ext:RG.ext,total:RG.total};let n=0;try{window.__kxOff.forEach(i=>{RG.groups[i].on=false});
          const so=(typeof rgSingleLines==='function')?rgSingleLines():new Set();n=so.size;
          (window.__kxFurn||[]).forEach(i=>so.add(i));n=so.size;
          if(!window.__kxOff.length&&!n){window.__kxP2=null;return 0}
          if(RG.userOff)RG.userOff.forEach(i=>so.add(i));RG.segOff=so;rgCompute();window.__kxP2=KakuEngine.plan();const on=new Set(RG.groups.filter(g=>g.on).map(g=>g.key)),us=[];RG.segs.forEach((s,i)=>{if(!so.has(i)&&on.has(gkey(s))&&!(RG.autoHatch&&RG.hatch&&RG.hatch.has(i)))us.push(i)});window.__kxUse=us}finally{delete RG.segOff;RG.groups.forEach((g,i)=>{g.on=keep[i]});if(n||window.__kxOff.length)Object.assign(RG,snap)}return n})()`);
        const n1 = compute();
        out.single = +n1 || 0;
        if (off.length || out.single) {
          const P2 = E.__kxP2; E.__kxP2 = null;
          /* 大きい部屋が、壁の中の切れ端をつないで、別の部屋（便所・収納など）をのみ込んだ区画を作り直す（js/swallow.js・担当表42番） */
          if (P2 && P2.faces && P2.faces.length) { try { const use = (E.__kxUse || []).map(i => raw.segs[i]); out.wallSegs = use; const U = uncoverRooms({ faces: P2.faces, segs: use }); if (U.done.length) { P2.faces = U.faces; out.swallow = U.done; } } catch (e) { console.warn('ほかの部屋をのみ込んだ区画を直せませんでした', e); } }
          E.__kxUse = null;
          if (P2 && P2.faces && P2.faces.length) {
            W.__kxP2 = P2;
            const R2 = JSON.parse(G(`(()=>{const P=window.__kxP2,q=v=>Math.round(v*1000)/1000,open={},O=window.__kxScan(P);
              Object.keys(O).forEach(k=>{open[k]=O[k].filter(r=>!(r.ty==='g'&&r.len<0.6)).map(r=>({ty:r.ty,len:Math.round(r.len*100)/100,a:r.a.map(q),b:r.b.map(q),n:r.n.map(q)}))});
              return JSON.stringify({open,faces:P.faces.map(f=>({i:f.i,name:f.name||'',area:f.area,peri:f.peri,ch:f.ch||0,poly:f.poly.map(p=>[q(p[0]),q(p[1])])}))})})()`));
            W.__kxP2 = null;
            out.v2 = { faces: R2.faces, open: (out.doorPairs && out.doorPairs.length) ? widenDoorRuns(R2.open, out.doorPairs).open : R2.open, off };
          }
        }
        /* mergeSplitFaces・fillGaps と切替用の v2 はそのままにする。
         * 水回りで外す線が増える時だけ、同じ退避・復元処理で確認専用の輪郭を取る。 */
        if (rg.review?.length) {
          const original = E.__kxFurn, excluded = new Set(original);
          const extra = rg.review.filter(i => !excluded.has(i) && !useK.has(keyOf[raw.segs[i][4]]));
          if (extra.length) {
            out.reviewFaces = [];
            try {
              E.__kxFurn = [...excluded, ...extra];
              compute();
              out.reviewFaces = (E.__kxP2?.faces || []).map(f => ({ area: f.area, poly: f.poly }));
            } finally { E.__kxP2 = null; E.__kxFurn = original; }
          }
        }
        /* 家具のかたまりだけを外した別の読み。rgSingleLines や RG.segOff による
         * 小区画の吸収を混ぜない。元の手修正と通常の計算結果は必ず復元する。 */
        const keep = new Set();
        keyOf.forEach((key, i) => { if (useK.has(key)) keep.add(i); });
        const ignored = E.eval('new Set(RG.userOff || [])');
        const ids = furnitureComponents(raw, keep, ignored);
        if (ids.length) {
          E.__kxComponents = ids;
          try {
            out.furnitureFaces = E.eval(`(() => {
              const saved = RG;
              try {
                RG = { ...saved, userOff: new Set(saved.userOff || []) };
                for (const i of window.__kxComponents) RG.userOff.add(i);
                rgCompute();
                const plan = KakuEngine.plan();
                return (plan?.faces || []).map(f => ({ area: f.area, poly: f.poly }));
              } finally { RG = saved; }
            })()`);
          } finally { delete E.__kxComponents; }
        }
      } catch (e) { console.warn('区画の探し直しに失敗', e); }
    }
    /* DXF の文字つなぎ：言葉を1文字ずつ描く DXF では、読み取りの文字がバラバラのまま渡ってくる
     * （部屋名が判定の材料にならない）。ここでだけ単語に戻し、元の並びは rawTexts に残す。
     * JWW の文字は最初から言葉になっているので触らない。つなぎ方は js/textstitch.js（自前実装） */
    if (/\.dxf$/i.test(file.name || '') && out.texts && out.texts.length) {
      try {
        const st = stitchTexts(out.texts);
        if (st.parts) { out.rawTexts = out.texts; out.texts = st.texts; out.stitch = { joined: st.joined, parts: st.parts }; }
      } catch (e) { console.warn('文字のつなぎに失敗', e); }
    }
    /* 英語と日本語で二重に書いた部屋の名前は、日本語の方だけを名前に使う（js/reader2/text.js の dropTwins・2026-12-28） */
    if (out.texts && out.texts.length) { try { const D = dropTwins(out.texts); if (D.pairs.length) { out.texts = D.texts; for (const P of [out.plan, out.v2]) { if (!P || !P.faces) continue; const N = twinNames(P.faces, D.pairs); P.faces = P.faces.map(f => (f && f.i in N ? { ...f, name: N[f.i] } : f)); } } } catch (e) { console.warn('二重の名前をそろえられませんでした', e); } }
    return out;
  } finally {
    /* 作業用の案件と、その図面の保存を消す（前のKAKUの案件一覧に残さない） */
    try {
      if (tmpId != null && !before.includes(tmpId)) {
        W.__kxTmp = tmpId;
        G(`data=data.filter(p=>p.id!==window.__kxTmp);if(!data.length)data=[blank()];current=null;save();
          localStorage.removeItem('kaku-plan-'+window.__kxTmp);localStorage.removeItem('kaku-fix-'+window.__kxTmp)`);
      }
    } catch (e) { console.warn('作業用の案件を消せませんでした', e); }
  }
}

/* 前のKAKUに渡す時の種類：前のKAKUに無い種類（ステンレス流し）は、形が同じ洗面カウンターとして渡す */
export const oldType = t => t === 'trough' ? 'counter' : t;
export const FIX_NAMES = { toilet: '便器', urinal: '小便器', counter: '洗面台', sink: '手洗器・流し', slop: 'SK（掃除流し）', trough: 'ステンレス流し（長い手洗い）', bath: '浴槽', kitchen: 'キッチン', unknown: '判定保留', other: '器具ではない' };
/* 器具の種類ごとの、明細に入れる品目の初め（本体・取付手間）。画面で変えられる */
export const FIX_ITEMS = {
  toilet: ['s-b-wc1', 's-l-wc-on'], urinal: ['s-b-ur', 's-l-ur-on'], counter: ['s-b-wb600', 's-l-wb-on'], sink: ['s-b-hw', 's-l-hw-on'],
  slop: ['s-b-sk', 's-l-sk-on'], trough: ['s-b-sst', 's-l-sst-on'], bath: ['fx-ub', 's-l-ub-on'], kitchen: ['fx-kitchen', 's-l-ki-on']
};
export const FIX_WORDS = { toilet: ['便器', 'トイレ'], urinal: ['小便器'], counter: ['洗面'], sink: ['手洗', '流し'], slop: ['SK', '掃除流し'], trough: ['ステンレス流し'], bath: ['ユニットバス', '浴'], kitchen: ['キッチン'] };

/* 部屋（区画の組み合わせ）の、壁から引く開口。前のKAKUと同じ決め方：
 * 部屋の中の境目（となりの区画も同じ部屋）は数えない。ドアは幅×高さ（2.0m、天井が低い時は天井高−5cm）、扉の無い開口は幅×天井高 */
/* 扉の無い開口（ty 'g'）は 0.6m 以上だけを開口とする（kaku_generation・2026-11-24。前のKAKUの開口探しは 30cm から拾うので、
 * 机・椅子の間・ドアの枠の横の壁の中・窓まわりのすき間まで開口になって、壁の㎡が少なく出ていた。読み込む時の open にも同じ決まり） */
/* edge：渡すと、部屋のふちに無い開口（床の中に入った物）を外す */
export function roomOpenRuns(faceIds, plan, open, edge = null) {
  const pip = (x, y, poly) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
  const out = [];
  faceIds.forEach(i => (open[i] || []).forEach(run => {
    if (run.ty === 'g' && run.len < 0.6) return;   /* 0.6m 未満の扉の無い開口は人が通れない＝机・椅子の間・壁の中・窓まわりのすき間（前に読み込んだ図面の分もここで外す） */
    const mx = (run.a[0] + run.b[0]) / 2, my = (run.a[1] + run.b[1]) / 2;
    const inner = [0.1, 0.2, 0.35].some(o => { const x = mx + run.n[0] * o, y = my + run.n[1] * o; return faceIds.some(j => { if (j === i) return false; const f = plan.faces.find(z => z.i === j); return f && pip(x, y, f.poly); }); });
    if (!inner && (!edge || edge(run))) out.push({ ty: run.ty, len: run.len });
  }));
  return out;
}

/* 照明の自動配置：前のKAKUの並べ方（壁から60cm＋均等割り、細い所は器具の先との真ん中に一列、列そろえ、欠き込み・斜めの壁の手直し）を
 * そのまま使う。前のKAKUで何度も確かめてきた並び方を、作り直してずらさないため。
 * faces: [{i, poly}]、fixtures: 図面の器具（細い通路の真ん中を決めるのに使う）
 * pitchOf(face, pitch): 照度が足りない時に間隔を詰めるかどうかを決める（need を返す）。戻り値は面ごとの点 */
export async function oldFaceLights(faces, fixtures, { base = 2, need = () => 0 } = {}) {
  const W = await getReader();
  W.__kxFx = (fixtures || []).filter(x => x && x.b).map(x => ({ t: oldType(x.t), b: x.b.slice() }));
  const keep = W.eval('KAKU_fix');
  W.eval('KAKU_fix={fx:window.__kxFx}');
  try {
    return faces.map(f => {
      const area = Math.abs(f.poly.reduce((s, a, k) => { const b = f.poly[(k + 1) % f.poly.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0)) / 2;
      const F = { i: f.i, poly: f.poly, area };
      const n0 = need(f);
      let pp = base, pts = W.KF_faceLights(F, pp) || [];
      while (pts.length < n0 && pp > 0.9 + 1e-6) { pp = Math.max(0.9, pp * 0.92); pts = W.KF_faceLights(F, pp) || []; }
      return { i: f.i, pitch: pp, need: n0, pts: pts.map(q => [Math.round(q[0] * 1000) / 1000, Math.round(q[1] * 1000) / 1000]) };
    });
  } finally { W.__kxTmpFix = keep; W.eval('KAKU_fix=window.__kxTmpFix'); }
}

/* 読み取りの後に足した区画（補足区画を区画にした物など）の開口を、前のKAKUの開口探し（KX_openScan）で出す。
 * 読み取りの部品に残っている今の図面（KAKU_plan・KAKU_fix）の区画だけを一時的に入れ替えて調べる。読めない時は {} */
export async function scanFaceOpenings(faces, doorPairs = []) {
  if (!faces || !faces.length) return {};
  try {
    const W = await getReader();
    W.__kxSF = faces.map(f => ({ i: f.i, name: f.name || '', area: f.area, peri: f.peri, ch: f.ch || 0, poly: f.poly }));
    const R = W.eval(`(()=>{const keep=KAKU_plan;if(!keep||!KAKU_fix)return '{}';const q=v=>Math.round(v*1000)/1000,open={};let O={};
      try{O=window.__kxScan({...keep,faces:window.__kxSF})}finally{window.__kxSF=null}
      Object.keys(O).forEach(k=>{open[k]=O[k].filter(r=>!(r.ty==='g'&&r.len<0.6)).map(r=>({ty:r.ty,len:Math.round(r.len*100)/100,a:r.a.map(q),b:r.b.map(q),n:r.n.map(q)}))});
      return JSON.stringify(open)})()`);
    const O = JSON.parse(R || '{}');
    return doorPairs && doorPairs.length ? widenDoorRuns(O, doorPairs).open : O;   // 親子ドア・両開きは全幅で（読み取りと同じ）
  } catch (e) { console.warn('足した区画の開口を調べられませんでした', e); return {}; }
}
