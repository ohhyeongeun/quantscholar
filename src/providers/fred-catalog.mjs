// FRED® 분야별 목록: 분야마다 인기 시리즈를 찾아, 공공 자료(public domain)로 표시된 것만 받아 둡니다.
// 공개 사이트에는 Actions가 미리 받아 둔 이 목록만 올라가고, API 키는 브라우저나 공개 파일에 들어가지 않습니다.
// 저작권 판정: 시리즈의 'cc'(Citation & Copyright) 태그가 public domain으로 시작해야 씁니다.
//   cc 태그가 없으면 설명(notes)에 Copyright가 없을 때만 씁니다. copyrighted 태그면 늘 뺍니다.
// FRED 호출 한도(분당 120회)를 지키려고 호출 사이에 간격(gapMs, 기본 550ms)을 둡니다.
import { isCopyrighted } from './fred.mjs';

const BASE = 'https://api.stlouisfed.org/fred';

const toNum = (v) => {
  const n = Number(v);
  return v == null || v === '' || v === '.' || !Number.isFinite(n) ? null : n;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** 시리즈 태그 목록 → { ok, reason, source } */
export function judgeLicense(meta, tags) {
  const cc = (tags ?? []).filter((t) => t.group_id === 'cc').map((t) => String(t.name).toLowerCase());
  const src = (tags ?? []).find((t) => t.group_id === 'src');
  const source = src ? (src.notes || src.name) : null;
  if (cc.some((n) => n.startsWith('copyrighted'))) return { ok: false, reason: 'copyrighted', source };
  if (cc.some((n) => n.startsWith('public domain'))) return { ok: true, reason: 'public domain', source };
  if (isCopyrighted(meta)) return { ok: false, reason: 'notes', source };
  return { ok: true, reason: 'no cc tag', source };
}

/** 점이 너무 많으면 고르게 솎아 max개 이하로 (마지막 점은 꼭 남김) */
export function downsample(points, max = 600) {
  if (points.length <= max) return points;
  const step = points.length / max;
  const out = [];
  for (let i = 0; i < max - 1; i++) out.push(points[Math.floor(i * step)]);
  out.push(points[points.length - 1]);
  return out;
}

/** 관측값 → [[날짜, 값], ...] (오래된 것부터) */
export function toPoints(observations) {
  return (observations ?? [])
    .map((o) => [o.date, toNum(o.value)])
    .filter((p) => p[1] != null)
    .sort((a, b) => a[0].localeCompare(b[0]));
}

const YEARS_BY_FREQ = { D: 5, W: 10, BW: 10, M: 30, Q: 40, SA: 50, A: 60 };

export function startDate(freqShort, today, config = {}) {
  const years = (config.yearsByFreq ?? YEARS_BY_FREQ)[freqShort] ?? 20;
  const d = new Date(today);
  d.setUTCFullYear(d.getUTCFullYear() - years);
  return d.toISOString().slice(0, 10);
}

export function summarize(meta, topic, points, license) {
  const last = points[points.length - 1];
  const prev = points.length > 1 ? points[points.length - 2] : null;
  return {
    id: meta.id,
    title: meta.title,
    topic,
    units: meta.units_short || meta.units || '',
    freq: meta.frequency_short || meta.frequency || '',
    sa: meta.seasonal_adjustment_short || '',
    date: last?.[0] ?? null,
    value: last?.[1] ?? null,
    change: prev ? Math.round((last[1] - prev[1]) * 10000) / 10000 : null,
    source: license.source ?? 'FRED®',
    popularity: meta.popularity ?? null,
    url: `https://fred.stlouisfed.org/series/${encodeURIComponent(meta.id)}`
  };
}

async function getJson(fetchImpl, url, apiKey) {
  const res = await fetchImpl(url, { signal: AbortSignal.timeout(20000) });
  if (!res.ok) {
    const body = (await res.text().catch(() => '')).slice(0, 160);
    throw new Error(`HTTP ${res.status} ${body}`.split(apiKey).join('***'));
  }
  return res.json();
}

/**
 * 분야별 목록을 만듭니다.
 * @returns {{ index: object[], series: Record<string, [string, number][]>, topics: object[], skipped: number }}
 */
export async function fetchFredCatalog({ apiKey, config, fetchImpl = fetch, today = new Date(), log = () => {}, wait = sleep }) {
  const gap = config.gapMs ?? 550;
  const perTopic = config.perTopic ?? 12;
  const staleDays = config.staleDays ?? 730;
  const cutoff = new Date(today.getTime() - staleDays * 86400000).toISOString().slice(0, 10);
  const q = (path, params) => `${BASE}/${path}?${new URLSearchParams({ api_key: apiKey, file_type: 'json', ...params })}`;
  const call = async (path, params) => {
    const json = await getJson(fetchImpl, q(path, params), apiKey);
    await wait(gap);
    return json;
  };

  const index = [];
  const series = {};
  const seen = new Set();
  let skipped = 0;
  const topics = [];
  for (const topic of config.topics ?? []) {
    let found = [];
    try {
      const res = await call('series/search', {
        search_text: topic.search,
        order_by: 'popularity',
        sort_order: 'desc',
        limit: String(Math.min(1000, perTopic * 4))
      });
      found = (res.seriess ?? []).filter((m) => (m.observation_end ?? '') >= cutoff);
    } catch (err) {
      log(`  ! FRED 분야 ${topic.label}: ${String(err.message).split(apiKey).join('***')}`);
      continue;
    }
    let n = 0;
    for (const meta of found) {
      if (n >= perTopic) break;
      if (seen.has(meta.id)) continue;
      seen.add(meta.id);
      try {
        const tags = (await call('series/tags', { series_id: meta.id })).tags ?? [];
        const license = judgeLicense(meta, tags);
        if (!license.ok) {
          skipped += 1;
          continue;
        }
        const obs = await call('series/observations', {
          series_id: meta.id,
          observation_start: startDate(meta.frequency_short, today, config),
          sort_order: 'asc'
        });
        const points = downsample(toPoints(obs.observations), config.maxPoints ?? 600);
        if (points.length === 0) continue;
        index.push(summarize(meta, topic.id, points, license));
        series[meta.id] = points;
        n += 1;
      } catch (err) {
        log(`  ! FRED ${meta.id}: ${String(err.message).split(apiKey).join('***')}`);
      }
    }
    topics.push({ id: topic.id, label: topic.label, count: n });
  }
  return { index, series, topics, skipped };
}
