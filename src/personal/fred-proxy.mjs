// 개인용 모드 전용: 내 FRED 키로 FRED 전체(80만 개 넘는 시리즈)를 찾아보는 작은 중계기.
// 키는 내 컴퓨터의 서버 안에만 있고 브라우저로 보내지 않습니다. 호출 사이에 간격을 둬 FRED 한도(분당 120회)를 지킵니다.
// 저작권 표시가 있는 시리즈도 내 화면에는 보이되 "개인 열람만" 표시를 붙입니다(남에게 옮기거나 게시하지 마세요).
import { isCopyrighted } from '../providers/fred.mjs';
import { downsample, judgeLicense, toPoints } from '../providers/fred-catalog.mjs';

const BASE = 'https://api.stlouisfed.org/fred';
const ID_RE = /^[A-Za-z0-9_.]{1,40}$/;

export function createFredProxy({ apiKey, fetchImpl = fetch, gapMs = 520, now = () => Date.now(), sleep = (ms) => new Promise((r) => setTimeout(r, ms)) }) {
  let nextAt = 0;
  let queue = Promise.resolve();
  const call = (path, params) => {
    const run = async () => {
      const t = now();
      if (t < nextAt) await sleep(nextAt - t);
      nextAt = Math.max(now(), nextAt) + gapMs;
      const url = `${BASE}/${path}?${new URLSearchParams({ api_key: apiKey, file_type: 'json', ...params })}`;
      const res = await fetchImpl(url, { signal: AbortSignal.timeout(20000) });
      if (!res.ok) throw new Error(`FRED HTTP ${res.status}`);
      return res.json();
    };
    const p = queue.then(run, run);
    queue = p.catch(() => {});
    return p;
  };

  return async function handle(pathname, params) {
    try {
      if (pathname === '/api/status') return { status: 200, body: { fred: Boolean(apiKey) } };
      if (!apiKey) return { status: 404, body: { error: 'FRED 키가 없습니다' } };
      if (pathname === '/api/fred/search') {
        const q = String(params.get('q') ?? '').trim().slice(0, 100);
        const offset = Math.max(0, Math.min(5000, Number(params.get('offset')) || 0));
        if (!q) return { status: 400, body: { error: '찾을 말을 넣으세요' } };
        const res = await call('series/search', { search_text: q, order_by: 'popularity', sort_order: 'desc', limit: '50', offset: String(offset) });
        return {
          status: 200,
          body: {
            count: res.count ?? 0,
            offset,
            items: (res.seriess ?? []).map((m) => ({
              id: m.id, title: m.title, units: m.units_short || m.units, freq: m.frequency_short, end: m.observation_end,
              copyrighted: isCopyrighted(m)
            }))
          }
        };
      }
      if (pathname === '/api/fred/series') {
        const id = String(params.get('id') ?? '');
        if (!ID_RE.test(id)) return { status: 400, body: { error: '시리즈 기호가 올바르지 않습니다' } };
        const meta = (await call('series', { series_id: id })).seriess?.[0];
        if (!meta) return { status: 404, body: { error: '없는 시리즈입니다' } };
        let license = { ok: !isCopyrighted(meta), source: null };
        try {
          license = judgeLicense(meta, (await call('series/tags', { series_id: id })).tags);
        } catch {}
        const obs = await call('series/observations', { series_id: id, sort_order: 'asc' });
        return {
          status: 200,
          body: {
            id, title: meta.title, units: meta.units_short || meta.units, freq: meta.frequency_short,
            source: license.source, personalOnly: !license.ok,
            url: `https://fred.stlouisfed.org/series/${encodeURIComponent(id)}`,
            points: downsample(toPoints(obs.observations), 2000)
          }
        };
      }
      return { status: 404, body: { error: 'not found' } };
    } catch (err) {
      return { status: 502, body: { error: String(err.message).split(apiKey || '\u0000').join('***') } };
    }
  };
}

/** 내 컴퓨터 주소로 온 요청인지 (다른 사이트가 이 서버를 부르는 것 막기) */
export function isLocalHost(hostHeader) {
  return /^(localhost|127\.0\.0\.1|\[::1\])(:\d{1,5})?$/.test(String(hostHeader ?? ''));
}
