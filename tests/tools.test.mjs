// 종목 고르기, 모의투자, 첫 화면 배치, 화면 틀, 언어 시험.
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { test } from 'node:test';
import { PRESETS, screen, toCsv, turnoverRate } from '../site/js/screen.js';
import { checkLedger, newLedger, trade, valuate } from '../site/js/sim.js';
import { WIDGETS, cleanLayout, moveItem } from '../site/js/home-layout.js';
import { NAMES, namesFor } from '../site/js/i18n/names.js';
import { etfName } from '../site/js/i18n/etf.js';
import { route } from '../site/js/inquiry/index.js';
import { withCues } from '../site/js/inquiry/cues.js';

const site = (p) => readFile(new URL(`../site/${p}`, import.meta.url), 'utf8');
const S = [
  { c: '1', n: '가', m: 'KOSPI', p: 100, r: 5, t: 2e10, k: 2e13 },
  { c: '2', n: '나', m: 'KOSDAQ', p: 200, r: -4, t: 1e9, k: 2e12, e: 'Beta Bio' },
  { c: '3', n: '다', m: 'KOSPI', p: 300, r: 1, t: 5e10, k: null },
  { c: 'SPY', n: 'US', m: 'US', p: 1, r: 1, t: 1, k: 1 }
];
const codes = (rules) => screen(S, rules).map((s) => s.c);

test('종목 고르기: 범위·시장·검색·정렬, 값이 없는 종목은 맨 뒤', () => {
  assert.deepEqual(codes({}), ['1', '2', '3']); // 미국 자리표시는 빠짐
  assert.deepEqual(codes({ sort: 'p', desc: false }), ['1', '2', '3']);
  assert.deepEqual(codes({ market: 'KOSPI', r: [2, null] }), ['1']);
  assert.deepEqual(codes({ k: [1, null] }), ['1', '2']); // 시가총액이 없으면 조건에 맞지 않음
  assert.deepEqual(codes({ q: 'beta' }), ['2']);
  assert.equal(turnoverRate({ t: 5, k: 100 }), 5);
  assert.equal(turnoverRate({ t: 5, k: 0 }), null);
  for (const p of PRESETS) assert.ok(Array.isArray(screen(S, p.rules)));
});

test('CSV: 수식으로 읽힐 글자를 막고 쉼표·따옴표를 감싼다', () => {
  assert.equal(toCsv(['a', 'b'], [['=1+1', -3], ['x,"y"', null]]), 'a,b\r\n\'=1+1,-3\r\n"x,""y""",');
});

test('모의투자: 수수료·세금, 평균 단가, 원래 장부는 그대로', () => {
  const a = newLedger({ start: 1_000_000, fee: 0.001, tax: 0.002 });
  const b = trade(a, { side: 'buy', code: 'X', name: 'X', qty: 10, price: 10_000, date: '20260101' });
  assert.equal(a.cash, 1_000_000);
  assert.equal(b.cash, 1_000_000 - 100_000 - 100);
  const c = trade(b, { side: 'sell', code: 'X', name: 'X', qty: 4, price: 11_000, date: '20260102' });
  assert.equal(c.trades[1].realized, 44_000 - 44 - 88 - 40_040);
  const v = valuate(c, () => 11_000);
  assert.equal(v.total, c.cash + 66_000);
  assert.equal(valuate(c, () => null).rows[0].pnl, 0); // 종가가 없으면 손익을 지어내지 않음
  assert.deepEqual(trade(c, { side: 'sell', code: 'X', name: 'X', qty: 6, price: 1, date: '' }).positions, {});
  assert.throws(() => trade(c, { side: 'sell', code: 'X', qty: 7, price: 1 }), /가진 수량/);
  assert.throws(() => trade(a, { side: 'buy', code: 'X', qty: 1000, price: 10_000 }), /현금/);
  assert.throws(() => trade(a, { side: 'buy', code: 'X', qty: 1.5, price: 1 }), RangeError);
  assert.equal(checkLedger(JSON.parse(JSON.stringify(c))).cash, c.cash);
  assert.equal(checkLedger({ cash: -1 }), null);
});

