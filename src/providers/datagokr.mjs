// 공공데이터포털(data.go.kr) 금융위원회 주식시세정보·지수시세정보.
// 무료 인증키가 필요합니다. 하루 한 번(전 영업일 기준) 갱신되는 확정 종가입니다.

const toNum = (v) => {
  if (v == null || v === '') return null;
  const n = Number(String(v).replace(/,/g, ''));
  return Number.isFinite(n) ? n : null;
};

// 응답 모양: { response: { header: { resultCode }, body: { items: { item: [...] | {...} }, totalCount } } }
export function extractItems(json) {
  const header = json?.response?.header;
  if (header && header.resultCode && header.resultCode !== '00') {
    throw new Error(`공공데이터포털 오류 ${header.resultCode}: ${header.resultMsg ?? ''}`.trim());
  }
  const raw = json?.response?.body?.items?.item;
  if (!raw) return { items: [], totalCount: toNum(json?.response?.body?.totalCount) ?? 0 };
  return { items: Array.isArray(raw) ? raw : [raw], totalCount: toNum(json.response.body.totalCount) ?? 0 };
}

export function normalizeStock(item) {
  return {
    code: String(item.srtnCd ?? '').replace(/^A/, ''),
    isin: item.isinCd ?? null,
    name: item.itmsNm ?? '',
    market: item.mrktCtg ?? null,
    date: item.basDt ?? null,
    close: toNum(item.clpr),
    change: toNum(item.vs),
    changePct: toNum(item.fltRt),
    open: toNum(item.mkp),
    high: toNum(item.hipr),
    low: toNum(item.lopr),
    volume: toNum(item.trqu),
    turnover: toNum(item.trPrc),
    shares: toNum(item.lstgStCnt),
    marketCap: toNum(item.mrktTotAmt)
  };
}

export function normalizeIndex(item) {
  return {
    name: item.idxNm ?? '',
    date: item.basDt ?? null,
    close: toNum(item.clpr),
    change: toNum(item.vs),
    changePct: toNum(item.fltRt)
  };
}

function ymd(d) {
  return d.toISOString().slice(0, 10).replace(/-/g, '');
}

async function getJson(fetchImpl, url) {
  let res;
  let text;
  try {
    res = await fetchImpl(url, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(60000) });
    text = await res.text();
  } catch (err) {
    // 응답을 받지 못한 오류. 원인 코드만 남기고 주소(인증키)는 남기지 않습니다.
    const code = err.cause?.code ?? (err.name === 'TimeoutError' ? '60초 안에 답이 없음' : null);
    throw Object.assign(new Error(`포털에 연결하지 못했습니다: ${err.message}${code ? ` (${code})` : ''}`), { retryable: true });
  }
  if (!res.ok) {
    // 응답 본문 앞부분만 남깁니다(인증키가 담긴 주소는 남기지 않음).
    const detail = text.replace(/\s+/g, ' ').slice(0, 200);
    throw Object.assign(new Error(`HTTP ${res.status} (${url.split('?')[0]}) ${detail}`.trim()), { retryable: [502, 503, 504].includes(res.status) });
  }
  try {
    return JSON.parse(text);
  } catch {
    // 키가 틀리면 XML 오류가 올 때가 많습니다.
    const msg = text.match(/<returnAuthMsg>([^<]*)</)?.[1] ?? text.slice(0, 120);
    throw new Error(`JSON이 아닌 응답: ${msg}`);
  }
}

// GitHub 서버에서 포털로 가는 연결이 가끔 끊깁니다. 연결 실패와 502~504만 쉬었다가 다시 시도합니다(키 오류는 바로 멈춤).
// 끝까지 실패하면 3분 동안은 한 번씩만 물어, 포털이 멈췄을 때 전체 갱신이 끝없이 길어지지 않게 합니다.
const PAUSE_MS = 180000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export function createRetry({ now = Date.now, wait = sleep } = {}) {
  let pausedUntil = 0;
  return async (fn, delays = []) => {
    for (let i = 0; ; i++) {
      try {
        const out = await fn();
        pausedUntil = 0;
        return out;
      } catch (err) {
        if (!err.retryable || now() < pausedUntil) throw err;
        if (i >= delays.length) {
          if (delays.length) pausedUntil = now() + PAUSE_MS;
          throw err;
        }
        await wait(delays[i]);
      }
    }
  };
}
const retry = createRetry();

