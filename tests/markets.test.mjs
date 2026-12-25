// 세계 국채·대만 주식·선물옵션 수집기와 화면: 네트워크 없이 확인합니다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildCurve, normalizeTreasuries, parseBundesbank, parseJgb, parseNorges, parseTreasury, rowBefore, tenorYears } from '../src/providers/sovereign.mjs';
import { INDUSTRIES, mergeStocks, normalizeDerivatives, pickIndices, rocDate, thirdWednesday } from '../src/providers/taiwan.mjs';
import { fetchKrBonds, normalizeKrBond } from '../src/providers/krbonds.mjs';
import { buildMarkets } from '../src/build.mjs';
import { curveTable, tenorLabel } from '../site/js/bonds-view.js';
import { deflateRawSync } from 'node:zlib';
import { parseEcb, toKrw } from '../src/providers/ecbfx.mjs';
import { fetchUsListed, halfMonths, unzipFirst } from '../src/providers/uslisted.mjs';
import { fxHtml, usListedHtml } from '../site/js/fx-view.js';
import { filterTaiwan } from '../site/js/taiwan-view.js';
import { EXTRA_DEFAULTS, PRICERS } from '../site/js/quant/pricers.js';
import { MODEL_INFO, STRATEGIES } from '../site/js/deriv-view.js';

const UST = 'Date,"1 Mo","1.5 Month","2 Yr","10 Yr"\n12/24/2026,4.30,,4.85,5.04\n12/23/2026,4.31,4.32,4.84,5.03\n';

test('국채: 네 기관의 표를 같은 모양으로 읽고, 빈칸은 0으로 만들지 않는다', () => {
  assert.equal(tenorYears('1.5 Month'), 0.125);
  assert.equal(tenorYears('40Y'), 40);
  assert.equal(tenorYears('Date'), null);
  const us = parseTreasury(UST);
  assert.deepEqual(us.map((r) => r.date), ['2026-12-23', '2026-12-24']);
  assert.equal(us[1].y[10], 5.04);
  assert.ok(!(0.125 in us[1].y));
  const jp = parseJgb('Interest Rate\nDate,1Y,10Y,40Y\n2026/12/4,1.7,2.7,-\n');
  assert.deepEqual(jp, [{ date: '2026-12-04', y: { 1: 1.7, 10: 2.7 } }]);
  const de = parseBundesbank('BBK_SEIS_MATURITY;TIME_PERIOD;OBS_VALUE\nR02XX;2026-12-23;3.07\nR10XX;2026-12-23;3.32\nR10XX;2026-12-24;\n');
  assert.deepEqual(de, [{ date: '2026-12-23', y: { 2: 3.07, 10: 3.32 } }]);
  assert.equal(parseNorges('TENOR;TIME_PERIOD;OBS_VALUE\n3Y;2026-12-23;4.57\n')[0].y[3], 4.57);
  assert.throws(() => parseTreasury('<html>점검 중</html>'));
});

test('국채: 휴일이면 그 앞의 가장 가까운 날과 비교한다', () => {
  const rows = ['2026-11-20', '2026-11-23', '2026-12-23', '2026-12-24'].map((date, i) => ({ date, y: { 1: 1 + i, 3: 2 + i, 10: 3 + i } }));
  assert.equal(rowBefore(rows, '2026-12-24', 30).date, '2026-11-23');
  assert.equal(rowBefore(rows, '2026-12-24', 365), null);
  const c = buildCurve({ id: 'X', name: '시험' }, rows);
  assert.deepEqual(c.tenors, [1, 3, 10]);
  assert.equal(c.prev.date, '2026-12-23');
  assert.deepEqual(Object.keys(c.history), ['3', '10'], '2년이 없으면 3년');
  assert.equal(buildCurve({}, []), null);
});

test('미국 국채: 나눠 발행한 같은 채권을 하나로 합치고 물가연동 등 형식이 다른 줄은 뺀다', () => {
  const row = (x) => ({ security_class1_desc: 'Notes', security_class2_desc: '91282CAE1', interest_rate_pct: '0.625', maturity_date: '2030-08-15', issue_date: '2020-08-17', outstanding_amt: 'null', ...x });
  const r = normalizeTreasuries([row({ outstanding_amt: '100.5' }), row({ issue_date: '2020-09-15' }), row({ security_class2_desc: 'Total Notes' }), row({ interest_rate_pct: 'null' })]);
  assert.deepEqual(r, [{ id: '91282CAE1', type: 'note', coupon: 0.625, issue: '2020-08-17', maturity: '2030-08-15', amount: 100.5 }]);
});

