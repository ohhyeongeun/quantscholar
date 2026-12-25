import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import * as A from '../src/lib/analytics.mjs';
import { addSnapshot, closesByCode } from '../src/lib/history.mjs';
import { decodeEntities, mergeNews, parseFeed, safeUrl, tagNews } from '../src/lib/rss.mjs';
import { extractItems, normalizeStock } from '../src/providers/datagokr.mjs';
import { demoData, weekdaysBefore } from '../src/providers/demo.mjs';
import { normalizeSeries } from '../src/providers/twelvedata.mjs';
import { build } from '../src/build.mjs';
import * as F from '../site/js/format.js';

const RSS = `<?xml version="1.0"?><rss><channel>
<item><title><![CDATA[반도체 수출 &amp; 전망]]></title><link>https://news.example.org/a</link><pubDate>Wed, 23 Dec 2026 09:00:00 +0900</pubDate></item>
<item><title>나쁜 링크</title><link>javascript:alert(1)</link></item>
<item><title>Battery makers rally</title><link>https://news.example.org/b</link><pubDate>Wed, 23 Dec 2026 10:00:00 +0900</pubDate></item>
</channel></rss>`;
const ATOM = `<feed><entry><title>반도체 수출 &amp; 전망</title><link href="https://other.example.org/x"/><updated>2026-12-23T03:00:00Z</updated></entry></feed>`;

test('RSS·Atom 읽기: CDATA·엔티티, 위험한 링크 제외, 같은 제목 하나로', () => {
  const rss = parseFeed(RSS);
  assert.equal(rss.length, 2);
  assert.equal(rss[0].title, '반도체 수출 & 전망');
  assert.equal(parseFeed(ATOM)[0].url, 'https://other.example.org/x');
  assert.equal(safeUrl('javascript:alert(1)'), null);
  assert.equal(decodeEntities('&lt;b&gt; &#39;x&#39; &#xAC00;'), "<b> 'x' 가");
  const merged = mergeNews([
    { feed: { id: 'a', name: 'A' }, items: rss },
    { feed: { id: 'b', name: 'B' }, items: parseFeed(ATOM) }
  ]);
  assert.equal(merged.length, 2);
  assert.equal(merged[0].title, 'Battery makers rally');
  const tagged = tagNews(merged, { themes: [{ id: 'semis', keywords: ['반도체'] }], stocks: [] });
  assert.deepEqual(tagged.find((t) => t.title.startsWith('반도체')).themes, ['semis']);
});

test('공공데이터포털 응답: 오류 코드, 한 건짜리 item, 숫자 변환', () => {
  assert.throws(() => extractItems({ response: { header: { resultCode: '30', resultMsg: 'SERVICE KEY IS NOT REGISTERED' } } }), /30/);
  const one = extractItems({ response: { header: { resultCode: '00' }, body: { totalCount: 1, items: { item: { srtnCd: 'A005930', clpr: '70,000' } } } } });
  assert.equal(one.items.length, 1);
  const s = normalizeStock({ srtnCd: 'A005930', itmsNm: '삼성전자', clpr: '70,000', fltRt: '-1.5', mrktTotAmt: '400000000000000' });
  assert.equal(s.code, '005930');
  assert.equal(s.close, 70000);
  assert.equal(s.changePct, -1.5);
});

test('Twelve Data 응답: 오류는 던지고, 날짜순 정렬해 등락 계산', () => {
  assert.throws(() => normalizeSeries({ status: 'error', message: 'bad key' }, { symbol: 'SPY' }), /bad key/);
  const r = normalizeSeries(
    { status: 'ok', values: [{ datetime: '2026-12-23', close: '110' }, { datetime: '2026-12-22', close: '100' }] },
    { symbol: 'SPY', name: 'S&P 500' }
  );
  assert.equal(r.changePct, 10);
  assert.deepEqual(r.spark, [100, 110]);
});

test('예시 데이터: 같은 씨앗이면 같은 값, 평일만, 예시 표시', () => {
  const a = demoData({ date: '2026-12-24' });
  const b = demoData({ date: '2026-12-24' });
  assert.deepEqual(a.stocks.slice(0, 5), b.stocks.slice(0, 5));
  assert.ok(a.stocks.every((s) => s.name.includes('(예시)')));
  const days = weekdaysBefore('2026-12-24', 15);
  assert.equal(days.at(-1), '20261224');
  for (const d of days) {
    const iso = `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6)}T12:00:00Z`;
    assert.ok(![0, 6].includes(new Date(iso).getUTCDay()), d);
  }
});

