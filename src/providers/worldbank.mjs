// 세계은행 지표 API(키 없음)로 나라별 지표를 받습니다. 세계은행 자료는 기본 CC BY 4.0이지만,
// 일부 지표는 원자료 기관의 별도 조건이 있어 지표마다 메타데이터의 License_Type을 확인하고 CC BY 4.0인 것만 씁니다.
// 이용 조건: https://www.worldbank.org/en/about/legal/terms-of-use-for-datasets
const BASE = 'https://api.worldbank.org/v2';
export const WB_TERMS_URL = 'https://www.worldbank.org/en/about/legal/terms-of-use-for-datasets';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function getJson(fetchImpl, url) {
  const res = await fetchImpl(url, { signal: AbortSignal.timeout(30000), headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`HTTP ${res.status} ${url.split('?')[0]}`);
  return res.json();
}

/** 메타데이터 응답에서 License_Type 값 찾기 */
export function licenseOf(metaJson) {
  const walk = (node) => {
    if (!node || typeof node !== 'object') return null;
    if (Array.isArray(node)) {
      for (const x of node) {
        const r = walk(x);
        if (r) return r;
      }
      return null;
    }
    if (/^license_?type$/i.test(String(node.id ?? '')) && node.value != null) return String(node.value);
    for (const v of Object.values(node)) {
      const r = walk(v);
      if (r) return r;
    }
    return null;
  };
  return walk(metaJson);
}

export const isOpenLicense = (lic) => /cc\s*-?\s*by[\s-]*4\.0/i.test(String(lic ?? ''));

/** 나라 목록 응답 → 실제 나라만(지역 묶음 제외) */
export function parseCountries(json) {
  const rows = Array.isArray(json) ? json[1] ?? [] : [];
  return rows
    .filter((c) => c.region?.value && c.region.value !== 'Aggregates' && /^[A-Z]{3}$/.test(c.id))
    .map((c) => ({ id: c.id, iso2: c.iso2Code, name: c.name, region: c.region.value.trim(), income: c.incomeLevel?.value ?? '' }));
}

/** 지표 응답(여러 쪽) → { ISO3: [[연도, 값], ...] } (오래된 것부터) */
export function parseIndicator(pages, countryIds) {
  const allowed = new Set(countryIds);
  const out = {};
  for (const json of pages) {
    for (const r of (Array.isArray(json) ? json[1] : null) ?? []) {
      const id = r.countryiso3code;
      if (!allowed.has(id) || r.value == null) continue;
      (out[id] ??= []).push([Number(r.date), Math.round(Number(r.value) * 1000) / 1000]);
    }
  }
  for (const id of Object.keys(out)) out[id].sort((a, b) => a[0] - b[0]);
  return out;
}

export async function fetchWorld({ config, fetchImpl = fetch, today = new Date(), log = () => {}, wait = sleep }) {
  const gap = config.gapMs ?? 300;
  const countries = parseCountries(await getJson(fetchImpl, `${BASE}/country?format=json&per_page=400`));
  if (countries.length === 0) throw new Error('나라 목록이 비어 있습니다');
  await wait(gap);
  const ids = countries.map((c) => c.id);
  const fromYear = config.fromYear ?? 1990;
  const toYear = today.getUTCFullYear();
  const indicators = [];
  const data = {};
  for (const ind of config.indicators ?? []) {
    try {
      let lic = null;
      try {
        lic = licenseOf(await getJson(fetchImpl, `${BASE}/sources/${ind.sourceId ?? 2}/series/${ind.id}/metadata?format=json`));
      } catch (err) {
        log(`  ! 세계은행 ${ind.id} 라이선스 확인 실패: ${err.message}`);
      }
      await wait(gap);
      if (!isOpenLicense(lic)) {
        log(`  ! 세계은행 ${ind.id}: 라이선스가 CC BY 4.0이 아니라(${lic ?? '확인 못 함'}) 뺍니다`);
        continue;
      }
      const pages = [];
      for (let page = 1; page <= 10; page++) {
        const json = await getJson(fetchImpl, `${BASE}/country/all/indicator/${ind.id}?format=json&date=${fromYear}:${toYear}&per_page=20000&page=${page}`);
        pages.push(json);
        await wait(gap);
        const pagesTotal = Array.isArray(json) ? json[0]?.pages ?? 1 : 1;
        if (page >= pagesTotal) break;
      }
      const byCountry = parseIndicator(pages, ids);
      const n = Object.keys(byCountry).length;
      if (n === 0) continue;
      data[ind.id] = byCountry;
      indicators.push({ id: ind.id, label: ind.label, unit: ind.unit ?? '', group: ind.group ?? '', license: lic, countries: n });
    } catch (err) {
      log(`  ! 세계은행 ${ind.id}: ${err.message}`);
    }
  }
  return { countries, indicators, data };
}
