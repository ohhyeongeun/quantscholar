// OpenBB Workspace에 이 서버를 "Connect backend"로 붙이기 위한 widgets.json과 apps.json.
// 형식 참고: https://github.com/OpenBB-finance/backends-for-openbb (형식만 따르고 코드는 가져오지 않았습니다)
import { PREFIX } from './openapi.mjs';

const CATEGORY = 'QuantScholar';
const col = (field, headerName, extra = {}) => ({ field, headerName, cellDataType: 'number', ...extra });
const text = (field, headerName, extra = {}) => ({ field, headerName, cellDataType: 'text', ...extra });
const pct = { renderFn: 'greenRed' };
const widget = (name, description, path, w, h, columnsDefs, params = []) => ({
  name, description, category: CATEGORY, type: 'table', endpoint: `${PREFIX}${path}`.slice(1), gridData: { w, h },
  source: ['QuantScholar'], data: { table: { showAll: true, columnsDefs } }, params
});

export function widgets() {
  return {
    qs_indices: widget('Korea indices and ETFs', 'KOSPI, KOSDAQ and Korea-listed ETFs (end of day)', '/index/quotes', 16, 9, [
      text('name', 'Name', { pinned: 'left' }), col('last_price', 'Last'), col('change_percent', 'Change %', pct), text('date', 'Date')
    ]),
    qs_screener: widget('Korea equity screener', 'All KRX-listed stocks (end of day)', '/equity/screener', 24, 12, [
      text('symbol', 'Code', { pinned: 'left' }), text('name', 'Name'), text('exchange', 'Market'), col('last_price', 'Last'), col('change_percent', 'Change %', pct), col('turnover', 'Turnover (KRW)'), col('market_cap', 'Market cap (KRW)')
    ], [
      { paramName: 'market', label: 'Market', description: 'Exchange segment', type: 'text', value: 'KOSPI', options: ['KOSPI', 'KOSDAQ', 'KONEX'].map((x) => ({ label: x, value: x })) },
      { paramName: 'change_min', label: 'Min change %', description: 'Minimum daily change', type: 'number', value: null, optional: true },
      { paramName: 'limit', label: 'Rows', description: 'Maximum rows', type: 'number', value: 50 }
    ]),
    qs_companies: widget('US company fundamentals', 'Latest annual ratios from SEC EDGAR filings', '/company/list', 24, 12, [
      text('symbol', 'Ticker', { pinned: 'left' }), text('name', 'Company'), text('period_ending', 'Year end'), col('revenue', 'Revenue (USD)'), col('revenue_growth', 'Growth'), col('operating_margin', 'Op. margin'), col('fcf_margin', 'FCF margin'), col('return_on_equity', 'ROE'), col('debt_to_equity', 'Debt / equity')
    ]),
    qs_financials: widget('US annual statements', 'Annual figures from SEC EDGAR filings', '/company/financials', 24, 9, [
      text('period_ending', 'Year end', { pinned: 'left' }), col('revenue', 'Revenue'), col('operatingIncome', 'Operating income'), col('netIncome', 'Net income'), col('fcf', 'Free cash flow'), col('equity', 'Equity'), col('debt', 'Debt')
    ], [{ paramName: 'symbol', label: 'Ticker', description: 'US ticker', type: 'text', value: 'AAPL' }]),
    qs_curve: widget('Government yield curves', 'Official curves from the US Treasury, Japan MOF, Bundesbank and Norges Bank', '/fixedincome/curve', 20, 12, [
      col('maturity_years', 'Maturity (years)', { pinned: 'left' }), col('yield_percent', 'Yield %'), col('change_1d_bp', '1D (bp)', pct), col('change_1m_bp', '1M (bp)', pct), text('date', 'Date')
    ], [{ paramName: 'country', label: 'Country', description: 'Issuer', type: 'text', value: 'US', options: ['US', 'JP', 'DE', 'NO'].map((x) => ({ label: x, value: x })) }]),
    qs_treasuries: widget('US Treasury notes and bonds', 'Outstanding issues priced off the official par curve (model prices, not quotes)', '/fixedincome/treasuries', 24, 12, [
      text('cusip', 'CUSIP', { pinned: 'left' }), text('type', 'Type'), col('coupon', 'Coupon %'), text('maturity', 'Maturity'), col('model_price', 'Model price'), col('model_yield', 'Model yield'), col('modified_duration', 'Mod. duration')
    ]),
    qs_taiwan: widget('Taiwan equities', 'TWSE and TPEx common stocks (end of day)', '/equity/taiwan', 24, 12, [
      text('symbol', 'Code', { pinned: 'left' }), text('name', 'Name'), text('exchange', 'Market'), col('last_price', 'Last (TWD)'), col('change_percent', 'Change %', pct), col('market_cap', 'Market cap (TWD)'), col('pe_ratio', 'P/E'), col('dividend_yield', 'Dividend yield %')
    ], [{ paramName: 'query', label: 'Search', description: 'Name or code', type: 'text', value: '', optional: true }]),
    qs_chain: widget('TAIEX option chain', 'Official settlement prices with implied volatility and delta', '/derivatives/chain', 24, 12, [
      col('strike', 'Strike', { pinned: 'left' }), text('option_type', 'Type'), col('settlement_price', 'Settlement'), col('implied_volatility', 'Implied vol'), col('delta', 'Delta'), col('open_interest', 'Open interest'), text('expiration', 'Expiry')
    ]),
    qs_futures: widget('Taiwan index futures', 'Settlement prices by expiry', '/derivatives/futures', 20, 9, [
      text('symbol', 'Code', { pinned: 'left' }), text('contract', 'Contract'), text('expiration', 'Expiry'), col('settlement_price', 'Settlement'), col('change', 'Change', pct), col('open_interest', 'Open interest')
    ]),
    qs_papers: widget('Quant finance papers', 'Latest arXiv q-fin papers', '/research/papers', 24, 12, [
      text('date', 'Date'), text('title', 'Title'), text('authors', 'Authors'), text('categories', 'Fields'), text('url', 'Link')
    ], [{ paramName: 'query', label: 'Search', description: 'Words in title or abstract', type: 'text', value: '', optional: true }]),
    qs_news: widget('News headlines', 'Headlines and links from RSS feeds', '/news', 20, 12, [
      text('date', 'Time'), text('title', 'Headline'), text('source', 'Source'), col('outlets', 'Outlets'), text('url', 'Link')
    ], [{ paramName: 'lang', label: 'Language', description: 'Article language', type: 'text', value: 'ko', options: ['ko', 'en', 'zh'].map((x) => ({ label: x, value: x })) }])
  };
}

export function apps() {
  const at = (i, x, y, w, h) => ({ i, x, y, w, h, groups: [] });
  return [
    {
      name: 'QuantScholar',
      img: '', img_dark: '', img_light: '',
      description: 'Korean market data, SEC fundamentals and quant research from open data',
      allowCustomization: true,
      tabs: {
        market: { id: 'market', name: 'Market', layout: [at('qs_indices', 0, 0, 16, 12), at('qs_screener', 16, 0, 24, 12), at('qs_news', 0, 12, 40, 12)] },
        rates: { id: 'rates', name: 'Rates and derivatives', layout: [at('qs_curve', 0, 0, 16, 12), at('qs_treasuries', 16, 0, 24, 12), at('qs_chain', 0, 12, 24, 12), at('qs_futures', 24, 12, 16, 12)] },
        taiwan: { id: 'taiwan', name: 'Taiwan', layout: [at('qs_taiwan', 0, 0, 40, 16)] },
        research: { id: 'research', name: 'Research', layout: [at('qs_companies', 0, 0, 40, 12), at('qs_financials', 0, 12, 20, 10), at('qs_papers', 20, 12, 20, 10)] }
      },
      groups: []
    }
  ];
}
