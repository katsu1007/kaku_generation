/* 書き出し：Excel の金額は式＋答え。開かずに見るだけの画面（iPhone の「ファイル」・メールなど）は式を計算しないので、答えが無いと金額が空になる */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { projectXlsx, projectCsv } from '../js/export.js';
import { totals } from '../js/calc.js';

const P = { name: '見本', customer: '見本商事', overheadPct: 10, profitPct: 5, discount: 1000,
  rooms: [{ id: 'r', name: '部屋', shape: 'rect', w: 4, d: 3, h: 2.4, doors: 1, winCount: 1 }],
  lines: [{ id: 'a', name: '床 CF', unit: '㎡', kind: 'mat', price: 3333, basis: { measure: 'floor', rooms: 'all' } }, { id: 'b', name: '養生 "式" & 清掃', unit: '式', kind: 'other', qty: 1, price: 12000 }, { id: 'c', name: '単価の無い行', unit: '個', kind: 'mat', qty: 3, price: '' }] };
/* 無圧縮のZIPなので、そのまま文字として読める */
const sheet = async p => { const t = await projectXlsx(p, {}).text(), a = t.indexOf('<sheetData>', t.indexOf('worksheets/sheet1.xml')); return t.slice(a, t.indexOf('</sheetData>', a)); };

test('Excel：式の入った欄には、アプリと同じ金額の答えも入っている', async () => {
  const x = await sheet(P), t = totals(P, {}), F = [...x.matchAll(/<f>([^<]*)<\/f>(?:<v>([^<]*)<\/v>)?/g)].map(m => [m[1], m[2]]);
  assert.equal(F.length, P.lines.length + 1);
  assert.deepEqual(F.slice(0, 3).map(f => Number(f[1])), t.lines.map(l => l.amount));
  assert.equal(F[3][0], 'SUM(F7:F9)'); assert.equal(Number(F[3][1]), t.subtotal);
  assert.ok(x.includes(`<v>${t.grand}</v>`) && x.includes('養生 &quot;式&quot; &amp; 清掃'));
});
test('Excel：行が無い案件でも、小計は 0 と出る', async () => {
  const x = await sheet({ ...P, lines: [], discount: 0 }); assert.match(x, /<f>SUM\([^<]*\)<\/f><v>0<\/v>/);
});
test('CSV：合計がアプリと同じ', async () => {
  const c = await projectCsv(P, {}).text(), t = totals(P, {}); assert.ok(c.includes(`合計（税込）,,,,,${t.grand}`) && c.includes('"養生 ""式"" & 清掃"'));
});
