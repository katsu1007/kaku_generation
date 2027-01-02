/* 保存（IndexedDB）。失敗は必ず呼び出し元に投げる（黙って捨てない）。
 * projects：案件 1件1レコード ／ kv：設定・会社情報・単価マスターの変更など */
const DB_NAME = 'kaku_generation';
const DB_VER = 2;   // 2：図面の線を別の入れ物（blobs）に分けて置く（2026-12-25）
export const DATA_VERSION = 1;
const OLD_KEY = 'kaku-generation-v1';

/* iPhoneアプリ（KAKU.ipa）の中で動いている時：保存のたびに全部をアプリのファイルにも書く（kakuDB）。
 * 起動の時にアプリが前回の中身を window.__kakuDB に入れてくれる。
 * IndexedDB が開けない時は、その中身を使って端末のメモリで動かし、書いた物はアプリのファイルに残す */
/* 裏で読み取りだけに使う時（reader.html）：保存場所もアプリの控えも使わず、端末のメモリだけで動かす（本物の案件・設定に触らない） */
const READER = typeof window !== 'undefined' && !!window.__kakuReader;
const NATIVE = !READER && typeof window !== 'undefined' && window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.kakuDB;
let mem = null;
function memDB() {
  const src = (typeof window !== 'undefined' && window.__kakuDB) || {};
  mem = { projects: new Map((src.projects || []).map(p => [p.id, p])), kv: new Map(Object.entries(src.kv || {})) };
  return mem;
}
/* アプリの控え（2026-12-17）：前は保存のたびに全部の案件（図面の線ごと）をまとめて送っていて、案件が増えると重かった。
 * 今は変わった案件・消した案件・設定だけ送る（アプリは案件ごとに別のファイルに書く）。
 * アプリがまだ前の形（全部で1つのファイル）の時と、バックアップで入れ替えた時だけ、全部を送り直す（reset）。
 * 3秒まとめて送るが、画面を閉じる・裏に回す時はすぐ送る（flushMirror。前は待つ間に閉じると最後の変更が控えに入らなかった） */
let mirrorT = null;
const dirty = { ids: new Set(), del: new Set(), kv: false, all: !!NATIVE && !(typeof window !== 'undefined' && window.__kakuDB && window.__kakuDB.v === 2) };
function mark(f) {
  if (!NATIVE) return;
  f(dirty);
  clearTimeout(mirrorT);
  mirrorT = setTimeout(flushMirror, 3000);
}
const markP = id => mark(d => { d.ids.add(id); d.del.delete(id); });
const markD = id => mark(d => { d.del.add(id); d.ids.delete(id); });
const markKV = () => mark(d => { d.kv = true; });
const markAll = () => mark(d => { d.all = true; });
let flushing = Promise.resolve();
export function flushMirror() {
  if (!NATIVE) return Promise.resolve();
  clearTimeout(mirrorT); mirrorT = null;
  flushing = flushing.then(sendMirror, sendMirror);
  return flushing;
}
async function sendMirror() {
  const all = dirty.all, ids = [...dirty.ids], del = [...dirty.del], kv = dirty.kv;
  if (!all && !ids.length && !del.length && !kv) return;
  dirty.all = false; dirty.ids.clear(); dirty.del.clear(); dirty.kv = false;
  try {
    if (all) {
      const x = await exportAll({ native: true });
      NATIVE.postMessage({ t: 'reset', projects: x.projects.map(p => ({ id: p.id, json: JSON.stringify(p) })), kv: JSON.stringify(x.kv) });
      return;
    }
    for (const id of del) NATIVE.postMessage({ t: 'd', id });
    for (const id of ids) {
      const p = await getProject(id);   // 分けて置いた図面の線も戻した形で送る（アプリの控えは今まで通り案件まるごと）
      NATIVE.postMessage(p ? { t: 'p', id, json: JSON.stringify(p) } : { t: 'd', id });
    }
    if (kv) NATIVE.postMessage({ t: 'kv', json: JSON.stringify(await kvAll(['syncDir'])) });
  } catch (e) {
    console.warn('アプリへの控えに失敗', e);
    /* 送れなかった分は次に送る */
    if (all) dirty.all = true;
    ids.forEach(id => { if (!dirty.del.has(id)) dirty.ids.add(id); });
    del.forEach(id => { if (!dirty.ids.has(id)) dirty.del.add(id); });
    if (kv) dirty.kv = true;
  }
}
export const usingMemory = () => !!mem;