// 포털은 Encoding 키(%2B 같은 글자가 든 것)와 Decoding 키를 함께 줍니다.
// 어느 쪽을 넣어도 한 번만 인코딩되도록 Encoding 키는 먼저 풀어 둡니다.
export function normalizeServiceKey(key) {
  const k = String(key ?? '').trim();
  if (!/%[0-9A-Fa-f]{2}/.test(k)) return k;
  try { return decodeURIComponent(k); } catch { return k; }
}

function buildUrl(endpoint, params) {
  const u = new URL(endpoint);
  for (const [k, v] of Object.entries(params)) if (v != null) u.searchParams.set(k, String(v));
  return u.toString();
}

// 포털이 서비스 판(V2, V3)과 기능 이름(getStockPriceInfo, getStockPriceInfo_V3)을 바꿔 왔습니다.
// 후보 주소를 차례로 시험해 "서비스가 없음"(NO_OPENAPI_SERVICE_ERROR)이 아닌 첫 주소를 씁니다.
const chosen = new Map();
export function endpointCandidates(config, kind) {
  const list = config[`${kind}Endpoints`] ?? [];
  const one = config[`${kind}Endpoint`];
  return [...new Set([...(one ? [one] : []), ...list])];
}
export async function getWithFallback(fetchImpl, kind, config, params) {
  const key = `${kind}|${endpointCandidates(config, kind).join(',')}`;
  const cands = chosen.has(key) ? [chosen.get(key)] : endpointCandidates(config, kind);
  let lastErr;
  for (const ep of cands) {
    try {
      const json = await retry(() => getJson(fetchImpl, buildUrl(ep, params)), config.retryDelaysMs);
      chosen.set(key, ep);
      return json;
    } catch (err) {
      lastErr = err;
      if (!/NO_OPENAPI_SERVICE|HTTP 404|SERVICE_KEY_IS_NOT_REGISTERED/.test(err.message)) throw err;
    }
  }
  throw lastErr ?? new Error('공공데이터포털 주소 후보가 없습니다');
}

// 가장 최근 영업일의 전 종목 시세를 가져옵니다. 오늘부터 하루씩 거슬러 올라가며 찾습니다.
export async function fetchLatestStocks({ serviceKey, config, fetchImpl = fetch, today = new Date() }) {
  const lookback = config.lookbackDays ?? 10;
  for (let i = 0; i < lookback; i++) {
    const d = new Date(today.getTime() - i * 86400000);
    const all = [];
    let page = 1;
    for (;;) {
      const json = await getWithFallback(fetchImpl, 'stock', config, {
        serviceKey: normalizeServiceKey(serviceKey),
        resultType: 'json',
        numOfRows: 1000,
        pageNo: page,
        basDt: ymd(d)
      });
      const { items, totalCount } = extractItems(json);
      all.push(...items);
      if (items.length === 0 || all.length >= totalCount) break;
      page += 1;
      if (page > 10) break;
    }
    if (all.length) return all.map(normalizeStock).filter((s) => s.code && s.close != null);
  }
  return [];
}

// 지수 하나의 최근 기록 (오래된 것 → 최근 순)
export async function fetchIndexHistory({ serviceKey, config, name, fetchImpl = fetch, today = new Date() }) {
  const begin = new Date(today.getTime() - (config.historyDays ?? 90) * 86400000);
  const json = await getWithFallback(fetchImpl, 'index', config, {
    serviceKey: normalizeServiceKey(serviceKey),
    resultType: 'json',
    numOfRows: 500,
    pageNo: 1,
    idxNm: name,
    beginBasDt: ymd(begin),
    endBasDt: ymd(new Date(today.getTime() + 86400000))
  });
  const { items } = extractItems(json);
  return items
    .map(normalizeIndex)
    .filter((r) => r.name === name && r.close != null)
    .sort((a, b) => String(a.date).localeCompare(String(b.date)));
}

// 종목 하나의 최근 일별 종가 (오래된 것 → 최근). 위험 화면(포트폴리오 위험)에 씁니다.
export async function fetchStockCloses({ serviceKey, config, code, days = 380, fetchImpl = fetch, today = new Date() }) {
  const begin = new Date(today.getTime() - days * 86400000);
  const json = await getWithFallback(fetchImpl, 'stock', config, {
    serviceKey: normalizeServiceKey(serviceKey),
    resultType: 'json',
    numOfRows: 400,
    pageNo: 1,
    likeSrtnCd: code,
    beginBasDt: ymd(begin),
    endBasDt: ymd(new Date(today.getTime() + 86400000))
  });
  return extractItems(json).items
    .map(normalizeStock)
    .filter((r) => r.code === code && r.close != null && r.date)
    .sort((a, b) => String(a.date).localeCompare(String(b.date)))
    .map((r) => ({ date: r.date, close: r.close }));
}
