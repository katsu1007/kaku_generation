/* 単価マスターの CSV を読む部品（画面に触らない） */

/* ファイルの中身を文字にする。Excel で「CSV」に保存すると Shift_JIS になる（書き出した時は UTF-8）。
 * UTF-8 として読めない時は Shift_JIS で読む（前は文字化けして「見出しが必要です」と出ていた。2026-12-30） */
export function csvText(buf) {
  const u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  try { return new TextDecoder('utf-8', { fatal: true }).decode(u8); } catch (e) { return new TextDecoder('shift_jis').decode(u8); }
}
/* 単価の欄。空なら null（変えない。前は 0 円にしていた）、数字でなければ NaN */
export const csvPrice = v => { const t = String(v == null ? '' : v).normalize('NFKC').replace(/[,¥\\円\s]/g, ''); return t ? Number(t) : null; };
export function parseCsv(text) {
  const rows = []; let row = [], f = '', q = false;
  text = text.replace(/^﻿/, '');
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"' && text[i + 1] === '"') { f += '"'; i++; } else if (c === '"') q = false; else f += c; }
    else if (c === '"') q = true; else if (c === ',') { row.push(f); f = ''; } else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(f); rows.push(row); row = []; f = ''; } else f += c;
  }
  if (f || row.length) { row.push(f); rows.push(row); }
  return rows.filter(r => r.some(x => x.trim()));
}