let dbp = null;
function open() {
  if (dbp) return dbp;
  if (READER) { memDB(); return (dbp = Promise.resolve(null)); }
  dbp = new Promise((resolve, reject) => {
    if (!('indexedDB' in self)) { if (NATIVE) { resolve(null); memDB(); return; } reject(new Error('この端末では保存の機能（IndexedDB）が使えません。')); return; }
    let rq;
    try { rq = indexedDB.open(DB_NAME, DB_VER); } catch (e) { if (NATIVE) { memDB(); resolve(null); return; } reject(new Error('保存場所を開けませんでした：' + e.message)); return; }
    rq.onupgradeneeded = () => {
      const db = rq.result;
      if (!db.objectStoreNames.contains('projects')) db.createObjectStore('projects', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv');
      if (!db.objectStoreNames.contains('blobs')) db.createObjectStore('blobs');
    };
    rq.onsuccess = () => resolve(rq.result);
    rq.onerror = () => { if (NATIVE) { memDB(); resolve(null); return; } reject(new Error('保存場所を開けませんでした：' + (rq.error && rq.error.message))); };
    rq.onblocked = () => reject(new Error('別のタブでKAKUが開いています。ほかのタブを閉じてください。'));
  }).then(db => {
    /* ほかのタブが新しい版の保存場所を開こうとした時・閉じられた時は、次の保存で開き直す */
    if (db) { db.onversionchange = () => { try { db.close(); } catch (e) {} dbp = null; }; db.onclose = () => { dbp = null; }; }
    return db;
  }, e => { dbp = null; throw e; });   // 失敗を覚えたままにしない（前は一度失敗すると、読み直すまで全部の保存が失敗し続けた）
  return dbp;
}

/* メモリで動いている時の入れ物（IndexedDB の objectStore と同じ呼び方だけ用意する） */
const done = v => { const r = { result: v }; setTimeout(() => r.onsuccess && r.onsuccess()); return r; };
function memStore(name) {
  const M = mem[name];
  return {
    getAll: () => done([...M.values()]), get: k => done(M.get(k)), put: (v, k) => { M.set(k === undefined ? v.id : k, v); return done(k); }, delete: k => { M.delete(k); return done(); }, clear: () => { M.clear(); return done(); },
    openCursor: () => { const it = [...M.entries()]; let i = 0; const c = { result: null }; const step = () => setTimeout(() => { c.result = i < it.length ? { key: it[i][0], value: it[i][1], continue: () => { i++; step(); } } : null; c.onsuccess && c.onsuccess(); }); step(); return c; }
  };
}
function tx(store, mode, fn) {
  return open().then(db => !db ? Promise.resolve(fn(memStore(Array.isArray(store) ? store[0] : store), null)) : new Promise((resolve, reject) => {
    /* store に配列を渡すと、2つ目の入れ物（blobs）も同じ書き込みの中で使える（fn の2つ目の引数） */
    const names = Array.isArray(store) ? store : [store];
    const t = db.transaction(names, mode);
    const s = t.objectStore(names[0]), s2 = names[1] ? t.objectStore(names[1]) : null;
    let result;
    Promise.resolve(fn(s, s2)).then(r => { result = r; }, reject);
    t.oncomplete = () => resolve(result);
    t.onerror = () => reject(new Error(quotaMsg(t.error)));
    t.onabort = () => reject(new Error(quotaMsg(t.error)));
  }));
}
const quotaMsg = e => e && e.name === 'QuotaExceededError'
  ? '端末の保存容量がいっぱいです。バックアップを書き出してから、使わない案件や写真を消してください。'
  : '保存できませんでした：' + (e && e.message || '原因不明');
const req = r => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });

