// 화면 문구 목록 뽑기: site/의 HTML·JS에서 한글이 든 문구를 템플릿({0}, {1} 자리표시) 단위로 모읍니다.
// node scripts/i18n-extract.mjs > /tmp/keys.json
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HANGUL = /[\uac00-\ud7a3]/;
const root = fileURLToPath(new URL('../site/', import.meta.url));
const repo = fileURLToPath(new URL('../', import.meta.url));

function walk(dir, out = []) {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) { if (f !== 'data' && f !== 'i18n' && f !== 'api') walk(p, out); }
    else if (/\.(js|mjs|html)$/.test(f)) out.push(p);
  }
  return out;
}

// JS 문자열 리터럴 스캐너. 템플릿은 정적 부분과 ${} 자리를 나눠 돌려줌.
function scanJs(src) {
  const lits = [];
  let i = 0;
  const n = src.length;
  function readTemplate() {
    // src[i] === '`'
    i++;
    const parts = []; let cur = '';
    while (i < n) {
      const c = src[i];
      if (c === '\\') { cur += src.slice(i, i + 2); i += 2; continue; }
      if (c === '`') { i++; break; }
      if (c === '$' && src[i + 1] === '{') {
        parts.push(cur); cur = '';
        i += 2; let depth = 1;
        const start = i;
        while (i < n && depth) {
          const d = src[i];
          if (d === '`') { readTemplate(); continue; }
          if (d === "'" || d === '"') { readQuoted(d); continue; }
          if (d === '{') depth++;
          else if (d === '}') depth--;
          i++;
        }
        const inner = src.slice(start, i - 1);
        parts.push({ expr: inner });
        continue;
      }
      cur += c; i++;
    }
    parts.push(cur);
    lits.push({ kind: 'tpl', parts });
  }
  function readQuoted(q) {
    i++; let s = '';
    while (i < n && src[i] !== q) {
      if (src[i] === '\\') { s += src.slice(i, i + 2); i += 2; continue; }
      if (src[i] === '\n') break;
      s += src[i]; i++;
    }
    i++;
    lits.push({ kind: 'str', parts: [s] });
  }
  while (i < n) {
    const c = src[i];
    if (c === '/' && src[i + 1] === '/') { while (i < n && src[i] !== '\n') i++; continue; }
    if (c === '/' && src[i + 1] === '*') { const e = src.indexOf('*/', i + 2); i = e < 0 ? n : e + 2; continue; }
    if (c === '`') { readTemplate(); continue; }
    if (c === "'" || c === '"') { readQuoted(c); continue; }
    i++;
  }
  return lits;
}

const unesc = (s) => s.replace(/\\n/g, ' ').replace(/\\(.)/g, '$1');
const keys = new Map(); // key -> files

function addText(text, file) {
  // HTML 태그와 엔티티로 나눈 텍스트 조각마다
  const t = text.replace(/\s+/g, ' ').trim();
  if (!t || !HANGUL.test(t)) return;
  const k = keys.get(t) ?? new Set(); k.add(file); keys.set(t, k);
}

function segmentsFromParts(parts, file) {
  // parts: string | {expr}. 태그로 나누고 자리표시 번호를 매김.
  let buf = ''; let idx = 0; let inTag = false; let attrBuf = null;
  const flush = () => { const b = buf; buf = ''; idx = 0; addText(b.replace(/\{\d+\}/g, (m) => m), file); };
  for (const p of parts) {
    if (typeof p === 'object') {
      if (inTag) { if (attrBuf != null) attrBuf += `{${idx++}}`; continue; }
      buf += `{${idx++}}`; continue;
    }
    const s = unesc(p);
    for (let j = 0; j < s.length; j++) {
      const c = s[j];
      if (!inTag && c === '<' && /[a-zA-Z\/!]/.test(s[j + 1] ?? '')) { flush(); inTag = true; attrBuf = ''; continue; }
      if (inTag) {
        if (c === '>') { inTag = false; harvestAttrs(attrBuf, file); attrBuf = null; continue; }
        attrBuf += c; continue;
      }
      buf += c;
    }
  }
  if (inTag && attrBuf) harvestAttrs(attrBuf, file);
  flush();
}

function harvestAttrs(a, file) {
  for (const m of a.matchAll(/(?:placeholder|aria-label|title|alt|content|data-tip)="([^"]*)"/g)) {
    // 속성 안 자리표시는 다시 번호를 매김
    let k = 0; addText(m[1].replace(/\{\d+\}/g, () => `{${k++}}`), file);
  }
}

for (const f of walk(root)) {
  const rel = f.slice(root.length);
  const src = readFileSync(f, 'utf8');
  if (f.endsWith('.html')) {
    const body = src.replace(/<script[\s\S]*?<\/script>/g, '');
    segmentsFromParts([body], rel);
    continue;
  }
  for (const lit of scanJs(src)) {
    if (!lit.parts.some((p) => typeof p === 'string' && HANGUL.test(p))) continue;
    segmentsFromParts(lit.parts, rel);
  }
}

// 데이터를 만드는 src/와 화면 이름표가 든 config/도 봅니다.
const SRC_SKIP = /(personal|serve|tokens|twelvedata|demo|mcp)\b[^/\\]*$|[/\\]personal[/\\]/; // 화면에 안 나오는 로그·개인 모드
for (const f of walk(join(repo, 'src')).filter((p) => !SRC_SKIP.test(p))) {
  for (const lit of scanJs(readFileSync(f, 'utf8'))) {
    if (!lit.parts.some((p) => typeof p === 'string' && HANGUL.test(p))) continue;
    segmentsFromParts(lit.parts, f.slice(repo.length));
  }
}
const walkJson = (v, file) => {
  if (typeof v === 'string') { if (HANGUL.test(v)) segmentsFromParts([v], file); }
  else if (Array.isArray(v)) v.forEach((x) => walkJson(x, file));
  else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) if (!k.startsWith('_')) walkJson(x, file);
};
for (const f of readdirSync(join(repo, 'config'))) if (f.endsWith('.json')) walkJson(JSON.parse(readFileSync(join(repo, 'config', f), 'utf8')), 'config/' + f);

// 정규식·검색어처럼 화면에 안 나오는 것은 뺌
const NOT_UI = (s) => /\\|\(\?|\|[^ ]/.test(s) || /^[a-z]+ /.test(s) || /[?$]$/.test(s) && /\(/.test(s);
const out = [...keys.keys()].filter((s) => !NOT_UI(s)).sort();
if (process.argv.includes('--files')) { const c = {}; for (const k of out) for (const f of keys.get(k)) c[f] = (c[f] ?? 0) + 1; console.log(c); process.exit(0); }
if (process.argv.includes('--missing')) {
  // 영어 사전에 아직 없는 문구(로그·검색어 줄기도 섞여 나오니 화면에 보이는 것만 옮기세요)
  const en = (await import('../site/js/i18n/en.js')).default;
  for (const k of out) if (!(k in en) && !k.startsWith('!') && !k.endsWith('…')) console.log(k);
  process.exit(0);
}
process.stdout.write(JSON.stringify(out, null, 0).replace(/","/g, '",\n"'));
