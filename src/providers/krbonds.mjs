// 한국거래소 채권 하루 시세 (공공데이터포털 금융위원회 채권시세정보, 공공누리 제1유형).
// 주식시세와 같은 인증키를 쓰지만 포털에서 이 서비스를 따로 활용 신청해야 합니다. 신청 전에는 조용히 건너뜁니다.
import { extractItems, getWithFallback, normalizeServiceKey } from './datagokr.mjs';

const num = (v) => {
  if (v == null || v === '') return null;
  const n = Number(String(v).replace(/,/g, ''));
  return Number.isFinite(n) ? n : null;
};
const ymd = (d) => d.toISOString().slice(0, 10).replace(/-/g, '');

export function normalizeKrBond(x) {
  return {
    code: x.srtnCd ?? x.isinCd ?? '', name: x.itmsNm ?? '', market: x.mrktCtg ?? '', term: num(x.xpYrCnt), kind: x.itmsCtg ?? '',
    date: x.basDt ?? null, price: num(x.clprPrc), change: num(x.clprVs), yield: num(x.clprBnfRt), volume: num(x.trqu), turnover: num(x.trPrc)
  };
}

export async function fetchKrBonds({ serviceKey, config, fetchImpl = fetch, today = new Date(), max = 300 }) {
  for (let i = 0; i < (config.lookbackDays ?? 10); i++) {
    const d = new Date(today.getTime() - i * 86400000);
    const all = [];
    for (let page = 1; page <= 10; page++) {
      const { items, totalCount } = extractItems(await getWithFallback(fetchImpl, 'bond', config, { serviceKey: normalizeServiceKey(serviceKey), resultType: 'json', numOfRows: 1000, pageNo: page, basDt: ymd(d) }));
      all.push(...items);
      if (!items.length || all.length >= totalCount) break;
    }
    const rows = all.map(normalizeKrBond).filter((b) => b.name && b.price > 0 && b.yield != null && b.turnover > 0);
    if (rows.length) return rows.sort((a, b) => b.turnover - a.turnover).slice(0, max);
  }
  return [];
}
