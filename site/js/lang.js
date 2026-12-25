// 화면 언어: 한국어(ko), 영어(en), 중국어 간체(zh).
// 고른 언어는 이 브라우저에 기억하고, 처음이면 브라우저 언어를 따릅니다.
// Node(테스트·빌드)에서는 늘 한국어입니다.

export const LANGS = [
  ['ko', '한국어'],
  ['en', 'English'],
  ['zh', '中文(简体)']
];
const SUPPORTED = LANGS.map(([c]) => c);
const KEY = 'qs-lang';

export function pickLang(saved, preferred = []) {
  if (SUPPORTED.includes(saved)) return saved;
  for (const l of preferred) {
    const base = String(l ?? '').toLowerCase().split('-')[0];
    if (SUPPORTED.includes(base)) return base;
  }
  return preferred.length ? 'en' : 'ko';
}

function detect() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return 'ko';
  let saved = null;
  try {
    saved = localStorage.getItem(KEY);
  } catch {
    /* 저장소를 못 쓰는 브라우저 */
  }
  const nav = window.navigator ?? {};
  return pickLang(saved, nav.languages?.length ? [...nav.languages] : nav.language ? [nav.language] : []);
}

export const LANG = detect();
export const LOCALE = { ko: 'ko-KR', en: 'en-US', zh: 'zh-CN' }[LANG];

export function setLang(code) {
  if (!SUPPORTED.includes(code) || code === LANG) return;
  try {
    localStorage.setItem(KEY, code);
  } catch {
    /* 기억하지 못해도 이번에는 바꿉니다 */
  }
  const url = new URL(location.href);
  url.searchParams.delete('lang');
  // 주소에 #이 있으면 location.replace는 같은 문서 안의 이동으로 끝나 새로 읽지 않습니다. 그래서 꼭 reload를 부릅니다.
  history.replaceState(null, '', url);
  location.reload();
}