const twStock = {
  twse: [{ Code: '2330', Name: '台積電', ClosingPrice: '2,120.00', Change: '55.0000', TradeVolume: '10', TradeValue: '21200', Date: '1151224' }, { Code: '0050', Name: 'ETF', ClosingPrice: '100', Change: '1' }],
  twseInfo: [{ 公司代號: '2330', 英文簡稱: 'TSMC', 產業別: '24', 已發行普通股數或TDR原股發行股數: '1000' }], twseRatio: [{ Code: '2330', PEratio: '21.5', PBratio: '7.8', DividendYield: '1.04' }],
  tpex: [{ SecuritiesCompanyCode: '5483', CompanyName: '中美晶', Close: '100', Change: '-2', TradingShares: '5', TransactionAmount: '500', Date: '1151224' }],
  tpexInfo: [{ SecuritiesCompanyCode: '5483', Symbol: 'SAS', SecuritiesIndustryCode: '24', IssueShares: '10' }], tpexRatio: []
};

test('대만 주식: 두 거래소를 합치고, 회사 정보가 없는 ETF는 뺀다', () => {
  assert.equal(rocDate('1151224'), '2026-12-24');
  assert.equal(rocDate('20261224'), '2026-12-24');
  assert.equal(rocDate(''), null);
  const [a, b, ...rest] = mergeStocks(twStock);
  assert.equal(rest.length, 0);
  assert.deepEqual([a.c, a.e, a.i, a.r, a.k, a.pe], ['2330', 'TSMC', '반도체', 2.66, 2120000, 21.5]);
  assert.deepEqual([b.m, b.r, b.pe], ['TPEx', -1.96, null]);
  assert.deepEqual(pickIndices([{ 指數: '發行量加權股價指數', 收盤指數: '38040.02', 漲跌: '-', 漲跌點數: '100', 漲跌百分比: '-0.26' }]), [{ name: '대만 가권지수', close: 38040.02, change: -100, changePct: -0.26 }]);
  assert.ok(Object.values(INDUSTRIES).every((x) => /[가-힣]/.test(x)));
});

test('선물·옵션: 정규장 결제가만 쓰고, 지난 만기는 뺀다', () => {
  assert.equal(thirdWednesday('202701'), '2027-01-20');
  assert.equal(thirdWednesday('202609'), '2026-09-16');
  const opt = (K, cp, p, x = {}) => ({ Contract: 'TXO', Date: '20261224', 'ContractMonth(Week)': '202701', TradingSession: '一般', StrikePrice: String(K), CallPut: cp, SettlementPrice: String(p), Volume: '1', OpenInterest: '2', ...x });
  // C − P = 할인계수 × (F − K), F = 38000, 할인계수 0.998
  const options = [37000, 37500, 38000, 38500, 39000].flatMap((K) => [opt(K, '買權', 1000 + (0.998 * (38000 - K)) / 2), opt(K, '賣權', 1000 - (0.998 * (38000 - K)) / 2)]);
  const d = normalizeDerivatives({
    futures: [{ Contract: 'TX', Date: '20261224', 'ContractMonth(Week)': '202701', TradingSession: '一般', SettlementPrice: '38010', Last: '38000', Change: '10', Volume: '1', OpenInterest: '3' }, { Contract: 'TX', 'ContractMonth(Week)': '202701', TradingSession: '盤後', SettlementPrice: '1' }],
    options: [...options, opt(38000, '買權', 9, { TradingSession: '盤後' }), opt(38000, '買權', 9, { 'ContractMonth(Week)': '202611' })],
    delta: [{ Contract: 'TXO', 'ContractMonth(Week)': '202701', StrikePrice: '38000', CallPut: '買權', Delta: '0.51', ContractSettlementDay: '20270120' }]
  });
  assert.equal(d.futures.length, 1);
  assert.equal(d.options.chains.length, 1);
  const [c] = d.options.chains;
  assert.deepEqual([c.days, c.expiry], [27, '2027-01-20']);
  assert.ok(Math.abs(c.forward - 38000) < 0.01);
  assert.equal(c.rows[2][1][3], 0.51);
});

