// 내 컴퓨터의 CSV 파일(예: 구글 시트에서 파일 → 다운로드 → CSV)을 읽습니다. 네트워크를 쓰지 않습니다.
// 옵션: { "adapter": "csv", "file": "personal/quotes.csv" }  머리글은 gsheet 어댑터와 같습니다.
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { rowsToQuotes } from './gsheet.mjs';

export function parseCsv(text) {
  const rows = [];
  let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') q = false;
      else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === ',') { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((c) => c.trim() !== ''));
}

export default {
  id: 'csv',
  name: '내 CSV 파일',
  terms: null,
  async fetchQuotes({ options, root }) {
    if (!options.file) throw new Error('file이 필요합니다');
    const text = await readFile(resolve(root, options.file), 'utf8');
    return rowsToQuotes(parseCsv(text.replace(/^\uFEFF/, '')));
  }
};
