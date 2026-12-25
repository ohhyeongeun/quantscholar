// 기업 재무(SEC)·논문(arXiv) 수집, 적정가치, 고전 재현 시험. 네트워크를 쓰지 않습니다.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { annualFacts, companySummary, fetchCompanies, normalizeCompany } from '../src/providers/sec.mjs';
import { fetchPapers, parseArxiv } from '../src/providers/arxiv.mjs';
import { fairValueRange, fcffValuation, impliedGrowth, sensitivityGrid } from '../site/js/quant/fairvalue.js';
import { REPRO, runRepro } from '../site/js/repro.js';
import { defaultAssumptions, secFilingUrl } from '../site/js/company-view.js';

const near = (a, b, tol = 1e-6) => assert.ok(Math.abs(a - b) <= tol, `${a} ≉ ${b}`);
const yr = (y, val, extra = {}) => ({ start: `${y}-01-01`, end: `${y}-12-31`, val, form: '10-K', filed: `${y + 1}-02-01`, accn: `0000000001-${String(y + 1).slice(2)}-000001`, ...extra });
const at = (y, val, extra = {}) => ({ end: `${y}-12-31`, val, form: '10-K', filed: `${y + 1}-02-01`, accn: `0000000001-${String(y + 1).slice(2)}-000001`, ...extra });
const usd = (...rows) => ({ units: { USD: rows } });
const FACTS = {
  entityName: 'Test Corp',
  facts: {
    'us-gaap': {
      Revenues: usd(yr(2023, 100), yr(2024, 110), yr(2024, 30, { start: '2024-10-01' }), yr(2024, 112, { form: '10-K/A', filed: '2025-06-01' }), yr(2024, 999, { form: '10-Q' })),
      NetIncomeLoss: usd(yr(2023, 10), yr(2024, 12)),
      NetCashProvidedByUsedInOperatingActivities: usd(yr(2023, 15), yr(2024, 20)),
      PaymentsToAcquirePropertyPlantAndEquipment: usd(yr(2023, 5), yr(2024, 6)),
      EarningsPerShareDiluted: { units: { 'USD/shares': [yr(2023, 1), yr(2024, 1.5)] } },
      StockholdersEquity: usd(at(2024, 50)),
      LongTermDebtNoncurrent: usd(at(2024, 20)),
      LongTermDebtCurrent: usd(at(2024, 5))
    }
  }
};

test('SEC: 연간 값만 고르고 정정 공시가 앞선다', () => {
  const f = annualFacts(FACTS.facts['us-gaap'], 'Revenues');
  assert.deepEqual(Object.keys(f), ['2023-12-31', '2024-12-31']);
  assert.equal(f['2024-12-31'].v, 112); // 분기(30)와 10-Q(999)는 빠지고 10-K/A가 이김
});

test('SEC: 부채 합치기, 잉여현금흐름, 주식 수 대신 계산, 출처 기록', () => {
  const c = normalizeCompany(FACTS, { ticker: 'TST', cik: 1 });
  const { values, src } = c.years.at(-1);
  assert.equal(values.debt, 25);
  assert.equal(values.fcf, 14);
  assert.equal(values.shares, 8);
  assert.match(src.shares[0], /NetIncomeLoss \/ EarningsPerShareDiluted/);
  assert.equal(values.operatingIncome, null); // 없는 값은 지어내지 않음
  const s = companySummary(c);
  near(s.growth, 0.12);
  near(s.debtToEquity, 0.5);
  assert.equal(s.opMargin, null);
  assert.equal(normalizeCompany({}, { ticker: 'X', cik: 2 }), null);
});

test('SEC: 한 회사가 실패해도 나머지는 받는다', async () => {
  const log = [];
  const out = await fetchCompanies({
    config: { companies: [{ ticker: 'BAD', cik: 9 }, { ticker: 'TST', cik: 1 }], years: 5 },
    fetchImpl: async (url) => (url.includes('0000000009') ? { ok: false, status: 503 } : { ok: true, json: async () => FACTS }),
    wait: async () => {},
    log: (m) => log.push(m)
  });
  assert.deepEqual(out.map((c) => c.ticker), ['TST']);
  assert.match(log.join(), /BAD.*503/);
});

