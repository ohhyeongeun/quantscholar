// 미국에 상장된 세계 기업의 종가. SEC가 공개하는 결제 불이행(fails-to-deliver) 파일에 적힌 "전날 종가"를 씁니다.
//   https://www.sec.gov/data-research/sec-markets-data/fails-deliver-data
// 전반월 자료는 그달 말, 후반월 자료는 다음 달 15일쯤 나오므로 2주에서 한 달쯤 늦습니다. 불이행이 없던 날은 값이 빕니다.
// SEC는 자동 접속에 연락처를 밝히라고 합니다. SEC_USER_AGENT("이름 연락처")가 있을 때만 받습니다.
import { inflateRawSync } from 'node:zlib';

export const FTD_URL = 'https://www.sec.gov/data-research/sec-markets-data/fails-deliver-data';
const BASE = 'https://www.sec.gov/files/data/fails-deliver-data/cnsfails';
const MAX_BYTES = 60e6;

/** ZIP 안 첫 파일의 글자 */
export function unzipFirst(buf) {
  let end = buf.length - 22;
  while (end >= 0 && buf.readUInt32LE(end) !== 0x06054b50) end--;
  if (end < 0) throw new Error('ZIP 파일이 아닙니다');
  const dirAt = buf.readUInt32LE(end + 16);
  if (buf.readUInt32LE(dirAt) !== 0x02014b50) throw new Error('ZIP 목록을 읽지 못했습니다');
  const method = buf.readUInt16LE(dirAt + 10);
  const size = buf.readUInt32LE(dirAt + 20);
  const at = buf.readUInt32LE(dirAt + 42);
  const start = at + 30 + buf.readUInt16LE(at + 26) + buf.readUInt16LE(at + 28);
  const data = buf.subarray(start, start + size);
  if (method !== 0 && method !== 8) throw new Error(`모르는 압축 방식 ${method}`);
  return (method === 8 ? inflateRawSync(data, { maxOutputLength: MAX_BYTES }) : data).toString('latin1');
}

/** 파일 글자 → Map(종목 → [[날짜, 종가]]). 적힌 값은 전날 종가라, 날짜를 앞 결제일로 옮깁니다. */
export function parseFails(texts, tickers) {
  const want = new Set(tickers);
  const days = new Set();
  const rows = [];
  for (const line of texts.join('\n').split('\n')) {
    const [date, , symbol, , , price] = line.split('|');
    if (!/^\d{8}$/.test(date ?? '')) continue;
    days.add(date);
    if (want.has(symbol) && Number(price) > 0) rows.push([date, symbol, Number(price)]);
  }
  const order = [...days].sort();
  const before = new Map(order.map((d, i) => [d, order[i - 1]]));
  const out = new Map();
  for (const [date, symbol, price] of rows.sort((a, b) => a[0].localeCompare(b[0]))) {
    const d = before.get(date);
    if (!d) continue;
    if (!out.has(symbol)) out.set(symbol, []);
    out.get(symbol).push([`${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6)}`, price]);
  }
  return out;
}

/** 최근 반달 묶음 이름: 202611b, 202611a, … */
export function halfMonths(today, n = 6) {
  const out = [];
  let [y, m, half] = [today.getUTCFullYear(), today.getUTCMonth() + 1, today.getUTCDate() > 15 ? 'b' : 'a'];
  while (out.length < n) {
    out.push(`${y}${String(m).padStart(2, '0')}${half}`);
    if (half === 'b') half = 'a';
    else {
      half = 'b';
      if (--m === 0) [y, m] = [y - 1, 12];
    }
  }
  return out;
}

export async function fetchUsListed({ companies, userAgent, fetchImpl = fetch, today = new Date(), files = 2 }) {
  const texts = [];
  for (const id of halfMonths(today)) {
    const res = await fetchImpl(`${BASE}${id}.zip`, { headers: { 'User-Agent': userAgent }, signal: AbortSignal.timeout(60000) });
    if (res.status === 404) continue; // 아직 나오지 않은 반달
    if (!res.ok) throw new Error(`SEC HTTP ${res.status}`);
    texts.push(unzipFirst(Buffer.from(await res.arrayBuffer())));
    if (texts.length === files) break;
  }
  const prices = parseFails(texts, companies.map((c) => c.ticker));
  const items = companies.flatMap((c) => {
    const p = prices.get(c.ticker);
    if (!p) return [];
    const [date, close] = p.at(-1);
    return [{ ...c, date, close, from: p[0][0], change: p.length > 1 ? close / p[0][1] - 1 : null, spark: p.map((x) => x[1]) }];
  });
  return items.length ? { date: items.map((x) => x.date).sort().at(-1), items } : null;
}