test('분석: 시장 폭, 순위, 심리지수 범위, 조사', () => {
  const stocks = demoData({ date: '2026-12-24' }).stocks;
  const b = A.breadth(stocks, 200);
  assert.equal(b.up + b.down + b.flat, 200);
  const g = A.rank(stocks, 'gainers', 10);
  for (let i = 1; i < g.length; i++) assert.ok(g[i - 1].changePct >= g[i].changePct);
  const s = A.sentiment({ breadthStats: b, indexCloses: Array.from({ length: 70 }, (_, i) => 2500 + i) });
  assert.ok(s.score >= 0 && s.score <= 100);
  assert.equal(A.josa('코스피', '은', '는'), '코스피는');
  assert.equal(A.josa('반도체 업종', '이', '가'), '반도체 업종이');
});

test('기록: 최근 날짜만 남기고 종목별 종가 모음', () => {
  let h = { days: {} };
  for (let i = 1; i <= 5; i++) h = addSnapshot(h, `2026-12-0${i}`, [{ code: 'X', close: i }], { keepDays: 3 });
  assert.deepEqual(Object.keys(h.days), ['2026-12-03', '2026-12-04', '2026-12-05']);
  assert.deepEqual(closesByCode(h, ['X']), [[3, 4, 5]]);
});

test('화면 도우미: 큰 수, 퍼센트, HTML 이스케이프', () => {
  assert.equal(F.escapeHtml('<a href="x">&'), '&lt;a href=&quot;x&quot;&gt;&amp;');
  assert.match(F.bigKr(4.2e14), /조/);
  assert.equal(F.pct(1.234), '+1.23%');
  assert.equal(F.dir(-0.1), 'down');
});

test('빌드 전 과정 (예시 모드): 파일이 생기고 예시로 표시됨', async () => {
  const out = await mkdtemp(join(tmpdir(), 'qs-'));
  try {
    const market = await build({ demo: true, out, today: '2026-12-24', log: () => {} });
    assert.deepEqual(market.demo, { kr: true, us: true, news: true });
    const stocks = JSON.parse(await readFile(join(out, 'stocks.json'), 'utf8'));
    assert.ok(stocks.length > 200);
    assert.ok(market.kr.briefing.headline.length > 10);
  } finally {
    await rm(out, { recursive: true, force: true });
  }
});

test('빌드 전 과정 (가짜 서버): 키가 있으면 실제 경로를 타고, 피드 하나가 죽어도 계속', async () => {
  const out = await mkdtemp(join(tmpdir(), 'qs-'));
  const stockItems = Array.from({ length: 250 }, (_, i) => ({
    srtnCd: `A${String(100000 + i)}`,
    itmsNm: `테스트${i}`,
    mrktCtg: i % 2 ? 'KOSDAQ' : 'KOSPI',
    basDt: '20261223',
    clpr: String(10000 + i),
    vs: String(i % 3 === 0 ? -50 : 50),
    fltRt: String(i % 3 === 0 ? -0.5 : 0.5),
    trqu: '100000',
    trPrc: String(2e9 + i),
    mrktTotAmt: String(1e12 - i * 1e9)
  }));
  const calls = [];
  const fetchImpl = async (url) => {
    calls.push(url);
    const u = new URL(url);
    const json = (body) => ({ ok: true, status: 200, text: async () => JSON.stringify(body), json: async () => body });
    if (u.hostname === 'apis.data.go.kr' && !u.pathname.includes('MarketIndex')) {
      const has = u.searchParams.get('basDt') === '20261223';
      return json({ response: { header: { resultCode: '00' }, body: { totalCount: has ? 250 : 0, items: has ? { item: stockItems } : '' } } });
    }
    if (u.hostname === 'apis.data.go.kr') {
      const name = u.searchParams.get('idxNm');
      const item = Array.from({ length: 30 }, (_, i) => ({ idxNm: name, basDt: `202612${String(i + 1).padStart(2, '0')}`, clpr: String(2500 + i) }));
      return json({ response: { header: { resultCode: '00' }, body: { totalCount: 30, items: { item } } } });
    }
    if (u.hostname === 'api.twelvedata.com') {
      return json({ status: 'ok', values: [{ datetime: '2026-12-23', close: '101', volume: '10' }, { datetime: '2026-12-22', close: '100', volume: '10' }] });
    }
    if (calls.filter((c) => !c.includes('data.go.kr') && !c.includes('twelvedata')).length === 1) {
      return { ok: false, status: 503, text: async () => '' };
    }
    return { ok: true, status: 200, text: async () => RSS };
  };
  try {
    const market = await build({
      out,
      today: '2026-12-24',
      env: { DATA_GO_KR_KEY: 'k', TWELVE_DATA_KEY: 't' },
      fetchImpl,
      wait: async () => {},
      log: () => {}
    });
    assert.deepEqual(market.demo, { kr: false, us: false, news: false });
    assert.equal(market.asOf.kr, '20261223');
    assert.equal(market.feeds.filter((f) => !f.ok).length, 1);
    assert.equal(market.kr.indices.length, 3);
    const history = JSON.parse(await readFile(join(out, 'history.json'), 'utf8'));
    assert.ok(history.days['20261223']);
    const news = JSON.parse(await readFile(join(out, 'news.json'), 'utf8'));
    assert.ok(news.items.length > 0 && news.items.every((n) => Number.isInteger(n.outlets) && Number.isInteger(n.storyId)));
    assert.ok(Array.isArray(market.stories));
    assert.ok(calls.every((c) => !c.includes('apikey=t') || c.startsWith('https://api.twelvedata.com/')));
  } finally {
    await rm(out, { recursive: true, force: true });
  }
});

