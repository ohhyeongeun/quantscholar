// Finnhub 현재가(무료 요금제는 개인 용도만, 공유·재배포 금지). 내 컴퓨터 화면에서만 씁니다.
// 옵션: { "adapter": "finnhub", "key": "…", "symbols": ["AAPL", "QQQ"] }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function normalizeQuote(symbol, j) {
  if (!j || typeof j.c !== 'number' || j.c === 0) return null;
  return {
    symbol,
    price: j.c,
    change: typeof j.d === 'number' ? j.d : null,
    changePct: typeof j.dp === 'number' ? Math.round(j.dp * 100) / 100 : null,
    currency: 'USD',
    time: typeof j.t === 'number' && j.t > 0 ? new Date(j.t * 1000).toISOString() : null
  };
}

export default {
  id: 'finnhub',
  name: 'Finnhub (개인 용도)',
  terms: 'https://finnhub.io/terms-of-service',
  async fetchQuotes({ options, fetchImpl = fetch, log = () => {}, wait = sleep }) {
    if (!options.key) throw new Error('key가 없습니다');
    const out = [];
    for (const symbol of options.symbols ?? []) {
      const url = `https://finnhub.io/api/v1/quote?symbol=${encodeURIComponent(symbol)}`;
      const res = await fetchImpl(url, { headers: { 'X-Finnhub-Token': options.key }, signal: AbortSignal.timeout(15000) });
      if (!res.ok) log(`  ! Finnhub ${symbol}: HTTP ${res.status}`);
      else {
        const q = normalizeQuote(symbol, await res.json());
        if (q) out.push(q);
        else log(`  ! Finnhub ${symbol}: 값이 없습니다`);
      }
      await wait(options.gapMs ?? 1100);
    }
    return out;
  }
};
