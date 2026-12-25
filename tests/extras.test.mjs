// FRED 분야별 목록, 세계은행, 한국거래소 확장, 개인용 FRED 중계기, 디자인 토큰 시험
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { judgeLicense, downsample, toPoints, startDate, fetchFredCatalog } from '../src/providers/fred-catalog.mjs';
import { licenseOf, isOpenLicense, parseCountries, parseIndicator, fetchWorld } from '../src/providers/worldbank.mjs';
import { normalizeAnyIndex, normalizeProduct } from '../src/providers/krx-all.mjs';
import { createFredProxy, isLocalHost } from '../src/personal/fred-proxy.mjs';
import { startServer } from '../src/serve.mjs';
import { buildTokens, TOKENS_CSS } from '../src/tokens.mjs';
import { niceTicks, toX, prepare } from '../site/js/chart.js';
import { filterFred } from '../site/js/fred-view.js';
import { sortRows, matchRows } from '../site/js/krx-view.js';
import { rankCountries, regionKo } from '../site/js/world-view.js';

const json = (body, ok = true) => ({ ok, status: ok ? 200 : 500, json: async () => body });

test('FRED: 저작권 태그가 있으면 빼고, 공공 저작물이면 넣는다', () => {
  const src = { group_id: 'src', name: 'BLS', notes: 'U.S. Bureau of Labor Statistics' };
  assert.equal(judgeLicense({}, [{ group_id: 'cc', name: 'Copyrighted: Citation Required' }, src]).ok, false);
  const pd = judgeLicense({}, [{ group_id: 'cc', name: 'Public Domain: Citation Requested' }, src]);
  assert.equal(pd.ok, true);
  assert.equal(pd.source, 'U.S. Bureau of Labor Statistics');
  assert.equal(judgeLicense({ notes: 'Copyright © 2024 ICE Data' }, []).ok, false);
});

test('FRED: 관측값 정리와 솎아내기', () => {
  const pts = toPoints([{ date: '2024-01-02', value: '1.5' }, { date: '2024-01-01', value: '.' }, { date: '2024-01-03', value: '2' }]);
  assert.deepEqual(pts, [['2024-01-02', 1.5], ['2024-01-03', 2]]);
  const many = Array.from({ length: 2000 }, (_, i) => [String(i), i]);
  const d = downsample(many, 100);
  assert.ok(d.length <= 101);
  assert.deepEqual(d[d.length - 1], ['1999', 1999]);
  assert.match(startDate('M', new Date('2026-12-25'), {}), /^19\d\d-/);
});

test('FRED 목록: 저작권 지표는 빠지고 키는 오류에 드러나지 않는다', async () => {
  const KEY = 'abcdef0123456789abcdef0123456789';
  const calls = [];
  const fetchImpl = async (url) => {
    calls.push(url);
    const u = new URL(url);
    const path = u.pathname.replace('/fred/', '');
    if (path === 'series/search')
      return json({ seriess: [
        { id: 'GOOD', title: 'Good', observation_end: '2026-11-01', frequency_short: 'M', units_short: '%', popularity: 90 },
        { id: 'BAD', title: 'Bad', observation_end: '2026-11-01', frequency_short: 'M', units_short: '%', popularity: 80 }
      ] });
    if (path === 'series/tags')
      return json({ tags: [{ group_id: 'cc', name: u.searchParams.get('series_id') === 'BAD' ? 'Copyrighted: Pre-Approval Required' : 'Public Domain: Citation Requested' }] });
    if (path === 'series/observations') return json({ observations: [{ date: '2026-10-01', value: '1' }, { date: '2026-11-01', value: '2' }] });
    throw new Error('unexpected');
  };
  const out = await fetchFredCatalog({
    apiKey: KEY,
    config: { perTopic: 5, gapMs: 0, topics: [{ id: 'rates', label: '금리', search: 'interest rate' }] },
    fetchImpl, today: new Date('2026-12-25'), wait: async () => {}
  });
  assert.deepEqual(out.index.map((x) => x.id), ['GOOD']);
  assert.equal(out.index[0].change, 1);
  assert.deepEqual(out.series.GOOD, [['2026-10-01', 1], ['2026-11-01', 2]]);
  assert.equal(out.skipped, 1);
  const logs = [];
  await fetchFredCatalog({ apiKey: KEY, config: { gapMs: 0, topics: [{ id: 'x', label: 'x', search: 'x' }] }, fetchImpl: async (u) => { throw new Error(`boom ${u}`); }, wait: async () => {}, log: (m) => logs.push(m) }).catch(() => {});
  assert.ok(logs.length > 0);
  assert.doesNotMatch(logs.join('\n'), new RegExp(KEY));
});