test('첫 화면 배치: 모르는 칸은 버리고 새 칸은 붙인다', async () => {
  const l = cleanLayout({ order: ['macro', 'macro', 'evil', 'brief'], hidden: ['themes', 'evil'] });
  assert.deepEqual(l.order.slice(0, 2), ['macro', 'brief']);
  assert.equal(l.order.length, Object.keys(WIDGETS).length);
  assert.deepEqual(l.hidden, ['themes']);
  assert.deepEqual(moveItem(['a', 'b'], 'b', -1), ['b', 'a']);
  assert.deepEqual(moveItem(['a', 'b'], 'a', -1), ['a', 'b']);
  const html = await site('index.html');
  for (const id of Object.keys(WIDGETS)) assert.ok(html.includes(`id="${id}"`), id);
});

test('화면 틀: 메뉴마다 화면이 있고, 테마 설정이 먼저 읽히고, 글꼴 파일이 있다', async () => {
  const html = await site('index.html');
  const views = [...html.matchAll(/data-view="(\w+)"/g)].map((m) => m[1]);
  assert.ok(views.length >= 18);
  for (const v of new Set(views)) assert.ok(html.includes(`id="view-${v}"`), v);
  assert.ok(html.indexOf('js/boot.js') < html.indexOf('</head>'));
  const tokens = await site('tokens.css');
  assert.match(tokens, /data-theme="?dark/);
  assert.match(tokens, /data-updown="?us/);
  const css = await site('fonts/pretendard/pretendard.css');
  const files = new Set(await readdir(new URL('../site/fonts/pretendard/', import.meta.url)));
  const used = [...css.matchAll(/url\(["']?([^)"']+)/g)].map((m) => m[1].split('/').pop());
  assert.ok(used.length > 50);
  for (const f of used) assert.ok(files.has(f), f);
  assert.ok(files.has('OFL.txt'));
});

test('언어를 바꾸면 주소에 #이 있어도 새로 읽는다', async () => {
  const js = await site('js/lang.js');
  assert.match(js, /location\.reload\(\)/); // location.replace만으로는 새로 읽지 않음
  assert.doesNotMatch(js, /location\.replace\(/);
});

test('이름 옮기기: 회사는 두 언어 모두, ETF는 모르는 낱말이 있으면 그대로', () => {
  for (const [ko, pair] of Object.entries(NAMES)) assert.ok(pair.length === 2 && pair.every((x) => x && !/[가-힣]/.test(x)), ko);
  assert.equal(namesFor('zh')['삼성전자'], '三星电子');
  assert.deepEqual(namesFor('ko'), {});
  assert.equal(etfName('ACE 미국30년국채액티브(H)', 'en'), 'ACE US 30Y Treasuries Active (H)');
  assert.equal(etfName('KODEX 골드선물(H)', 'zh'), 'KODEX 黄金期货 (H)');
  assert.equal(etfName('KODEX 모르는말', 'en'), null);
  assert.equal(etfName('삼성전자', 'en'), null);
  assert.equal(etfName('ACE 미국30년국채액티브(H)', 'ko'), null);
});

test('질문 다듬기: 같은 질문이면 영어·중국어도 같은 판단', () => {
  const sets = [
    ['폭락장에서는 왜 주식들이 다 같이 떨어질까', 'Why do stocks all fall together in a crash?', '为什么暴跌时股票会一起下跌？'],
    ['금리 인하가 나스닥에 좋을까', 'Are rate cuts good for the Nasdaq?', '降息对纳斯达克有利吗？'],
    ['반도체 업황이 언제 돌아설지', 'When will the chip cycle turn?', '半导体景气何时反转？'],
    ['내 ETF 분산투자 제대로 된 건지', 'Is my ETF portfolio properly diversified?', '我的ETF分散投资合理吗？'],
    ['20일 이동평균 전략 백테스트', '20-day moving average strategy backtest', '20日均线策略回测'],
    ['애플 주가 얼마야', "What's Apple's stock price?", '苹果股价多少？'],
    ['PER이 뭐임', 'What is PER?', 'PER是什么']
  ];
  const brief = (q) => {
    const r = route(q);
    return [r.kind, r.reframe, r.sharpen, r.specified, r.families.map((f) => f.id)];
  };
  for (const [ko, ...others] of sets) for (const q of others) assert.deepEqual(brief(q), brief(ko), q);
  assert.equal(withCues('왜 crash 났지'), '왜 crash 났지'); // 한국어 질문은 건드리지 않음
});
