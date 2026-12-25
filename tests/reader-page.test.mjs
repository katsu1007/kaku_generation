/* 裏で読み取りだけに使うページ（reader.html）：本物の保存場所を開かず、端末のメモリだけで動くこと。オフライン用の一覧に入っていること */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
let opened = 0;
globalThis.window = globalThis; globalThis.self = globalThis;
Object.defineProperty(globalThis, 'indexedDB', { value: { open() { opened++; throw new Error('開いてはいけない'); } }, configurable: true });
globalThis.webkit = { messageHandlers: { kakuDB: { postMessage() { opened++; } } } };
globalThis.__kakuReader = true;
const store = await import('../js/store.js');
await store.putProject({ id: 'a', name: '読み取り' });
assert.deepEqual((await store.listProjects()).map(p => p.id), ['a']);
await store.setKV?.('settings', { theme: 'light' });
await store.deleteProject('a');
assert.equal((await store.listProjects()).length, 0);
await store.flushMirror();
assert.equal(opened, 0, '保存場所・アプリの控えに触らない');
const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
for (const f of ['./reader.html', './js/reader.js']) assert.ok(sw.includes(`"${f}"`), f);
console.log('reader-page OK');
