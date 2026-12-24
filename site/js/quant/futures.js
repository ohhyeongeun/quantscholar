// 선물·선도: 보유비용 모형, 최소분산 헤지비율, 헤지 계약 수, Black-76, 이자율 평형.
// 참고: Hull, Options, Futures, and Other Derivatives 와 Fundamentals of Futures and Options Markets
//       (선도가격 결정, 헤지 전략, 선물옵션); 이필상 외, 《파생상품의 이해》.

import { covariance, normCdf, variance } from './math.js';

/** 보유비용 선도가격: F = S·e^{(r − q + u)T} (u: 보관비용률, q: 배당·편의수익률) */
export function forwardPrice({ S, r, T, q = 0, storage = 0 }) {
  return S * Math.exp((r - q + storage) * T);
}

/** 이자율 평형 환율 선도: F = S·e^{(r_d − r_f)T} */
export function fxForward({ spot, rDomestic, rForeign, T }) {
  return spot * Math.exp((rDomestic - rForeign) * T);
}

/** 최소분산 헤지비율 h* = Cov(ΔS, ΔF)/Var(ΔF), 헤지 효과 = ρ² */
export function minVarianceHedgeRatio(spotChanges, futuresChanges) {
  const c = covariance(spotChanges, futuresChanges);
  const vf = variance(futuresChanges);
  const vs = variance(spotChanges);
  return { ratio: c / vf, effectiveness: (c * c) / (vf * vs) };
}

/** 헤지할 계약 수 N* = h*·(현물 노출) / (선물가격 × 승수) */
export function contractsToHedge({ ratio, exposure, futuresPrice, multiplier = 1 }) {
  return (ratio * exposure) / (futuresPrice * multiplier);
}

/** 베타 조정 주가지수선물 헤지: N = (β* − β)·포트폴리오가치 / (선물가격 × 승수) */
export function betaHedgeContracts({ portfolioValue, beta, targetBeta = 0, futuresPrice, multiplier }) {
  return ((targetBeta - beta) * portfolioValue) / (futuresPrice * multiplier);
}

/** Black-76 선물옵션 */
export function black76({ F, K, T, r, sigma, type = 'call' }) {
  const df = Math.exp(-r * T);
  if (sigma <= 0 || T <= 0) return df * Math.max(type === 'call' ? F - K : K - F, 0);
  const d1 = (Math.log(F / K) + 0.5 * sigma * sigma * T) / (sigma * Math.sqrt(T));
  const d2 = d1 - sigma * Math.sqrt(T);
  return type === 'call' ? df * (F * normCdf(d1) - K * normCdf(d2)) : df * (K * normCdf(-d2) - F * normCdf(-d1));
}
