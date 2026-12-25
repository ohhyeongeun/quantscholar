// 대만 주식(증권거래소 TWSE, 타이베이거래소 TPEx)과 선물·옵션(TAIFEX)의 하루 시세.
// 세 거래소의 자료는 정부 데이터 포털(data.gov.tw)에 政府資料開放授權條款 第1版으로 올라 있어 출처를 밝히면 다시 보여 줄 수 있습니다.
//   상장 11549, 장외 11370, 선물 11319, 옵션 11320, 옵션 델타 11321
import { impliedForward } from '../../site/js/quant/derivatives.js';

export const OGDL_URL = 'https://data.gov.tw/license';
export const OGDL_NOTICE = '臺灣證券交易所, 證券櫃檯買賣中心, 臺灣期貨交易所: 此開放資料依政府資料開放授權條款 (Open Government Data License) 進行公眾釋出，使用者於遵守本條款各項規定之前提下，得利用之。';
const TWSE = 'https://openapi.twse.com.tw/v1';
const TPEX = 'https://www.tpex.org.tw/openapi/v1';
const TAIFEX = 'https://openapi.taifex.com.tw/v1';

const num = (v) => {
  const s = String(v ?? '').replace(/,/g, '').trim();
  return /^[+-]?\d*\.?\d+$/.test(s) ? Number(s) : null;
};
const round = (x, d) => Math.round(x * 10 ** d) / 10 ** d;
/** 민국 연도(1151224) 또는 서기(20261224) → 2026-12-24 */
export function rocDate(s) {
  const m = /^(\d{3,4})(\d{2})(\d{2})$/.exec(String(s ?? ''));
  if (!m) return null;
  const y = m[1].length === 3 ? Number(m[1]) + 1911 : Number(m[1]);
  return `${y}-${m[2]}-${m[3]}`;
}

