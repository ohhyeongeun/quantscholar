// API의 알맹이. site/data의 JSON을 읽어 표준 모델로 바꾸고, site/js/quant 엔진으로 계산합니다.
// REST 서버(server.mjs), OpenBB 위젯(openbb.mjs), MCP 서버(src/mcp.mjs)가 모두 이 목록 하나를 씁니다.
// 길(route)마다 이름·설명·입력 형식을 함께 적어 OpenAPI 문서와 MCP 도구 설명이 자동으로 나옵니다.
// 칸 이름은 OpenBB 표준 모델(EquityQuote의 symbol·last_price·change_percent 등)에 맞췄습니다.
import { readFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FIELDS, MARKETS, screen } from '../../site/js/screen.js';
import { searchStocks } from '../../site/js/format.js';
import { REPRO, runRepro } from '../../site/js/repro.js';
import { FRONTIER, runChecks } from '../../site/js/frontier.js';
import { filterTaiwan } from '../../site/js/taiwan-view.js';
import { BARRIERS, EXTRA_DEFAULTS, PRICERS, priceOption } from '../../site/js/quant/pricers.js';
import * as Q from '../../site/js/quant/index.js';

export const DATA_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', 'site', 'data');

export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

/** 파일을 읽어 두고 60초 동안 다시 씁니다(데이터는 하루 두 번 바뀝니다). */
export function createStore(dir = DATA_DIR, { ttl = 60000, now = Date.now } = {}) {
  const cache = new Map();
  return async function read(name) {
    const hit = cache.get(name);
    if (hit && now() - hit.at < ttl) return hit.value;
    let value;
    try {
      value = JSON.parse(await readFile(join(dir, `${name}.json`), 'utf8'));
    } catch (err) {
      if (err.code === 'ENOENT') throw new ApiError(404, `${name} 자료가 없습니다`);
      throw err;
    }
    if (cache.size > 200) cache.clear();
    cache.set(name, { at: now(), value });
    return value;
  };
}

const num = (description, extra = {}) => ({ type: 'number', description, ...extra });
const int = (description, def, max = 500) => ({ type: 'integer', description, default: def, minimum: 1, maximum: max });
const str = (description, extra = {}) => ({ type: 'string', description, maxLength: 80, ...extra });

const iso = (d) => (d ? `${String(d).slice(0, 4)}-${String(d).slice(4, 6)}-${String(d).slice(6, 8)}` : null);
const pick = (s, date) => ({
  symbol: s.c,
  name: s.n,
  exchange: s.m === 'US' ? 'KRX' : s.m,
  last_price: s.p,
  change_percent: s.r,
  volume: s.v ?? null,
  turnover: s.t ?? null,
  market_cap: s.k ?? null,
  currency: s.m === 'US' ? (s.cur ?? 'USD') : 'KRW',
  date
});

/** 1년 종가 기록이 있는 종목만 고릅니다. */
async function pickStocks(read, symbols) {
  const by = new Map((await read('risk')).stocks.map((s) => [s.c, s]));
  const codes = [...new Set(symbols.split(','))];
  const bad = codes.filter((c) => !by.has(c));
  if (bad.length) throw new ApiError(422, `1년 기록이 없는 종목입니다: ${bad.join(', ')}`);
  if (codes.length < 2) throw new ApiError(422, '서로 다른 종목이 두 개 이상 필요합니다');
  return codes.map((c) => by.get(c));
}

