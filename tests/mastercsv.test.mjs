/* 単価マスターの CSV：Excel で保存した物（Shift_JIS）も読む・空の単価は 0 円にしない */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { csvText, csvPrice, parseCsv } from '../js/mastercsv.js';

/* 「品目,単位,単価 / 床 CF,㎡,"1,234"」を、Python の cp932（日本語の Excel が書く形）で書いた物 */
const SJIS = Uint8Array.from(Buffer.from('956996da2c925088ca2c925089bf0d0a8fb02043462c87752c22312c323334220d0a', 'hex'));
const want = [['品目', '単位', '単価'], ['床 CF', '㎡', '1,234']];
test('文字コード：UTF-8（書き出した形・BOM 付き）と、Shift_JIS（Excel で保存した形）のどちらも読む', () => {
  assert.deepEqual(parseCsv(csvText(new TextEncoder().encode('\uFEFF品目,単位,単価\r\n床 CF,㎡,"1,234"\r\n'))), want);
  assert.deepEqual(parseCsv(csvText(SJIS)), want);
  assert.deepEqual(parseCsv(csvText(SJIS.buffer.slice(SJIS.byteOffset, SJIS.byteOffset + SJIS.byteLength))), want);
});
test('単価の欄：区切り・円・全角は外して読む。空は null（変えない）、文字は NaN（その行は飛ばす）', () => {
  assert.deepEqual(['1,234', '¥1,234', '１２３４円', ' 1234 ', '0', 0].map(csvPrice), [1234, 1234, 1234, 1234, 0, 0]);
  assert.deepEqual(['', '  ', null, undefined].map(csvPrice), [null, null, null, null]);
  assert.ok(Number.isNaN(csvPrice('見積')));
});
test('CSV：改行・区切り・引用符の入った欄と、空の行', () => {
  assert.deepEqual(parseCsv('a,"b ""c"", d"\n,,\n"e\nf",g'), [['a', 'b "c", d'], ['e\nf', 'g']]);
});