const ATOM = `<feed><entry><id>http://arxiv.org/abs/2412.00001v2</id><title>Deep &amp; Hedging</title><summary>${'word '.repeat(300)}</summary>
<published>2026-12-20T10:00:00Z</published><author><name>A. One</name></author><author><name>B. Two</name></author>
<category term="q-fin.PR"/><category term="q-fin.PR"/></entry><entry><id>nothing</id><title>bad</title></entry></feed>`;

test('arXiv: 제목·저자·분류를 읽고 긴 초록은 자른다', async () => {
  const [p, ...rest] = parseArxiv(ATOM);
  assert.equal(rest.length, 0);
  assert.equal(p.id, '2412.00001');
  assert.equal(p.title, 'Deep & Hedging');
  assert.deepEqual(p.authors, ['A. One', 'B. Two']);
  assert.deepEqual(p.cats, ['q-fin.PR']);
  assert.ok(p.summary.length <= 701 && p.summary.endsWith('…'));
  assert.equal(p.url, 'https://arxiv.org/abs/2412.00001');
  const waits = [];
  const all = await fetchPapers({ config: { categories: [{ id: 'q-fin.PR' }, { id: 'q-fin.RM' }] }, fetchImpl: async () => ({ ok: true, text: async () => ATOM }), wait: async (ms) => waits.push(ms) });
  assert.equal(all.length, 1); // 두 분야에 걸친 논문은 한 번만
  assert.deepEqual(waits, [3000]); // 요청 사이 3초
});

const BASE = { revenue: 1000, fcfMargin: 0.2, growth: 0.05, terminalGrowth: 0.03, discountRate: 0.09, years: 10, netDebt: 100, shares: 10 };

test('적정가치: 성장률이 일정하면 고든 모형과 같다', () => {
  const v = fcffValuation({ ...BASE, growth: 0.03, netDebt: 0 });
  near(v.enterpriseValue, (1000 * 1.03 * 0.2) / (0.09 - 0.03), 1e-6);
  near(v.pvForecast + v.pvTerminal, v.enterpriseValue, 1e-6);
  near(fcffValuation({ ...BASE, growth: 0.03 }).perShare, v.perShare - 10, 1e-9);
});

test('적정가치: 역산은 원래 성장률을 되찾고, 민감도와 범위의 순서가 맞다', () => {
  const v = fcffValuation(BASE);
  near(impliedGrowth(BASE, v.perShare), 0.05, 1e-5);
  assert.equal(impliedGrowth(BASE, 1e9), null);
  const g = sensitivityGrid(BASE, { rates: [0.08, 0.1], growths: [0.02, 0.078] });
  assert.ok(g[0][0] > g[1][0]);
  assert.equal(g[0][1], null); // 할인율과 성장률이 거의 같으면 비움
  const r = fairValueRange(BASE, { paths: 500 });
  assert.ok(r.p5 < r.p25 && r.p25 < r.median && r.median < r.p75 && r.p75 < r.p95);
  assert.equal(fairValueRange(BASE, { paths: 500 }).median, r.median); // 같은 씨앗이면 같은 값
  assert.throws(() => fcffValuation({ ...BASE, shares: 0 }), RangeError);
  assert.throws(() => fcffValuation({ ...BASE, growth: NaN }), RangeError);
});

test('기업 화면: 출발 가정은 범위 안에 있고 공시 주소는 형식을 확인한다', () => {
  const a = defaultAssumptions(normalizeCompany(FACTS, { ticker: 'TST', cik: 1 }));
  assert.ok(Number.isFinite(fcffValuation(a.input ?? a).perShare));
  assert.equal(secFilingUrl(34088, '0000034088-21-000012'), 'https://www.sec.gov/Archives/edgar/data/34088/000003408821000012/');
  assert.equal(secFilingUrl(1, '"><script>'), null);
});

for (const item of REPRO) {
  test(`고전 재현: ${item.title ?? item.paper ?? item.id}`, () => assert.equal(runRepro(item).ok, true));
}
