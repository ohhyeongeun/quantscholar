#!/usr/bin/env node
// 내 컴퓨터에서 화면을 보는 작은 정적 서버: node src/serve.mjs [포트]
// 내 컴퓨터(127.0.0.1)에서만 열리고, site/ 폴더 밖의 파일은 주지 않습니다.
// --personal을 붙이면 data/personal.json 요청에 personal/data/personal.json(개인용 모드 결과)을 줍니다.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, resolve, dirname, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const SITE = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'site');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml' };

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

export function startServer(port = 8080, { personal = false } = {}) {
  return createServer(async (req, res) => {
    const path = (() => { try { return new URL(req.url, 'http://x').pathname; } catch { return ''; } })();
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
  startServer(port, { personal: args.includes('--personal') });
}