test('세계은행: 라이선스 판별, 나라·지표 파싱', async () => {
  const meta = [{ source: [{ concept: [{ variable: [{ metatype: [{ id: 'License_Type', value: 'CC BY-4.0' }] }] }] }] }];
  assert.equal(licenseOf(meta), 'CC BY-4.0');
  assert.equal(isOpenLicense('CC BY-4.0'), true);
  assert.equal(isOpenLicense('CC BY 4.0'), true);
  assert.equal(isOpenLicense('Custom (see restrictions)'), false);
  const countries = parseCountries([{}, [
    { id: 'KOR', iso2Code: 'KR', name: 'Korea, Rep.', region: { value: 'East Asia & Pacific ' }, incomeLevel: { value: 'High income' } },
    { id: 'WLD', iso2Code: '1W', name: 'World', region: { value: 'Aggregates' } }
  ]]);
  assert.deepEqual(countries.map((c) => c.id), ['KOR']);
  assert.equal(regionKo(countries[0].region), '동아시아·태평양');
  const data = parseIndicator([[{}, [
    { countryiso3code: 'KOR', date: '2023', value: 1.4 },
    { countryiso3code: 'KOR', date: '2022', value: 2.6 },
    { countryiso3code: 'WLD', date: '2023', value: 2.7 },
    { countryiso3code: 'KOR', date: '2021', value: null }
  ]]], ['KOR']);
  assert.deepEqual(data, { KOR: [[2022, 2.6], [2023, 1.4]] });
});

test('세계은행: CC BY 4.0이 아닌 지표는 받지 않는다', async () => {
  const fetchImpl = async (url) => {
    if (url.includes('/country?')) return json([{}, [{ id: 'KOR', iso2Code: 'KR', name: 'Korea', region: { value: 'East Asia & Pacific' } }]]);
    if (url.includes('/metadata')) return json([{ source: [{ concept: [{ variable: [{ metatype: [{ id: 'License_Type', value: url.includes('OPEN.X') ? 'CC BY-4.0' : 'Custom' }] }] }] }] }]);
    if (url.includes('/indicator/OPEN.X')) return json([{ pages: 1 }, [{ countryiso3code: 'KOR', date: '2023', value: 5 }]]);
    throw new Error(`unexpected ${url}`);
  };
  const out = await fetchWorld({
    config: { fromYear: 2000, gapMs: 0, indicators: [{ id: 'OPEN.X', label: '열림', unit: '%', group: 'g' }, { id: 'CLOSED.Y', label: '닫힘', unit: '%', group: 'g' }] },
    fetchImpl, today: new Date('2026-12-25'), wait: async () => {}
  });
  assert.deepEqual(out.indicators.map((i) => i.id), ['OPEN.X']);
  assert.deepEqual(out.data['OPEN.X'].KOR, [[2023, 5]]);
});

test('한국거래소: 지수·증권상품 필드 정리', () => {
  const i = normalizeAnyIndex({ idxCsf: 'KRX', idxNm: 'KRX 300', basDt: '20261224', clpr: '1,850.12', vs: '-3.2', fltRt: '-0.17' }, 'index');
  assert.equal(i.name, 'KRX 300');
  assert.equal(i.close, 1850.12);
  assert.equal(i.changePct, -0.17);
  const p = normalizeProduct({ srtnCd: 'A580001', itmsNm: '테스트 ETN', clpr: '10500', fltRt: '1.2', trqu: '100', trPrc: '1050000', mrktTotAmt: '5000000000', ulyItmsNm: 'S&P500' }, 'ETN');
  assert.equal(p.code, '580001');
  assert.equal(p.base, 'S&P500');
  assert.equal(p.marketCap, 5e9);
});

