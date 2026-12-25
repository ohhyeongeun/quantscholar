// design-tokens.json → site/tokens.css (CSS 사용자 정의 속성). 의존성 없음.
// 사용: node src/tokens.mjs        (파일을 씁니다)
//       node src/tokens.mjs --check (다르면 실패, CI·시험용)
import { readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const TOKENS_JSON = join(ROOT, 'design-tokens.json');
export const TOKENS_CSS = join(ROOT, 'site', 'tokens.css');

const GROUPS = [
  ['space', 'space'],
  ['radius', 'radius'],
  ['font-size', 'fs'],
  ['line-height', 'lh'],
  ['font-weight', 'fw'],
  ['size', 'size']
];

export function tokensToCss(t) {
  const decl = (obj, prefix) => Object.entries(obj).map(([k, v]) => `  --${prefix}-${k}: ${v};`);
  const lines = [];
  for (const [group, prefix] of GROUPS) lines.push(...decl(t[group] ?? {}, prefix));
  const list = (obj) => Object.entries(obj).map(([k, v]) => `  --${k}: ${v};`);
  const colors = (mode) => [...list(t.color[mode]), `  color-scheme: ${mode};`];
  // 어두운 화면: 시스템 설정을 따르되, 사용자가 고르면(data-theme) 그것을 먼저 씁니다.
  const both = (light, dark, attr = '') => [
    `:root${attr} {`, ...light, '}',
    '@media (prefers-color-scheme: dark) {', `  :root${attr}:not([data-theme="light"]) {`, ...dark.map((l) => '  ' + l), '  }', '}',
    `:root${attr}[data-theme="dark"] {`, ...dark, '}'
  ];
  return [
    '/* 자동 생성 파일입니다. design-tokens.json을 고치고 `npm run tokens`를 실행하세요. */',
    '/* 화면 너비 기준(미디어 쿼리에는 변수를 쓸 수 없어 숫자로 씁니다): ' +
      Object.entries(t.breakpoint).map(([k, v]) => `${k} ${v}`).join(', ') + ' */',
    ...both([...lines, ...colors('light')], colors('dark')),
    '/* 등락 색을 미국식(오름 초록, 내림 빨강)으로 골랐을 때 */',
    ...both(list(t['updown-us'].light), list(t['updown-us'].dark), '[data-updown="us"]'),
    ''
  ].join('\n');
}

export async function buildTokens() {
  return tokensToCss(JSON.parse(await readFile(TOKENS_JSON, 'utf8')));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const css = await buildTokens();
  if (process.argv.includes('--check')) {
    const cur = await readFile(TOKENS_CSS, 'utf8').catch(() => '');
    if (cur !== css) {
      console.error('site/tokens.css가 design-tokens.json과 다릅니다. npm run tokens를 실행하세요.');
      process.exit(1);
    }
    console.log('토큰 일치');
  } else {
    await writeFile(TOKENS_CSS, css);
    console.log(`썼습니다: ${TOKENS_CSS}`);
  }
}
