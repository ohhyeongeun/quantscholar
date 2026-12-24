// 시가총액 상위 종목의 종가를 날짜별로 쌓아 둡니다 (신고가 비율 계산용).
// 모양: { days: { 'YYYYMMDD': { '005930': 71000, ... } } }

export function addSnapshot(history, date, stocks, { keepDays = 40 } = {}) {
  const days = { ...(history?.days ?? {}) };
  days[date] = Object.fromEntries(stocks.map((s) => [s.code, s.close]));
  const keys = Object.keys(days).sort();
  for (const k of keys.slice(0, Math.max(0, keys.length - keepDays))) delete days[k];
  return { days };
}

// 종목별 종가 배열 (오래된 것 → 최근)
export function closesByCode(history, codes) {
  const dates = Object.keys(history?.days ?? {}).sort();
  return codes.map((code) => dates.map((d) => history.days[d][code]).filter((v) => typeof v === 'number'));
}
