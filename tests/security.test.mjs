// 보안 시험: 로컬 서버 경로 탈출, 화면의 HTML 이스케이프, 링크 걸러내기, 페이지 보안 정책.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { sep } from 'node:path';
import { test } from 'node:test';
import { SITE, resolveRequest } from '../src/serve.mjs';
import { escapeHtml } from '../site/js/format.js';

test('로컬 서버: site/ 밖으로 나가는 주소와 깨진 주소는 거절', () => {
  assert.equal(resolveRequest('/'), `${SITE}${sep}index.html`);
  assert.ok(resolveRequest('/js/app.js').startsWith(SITE + sep));
  assert.ok(resolveRequest('/%2e%2e/%2e%2e/etc/passwd').startsWith(SITE + sep)); // 점 두 개는 주소 해석에서 이미 지워짐
  for (const bad of ['/..%2f..%2fpackage.json', '/..%2fsite-secret/a', '/%E0%A4%A', '/a%00.js']) {
    assert.equal(resolveRequest(bad), null, bad);
  }
});

test('이스케이프: 태그·따옴표가 글자로 바뀜', () => {
  assert.equal(escapeHtml('<img src=x onerror="a">\'&'), '&lt;img src=x onerror=&quot;a&quot;&gt;&#39;&amp;');
});

test('페이지 보안 정책: 바깥 스크립트·연결을 막는 CSP가 있음', () => {
  const html = readFileSync(new URL('../site/index.html', import.meta.url), 'utf8');
  const csp = html.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/)?.[1] ?? '';
  assert.match(csp, /script-src 'self'/);
  assert.match(csp, /connect-src 'self'/);
  assert.match(csp, /object-src 'none'/);
  assert.doesNotMatch(csp, /script-src[^;]*unsafe/);
  assert.doesNotMatch(html, /<script(?![^>]*\bsrc=)[^>]*>/); // 인라인 스크립트 없음
});

test('작업 흐름 권한: 시험은 읽기만, 비밀값은 정해진 일정 작업에서만', () => {
  const t = readFileSync(new URL('../.github/workflows/test.yml', import.meta.url), 'utf8');
  assert.match(t, /permissions:\s*\n\s*contents: read/);
  assert.doesNotMatch(t, /secrets\./);
  const u = readFileSync(new URL('../.github/workflows/update.yml', import.meta.url), 'utf8');
  assert.doesNotMatch(u, /pull_request/);
});

test('공공데이터포털 Encoding 키와 Decoding 키를 같은 값으로 맞춘다', async () => {
  const { normalizeServiceKey } = await import('../src/providers/datagokr.mjs');
  assert.equal(normalizeServiceKey('ab%2Bcd%2Fef%3D%3D'), 'ab+cd/ef==');
  assert.equal(normalizeServiceKey(' ab+cd/ef== '), 'ab+cd/ef==');
});

test('공공데이터포털 주소가 없으면 다음 후보로 넘어간다', async () => {
  const { fetchIndexHistory } = await import('../src/providers/datagokr.mjs');
  const seen = [];
  const fetchImpl = async (url) => {
    seen.push(url.split('?')[0]);
    if (url.includes('/a/')) return { ok: false, status: 400, text: async () => '{"errMsg":"NO_OPENAPI_SERVICE_ERROR"}' };
    return { ok: true, status: 200, text: async () => JSON.stringify({ response: { header: { resultCode: '00' }, body: { totalCount: 1, items: { item: { idxNm: '코스피', basDt: '20261224', clpr: '2500', vs: '1', fltRt: '0.04' } } } } }) };
  };
  const rows = await fetchIndexHistory({ serviceKey: 'k', config: { indexEndpoints: ['https://x.test/a/op', 'https://x.test/b/op'] }, name: '코스피', fetchImpl, today: new Date('2026-12-25T00:00:00Z') });
  assert.equal(rows.length, 1);
  assert.deepEqual(seen, ['https://x.test/a/op', 'https://x.test/b/op']);
});

test('국내 상장 미국 ETF는 규칙마다 순자산이 가장 큰 것 하나를 고르고 레버리지는 뺀다', async () => {
  const { pickEtfs } = await import('../src/providers/kretf.mjs');
  const etfs = [
    { code: '1', name: 'A 미국S&P500', netAssets: 10 },
    { code: '2', name: 'B 미국S&P500', netAssets: 50 },
    { code: '3', name: 'C 미국S&P500레버리지', netAssets: 99 },
    { code: '4', name: 'D 미국나스닥100', netAssets: 5 }
  ];
  const out = pickEtfs(etfs, [{ label: 'S&P 500', pattern: '미국S&P500$' }, { label: '나스닥 100', pattern: '미국나스닥100$' }, { label: '없음', pattern: '없는이름' }], '레버리지');
  assert.deepEqual(out.map((e) => [e.code, e.slot]), [['2', 'S&P 500'], ['4', '나스닥 100']]);
});
