// SEC EDGAR XBRL(companyfacts)에서 미국 상장사의 연간 재무제표를 받습니다. 키가 필요 없습니다.
// 미국 정부 공개 자료라 다시 보여 줄 수 있습니다: https://www.sec.gov/about/privacy-information#dissemination
// 공정 이용 기준: 초당 10회 이하, 자동 접속은 User-Agent로 밝히기 https://www.sec.gov/os/accessing-edgar-data
//
// 숫자마다 어떤 XBRL 항목(tag)과 어떤 공시(accn)에서 왔는지 함께 남겨, 화면에서 원문을 바로 확인할 수 있게 합니다.
const BASE = 'https://data.sec.gov/api/xbrl/companyfacts';
export const SEC_URL = 'https://www.sec.gov/edgar/search/';
const DEFAULT_UA = 'QuantScholar data builder';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const DAY = 86400000;

// 회사마다 쓰는 항목 이름이 달라 앞에서부터 차례로 찾습니다. 해마다 먼저 나온 항목을 씁니다.
export const TAGS = {
  revenue: ['Revenues', 'RevenueFromContractWithCustomerExcludingAssessedTax', 'RevenueFromContractWithCustomerIncludingAssessedTax', 'SalesRevenueNet'],
  operatingIncome: ['OperatingIncomeLoss'],
  netIncome: ['NetIncomeLoss', 'ProfitLoss'],
  cfo: ['NetCashProvidedByUsedInOperatingActivities', 'NetCashProvidedByUsedInOperatingActivitiesContinuingOperations'],
  capex: ['PaymentsToAcquirePropertyPlantAndEquipment', 'PaymentsToAcquireProductiveAssets', 'PaymentsToAcquireOtherPropertyPlantAndEquipment', 'PaymentsForCapitalImprovements'],
  assets: ['Assets'],
  equity: ['StockholdersEquity', 'StockholdersEquityIncludingPortionAttributableToNoncontrollingInterest'],
  cash: ['CashAndCashEquivalentsAtCarryingValue', 'CashCashEquivalentsRestrictedCashAndRestrictedCashEquivalents'],
  shares: ['WeightedAverageNumberOfDilutedSharesOutstanding', 'WeightedAverageNumberOfDilutedSharesOutstandingAdjustment'],
  eps: ['EarningsPerShareDiluted', 'EarningsPerShareBasicAndDiluted']
};
const DEBT_LONG = ['LongTermDebtNoncurrent', 'LongTermDebtAndCapitalLeaseObligations'];
const DEBT_CURRENT = ['LongTermDebtCurrent', 'LongTermDebtAndCapitalLeaseObligationsCurrent', 'DebtCurrent'];
const DEBT_TOTAL = ['LongTermDebt', 'DebtInstrumentCarryingAmount'];

/** 한 항목의 연간 값: { '2025-09-27': { v, tag, accn, filed } }. 같은 기간이면 가장 늦게 낸 공시(정정 포함)를 씁니다. */
export function annualFacts(gaap, tag) {
  const out = {};
  const units = gaap?.[tag]?.units ?? {};
  for (const rows of Object.values(units)) {
    for (const r of rows) {
      if (!/^10-K/.test(r.form ?? '') || !Number.isFinite(r.val)) continue;
      if (r.start) {
        const days = (Date.parse(r.end) - Date.parse(r.start)) / DAY;
        if (days < 340 || days > 380) continue;
      }
      const cur = out[r.end];
      if (!cur || r.filed > cur.filed) out[r.end] = { v: r.val, tag, accn: r.accn, filed: r.filed };
    }
  }
  return out;
}

const firstOf = (gaap, tags, end) => {
  for (const t of tags) {
    const f = annualFacts(gaap, t)[end];
    if (f) return f;
  }
  return null;
};

