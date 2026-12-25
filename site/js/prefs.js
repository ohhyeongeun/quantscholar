// 화면 설정: 밝기(시스템·밝게·어둡게)와 등락 색(한국식·미국식). 이 브라우저에만 저장합니다.
const root = () => document.documentElement;
const store = (key, value, def) => {
  try {
    if (value === def) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    /* 기억하지 못해도 이번에는 바꿉니다 */
  }
};

export function setupPrefs(el) {
  if (!el) return;
  const theme = el.querySelector('#pref-theme');
  const updown = el.querySelector('#pref-updown');
  theme.value = root().dataset.theme ?? 'system';
  updown.value = root().dataset.updown ?? 'kr';
  theme.addEventListener('change', () => {
    if (theme.value === 'system') delete root().dataset.theme;
    else root().dataset.theme = theme.value;
    store('qs-theme', theme.value, 'system');
  });
  updown.addEventListener('change', () => {
    if (updown.value === 'kr') delete root().dataset.updown;
    else root().dataset.updown = updown.value;
    store('qs-updown', updown.value, 'kr');
  });
  document.addEventListener('click', (e) => {
    if (el.open && !el.contains(e.target)) el.open = false;
  });
  el.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !el.open) return;
    el.open = false;
    el.querySelector('summary').focus();
  });
}
