// 위험 측정: 역사적·모수적 VaR, 기대손실(CVaR). 손실은 양수로 돌려줍니다.
// 참고: Hull, Options, Futures, and Other Derivatives (VaR 장); Bodie·Kane·Marcus, Investments.

import { mean, normInv, normPdf, stdev } from './math.js';

/** 역사적 VaR: 수익률 분포의 (1−신뢰수준) 분위수의 부호를 바꾼 값 */
export function historicalVaR(returns, confidence = 0.95) {
  const sorted = [...returns].sort((a, b) => a - b);
  const idx = Math.floor((1 - confidence) * sorted.length);
  return -sorted[Math.min(idx, sorted.length - 1)];
}

/** 역사적 CVaR(기대손실): VaR보다 나쁜 꼬리의 평균 손실 */
export function historicalCVaR(returns, confidence = 0.95) {
  const sorted = [...returns].sort((a, b) => a - b);
  const k = Math.max(1, Math.floor((1 - confidence) * sorted.length));
  return -mean(sorted.slice(0, k));
}

/** 정규분포 가정 VaR: −(μ + σ·z_{1−c}) */
export function parametricVaR(returns, confidence = 0.95) {
  return -(mean(returns) + stdev(returns) * normInv(1 - confidence));
}

/** 정규분포 가정 CVaR: −μ + σ·φ(z)/(1−c) */
export function parametricCVaR(returns, confidence = 0.95) {
  const z = normInv(1 - confidence);
  return -mean(returns) + (stdev(returns) * normPdf(z)) / (1 - confidence);
}
