// FRED®(세인트루이스 연준) API에서 미국 경제 지표를 가져옵니다.
// 저작권이 있는 시리즈(설명에 'Copyright'가 들어 있는 것)는 공개 사이트에 쓸 수 없으므로 건너뜁니다.
// 약관: https://fred.stlouisfed.org/docs/api/terms_of_use.html

export const FRED_NOTICE = 'This product uses the FRED® API but is not endorsed or certified by the Federal Reserve Bank of St. Louis.';
export const FRED_TERMS_URL = 'https://fred.stlouisfed.org/docs/api/terms_of_use.html';
const BASE = 'https://api.stlouisfed.org/fred';

const toNum = (v) => {
  const n = Number(v);
  return v == null || v === '' || v === '.' || !Number.isFinite(n) ? null : n;
};

/** 시리즈 설명에 저작권 표시가 있으면 true (공개 표시 전에 소유자 허락이 필요한 자료) */
export function isCopyrighted(meta) {
  return /copyright/i.test(`${meta?.notes ?? ''} ${meta?.copyright ?? ''}`);
}

/** 관측값 목록을 지표 한 줄로. transform 'yoy'면 12개 전 값과 비교한 상승률(%) */
export function summarizeSeries(spec, meta, observations) {
  let rows = (observations ?? [])
    .map((o) => ({ date: o.date, value: toNum(o.value) }))
    .filter((r) => r.value != null)
    .sort((a, b) => a.date.localeCompare(b.date));
  if (spec.transform === 'yoy') {
    rows = rows
      .map((r, i) => (i >= 12 ? { date: r.date, value: Math.round((r.value / rows[i - 12].value - 1) * 10000) / 100 } : null))
      .filter(Boolean);
  }
  if (rows.length === 0) return null;
  const last = rows[rows.length - 1];
  const prev = rows.length > 1 ? rows[rows.length - 2] : null;
  return {
    id: spec.id,
    label: spec.label,
    unit: spec.unit ?? '',
    date: last.date,
    value: last.value,
    change: prev ? Math.round((last.value - prev.value) * 10000) / 10000 : null,
    spark: rows.slice(-30).map((r) => r.value),
    source: spec.source ?? meta?.title ?? spec.id,
    url: `https://fred.stlouisfed.org/series/${encodeURIComponent(spec.id)}`
  };
}

async function getJson(fetchImpl, url) {
  const res = await fetchImpl(url, { signal: AbortSignal.timeout(20000) });
  if (!res.ok) {
    const body = (await res.text().catch(() => '')).slice(0, 200);
    throw new Error(`HTTP ${res.status} ${body}`);
  }
  return res.json();
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function fetchFredIndicators({ apiKey, config, fetchImpl = fetch, today = new Date(), log = () => {}, wait = sleep }) {
  const start = new Date(today.getTime() - (config.historyDays ?? 450) * 86400000).toISOString().slice(0, 10);
  const out = [];
  for (const spec of config.series ?? []) {
    const q = (extra) => new URLSearchParams({ series_id: spec.id, api_key: apiKey, file_type: 'json', ...extra }).toString();
    try {
      const meta = (await getJson(fetchImpl, `${BASE}/series?${q({})}`)).seriess?.[0];
      if (!meta) throw new Error('시리즈 정보가 없습니다');
      if (isCopyrighted(meta)) {
        log(`  ! ${spec.id}: 저작권 자료라 공개 사이트에 쓰지 않습니다`);
        continue;
      }
      const obs = await getJson(fetchImpl, `${BASE}/series/observations?${q({ observation_start: start, sort_order: 'asc' })}`);
      const row = summarizeSeries(spec, meta, obs.observations);
      if (row) out.push(row);
    } catch (err) {
      // 키가 응답에 섞여 나오지 않게 메시지에서 지웁니다
      log(`  ! ${spec.id}: ${String(err.message).split(apiKey).join('***')}`);
    }
    await wait(config.gapMs ?? 600);
  }
  return out;
}
