// 백테스트: 신호 → 비중 → 수익률. 미래 정보를 쓰지 않도록, t일 종가에 정한 비중은 t→t+1 수익률에만 적용합니다.
// 참고: Chincarini & Kim, Quantitative Equity Portfolio Management (백테스트와 거래비용);
//       Siegel, Stocks for the Long Run (이동평균 추세 규칙의 장기 성과 논의).

import { mean, simpleReturns, stdev } from './math.js';
import { maxDrawdown } from './portfolio.js';

/** 단순 이동평균 (앞쪽 n−1개는 null) */
export function sma(xs, n) {
  const out = Array(xs.length).fill(null);
  let sum = 0;
  for (let i = 0; i < xs.length; i++) {
    sum += xs[i];
    if (i >= n) sum -= xs[i - n];
    if (i >= n - 1) out[i] = sum / n;
  }
  return out;
}

/** 이동 표준편차 (표본) */
export function rollingStd(xs, n) {
  const m = sma(xs, n);
  return xs.map((_, i) => {
    if (i < n - 1) return null;
    let s = 0;
    for (let j = i - n + 1; j <= i; j++) s += (xs[j] - m[i]) ** 2;
    return Math.sqrt(s / (n - 1));
  });
}

// ── 전략: 각 날짜의 목표 비중(−1~1) 배열을 돌려줍니다 ──
export const strategies = {
  buyAndHold: (prices) => prices.map(() => 1),
  /** 단기 이동평균이 장기 위면 보유, 아니면 현금 (longShort면 매도) */
  smaCrossover: (prices, { fast = 20, slow = 60, longShort = false } = {}) => {
    const f = sma(prices, fast);
    const s = sma(prices, slow);
    return prices.map((_, i) => (f[i] == null || s[i] == null ? 0 : f[i] > s[i] ? 1 : longShort ? -1 : 0));
  },
  /** 시계열 모멘텀: 지난 lookback 기간 수익률이 양수면 보유 */
  momentum: (prices, { lookback = 120, longShort = false } = {}) =>
    prices.map((p, i) => (i < lookback ? 0 : p > prices[i - lookback] ? 1 : longShort ? -1 : 0)),
  /** 볼린저 밴드 평균회귀: 하단 밖에서 사고 평균 위로 돌아오면 정리 */
  bollingerReversion: (prices, { window = 20, k = 2, longShort = false } = {}) => {
    const m = sma(prices, window);
    const sd = rollingStd(prices, window);
    const out = [];
    let pos = 0;
    for (let i = 0; i < prices.length; i++) {
      if (m[i] == null) {
        out.push(0);
        continue;
      }
      const z = (prices[i] - m[i]) / (sd[i] || Infinity);
      if (pos === 0 && z < -k) pos = 1;
      else if (pos === 0 && longShort && z > k) pos = -1;
      else if ((pos === 1 && z >= 0) || (pos === -1 && z <= 0)) pos = 0;
      out.push(pos);
    }
    return out;
  },
  /** 변동성 목표: 최근 변동성으로 비중을 조절 (최대 maxLeverage) */
  volTarget: (prices, { window = 20, target = 0.15, periodsPerYear = 252, maxLeverage = 1 } = {}) => {
    const r = [0, ...simpleReturns(prices)];
    const sd = rollingStd(r, window);
    return sd.map((s) => (s == null || s === 0 ? 0 : Math.min(maxLeverage, target / (s * Math.sqrt(periodsPerYear)))));
  }
};

/** 수익률 배열의 성과 요약 */
export function performanceSummary(returns, { periodsPerYear = 252, rfPerYear = 0 } = {}) {
  const n = returns.length;
  const equity = [1];
  for (const r of returns) equity.push(equity[equity.length - 1] * (1 + r));
  const years = n / periodsPerYear;
  const total = equity[n] - 1;
  const cagr = years > 0 && equity[n] > 0 ? equity[n] ** (1 / years) - 1 : NaN;
  const vol = stdev(returns) * Math.sqrt(periodsPerYear);
  const rfp = rfPerYear / periodsPerYear;
  const excess = returns.map((r) => r - rfp);
  const sharpe = (mean(excess) / stdev(returns)) * Math.sqrt(periodsPerYear);
  const downside = Math.sqrt(returns.reduce((a, r) => a + Math.min(0, r - rfp) ** 2, 0) / n);
  const dd = maxDrawdown(equity);
  return {
    totalReturn: total,
    cagr,
    vol,
    sharpe,
    sortino: downside > 0 ? (mean(excess) / downside) * Math.sqrt(periodsPerYear) : Infinity,
    maxDrawdown: dd.maxDrawdown,
    calmar: dd.maxDrawdown < 0 ? cagr / -dd.maxDrawdown : Infinity,
    hitRate: returns.filter((r) => r > 0).length / returns.filter((r) => r !== 0).length || 0,
    equity
  };
}

/**
 * 비중 배열로 백테스트합니다.
 * @param {number[]} prices 종가
 * @param {number[]} weights 각 날짜 종가 시점의 목표 비중 (prices와 같은 길이)
 * @param {{cost?: number, periodsPerYear?: number, rfPerYear?: number}} opts cost는 거래한 비중 1.0당 비용(예: 0.001 = 0.1%)
 */
export function backtest(prices, weights, { cost = 0, periodsPerYear = 252, rfPerYear = 0 } = {}) {
  if (prices.length !== weights.length) throw new RangeError('가격과 비중의 길이가 같아야 합니다');
  const rets = simpleReturns(prices);
  const cash = rfPerYear / periodsPerYear;
  const out = [];
  let prev = 0;
  let turnover = 0;
  let trades = 0;
  for (let t = 0; t < rets.length; t++) {
    const w = weights[t];
    const traded = Math.abs(w - prev);
    if (traded > 1e-12) trades += 1;
    turnover += traded;
    out.push(w * rets[t] + (1 - w) * cash - traded * cost);
    prev = w;
  }
  const summary = performanceSummary(out, { periodsPerYear, rfPerYear });
  return {
    ...summary,
    returns: out,
    trades,
    turnoverPerYear: (turnover / rets.length) * periodsPerYear,
    exposure: mean(weights.slice(0, -1).map(Math.abs))
  };
}

/**
 * 전진 분석(walk-forward): 앞 구간에서 후보 매개변수 중 샤프가 가장 높은 것을 골라 다음 구간에 적용합니다.
 * 과최적화를 줄이려는 검증 방법입니다.
 */
export function walkForward(prices, strategy, candidates, { train = 250, test = 60, cost = 0, periodsPerYear = 252 } = {}) {
  const chosen = [];
  const oosReturns = [];
  for (let start = 0; start + train + test <= prices.length; start += test) {
    const trainPx = prices.slice(start, start + train + 1);
    let best = null;
    for (const params of candidates) {
      const r = backtest(trainPx, strategy(trainPx, params), { cost, periodsPerYear });
      if (!best || r.sharpe > best.sharpe) best = { params, sharpe: r.sharpe };
    }
    // 시험 구간 신호는 앞 자료까지 써서 만들고, 시험 구간 수익률만 잘라 씁니다.
    const upto = prices.slice(0, start + train + test + 1);
    const w = strategy(upto, best.params);
    const seg = backtest(upto, w, { cost, periodsPerYear }).returns.slice(start + train, start + train + test);
    oosReturns.push(...seg);
    chosen.push({ from: start + train, params: best.params, trainSharpe: best.sharpe });
  }
  return { chosen, returns: oosReturns, summary: oosReturns.length ? performanceSummary(oosReturns, { periodsPerYear }) : null };
}
