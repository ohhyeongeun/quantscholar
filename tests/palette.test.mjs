import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { searchPalette, TABS } from '../site/js/palette.js';
import { sourcesHtml } from '../site/js/sources-view.js';
import { PROVIDERS, MODELS, publicRegistry } from '../src/providers/registry.mjs';

const stocks = [{ c: '005930', n: '삼성전자', k: 400e12 }, { c: '000660', n: 'SK하이닉스', k: 100e12 }];
const fred = [{ id: 'CPIAUCSL', title: 'Consumer Price Index for All Urban Consumers' }];
const countries = [{ id: 'JPN', name: 'Japan', ko: '일본' }];

test('명령창: 빈 칸이면 탭 전체, 코드는 정확히 맞으면 맨 위', () => {
  assert.equal(searchPalette({}, '').length, TABS.length);
  assert.deepEqual(searchPalette({}, 'eco')[0], { kind: '탭', label: '경제 지표', sub: 'ECO', view: 'fred' });
});

test('명령창: 종목·나라·지표를 한 번에 찾는다', () => {
  assert.equal(searchPalette({ stocks }, '삼성')[0].stock, '005930');
  const jp = searchPalette({ countries }, '일본').find((x) => x.kind === '나라');
  assert.deepEqual([jp.view, jp.target], ['world', 'JPN']);
  const cpi = searchPalette({ fred }, 'consumer price').find((x) => x.kind === '지표');
  assert.deepEqual([cpi.view, cpi.target], ['fred', 'CPIAUCSL']);
});

test('명령창의 탭 코드마다 index.html에 화면이 있다', () => {
  const html = readFileSync(new URL('../site/index.html', import.meta.url), 'utf8');
  for (const t of TABS) assert.ok(html.includes(`id="view-${t.view}"`), t.view);
});

test('공급자 목록: 모델 이름이 모두 정의돼 있고, 공개 목록에는 키 이름이 없다', () => {
  for (const p of PROVIDERS) {
    assert.ok(['public', 'personal', 'off'].includes(p.use), p.id);
    for (const m of p.models) assert.ok(MODELS[m], `${p.id}: ${m}`);
    if (p.url) assert.match(p.url, /^https:\/\//);
  }
  const reg = JSON.stringify(publicRegistry());
  assert.ok(!reg.includes('DATA_GO_KR_KEY') && !reg.includes('FRED_API_KEY'));
  assert.ok(!PROVIDERS.some((p) => p.use === 'public' && ['finnhub', 'jquants', 'twelvedata'].includes(p.id)));
});

test('출처 화면: https 주소만 링크로, 글자는 이스케이프', () => {
  const html = sourcesHtml({ models: {}, providers: [{ name: '<x>', url: 'javascript:alert(1)', models: [], use: 'public', license: 'a', needsKey: false }] });
  assert.ok(!html.includes('javascript:') && !html.includes('<x>'));
});