export const ROUTES = [
  {
    path: '/providers', tool: 'list_providers', tag: '자료', summary: '데이터 공급자와 이용 조건',
    async run(_, read) {
      const r = await read('providers');
      return r.providers.map((p) => ({ id: p.id, name: p.name, models: p.models.join(', '), use: p.use, needs_key: p.needsKey, license: p.license, url: p.url }));
    }
  },
  {
    path: '/equity/quote', tool: 'equity_quote', tag: '주식', summary: '한국거래소 종목의 하루 종가 시세',
    params: { symbol: str('종목 코드. 쉼표로 여러 개 (예: 005930,000660)', { maxLength: 400 }) }, required: ['symbol'],
    async run({ symbol }, read) {
      const [stocks, market] = await Promise.all([read('stocks'), read('market')]);
      const by = new Map(stocks.map((s) => [s.c, s]));
      const rows = symbol.split(',').map((c) => by.get(c.trim())).filter(Boolean);
      if (!rows.length) throw new ApiError(404, '그런 종목 코드가 없습니다');
      return rows.map((s) => pick(s, iso(s.m === 'US' ? market.asOf.us : market.asOf.kr)));
    }
  },
  {
    path: '/equity/search', tool: 'equity_search', tag: '주식', summary: '이름이나 코드로 종목 찾기',
    params: { query: str('찾을 이름이나 코드'), limit: int('최대 개수', 20, 100) }, required: ['query'],
    async run({ query, limit }, read) {
      return searchStocks(await read('stocks'), query, limit).map((s) => ({ symbol: s.c, name: s.n, exchange: s.m }));
    }
  },
  {
    path: '/equity/screener', tool: 'equity_screener', tag: '주식', summary: '조건에 맞는 한국 종목 거르기',
    params: {
      market: str('시장', { enum: MARKETS }),
      price_min: num('최소 종가(원)'), price_max: num('최대 종가(원)'),
      change_min: num('최소 등락률(%)'), change_max: num('최대 등락률(%)'),
      turnover_min: num('최소 거래대금(원)'), market_cap_min: num('최소 시가총액(원)'), market_cap_max: num('최대 시가총액(원)'),
      sort: str('정렬 기준: p 종가, r 등락률, v 거래량, t 거래대금, k 시가총액, turn 회전율', { enum: Object.keys(FIELDS), default: 'k' }),
      order: str('정렬 방향', { enum: ['desc', 'asc'], default: 'desc' }), limit: int('최대 개수', 50)
    },
    async run(a, read) {
      const [stocks, market] = await Promise.all([read('stocks'), read('market')]);
      const rows = screen(stocks, {
        market: a.market, sort: a.sort, desc: a.order !== 'asc',
        p: [a.price_min, a.price_max], r: [a.change_min, a.change_max], t: [a.turnover_min, null], k: [a.market_cap_min, a.market_cap_max]
      });
      return rows.slice(0, a.limit).map((s) => ({ ...pick(s, iso(market.asOf.kr)), turnover_rate: s.turn == null ? null : Math.round(s.turn * 1e4) / 1e4 }));
    }
  },
  {
    path: '/index/quotes', tool: 'index_quotes', tag: '시장', summary: '코스피·코스닥 지수와 대표 ETF',
    async run(_, read) {
      const m = await read('market');
      return [
        ...m.kr.indices.map((i) => ({ symbol: i.name, name: i.name, last_price: i.close, change_percent: i.changePct, date: iso(i.date) })),
        ...m.us.strip.map((s) => ({ symbol: s.code, name: s.name, last_price: s.close, change_percent: s.changePct, date: iso(m.asOf.us) }))
      ];
    }
  },
  {
    path: '/market/summary', tool: 'market_summary', tag: '시장', summary: '오늘의 시장 요약·심리·테마',
    async run(_, read) {
      const m = await read('market');
      return {
        date: iso(m.asOf.kr), demo: m.demo, headline: m.kr.briefing.headline, points: m.kr.briefing.bullets,
        sentiment: m.kr.sentiment, breadth: { up: m.kr.breadth.up, down: m.kr.breadth.down, flat: m.kr.breadth.flat },
        themes: m.kr.themes.all.map((t) => ({ name: t.name, change_percent: t.avgChangePct, leader: t.leader?.name ?? null }))
      };
    }
  },
  {
    path: '/economy/search', tool: 'economy_search', tag: '경제', summary: '받아 둔 FRED 경제 지표 찾기',
    params: { query: str('찾을 말(영문 제목 또는 시리즈 ID)', { default: '' }), limit: int('최대 개수', 30, 300) },
    async run({ query, limit }, read) {
      const words = query.toLowerCase().split(/\s+/).filter(Boolean);
      const { items } = await read('fred/index');
      return items.filter((x) => words.every((w) => `${x.id} ${x.title}`.toLowerCase().includes(w))).slice(0, limit);
    }
  },
  {
    path: '/economy/series', tool: 'economy_series', tag: '경제', summary: 'FRED 지표 시계열',
    params: { id: str('시리즈 ID (예: DGS10)', { pattern: '^[A-Za-z0-9_.]{1,40}$' }), limit: int('최근 몇 개', 500, 5000) }, required: ['id'],
    async run({ id, limit }, read) {
      const points = await read(`fred/s/${id}`);
      return points.slice(-limit).map(([date, value]) => ({ date, value }));
    }
  },
  {
    path: '/news', tool: 'news', tag: '뉴스', summary: '뉴스 제목과 링크',
    params: { query: str('제목에 든 말', { default: '' }), lang: str('기사 언어', { enum: ['ko', 'en', 'zh'] }), limit: int('최대 개수', 30, 200) },
    async run({ query, lang, limit }, read) {
      const { items } = await read('news');
      const q = query.toLowerCase();
      return items
        .filter((n) => n.title.toLowerCase().includes(q) && (!lang || (n.lang ?? (n.region === '해외' ? 'en' : 'ko')) === lang))
        .slice(0, limit)
        .map((n) => ({ date: n.publishedAt, title: n.title, source: n.source, url: n.url, outlets: n.outlets ?? 1 }));
    }
  },
  {
    path: '/research/papers', tool: 'research_papers', tag: '연구', summary: 'arXiv 계량금융 새 논문',
    params: { query: str('제목·초록에 든 말', { default: '' }), category: str('분야 (예: q-fin.RM)', { pattern: '^q-fin\\.[A-Z]{2}$' }), limit: int('최대 개수', 20, 200) },
    async run({ query, category, limit }, read) {
      const { items } = await read('papers');
      const words = query.toLowerCase().split(/\s+/).filter(Boolean);
      return items
        .filter((p) => (!category || p.cats.includes(category)) && words.every((w) => `${p.title} ${p.summary}`.toLowerCase().includes(w)))
        .slice(0, limit)
        .map((p) => ({ date: p.published?.slice(0, 10), title: p.title, authors: p.authors.join(', '), categories: p.cats.join(', '), url: p.url, abstract: p.summary }));
    }
  },
  {
    path: '/research/replications', tool: 'research_replications', tag: '연구', summary: '고전 논문의 성질을 엔진으로 다시 계산해 확인',
    async run() {
      return REPRO.map((x) => {
        const r = runRepro(x);
        return { paper: `${x.authors} (${x.year}) ${x.title}`, doi: x.doi, claim: x.claim, value: r.value, expected: x.expect, tolerance: x.tol, ok: r.ok, function: x.fn };
      });
    }
  },
  {
    path: '/research/models', tool: 'research_models', tag: '연구', summary: '최신 arXiv 논문의 모형 목록과 논문 값과의 대조',
    async run() {
      return FRONTIER.flatMap((m) => runChecks(m).map((c) => ({ paper: `${m.authors} (${m.published.slice(0, 4)}) ${m.title}`, url: `https://arxiv.org/abs/${m.arxiv}`, claim: c.label, value: c.value, expected: c.paper, tolerance: c.tol, ok: c.ok, own_check: c.own, function: m.fn })));
    }
  },
  {
    path: '/company/list', tool: 'company_list', tag: '기업', summary: '미국 기업 재무 비율 비교 (SEC EDGAR)',
    async run(_, read) {
      const { items } = await read('company/index');
      return items.map((x) => ({ symbol: x.t, name: x.n, period_ending: x.end, revenue: x.revenue, revenue_growth: x.growth, revenue_cagr_3y: x.cagr3, operating_margin: x.opMargin, net_margin: x.netMargin, fcf_margin: x.fcfMargin, return_on_equity: x.roe, debt_to_equity: x.debtToEquity }));
    }
  },
  {
    path: '/company/financials', tool: 'company_financials', tag: '기업', summary: '미국 기업 연간 재무제표 (SEC EDGAR)',
    params: { symbol: str('티커 (예: AAPL)', { pattern: '^[A-Za-z.]{1,8}$' }) }, required: ['symbol'],
    async run({ symbol }, read) {
      const c = await read(`company/${symbol.toUpperCase()}`);
      return c.years.map((y) => ({ symbol: c.ticker, period_ending: y.end, ...y.values }));
    }
  },
  {
    path: '/quant/dcf', tool: 'quant_dcf', tag: '계산', summary: '가정을 넣어 주당 적정가치와 범위 계산',
    params: {
      revenue: num('최근 연 매출'), fcf_margin: num('잉여현금흐름 이익률 (0.2 = 20%)'), growth: num('첫해 매출 성장률'),
      terminal_growth: num('영구 성장률', { default: 0.025 }), discount_rate: num('할인율', { default: 0.09 }),
      years: int('예측 기간(년)', 10, 30), net_debt: num('순부채(부채 − 현금)', { default: 0 }), shares: num('주식 수'), price: num('지금 주가. 넣으면 역산 성장률도 계산')
    },
    required: ['revenue', 'fcf_margin', 'growth', 'shares'],
    async run(a) {
      const input = { revenue: a.revenue, fcfMargin: a.fcf_margin, growth: a.growth, terminalGrowth: a.terminal_growth, discountRate: a.discount_rate, years: a.years, netDebt: a.net_debt, shares: a.shares };
      const { rows, ...v } = Q.fcffValuation(input);
      const { samples, skipped, ...range } = Q.fairValueRange(input, { paths: 2000 });
      return { ...v, range, implied_growth: a.price == null ? null : Q.impliedGrowth(input, a.price), forecast: rows };
    }
  },
  {
    path: '/quant/option', tool: 'quant_option', tag: '계산', summary: '블랙–숄즈–머튼 옵션 가격과 그릭스',
    params: {
      spot: num('기초자산 가격', { exclusiveMinimum: 0 }), strike: num('행사가', { exclusiveMinimum: 0 }), years: num('만기(년)', { exclusiveMinimum: 0 }),
      rate: num('무위험 금리', { default: 0.03 }), dividend: num('배당률', { default: 0 }), volatility: num('변동성', { exclusiveMinimum: 0 }), type: str('종류', { enum: ['call', 'put'], default: 'call' })
    },
    required: ['spot', 'strike', 'years', 'volatility'],
    async run(a) {
      const o = { S: a.spot, K: a.strike, T: a.years, r: a.rate, q: a.dividend, sigma: a.volatility, type: a.type };
      return { price: Q.bsmPrice(o), ...Q.bsmGreeks(o) };
    }
  },
  {
    path: '/fixedincome/curve', tool: 'government_yield_curve', tag: '채권', summary: '나라별 국채 수익률 곡선 (미국·일본·독일·노르웨이)',
    params: { country: str('나라', { enum: ['US', 'JP', 'DE', 'NO'], default: 'US' }) },
    async run({ country }, read) {
      const c = (await read('bonds')).curves.find((x) => x.id === country);
      if (!c) throw new ApiError(404, '그 나라의 곡선이 없습니다');
      const change = (row, i) => (row?.[i] == null || c.now[i] == null ? null : Math.round((c.now[i] - row[i]) * 1e4) / 100);
      return c.tenors.map((t, i) => ({ country: c.id, date: c.date, maturity_years: t, yield_percent: c.now[i], change_1d_bp: change(c.prev?.y, i), change_1m_bp: change(c.month?.y, i), curve_type: c.kind, currency: c.currency, source: c.source }));
    }
  },
  {
    path: '/fixedincome/treasuries', tool: 'us_treasuries', tag: '채권', summary: '미국 국채 종목 목록과 오늘 곡선으로 계산한 이론 가격',
    params: { maturity_from: str('만기 시작일 (예: 2030-01-01)', { pattern: '^\\d{4}-\\d{2}-\\d{2}$' }), maturity_to: str('만기 끝일', { pattern: '^\\d{4}-\\d{2}-\\d{2}$' }), limit: int('최대 개수', 50) },
    async run({ maturity_from: from = '', maturity_to: to = '9999', limit }, read) {
      const { curves, treasuries } = await read('bonds');
      const us = curves.find((c) => c.id === 'US');
      if (!us || !treasuries) throw new ApiError(404, '미국 국채 자료가 없습니다');
      const curve = Q.zeroCurve(us);
      return treasuries.items.filter((b) => b.maturity > us.date && b.maturity >= from && b.maturity <= to).slice(0, limit).map((b) => {
        const v = Q.priceOnCurve({ curve, settle: us.date, maturity: b.maturity, couponRate: b.coupon / 100 });
        return { cusip: b.id, type: b.type, coupon: b.coupon, issue_date: b.issue, maturity: b.maturity, outstanding_musd: b.amount, model_price: v.clean, accrued: v.accrued, model_yield: v.ytm, modified_duration: v.modified, date: us.date };
      });
    }
  },
  {
    path: '/currency/rates', tool: 'currency_rates', tag: '경제', summary: '유럽중앙은행 기준환율로 계산한 원화 환율',
    async run(_, read) {
      const { date, items } = await read('fx');
      return items.map((x) => ({ currency: x.code, unit: x.unit, krw: x.krw, change_percent: x.change, change_percent_20d: x.change20, date }));
    }
  },
  {
    path: '/equity/us-delayed', tool: 'us_listed_delayed', tag: '주식', summary: '미국에 상장된 세계 기업 종가 (SEC 자료, 2주~한 달 늦음)',
    async run(_, read) {
      const { items } = await read('uslisted');
      return items.map((x) => ({ symbol: x.ticker, name: x.name, country: x.country, close: x.close, currency: 'USD', change_percent: x.change, period_start: x.from, date: x.date }));
    }
  },
  {
    path: '/equity/taiwan', tool: 'taiwan_equities', tag: '주식', summary: '대만 상장·장외 보통주 하루 시세',
    params: { query: str('이름이나 코드', { default: '' }), exchange: str('거래소', { enum: ['TWSE', 'TPEx'] }), limit: int('최대 개수', 50) },
    async run({ query, exchange, limit }, read) {
      const { items, date, dateTpex } = await read('taiwan');
      return filterTaiwan(items, { q: query, market: exchange }).slice(0, limit).map((s) => ({ symbol: s.c, name: s.e || s.n, local_name: s.n, exchange: s.m, last_price: s.p, change_percent: s.r, volume: s.v, turnover: s.t, market_cap: s.k, pe_ratio: s.pe, price_to_book: s.pb, dividend_yield: s.dy, currency: 'TWD', date: s.m === 'TPEx' ? (dateTpex ?? date) : date }));
    }
  },
  {
    path: '/derivatives/futures', tool: 'futures_curve', tag: '파생', summary: '대만 지수선물의 만기별 결제가',
    async run(_, read) {
      const d = await read('derivatives');
      return d.futures.map((x) => ({ symbol: x.code, name: x.name, contract: x.month, expiration: x.expiry, settlement_price: x.settle, last_price: x.last, change: x.change, volume: x.volume, open_interest: x.oi, date: d.date }));
    }
  },
  {
    path: '/derivatives/chain', tool: 'options_chain', tag: '파생', summary: '대만 지수옵션 결제가와 내재변동성·델타',
    params: { contract: str('만기 (예: 202701). 비우면 20일 넘게 남은 가장 가까운 만기', { pattern: '^\\d{6}\\w{0,2}$' }) },
    async run({ contract }, read) {
      const d = await read('derivatives');
      const { chains } = d.options;
      const c = contract ? chains.find((x) => x.month === contract) : (chains.find((x) => x.days >= 20) ?? chains[0]);
      if (!c) throw new ApiError(404, `그 만기가 없습니다. 있는 만기: ${chains.map((x) => x.month).join(', ')}`);
      return Q.chainSmile(c).flatMap((r) => ['call', 'put'].filter((t) => r[t]).map((t) => ({ contract: c.month, expiration: c.expiry, strike: r.K, option_type: t, settlement_price: r[t].price, implied_volatility: r[t].iv, delta: r[t].delta, open_interest: r[t].oi, volume: r[t].volume, implied_forward: c.forward, implied_rate: c.rate, date: d.date })));
    }
  },
  {
    path: '/derivatives/price', tool: 'price_derivative', tag: '계산', summary: '열 가지 모형으로 옵션 가격과 그릭스 계산',
    params: {
      model: str('모형', { enum: Object.keys(PRICERS), default: 'bsm' }), type: str('종류', { enum: ['call', 'put'], default: 'call' }),
      spot: num('기초자산 가격 (black76은 선물가격)', { exclusiveMinimum: 0 }), strike: num('행사가', { exclusiveMinimum: 0 }), years: num('만기(년)', { exclusiveMinimum: 0, maximum: 50 }),
      rate: num('무위험 금리', { default: 0.03 }), dividend: num('배당률 또는 외국 금리', { default: 0 }), volatility: num('변동성 (0.2 = 20%)', { exclusiveMinimum: 0, maximum: 5, default: 0.2 }),
      normal_volatility: num('bachelier의 연 변동폭(가격 단위)', { exclusiveMinimum: 0, default: EXTRA_DEFAULTS.sigmaN }), payout: num('digital이 주는 금액', { default: EXTRA_DEFAULTS.payout }),
      barrier: num('barrier의 배리어 가격', { exclusiveMinimum: 0, default: EXTRA_DEFAULTS.H }), barrier_type: str('배리어 종류', { enum: BARRIERS, default: EXTRA_DEFAULTS.barrier }),
      observations: int('asian의 관찰 횟수', EXTRA_DEFAULTS.n, 365), jumps_per_year: num('merton의 연 점프 횟수', { minimum: 0, maximum: 50, default: EXTRA_DEFAULTS.lambda }), jump_mean: num('merton의 평균 점프 폭', { default: EXTRA_DEFAULTS.jumpMean }), jump_volatility: num('merton의 점프 표준편차', { minimum: 0, default: EXTRA_DEFAULTS.jumpVol }),
      kappa: num('heston의 되돌림 속도', { exclusiveMinimum: 0, default: EXTRA_DEFAULTS.kappa }), theta: num('heston의 장기 분산', { exclusiveMinimum: 0, default: EXTRA_DEFAULTS.theta }), xi: num('heston의 변동성의 변동성', { exclusiveMinimum: 0, default: EXTRA_DEFAULTS.xi }), rho: num('heston의 상관계수', { minimum: -1, maximum: 1, default: EXTRA_DEFAULTS.rho })
    },
    required: ['spot', 'strike', 'years'],
    async run(a) {
      return { model: a.model, type: a.type, ...priceOption(a.model, { type: a.type, S: a.spot, K: a.strike, T: a.years, r: a.rate, q: a.dividend, sigma: a.volatility, sigmaN: a.normal_volatility, payout: a.payout, H: a.barrier, barrier: a.barrier_type, n: a.observations, lambda: a.jumps_per_year, jumpMean: a.jump_mean, jumpVol: a.jump_volatility, kappa: a.kappa, theta: a.theta, xi: a.xi, rho: a.rho }) };
    }
  },
  {
    path: '/derivatives/smile', tool: 'option_smile_models', tag: '파생', summary: '대만 지수옵션 만기별 변동성 스왑 행사가와 바실리에 SSVI (arXiv 2612.21867, 2612.34912)',
    async run(_, read) {
      const d = await read('derivatives');
      return d.options.chains.map((c) => {
        const m = Q.chainModels(c);
        return { contract: m.month, expiration: m.expiry, days: m.days, implied_forward: m.F, atm_volatility: m.atm.atm, atm_skew: m.atm.skew, atm_curvature: m.atm.curvature, volatility_swap_strike: m.swap.corrected, ssvi_theta: m.smile.theta, ssvi_rho: m.smile.rho, ssvi_phi: m.smile.phi, butterfly_bound: m.smile.bound, fit_error: m.smile.rmse, date: d.date };
      });
    }
  },
  {
    path: '/derivatives/bermudan-bound', tool: 'bermudan_put_bound', tag: '파생', summary: '대만 지수옵션 스마일과 맞는 버뮤다 풋의 가장 높은 값 (arXiv 2612.26498)',
    params: { strike: num('행사가 (선도가격의 70~130%)', { exclusiveMinimum: 0 }), contract: str('첫 행사일의 만기 (예: 202701)', { pattern: '^\\d{6}\\w{0,2}$' }), dates: { type: 'integer', description: '행사일 수', default: 3, minimum: 2, maximum: 4 } }, required: ['strike'],
    async run({ strike, contract, dates }, read) {
      const d = await read('derivatives');
      const { chains } = d.options;
      const at = contract ? chains.findIndex((c) => c.month === contract) : Math.max(0, chains.findIndex((c) => c.days >= 20));
      if (at < 0 || chains.length - at < 2) throw new ApiError(404, `그 만기로는 계산할 수 없습니다. 있는 만기: ${chains.slice(0, -1).map((x) => x.month).join(', ')}`);
      const used = chains.slice(at, at + dates).map(Q.chainModels);
      if (!(strike > used[0].F * 0.7 && strike < used[0].F * 1.3)) throw new ApiError(422, '행사가는 선도가격의 70~130% 안이어야 합니다');
      const r = Q.bermudanFromSmiles({ expiries: used, K: strike });
      return { upper_bound: r.value, best_european: r.bestEuropean, calendar_repair: r.lifted, dates: used.map((m, i) => ({ contract: m.month, expiration: m.expiry, european_put: r.european[i], exercised_by: r.exercised[i] ?? null })), date: d.date };
    }
  },
  {
    path: '/quant/drift', tool: 'drift_monitor', tag: '계산', summary: '경계까지의 거리와 넘을 확률이 큰 한국 종목 (arXiv 2612.39067)',
    params: { review_days: { type: 'integer', description: '다시 살펴보는 기간(거래일)', default: 20, minimum: 5, maximum: 60 }, target: num('그 안에 경계를 넘을 목표 확률', { default: 0.1, minimum: 0.01, maximum: 0.5 }), horizon: { type: 'integer', description: '앞으로 볼 기간(거래일)', default: 5, minimum: 1, maximum: 30 }, limit: int('최대 개수', 20, 60) },
    async run({ review_days: T, target: alpha, horizon: h, limit }, read) {
      const d = await read('risk');
      const r = Q.driftMonitor(d.stocks, { T, alpha, h });
      return { check: r.check, items: r.rows.slice(0, limit).map((x) => ({ symbol: x.code, name: x.name, cycle_start: iso(d.dates[x.start]), move: x.move, lower_boundary: x.down, upper_boundary: x.up, distance: x.distance, crossing_probability: x.probability, median_days: x.median })), date: iso(d.dates[d.dates.length - 1]) };
    }
  },
  {
    path: '/quant/risk-budget', tool: 'risk_budget_metrics', tag: '계산', summary: '위험 척도 여섯 가지로 구한 위험균형 비중 (arXiv 2612.08778)',
    params: { symbols: str('종목 코드 2~15개를 쉼표로 (시가총액 상위 60종목)', { maxLength: 200, pattern: '^[0-9A-Za-z]+(,[0-9A-Za-z]+){1,14}$' }) }, required: ['symbols'],
    async run({ symbols }, read) {
      const top = await pickStocks(read, symbols);
      return Q.compareRiskBudgets(Q.returnsOf(top).series).map((r) => ({ metric: r.metric, moved_from_std: r.moved, largest_gap: r.gap, weights: Object.fromEntries(top.map((s, i) => [s.c, r.weights[i]])) }));
    }
  },
  {
    path: '/quant/free-energy', tool: 'free_energy_portfolio', tag: '계산', summary: '두 온도로 나누는 비중. 기대수익률은 0으로 둠 (arXiv 2612.41262)',
    params: { symbols: str('종목 코드 2~15개를 쉼표로 (시가총액 상위 60종목)', { maxLength: 200, pattern: '^[0-9A-Za-z]+(,[0-9A-Za-z]+){1,14}$' }), risk_aversion: num('위험 회피', { default: 1, minimum: 0, maximum: 10 }), allocation_temperature: num('할당 온도', { default: 1, minimum: 0, maximum: 100 }), return_temperature: num('수익률 온도', { default: 0, minimum: 0, maximum: 10 }) }, required: ['symbols'],
    async run(a, read) {
      const top = await pickStocks(read, a.symbols);
      const { series, cov } = Q.returnsOf(top);
      const r = Q.freeEnergyPortfolio({ mu: top.map(() => 0), cov, B: a.risk_aversion, tAlloc: a.allocation_temperature, tReturn: a.return_temperature, tails: Q.tailCumulants(series) });
      return { weights: Object.fromEntries(top.map((s, i) => [s.c, r.weights[i]])), volatility: r.volatility, effective_assets: r.effective, tail_skew: r.skew, tail_kurtosis: r.kurt };
    }
  },
  {
    path: '/quant/perpetual-preferred', tool: 'perpetual_preferred', tag: '계산', summary: '비트코인 준비금 영구 우선주의 값과 하한까지의 거리 (arXiv 2612.07739)',
    params: { coverage_years: num('준비금 ÷ 한 해 배당', { minimum: 1 }), dividend: num('액면 100에 대한 한 해 배당', { exclusiveMinimum: 0, default: 10 }), volatility: num('준비금의 변동성', { exclusiveMinimum: 0, maximum: 5, default: 0.5 }), rate: num('할인율', { exclusiveMinimum: 0, maximum: 1, default: 0.044 }), loss_rate: num('하한에 닿을 때 잃는 비율', { minimum: 0, maximum: 1, default: 1 }), years: num('살펴볼 기간(년)', { exclusiveMinimum: 0, maximum: 100, default: 5 }) }, required: ['coverage_years'],
    async run(a) {
      const v = Q.perpetualPreferred({ cover: a.coverage_years, dividend: a.dividend, sigma: a.volatility, r: a.rate, lossRate: a.loss_rate, T: a.years });
      return { price: v.price, perpetuity_value: v.ceiling, current_yield: Number.isFinite(v.currentYield) ? v.currentYield : null, distance_to_breach: v.distance, breach_probability: v.breachProbability, beta: v.beta };
    }
  },
  {
    path: '/quant/risk', tool: 'quant_risk', tag: '계산', summary: '보유 종목의 VaR·베타·위험 기여도 (시가총액 상위 60종목)',
    params: { holdings: str('종목코드:비중을 쉼표로 (예: 005930:60,000660:40)', { maxLength: 600, pattern: '^[0-9A-Za-z]+:[0-9.]+(,[0-9A-Za-z]+:[0-9.]+)*$' }) }, required: ['holdings'],
    async run({ holdings }, read) {
      const data = await read('risk');
      const known = new Set(data.stocks.map((s) => s.c));
      const list = holdings.split(',').map((x) => ({ code: x.split(':')[0], weight: Number(x.split(':')[1]) }));
      const bad = list.filter((x) => !known.has(x.code)).map((x) => x.code);
      if (bad.length) throw new ApiError(422, `1년 기록이 없는 종목입니다: ${bad.join(', ')}`);
      const r = Q.portfolioRisk(data, list);
      if (!r) throw new ApiError(422, '비중의 합이 0보다 커야 합니다');
      return r;
    }
  }
];

