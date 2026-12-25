// 위험 화면용 자료: 지수 날짜에 맞춰 종목 종가를 줄 세웁니다.
// 빈 날은 앞날 종가로 채우고, 기록이 너무 짧은 종목은 뺍니다.

/**
 * index: [{date, close}] (지수, 오래된 것 → 최근)
 * stocks: [{code, name, rows: [{date, close}]}]
 * 돌려주는 값: { dates, index: [..], stocks: [{c, n, p: [..]}] }
 */
export function alignCloses(index, stocks, { minCoverage = 0.9 } = {}) {
  const dates = index.map((r) => r.date);
  const out = [];
  for (const s of stocks) {
    const map = new Map(s.rows.map((r) => [r.date, r.close]));
    let have = 0;
    let lastVal = null;
    const p = dates.map((d) => {
      if (map.has(d)) {
        have++;
        lastVal = map.get(d);
      }
      return lastVal;
    });
    if (have / dates.length < minCoverage) continue;
    // 앞쪽 빈칸은 첫 값으로 채웁니다(수익률 0).
    const first = p.find((v) => v != null);
    out.push({ c: s.code, n: s.name, p: p.map((v) => v ?? first) });
  }
  return { dates, index: index.map((r) => r.close), stocks: out };
}