/** 부채: 장기+유동, 없으면 합계 항목 */
function debtAt(gaap, end) {
  const long = firstOf(gaap, DEBT_LONG, end);
  const cur = firstOf(gaap, DEBT_CURRENT, end);
  if (long) return { ...long, v: long.v + (cur?.v ?? 0), tag: cur ? `${long.tag} + ${cur.tag}` : long.tag };
  return firstOf(gaap, DEBT_TOTAL, end) ?? null;
}

/** companyfacts 응답 → { name, cik, years: [{ end, values, src }] } (오래된 해부터) */
export function normalizeCompany(json, { ticker, cik, years = 8 }) {
  const gaap = json?.facts?.['us-gaap'];
  if (!gaap) return null;
  // 결산일은 순이익이 있는 해를 기준으로 잡습니다.
  const ends = [...new Set(TAGS.netIncome.flatMap((t) => Object.keys(annualFacts(gaap, t))))].sort().slice(-years);
  const facts = Object.fromEntries(Object.entries(TAGS).map(([k, tags]) => [k, tags.map((t) => annualFacts(gaap, t))]));
  const rows = ends.map((end) => {
    const values = {};
    const src = {};
    for (const k of Object.keys(TAGS)) {
      const f = facts[k].map((m) => m[end]).find(Boolean);
      values[k] = f?.v ?? null;
      if (f) src[k] = [f.tag, f.accn];
    }
    // 희석 주식 수를 따로 적지 않는 회사(예: 엑슨모빌)는 순이익 ÷ 희석 EPS로 구합니다.
    if (values.shares == null && values.netIncome != null && values.eps) {
      values.shares = Math.round(values.netIncome / values.eps);
      src.shares = [`${src.netIncome[0]} / ${src.eps[0]}`, src.eps[1]];
    }
    const debt = debtAt(gaap, end);
    values.debt = debt?.v ?? null;
    if (debt) src.debt = [debt.tag, debt.accn];
    values.fcf = values.cfo != null && values.capex != null ? values.cfo - values.capex : null;
    return { end, values, src };
  });
  if (!rows.length) return null;
  return { ticker, cik, name: json.entityName ?? ticker, years: rows };
}

const div = (a, b) => (a != null && b ? a / b : null);

/** 목록 화면용 최신 연도 비율 */
export function companySummary(c) {
  const last = c.years[c.years.length - 1];
  const prev = c.years[c.years.length - 2];
  const base = c.years[Math.max(0, c.years.length - 4)];
  const v = last.values;
  const n = c.years.length - 1 - Math.max(0, c.years.length - 4);
  const cagr = n > 0 && base.values.revenue > 0 && v.revenue > 0 ? (v.revenue / base.values.revenue) ** (1 / n) - 1 : null;
  return {
    t: c.ticker,
    n: c.name,
    end: last.end,
    revenue: v.revenue,
    growth: prev?.values.revenue ? div(v.revenue - prev.values.revenue, prev.values.revenue) : null,
    cagr3: cagr,
    opMargin: div(v.operatingIncome, v.revenue),
    netMargin: div(v.netIncome, v.revenue),
    fcfMargin: div(v.fcf, v.revenue),
    roe: v.equity > 0 ? div(v.netIncome, v.equity) : null,
    debtToEquity: v.equity > 0 ? div(v.debt, v.equity) : null
  };
}

export async function fetchCompanies({ config, fetchImpl = fetch, userAgent = DEFAULT_UA, log = () => {}, wait = sleep }) {
  const out = [];
  for (const { ticker, cik } of config.companies) {
    try {
      const url = `${BASE}/CIK${String(cik).padStart(10, '0')}.json`;
      const res = await fetchImpl(url, { headers: { 'User-Agent': userAgent, Accept: 'application/json' }, signal: AbortSignal.timeout(60000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const c = normalizeCompany(await res.json(), { ticker, cik, years: config.years });
      if (c) out.push(c);
      else log(`  ! SEC ${ticker}: 연간 재무 자료가 없습니다`);
    } catch (err) {
      log(`  ! SEC ${ticker}: ${err.message}`);
    }
    await wait(150);
  }
  return out;
}
