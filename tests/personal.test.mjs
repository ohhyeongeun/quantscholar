import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ROOT, assertLocal, assertPrivatePath, collect, PERSONAL_OUT } from '../src/personal.mjs';
import { checkAdapter, cleanQuotes, looseNumber } from '../src/personal/contract.mjs';
import { normalizeQuote } from '../src/personal/adapters/finnhub.mjs';
import { rowsToQuotes } from '../src/personal/adapters/gsheet.mjs';
import { parseCsv } from '../src/personal/adapters/csv.mjs';
import { isCopyrighted, summarizeSeries } from '../src/providers/fred.mjs';

test('개인용 모드는 CI에서 돌지 않는다', () => {
  assert.throws(() => assertLocal({ CI: 'true' }));
  assert.throws(() => assertLocal({ GITHUB_ACTIONS: 'true' }));
  assert.doesNotThrow(() => assertLocal({}));
});

test('개인용 데이터는 site/ 밖, personal/ 안에만 쓴다', () => {
  assert.throws(() => assertPrivatePath(join(ROOT, 'site', 'data', 'personal.json')));
  assert.throws(() => assertPrivatePath(join(ROOT, 'other', 'x.json')));
  assert.doesNotThrow(() => assertPrivatePath(PERSONAL_OUT));
});

test('personal/ 폴더는 git에서 빠지고, 공개 빌드·Actions는 개인용 코드를 쓰지 않는다', async () => {
  const gi = await readFile(join(ROOT, '.gitignore'), 'utf8');
  assert.match(gi, /^\/personal\/$/m); // 저장소 맨 위 personal/ 만 (src/personal/ 코드는 올라가야 함)
  const build = await readFile(join(ROOT, 'src', 'build.mjs'), 'utf8');
  assert.doesNotMatch(build, /from '\.\/personal/);
  for (const wf of ['update.yml', 'pages.yml']) {
    const y = await readFile(join(ROOT, '.github', 'workflows', wf), 'utf8');
    assert.doesNotMatch(y, /personal/);
  }
});

test('어댑터 형식 검사와 값 다듬기', () => {
  assert.throws(() => checkAdapter({ id: 'x', name: 'x' }));
  assert.ok(checkAdapter({ id: 'x', name: 'x', fetchQuotes: async () => [] }));
  const q = cleanQuotes([{ symbol: 'A', price: 1 }, { symbol: 'B', price: 'x' }, { price: 2 }], 'S');
  assert.equal(q.length, 1);
  assert.equal(q[0].source, 'S');
  assert.equal(looseNumber('1,234.5'), 1234.5);
  assert.equal(looseNumber('-0.8%'), -0.8);
  assert.equal(looseNumber('#N/A'), null);
});

test('Finnhub 현재가 변환', () => {
  const q = normalizeQuote('QQQ', { c: 500.1, d: -2, dp: -0.3976, t: 1766610000 });
  assert.equal(q.price, 500.1);
  assert.equal(q.changePct, -0.4);
  assert.equal(normalizeQuote('X', { c: 0 }), null);
});

test('구글 시트·CSV 읽기', () => {
  const rows = rowsToQuotes([
    ['심볼', '이름', '가격', '변동률'],
    ['NASDAQ:QQQ', '나스닥 100', '512.30', '-0.41'],
    ['NYSEARCA:SPY', '', '#N/A', '']
  ]);
  assert.equal(rows[0].price, 512.3);
  assert.equal(rows[1].price, null);
  assert.throws(() => rowsToQuotes([['이름'], ['x']]));
  const csv = parseCsv('심볼,가격\n"A,1","1,000"\r\nB,2\n');
  assert.deepEqual(csv, [['심볼', '가격'], ['A,1', '1,000'], ['B', '2']]);
});

test('수집은 오류 난 출처만 건너뛰고 키를 가린다', async () => {
  const adapters = new Map([
    ['ok', { id: 'ok', name: 'OK', fetchQuotes: async () => [{ symbol: 'A', price: 1 }] }],
    ['bad', { id: 'bad', name: 'BAD', fetchQuotes: async ({ options }) => { throw new Error(`denied ${options.key}`); } }]
  ]);
  const data = await collect({
    config: { sources: [{ adapter: 'ok' }, { adapter: 'bad', key: 'SECRET123' }, { adapter: 'ok', enabled: false }] },
    adapters,
    log: () => {}
  });
  assert.equal(data.groups.length, 2);
  assert.equal(data.groups[0].quotes.length, 1);
  assert.equal(data.groups[1].error, 'denied ***');
});

test('FRED: 저작권 자료는 빼고, 전년 대비 상승률을 계산한다', () => {
  assert.ok(isCopyrighted({ notes: 'Copyright © 2016, S&P Dow Jones Indices LLC.' }));
  assert.ok(!isCopyrighted({ notes: 'Averages of daily figures.' }));
  const obs = Array.from({ length: 14 }, (_, i) => ({ date: `2025-${String((i % 12) + 1).padStart(2, '0')}-01`.replace('2025', String(2025 + Math.floor(i / 12))), value: String(100 + i) }));
  const r = summarizeSeries({ id: 'CPIAUCSL', label: '물가', unit: '%', transform: 'yoy' }, {}, obs);
  assert.equal(r.value, Math.round((113 / 101 - 1) * 10000) / 100);
  const d = summarizeSeries({ id: 'DGS10', label: '10년', unit: '%' }, {}, [{ date: '2026-12-22', value: '4.1' }, { date: '2026-12-23', value: '.' }, { date: '2026-12-24', value: '4.2' }]);
  assert.equal(d.value, 4.2);
  assert.equal(d.date, '2026-12-24');
});
