/* 入れ忘れのチェックのテスト。実行：node tests/workcheck.test.mjs */
import test from 'node:test';
import assert from 'node:assert/strict';
import { workChecks, openChecks } from '../js/workcheck.js';
import { totals } from '../js/calc.js';

const keys = p => openChecks(p).map(x => x.key);
const base = () => ({
  name: '事務所の改修', customer: '山田様', overheadPct: 10, profitPct: 0,
  rooms: [{ id: 'r1', name: '事務室', w: 4, d: 3, h: 2.5, qty: 1 }],
  lines: [
    { id: 'l1', name: 'クロス', cat: 'wall', kind: 'mat', price: 1000, basis: { measure: 'wall', rooms: 'all' } },
    { id: 'l2', name: 'クロス貼り手間', cat: 'work', kind: 'labor', price: 900, basis: { measure: 'wall', rooms: 'all' } },
    { id: 'l3', name: '養生', cat: 'work', kind: 'labor', price: 500, qty: 1 }
  ]
});

test('そろっている案件は何も出ない', () => { assert.deepEqual(keys(base()), []); });

test('宛名・案件名が無い', () => {
  const p = base(); p.customer = ' '; p.name = '';
  assert.deepEqual(keys(p), ['customer', 'pname']);
});

test('天井高が空で壁の行がある → 注意。壁の行が無ければ目安', () => {
  const p = base(); p.rooms[0].h = '';
  const c = openChecks(p).find(x => x.key === 'ceilH');
  assert.equal(c.level, 'warn'); assert.equal(c.roomId, 'r1'); assert.match(c.msg, /2\.4m/);
  p.lines = p.lines.filter(l => l.id === 'l3');
  assert.equal(openChecks(p).find(x => x.key === 'ceilH').level, 'tip');
});

test('標準の天井高を設定で変えていたら、その高さを出す', () => {
  const p = base(); p.rooms[0].h = '';
  assert.match(workChecks(p, { ceilH: 2.7 }).find(x => x.key === 'ceilH').msg, /2\.7m/);
});

test('どの行にも入っていない部屋（全部の部屋の行があれば出ない）', () => {
  const p = base(); p.rooms.push({ id: 'r2', name: '倉庫', w: 2, d: 2, h: 2.4 });
  assert.ok(!keys(p).includes('roomUnused'));
  p.lines[0].basis.rooms = ['r1']; p.lines[1].basis.rooms = ['r1'];
  const c = openChecks(p).find(x => x.key === 'roomUnused');
  assert.equal(c.roomId, 'r2'); assert.match(c.msg, /倉庫/);
});

test('図面の器具：行が無い・数が合わない・判定保留', () => {
  const p = base();
  p.drawing = { fixtures: [{ t: 'toilet' }, { t: 'toilet' }, { t: 'urinal' }, { t: 'unknown' }, { t: 'other' }] };
  assert.deepEqual(keys(p).filter(k => /^fx/.test(k)), ['fxUnknown', 'fx:toilet', 'fx:urinal']);
  p.lines.push({ id: 'f1', name: '洋風便器', kind: 'mat', price: 50000, qty: 1, fromFix: 'toilet' }, { id: 'f2', name: '便器 取付', kind: 'labor', price: 9000, qty: 1, fromFix: 'toilet' });
  const k = keys(p).filter(x => /^fx/.test(x));
  assert.deepEqual(k, ['fxUnknown', 'fxN:toilet', 'fx:urinal', 'fxPipe']);
  p.lines.find(l => l.id === 'f1').qty = 2;
  assert.ok(!keys(p).includes('fxN:toilet'));
});

test('図面を読み直して無くなった器具の行が残っていたら知らせる', () => {
  const p = base();
  p.lines.push({ id: 'b1', name: 'ユニットバス 1616', kind: 'mat', price: 550000, qty: 11, fromFix: 'bath' });
  p.drawing = { fixtures: [{ t: 'toilet' }] };
  const c = openChecks(p).find(x => x.key === 'fxOld:bath'); assert.equal(c.level, 'warn'); assert.equal(c.lineId, 'b1');
  p.drawing.fixtures = []; assert.ok(keys(p).includes('fxOld:bath'));     // 器具が1つも無い図面でも言う
  p.drawing.fixtures = null; assert.ok(!keys(p).includes('fxOld:bath'));     // 器具を読んでいない図面では分からない
  p.drawing.fixtures = [{ t: 'bath' }]; assert.ok(!keys(p).includes('fxOld:bath'));
  p.drawing.fixtures = []; delete p.lines.find(l => l.id === 'b1').fromFix; assert.ok(!keys(p).includes('fxOld:bath'));     // 自分で入れた行には言わない
});

test('小便器の行だけでは、便器の行があるとは見ない', () => {
  const p = base();
  p.drawing = { fixtures: [{ t: 'toilet' }, { t: 'urinal' }] };
  p.lines.push({ id: 'u1', name: '小便器', kind: 'mat', price: 40000, qty: 1 });
  const k = keys(p);
  assert.ok(k.includes('fx:toilet')); assert.ok(!k.includes('fx:urinal'));
});

