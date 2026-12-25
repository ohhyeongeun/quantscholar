// 내 구글 스프레드시트의 GOOGLEFINANCE 현재값을 Google Sheets API로 읽습니다.
// 구글 안내상 GOOGLEFINANCE의 과거 시세는 Sheets API로 꺼낼 수 없으므로 현재값만 씁니다.
// 옵션: { "adapter": "gsheet", "sheetId": "…", "apiKey": "…", "range": "시세!A1:F100" }
// 시트 첫 줄은 머리글: 심볼 | 이름 | 가격 | 변동률 | 변동 | 통화  (이름 이후는 없어도 됩니다)
import { looseNumber } from '../contract.mjs';

const HEAD = {
  symbol: /^(심볼|종목|티커|symbol|ticker)$/i,
  name: /^(이름|종목명|name)$/i,
  price: /^(가격|현재가|price)$/i,
  changePct: /^(변동률|등락률|changepct|change%)$/i,
  change: /^(변동|등락|change)$/i,
  currency: /^(통화|currency)$/i,
  time: /^(시각|시간|tradetime|time)$/i
};

export function rowsToQuotes(values) {
  if (!Array.isArray(values) || values.length < 2) return [];
  const head = values[0].map((v) => String(v ?? '').trim());
  const col = {};
  for (const [k, re] of Object.entries(HEAD)) {
    const i = head.findIndex((x) => re.test(x));
    if (i >= 0) col[k] = i;
  }
  if (col.symbol == null || col.price == null) throw new Error('머리글에 심볼과 가격 칸이 필요합니다');
  return values.slice(1).map((r) => ({
    symbol: String(r[col.symbol] ?? '').trim(),
    name: col.name != null ? String(r[col.name] ?? '').trim() || undefined : undefined,
    price: looseNumber(r[col.price]),
    changePct: col.changePct != null ? looseNumber(r[col.changePct]) : null,
    change: col.change != null ? looseNumber(r[col.change]) : null,
    currency: col.currency != null ? String(r[col.currency] ?? '').trim() || undefined : undefined,
    time: col.time != null ? String(r[col.time] ?? '').trim() || undefined : undefined
  }));
}

export default {
  id: 'gsheet',
  name: '내 구글 시트 (GOOGLEFINANCE 현재값)',
  terms: 'https://support.google.com/docs/answer/3093281',
  async fetchQuotes({ options, fetchImpl = fetch }) {
    if (!options.sheetId || !options.apiKey) throw new Error('sheetId와 apiKey가 필요합니다');
    const range = encodeURIComponent(options.range ?? 'A1:G200');
    const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(options.sheetId)}/values/${range}`;
    const res = await fetchImpl(url, { headers: { 'X-Goog-Api-Key': options.apiKey }, signal: AbortSignal.timeout(15000) });
    if (!res.ok) throw new Error(`HTTP ${res.status} (시트가 '링크가 있는 모든 사용자: 뷰어'로 공유됐는지, API 키에 Sheets API가 켜졌는지 확인하세요)`);
    return rowsToQuotes((await res.json()).values);
  }
};