test('화면 도우미: 검색·정렬·순위', () => {
  const rows = [{ n: '삼성전자', c: '005930', t: 3 }, { n: 'KODEX 200', c: '069500', t: null }, { n: '카카오', c: '035720', t: 5 }];
  assert.deepEqual(sortRows(rows, 't', true).map((r) => r.c), ['035720', '005930', '069500']);
  assert.deepEqual(matchRows(rows, 'kodex').map((r) => r.c), ['069500']);
  assert.deepEqual(filterFred([{ id: 'DGS10', title: '10-Year Treasury', units: '%', topic: 'treasury' }, { id: 'CPIAUCSL', title: 'CPI', units: 'Index', topic: 'prices' }], { topic: 'prices', q: '' }).map((x) => x.id), ['CPIAUCSL']);
  const ranked = rankCountries([{ id: 'KOR', name: 'Korea', region: 'East Asia & Pacific' }, { id: 'USA', name: 'United States', region: 'North America' }], { KOR: { G: [2023, 1.4] }, USA: { G: [2023, 2.5] } }, 'G', { region: '', q: '' });
  assert.deepEqual(ranked.map((r) => r.c.id), ['USA', 'KOR']);
  assert.deepEqual(niceTicks(0, 10, 4), [0, 5, 10]);
  assert.equal(toX(2020), 2020);
  assert.equal(prepare([{ name: 'a', points: [['2020-01-01', 1], ['bad', 2], ['2020-02-01', null]] }])[0].pts.length, 1);
});

test('개인용 FRED 중계기: 키를 숨기고, 저작권 지표에 개인 열람 표시', async () => {
  const KEY = 'fedcba9876543210fedcba9876543210';
  const fetchImpl = async (url) => {
    const u = new URL(url);
    const path = u.pathname.replace('/fred/', '');
    if (path === 'series') return json({ seriess: [{ id: 'X', title: 'X', units_short: 'Idx', frequency_short: 'D' }] });
    if (path === 'series/tags') return json({ tags: [{ group_id: 'cc', name: 'Copyrighted: Citation Required' }] });
    if (path === 'series/observations') return json({ observations: [{ date: '2026-01-01', value: '3' }] });
    if (path === 'series/search') throw new Error(`net fail ${url}`);
    return json({});
  };
  const handle = createFredProxy({ apiKey: KEY, fetchImpl, gapMs: 0 });
  const s = await handle('/api/fred/series', new URLSearchParams({ id: 'X' }));
  assert.equal(s.status, 200);
  assert.equal(s.body.personalOnly, true);
  assert.deepEqual(s.body.points, [['2026-01-01', 3]]);
  assert.equal((await handle('/api/fred/series', new URLSearchParams({ id: '../etc' }))).status, 400);
  const err = await handle('/api/fred/search', new URLSearchParams({ q: 'gdp' }));
  assert.equal(err.status, 502);
  assert.doesNotMatch(JSON.stringify(err.body), new RegExp(KEY));
  assert.equal(isLocalHost('localhost:8080'), true);
  assert.equal(isLocalHost('127.0.0.1'), true);
  assert.equal(isLocalHost('[::1]:3000'), true);
  assert.equal(isLocalHost('evil.example.com'), false);
  assert.equal(isLocalHost('localhost.evil.com'), false);
});

test('공개 서버는 /api/를 열지 않는다', async () => {
  const server = startServer(0);
  await new Promise((r) => server.once('listening', r));
  const { port } = server.address();
  try {
    const res = await fetch(`http://127.0.0.1:${port}/api/status`);
    assert.equal(res.status, 404);
  } finally {
    server.close();
  }
});

test('디자인 토큰: tokens.css가 design-tokens.json과 같다', async () => {
  assert.equal(await readFile(TOKENS_CSS, 'utf8'), await buildTokens());
  const css = await readFile(new URL('../site/style.css', import.meta.url), 'utf8');
  assert.doesNotMatch(css.split('/* ───────── 한국거래소')[1], /#[0-9a-f]{3,6}\b/i, '새 화면 스타일은 색을 직접 쓰지 않고 토큰을 씁니다');
});
