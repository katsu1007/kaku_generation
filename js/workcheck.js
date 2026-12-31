/* 入れ忘れのチェック（画面に触らない計算だけ。tests/workcheck.test.mjs でテスト）。
 * calc.js の check() は「計算が合っているか」を見る。こちらは「工事の入れ忘れ・確かめ忘れ」を見る。
 * 金額は変えない。出すのは「確かめてください」の一覧だけ。
 * 戻り値：[{ key, level: 'warn'|'tip', msg, step, roomId?, lineId? }]
 *   warn＝入れ忘れの可能性が高い ／ tip＝工事の内容によっては要らない（画面で「この案件では要らない」にできる）
 *   key は project.checksOff[key] で消した物を覚えるための名前 */
import { DEFAULTS, isRoomBased, lineQty, hasCode } from './calc.js';
import { fixturesInUse } from './sheets.js';
import { legendCount } from './legend.js';
import { roomFixtureGaps } from './roomcheck.js';
import { doubledRooms } from './reread.js';
import { countKey } from './fixextra.js';

const FIX = {
  toilet: ['便器', ['便器', 'トイレ']], urinal: ['小便器', ['小便器']], counter: ['洗面台', ['洗面']], sink: ['手洗器・流し', ['手洗', '流し']],
  slop: ['SK（掃除流し）', ['SK', '掃除流し']], trough: ['ステンレス流し', ['ステンレス流し']], bath: ['浴槽', ['ユニットバス', '浴']], tub: ['造り付けの浴槽', ['造り付けの浴槽']], kitchen: ['キッチン', ['キッチン']]
};
const num = v => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
const has = (lines, re) => lines.some(l => re.test(`${l.name || ''} ${l.spec || ''}`));

/* counted：図面の器具を、見積もりに数える時の種類で並べた物（js/project.js の countedFixtures）。種類の直し（机・椅子を外すなど）を通した数で見るために渡す。
 * 渡さない時は、保存してある種類で数える */
