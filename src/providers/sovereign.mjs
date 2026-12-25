// 나라별 국채 수익률 곡선. 모두 정부·중앙은행이 키 없이 여는 자료이고, 출처를 밝히면 다시 보여 줄 수 있습니다.
//  - 미국 재무부: 미국 정부 공개 자료
//  - 일본 재무성: 公共データ利用規約 1.0 (PDL1.0, 출처 표시)
//  - 독일 분데스방크: ESCB 통계 재사용 정책(출처 표시, 무료 재사용)
//  - 노르웨이 중앙은행: 출처를 밝히면 복제 가능, 내용은 바꾸지 않음
// 어떤 기관을 볼지는 OpenBB(Apache-2.0)와 Fincept Terminal(AGPL-3.0)의 공급자 목록을 참고했고, 코드는 새로 썼습니다.
//
// 곡선 종류(kind): par = 액면가 채권의 만기수익률, zero = 이자 없는 채권의 수익률
const TIMEOUT = 40000;
const DAY = 86400000;

const num = (v) => {
  const s = String(v ?? '').trim();
  if (!/^[+-]?\d+(\.\d+)?$/.test(s)) return null;
  return Number(s);
};
const isoDate = (y, m, d) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
const lines = (text) => text.replace(/^\ufeff/, '').split(/\r?\n/).filter((l) => l.trim());
const cells = (line, sep = ',') => line.split(sep).map((c) => c.trim().replace(/^"|"$/g, ''));

/** "1.5 Month" "10 Yr" "3M" "40Y" "12M" → 년 */
export function tenorYears(label) {
  const m = /^([\d.]+)\s*(m|mo|month|months|y|yr|year|years)$/i.exec(String(label).trim());
  if (!m) return null;
  return /^m/i.test(m[2]) ? Number(m[1]) / 12 : Number(m[1]);
}