test('한국 채권: 거래가 있는 것만, 활용 신청이 안 됐으면 오류를 알린다', async () => {
  assert.equal(normalizeKrBond({ itmsNm: '국고03000', clprPrc: '9,876.5', clprBnfRt: '3.21', trPrc: '100' }).price, 9876.5);
  const config = JSON.parse(await readFile(new URL('../config/sources.json', import.meta.url), 'utf8')).datagokr;
  const item = { basDt: '20261224', srtnCd: 'KR1', itmsNm: '국고03000', mrktCtg: '국채', clprPrc: '9876', clprBnfRt: '3.2', trPrc: '10' };
  const reply = (items) => ({ ok: true, status: 200, text: async () => JSON.stringify({ response: { header: { resultCode: '00' }, body: { totalCount: items.length, items: { item: items } } } }) });
  const got = await fetchKrBonds({ serviceKey: 'k', config, today: new Date('2026-12-25T00:00:00Z'), fetchImpl: async (url) => reply(String(url).includes('basDt=20261224') ? [item, { ...item, trPrc: '0' }, { ...item, srtnCd: 'KR2', trPrc: '99' }] : []) });
  assert.deepEqual(got.map((x) => x.code), ['KR2', 'KR1']);
  await assert.rejects(fetchKrBonds({ serviceKey: 'k', config, fetchImpl: async () => ({ ok: false, status: 403, text: async () => 'Forbidden' }) }));
});

test('갱신: 못 받은 자료는 지난번 파일을 그대로 두고, 키를 기록에 남기지 않는다', async () => {
  const out = await mkdtemp(join(tmpdir(), 'qs-'));
  await writeFile(join(out, 'taiwan.json'), '{"old":true}');
  const logs = [];
  const fetchImpl = async (url) => {
    if (String(url).includes('treasury.gov/resource-center')) return { ok: true, status: 200, text: async () => UST };
    throw new Error(`막힘 ${url}`);
  };
  const done = await buildMarkets({ wait: async () => {}, out, env: { DATA_GO_KR_KEY: 'SECRETKEY' }, fetchImpl, log: (s) => logs.push(s), today: new Date('2026-12-25T00:00:00Z') });
  assert.deepEqual(done, { bonds: true, taiwan: false, derivatives: false, fx: false, uslisted: false });
  const b = JSON.parse(await readFile(join(out, 'bonds.json'), 'utf8'));
  assert.deepEqual(b.curves.map((c) => c.id), ['US']);
  assert.equal(await readFile(join(out, 'taiwan.json'), 'utf8'), '{"old":true}');
  assert.ok(!logs.join('\n').includes('SECRETKEY'));
});

test('화면: 채권 표, 만기 이름, 대만 종목 거르기, 모형 설명', () => {
  assert.equal(tenorLabel(0.25), '3개월');
  assert.equal(tenorLabel(10), '10년');
  const curve = { id: 'NO', name: '<노르웨이>', date: '2026-12-23', tenors: [3, 10], now: [4.57, 4.3], prev: { y: [4.5, 4.28] }, month: null };
  const html = curveTable([curve]);
  assert.match(html, /&lt;노르웨이&gt;/);
  assert.match(html, /\+2bp/);
  assert.match(html, /-27bp/, '2년이 없으면 3년과 비교');
  const items = [{ c: '1', n: 'ㄱ', m: 'TWSE', i: '금융', k: 5, pe: null }, { c: '2', n: 'ㄴ', e: 'Bee', m: 'TPEx', i: '화학', k: 9, pe: 3 }, { c: '3', n: 'ㄷ', m: 'TWSE', i: '화학', k: 1, pe: 8 }];
  const ids = (o) => filterTaiwan(items, o).map((x) => x.c).join('');
  assert.equal(ids({}), '213');
  assert.equal(ids({ sort: 'pe', desc: true }), '321');
  assert.equal(ids({ sort: 'pe', desc: false }), '231');
  assert.equal(ids({ q: 'bee' }), '2');
  assert.equal(ids({ market: 'TWSE', industry: '화학' }), '3');
  assert.deepEqual(Object.keys(MODEL_INFO), Object.keys(PRICERS));
  assert.ok(Object.values(PRICERS).every((p) => p.extra.every((k) => k in EXTRA_DEFAULTS)));
  assert.equal(Object.keys(STRATEGIES).length, 6);
});