/** 글자로 온 입력을 형식에 맞게 바꾸고 검사합니다. 모르는 이름은 거절합니다. */
export function parseArgs(route, raw) {
  const out = {};
  const params = route.params ?? {};
  for (const k of Object.keys(raw)) if (!(k in params)) throw new ApiError(422, `모르는 입력입니다: ${k}`);
  for (const [k, p] of Object.entries(params)) {
    let v = raw[k];
    if (v === undefined || v === null || v === '') {
      if (route.required?.includes(k)) throw new ApiError(422, `${k}이(가) 필요합니다`);
      if (p.default !== undefined) out[k] = p.default;
      continue;
    }
    if (p.type === 'string') {
      v = String(v);
      if (v.length > p.maxLength) throw new ApiError(422, `${k}이(가) 너무 깁니다`);
      if (p.enum && !p.enum.includes(v)) throw new ApiError(422, `${k}은(는) ${p.enum.join(', ')} 중 하나여야 합니다`);
      if (p.pattern && !new RegExp(p.pattern).test(v)) throw new ApiError(422, `${k}의 형식이 맞지 않습니다`);
    } else {
      v = Number(v);
      if (!Number.isFinite(v) || (p.type === 'integer' && !Number.isInteger(v))) throw new ApiError(422, `${k}은(는) 숫자여야 합니다`);
      if (v < p.minimum || v > p.maximum || v <= p.exclusiveMinimum) throw new ApiError(422, `${k}의 범위가 맞지 않습니다`);
    }
    out[k] = v;
  }
  return out;
}

export async function callRoute(route, raw, read) {
  const args = parseArgs(route, raw);
  try {
    return await route.run(args, read);
  } catch (err) {
    if (err instanceof RangeError) throw new ApiError(422, err.message);
    throw err;
  }
}