test('解体があるのに処分が無い／養生が無い／手間が無い', () => {
  const p = base();
  p.lines.push({ id: 'd1', name: '壁解体', cat: 'demoW', kind: 'labor', price: 1500, basis: { measure: 'wall', rooms: 'all' } });
  assert.ok(keys(p).includes('waste'));
  p.lines.push({ id: 'd2', name: '廃材処分', cat: 'work', kind: 'labor', price: 47000, qty: 1 });
  assert.ok(!keys(p).includes('waste'));
  const q = base(); q.lines = [q.lines[0]];
  assert.deepEqual(keys(q), ['yojo', 'noLabor', 'lab:wall']);
});

test('照明があるのに分電盤が無い（図面に分電盤を置けば出ない）', () => {
  const p = base();
  p.drawing = { lights: [{ room: 'r1', item: 'e-dl100' }], outlets: [] };
  assert.deepEqual(keys(p), ['panel', 'lightUse']);
  p.drawing.panel = [1, 1]; p.rooms[0].lightUse = 'office';
  assert.deepEqual(keys(p), []);
});

test('名前のある区画が部屋になっていない', () => {
  const p = base();
  p.rooms[0] = { id: 'r1', name: '事務室', shape: 'free', area: 12, perim: 14, h: 2.5, src: 'plan', faces: [0] };
  p.drawing = { plan: { faces: [{ i: 0, name: '事務室' }, { i: 1, name: '倉庫' }, { i: 2, name: '' }] } };
  const c = openChecks(p).find(x => x.key === 'faceRest');
  assert.match(c.msg, /1 個/); assert.match(c.msg, /倉庫/);
});

test('「この案件では要らない」にした物は出ない。金額は変わらない', () => {
  const p = base(); p.overheadPct = 0;
  assert.deepEqual(keys(p), ['overhead']);
  const before = totals(p).grand;
  p.checksOff = { overhead: true };
  assert.deepEqual(keys(p), []);
  assert.equal(workChecks(p).find(x => x.key === 'overhead').off, true);
  assert.equal(totals(p).grand, before);
});

test('品番・色：1行でも入れていたら、入っていない仕上げ材を知らせる', () => {
  const p = base();
  p.lines.push({ id: 'l9', name: '長尺シート', cat: 'floor', kind: 'mat', price: 3000, basis: { measure: 'floor', rooms: 'all' } }, { id: 'l10', name: '長尺シート貼り手間', cat: 'work', kind: 'labor', price: 1800, basis: { measure: 'floor', rooms: 'all' } });
  assert.ok(!keys(p).includes('noCode'));
  p.lines[0].code = 'SP-2801';
  const c = openChecks(p).find(x => x.key === 'noCode');
  assert.equal(c.lineId, 'l9'); assert.match(c.msg, /1 行/);
  p.lines.find(l => l.id === 'l9').code = 'FS3001';
  assert.ok(!keys(p).includes('noCode'));
});

test('ステンレス流し：図面にあるのに行が無ければ知らせる。手洗器の行では足りたと見ない', () => {
  const p = base();
  p.drawing = { fixtures: [{ t: 'trough' }] };
  p.lines.push({ id: 'h1', name: '手洗器', kind: 'mat', price: 35000, qty: 1 });
  assert.ok(keys(p).includes('fx:trough'));
  p.lines.push({ id: 't1', name: 'ステンレス流し（長い手洗い・製作品）', kind: 'mat', price: 300000, qty: 1, fromFix: 'trough' });
  assert.ok(!keys(p).includes('fx:trough'));
});

test('仕上げの行に入っていない部屋（一部だけ抜けている部屋を知らせる）', () => {
  const p = base();
  p.rooms.push({ id: 'r2', name: '倉庫', w: 2, d: 2, h: 2.4 });
  p.lines[0].basis.rooms = ['r1']; p.lines[1].basis.rooms = ['r1'];
  p.lines.push({ id: 'f1', name: '長尺シート', cat: 'floor', kind: 'mat', price: 2000, basis: { measure: 'floor', rooms: ['r1', 'r2'] } }, { id: 'f2', name: '長尺シート貼り手間', cat: 'work', kind: 'labor', price: 1800, basis: { measure: 'floor', rooms: ['r1', 'r2'] } });
  const c = openChecks(p).find(x => x.key === 'finMiss');
  assert.match(c.msg, /「倉庫」（壁）/); assert.equal(c.roomId, 'r2');
  p.lines[0].basis.rooms = 'all';
  assert.ok(!keys(p).includes('finMiss'));
});

test('空の案件でも落ちない', () => {
  assert.deepEqual(workChecks({}).map(x => x.key), ['customer', 'pname']);
});

