// 화면을 그린 뒤 글자를 고른 언어로 바꿉니다(한국어가 아닐 때만 불러옵니다).
// 문구 사전은 한국어 원문을 키로 씁니다. {0} 같은 자리는 숫자나 이름이 들어가는 곳입니다.
// 사전에 없는 글자(예: 종목 이름)는 그대로 둡니다.
import { LANG, LOCALE } from './lang.js';
import { namesFor } from './i18n/names.js';
import { etfName } from './i18n/etf.js';

const HANGUL = /[\uac00-\ud7a3]/;
const NUMERIC = /^[\d.,\s+\-−%$₩~:/]+$/;
const ATTRS = ['placeholder', 'aria-label', 'title', 'alt'];
const SKIP = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'CODE', 'KBD']);

let dict = new Map();
let patterns = [];

const esc = (s) => s.replace(/[.*+?^$()|[\]\\]/g, '\\$&');

export function build(table) {
  dict = new Map();
  patterns = [];
  for (const [ko, out] of Object.entries(table)) {
    const key = ko.replace(/\s+/g, ' ').trim();
    if (!/\{\d\}/.test(key)) {
      dict.set(key, out);
      continue;
    }
    const order = [];
    const src = esc(key).replace(/\\?\{(\d)\\?\}/g, (_, n) => {
      order.push(+n);
      return '(.+?)';
    });
    // "{0}원", "{0}년"처럼 짧은 꼴은 숫자일 때만 씁니다(이름 끝의 '원'을 잘못 옮기지 않게).
    const strict = key.replace(/\{\d\}/g, '').trim().length <= 2;
    patterns.push({ re: new RegExp(`^${src}$`, 's'), order, out, len: key.length, strict });
  }
  patterns.sort((a, b) => b.len - a.len);
}

// 한 문구를 옮깁니다. 못 옮기면 null.
export function tr(text, depth = 0) {
  const core = text.replace(/\s+/g, ' ').trim();
  if (!core || !HANGUL.test(core)) return null;
  if (dict.has(core)) return dict.get(core);
  const etf = etfName(core, LANG);
  if (etf) return etf;
  // 정렬 표시가 붙은 표 머리글
  const mark = /^(.+) ([▾▴])$/.exec(core);
  if (mark) {
    const t = tr(mark[1], depth);
    if (t != null) return `${t} ${mark[2]}`;
  }
  // "가, 나, 다": 모든 조각이 사전에 있을 때만 목록으로 봅니다(문장 속 쉼표와 헷갈리지 않게).
  if (core.includes(', ')) {
    const parts = core.split(', ');
    if (parts.every((s) => dict.has(s) || !HANGUL.test(s))) return parts.map((s) => dict.get(s) ?? s).join(LANG === 'zh' ? '、' : ', ');
  }
  if (depth < 4) {
    for (const p of patterns) {
      const m = p.re.exec(core);
      if (!m) continue;
      if (p.strict && !m.slice(1).every((g) => NUMERIC.test(g))) continue;
      const vals = {};
      p.order.forEach((n, i) => (vals[n] = m[i + 1]));
      return p.out.replace(/\{(\d)\}/g, (_, n) => {
        const v = vals[n] ?? '';
        return tr(v, depth + 1) ?? v;
      });
    }
    // "조건부 상관 (Conditional Correlation)": 영어 이름이 함께 있으면 그것을 씁니다.
    const paren = /^(.+?) \(([A-Za-z][^()]*)\)$/s.exec(core);
    if (paren) {
      if (LANG === 'en') return paren[2];
      const t = tr(paren[1], depth + 1);
      if (t != null) return `${t}（${paren[2]}）`;
    }
    // "개념: 설명"은 앞뒤를 따로 옮깁니다.
    const colon = core.indexOf(': ');
    if (colon > 0) {
      const a = core.slice(0, colon);
      const b = core.slice(colon + 2);
      const ta = tr(a, depth + 1);
      const tb = tr(b, depth + 1);
      if (ta != null || tb != null) return `${ta ?? a}: ${tb ?? b}`;
    }
    // "이름 · 설명"처럼 이어 붙인 문구는 조각마다 옮깁니다.
    // 값 자리 안에서는 쉼표나 가운뎃점으로 이은 목록도 나눕니다.
    for (const sep of depth ? [' · ', ' / ', ', ', '·'] : [' · ', ' / ']) {
      if (!core.includes(sep)) continue;
      const parts = core.split(sep);
      const done = parts.map((s) => tr(s, depth + 1));
      if (done.some((d) => d != null)) return parts.map((s, i) => done[i] ?? s).join(sep);
    }
    // "A 완전히 믿을 수 있음", "국내 주식 3.5%"처럼 앞뒤에 기호·숫자가 붙은 문구
    const lead = /^([^\s\uac00-\ud7a3]{1,12}) (.+)$/s.exec(core);
    if (lead) {
      const t = tr(lead[2], depth + 1);
      if (t != null) return `${lead[1]} ${t}`;
    }
    const num = /^(.+?) ([-+−]?[\d.,]+%?)$/s.exec(core);
    if (num) {
      const t = tr(num[1], depth + 1);
      if (t != null) return `${t} ${num[2]}`;
    }
    const tail = /^(.*?)([.:…!?])$/s.exec(core);
    if (tail) {
      const t = tr(tail[1], depth + 1);
      if (t != null) return t + (LANG === 'zh' && tail[2] === '.' ? '。' : tail[2]);
    }
  }
  return null;
}

