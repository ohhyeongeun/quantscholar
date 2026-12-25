#!/usr/bin/env node
// 개인용 모드: 내 컴퓨터에서만 보는 시세를 personal/data/personal.json에 모읍니다.
//   npm run personal          모으고 http://localhost:8080 에서 보기
//   node src/personal.mjs     모으기만
// 설정: personal/config.json (예시는 docs/personal.example.json). personal/ 폴더는 git에 올라가지 않습니다.
// 공개 빌드(src/build.mjs)와 GitHub Actions에서는 돌지 않습니다.
// 각 서비스의 이용 약관은 쓰는 사람이 직접 확인하고 지켜야 합니다.
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { checkAdapter, cleanQuotes } from './personal/contract.mjs';
import finnhub from './personal/adapters/finnhub.mjs';
import gsheet from './personal/adapters/gsheet.mjs';
import csv from './personal/adapters/csv.mjs';
import jquants from './personal/adapters/jquants.mjs';
import openbb from './personal/adapters/openbb.mjs';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const PERSONAL_DIR = join(ROOT, 'personal');
export const PERSONAL_OUT = join(PERSONAL_DIR, 'data', 'personal.json');
const BUILTIN = [finnhub, gsheet, csv, jquants, openbb];

/** CI(GitHub Actions 등)에서는 개인용 모드를 막습니다 */
export function assertLocal(env = process.env) {
  if (env.CI || env.GITHUB_ACTIONS) throw new Error('개인용 모드는 내 컴퓨터에서만 돌립니다. CI에서는 실행하지 않습니다.');
}

/** 결과 파일이 공개 폴더(site/) 안에 들어가지 않는지 확인합니다 */
export function assertPrivatePath(path, root = ROOT) {
  const site = join(root, 'site') + sep;
  if (resolve(path).startsWith(site)) throw new Error('개인용 데이터는 site/ 안에 둘 수 없습니다');
  const rel = relative(root, resolve(path));
  if (!rel.startsWith('personal' + sep)) throw new Error('개인용 데이터는 personal/ 폴더 안에만 씁니다');
}

/** 기본 어댑터 + personal/adapters/*.mjs (내가 만든 어댑터) */
export async function loadAdapters(dir = join(PERSONAL_DIR, 'adapters')) {
  const map = new Map(BUILTIN.map((a) => [a.id, a]));
  let files = [];
  try {
    files = (await readdir(dir)).filter((f) => f.endsWith('.mjs'));
  } catch {}
  for (const f of files) {
    const mod = await import(pathToFileURL(join(dir, f)).href);
    const a = checkAdapter(mod.default, f);
    map.set(a.id, a);
  }
  return map;
}

export async function collect({ config, adapters, fetchImpl = fetch, log = console.log, root = ROOT, now = new Date() }) {
  const groups = [];
  for (const options of config.sources ?? []) {
    if (options.enabled === false) continue;
    const a = adapters.get(options.adapter);
    if (!a) {
      log(`  ! 모르는 어댑터: ${options.adapter}`);
      continue;
    }
    try {
      log(`${a.name}에서 가져옵니다…`);
      const quotes = cleanQuotes(await a.fetchQuotes({ options, fetchImpl, log, root }), a.name);
      log(`  ${quotes.length}개`);
      groups.push({ source: a.name, terms: a.terms ?? null, quotes });
    } catch (err) {
      const secrets = [options.key, options.apiKey, options.token].filter(Boolean);
      const msg = secrets.reduce((m, s) => m.split(s).join('***'), String(err.message));
      log(`  ! ${a.name}: ${msg}`);
      groups.push({ source: a.name, terms: a.terms ?? null, quotes: [], error: msg });
    }
  }
  return { generatedAt: now.toISOString(), personal: true, groups };
}

export async function runPersonal({ env = process.env, log = console.log, fetchImpl = fetch } = {}) {
  assertLocal(env);
  let config;
  try {
    config = JSON.parse(await readFile(join(PERSONAL_DIR, 'config.json'), 'utf8'));
  } catch {
    throw new Error('personal/config.json이 없습니다. docs/personal.example.json을 복사해 만드세요.');
  }
  const data = await collect({ config, adapters: await loadAdapters(), fetchImpl, log });
  assertPrivatePath(PERSONAL_OUT);
  await mkdir(dirname(PERSONAL_OUT), { recursive: true });
  await writeFile(PERSONAL_OUT, JSON.stringify(data));
  log(`완료: ${relative(ROOT, PERSONAL_OUT)} (이 파일은 git에 올라가지 않습니다)`);
  return data;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  runPersonal().catch((err) => {
    console.error(err.message);
    process.exit(1);
  });
}
