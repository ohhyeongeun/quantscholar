// 팩터 분석: 단면 표준화, 분위 포트폴리오, 정보계수(IC), 팩터 회귀.
// 참고: Chincarini & Kim, Quantitative Equity Portfolio Management (팩터 모형, IC, 분위 분석);
//       Bodie·Kane·Marcus, Investments (다요인 모형과 APT).

import { mean, stdev } from './math.js';
import { ols, spearman } from './stats.js';

/** 극단값을 하위 p, 상위 1−p 분위수로 자릅니다 */
export function winsorize(xs, p = 0.01) {
  const s = [...xs].sort((a, b) => a - b);
  const lo = s[Math.floor(p * (s.length - 1))];
  const hi = s[Math.ceil((1 - p) * (s.length - 1))];
  return xs.map((x) => Math.min(hi, Math.max(lo, x)));
}

/** 단면 z점수 (윈저화 뒤) */
export function standardize(xs, p = 0.01) {
  const w = winsorize(xs, p);
  const m = mean(w);
  const s = stdev(w);
  return w.map((x) => (s > 0 ? (x - m) / s : 0));
}

/**
 * 한 시점의 분위 포트폴리오: 점수로 q개 묶음을 만들고 각 묶음의 평균 다음 기간 수익률.
 * @returns {{quantiles: number[], longShort: number}} quantiles[0] = 점수 가장 낮은 묶음
 */
export function quantileReturns(scores, forwardReturns, q = 5) {
  const idx = scores.map((s, i) => [s, i]).filter(([s, i]) => Number.isFinite(s) && Number.isFinite(forwardReturns[i])).sort((a, b) => a[0] - b[0]);
  const buckets = Array.from({ length: q }, () => []);
  idx.forEach(([, i], rank) => buckets[Math.min(q - 1, Math.floor((rank * q) / idx.length))].push(forwardReturns[i]));
  const quantiles = buckets.map((b) => (b.length ? mean(b) : NaN));
  return { quantiles, longShort: quantiles[q - 1] - quantiles[0] };
}

/**
 * 여러 시점의 팩터 성과.
 * @param {number[][]} scoresByPeriod 시점 × 종목 점수
 * @param {number[][]} forwardByPeriod 시점 × 종목 다음 기간 수익률
 */
export function factorReport(scoresByPeriod, forwardByPeriod, { q = 5 } = {}) {
  const ics = scoresByPeriod.map((s, t) => spearman(s, forwardByPeriod[t]));
  const qr = scoresByPeriod.map((s, t) => quantileReturns(s, forwardByPeriod[t], q));
  const ls = qr.map((r) => r.longShort);
  const icMean = mean(ics);
  const icStd = stdev(ics);
  return {
    ic: ics,
    icMean,
    icIR: icStd > 0 ? icMean / icStd : NaN,
    icT: icStd > 0 ? (icMean / icStd) * Math.sqrt(ics.length) : NaN,
    hitRate: ics.filter((v) => v > 0).length / ics.length,
    quantileMeans: Array.from({ length: q }, (_, i) => mean(qr.map((r) => r.quantiles[i]).filter(Number.isFinite))),
    longShortMean: mean(ls),
    longShortT: (mean(ls) / stdev(ls)) * Math.sqrt(ls.length)
  };
}

/**
 * 시계열 팩터 회귀: 자산 초과수익률 = α + Σ β_k·팩터_k. (예: 시장·규모·가치 3요인)
 * @param {number[]} excessReturns
 * @param {Record<string, number[]>} factors 이름 → 팩터 수익률
 */
export function factorRegression(excessReturns, factors, opts = {}) {
  const names = Object.keys(factors);
  const X = excessReturns.map((_, t) => names.map((n) => factors[n][t]));
  const fit = ols(excessReturns, X, opts);
  return {
    alpha: fit.beta[0],
    alphaT: fit.t[0],
    betas: Object.fromEntries(names.map((n, i) => [n, fit.beta[i + 1]])),
    tStats: Object.fromEntries(names.map((n, i) => [n, fit.t[i + 1]])),
    r2: fit.r2,
    adjR2: fit.adjR2
  };
}
