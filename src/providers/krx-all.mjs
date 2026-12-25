// 공공데이터포털(금융위원회) 승인된 서비스로 받을 수 있는 한국거래소 상장 자료를 최대한 넓게 받습니다.
//  - 지수시세정보: 주가지수 전체(지수 이름 없이 날짜로 조회), 채권지수, 파생상품지수
//  - 증권상품시세정보: ETF 전체, ETN, ELW
// 모두 공공누리 제1유형(출처표시). KRX 정보데이터시스템·KRX Open API 자료는 약관상 제3자 제공·게시가 막혀 있어 쓰지 않습니다.
import { extractItems, getWithFallback, normalizeServiceKey } from './datagokr.mjs';

const toNum = (v) => {
  if (v == null || v === '') return null;
  const n = Number(String(v).replace(/,/g, ''));
  return Number.isFinite(n) ? n : null;
};
const ymd = (d) => d.toISOString().slice(0, 10).replace(/-/g, '');
const first = (item, keys) => {
  for (const k of keys) if (item[k] != null && item[k] !== '') return item[k];
  return null;
};

/** 지수 한 줄. 채권·파생 지수는 필드 이름이 달라 후보를 차례로 봅니다. */
export function normalizeAnyIndex(item, kind) {
  return {
    kind,
    group: first(item, ['idxCsf', 'idxCsfNm', 'bssIdxClss']) ?? '',
    name: first(item, ['idxNm', 'bssIdxIdxNm', 'itmsNm']) ?? '',
    date: item.basDt ?? null,
    close: toNum(first(item, ['clpr', 'totBnfIdxClpr', 'clprIdx', 'idxVal'])),
    change: toNum(first(item, ['vs', 'totBnfIdxVs', 'vsIdx'])),
    changePct: toNum(first(item, ['fltRt', 'totBnfIdxFltRt']))
  };
}

/** ETF·ETN·ELW 한 줄 */
export function normalizeProduct(item, kind) {
  return {
    kind,
    code: String(item.srtnCd ?? '').replace(/^A/, ''),
    name: item.itmsNm ?? '',
    base: first(item, ['bssIdxIdxNm', 'idxIdxNm', 'ulyItmsNm', 'bssAstNm']) ?? '',
    date: item.basDt ?? null,
    close: toNum(item.clpr),
    changePct: toNum(item.fltRt),
    volume: toNum(item.trqu),
    turnover: toNum(item.trPrc),
    marketCap: toNum(first(item, ['mrktTotAmt', 'lstgMrktTotAmt'])),
    netAssets: toNum(item.nPptTotAmt),
    expiry: first(item, ['expDt', 'xpirDt', 'lstTrdDt']),
    strike: toNum(first(item, ['exerPrc', 'exrcPrc']))
  };
}

/** 가장 최근 영업일의 한 종류 전체 (없으면 하루씩 거슬러 올라감) */
async function fetchAllLatest({ serviceKey, config, kind, fetchImpl, today, maxPages = 20, log }) {
  for (let i = 0; i < (config.lookbackDays ?? 10); i++) {
    const d = new Date(today.getTime() - i * 86400000);
    const all = [];
    for (let page = 1; page <= maxPages; page++) {
      const json = await getWithFallback(fetchImpl, kind, config, {
        serviceKey: normalizeServiceKey(serviceKey), resultType: 'json', numOfRows: 1000, pageNo: page, basDt: ymd(d)
      });
      const { items, totalCount } = extractItems(json);
      all.push(...items);
      if (items.length === 0 || all.length >= totalCount) break;
    }
    if (all.length) {
      log?.(`  ${kind}: ${all.length}개 (${ymd(d)}), 필드 ${Object.keys(all[0]).join(',')}`);
      return all;
    }
  }
  return [];
}

export async function fetchKrxAll({ serviceKey, config, fetchImpl = fetch, today = new Date(), log = () => {} }) {
  const out = { indices: [], etf: [], etn: [], elw: [], errors: [] };
  const parts = [
    ['index', (r) => out.indices.push(...r.map((x) => normalizeAnyIndex(x, '주가'))), 5],
    ['bondIndex', (r) => out.indices.push(...r.map((x) => normalizeAnyIndex(x, '채권'))), 5],
    ['derivIndex', (r) => out.indices.push(...r.map((x) => normalizeAnyIndex(x, '파생'))), 5],
    ['etf', (r) => out.etf.push(...r.map((x) => normalizeProduct(x, 'ETF'))), 5],
    ['etn', (r) => out.etn.push(...r.map((x) => normalizeProduct(x, 'ETN'))), 5],
    ['elw', (r) => out.elw.push(...r.map((x) => normalizeProduct(x, 'ELW'))), 20]
  ];
  for (const [kind, add, maxPages] of parts) {
    if (!(config[`${kind}Endpoints`]?.length)) continue;
    try {
      add(await fetchAllLatest({ serviceKey, config, kind, fetchImpl, today, maxPages, log }));
    } catch (err) {
      out.errors.push({ kind, error: err.message });
      log(`  ! ${kind}: ${err.message}`);
    }
  }
  out.indices = out.indices.filter((x) => x.name && x.close != null);
  for (const k of ['etf', 'etn', 'elw']) out[k] = out[k].filter((x) => x.code && x.close != null);
  return out;
}
