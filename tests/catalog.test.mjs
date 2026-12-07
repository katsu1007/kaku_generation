// メーカーのカタログの寸法（数字だけ）が、同じ種類の辞書の大きさの範囲のどれかに入るか
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SYM_DICT } from '../js/symdict.js';

const inBand = (p, sh, lo) => {
  const r = p.size_range_mm, a = p.aspect_range;
  return r && a && sh >= r.short[0] && sh <= r.short[1] && lo >= r.long[0] && lo <= r.long[1] && lo / sh >= a[0] && lo / sh <= a[1];
};

test('カタログの寸法は出どころを持ち、同じ種類の範囲に入る', () => {
  let n = 0;
  for (const e of SYM_DICT) for (const p of e.patterns) for (const c of p.catalog || []) {
    n++;
    assert.ok(c.maker && c.model && /^https:\/\//.test(c.ref) && c.asOf, c.model);
    const sh = Math.min(c.w, c.d), lo = Math.max(c.w, c.d);
    assert.ok(e.patterns.some(q => inBand(q, sh, lo)), `${e.category} ${c.model} ${sh}×${lo}`);
  }
  assert.ok(n >= 7);
});
