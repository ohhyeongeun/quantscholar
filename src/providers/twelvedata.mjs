// Twelve Data (무료 키: 분당 8회, 하루 800회). 미국 ETF·종목의 일봉을 가져옵니다.

const toNum = (v) => {
  const n = Number(v);
  return v == null || v === '' || !Number.isFinite(n) ? null : n;
};

// 응답 모양: { meta: {...}, values: [{ datetime, open, high, low, close, volume }], status: 'ok' } (최근 → 과거)
export function normalizeSeries(json, info) {
  if (!json || json.status === 'error') {
    throw new Error(`Twelve Data 오류 (${info.symbol}): ${json?.message ?? '알 수 없음'}`);
  }
  const rows = (json.values ?? [])
    .map((v) => ({ date: String(v.datetime).slice(0, 10), close: toNum(v.close), volume: toNum(v.volume) }))
    .filter((r) => r.close != null)
    .sort((a, b) => a.date.localeCompare(b.date));
  if (rows.length === 0) return null;
  const last = rows[rows.length - 1];
  const prev = rows.length > 1 ? rows[rows.length - 2] : null;
  const change = prev ? last.close - prev.close : null;
  return {
    code: info.symbol,
    name: info.name,
    sector: info.sector ?? null,
    market: 'US',
    date: last.date,
    close: last.close,
    change: change == null ? null : Math.round(change * 100) / 100,
    changePct: prev ? Math.round((change / prev.close) * 10000) / 100 : null,
    volume: last.volume,
    turnover: last.volume != null ? Math.round(last.volume * last.close) : null,
    marketCap: null,
    spark: rows.slice(-30).map((r) => r.close)
  };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function fetchSeriesList({ apiKey, config, symbols, fetchImpl = fetch, wait = sleep, log = () => {} }) {
  const gap = Math.ceil(60000 / (config.requestsPerMinute ?? 8));
  const out = [];
  for (let i = 0; i < symbols.length; i++) {
    const info = symbols[i];
    if (i > 0) await wait(gap);
    const u = new URL(config.endpoint);
    u.searchParams.set('symbol', info.symbol);
    u.searchParams.set('interval', '1day');
    u.searchParams.set('outputsize', String(config.outputsize ?? 60));
    u.searchParams.set('apikey', apiKey);
    try {
      const res = await fetchImpl(u.toString());
      const json = await res.json();
      const row = normalizeSeries(json, info);
      if (row) out.push(row);
    } catch (err) {
      log(`  ! ${info.symbol}: ${err.message}`);
    }
  }
  return out;
}