/* ---------- 図面の線を分けて置く（担当表6番・iPhoneで重い・2026-12-25） ----------
 * 何かを変えるたびに案件まるごとを書き直していた。線の多い図面では、案件の6〜7割が図面の線（drawing.plan.segs）と
 * 器具の絵（drawing.fixG）で、読み込んだ後はほとんど変わらない（C2：案件 7.6MB のうち 5.7MB）。
 * そこで、この2つは別の入れ物（blobs）に置き、中身が変わった時だけ書く。案件の記録には、何を分けたか（__split）と中身の印（__sig）だけ残す。
 * 読む時は元の形に戻して返すので、画面・同期・バックアップ・アプリの控えから見た案件の形は今までと同じ。
 * 分けていない記録（前の版で書いた物・バックアップから戻した物）は、そのまま読める。メモリで動いている時（IndexedDB が無い）は分けない */
export const SPLIT_FIELDS = [['drawing', 'plan', 'segs'], ['drawing', 'fixG'], ['drawing', 'plan', 'pdfImg']];   // pdfImg：元の図面の絵（2027-01-01）
const fkey = f => f.join('.');
const bkey = (id, f) => id + '\u0000' + fkey(f);
/* 中身の印：線は数を全部まぜた値（小数も1ビットまで見る）、文字は長さと全部の文字。同じ中身なら同じ印 */
const F64 = new Float64Array(1), U32 = new Uint32Array(F64.buffer);
export function sigOf(v) {
  let h1 = 0x811c9dc5, h2 = 0x01000193, n = 0;
  const mix = x => { h1 = Math.imul(h1 ^ x, 0x01000193) >>> 0; h2 = Math.imul(h2 ^ x, 0x5bd1e995) >>> 0; h2 ^= h2 >>> 13; n++; };
  const walk = x => {
    if (typeof x === 'number') { F64[0] = x; mix(U32[0]); mix(U32[1]); }
    else if (typeof x === 'string') { mix(0x5e + x.length); for (let i = 0; i < x.length; i++) mix(x.charCodeAt(i)); }
    else if (Array.isArray(x)) { mix(0xa0 + x.length); for (let i = 0; i < x.length; i++) walk(x[i]); }
    else if (x === null || x === undefined) mix(x === null ? 0xb1 : 0xb2);
    else if (typeof x === 'boolean') mix(x ? 0xb3 : 0xb4);
    else { const k = Object.keys(x).sort(); mix(0xc0 + k.length); k.forEach(key => { walk(key); walk(x[key]); }); }
  };
  walk(v);
  return h1.toString(36) + '.' + h2.toString(36) + '.' + n.toString(36);
}
/* 同じ物（同じ配列・同じ文字）の印は覚えておく。線の配列は読み込んだ後に中を書き換えず、変える時は新しい配列にする（project.js）。
 * 念のため、配列は長さと最初・最後の線も一緒に見て、違えば数え直す */
