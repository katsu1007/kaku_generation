// 2 回の run.cjs の結果を、部屋ごと（名前＋床㎡）に比べる。node tests/real/roomdiff.cjs 前のフォルダ 後のフォルダ
// 「same」なら部屋の名前と床は全部同じ。違う時は、なくなった部屋（gone）と増えた部屋（new）を出す
const fs = require('fs'), path = require('path');
const [A, B] = process.argv.slice(2);
for (const f of fs.readdirSync(A).filter(x => x.endsWith('.json')).sort()) {
  if (!fs.existsSync(path.join(B, f))) { console.log(f, '後に無い'); continue; }
  const ra = JSON.parse(fs.readFileSync(path.join(A, f))).rooms, rb = JSON.parse(fs.readFileSync(path.join(B, f))).rooms;
  const s = r => (r.name || '') + ' ' + r.floor.toFixed(2), SA = new Set(ra.map(s)), SB = new Set(rb.map(s));
  const g = ra.filter(r => !SB.has(s(r))).map(s), n = rb.filter(r => !SA.has(s(r))).map(s);
  const fl = rs => rs.reduce((t, r) => t + r.floor, 0).toFixed(2);
  console.log(f, g.length || n.length ? `部屋 ${ra.length}→${rb.length}・床 ${fl(ra)}→${fl(rb)}\n  gone: ${g.join(' | ')}\n  new: ${n.join(' | ')}` : 'same');
}