// 문구 안에 들어간 값까지 옮기는 도우미: t('이 사이트를 쓰면 {0}에 동의하는 것으로 봅니다.', linkHtml)
export function t(ko, ...args) {
  const fill = (s) => s.replace(/\{(\d)\}/g, (_, n) => args[n] ?? '');
  const key = ko.replace(/\s+/g, ' ').trim();
  for (const p of patterns) if (p.re.source === `^${esc(key).replace(/\\?\{(\d)\\?\}/g, '(.+?)')}$`) return fill(p.out);
  return fill(dict.get(key) ?? ko);
}

const dateFmt = () =>
  new Intl.DateTimeFormat(LOCALE, { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' });
let DF;
// 2026.12.23 → Dec 23, 2026 / 2026年12月23日
export function localDates(s) {
  DF ??= dateFmt();
  return s.replace(/\b(\d{4})\.(\d{2})\.(\d{2})\b/g, (all, y, m, d) => {
    const t = Date.UTC(+y, +m - 1, +d);
    return Number.isNaN(t) ? all : DF.format(t);
  });
}

function convert(s) {
  const lead = /^\s*/.exec(s)[0];
  const trail = /\s*$/.exec(s)[0];
  const out = tr(s);
  return localDates(out == null ? s : lead + out + trail);
}

const seen = new WeakMap();
function textNode(n) {
  const v = n.nodeValue;
  if (!v || !v.trim() || seen.get(n) === v) return;
  const p = n.parentElement;
  if (p && (SKIP.has(p.tagName) || p.closest('[data-noi18n]'))) return;
  const out = convert(v);
  seen.set(n, out);
  if (out !== v) n.nodeValue = out;
}

function element(el) {
  if (el.closest?.('[data-noi18n]')) return;
  for (const a of ATTRS) {
    const v = el.getAttribute(a);
    if (v && (HANGUL.test(v) || /\d{4}\.\d{2}\.\d{2}/.test(v))) {
      const out = convert(v);
      if (out !== v) el.setAttribute(a, out);
    }
  }
}

export function translate(root) {
  if (root.nodeType === 3) return textNode(root);
  if (root.nodeType !== 1 && root.nodeType !== 9) return;
  if (root.nodeType === 1) element(root);
  const w = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) (n.nodeType === 3 ? textNode : element)(n);
}

export async function startI18n() {
  document.documentElement.lang = LANG === 'zh' ? 'zh-Hans' : LANG;
  if (LANG === 'ko') return;
  const table = (await import(`./i18n/${LANG}.js`)).default;
  build({ ...namesFor(LANG), ...table });
  const desc = document.querySelector('meta[name="description"]');
  if (desc) desc.content = convert(desc.content);
  document.title = convert(document.title);
  translate(document.body);
  new MutationObserver((list) => {
    for (const m of list) {
      if (m.type === 'characterData') textNode(m.target);
      else if (m.type === 'attributes') element(m.target);
      else m.addedNodes.forEach((n) => translate(n));
    }
  }).observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
}
