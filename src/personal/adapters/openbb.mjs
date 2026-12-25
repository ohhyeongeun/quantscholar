// 내 컴퓨터에서 돌고 있는 OpenBB Open Data Platform(openbb-api, 기본 127.0.0.1:6900)의 시세를 읽습니다.
// 어떤 공급자를 쓰는지, 그 약관을 지키는지는 쓰는 사람 책임입니다. 결과는 personal/에만 남습니다.
// 옵션: { "adapter": "openbb", "url": "http://127.0.0.1:6900", "provider": "fmp", "symbols": ["AAPL"] }
import { isLocalHost } from '../fred-proxy.mjs';

const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/** OpenBB EquityQuote → 화면용 시세. change_percent는 0.012(=1.2%) 꼴이라 100을 곱합니다. */
export function normalizeObb(r) {
  const price = num(r?.last_price) ?? num(r?.close) ?? num(r?.prev_close);
  if (!r?.symbol || price == null) return null;
  const p = num(r.change_percent);
  return { symbol: r.symbol, name: r.name ?? r.symbol, price, change: num(r.change), changePct: p == null ? null : Math.round(p * 10000) / 100, currency: r.currency ?? 'USD', time: r.last_timestamp ?? null };
}

export default {
  id: 'openbb',
  name: 'OpenBB (내 컴퓨터)',
  terms: 'https://github.com/OpenBB-finance/OpenBB/blob/develop/LICENSE',
  async fetchQuotes({ options, fetchImpl = fetch }) {
    const base = new URL(options.url ?? 'http://127.0.0.1:6900');
    if (!isLocalHost(base.host)) throw new Error('OpenBB 주소는 내 컴퓨터(127.0.0.1)만 쓸 수 있습니다');
    if (!options.symbols?.length) return [];
    const q = new URLSearchParams({ symbol: options.symbols.join(',') });
    if (options.provider) q.set('provider', options.provider);
    const res = await fetchImpl(`${base.origin}/api/v1/equity/price/quote?${q}`, { signal: AbortSignal.timeout(30000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}. openbb-api가 켜져 있는지, 공급자 키가 있는지 확인하세요`);
    const j = await res.json();
    return (Array.isArray(j) ? j : (j.results ?? [])).map(normalizeObb).filter(Boolean);
  }
};
