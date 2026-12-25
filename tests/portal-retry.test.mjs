// 공공데이터포털 연결이 끊겼을 때 다시 시도하는 규칙
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRetry, getWithFallback } from '../src/providers/datagokr.mjs';

const KEY = 'secret-key';
const config = (name) => ({ bondEndpoints: [`https://portal.test/${name}`], retryDelaysMs: [1, 1, 1] });
const down = () => { throw Object.assign(new TypeError('fetch failed'), { cause: { code: 'UND_ERR_CONNECT_TIMEOUT' } }); };
const reply = (status, body) => ({ ok: status === 200, status, text: async () => body });

test('포털: 연결 실패와 503 뒤에 다시 시도해 받는다', async () => {
  let n = 0;
  const fetchImpl = async () => (++n === 1 ? down() : n === 2 ? reply(503, 'busy') : reply(200, '{"ok":1}'));
  assert.deepEqual(await getWithFallback(fetchImpl, 'bond', config('a'), { serviceKey: KEY }), { ok: 1 });
  assert.equal(n, 3);
});

test('포털: 키 오류(403)는 다시 시도하지 않는다', async () => {
  let n = 0;
  await assert.rejects(getWithFallback(async () => { n++; return reply(403, 'Forbidden'); }, 'bond', config('b'), { serviceKey: KEY }), /HTTP 403/);
  assert.equal(n, 1);
});

test('포털: 끝까지 실패하면 3분 동안 한 번씩만 묻고, 오류에 키를 남기지 않는다', async () => {
  let clock = 0;
  let n = 0;
  const waits = [];
  const retry = createRetry({ now: () => clock, wait: async (ms) => { waits.push(ms); } });
  const fail = async () => { n++; throw Object.assign(new Error('x'), { retryable: true }); };
  await assert.rejects(retry(fail, [5, 15, 30]));
  assert.deepEqual([n, waits], [4, [5, 15, 30]]);
  await assert.rejects(retry(fail, [5, 15, 30]));
  assert.equal(n, 5);
  clock = 180001;
  await assert.rejects(retry(fail, [5, 15, 30]));
  assert.equal(n, 9);
  await assert.rejects(getWithFallback(async () => down(), 'bond', config('c'), { serviceKey: KEY }), (err) => /UND_ERR_CONNECT_TIMEOUT/.test(err.message) && !err.message.includes(KEY));
});