const SIGS = new WeakMap(); let lastStr = null, lastStrSig = '';
const edge = v => v.length + ':' + JSON.stringify(v[0]) + JSON.stringify(v[v.length - 1]);
function sigCached(v) {
  if (typeof v === 'string') { if (v === lastStr) return lastStrSig; lastStr = v; return (lastStrSig = sigOf(v)); }
  if (v && typeof v === 'object') { const c = SIGS.get(v), e = Array.isArray(v) ? edge(v) : ''; if (c && c.e === e) return c.sig; const sig = sigOf(v); SIGS.set(v, { e, sig }); return sig; }
  return sigOf(v);
}
const getIn = (o, f) => { let x = o; for (const k of f) { if (x == null || typeof x !== 'object') return undefined; x = x[k]; } return x; };
/* 案件を、記録（分けた所を抜いた物）と分けた中身に分ける。元の案件は変えない（抜く道すじだけ写す） */
export function splitRec(p) {
  const rec = { ...p }, parts = [];
  for (const f of SPLIT_FIELDS) {
    const v = getIn(p, f); if (v === undefined || v === null) continue;
    let o = rec;   // 道すじの入れ物は写す（前の道すじで写した物はそのまま写し直す。元の案件には触らない）
    for (let i = 0; i < f.length - 1; i++) { o[f[i]] = { ...o[f[i]] }; o = o[f[i]]; }
    o[f[f.length - 1]] = null;   // 場所だけ残す（戻した時に、項目の並びが元と同じになるように）
    parts.push({ f, v, sig: sigCached(v) });
  }
  if (parts.length) { rec.__split = parts.map(x => fkey(x.f)); rec.__sig = Object.fromEntries(parts.map(x => [fkey(x.f), x.sig])); }
  else { delete rec.__split; delete rec.__sig; }
  return { rec, parts };
}
/* 記録に分けた中身を戻す（get(key) は分けた中身を返す関数）。__split・__sig は消す */
export function joinRec(rec, got) {
  if (!rec || !rec.__split) return rec;
  const p = { ...rec }; delete p.__split; delete p.__sig;
  for (const k of rec.__split) {
    const f = k.split('.'), v = got[k];
    let o = p; for (let i = 0; i < f.length - 1; i++) { o[f[i]] = { ...(o[f[i]] || {}) }; o = o[f[i]]; }
    if (v === undefined) delete o[f[f.length - 1]]; else o[f[f.length - 1]] = v;
  }
  return p;
}
/* 書き込みの中で：分けて書く（中身の印が、今入っている記録の印と同じなら、分けた中身は書かない）。cur＝今入っている記録 */
function putSplit(s, b, p, cur, done, fail) {
  const { rec, parts } = splitRec({ ...p, dataVersion: DATA_VERSION });
  const old = (cur && cur.__sig) || {}, keep = new Set((rec.__split || []));
  for (const x of parts) if (old[fkey(x.f)] !== x.sig) b.put(x.v, bkey(p.id, x.f)).onerror = e => fail(e.target.error);
  /* 前は分けていたが、今は無い物（図面を消した時など）は消す */
  ((cur && cur.__split) || []).forEach(k => { if (!keep.has(k)) b.delete(p.id + '\u0000' + k); });
  const w = s.put(rec); w.onsuccess = () => done(); w.onerror = () => fail(w.error);
}
/* 書き込みの中で：記録を読んで、分けた中身を戻して返す */
function getJoined(s, b, id, done, fail) {
  const g = s.get(id);
  g.onsuccess = () => { const rec = g.result; if (!rec || !rec.__split || !b) { done(rec); return; }
    const got = {}; let left = rec.__split.length;
    rec.__split.forEach(k => { const r = b.get(id + '\u0000' + k); r.onsuccess = () => { got[k] = r.result; if (--left === 0) done(joinRec(rec, got)); }; r.onerror = () => fail(r.error); }); };
  g.onerror = () => fail(g.error);
}
const joinAll = (b, list) => new Promise((res, rej) => {
  if (!b) { res(list); return; }
  const out = list.slice(); let left = 1;
  const fin = () => { if (--left === 0) res(out); };
  list.forEach((rec, i) => { if (!rec || !rec.__split) return; const got = {};
    rec.__split.forEach(k => { left++; const r = b.get(rec.id + '\u0000' + k); r.onsuccess = () => { got[k] = r.result; out[i] = joinRec(rec, got); fin(); }; r.onerror = () => rej(r.error); }); });
  fin();
});

/* この画面が最後に読んだ・書いた時の updatedAt（案件 id ごと）。ほかのタブが書いた後かどうかを見分ける */
export const known = new Map();
const note = p => { if (p && p.id) known.set(p.id, p.updatedAt || 0); return p; };
export const listProjects = () => tx(['projects', 'blobs'], 'readonly', (s, b) => req(s.getAll()).then(L => joinAll(b, L || []))).then(L => { (L || []).forEach(note); return L; });
export const getProject = id => tx(['projects', 'blobs'], 'readonly', (s, b) => new Promise((res, rej) => getJoined(s, b, id, res, rej))).then(note);
export const putProject = p => tx(['projects', 'blobs'], 'readwrite', (s, b) => !b ? req(s.put({ ...p, dataVersion: DATA_VERSION })) : new Promise((res, rej) => {
  const g = s.get(p.id); g.onsuccess = () => putSplit(s, b, p, g.result, res, rej); g.onerror = () => rej(g.error);
})).then(r => { note(p); markP(p.id); return r; });
/* 保存の前に、入っている物がほかのタブ（画面）で新しくなっていないか確かめてから書く（1つの書き込みの中で）。
 * expect＝この画面が最後に読んだ・書いた時の updatedAt。入っている方が新しければ書かずに 'conflict' を返す */
