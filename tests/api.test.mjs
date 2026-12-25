// REST API, OpenAPI, OpenBB 위젯, MCP, OpenBB 어댑터 시험. 저장소에 든 자료와 임시 포트만 씁니다.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { request } from 'node:http';
import { after, before, test } from 'node:test';
import { createApi } from '../src/api/server.mjs';
import { ROUTES } from '../src/api/service.mjs';
import { OPENAPI_FILE, PREFIX, openapiText } from '../src/api/openapi.mjs';
import { apps, widgets } from '../src/api/openbb.mjs';
import { createHandler, toolList } from '../src/mcp.mjs';
import openbb, { normalizeObb } from '../src/personal/adapters/openbb.mjs';

const server = createApi({ log: () => {} });
let port;
before(() => new Promise((ok) => server.listen(0, '127.0.0.1', () => ok((port = server.address().port)))));
after(() => server.close());

const get = (path, { headers = {}, method = 'GET' } = {}) =>
  new Promise((ok, no) => {
    const r = request({ host: '127.0.0.1', port, path, method, headers: { Host: `127.0.0.1:${port}`, ...headers } }, (res) => {
      let s = '';
      res.on('data', (d) => (s += d));
      res.on('end', () => {
        let body = s;
        try {
          body = JSON.parse(s);
        } catch {
          /* HTML */
        }
        ok({ status: res.statusCode, headers: res.headers, body });
      });
    });
    r.on('error', no);
    r.end();
  });

test('API: 시세·고르기·기업·논문·재현을 돌려준다', async () => {
  const q = await get(`${PREFIX}/equity/quote?symbol=005930,000660`);
  assert.equal(q.status, 200);
  const rows = q.body.results ?? q.body;
  assert.deepEqual(rows.map((r) => r.symbol), ['005930', '000660']);
  assert.ok(rows[0].last_price > 0);
  const s = await get(`${PREFIX}/equity/screener?market=KOSPI&limit=3`);
  const list = s.body.results ?? s.body;
  assert.equal(list.length, 3);
  assert.ok(list.every((r) => r.exchange === 'KOSPI'));
  for (const p of ['/company/list', '/company/financials?symbol=AAPL', '/research/papers?query=risk', '/news?lang=ko', '/index/quotes']) assert.equal((await get(PREFIX + p)).status, 200, p);
});

test('API: 잘못된 입력은 4xx, 폴더 밖은 못 읽는다', async () => {
  assert.equal((await get(`${PREFIX}/equity/quote`)).status, 422);
  assert.equal((await get(`${PREFIX}/equity/screener?limit=abc`)).status, 422);
  assert.ok((await get(`${PREFIX}/company/financials?symbol=..%2F..%2Fpackage`)).status >= 400);
  assert.equal((await get(`${PREFIX}/nope`)).status, 404);
  assert.equal((await get('/health', { method: 'POST' })).status, 405);
  assert.ok((await get('/..%2f..%2fpackage.json')).status >= 400);
});

test('API: 다른 주소 이름은 막고, 브라우저 허용은 OpenBB뿐', async () => {
  assert.equal((await get('/health', { headers: { Host: 'evil.example' } })).status, 403);
  assert.equal((await get('/health', { headers: { Origin: 'https://pro.openbb.co' } })).headers['access-control-allow-origin'], 'https://pro.openbb.co');
  assert.equal((await get('/health', { headers: { Origin: 'https://evil.example' } })).headers['access-control-allow-origin'], undefined);
  assert.equal((await get('/health', { method: 'OPTIONS', headers: { Origin: 'https://evil.example' } })).status, 403);
});

test('OpenAPI: site/openapi.json이 코드와 같다', async () => {
  assert.equal(await readFile(OPENAPI_FILE, 'utf8'), openapiText(), 'npm run openapi로 다시 만드세요');
  assert.equal(Object.keys(JSON.parse(openapiText()).paths).length, ROUTES.length);
});

test('OpenBB: 위젯 주소가 실제로 열리고, 표의 칸이 자료에 있다', async () => {
  const w = widgets();
  for (const [id, x] of Object.entries(w)) {
    const p = new URLSearchParams((x.params ?? []).filter((a) => a.value != null && a.value !== '').map((a) => [a.paramName, a.value]));
    const r = await get(`/${x.endpoint}?${p}`);
    assert.equal(r.status, 200, id);
    assert.ok(Array.isArray(r.body) && r.body.length, `${id}: OpenBB 표는 배열을 받습니다`);
    for (const c of x.data.table.columnsDefs) assert.ok(r.body.some((row) => c.field in row), `${id}.${c.field}`);
  }
  for (const a of apps()) for (const t of Object.values(a.tabs)) for (const l of t.layout) assert.ok(w[l.i], l.i);
});

test('MCP: 도구 목록과 호출, 잘못된 요청', async () => {
  const h = createHandler();
  const init = await h({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-03-26' } });
  assert.equal(init.result.protocolVersion, '2025-03-26');
  assert.equal(await h({ jsonrpc: '2.0', method: 'notifications/initialized' }), null);
  const names = toolList().map((t) => t.name);
  assert.equal(new Set(names).size, names.length);
  assert.ok(names.every((n) => /^[a-z_]{1,64}$/.test(n)));
  const r = await h({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'equity_quote', arguments: { symbol: '005930' } } });
  assert.match(r.result.content[0].text, /005930/);
  assert.equal((await h({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'equity_quote', arguments: {} } })).result.isError, true);
  assert.equal((await h({ jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'rm' } })).error.code, -32602);
  assert.equal((await h({ jsonrpc: '2.0', id: 5, method: 'x' })).error.code, -32601);
  assert.equal((await h([])).error.code, -32600);
});

test('OpenBB 어댑터: 시세를 바꾸고 내 컴퓨터 주소만 쓴다', async () => {
  assert.equal(normalizeObb({ symbol: 'A', last_price: 10, change_percent: 0.0123 }).changePct, 1.23);
  assert.equal(normalizeObb({ symbol: 'A' }), null);
  let asked;
  const out = await openbb.fetchQuotes({
    options: { symbols: ['A', 'B'], provider: 'fmp' },
    fetchImpl: async (u) => ((asked = u), { ok: true, json: async () => ({ results: [{ symbol: 'A', last_price: 1 }, {}] }) })
  });
  assert.equal(out.length, 1);
  assert.match(asked, /^http:\/\/127\.0\.0\.1:6900\/api\/v1\/equity\/price\/quote\?symbol=A%2CB&provider=fmp$/);
  await assert.rejects(() => openbb.fetchQuotes({ options: { url: 'https://evil.example', symbols: ['A'] } }), /내 컴퓨터/);
});
