#!/usr/bin/env node
// 내 컴퓨터에서 화면을 보는 작은 정적 서버: node src/serve.mjs [포트]
// 내 컴퓨터(127.0.0.1)에서만 열리고, site/ 폴더 밖의 파일은 주지 않습니다.
// --personal을 붙이면
//   - data/personal.json 요청에 personal/data/personal.json(개인용 모드 결과)을 주고
//   - /api/fred/… 로 내 FRED 키를 써서 FRED 전체를 찾아봅니다(키는 이 서버 안에만 있음).
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, resolve, dirname, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createFredProxy, isLocalHost } from './personal/fred-proxy.mjs';

export const SITE = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'site');
export const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8' };

/** 요청 주소 → site/ 안의 파일 경로. 밖으로 나가거나 주소가 깨졌으면 null */
export function resolveRequest(url, root = SITE) {
  let path;
  try {
    path = decodeURIComponent(new URL(url, 'http://x').pathname);
  } catch {
    return null;
  }
  if (path.includes('\0')) return null;
  const file = normalize(join(root, path.endsWith('/') ? path + 'index.html' : path));
  return file === root || file.startsWith(root + sep) ? file : null;
}

export const PERSONAL_FILE = resolve(SITE, '..', 'personal', 'data', 'personal.json');
export const PERSONAL_CONFIG = resolve(SITE, '..', 'personal', 'config.json');

/** 개인용 설정이나 환경변수에서 FRED 키 찾기 */
export async function personalFredKey(env = process.env, file = PERSONAL_CONFIG) {
  try {
    const cfg = JSON.parse(await readFile(file, 'utf8'));
    const key = cfg.fred?.key;
    if (key && !/여기에/.test(key)) return String(key);
  } catch {}
  return env.FRED_API_KEY || null;
}

export function startServer(port = 8080, { personal = false, fredKey = null, fetchImpl = fetch } = {}) {
  const fred = personal ? createFredProxy({ apiKey: fredKey, fetchImpl }) : null;
  return createServer(async (req, res) => {
    let url;
    try {
      url = new URL(req.url, 'http://x');
    } catch {
      return res.writeHead(400).end();
    }
    const path = url.pathname;
    if (path.startsWith('/api/')) {
      if (!fred || !isLocalHost(req.headers.host) || req.method !== 'GET') return res.writeHead(404).end();
      const out = await fred(path, url.searchParams);
      return res
        .writeHead(out.status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' })
        .end(JSON.stringify(out.body));
    }
    const file = personal && path === '/data/personal.json' ? PERSONAL_FILE : resolveRequest(req.url);
    if (!file) return res.writeHead(403).end();
    try {
      const body = await readFile(file);
      res
        .writeHead(200, { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream', 'X-Content-Type-Options': 'nosniff' })
        .end(body);
    } catch {
      res.writeHead(404).end('not found');
    }
  }).listen(port, '127.0.0.1', () => console.log(`http://localhost:${port}`));
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const args = process.argv.slice(2);
  const port = Number(args.find((a) => /^\d+$/.test(a)) ?? 8080);
  const personal = args.includes('--personal');
  const fredKey = personal ? await personalFredKey() : null;
  if (personal) console.log(fredKey ? 'FRED 전체 찾아보기: 켜짐 (내 키, 이 컴퓨터 안에서만)' : 'FRED 전체 찾아보기: 꺼짐 (personal/config.json의 fred.key가 비어 있음)');
  startServer(port, { personal, fredKey });
}
