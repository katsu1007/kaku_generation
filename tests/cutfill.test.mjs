/* 線の無い所で切れた部屋を壁まで延ばす（js/cutfill.js）の決まりのテスト。四角い部屋だけで決まりを確かめる（図面の正解・読み取りの点数ではない） */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cutFill } from '../js/cutfill.js';

/* 4×5.5m の部屋。区画は下から 4.7m の所で切れていて、その先 0.8m が抜けている */
const walls = [[0, 0, 4, 0], [4, 0, 4, 5.5], [4, 5.5, 0, 5.5], [0, 5.5, 0, 0]];
const room = (o = {}) => ({ i: 1, name: 'リビング', area: 18.8, peri: 17.4, cx: 2, cy: 2, poly: [[0, 0], [4, 0], [4, 4.7], [0, 4.7]], ...o });
const go = (o = {}) => cutFill({ faces: [room()], segs: walls, ...o });

test('線の無い所で切れた部屋を、先の壁まで延ばす。元の区画は split に残る', () => {
  const r = go();
  assert.equal(r.merged.length, 1);
  assert.ok(Math.abs(r.faces[0].area - 22) < 0.25, String(r.faces[0].area));
  assert.equal(r.faces[0].name, 'リビング');
  assert.deepEqual(r.split[r.faces[0].i].faces.map(f => f.i), [1]);
});

test('敷物で切り欠かれた所も、家具の線を越えて床に入れる', () => {
  const f = room({ area: 16.8, poly: [[0, 0], [4, 0], [4, 4.7], [3, 4.7], [3, 3.7], [1, 3.7], [1, 4.7], [0, 4.7]] }), rug = [[1, 3.7, 3, 3.7], [3, 3.7, 3, 5.3], [3, 5.3, 1, 5.3], [1, 5.3, 1, 3.7]];
  const r = cutFill({ faces: [f], segs: [...walls, ...rug] });
  assert.equal(r.merged.length, 1); assert.ok(Math.abs(r.faces[0].area - 22) < 0.3, String(r.faces[0].area));
});

test('延ばさない：切れ目に線がある・両わきの壁が無い・先に壁が無い・ほかの区画・器具・別の部屋の名前がある・名前の無い区画', () => {
  const same = (o, m) => assert.equal(go(o).merged.length, 0, m);
  same({ segs: [...walls, [0, 4.7, 4, 4.7]] }, '線がある');
  same({ ign: [[0, 4.7, 4, 4.7]] }, '家具などとして外した線がある');
  same({ segs: [[0, 0, 4, 0], [0, 5.5, 4, 5.5], [0, 0, 0, 4.7], [4, 0, 4, 4.7]] }, '両わきの壁が無い');
  same({ segs: walls.filter((_, k) => k !== 2) }, '先に壁が無い');
  same({ faces: [room(), { i: 2, name: '', area: 3.2, poly: [[0, 4.7], [4, 4.7], [4, 5.5], [0, 5.5]] }] }, 'ほかの区画');
  same({ fixtures: [{ t: 'toilet', b: [1, 4.8, 1.4, 5.4] }] }, '器具');
  same({ texts: [{ t: '物入', x: 2, y: 5.1 }] }, '別の部屋の名前');
  same({ faces: [room({ name: '' })] }, '名前が無い');
  same({ faces: [room({ hand: true })] }, '手で囲んだ区画');
  same({ skip: i => i === 1 }, '対象外の区画');
});