export const putProjectIf = (p, expect = known.get(p.id)) => tx(['projects', 'blobs'], 'readwrite', (s, b) => new Promise((res, rej) => {
  /* 読んだ結果のすぐ後（同じ書き込みの中）で書く。Promise をはさむと書き込みが閉じる端末があるので、呼び返しの中で直に書く */
  const g = s.get(p.id);
  g.onsuccess = () => { const cur = g.result; if (cur && expect != null && (cur.updatedAt || 0) > expect) { res('conflict'); return; }
    if (b) { putSplit(s, b, p, cur, () => { note(p); res('ok'); }, rej); return; }
    const w = s.put({ ...p, dataVersion: DATA_VERSION }); w.onsuccess = () => { note(p); res('ok'); }; w.onerror = () => rej(w.error); };
  g.onerror = () => rej(g.error);
})).then(r => { if (r === 'ok') markP(p.id); return r; });
/* 分けた中身も一緒に消す */
const SPLIT_KEYS = SPLIT_FIELDS.map(fkey);
export const deleteProject = id => tx(['projects', 'blobs'], 'readwrite', (s, b) => { if (b) SPLIT_KEYS.forEach(k => b.delete(id + '\u0000' + k)); return req(s.delete(id)); }).then(r => { markD(id); return r; });
export const getKV = (k, d) => tx('kv', 'readonly', s => req(s.get(k))).then(v => v === undefined ? d : v);
export const setKV = (k, v) => tx('kv', 'readwrite', s => req(s.put(v, k))).then(r => { markKV(); return r; });

/* ブラウザに勝手に消されないように申請する（結果は設定画面に出す） */
export async function persist() {
  try {
    if (navigator.storage && navigator.storage.persist) {
      const already = await navigator.storage.persisted();
      return already || await navigator.storage.persist();
    }
  } catch (e) { /* 申請できない端末：設定画面に「申請できない」と出すため false を返す */ }
  return false;
}

export const uid = (p = '') => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

/* 今までのKAKU（localStorage）の案件を読み替える。元のデータは消さない（前の画面でも使えるように） */
export function convertOld(list) {
  if (!Array.isArray(list)) return [];
  const n = v => { const x = parseFloat(v); return Number.isFinite(x) ? x : 0; };
  return list.map(p => {
    const rooms = (p.rooms || []).map(r => {
      const free = !!(r.plan || n(r.area) > 0);
      /* 前のKAKUと同じ数え方になるように移す（落とすと壁・床の㎡が変わる）：
       *  ・ドア・窓を入れていない部屋：手で作った部屋は 1か所ずつ、図面の部屋は 0（前のKAKUの決まり）
       *  ・寸法を入れた窓（幅mm×高さmm×枚数）と、3Dで足した窓の面積
       *  ・図面から見つけて引いていたドア・開口（openL：[種類, 幅m, 面積㎡]）。案件で「引かない」にしていたら引かない
       *  ・寸法を足す・引く（L字・柱） */
      const unset = v => v === undefined || v === null || v === '';
      const def = r.plan ? 0 : 1;
      const windows = (Array.isArray(r.wins) ? r.wins : []).filter(w => n(w.w) > 0 && n(w.h) > 0 && n(w.n) > 0).map(w => ({ w: n(w.w), h: n(w.h), n: Math.max(1, Math.round(n(w.n))) }));
      if (n(r.win3A) > 0) windows.push({ w: 1000, h: Math.round(n(r.win3A) * 1000), n: 1 });
      const runs = (Array.isArray(r.openL) ? r.openL : []).filter(x => Array.isArray(x) && n(x[1]) > 0).map(x => ({ ty: x[0] === 'd' ? 'd' : 'g', len: n(x[1]) }));
      const parts = !free && Array.isArray(r.parts) ? r.parts.filter(x => x && n(x.w) > 0 && n(x.h) > 0).map(x => ({ s: n(x.s) < 0 ? -1 : 1, w: n(x.w), h: n(x.h), ...(x.k ? { k: x.k } : {}) })) : [];
      return {
        id: uid('r'), name: r.name || '部屋',
        shape: free ? 'free' : 'rect',
        w: free ? '' : n(r.w), d: free ? '' : n(r.h),
        area: free ? n(r.area) : '', perim: free ? n(r.peri) : '',
        h: n(r.ch) > 0 ? n(r.ch) : '', qty: Math.max(1, Math.round(n(r.qty) || 1)),
        doors: unset(r.door) ? def : Math.max(0, Math.round(n(r.door))), winCount: unset(r.win) ? def : Math.max(0, Math.round(n(r.win))), windows,
        ...(runs.length ? { openRuns: runs, ...(p.openAuto === false ? { openOff: true } : {}) } : {}),
        ...(parts.length ? { parts } : {})
      };
    });
    const lines = (p.items || []).map(it => ({
      id: uid('l'), name: it.desc || '', spec: '', unit: it.unit || '式', kind: 'other',
      qty: n(it.qty), price: n(it.price), cost: '', loss: '', sheet: 0, basis: null, cat: ''
    }));
    const now = Date.now();
    return {
      id: 'old-' + p.id, name: p.name || '名称未設定',
      customer: p.customer || '', address: p.address || '', person: p.person || '',
      number: p.number || '', expiry: p.expiry || '発行日より30日',
      overheadPct: n(p.overhead), profitPct: n(p.profit), discount: 0, taxRate: '',
      status: 'draft', rooms, lines, history: [], memo: '前のKAKUから引き継いだ案件です。図面から選んだ工事は前の画面で確かめてください。',
      createdAt: typeof p.id === 'number' ? p.id : now, updatedAt: now, migrated: true
    };
  });
}

