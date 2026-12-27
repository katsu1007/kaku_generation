/* sw.js の一覧：アプリが読み込む部品が、オフライン用の一覧に全部入っているか（入れ忘れると、電波の無い所で画面が開かない） */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
const root = path.resolve(import.meta.dirname, '..'), sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8'), html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');

test('index.html から読み込まれる部品（import の先まで）は、全部 sw.js の一覧にある・一覧の部品は全部ある', () => {
  const seen = new Set(), go = f => { const p = path.relative(root, f).split(path.sep).join('/'); if (seen.has(p) || !fs.existsSync(f)) return; seen.add(p);
    const s = fs.readFileSync(f, 'utf8'); for (const m of s.matchAll(/(?:from\s*|import\s*\(?\s*)['"](\.{1,2}\/[^'"?]+\.js)(?:\?[^'"]*)?['"]/g)) go(path.resolve(path.dirname(f), m[1])); };
  for (const m of html.matchAll(/<script[^>]+src=["']([^"']+\.js)/g)) go(path.resolve(root, m[1]));
  assert.ok(seen.size > 50, `部品が ${seen.size} 個しか見つからない`);
  assert.deepEqual([...seen].filter(p => !sw.includes(`./${p}"`) && !sw.includes(`./${p}'`)), []);
  const list = [...sw.matchAll(/["']\.\/(js\/[^"']+\.js)["']/g)].map(m => m[1]);
  assert.deepEqual(list.filter(p => !fs.existsSync(path.join(root, p))), []);
});
