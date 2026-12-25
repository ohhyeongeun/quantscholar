// 종목 고르기 규칙. 화면(screener-view.js)과 API(src/api)가 같이 씁니다.
// 종목 한 줄: { c 코드, n 이름, m 시장, p 종가, r 등락률%, v 거래량, t 거래대금(원), k 시가총액(원) }
export const FIELDS = { p: '종가', r: '등락률', v: '거래량', t: '거래대금', k: '시가총액', turn: '회전율' };
export const MARKETS = ['KOSPI', 'KOSDAQ', 'KONEX'];

/** 하루 회전율(%) = 거래대금 ÷ 시가총액 */
export const turnoverRate = (s) => (s.k > 0 && Number.isFinite(s.t) ? (s.t / s.k) * 100 : null);

const inRange = (v, min, max) => {
  if (min == null && max == null) return true;
  return Number.isFinite(v) && (min == null || v >= min) && (max == null || v <= max);
};

/** rules: { market, q, sort, desc, p: [min,max], r: […], v, t, k, turn } */
export function screen(stocks, rules = {}) {
  const words = String(rules.q ?? '').toLowerCase().split(/\s+/).filter(Boolean);
  const rows = [];
  for (const s of stocks) {
    if (s.m === 'US') continue;
    if (rules.market && s.m !== rules.market) continue;
    const row = { ...s, turn: turnoverRate(s) };
    if (words.length) {
      const hay = `${s.n} ${s.c} ${s.e ?? ''}`.toLowerCase();
      if (!words.every((w) => hay.includes(w))) continue;
    }
    if (Object.keys(FIELDS).every((f) => inRange(row[f], ...(rules[f] ?? [])))) rows.push(row);
  }
  const key = rules.sort in FIELDS ? rules.sort : 'k';
  const sign = rules.desc === false ? 1 : -1;
  return rows.sort((a, b) => {
    if (a[key] == null) return b[key] == null ? 0 : 1;
    if (b[key] == null) return -1;
    return (a[key] - b[key]) * sign;
  });
}

// 바로 쓰는 조건. 추천이 아니라 자주 보는 거르기 예시입니다.
export const PRESETS = [
  { id: 'large', label: '대형주 (10조 원 이상)', rules: { k: [1e13, null], sort: 'k' } },
  { id: 'active', label: '거래 많은 상승 종목', rules: { r: [3, null], t: [1e10, null], sort: 't' } },
  { id: 'drop', label: '큰 폭 하락한 대형주', rules: { r: [null, -3], k: [1e12, null], sort: 'r', desc: false } },
  { id: 'turn', label: '회전율 높은 종목', rules: { turn: [10, null], k: [1e11, null], sort: 'turn' } }
];

/** CSV. 수식으로 읽히는 첫 글자(=+-@)는 앞에 작은따옴표를 붙여 막습니다. 숫자는 그대로 둡니다. */
export function toCsv(header, rows) {
  const cell = (v) => {
    if (v == null) return '';
    if (typeof v === 'number') return String(v);
    const s = /^[=+\-@\t\r]/.test(v) ? `'${v}` : String(v);
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [header, ...rows].map((r) => r.map(cell).join(',')).join('\r\n');
}