/* 前のKAKU（localStorage）の案件をもう一度取り込む。同じ案件は上書き（id が old-○○ で同じになる） */
export async function reimportOld() {
  let raw = null;
  try { raw = localStorage.getItem(OLD_KEY); } catch (e) { throw new Error('前のKAKUのデータを読めませんでした：' + e.message); }
  if (!raw) return 0;
  const list = convertOld(JSON.parse(raw));
  for (const p of list) await putProject(p);
  return list.length;
}

export async function migrateOnce() {
  if (await getKV('migratedOld', false)) return 0;
  let raw = null;
  try { raw = localStorage.getItem(OLD_KEY); } catch (e) { raw = null; }
  let list = [];
  if (raw) {
    /* 読めない時は止めずに飛ばす（前は起動ごと止まり、今の案件も出なくなっていた）。1件ずつ移し、読めない案件だけ飛ばす */
    let arr = []; try { arr = JSON.parse(raw); } catch (e) { console.warn('前のKAKUのデータを読めませんでした', e); arr = []; }
    (Array.isArray(arr) ? arr : []).forEach(x => { try { list.push(...convertOld([x])); } catch (e) { console.warn('前のKAKUの案件を1件読めませんでした', e); } });
  }
  /* 前のKAKUの見本（新規案件・養生清掃・既存仕上げ撤去の初期値のまま）は引き継がない */
  list = list.filter(p => !(p.name === '新規案件' && !p.customer && p.lines.length === 2 && p.lines[0].name === '養生・清掃' && p.lines[0].price === 12000));
  for (const p of list) await putProject(p);
  await setKV('migratedOld', true);
  return list.length;
}

/* まるごとバックアップ */
/* 端末だけの物（保存先フォルダのつながり syncDir・同期の記録 syncState）は、バックアップに入れない。
 * フォルダのつながりは文字にすると {} に化け、戻すとフォルダの同期が選び直すまで使えなくなっていた。アプリの控え（native）は同じ端末なので syncState は残す */
