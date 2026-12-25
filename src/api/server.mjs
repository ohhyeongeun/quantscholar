#!/usr/bin/env node
// 내 컴퓨터용 REST API 서버: node src/api/server.mjs [--port 6901] [--host 127.0.0.1]
//   /api/v1/…       표준 모델 JSON (목록은 /openapi.json)
//   /widgets.json   OpenBB Workspace 연결용
//   /               QuantScholar 화면
// 기본은 127.0.0.1에서만 열립니다. API 키나 개인용 시세는 이 서버가 읽지도, 내보내지도 않습니다.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { isLocalHost } from '../personal/fred-proxy.mjs';
import { TYPES, resolveRequest } from '../serve.mjs';
import { ApiError, ROUTES, callRoute, createStore } from './service.mjs';
import { PREFIX, openapi } from './openapi.mjs';
import { apps, widgets } from './openbb.mjs';

// 브라우저에서 이 API를 부를 수 있는 바깥 화면은 OpenBB Workspace뿐입니다.
export const ORIGINS = new Set(['https://pro.openbb.co', 'https://pro.openbb.dev']);
const byPath = new Map(ROUTES.map((r) => [PREFIX + r.path, r]));

export function createApi({ dataDir, allowHosts = [], log = console.error } = {}) {
  const read = createStore(dataDir);
  const hosts = new Set(allowHosts);
  return createServer(async (req, res) => {
    const base = { 'X-Content-Type-Options': 'nosniff', Vary: 'Origin' };
    const origin = req.headers.origin;
    if (ORIGINS.has(origin)) base['Access-Control-Allow-Origin'] = origin;
    const json = (status, body) => res.writeHead(status, { ...base, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }).end(req.method === 'HEAD' ? undefined : JSON.stringify(body));
    try {
      // 다른 사이트가 주소 이름을 바꿔 이 서버를 읽는 공격(DNS rebinding)을 막습니다.
      if (!isLocalHost(req.headers.host) && !hosts.has(req.headers.host)) return json(403, { error: '허용되지 않은 주소입니다' });
      if (req.method === 'OPTIONS') {
        if (!ORIGINS.has(origin)) return res.writeHead(403, base).end();
        return res.writeHead(204, { ...base, 'Access-Control-Allow-Methods': 'GET', 'Access-Control-Allow-Headers': 'Content-Type', ...(req.headers['access-control-request-private-network'] ? { 'Access-Control-Allow-Private-Network': 'true' } : {}) }).end();
      }
      if (req.method !== 'GET' && req.method !== 'HEAD') return json(405, { error: 'GET만 받습니다' });
      let url;
      try {
        url = new URL(req.url, 'http://x');
      } catch {
        return json(400, { error: '주소가 잘못됐습니다' });
      }
      if (url.pathname === '/health') return json(200, { ok: true });
      if (url.pathname === '/openapi.json') return json(200, openapi({ server: `http://${req.headers.host}` }));
      if (url.pathname === '/widgets.json') return json(200, widgets());
      if (url.pathname === '/apps.json') return json(200, apps());
      if (url.pathname.startsWith('/api/')) {
        const route = byPath.get(url.pathname);
        if (!route) return json(404, { error: '없는 길입니다. /openapi.json에서 목록을 볼 수 있습니다' });
        return json(200, await callRoute(route, Object.fromEntries(url.searchParams), read));
      }
      const file = resolveRequest(req.url);
      if (!file) return json(403, { error: '열 수 없는 주소입니다' });
      const body = await readFile(file).catch(() => null);
      if (!body) return json(404, { error: '파일이 없습니다' });
      res.writeHead(200, { ...base, 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream' }).end(req.method === 'HEAD' ? undefined : body);
    } catch (err) {
      if (err instanceof ApiError) return json(err.status, { error: err.message });
      log(err);
      if (!res.headersSent) json(500, { error: '서버 안에서 문제가 생겼습니다' });
    }
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const arg = (name, def) => {
    const i = process.argv.indexOf(name);
    return i > 0 ? process.argv[i + 1] : def;
  };
  const port = Number(arg('--port', process.env.PORT ?? 6901));
  const host = arg('--host', '127.0.0.1');
  createApi({ allowHosts: (process.env.QS_ALLOW_HOSTS ?? '').split(',').filter(Boolean) }).listen(port, host, () => {
    console.log(`API   http://localhost:${port}/api/v1  (목록: http://localhost:${port}/openapi.json)`);
    console.log(`화면  http://localhost:${port}`);
  });
}