test('部屋の名前と器具の食い違い：便所なのに便器が1つも数に入っていない', () => {
  const sq = (i, x) => ({ i, area: 4, poly: [[x, 0], [x + 2, 0], [x + 2, 2], [x, 2]] });
  const mk = (over = {}) => { const p = base(); p.rooms = [{ id: 'a', name: '男子トイレ', src: 'plan', faces: [1], w: 2, d: 2, h: 2.5, qty: 1 }, { id: 'b', name: '事務室', src: 'plan', faces: [2], w: 2, d: 2, h: 2.5, qty: 1 }];
    p.drawing = { plan: { faces: [sq(1, 0), sq(2, 3)] }, fixtures: [], ...over }; return p; };
  const rf = (p, counted) => openChecks(p, undefined, counted).filter(x => x.key.startsWith('roomFx:'));
  const [x, ...rest] = rf(mk()); assert.deepEqual(rest, []);
  assert.deepEqual([x.key, x.level, x.roomId, x.step], ['roomFx:toilet:a', 'tip', 'a', 2]); assert.match(x.msg, /「男子トイレ」に、便器が1つも数に入っていません/);
  /* 部屋の中に便器があれば言わない。隣の部屋の便器では消えない */
  assert.equal(rf(mk({ fixtures: [{ t: 'toilet', b: [0.5, 0.5, 0.9, 1.2] }] })).length, 0);
  assert.equal(rf(mk({ fixtures: [{ t: 'toilet', b: [3.5, 0.5, 3.9, 1.2] }] })).length, 1);
  /* 器具を読んでいない図面（なぞって作った間取りなど）・手で作った部屋では言わない */
  assert.equal(rf(mk({ fixtures: undefined })).length, 0);
  { const p = mk(); p.rooms[0].src = 'sketch'; assert.equal(rf(p).length, 0); }
  /* 便器の行を手で入れてある時は言わない。解体の行・トイレブースの行では消えない */
  const line = (name, cat = 'fix') => { const p = mk(); p.lines.push({ id: 'h', name, cat, kind: 'mat', price: 1, qty: 1 }); return rf(p).length; };
  assert.deepEqual([line('洋風便器'), line('便器の撤去', 'demo'), line('トイレブース')], [0, 1, 1]);
  /* 使わない図の中にある時は、そう書く */
  const p = mk({ fixtures: [{ t: 'toilet', b: [0.5, 0.5, 0.9, 1.2] }] });
  assert.match(rf(p, [{ t: 'toilet', b: [0.5, 0.5, 0.9, 1.2], off: true }])[0].msg, /使わない図などの中/);
  /* 同じ器具の部屋は1行にまとまる */
  { const q = mk(); q.rooms[1].name = '女子トイレ'; q.rooms.push({ ...q.rooms[1], id: 'c' }); const r = rf(q); assert.equal(r.length, 1); assert.match(r[0].msg, /^「男子トイレ」「女子トイレ」（2部屋）に、便器が/); }
  /* 「この案件では要らない」で消せる */
  { const q = mk(); q.checksOff = { 'roomFx:toilet:a': true }; assert.equal(rf(q).length, 0); }
});

test('器具の数は、種類の直しを通した数で見る（渡した時）', () => {
  const p = base(); p.drawing = { plan: { faces: [] }, fixtures: [{ t: 'toilet', b: [0, 0, 1, 1] }, { t: 'toilet', b: [2, 0, 3, 1] }, { t: 'bath', b: [4, 0, 5, 1] }] };
  p.lines.push({ id: 'f', name: '洋風便器', cat: 'fix', kind: 'mat', price: 1, qty: 1, fromFix: 'toilet' });
  const k = c => openChecks(p, undefined, c).filter(x => x.key.startsWith('fx') && x.key !== 'fxPipe').map(x => x.key);
  assert.deepEqual(k(), ['fxN:toilet', 'fx:bath']);   // 保存してある種類のまま：便器2・浴槽1
  assert.deepEqual(k([{ t: 'toilet', b: [0, 0, 1, 1] }, { t: 'other', b: [2, 0, 3, 1] }, { t: 'other', b: [4, 0, 5, 1] }]), []);   // 画面と同じ：便器1
});

test('造り付けの浴槽（湯口のある温泉）は、ユニットバスとは別に数える（担当表44番）', () => {
  const p = base(); p.drawing = { fixtures: [{ t: 'bath' }, { t: 'bath', built: true }] };
  assert.ok(keys(p).includes('fx:bath')); assert.ok(keys(p).includes('fx:tub'));
  p.lines.push({ id: 't1', name: '造り付けの浴槽（温泉など）', kind: 'mat', price: 900000, qty: 1, fromFix: 'tub' });
  assert.ok(!keys(p).includes('fx:tub')); assert.ok(keys(p).includes('fx:bath'), 'ユニットバスの行が無いことは、まだ知らせる');
  p.lines.push({ id: 't2', name: 'ユニットバス 1616', kind: 'mat', price: 550000, qty: 1, fromFix: 'bath' });
  assert.ok(!keys(p).some(k => /^fx/.test(k) && /bath|tub/.test(k)));
});