export function workChecks(project, opt = DEFAULTS, counted = null) {
  const o = { ...DEFAULTS, ...opt };
  const p = project, rooms = p.rooms || [], lines = p.lines || [], d = p.drawing || {};
  const out = [];
  const add = (key, level, msg, ref = {}) => out.push({ key, level, msg, ...ref });
  const names = (list, n = 3) => list.slice(0, n).map(r => `「${r.name || '名前なし'}」`).join('') + (list.length > n ? ` ほか${list.length - n}部屋` : '');

  /* ① 現場 */
  if (!String(p.customer || '').trim()) add('customer', 'warn', 'お客様の名前が入っていません。見積書の宛名になります。', { step: 1 });
  if (!String(p.name || '').trim()) add('pname', 'warn', '案件の名前（工事名）が入っていません。', { step: 1 });

  /* ② 部屋：天井高を入れていない部屋は標準の高さで壁を計算している */
  const usesH = lines.some(l => isRoomBased(l) && l.basis.measure === 'wall');
  const noH = rooms.filter(r => !(num(r.h) > 0));
  if (noH.length && usesH) add('ceilH', 'warn', `${names(noH)}は天井高が入っていません。標準の ${o.ceilH}m で壁の面積を計算しています。現場の高さを確かめてください。`, { step: 2, roomId: noH[0].id });
  else if (noH.length) add('ceilH', 'tip', `${names(noH)}は天井高が入っていません（標準の ${o.ceilH}m として扱います）。`, { step: 2, roomId: noH[0].id });

  /* 部屋から数える行があるのに、どの行にも入っていない部屋 */
  const based = lines.filter(isRoomBased);
  if (based.length && !based.some(l => l.basis.rooms === 'all' || !Array.isArray(l.basis.rooms))) {
    const used = new Set(based.flatMap(l => l.basis.rooms));
    const un = rooms.filter(r => !used.has(r.id));
    if (un.length) add('roomUnused', 'warn', `${names(un)}は、どの工事の行にも入っていません。工事をしない部屋なら、このままで構いません。`, { step: 2, roomId: un[0].id });
  }
  /* 床・壁・天井の仕上げの行があるのに、その行に入っていない部屋（ほかの部屋は仕上げを決めたのに、決め忘れた部屋） */
  {
    const miss = [];
    [['floor', '床'], ['wall', '壁'], ['ceil', '天井']].forEach(([c, label]) => {
      const fin = lines.filter(l => l.cat === c && isRoomBased(l));
      if (!fin.length || fin.some(l => l.basis.rooms === 'all' || !Array.isArray(l.basis.rooms))) return;
      const used = new Set(fin.flatMap(l => l.basis.rooms));
      rooms.filter(r => !used.has(r.id)).forEach(r => { let m = miss.find(x => x.r === r); if (!m) miss.push(m = { r, parts: [] }); m.parts.push(label); });
    });
    /* どの行にも入っていない部屋は、上の「どの工事の行にも入っていません」で知らせるので、ここでは一部だけ抜けている部屋 */
    const part = miss.filter(m => based.some(l => Array.isArray(l.basis.rooms) && l.basis.rooms.includes(m.r.id)));
    if (part.length) add('finMiss', 'tip', `仕上げの行に入っていない部屋があります：${part.slice(0, 4).map(m => `「${m.r.name || '名前なし'}」（${m.parts.join('・')}）`).join('')}${part.length > 4 ? ` ほか${part.length - 4}部屋` : ''}。仕上げを変えない部屋なら、このままで構いません。`, { step: 2, roomId: part[0].r.id });
  }
  /* 前の図面の部屋と、今の図面の部屋が2重になっている（図面を読み直して、部屋を作り直した時） */
  { const W = doubledRooms(rooms), n = lines.filter(l => l.oldPlan).length;
    if (W.length) add('oldPlan', 'warn', `前の図面から作った${names(W)}と、名前も広さも同じ部屋が、今の図面にもあります。同じ部屋なら2重に数えているので、前の部屋を消してください。${n ? `前の図面で入れた行も ${n} 行残っています。` : ''}`, { step: 2, roomId: W[0].id }); }
  /* 図面：名前の付いた区画が部屋になっていない */
  if (d.plan && Array.isArray(d.plan.faces)) {
    const own = new Set(rooms.flatMap(r => (r.src === 'plan' && r.faces) || []));
    const rest = d.plan.faces.filter(f => f.name && !own.has(f.i));
    if (rooms.length && rest.length) add('faceRest', 'tip', `図面に名前のある区画が ${rest.length} 個、まだ部屋になっていません（${rest.slice(0, 3).map(f => f.name).join('・')}${rest.length > 3 ? ' など' : ''}）。`, { step: 2 });
  }

  /* 凡例の色の所（「ここに下地を入れる」など）が見積もりに入っていない（js/legend.js。同じ材料の行を手で入れてある時は言わない） */
  (d.plan && Array.isArray(d.plan.legend) ? d.plan.legend : []).forEach(e => {
    if (((d.legendUse || {})[e.id] || {}).on || (e.item && lines.some(l => `${l.name || ''} ${l.spec || ''}`.includes(e.item.word)))) return;
    const t = (e.notes || []).join(' ');
    add('legend:' + e.id, e.item ? 'warn' : 'tip', `図面の凡例に「${t.length > 44 ? t.slice(0, 44) + '…' : t}」とあり、同じ色の所が ${legendCount(e)} か所ありますが、見積もりに入っていません。図面の下の「図面で見る」で確かめられます。`, { step: 2 });
  });

  /* 図面の器具 */
  const cnt = {};
  /* 使わない図・表・表題欄の中の器具は数えない（off）。確認の流れ（js/review.js）で却下した器具は数えない・採用で決めた種類で数える */
  const FX = counted && counted.length === (d.fixtures || []).length ? counted : (() => { const use = fixturesInUse(d), RV = (d.review && d.review.fx) || {};
    return (d.fixtures || []).map((x, k) => { const rec = RV[k]; return !x || (rec && rec.d === 'reject') ? null : { t: (rec && rec.d === 'adopt' && rec.t) || x.t, b: x.b, off: !use[k], built: x.built }; }); })();
  FX.forEach(x => { if (x && !x.off) { const t = countKey(x); cnt[t] = (cnt[t] || 0) + 1; } });
  if (cnt.unknown) add('fxUnknown', 'warn', `図面に「判定保留」の器具が ${cnt.unknown} 個あります。図面で種類を決めてください。`, { step: 2 });
  Object.keys(FIX).forEach(t => {
    const [label, words] = FIX[t];
    if (!cnt[t]) {     // 前に図面から入れた行が、今の図面に無い器具のまま残っている（図面を読み直した・種類を直した時）。器具を読んでいない図面では言わない
      const old = d.fixtures ? lines.filter(l => l.fromFix === t) : [];
      if (old.length) add('fxOld:' + t, 'warn', `今の図面に${label}はありませんが、前に図面から入れた行が ${old.length} 行残っています（${old[0].name}）。要らなければ行を消してください。`, { step: 3, lineId: old[0].id });
      return;
    }
    const mine = lines.filter(l => l.fromFix === t || !l.oldPlan && words.some(w => (l.name || '').includes(w)) && !(t === 'toilet' && (l.name || '').includes('小便器')) && !(t === 'bath' && (l.fromFix === 'tub' || (l.name || '').includes('造り付けの浴槽'))));
    if (!mine.length) { add('fx:' + t, 'warn', `図面に${label}が ${cnt[t]} 個ありますが、見積もりに${label}の行がありません。「器具を明細に入れる」で入れられます。`, { step: 2 }); return; }
    const tagged = lines.filter(l => l.fromFix === t && l.kind !== 'labor');
    if (tagged.length) {
      tagged.push(...lines.filter(l => l.fixOf === t && l.kind !== 'labor' && words.some(w => (l.name || '').includes(w))));      // 行をコピーして品目を分けた分
      const q = tagged.reduce((s, l) => s + lineQty(l, rooms, o, lines), 0);
      if (q !== cnt[t]) add('fxN:' + t, 'warn', `${label}は図面で ${cnt[t]} 個ですが、見積もりの本体は ${q} 個です。`, { step: 3, lineId: tagged[0].id });
    }
  });
  if (cnt.toilet || cnt.urinal || cnt.counter || cnt.sink || cnt.slop || cnt.trough || cnt.bath || cnt.tub || cnt.kitchen) {
    if (lines.some(l => l.fromFix) && !lines.some(l => l.pipe || /^(pipe|spipe)$/.test(l.cat || ''))) add('fxPipe', 'tip', '設備の器具が入っていますが、給排水の配管の行がありません。配管もやり替える工事なら入れてください。', { step: 3 });
  }

  /* 部屋の名前と器具の食い違い：「男子トイレ」なのに便器が1つも数に入っていない、など（js/roomcheck.js）。同じ器具の行を手で入れてある案件では言わない */
  if (d.plan && Array.isArray(d.plan.faces) && Array.isArray(d.fixtures)) {
    const byHand = { toilet: /便器/, bath: /浴槽|ユニットバス/, basin: /洗面|手洗/, kitchen: /キッチン|流し台/ };
    const hand = kind => lines.some(l => !l.fromFix && !l.oldPlan && num(lineQty(l, rooms, o, lines)) > 0 && !/^demo/.test(l.cat || '') && !/解体|撤去|処分/.test(l.name || '') && byHand[kind].test(l.name || ''));
    /* 同じ器具の部屋は1行にまとめる。「要らない」にした後で別の部屋も無くなった時は、また出す（部屋の id を key に入れる） */
    const G = new Map(); roomFixtureGaps({ rooms: rooms.filter(r => r.src === 'plan'), faces: d.plan.faces, fixtures: FX.filter(Boolean), zones: d.zones || [] }).filter(g => !hand(g.kind)).forEach(g => { const k = g.kind + (g.off ? ':off' : ''); if (!G.has(k)) G.set(k, []); G.get(k).push(g); });
    G.forEach((L, k) => { const R = L.map(g => g.room), c = {}; R.forEach(r => { c[r.name] = (c[r.name] || 0) + 1; }); const N = Object.keys(c), who = N.slice(0, 4).map(n => `「${n}」${c[n] > 1 ? `（${c[n]}部屋）` : ''}`).join('') + (N.length > 4 ? ` ほか${N.slice(4).reduce((s, n) => s + c[n], 0)}部屋` : '');
      add(`roomFx:${k}:${R.map(r => r.id).sort().join(',')}`, 'tip', L[0].off ? `${who}の${L[0].label}は、使わない図などの中にあるので、数に入っていません。工事をする部屋なら、使う図の選び方を確かめてください。`
        : `${who}に、${L[0].label}が1つも数に入っていません。図面に描いていないか、読み取れていないかもしれません。図面か現場で、数を確かめてください。`, { step: 2, roomId: R[0].id }); });
  }

  /* 照明・コンセント */
  const L = d.lights || [], O = d.outlets || [];
  if ((L.length || O.length) && !(d.panels || (d.panel ? [{ id: 'P1', x: d.panel[0], y: d.panel[1] }] : [])).length && !has(lines, /分電盤|ブレーカー/)) add('panel', 'tip', `図面に照明 ${L.length} 台・コンセント ${O.length} 個を置いていますが、分電盤・ブレーカーの行がありません。回路を足す工事なら入れてください。`, { step: 2 });
  const noUse = rooms.filter(r => L.some(x => x.room === r.id) && !r.lightUse);
  if (noUse.length) add('lightUse', 'tip', `${names(noUse)}は照明を置いていますが、部屋の用途を選んでいません。用途を選ぶと明るさ（lx）の目安が出ます。`, { step: 2, roomId: noUse[0].id });

  /* ③ 工事 */
  if (lines.length) {
    const demo = lines.filter(l => /^demo/.test(l.cat || '') || /解体|撤去|はつり/.test(l.name || ''));
    if (demo.length && !has(lines, /処分|産廃|廃材|ガラ/)) add('waste', 'warn', `解体・撤去の行が ${demo.length} 行ありますが、廃材の処分の行がありません。`, { step: 3 });
    const fin = lines.filter(l => /^(floor|wall|ceil|paint|board)$/.test(l.cat || ''));
    if (fin.length && !has(lines, /養生/)) add('yojo', 'tip', '仕上げの工事がありますが、養生の行がありません。', { step: 3 });
    if (lines.some(l => l.kind === 'mat') && !lines.some(l => l.kind === 'labor' || l.kind === 'sub')) add('noLabor', 'warn', '材料の行だけで、手間（工事費）の行が1つもありません。', { step: 3 });
    /* 仕上げの材料があるのに、同じ所（床・壁・天井）の手間の行が無い */
    [['floor', '床仕上げ', /床|フロア|シート|カーペット|タイル/], ['wall', '壁仕上げ', /壁|クロス/], ['ceil', '天井仕上げ', /天井|クロス/]].forEach(([c, label, re]) => {
      if (!lines.some(l => l.cat === c && l.kind === 'mat')) return;
      const work = lines.some(l => l.kind !== 'mat' && !/^demo/.test(l.cat || '') && !/解体|撤去/.test(l.name || '') && (l.cat === c || (l.basis && l.basis.measure === c) || re.test(l.name || '')));
      if (!work) add('lab:' + c, 'tip', `${label}の材料がありますが、張る手間の行が見当たりません。材工の単価なら、このままで構いません。`, { step: 3 });
    });
    /* 組み合わせ：部屋から数える解体の行に入っている部屋が、同じ所（床・壁・天井）の仕上げの行に入っていない。
     * 図面で入れた壁の解体（間仕切りを撤去する・fromDemo）は部屋から数えないので見ない */
    const roomSet = l => (l.basis.rooms === 'all' || !Array.isArray(l.basis.rooms)) ? null : new Set(l.basis.rooms);
    const covered = (list, r) => list.some(l => { const s = roomSet(l); return !s || s.has(r.id); });
    {
      const miss = [];
      [['demoF', 'floor', '床'], ['demoW', 'wall', '壁'], ['demoC', 'ceil', '天井']].forEach(([dc, fc, label]) => {
        const dl = lines.filter(l => l.cat === dc && isRoomBased(l) && !l.fromDemo && (l.layer || 1) === 1);
        if (!dl.length) return;
        const fl = lines.filter(l => isRoomBased(l) && (l.cat === fc || (fc !== 'floor' && l.cat === 'paint' && l.basis.measure === fc)));
        rooms.filter(r => covered(dl, r) && !covered(fl, r)).forEach(r => { let m = miss.find(x => x.r === r); if (!m) miss.push(m = { r, parts: [] }); m.parts.push(label); });
      });
      if (miss.length) add('demoNoFin', 'tip', `解体するのに、同じ所の仕上げの行に入っていない部屋があります：${miss.slice(0, 4).map(m => `「${m.r.name || '名前なし'}」（${m.parts.join('・')}）`).join('')}${miss.length > 4 ? ` ほか${miss.length - 4}部屋` : ''}。解体だけで終わる工事なら、このままで構いません。`, { step: 3, roomId: miss[0].r.id });
    }
    /* 組み合わせ：ボード・下地ごと解体する部屋が、新しいボード（下地）の行に入っていない（クロスだけ張り替える時はボードは要らないので、ボードごと解体した時だけ見る） */
    [['wall', /^demoW$/, '壁'], ['ceil', /^demoC$/, '天井']].forEach(([ms, dre, label]) => {
      const dl = lines.filter(l => dre.test(l.cat || '') && isRoomBased(l) && !l.fromDemo && /ボード|下地|軽鉄/.test(`${l.name || ''} ${l.spec || ''}`));
      if (!dl.length) return;
      const isNew = l => (l.cat === 'board' || l.cat === 'lgs' || /ボード|下地/.test(l.name || '')) && !/^demo/.test(l.cat || '') && !/解体|撤去/.test(l.name || '');
      /* ボード・軽鉄を数量で入れた行（部屋に結び付いていない）がある時は、どの部屋の分か分からないので出さない */
      if (lines.some(l => isNew(l) && !isRoomBased(l))) return;
      const bl = lines.filter(l => isNew(l) && isRoomBased(l) && l.basis.measure === ms);
      const un = rooms.filter(r => covered(dl, r) && !covered(bl, r));
      if (un.length) add('boardMiss:' + ms, 'warn', `${names(un)}は${label}をボード・下地ごと解体しますが、新しい${label}のボード（下地）の行に入っていません。`, { step: 3, roomId: un[0].id });
    });
    /* 品番・色：1行でも入れている案件だけ、入れていない仕上げ材を知らせる（品番を使わない案件では出さない） */
    const coded = lines.filter(hasCode), noCode = coded.filter(l => !String(l.code || '').trim());
    if (noCode.length && noCode.length < coded.length) add('noCode', 'tip', `仕上げ材 ${noCode.length} 行に品番・色が入っていません（「${noCode[0].name || '名前のない行'}」${noCode.length > 1 ? ' など' : ''}）。`, { step: 3, lineId: noCode[0].id });
    if (!(num(p.overheadPct) > 0) && !(num(p.profitPct) > 0) && !has(lines, /諸経費|現場管理|運搬|経費/)) add('overhead', 'tip', '諸経費・利益が 0% で、経費の行もありません。', { step: 4 });
  }
  const off = p.checksOff || {};
  return out.map(x => ({ ...x, off: !!off[x.key] }));
}

/* 画面に出す分（「この案件では要らない」にした物を除く） */
export const openChecks = (project, opt, counted) => workChecks(project, opt, counted).filter(x => !x.off);
