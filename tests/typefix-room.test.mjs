// 便所の外の短い便器・電気温水器の洗面台・階段・机の島（js/typefix.js のルール11〜13・ルール10 の続き）
import assert from 'node:assert/strict';
import { correctFixtureTypes } from '../js/typefix.js';

let n = 0;
const t = (name, f) => { f(); n++; console.log('ok', name); };
const rect = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const face = (x0, y0, x1, y1) => ({ poly: rect(x0, y0, x1, y1), area: (x1 - x0) * (y1 - y0) });
const chair = (x, y) => ({ t: 'toilet', b: [x, y, x + .345, y + .57] });

t('広い部屋の短い便器（椅子）は器具ではない', () => {
  const m = correctFixtureTypes([chair(2, 2)], { roomFaces: [face(0, 0, 10, 10)] });
  assert.equal(m[0].shown, 'other'); assert.equal(m[0].rule, 'not-toilet-room'); assert.equal(m[0].confirm, true);
});
t('便所の文字が近くにあれば短い便器でも触らない', () => {
  const m = correctFixtureTypes([chair(2, 2)], { roomFaces: [face(0, 0, 10, 10)], texts: [{ t: '男子便所', x: 3, y: 3 }] });
  assert.notEqual(m[0] && m[0].rule, 'not-toilet-room');
});
t('ブースの小さい区画の中の短い便器は触らない', () => {
  const m = correctFixtureTypes([chair(.2, .2)], { roomFaces: [face(0, 0, 1, 1.5), face(-5, -5, 20, 20)] });
  assert.notEqual(m[0] && m[0].rule, 'not-toilet-room');
});
t('区画を渡されない時は今まで通り', () => {
  const m = correctFixtureTypes([chair(2, 2)], {});
  assert.notEqual(m[0] && m[0].rule, 'not-toilet-room');
});
t('長さが洋式便器の帯の便器は触らない', () => {
  const m = correctFixtureTypes([{ t: 'toilet', b: [2, 2, 2.45, 2.75] }], { roomFaces: [face(0, 0, 10, 10)] });
  assert.equal(m[0], null);
});
t('給湯室の電気温水器の文字のそばの SK は洗面台', () => {
  const m = correctFixtureTypes([{ t: 'slop', b: [1, 1, 1.5, 1.4] }], { texts: [{ t: '*電気温水器', x: .6, y: 1.2 }, { t: '給湯室', x: 1.3, y: 2.3 }] });
  assert.equal(m[0].shown, 'counter'); assert.equal(m[0].rule, 'water-heater-basin');
});
t('電気温水器の文字が遠ければ触らない', () => {
  const m = correctFixtureTypes([{ t: 'slop', b: [1, 1, 1.5, 1.4] }], { texts: [{ t: '電気温水器', x: 5, y: 5 }] });
  assert.notEqual(m[0] && m[0].rule, 'water-heater-basin');
});
t('掃除用具室の電気温水器（給湯室の文字なし）の SK は触らない', () => {
  const m = correctFixtureTypes([{ t: 'slop', b: [1, 1, 1.8, 1.52] }], { texts: [{ t: '電気温水器', x: .6, y: 1.2 }] });
  assert.notEqual(m[0] && m[0].rule, 'water-heater-basin');
});
t('広い区画でも 8m 以内に便所の文字があれば短い便器は触らない', () => {
  const m = correctFixtureTypes([chair(2, 2)], { roomFaces: [face(0, 0, 10, 10)], texts: [{ t: 'トイレ', x: 8, y: 6 }] });
  assert.notEqual(m[0] && m[0].rule, 'not-toilet-room');
});
t('全角の ＵＰ も階段の矢印', () => {
  const m = correctFixtureTypes([{ t: 'counter', b: [0, 0, 3, .47] }], { texts: [{ t: 'ＵＰ', x: 1.5, y: .8 }] });
  assert.equal(m[0] && m[0].rule, 'stairs');
});
t('階段の文字のそばの洗面台は器具ではない', () => {
  const m = correctFixtureTypes([{ t: 'counter', b: [0, 0, 3, .47] }], { texts: [{ t: '階段室', x: 1.5, y: 1 }] });
  assert.equal(m[0].shown, 'other'); assert.equal(m[0].rule, 'stairs');
});
t('階段の文字があっても水まわりの文字が近ければ触らない', () => {
  const m = correctFixtureTypes([{ t: 'counter', b: [0, 0, 1.2, .6] }], { texts: [{ t: '階段', x: .5, y: 1 }, { t: '給湯室', x: 1, y: 2 }] });
  assert.notEqual(m[0] && m[0].rule, 'stairs');
});
t('線の形で決めた器具は階段の文字でも触らない', () => {
  const m = correctFixtureTypes([{ t: 'counter', how: 'basin', b: [0, 0, 1.2, .6] }], { texts: [{ t: '階段', x: .5, y: 1 }] });
  assert.notEqual(m[0] && m[0].rule, 'stairs');
});

t('箱の中に「冷蔵庫」の文字がある浴槽は器具ではない', () => {
  const m = correctFixtureTypes([{ t: 'bath', b: [0, 0, .8, 1.7] }], { texts: [{ t: '冷蔵庫', x: .4, y: .5 }] });
  assert.equal(m[0].shown, 'other'); assert.equal(m[0].rule, 'labelled-object');
});
t('箱の中に器具の名前もある時は外さない', () => {
  const m = correctFixtureTypes([{ t: 'counter', b: [0, 0, 1.8, .6] }], { texts: [{ t: 'ロッカー', x: .3, y: .3 }, { t: '洗面カウンター', x: 1, y: .3 }] });
  assert.notEqual(m[0] && m[0].rule, 'labelled-object');
});
t('文字が箱の外なら外さない', () => {
  const m = correctFixtureTypes([{ t: 'sink', b: [0, 0, .4, .4] }], { texts: [{ t: 'コートハンガー', x: 1, y: 1 }] });
  assert.notEqual(m[0] && m[0].rule, 'labelled-object');
});
t('机のすぐそばの小さい洗面台は椅子', () => {
  const desk = { t: 'counter', b: [0, 0, .8, 1.6] };
  const chairs = [{ t: 'counter', b: [.1, 1.75, .7, 2.35] }, { t: 'counter', b: [.1, -.75, .7, -.15] }];
  // 机（ルール10）：左右の外 5〜60cm に椅子の曲線のかけらを10本ずつ
  const segs = []; for (let k = 0; k < 10; k++) { segs.push([-.4, .2 + k * .1, -.33, .26 + k * .1]); segs.push([1.2, .2 + k * .1, 1.27, .26 + k * .1]); }
  const m = correctFixtureTypes([desk, ...chairs], { colSegs: segs });
  assert.equal(m[0] && m[0].rule, 'table');
  assert.equal(m[1] && m[1].rule, 'chair-by-table'); assert.equal(m[2] && m[2].rule, 'chair-by-table');
});
t('机が無ければ椅子にしない', () => {
  const m = correctFixtureTypes([{ t: 'counter', b: [0, 0, .6, .6] }], {});
  assert.notEqual(m[0] && m[0].rule, 'chair-by-table');
});
console.log(`# pass ${n}`);
