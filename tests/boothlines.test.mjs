/* 囲みの線を外して器具を見分け直す（js/boothlines.js）の単体テスト。
 * 形は決まりの確かめ用。図面での確かめは、かつが区画の線を引いた現場トイレの図面（リポジトリには入れていない） */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rebuildBooths } from '../js/boothlines.js';

test('器具：囲みの線を外すと出てくる便器だけ、1つずつ差し替える', () => {
  const L = (a, b, ly = 'A') => ({ k: 'line', ly, a, b }), at = (x, w = 880, h = 1400, ly = 'A') => [L([x, 0], [x + w, 0], ly), L([x + w, 0], [x + w, h], ly), L([x + w, h], [x, h], ly), L([x, h], [x, 0], ly)];
  const wc = [L([200, 100], [600, 100]), L([600, 100], [600, 500])], T = x => ({ t: 'toilet', b: [x + 0.2, 0.1, x + 0.6, 0.8], ly: 'A' }), tub = { t: 'bath', b: [0, 0, 0.88, 1.4], ly: 'A' }, real = { t: 'bath', b: [9, 0, 9.8, 1.5], ly: 'A' };
  const first = { g: 'もとの線', fx: [tub, real] }, seen = [], toilet = E => { seen.push(E.length); return { g: 'x', fx: [T(0)] }; }, ts = r => r.fx.map(x => x.t).join();
  const r = rebuildBooths([...at(0), ...wc, L([0, 0], [880, 0], 'B')], [], first, toilet);
  assert.equal(ts(r), 'bath,toilet'); assert.equal(r.fx[0].b[0], 9); assert.equal(r.g, 'もとの線'); assert.ok(seen[0] >= 2 && seen[0] <= 3);     // 離れた所の本物の浴槽は、見分け直しで出てこなくても残す
  assert.equal(new Set(r.fx.map(x => x.id)).size, 2);
  /* 浴槽とも出ずに消えていた、幅の広いブース（線・閉じた形のどちらでも） */
  const none = { fx: [] }, T2 = () => ({ fx: [T(0.2)] });
  assert.equal(ts(rebuildBooths([...at(0, 1200, 1600), ...wc], [], none, T2)), 'toilet');
  assert.equal(ts(rebuildBooths([{ k: 'poly', closed: true, ly: 'A', pts: [[0, 0], [1200, 0], [1200, 1600], [0, 1600]] }, ...wc], [], none, T2)), 'toilet');
  /* 四角い流しの槽（角が全部埋まる）は、便器と出ても使わない */
  const sq = [[400, 100], [800, 100], [800, 800], [400, 800]]; assert.equal(rebuildBooths([...at(0, 1200, 1600), { k: 'poly', closed: true, ly: 'A', pts: sq }], [], none, T2), none);
  /* 囲まれた便器が出てきた図面では、浴槽と見られた囲みの中の小さい SK も差し替える。5m より離れた物は触らない */
  const E2 = [...at(0), ...at(1000), ...at(9000), ...wc], tubs = [0, 1, 9].map(x => ({ t: 'bath', b: [x, 0, x + 0.88, 1.4], ly: 'A' })), sk = x => ({ t: 'sink', b: [x + 0.2, 0.4, x + 0.7, 0.9], ly: 'A' });
  assert.equal(ts(rebuildBooths(E2, [], { fx: tubs }, () => ({ fx: [T(0), sk(1), sk(9)] }))), 'bath,toilet,sink');
  /* SK・ボウルだけでは差し替えない（カウンターに乗ったボウルのことがある） */
  assert.equal(rebuildBooths([...at(0), ...wc], [], first, () => ({ fx: [sk(0)] })), first);
  /* 何も無かった所に洗面台が出てきただけでは足さない（机や棚のことが多い） */
  assert.equal(rebuildBooths([...at(0), ...wc], [], none, () => ({ fx: [{ t: 'counter', b: [0.1, 0.1, 0.7, 1.3], ly: 'A' }] })), none);
  /* 囲みの外の便器・囲みが無い図面は、そのまま */
  assert.equal(rebuildBooths([...at(0), ...wc], [], first, () => ({ fx: [{ ...T(5) }] })), first);
  assert.equal(rebuildBooths(wc, [], none, () => assert.fail()), none);
});