test('환율: 유로 환율 둘을 나눠 원화 값을 만들고, 빠진 통화는 뺀다', () => {
  const day = (d, usd, krw) => `<Cube time="${d}"><Cube currency="USD" rate="${usd}"/><Cube currency="JPY" rate="170"/><Cube currency="KRW" rate="${krw}"/></Cube>`;
  const days = parseEcb(`<Cube>${day('2026-12-24', 1.07, 1498)}${day('2026-12-23', 1.0, 1400)}</Cube>`);
  assert.deepEqual(days.map((d) => d.date), ['2026-12-23', '2026-12-24']);
  const fx = toKrw(days);
  const of = (c) => fx.items.find((x) => x.code === c);
  assert.equal(fx.date, '2026-12-24');
  assert.ok(Math.abs(of('USD').krw - 1400) < 1e-9 && Math.abs(of('USD').change) < 1e-12);
  assert.ok(Math.abs(of('JPY').krw - (1498 / 170) * 100) < 1e-9);
  assert.ok(Math.abs(of('EUR').change - 0.07) < 1e-12);
  assert.equal(of('GBP'), undefined);
  assert.ok(fxHtml(fx).includes('미국 달러'));
});

/** 시험용 ZIP 하나 만들기 */
function zip(text) {
  const [name, body] = [Buffer.from('a.txt'), deflateRawSync(Buffer.from(text))];
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(name.length, 26);
  const dirRow = Buffer.alloc(46);
  dirRow.writeUInt32LE(0x02014b50, 0);
  dirRow.writeUInt16LE(8, 10);
  dirRow.writeUInt32LE(body.length, 20);
  dirRow.writeUInt16LE(name.length, 28);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt32LE(local.length + name.length + body.length, 16);
  return Buffer.concat([local, name, body, dirRow, name, end]);
}

test('미국 상장 세계 기업: 적힌 값은 전날 종가라 앞 결제일로 옮기고, 아직 없는 반달은 건너뛴다', async () => {
  assert.deepEqual(halfMonths(new Date('2026-01-10T00:00:00Z'), 3), ['202601a', '202512b', '202512a']);
  const head = 'SETTLEMENT DATE|CUSIP|SYMBOL|QUANTITY (FAILS)|DESCRIPTION|PRICE\n';
  const files = {
    '202611b': `${head}20261117|1|AAPL|5|APPLE INC|210.00\n20261118|1|AAPL|5|APPLE INC|220.00\n20261118|2|ZZZZ|5|OTHER|.\n`,
    '202611a': `${head}20261113|1|AAPL|5|APPLE INC|.\n20261116|1|AAPL|5|APPLE INC|200.00\n`
  };
  const asked = [];
  const fetchImpl = async (url, { headers }) => {
    asked.push(headers['User-Agent']);
    const f = files[/cnsfails(\w+)\.zip/.exec(url)[1]];
    return f ? { ok: true, status: 200, arrayBuffer: async () => { const b = zip(f); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); } } : { ok: false, status: 404 };
  };
  const companies = [{ ticker: 'AAPL', name: 'Apple', country: 'USA' }, { ticker: 'NONE', name: 'None', country: 'USA' }];
  const d = await fetchUsListed({ companies, userAgent: 'test', fetchImpl, today: new Date('2026-12-25T00:00:00Z') });
  assert.equal(d.items.length, 1);
  assert.deepEqual([d.date, d.items[0].close, d.items[0].from], ['2026-11-17', 220, '2026-11-13']);
  assert.ok(Math.abs(d.items[0].change - 0.1) < 1e-12);
  assert.ok(asked.every((x) => x === 'test'));
  assert.ok(usListedHtml(d, () => '미국').includes('Apple'));
  await assert.rejects(fetchUsListed({ companies, userAgent: 'x', fetchImpl: async () => ({ ok: false, status: 403 }) }), /403/);
  assert.throws(() => unzipFirst(Buffer.from('<html>막힘</html>')), /ZIP/);
});