test('공공데이터포털이 안 될 때 지난번 실제 시세를 예시 데이터로 덮지 않는다', async () => {
  const { writeFile, mkdir } = await import('node:fs/promises');
  const out = await mkdtemp(join(tmpdir(), 'qs-keep-'));
  try {
    const prevStocks = [{ c: '005930', n: '삼성전자', m: 'KOSPI', p: 70000, r: 1 }, { c: '360750', n: 'TIGER 미국S&P500', m: 'US', cur: 'KRW', p: 20000, r: 0.5 }];
    const prevMarket = { demo: { kr: false, us: false, news: false }, asOf: { kr: '20261224', us: '20261224' },
      sources: [{ part: '한국 종목·지수' }, { part: '미국 시장(국내 상장 ETF, 원화)', name: '공공데이터포털', url: 'https://www.data.go.kr/' }],
      kr: { indices: [{ name: '코스피', date: '20261224', close: 2500, change: 10, changePct: 0.4 }], breadth: { up: 1, down: 0, flat: 0, total: 1 }, themes: { all: [] }, briefing: { headline: '코스피는 0.40% 올랐습니다' } }, us: { currency: 'KRW', strip: [{ code: '360750' }], rankings: { volume: [] } } };
    await mkdir(join(out, 'fred'), { recursive: true });
    await writeFile(join(out, 'fred', 'index.json'), '{"items":[]}');
    await writeFile(join(out, 'market.json'), JSON.stringify(prevMarket));
    await writeFile(join(out, 'stocks.json'), JSON.stringify(prevStocks));
    const fetchImpl = async (url) => {
      if (String(url).includes('data.go.kr')) throw new TypeError('fetch failed');
      return { ok: true, status: 200, text: async () => RSS, json: async () => [{}, []] };
    };
    const market = await build({ out, today: '2026-12-25', env: { DATA_GO_KR_KEY: 'k' }, fetchImpl, wait: async () => {}, log: () => {}, configDir: undefined });
    assert.equal(market.demo.kr, false);
    assert.equal(market.demo.us, false);
    assert.equal(market.asOf.kr, '20261224');
    assert.deepEqual(market.kr.indices, prevMarket.kr.indices);
    assert.equal(market.extras.fred, true);
    const stocks = JSON.parse(await readFile(join(out, 'stocks.json'), 'utf8'));
    assert.deepEqual(stocks, prevStocks);
    // 그대로 둔 실제 시세로 그 날짜의 보고서도 만든다(예시 종목이 섞이면 안 된다).
    const report = JSON.parse(await readFile(join(out, 'reports', '20261224.json'), 'utf8'));
    assert.equal(report.indices[0].r, 0.4);
    assert.deepEqual(report.up.map((x) => x.c), ['005930']);
  } finally {
    await rm(out, { recursive: true, force: true });
  }
});

test('심리 구간은 공포·탐욕으로 부르고, 지난번 자료의 옛 이름표도 맞춘다', () => {
  assert.deepEqual([10, 30, 50, 74, 90].map(A.sentimentLabel), ['극단적 공포', '공포', '중립', '탐욕', '극단적 탐욕']);
  const old = { sentiment: { score: 74, label: '들뜸' }, briefing: { headline: 'x', bullets: ['그대로', "시장 심리 점수는 74점, '들뜸' 구간입니다."] } };
  const kr = A.relabelSentiment(old);
  assert.equal(kr.sentiment.label, '탐욕');
  assert.deepEqual(kr.briefing.bullets, ['그대로', "시장 심리 점수는 74점, '탐욕' 구간입니다."]);
  assert.equal(A.relabelSentiment(undefined), undefined);
});
