import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pickAbroad } from '../src/providers/abroad.mjs';
import { latestQuote } from '../src/personal/adapters/jquants.mjs';
import jquants from '../src/personal/adapters/jquants.mjs';
import { marketsHtml } from '../site/js/world-view.js';

const cfg = JSON.parse(readFileSync(new URL('../config/abroad.json', import.meta.url), 'utf8'));
const etf = (code, name, index, netAssets) => ({ code, name, index, netAssets, close: 10000, changePct: 1.2, date: '20261223' });

test('나라별 증시: 기초지수 이름으로 순자산이 가장 큰 ETF를 고르고, 레버리지·인버스는 뺍니다', () => {
  const etfs = [
    etf('A1', 'TIGER 일본니케이225', 'Nikkei 225', 2900e8),
    etf('A2', 'ACE 일본Nikkei225(H)', 'Nikkei 225', 400e8),
    etf('A3', 'KODEX 일본니케이225레버리지', 'Nikkei 225', 9000e8),
    etf('B1', 'KODEX 차이나CSI300', 'CSI 300 Index', 2000e8),
    etf('C1', 'TIGER 차이나항셍테크', 'Hang Seng TECH Index', 3600e8)
  ];
  const r = pickAbroad(etfs, cfg);
  const jp = r.find((x) => x.id === 'JPN');
  assert.equal(jp.items[0].code, 'A1');
  assert.equal(jp.items.length, 1);
  assert.equal(r.find((x) => x.id === 'CHN').items[0].slot, 'CSI 300');
  assert.equal(r.find((x) => x.id === 'HKG').items[0].code, 'C1');
  assert.ok(!r.some((x) => x.id === 'IND'), '맞는 ETF가 없는 나라는 뺍니다');
});

test('나라별 증시 화면: 출처와 "지수가 아니라 ETF" 안내를 보여 주고, 글자는 이스케이프합니다', () => {
  const html = marketsHtml({ date: '20261223', regions: [{ id: 'JPN', label: '일본', items: [{ slot: '<b>', name: 'X', base: 'Nikkei 225', close: 1, changePct: 0 }] }] });
  assert.match(html, /공공누리 제1유형/);
  assert.match(html, /지수가 아니라 ETF 가격/);
  assert.ok(!html.includes('<b>'));
  assert.equal(marketsHtml(null), '');
});

test('J-Quants: 마지막 날 종가와 전날 대비 변동(수정주가 기준)', () => {
  const q = latestQuote('7203', '도요타', [
    { Date: '2026-09-30', C: 3000, AdjC: 3000 },
    { Date: '2026-09-29', C: 2900, AdjC: 2900 }
  ]);
  assert.deepEqual(q, { symbol: '7203', name: '도요타', price: 3000, change: 100, changePct: 3.45, currency: 'JPY', time: '2026-09-30' });
  assert.equal(latestQuote('7203', null, []), null);
});

test('J-Quants: 키는 헤더로만 보내고, 이상한 종목 코드는 건너뛰고, 호출 사이에 쉽니다', async () => {
  const calls = [];
  const waits = [];
  const fetchImpl = async (url, opt) => {
    calls.push({ url, key: opt.headers['x-api-key'] });
    return { ok: true, json: async () => ({ data: [{ Date: '2026-09-30', C: 100 }] }) };
  };
  const out = await jquants.fetchQuotes({
    options: { key: 'SECRET', codes: ['7203', '../x', { code: '6758', name: '소니' }] },
    fetchImpl, wait: async (ms) => waits.push(ms), today: new Date('2026-12-25T00:00:00Z')
  });
  assert.equal(calls.length, 2);
  assert.ok(calls.every((c) => c.key === 'SECRET' && !c.url.includes('SECRET')));
  assert.match(calls[0].url, /^https:\/\/api\.jquants\.com\/v2\/equities\/bars\/daily\?code=7203&from=2026-08-07&to=2026-12-25$/);
  assert.deepEqual(waits, [13000]);
  assert.equal(out[1].name, '소니');
  await assert.rejects(jquants.fetchQuotes({ options: {} }), /key/);
});
