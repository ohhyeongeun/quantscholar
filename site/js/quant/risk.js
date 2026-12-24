// 위험 측정: 역사적·모수적 VaR, 기대손실(CVaR). 손실은 양수로 돌려줍니다.
// 참고: Hull, Options, Futures, and Other Derivatives (VaR 장); Bodie·Kane·Marcus, Investments.

import { gaussianSampler, mean, normInv, normPdf, seededRandom, stdev } from './math.js';
import { matVec, quadForm } from './linalg.js';
import { excessKurtosis, skewness } from './stats.js';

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

/**
 * 코니시–피셔 VaR: 왜도·첨도로 정규 분위수를 고친 값. 꼬리가 두꺼운 수익률에서 정규 VaR보다 현실적입니다.
 */
export function cornishFisherVaR(returns, confidence = 0.95) {
  const z = normInv(1 - confidence);
  const s = skewness(returns);
  const k = excessKurtosis(returns);
  const zcf = z + ((z * z - 1) * s) / 6 + ((z ** 3 - 3 * z) * k) / 24 - ((2 * z ** 3 - 5 * z) * s * s) / 36;
  return -(mean(returns) + stdev(returns) * zcf);
}

/** 몬테카를로 VaR·CVaR: 정규 수익률을 뽑아 손실 분포를 만듭니다 (씨앗 고정). */
export function monteCarloVaR({ mu, sigma, confidence = 0.95, horizon = 1, paths = 100000, seed = 7 }) {
  const z = gaussianSampler(seededRandom(seed));
  const losses = Array.from({ length: paths }, () => -(Math.exp((mu - 0.5 * sigma * sigma) * horizon + sigma * Math.sqrt(horizon) * z()) - 1));
  losses.sort((a, b) => b - a);
  const k = Math.max(1, Math.floor((1 - confidence) * paths));
  return { var: losses[k - 1], cvar: mean(losses.slice(0, k)) };
}

/** 정규 가정 성분 VaR: 각 자산이 포트폴리오 VaR에 보태는 몫 (합 = 포트폴리오 VaR, 평균 0 가정) */
export function componentVaR(weights, cov, confidence = 0.95) {
  const z = -normInv(1 - confidence);
  const vol = Math.sqrt(quadForm(cov, weights));
  const marginal = matVec(cov, weights).map((v) => (z * v) / vol);
  return { total: z * vol, marginal, component: weights.map((w, i) => w * marginal[i]) };
}

/** 시나리오 충격: 자산별 충격(수익률)과 비중으로 포트폴리오 손익률 */
export function stressTest(weights, scenarios) {
  return Object.fromEntries(Object.entries(scenarios).map(([name, shocks]) => [name, weights.reduce((a, w, i) => a + w * shocks[i], 0)]));
}
