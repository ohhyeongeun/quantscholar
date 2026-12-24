// 포트폴리오 이론: 마코위츠 평균–분산, 최소분산·접점 포트폴리오, 효율적 투자선, CAPM, 성과지표.
// 참고: Bodie·Kane·Marcus, Investments (최적 위험 포트폴리오·CAPM·성과평가 장);
//       Chincarini & Kim, Quantitative Equity Portfolio Management (위험 모형 장).
// 이 모듈의 최적화는 공매도를 허용하는 닫힌 해(라그랑주 승수)입니다.

import { inverse, matVec, quadForm } from './linalg.js';
import { covariance, mean, stdev, variance } from './math.js';

const ones = (n) => Array(n).fill(1);
const sum = (xs) => xs.reduce((a, b) => a + b, 0);

export function portfolioStats(weights, mu, cov) {
  const ret = sum(weights.map((w, i) => w * mu[i]));
  const vol = Math.sqrt(quadForm(cov, weights));
  return { ret, vol };
}

/** 전역 최소분산 포트폴리오: w = Σ⁻¹1 / (1ᵀΣ⁻¹1) */
export function minVariance(cov) {
  const inv = inverse(cov);
  const raw = matVec(inv, ones(cov.length));
  const s = sum(raw);
  return raw.map((v) => v / s);
}

/** 접점(최대 샤프) 포트폴리오: w ∝ Σ⁻¹(μ − r_f) */
export function tangency(mu, cov, rf = 0) {
  const inv = inverse(cov);
  const raw = matVec(inv, mu.map((m) => m - rf));
  const s = sum(raw);
  if (Math.abs(s) < 1e-14) throw new RangeError('초과수익률 합이 0이라 접점 포트폴리오가 정해지지 않습니다');
  return raw.map((v) => v / s);
}

/**
 * 목표 기대수익률을 가장 작은 분산으로 얻는 비중 (두 기금 정리).
 * A = 1ᵀΣ⁻¹1, B = 1ᵀΣ⁻¹μ, C = μᵀΣ⁻¹μ, D = AC − B²
 */
export function frontierWeights(mu, cov, target) {
  const inv = inverse(cov);
  const a1 = matVec(inv, ones(mu.length));
  const am = matVec(inv, mu);
  const A = sum(a1);
  const B = sum(am);
  const C = sum(mu.map((m, i) => m * am[i]));
  const D = A * C - B * B;
  if (Math.abs(D) < 1e-14) throw new RangeError('기대수익률이 모두 같아 효율적 투자선이 한 점입니다');
  const lambda = (C - B * target) / D;
  const gamma = (A * target - B) / D;
  return a1.map((v, i) => lambda * v + gamma * am[i]);
}

/** 효율적 투자선 위의 점들 (최소분산 수익률부터 maxRet까지) */
export function efficientFrontier(mu, cov, { points = 30, maxRet } = {}) {
  const gmv = portfolioStats(minVariance(cov), mu, cov);
  const top = maxRet ?? Math.max(...mu) * 1.2;
  const out = [];
  for (let i = 0; i < points; i++) {
    const target = gmv.ret + ((top - gmv.ret) * i) / (points - 1);
    const w = frontierWeights(mu, cov, target);
    out.push({ ...portfolioStats(w, mu, cov), weights: w });
  }
  return out;
}

/** CAPM 기대수익률: r_f + β(E[r_m] − r_f) */
export function capmExpectedReturn({ rf, beta, marketReturn }) {
  return rf + beta * (marketReturn - rf);
}

/**
 * 증권특성선 회귀 (초과수익률 기준 단순 OLS): r_i − r_f = α + β(r_m − r_f) + ε
 * 돌려주는 값: alpha, beta, rSquared, alpha의 t값, 잔차 표준편차
 */
export function regressCapm(assetReturns, marketReturns, rf = 0) {
  const y = assetReturns.map((r) => r - rf);
  const x = marketReturns.map((r) => r - rf);
  const n = y.length;
  if (n !== x.length || n < 3) throw new RangeError('같은 길이의 수익률이 3개 이상 필요합니다');
  const beta = covariance(x, y) / variance(x);
  const alpha = mean(y) - beta * mean(x);
  const resid = y.map((v, i) => v - alpha - beta * x[i]);
  const sse = sum(resid.map((e) => e * e));
  const sst = sum(y.map((v) => (v - mean(y)) ** 2));
  const s2 = sse / (n - 2);
  const mx = mean(x);
  const sxx = sum(x.map((v) => (v - mx) ** 2));
  const seAlpha = Math.sqrt(s2 * (1 / n + (mx * mx) / sxx));
  return { alpha, beta, rSquared: 1 - sse / sst, tAlpha: alpha / seAlpha, residualStd: Math.sqrt(s2) };
}

// ── 성과지표 (기간 수익률 배열, periodsPerYear로 연율화) ───────────

export function sharpeRatio(returns, rfPerPeriod = 0, periodsPerYear = 252) {
  const ex = returns.map((r) => r - rfPerPeriod);
  return (mean(ex) / stdev(ex)) * Math.sqrt(periodsPerYear);
}

export function sortinoRatio(returns, targetPerPeriod = 0, periodsPerYear = 252) {
  const ex = returns.map((r) => r - targetPerPeriod);
  const downside = Math.sqrt(mean(ex.map((r) => Math.min(r, 0) ** 2)));
  return (mean(ex) / downside) * Math.sqrt(periodsPerYear);
}

/** 트레이너 지수: (평균 초과수익률) / β, 연율화 */
export function treynorRatio(returns, marketReturns, rfPerPeriod = 0, periodsPerYear = 252) {
  const { beta } = regressCapm(returns, marketReturns, rfPerPeriod);
  return (mean(returns.map((r) => r - rfPerPeriod)) * periodsPerYear) / beta;
}

/** 정보비율: 벤치마크 대비 초과수익의 평균 / 추적오차, 연율화 */
export function informationRatio(returns, benchmark, periodsPerYear = 252) {
  const active = returns.map((r, i) => r - benchmark[i]);
  return (mean(active) / stdev(active)) * Math.sqrt(periodsPerYear);
}

/** 최대 낙폭과 그 구간 (가치 곡선 기준). 낙폭은 음수로 돌려줍니다 */
export function maxDrawdown(values) {
  let peak = values[0];
  let peakIdx = 0;
  let worst = 0;
  let from = 0;
  let to = 0;
  values.forEach((v, i) => {
    if (v > peak) {
      peak = v;
      peakIdx = i;
    }
    const dd = v / peak - 1;
    if (dd < worst) {
      worst = dd;
      from = peakIdx;
      to = i;
    }
  });
  return { maxDrawdown: worst, peakIndex: from, troughIndex: to };
}

/** 수익률 → 1에서 시작하는 가치 곡선 */
export function wealthIndex(returns, start = 1) {
  const out = [start];
  for (const r of returns) out.push(out[out.length - 1] * (1 + r));
  return out;
}
