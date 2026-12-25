// 공공데이터포털 금융위원회 증권상품시세정보(ETF). 미국 지수를 따르는 국내 상장 ETF로 미국 시장을 보여 줍니다.
// 해외 시세 서비스의 무료 요금제는 공개 웹사이트 표시를 허용하지 않아서, 공공누리 제1유형(출처표시)인 이 자료를 씁니다.
// 원화 가격이며 환율과 운용 보수가 섞여 미국 지수와 똑같이 움직이지는 않습니다.
import { endpointCandidates, extractItems, normalizeServiceKey, getWithFallback } from './datagokr.mjs';

const toNum = (v) => {
  if (v == null || v === '') return null;
  const n = Number(String(v).replace(/,/g, ''));
  return Number.isFinite(n) ? n : null;
};
const ymd = (d) => d.toISOString().slice(0, 10).replace(/-/g, '');

export function normalizeEtf(item) {
  return {
    code: String(item.srtnCd ?? '').replace(/^A/, ''),
    name: item.itmsNm ?? '',
    index: item.bssIdxIdxNm ?? null,
    market: 'US',
    currency: 'KRW',
    date: item.basDt ?? null,
    close: toNum(item.clpr),
    change: toNum(item.vs),
    changePct: toNum(item.fltRt),
    volume: toNum(item.trqu),
    turnover: toNum(item.trPrc),
    marketCap: toNum(item.mrktTotAmt),
    netAssets: toNum(item.nPptTotAmt)
  };
}

// 가장 최근 영업일의 전체 ETF
export async function fetchLatestEtfs({ serviceKey, config, fetchImpl = fetch, today = new Date() }) {
  for (let i = 0; i < (config.lookbackDays ?? 10); i++) {
    const d = new Date(today.getTime() - i * 86400000);
    const all = [];
    for (let page = 1; page <= 5; page++) {
      const json = await getWithFallback(fetchImpl, 'etf', config, {
        serviceKey: normalizeServiceKey(serviceKey), resultType: 'json', numOfRows: 1000, pageNo: page, basDt: ymd(d)
      });
      const { items, totalCount } = extractItems(json);
      all.push(...items);
      if (items.length === 0 || all.length >= totalCount) break;
    }
    if (all.length) return all.map(normalizeEtf).filter((e) => e.code && e.close != null);
  }
  return [];
}

// 규칙(이름 패턴)마다 순자산이 가장 큰 ETF 하나를 고릅니다.
export function pickEtfs(etfs, slots, exclude) {
  const bad = exclude ? new RegExp(exclude) : null;
  const used = new Set();
  const out = [];
  for (const slot of slots) {
    const re = new RegExp(slot.pattern);
    const best = etfs
      .filter((e) => re.test(e.name) && !(bad && bad.test(e.name)) && !used.has(e.code))
      .sort((a, b) => (b.netAssets ?? b.marketCap ?? 0) - (a.netAssets ?? a.marketCap ?? 0))[0];
    if (best) {
      used.add(best.code);
      out.push({ ...best, slot: slot.label });
    }
  }
  return out;
}

// ETF 하나의 최근 종가 (오래된 것 → 최근)
export async function fetchEtfCloses({ serviceKey, config, code, fetchImpl = fetch, today = new Date() }) {
  const begin = new Date(today.getTime() - (config.historyDays ?? 90) * 86400000);
  const json = await getWithFallback(fetchImpl, 'etf', config, {
    serviceKey: normalizeServiceKey(serviceKey), resultType: 'json', numOfRows: 200, pageNo: 1,
    likeSrtnCd: code, beginBasDt: ymd(begin), endBasDt: ymd(new Date(today.getTime() + 86400000))
  });
  return extractItems(json).items
    .map(normalizeEtf)
    .filter((r) => r.code === code && r.close != null)
    .sort((a, b) => String(a.date).localeCompare(String(b.date)))
    .map((r) => r.close);
}

export { endpointCandidates };