async function getJson(fetchImpl, url) {
  const res = await fetchImpl(url, { headers: { 'User-Agent': 'QuantScholar data builder', Accept: 'application/json' }, signal: AbortSignal.timeout(60000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const json = await res.json();
  if (!Array.isArray(json)) throw new Error('목록이 아닌 응답');
  return json;
}
/** 여러 주소를 함께 받고, 못 받은 것은 빈 목록으로 둡니다. */
async function getAll(fetchImpl, urls, log) {
  const out = {};
  await Promise.all(Object.entries(urls).map(async ([k, url]) => {
    try {
      out[k] = await getJson(fetchImpl, url);
    } catch (err) {
      log(`  ! 대만 ${k}: ${err.message}`);
      out[k] = [];
    }
  }));
  return out;
}

// 대만 산업 분류 번호. 두 거래소가 같은 번호를 씁니다.
export const INDUSTRIES = {
  '01': '시멘트', '02': '식품', '03': '플라스틱', '04': '섬유', '05': '전기기계', '06': '전선', '08': '유리·도자기', '09': '제지', 10: '철강', 11: '고무', 12: '자동차', 14: '건설', 15: '해운·운송', 16: '관광·외식', 17: '금융', 18: '유통', 20: '기타', 21: '화학', 22: '바이오·의료', 23: '석유·가스', 24: '반도체', 25: '컴퓨터·주변기기', 26: '광전자', 27: '통신', 28: '전자부품', 29: '전자유통', 30: '정보서비스', 31: '기타 전자', 32: '문화·콘텐츠', 33: '농업기술', 35: '친환경·에너지', 36: '디지털·클라우드', 37: '스포츠·레저', 38: '생활용품'
};

/** 두 거래소의 표를 한 모양으로: 보통주만(4자리 코드에 회사 정보가 있는 것) */
export function mergeStocks({ twse = [], twseInfo = [], twseRatio = [], tpex = [], tpexInfo = [], tpexRatio = [] }) {
  const info = new Map();
  for (const r of twseInfo) info.set(r['公司代號'], { e: r['英文簡稱'], i: r['產業別'], s: num(r['已發行普通股數或TDR原股發行股數']) });
  for (const r of tpexInfo) info.set(r.SecuritiesCompanyCode, { e: r.Symbol, i: r.SecuritiesIndustryCode, s: num(r.IssueShares) });
  const ratio = new Map();
  for (const r of twseRatio) ratio.set(r.Code, [num(r.PEratio), num(r.PBratio), num(r.DividendYield)]);
  for (const r of tpexRatio) ratio.set(r.SecuritiesCompanyCode, [num(r.PriceEarningRatio), num(r.PriceBookRatio), num(r.YieldRatio)]);
  const row = (m, code, name, p, ch, v, t) => {
    const x = info.get(code);
    if (!/^\d{4}$/.test(code ?? '') || !x || !(p > 0)) return null;
    const [pe, pb, dy] = ratio.get(code) ?? [];
    const base = ch == null ? null : p - ch;
    return {
      c: code, n: String(name).trim(), e: String(x.e ?? '').replace(/\u3000/g, ' ').trim() || undefined, m, i: INDUSTRIES[x.i] ?? '기타',
      p, r: base > 0 ? round((ch / base) * 100, 2) : null, v, t, k: x.s ? Math.round(x.s * p) : null, pe: pe || null, pb: pb || null, dy: dy ?? null
    };
  };
  return [
    ...twse.map((r) => row('TWSE', r.Code, r.Name, num(r.ClosingPrice), num(r.Change), num(r.TradeVolume), num(r.TradeValue))),
    ...tpex.map((r) => row('TPEx', r.SecuritiesCompanyCode, r.CompanyName, num(r.Close), num(r.Change), num(r.TradingShares), num(r.TransactionAmount)))
  ].filter(Boolean).sort((a, b) => (b.k ?? 0) - (a.k ?? 0));
}

const INDEX_NAMES = { 發行量加權股價指數: '대만 가권지수', 臺灣50指數: '대만 50', 半導體類指數: '반도체', 金融保險類指數: '금융·보험', 電子工業類指數: '전자' };
export function pickIndices(rows) {
  return Object.entries(INDEX_NAMES).flatMap(([zh, name]) => {
    const r = rows.find((x) => x['指數'] === zh);
    const close = num(r?.['收盤指數']);
    if (close == null) return [];
    const sign = r['漲跌'] === '-' ? -1 : 1;
    const abs = (v) => (num(v) == null ? null : sign * Math.abs(num(v)));
    return [{ name, close, change: abs(r['漲跌點數']), changePct: abs(r['漲跌百分比']) }];
  });
}

export async function fetchTaiwanStocks({ fetchImpl = fetch, log = () => {} } = {}) {
  const got = await getAll(fetchImpl, {
    twse: `${TWSE}/exchangeReport/STOCK_DAY_ALL`, twseInfo: `${TWSE}/opendata/t187ap03_L`, twseRatio: `${TWSE}/exchangeReport/BWIBBU_ALL`, index: `${TWSE}/exchangeReport/MI_INDEX`,
    tpex: `${TPEX}/tpex_mainboard_quotes`, tpexInfo: `${TPEX}/mopsfin_t187ap03_O`, tpexRatio: `${TPEX}/tpex_mainboard_peratio_analysis`
  }, log);
  const items = mergeStocks(got);
  // 한쪽 거래소만 받은 날은 반쪽 목록으로 덮지 않도록 비웁니다.
  if (!items.some((x) => x.m === 'TWSE') || !items.some((x) => x.m === 'TPEx')) return null;
  return { date: rocDate(got.twse[0]?.Date), dateTpex: rocDate(got.tpex[0]?.Date), currency: 'TWD', indices: pickIndices(got.index), items };
}

// ── 선물·옵션 ──
const REGULAR = '一般';
const MONTH = 'ContractMonth(Week)';
const FUTURES = { TX: '가권지수 선물', TE: '전자업종 선물', TF: '금융업종 선물' };

/** 셋째 수요일(월물). 델타 표에 만기일이 없을 때만 씁니다. */
export function thirdWednesday(ym) {
  const [y, m] = [Number(ym.slice(0, 4)), Number(ym.slice(4, 6))];
  const first = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
  return `${y}-${String(m).padStart(2, '0')}-${String(1 + ((3 - first + 7) % 7) + 14).padStart(2, '0')}`;
}

export function normalizeDerivatives({ futures = [], options = [], delta = [], maxExpiries = 8 }) {
  const reg = (r) => r.TradingSession === REGULAR;
  const fut = [];
  for (const r of futures) {
    if (!reg(r) || !FUTURES[r.Contract] || !/^\d{6}$/.test(r[MONTH])) continue;
    const settle = num(r.SettlementPrice);
    if (settle == null) continue;
    fut.push({ code: r.Contract, name: FUTURES[r.Contract], month: r[MONTH], expiry: thirdWednesday(r[MONTH]), settle, last: num(r.Last), change: num(r.Change), volume: num(r.Volume), oi: num(r.OpenInterest) });
  }
  const date = rocDate(options.find((r) => r.Contract === 'TXO')?.Date ?? futures[0]?.Date);
  const official = new Map();
  const expiry = new Map();
  for (const r of delta) {
    if (r.Contract !== 'TXO') continue;
    official.set(`${r[MONTH]}|${Number(r.StrikePrice)}|${r.CallPut}`, num(r.Delta));
    if (rocDate(r.ContractSettlementDay)) expiry.set(r[MONTH], rocDate(r.ContractSettlementDay));
  }
  const months = new Map();
  for (const r of options) {
    if (r.Contract !== 'TXO' || !reg(r)) continue;
    const K = num(r.StrikePrice);
    const settle = num(r.SettlementPrice);
    if (K == null || settle == null) continue;
    if (!months.has(r[MONTH])) months.set(r[MONTH], new Map());
    const m = months.get(r[MONTH]);
    if (!m.has(K)) m.set(K, { K, call: null, put: null });
    m.get(K)[r.CallPut === '買權' ? 'call' : 'put'] = [settle, num(r.OpenInterest) ?? 0, num(r.Volume) ?? 0, official.get(`${r[MONTH]}|${K}|${r.CallPut}`) ?? null];
  }
  const chains = [];
  for (const [month, strikes] of months) {
    const exp = expiry.get(month) ?? (/^\d{6}$/.test(month) ? thirdWednesday(month) : null);
    const days = exp && date ? Math.round((Date.parse(exp) - Date.parse(date)) / 86400000) : 0;
    if (!(days > 0)) continue;
    const rows = [...strikes.values()].sort((a, b) => a.K - b.K);
    const f = impliedForward(rows.filter((r) => r.call && r.put).map((r) => ({ K: r.K, call: r.call[0], put: r.put[0] })), days / 365);
    if (!f) continue;
    chains.push({ month, expiry: exp, days, forward: round(f.forward, 2), rate: round(f.rate, 6), rows: rows.map((r) => [r.K, r.call, r.put]) });
  }
  chains.sort((a, b) => a.days - b.days);
  return { date, futures: fut, options: { code: 'TXO', name: '가권지수 옵션', currency: 'TWD', multiplier: 50, chains: chains.slice(0, maxExpiries) } };
}

export async function fetchTaifex({ fetchImpl = fetch, log = () => {} } = {}) {
  const got = await getAll(fetchImpl, { futures: `${TAIFEX}/DailyMarketReportFut`, options: `${TAIFEX}/DailyMarketReportOpt`, delta: `${TAIFEX}/DailyOptionsDelta` }, log);
  const d = normalizeDerivatives(got);
  return d.futures.length && d.options.chains.length ? d : null;
}