const DEVICE_ONLY = ['syncDir', 'syncState'];
async function kvAll(skip) {
  const kv = {};
  await tx('kv', 'readonly', s => new Promise((res, rej) => {
    const c = s.openCursor();
    c.onsuccess = () => { const cur = c.result; if (cur) { if (!skip.includes(cur.key)) kv[cur.key] = cur.value; cur.continue(); } else res(); };
    c.onerror = () => rej(c.error);
  }));
  return kv;
}
export async function exportAll(opt = {}) {
  const projects = await listProjects();
  const kv = await kvAll(opt.native ? ['syncDir'] : DEVICE_ONLY);
  return { app: 'KAKU', dataVersion: DATA_VERSION, exportedAt: new Date().toISOString(), projects, kv };
}

/* 前のKAKUのバックアップの中の案件（今の形に直した物）。前のKAKUの物でなければ null */
export function oldProjects(obj) {
  /* 前のKAKUの「まるごとバックアップ」（kind:'backup'、data に localStorage の中身） */
  if (obj && obj.app === 'KAKU' && obj.kind === 'backup' && obj.data) {
    let arr;
    try { arr = JSON.parse(obj.data[OLD_KEY] || obj.data['kaku-estimate-v1'] || '[]'); }   // この試し場の前のKAKU（kaku-generation-v1）と、KAKU 本体（kaku-estimate-v1）のどちらも
    catch (e) { throw new Error('前のKAKUのバックアップの中身を読めませんでした。'); }
    return convertOld(arr);
  }
  return Array.isArray(obj) ? convertOld(obj) : null;
}
/* skip：入れない案件の id（前のKAKUの物だけ。もう取り込んで、こちらで直してある案件を残す時） */
export async function importAll(obj, mode = 'merge', skip = null) {
  const old = oldProjects(obj);
  if (old) { const L = old.filter(p => !(skip && skip.has(p.id))); for (const p of L) await putProject(p); return L.length; }
  if (!obj || obj.app !== 'KAKU' || !Array.isArray(obj.projects)) throw new Error('KAKUのバックアップファイルではありません。');
  /* 先に全部の案件の形を確かめる。おかしい物があれば、何も書かずに止める */
  const bad = obj.projects.findIndex(p => !p || typeof p !== 'object' || typeof p.id !== 'string' || !p.id || (p.rooms != null && !Array.isArray(p.rooms)) || (p.lines != null && !Array.isArray(p.lines)));
  if (bad >= 0) throw new Error(`バックアップの ${bad + 1} 件目の案件が壊れているので、読み込みをやめました（今の案件はそのままです）。`);
  /* 入れ替える・足すは、1つの書き込みでまとめて行う。途中で失敗したら全部取り消され、今の案件はそのまま残る（前は先に全部消してから1件ずつ書いていた） */
  const n = await tx(['projects', 'blobs'], 'readwrite', (s, b) => { const R = []; if (mode === 'replace') { R.push(req(s.clear())); if (b) R.push(req(b.clear())); }   // 頼みはすぐに全部出す（順番に実行される）
    /* バックアップの案件は分けずにそのまま書く（次に保存した時に分かれる）。同じ案件の前の分けた中身は消す */
    obj.projects.forEach(p => { note(p); if (b && mode !== 'replace') SPLIT_KEYS.forEach(k => R.push(req(b.delete(p.id + '\u0000' + k)))); const q = { ...p, dataVersion: DATA_VERSION }; delete q.__split; delete q.__sig; R.push(req(s.put(q))); }); return Promise.all(R).then(() => obj.projects.length); });
  if (mode === 'replace') markAll(); else obj.projects.forEach(p => markP(p.id));
  for (const [k, v] of Object.entries(obj.kv || {})) if (k !== 'migratedOld' && !DEVICE_ONLY.includes(k)) await setKV(k, v);
  return n;
}
/* iPhoneアプリ：IndexedDB が空なのにアプリのファイルに前回の中身がある時（アプリの更新でブラウザ側の保存が消えた時など）は戻す */
export async function restoreFromApp() {
  if (!NATIVE || mem) return 0;
  const src = window.__kakuDB;
  if (!src || !Array.isArray(src.projects) || !src.projects.length) return 0;
  if ((await listProjects()).length) return 0;
  for (const p of src.projects) await putProject(p);
  for (const [k, v] of Object.entries(src.kv || {})) await setKV(k, v);
  return src.projects.length;
}