/** 첫 칸이 날짜, 나머지가 만기인 표. readDate가 null을 주는 줄은 건너뜁니다. */
function parseWide(text, readDate) {
  const rows = lines(text).map((l) => cells(l));
  const at = rows.findIndex((r) => /^date$/i.test(r[0]));
  if (at < 0) throw new Error('표 머리글을 찾지 못했습니다');
  const tenors = rows[at].map(tenorYears);
  const out = [];
  for (const r of rows.slice(at + 1)) {
    const date = readDate(r[0]);
    if (!date) continue;
    const y = {};
    r.forEach((v, i) => {
      const n = num(v);
      if (tenors[i] != null && n != null) y[tenors[i]] = n;
    });
    if (Object.keys(y).length) out.push({ date, y });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

export const parseTreasury = (text) => parseWide(text, (s) => {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s);
  return m && isoDate(m[3], m[1], m[2]);
});
export const parseJgb = (text) => parseWide(text, (s) => {
  const m = /^(\d{4})\/(\d{1,2})\/(\d{1,2})$/.exec(s);
  return m && isoDate(m[1], m[2], m[3]);
});

/** 만기마다 한 줄씩 있는 긴 표 */
function parseLong(text, tenorCol, readTenor) {
  const [head, ...rows] = lines(text).map((l) => cells(l, ';'));
  const [ti, di, vi] = [tenorCol, 'TIME_PERIOD', 'OBS_VALUE'].map((c) => head.indexOf(c));
  if (Math.min(ti, di, vi) < 0) throw new Error('표 머리글을 찾지 못했습니다');
  const by = new Map();
  for (const r of rows) {
    const t = readTenor(r[ti]);
    const v = num(r[vi]);
    if (t == null || v == null || !/^\d{4}-\d{2}-\d{2}$/.test(r[di])) continue;
    if (!by.has(r[di])) by.set(r[di], {});
    by.get(r[di])[t] = v;
  }
  return [...by].map(([date, y]) => ({ date, y })).sort((a, b) => a.date.localeCompare(b.date));
}
export const parseBundesbank = (text) => parseLong(text, 'BBK_SEIS_MATURITY', (s) => {
  const m = /^R(\d{2})XX$/.exec(s ?? '');
  return m && Number(m[1]);
});
export const parseNorges = (text) => parseLong(text, 'TENOR', tenorYears);

const UST = (y) => `https://home.treasury.gov/resource-center/data-chart-center/interest-rates/daily-treasury-rates.csv/${y}/all?type=daily_treasury_yield_curve&field_tdr_date_value=${y}&page&_format=csv`;
const JGB = 'https://www.mof.go.jp/english/policy/jgbs/reference/interest_rate/';
const BUBA_TENORS = ['01', '02', '03', '05', '07', '10', '15', '20', '30'].map((t) => `R${t}XX`).join('+');

export const CURVES = [
  {
    id: 'US', name: '미국', currency: 'USD', kind: 'par', freq: 2,
    source: '미국 재무부 Daily Treasury Par Yield Curve Rates', url: 'https://home.treasury.gov/resource-center/data-chart-center/interest-rates/TextView?type=daily_treasury_yield_curve',
    urls: (d) => [UST(d.getUTCFullYear() - 1), UST(d.getUTCFullYear())], parse: parseTreasury
  },
  {
    id: 'JP', name: '일본', currency: 'JPY', kind: 'par', freq: 2,
    source: '일본 재무성 国債金利情報 (PDL1.0)', url: 'https://www.mof.go.jp/english/policy/jgbs/reference/interest_rate/index.htm',
    urls: () => [`${JGB}historical/jgbcme_all.csv`, `${JGB}jgbcme.csv`], parse: parseJgb
  },
  {
    id: 'DE', name: '독일', currency: 'EUR', kind: 'zero', freq: 1,
    source: 'Deutsche Bundesbank, Zinsstrukturkurve (Svensson)', url: 'https://www.bundesbank.de/en/statistics/money-and-capital-markets/interest-rates-and-yields',
    urls: () => [`https://api.statistiken.bundesbank.de/rest/data/BBSIS/D.I.ZST.ZI.EUR.S1311.B.A604.${BUBA_TENORS}.R.A.A._Z._Z.A?lastNObservations=400&format=sdmx_csv&detail=dataonly`], parse: parseBundesbank
  },
  {
    id: 'NO', name: '노르웨이', currency: 'NOK', kind: 'par', freq: 1,
    source: 'Norges Bank, Government bonds and Treasury bills', url: 'https://www.norges-bank.no/en/topics/Statistics/Interest-rates/',
    urls: () => ['https://data.norges-bank.no/api/data/GOVT_GENERIC_RATES/B...?lastNObservations=270&format=csv'], parse: parseNorges
  }
];

/** 기준일에서 days일 전이거나 그보다 앞선 가장 가까운 날의 곡선 */
export function rowBefore(rows, date, days) {
  const target = new Date(Date.parse(`${date}T00:00:00Z`) - days * DAY).toISOString().slice(0, 10);
  for (let i = rows.length - 1; i >= 0; i--) if (rows[i].date <= target) return rows[i];
  return null;
}

/** 날짜별 표 → 화면에서 쓰는 곡선 하나 */
export function buildCurve(def, rows, { historyDays = 260 } = {}) {
  const last = rows[rows.length - 1];
  if (!last) return null;
  const tenors = Object.keys(last.y).map(Number).sort((a, b) => a - b);
  if (tenors.length < 3) return null;
  const at = (r) => (r ? { date: r.date, y: tenors.map((t) => r.y[t] ?? null) } : null);
  const { id, name, currency, kind, freq, source, url } = def;
  const recent = rows.slice(-historyDays);
  // 2년이 없는 나라는 3년으로 짧은 금리를 봅니다.
  const short = tenors.includes(2) ? 2 : tenors.find((t) => t >= 2 && t < 10);
  const history = {};
  for (const t of [short, 10]) if (t && tenors.includes(t)) history[t] = recent.filter((r) => r.y[t] != null).map((r) => [r.date, r.y[t]]);
  return {
    id, name, currency, kind, freq, source, url, date: last.date, tenors,
    now: at(last).y, prev: at(rows[rows.length - 2]), week: at(rowBefore(rows, last.date, 7)), month: at(rowBefore(rows, last.date, 30)), year: at(rowBefore(rows, last.date, 365)), history
  };
}

async function getText(fetchImpl, url) {
  const res = await fetchImpl(url, { headers: { 'User-Agent': 'QuantScholar data builder' }, signal: AbortSignal.timeout(TIMEOUT) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
}

export async function fetchCurves({ fetchImpl = fetch, today = new Date(), log = () => {} } = {}) {
  const got = await Promise.all(CURVES.map(async (def) => {
    const byDate = new Map();
    for (const url of def.urls(today)) {
      try {
        for (const r of def.parse(await getText(fetchImpl, url))) byDate.set(r.date, r);
      } catch (err) {
        log(`  ! ${def.name} 국채: ${err.message}`);
      }
    }
    const rows = [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
    return buildCurve(def, rows);
  }));
  return got.filter(Boolean);
}

// ── 미국 국채 한 종목씩 ──
const FISCAL = 'https://api.fiscaldata.treasury.gov/services/api/fiscal_service/v1/debt/mspd/mspd_table_3_market';
export const FISCAL_URL = 'https://fiscaldata.treasury.gov/datasets/monthly-statement-public-debt/';

/** 같은 채권을 여러 번 나눠 발행하면 줄이 여럿이라 CUSIP으로 합칩니다. 남은 금액은 첫 줄에만 있습니다(백만 달러). */
export function normalizeTreasuries(rows) {
  const by = new Map();
  for (const r of rows) {
    const cusip = r.security_class2_desc;
    const coupon = num(r.interest_rate_pct);
    if (!/^[0-9A-Z]{9}$/.test(cusip ?? '') || coupon == null || !/^\d{4}-\d{2}-\d{2}$/.test(r.maturity_date ?? '')) continue;
    const amount = num(r.outstanding_amt);
    const cur = by.get(cusip) ?? { id: cusip, type: r.security_class1_desc === 'Bonds' ? 'bond' : 'note', coupon, issue: r.issue_date, maturity: r.maturity_date, amount: null };
    if (r.issue_date < cur.issue) cur.issue = r.issue_date;
    if (amount != null) cur.amount = Math.max(cur.amount ?? 0, amount);
    by.set(cusip, cur);
  }
  return [...by.values()].sort((a, b) => a.maturity.localeCompare(b.maturity) || a.id.localeCompare(b.id));
}

export async function fetchTreasuries({ fetchImpl = fetch } = {}) {
  const get = async (q) => JSON.parse(await getText(fetchImpl, `${FISCAL}?${q}`)).data ?? [];
  const [latest] = await get('sort=-record_date&page%5Bsize%5D=1&fields=record_date');
  if (!latest?.record_date) return null;
  const rows = await get(`filter=record_date:eq:${latest.record_date},security_class1_desc:in:(Notes,Bonds)&page%5Bsize%5D=2000&fields=security_class1_desc,security_class2_desc,interest_rate_pct,issue_date,maturity_date,outstanding_amt`);
  const items = normalizeTreasuries(rows);
  return items.length ? { date: latest.record_date, items } : null;
}
