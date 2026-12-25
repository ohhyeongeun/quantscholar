// 날짜별 시장 보고서
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { addNews, kstDay, makeReport, sectorsOf, writeReports } from '../src/lib/report.mjs';
import { pastReport, reportLines, trend } from '../site/js/report.js';
import { reportHtml } from '../site/js/report-view.js';
import { build, tr } from '../site/js/i18n-dom.js';
import en from '../site/js/i18n/en.js';

const stocks = Array.from({ length: 12 }, (_, i) => ({ code: String(i).padStart(6, '0'), name: `회사${i}`, close: 1000 + i, changePct: i - 6, turnover: i * 1e9 }));
const kr = {
  briefing: { headline: '코스피는 0.97% 올랐습니다' },
  indices: [{ name: '코스피', date: '20261223', close: 5223.44, change: 50.03, changePct: 0.97 }],
  breadth: { up: 5, down: 6, flat: 1, total: 12, cells: [] },
  themes: { all: [{ name: '반도체', avgChangePct: 0.08 }] }
};
const krx = { date: '20261223', indices: [
  { g: 'KOSPI시리즈', n: '건설', r: 4.87 }, { g: 'KOSPI시리즈', n: '통신', r: -1 }, { g: 'KOSPI시리즈', n: '제조', r: 0.6 },
  { g: 'KOSPI시리즈', n: '코스피 200', r: 0.8 }, { g: 'KRX시리즈', n: 'KRX 반도체', r: 1 }] };
const news = (over) => ({ title: '제목', url: 'https://a.example/1', source: '가', outlets: 1, publishedAt: '2026-12-23T05:00:00Z', region: '국내', codes: [], themes: [], ...over });

test('기사는 한국 날짜로 나누고, 해외·http·같은 소식은 빼며 여러 매체가 전한 것을 먼저 둔다', () => {
  assert.equal(kstDay('2026-12-22T15:00:00Z'), '20261223');
  assert.equal(kstDay('2026-12-22T14:59:00Z'), '20261222');
  const days = addNews({}, [
    news({ url: 'https://a.example/1', storyId: 1 }),
    news({ url: 'https://b.example/2', storyId: 2, outlets: 3, title: '셋' }),
    news({ url: 'https://c.example/3', storyId: 2, outlets: 3 }),
    news({ url: 'http://d.example/4' }), news({ url: 'https://e.example/5', region: '해외' }), news({ url: 'https://f.example/6', title: '[인사] 어느 회사' })
  ]);
  assert.deepEqual(days['20261223'].map((x) => x.o), [3, 1]);
  // 다시 넣어도 늘지 않고, 오래된 날은 지웁니다.
  const again = addNews(days, [news({ url: 'https://a.example/1' }), news({ url: 'https://z.example/9', publishedAt: '2026-12-24T01:00:00Z' })], { keepDays: 1 });
  assert.deepEqual(Object.keys(again), ['20261224']);
});

test('업종은 업종 지수만, 날짜가 다른 자료는 쓰지 않는다', () => {
  assert.deepEqual(sectorsOf(krx).map((x) => x.n), ['건설', '통신']);
  const bonds = { kr: { date: '20261223', items: [
    { name: '국고A', kind: '지표', term: 3, yield: 3.462 }, { name: '물가B', kind: '지표', term: 10, yield: 0.9 }, { name: '국고C', kind: '지표', term: 10, yield: 3.66 }] } };
  const fx = { date: '2026-12-24', items: [{ code: 'USD', name: '미국 달러', unit: 1, krw: 1334, change: -0.002 }] };
  const r = makeReport({ date: '20261223', kr, stocks, krx, bonds, fx, news: [], previous: { bonds: [{ n: '국고A', y: 3.4 }] } });
  assert.deepEqual(r.bonds.map((b) => [b.m, b.d]), [[3, 0.062], [10, null]]);
  assert.deepEqual(r.fx, []);
  assert.deepEqual([r.up[0].r, r.down[0].r, r.active[0].n], [5, -6, '회사11']);
});

test('보고서 파일: 시세가 없으면 제목만 쌓고, 다시 만들 때 먼저 받은 칸을 지우지 않는다', async () => {
  const out = await mkdtemp(join(tmpdir(), 'qs-rep-'));
  const read = async (n) => JSON.parse(await readFile(join(out, 'reports', n), 'utf8'));
  try {
    assert.equal(await writeReports({ out, date: '20261222', kr: null, stocks, news: [news()] }), null);
    await assert.rejects(read('index.json'));
    await writeFile(join(out, 'krx.json'), JSON.stringify(krx));
    await writeReports({ out, date: '20261223', kr, stocks, news: [] });
    assert.equal((await read('20261223.json')).news.length, 1);
    await writeFile(join(out, 'krx.json'), JSON.stringify({ ...krx, date: '20261224' }));
    await writeReports({ out, date: '20261223', kr, stocks, news: [] });
    assert.equal((await read('20261223.json')).sectors.length, 2);
    await writeReports({ out, date: '20261224', kr, stocks, news: [] });
    assert.deepEqual((await read('index.json')).days.map((d) => d.date), ['20261224', '20261223']);
  } finally {
    await rm(out, { recursive: true, force: true });
  }
});

const dates = Array.from({ length: 30 }, (_, i) => `202612${String(i + 1).padStart(2, '0')}`);
const risk = { indexName: '코스피', dates, index: dates.map((_, i) => 100 + i), stocks: [
  { c: '1', n: '가', p: dates.map((_, i) => 100 + i) },
  { c: '2', n: '나', p: dates.map((_, i) => (i < 25 ? 500 : 100)) }, // 액면분할
  { c: '3', n: '다', p: dates.map((_, i) => (i === 25 ? null : 50)) }] };

test('보고서가 없는 날은 1년 종가로 계산하고, 가격 제한폭을 넘는 변화와 빈 값은 뺀다', () => {
  const r = pastReport(risk, '20261226');
  assert.deepEqual([r.breadth.total, r.up.length, r.down.length], [1, 1, 0]);
  assert.equal(r.headline, '코스피는 0.81% 올랐습니다');
  assert.equal(pastReport(risk, '20261201'), null);
  assert.equal(pastReport(null, '20261226'), null);
  assert.equal(trend(risk, '20261210'), null);
  assert.equal(trend(risk, '20261230').high, 0);
});

test('화면: 글자는 이스케이프하고 https만 링크로, 문장은 영어로 옮겨진다', () => {
  const rep = { ...makeReport({ date: '20261223', kr, stocks, krx, news: [] }), news: [{ t: '<b>x', u: 'https://a.example/', s: '가', o: 2 }, { t: 'y', u: 'javascript:alert(1)', s: '나', o: 1 }] };
  const html = reportHtml(rep, null);
  assert.ok(!html.includes('<b>x') && !html.includes('javascript:'));
  assert.ok(reportHtml(pastReport(risk, '20261226'), trend(risk, '20261226')).includes('저장된 보고서가 없어'));
  build(en);
  for (const s of [rep.headline, ...reportLines(rep, trend(risk, '20261230')), ...reportLines(pastReport(risk, '20261226'), null)]) {
    const out = tr(s);
    assert.ok(out && !/[\uac00-\ud7a3]/.test(out), `${s} → ${out}`);
  }
});
