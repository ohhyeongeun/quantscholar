// 기업 가치평가: 배당할인(고든·2단계), FCFF DCF, FCFE, 잔여이익모형, WACC.
// 참고: Bodie·Kane·Marcus, Investments (주식 가치평가 장); 이필상 외, 주식의 이해;
//       김대환, 기본 투자론. 공식은 표준 형태로 독립 구현했습니다.

/** 자기자본비용과 타인자본비용의 가중평균 (세후) */
export function wacc({ equity, debt, costOfEquity, costOfDebt, taxRate }) {
  const v = equity + debt;
  if (!(v > 0)) throw new RangeError('자기자본과 부채의 합은 0보다 커야 합니다');
  return (equity / v) * costOfEquity + (debt / v) * costOfDebt * (1 - taxRate);
}

/** 고든 성장모형: P0 = D1 / (k − g) */
export function gordonGrowth({ d1, k, g }) {
  if (!(k > g)) throw new RangeError('요구수익률 k는 성장률 g보다 커야 합니다');
  return d1 / (k - g);
}

/**
 * 2단계 배당할인: 처음 n년은 g1로 성장, 이후 g2로 영구 성장.
 * d0는 방금 지급된 배당.
 */
export function twoStageDdm({ d0, k, g1, n, g2 }) {
  if (!(k > g2)) throw new RangeError('요구수익률 k는 장기 성장률 g2보다 커야 합니다');
  let pv = 0;
  let d = d0;
  for (let t = 1; t <= n; t++) {
    d *= 1 + g1;
    pv += d / (1 + k) ** t;
  }
  const terminal = (d * (1 + g2)) / (k - g2);
  return { value: pv + terminal / (1 + k) ** n, pvDividends: pv, pvTerminal: terminal / (1 + k) ** n };
}

/**
 * 현금흐름 할인(DCF). cashflows는 1년 뒤부터의 예상 현금흐름,
 * 마지막 해 이후는 terminalGrowth로 영구 성장(고든 방식 잔존가치).
 * FCFF + WACC면 기업가치, FCFE + 자기자본비용이면 주주가치입니다.
 */
export function dcf({ cashflows, discountRate, terminalGrowth }) {
  if (!(discountRate > terminalGrowth)) throw new RangeError('할인율은 영구 성장률보다 커야 합니다');
  let pv = 0;
  cashflows.forEach((cf, i) => {
    pv += cf / (1 + discountRate) ** (i + 1);
  });
  const n = cashflows.length;
  const terminal = (cashflows[n - 1] * (1 + terminalGrowth)) / (discountRate - terminalGrowth);
  const pvTerminal = terminal / (1 + discountRate) ** n;
  return { value: pv + pvTerminal, pvForecast: pv, pvTerminal, terminalShare: pvTerminal / (pv + pvTerminal) };
}

/** 기업가치 → 주당 가치: (EV − 순부채) / 주식 수 */
export function equityPerShare({ enterpriseValue, netDebt, shares }) {
  return (enterpriseValue - netDebt) / shares;
}

/**
 * 잔여이익모형: V0 = B0 + Σ (ROE_t − k)·B_{t−1} / (1+k)^t (+ 마지막 해 잔여이익의 영구 성장 가치)
 * roe는 해마다의 예상 ROE, payout은 배당성향 (장부가치는 깨끗한 잉여 관계로 늘어남)
 */
export function residualIncome({ bookValue, roe, k, payout = 0, terminalGrowth = null }) {
  let b = bookValue;
  let pv = 0;
  let lastRi = 0;
  roe.forEach((r, i) => {
    const ri = (r - k) * b;
    pv += ri / (1 + k) ** (i + 1);
    const earnings = r * b;
    b += earnings * (1 - payout);
    lastRi = ri;
  });
  let pvTerminal = 0;
  if (terminalGrowth != null) {
    if (!(k > terminalGrowth)) throw new RangeError('k는 영구 성장률보다 커야 합니다');
    pvTerminal = (lastRi * (1 + terminalGrowth)) / (k - terminalGrowth) / (1 + k) ** roe.length;
  }
  return { value: bookValue + pv + pvTerminal, pvResidualIncome: pv, pvTerminal };
}

/** 지속 가능 성장률: g = ROE × 유보율 */
export const sustainableGrowth = (roe, payout) => roe * (1 - payout);
