/* 名前の違う部屋・壁の向こうの部屋が1つの候補に入っているのを分ける（js/zones.js の partZones・担当表44番）。
 * 部屋の形は手で書いた四角（図面の正解・読み取りの点数ではない） */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { partZones } from '../js/zones.js';

const face = (i, x0, y0, x1, y1, name = '') => ({ i, name, area: (x1 - x0) * (y1 - y0), poly: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 });
const zone = (name, faces, o = {}) => ({ id: 'z', name, faces, area: 0, x: 0, y: 0, ...o }), get = r => r.zones.map(z => [z.name, z.faces]);
/* x=5 の壁（厚み 10cm）。gap：扉の無い所 [y0, y1] */
const wall = gap => [5, 5.1].flatMap(x => (gap ? [[x, 0, x, gap[0]], [x, gap[1], x, 4]] : [[x, 0, x, 4]]));

test('違う名前の部屋（便所の候補に入ったランドリー）は、別の候補にする', () => {
  const F = [face(1, 0, 0, 5, 4, 'WC'), face(2, 5.1, 0, 7, 4, 'ランドリー')];
  const r = partZones({ zones: [zone('WC', [1, 2])], faces: F, segs: wall() }, () => 'n');
  assert.deepEqual(get(r), [['WC', [1]], ['ランドリー', [2]]]); assert.deepEqual(r.parted, [2]); assert.equal(r.zones[1].id, 'n'); assert.equal(r.zones[0].area, 20);
});

test('線の無い所でつながっている区画は、名前が違っても分けない。扉の所は閉まっていると見る', () => {
  const F = [face(1, 0, 0, 5, 4, '玄関'), face(2, 5.1, 0, 9, 4, '廊下')], Z = [zone('玄関', [1, 2])], segs = wall([1, 2]);
  assert.deepEqual(get(partZones({ zones: Z, faces: F, segs })), [['玄関', [1, 2]]]);
  assert.deepEqual(get(partZones({ zones: Z, faces: F, segs, open: { 1: [{ ty: 'd', a: [5, 1], b: [5, 2] }], 2: [{ ty: 'd', a: [5.1, 1], b: [5.1, 2] }] } })), [['玄関', [1]], ['廊下', [2]]]);
  assert.deepEqual(get(partZones({ zones: Z, faces: F, segs, open: { 2: [{ ty: 'g', a: [5.1, 1], b: [5.1, 2] }] } })), [['玄関', [1, 2]]]);
});

test('名前の無い候補に入った、壁で仕切られた部屋は1つずつにする', () => {
  const F = [face(1, 0, 0, 5, 4), face(2, 5.1, 0, 10, 4), face(3, 5.1, 4.1, 6, 5)], segs = [...wall(), [5.1, 4, 10, 4], [5.1, 4.1, 10, 4.1], [5.1, 4, 5.1, 5]];
  const r = partZones({ zones: [zone('', [1, 2, 3])], faces: F, segs });
  assert.deepEqual(get(r), [['', [1, 3]], ['', [2]]]);   // 3㎡ に満たない所は、元の候補のまま
});

test('廊下の候補：器具のある部屋・幅の広い部屋は分け、廊下の続きは分けない', () => {
  const Z = [zone('廊下', [1, 2])], hall = face(1, 0, 0, 5, 4, '廊下');
  assert.deepEqual(partZones({ zones: Z, faces: [hall, face(2, 5.1, 0, 7, 4)], segs: wall() }).parted, [], '幅 1.9m の続き');
  assert.deepEqual(partZones({ zones: Z, faces: [hall, face(2, 5.1, 0, 7, 4)], segs: wall(), fixtures: [{ t: 'toilet', b: [5.3, 1, 5.8, 1.8] }] }).parted, [2], '便器のある部屋');
  assert.deepEqual(partZones({ zones: Z, faces: [hall, face(2, 5.1, 0, 9, 4)], segs: wall() }).parted, [2], '幅の広い部屋');
});

test('便所の手洗いの所・浴槽の所・人が直した候補・対象外の区画は分けない', () => {
  const F = [face(1, 0, 0, 5, 4, '女子便所'), face(2, 5.1, 0, 9, 4)], segs = wall();
  assert.deepEqual(partZones({ zones: [zone('女子便所', [1, 2])], faces: F, segs }).parted, []);
  const B = [face(1, 0, 0, 5, 4, '浴室'), face(2, 5.1, 0, 7, 4)], bath = [{ t: 'bath', b: [5.2, 0.2, 6.9, 3.6] }];
  assert.deepEqual(partZones({ zones: [zone('浴室', [1, 2])], faces: B, segs, fixtures: bath }).parted, []);
  const W = [face(1, 0, 0, 5, 4, 'WC'), face(2, 5.1, 0, 7, 4, 'ランドリー')];
  assert.deepEqual(partZones({ zones: [zone('WC', [1, 2], { fixed: true })], faces: W, segs }).parted, []);
  assert.deepEqual(partZones({ zones: [zone('WC', [1, 2])], faces: W, segs, off: { 2: 1 } }).parted, []);
});

test('同じ名前が2つの部屋に書いてある時は、部屋ごとに分ける。家具の上に書いた名前も使う', () => {
  /* 右の部屋のベッド（6〜8）の所は区画の穴。名前はベッドの上に書いてある */
  const hole = { i: 2, name: '', area: 12, cx: 5.5, cy: 0.5, poly: [[5.1, 0], [9, 0], [9, 4], [5.1, 4], [5.1, 3], [8, 3], [8, 1], [6, 1], [6, 2.9], [5.1, 2.9]] };
  const F = [face(1, 0, 0, 5, 4, 'BEDROOM'), hole], texts = [{ t: 'BEDROOM', x: 2, y: 2 }, { t: 'BEDROOM', x: 7, y: 2 }];
  assert.deepEqual(get(partZones({ zones: [zone('BEDROOM', [1, 2])], faces: F, segs: wall(), texts })), [['BEDROOM', [1]], ['BEDROOM', [2]]].sort((a, b) => (a[1][0] === 1 ? -1 : 1)));
});
