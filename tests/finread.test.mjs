/* 図面に書いてある仕上げを読む部品（js/finread.js）のテスト。字の並びと期待値は、改修の図面の書き方の決まりから手で書いた（本物の図面の字は使わない） */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFinishes, matchFinish, finPlan, toItem, nameFit, namesFromBoxes } from '../js/finread.js';
const col = (x, y, L, d = 0.3) => L.map((t, k) => ({ t, x, y: y - k * d })), T = (e, k, p) => (e[k] && e[k][p] ? e[k][p].t : undefined), sq = (i, x, y, w, h, o = {}) => ({ i, area: w * h, cx: x + w / 2, cy: y + h / 2, poly: [[x, y], [x + w, y], [x + w, y + h], [x, y + h]], ...o });

test('箱：≪改修前≫と≪改修後≫を1つの部屋にまとめ、名前は上の字から取る', () => {
  const L = readFinishes({ texts: [...col(0, 10, ['会議室', '≪改修前≫', '床：カーペット', '壁：ビニルクロス', '天井：岩綿吸音板']), ...col(0, 8.3, ['≪改修後≫', '床：タイルカーペット', '壁：ビニルクロス', '天井：岩綿吸音板'])] });
  assert.equal(L.length, 1); assert.equal(L[0].names[0], '会議室'); assert.equal(T(L[0], 'old', '床'), 'カーペット'); assert.equal(T(L[0], 'new', '床'), 'タイルカーペット'); assert.equal(T(L[0], 'new', '天井'), '岩綿吸音板');
});
test('箱：改修前・改修後の書いてない物。現況図の中なら改修前、ほかは改修後。矢印は前と後に分ける', () => {
  const texts = [...col(0, 10, ['倉庫', '床：長尺シート', '壁：クロス']), ...col(50, 10, ['倉庫', '床：Pタイル→フロアタイル', '壁：塗装'])], L = readFinishes({ texts, sheets: [{ box: [-5, 0, 20, 20], kind: 'now' }, { box: [40, 0, 60, 20], kind: 'plan' }] });
  const a = L.find(e => e.at[0] < 20), b = L.find(e => e.at[0] > 20); assert.equal(T(a, 'old', '床'), '長尺シート'); assert.equal(a.new, null); assert.equal(T(b, 'old', '床'), 'Pタイル'); assert.equal(T(b, 'new', '床'), 'フロアタイル'); assert.equal(T(b, 'new', '壁'), '塗装');
});
test('表：床・壁・天井の見出しの下を、既設と改修後の行に分ける（となりの行の字を混ぜない）', () => {
  const V = [0, 4, 6, 10, 14, 18].map(x => [x, 5, x, 10]), H = [10, 9, 7, 5].map(y => [0, y, 18, y]);
  const texts = [{ t: '床', x: 8, y: 9.4 }, { t: '壁', x: 12, y: 9.4 }, { t: '天井', x: 16, y: 9.4 }, { t: '応接室', x: 1, y: 8.4 }, { t: '既設', x: 4.5, y: 8.4 }, { t: '改修後', x: 4.5, y: 7.4 }, { t: 'カーペット', x: 6.2, y: 8.4 }, { t: 'フロアタイル', x: 6.2, y: 7.4 }, { t: 'クロス', x: 10.2, y: 8.4 }, { t: '塗装', x: 10.2, y: 7.4 }, { t: 'ジプトーン', x: 14.2, y: 8.4 }, { t: '既設のまま', x: 14.2, y: 7.4 }];
  const L = readFinishes({ texts, segs: [...V, ...H] }); assert.equal(L.length, 1); assert.equal(L[0].names[0], '応接室'); assert.equal(T(L[0], 'old', '床'), 'カーペット'); assert.equal(T(L[0], 'new', '床'), 'フロアタイル'); assert.equal(T(L[0], 'old', '天井'), 'ジプトーン'); assert.equal(T(L[0], 'new', '天井'), '既設のまま');
});
test('仕様表：縦に並ぶ床・壁・天井・巾木の右の字。部屋の名前が無いので、名前の無い部屋にも付く', () => {
  const mk = (y, h, v) => [{ t: h, x: 0, y: y + 0.4 }, ...['床', '壁', '天井', '巾木'].map((t, k) => ({ t, x: 0, y: y - k * 0.4 })), ...v.map((t, k) => ({ t, x: 1, y: y - k * 0.4 }))];
  const L = readFinishes({ texts: [...mk(10, '現況仕様', ['タイル', '塗装', 'ボード', '無し']), ...mk(6, 'プラン共通仕様', ['長尺シート', 'クロス', 'ジプトーン', 'ソフト巾木'])] }); assert.equal(L.length, 1); assert.equal(T(L[0], 'old', '床'), 'タイル'); assert.equal(T(L[0], 'new', '巾木'), 'ソフト巾木');
  assert.equal(matchFinish(L, { name: '区画 3', faces: [3] }).by, 'all');
});
test('部屋の名前の合わせ方：同じ・書き方違いは合う。番号や記号が違う部屋・男女違いは合わない', () => {
  assert.equal(nameFit('会議室A', '会議室A'), 3); assert.ok(nameFit('事務所スペース', '事務スペース') > 0); assert.ok(nameFit('男女更衣室', '女子更衣室') > 0); assert.ok(nameFit('WC(M/W)', '男子トイレ') > 0);
  assert.equal(nameFit('会議室A', '会議室B'), 0); assert.equal(nameFit('男子トイレ', '女子トイレ'), 0); assert.equal(nameFit('倉庫', '事務室'), 0);
});
test('同じ近さで中身が違う物が2つある時は決めない。別の図の箱は使わない', () => {
  const texts = [...col(0, 10, ['倉庫', '床：長尺シート', '壁：クロス']), ...col(10, 10, ['倉庫', '床：タイルカーペット', '壁：クロス'])];
  const g = matchFinish(readFinishes({ texts }), { name: '倉庫', faces: [1] }); assert.equal(g.entry, null); assert.equal(g.ambiguous.length, 2);
  const S = [{ box: [-5, 0, 5, 20], kind: 'plan' }, { box: [5, 0, 20, 20], kind: 'plan' }], L = readFinishes({ texts, sheets: S }); assert.equal(T(matchFinish(L, { name: '倉庫', faces: [1], at: [2, 5] }, S).entry, 'new', '床'), '長尺シート');
});
test('品目：はがす物と仕上げを選ぶ。図面に書いてない事を選んだ時は、確かめる文が付く', () => {
  assert.equal(toItem('newF', 'フロアタイル').id, 'f-ft'); assert.equal(toItem('newF', 'フロアタイル').ask, ''); assert.equal(toItem('oldF', 'タイルカーペット').id, 'w-dF-tc'); assert.equal(toItem('newF', '150角タイル').id, null); assert.ok(toItem('newW', 'ビニルクロス').ask); assert.equal(toItem('oldW', '塗装').id, '');
});
test('入れる物：同じ材料はチェックを外す・既設のままは入れない・上に貼る時は解体しない・OAフロアは入れない', () => {
  const e = (o, n) => ({ old: o && { 床: { t: o } }, new: n && { 床: { t: n } } }), P = (o, n) => finPlan(e(o, n))[0];
  assert.deepEqual(P('カーペット', '長尺シート').slots, { fF: 'f-ls', fD: 'w-dF-carpet' }); assert.equal(P('カーペット', '長尺シート').on, true);
  assert.equal(P('長尺シート', '長尺シート').on, false); assert.deepEqual(P('長尺シート', '既設のまま').slots, {}); assert.deepEqual(P('タイル', 'フロアタイル 既設タイル上施工').slots, { fF: 'f-ft' });
  assert.ok(P('カーペット', 'タイルカーペット OAフロア').notes.some(t => /OAフロア/.test(t))); assert.deepEqual(P('塗装', '長尺シート').slots, { fF: 'f-ls' }); assert.deepEqual(P('カーペット').slots, { fD: 'w-dF-carpet' });
});
test('単価マスターに無い品目は入れない', () => { const q = finPlan({ old: null, new: { 床: { t: '長尺シート' } } }, () => false)[0]; assert.deepEqual(q.slots, {}); assert.equal(q.on, false); assert.ok(q.notes.length); });
test('箱にだけ名前がある図：余った箱と名前の無い区画が1つずつの時だけ、名前の候補にする', () => {
  const S = [{ box: [0, 0, 40, 40], kind: 'plan' }], F = [sq(1, 5, 10, 8, 6), sq(2, 20, 10, 5, 5, { name: '倉庫' })], tx = [...col(6, 8, ['食堂', '床：長尺シート', '壁：クロス']), ...col(21, 8, ['倉庫', '床：塗装', '壁：クロス'])];
  assert.deepEqual(namesFromBoxes(readFinishes({ texts: tx, sheets: S, faces: F }), F, { sheets: S }), { 1: '食堂' });
  const G = [...F, sq(3, 5, 20, 4, 4)]; assert.deepEqual(namesFromBoxes(readFinishes({ texts: tx, sheets: S, faces: G }), G, { sheets: S }), {});
});
test('仕上げの字が無い図面では、何も読まない', () => { assert.deepEqual(readFinishes({ texts: [{ t: '会議室', x: 0, y: 0 }, { t: '床', x: 5, y: 5 }, { t: 'CH=2500', x: 0, y: -1 }] }), []); assert.deepEqual(readFinishes(), []); });
