// 자산배분: 역변동성, 위험균형(위험 기여 균등), 공매도 없는 최소분산, 블랙–리터만, 켈리.
// 참고: Bodie·Kane·Marcus, Investments (최적 위험 포트폴리오, 블랙–리터만 모형);
//       Chincarini & Kim, Quantitative Equity Portfolio Management (포트폴리오 구성과 위험 예산).

import { inverse, matVec, quadForm } from './linalg.js';

const sum = (xs) => xs.reduce((a, b) => a + b, 0);

/** 역변동성 비중 */
export function inverseVolatility(vols) {
  const inv = vols.map((v) => 1 / v);
  const s = sum(inv);
  return inv.map((v) => v / s);
}

/** 위험 기여도: RC_i = w_i·(Σw)_i / σ_p. 합은 σ_p. */
export function riskContributions(weights, cov) {
  const sw = matVec(cov, weights);
  const vol = Math.sqrt(quadForm(cov, weights));
  return weights.map((w, i) => (w * sw[i]) / vol);
}

/**
 * 위험균형(ERC): 모든 자산의 위험 기여도를 같게 (공매도 없음).
 * 순환 좌표 갱신으로 w_i·(Σw)_i = 상수 꼴의 해를 찾습니다.
 */
export function riskParity(cov, { budget = null, maxIter = 10000, tol = 1e-12 } = {}) {
  const n = cov.length;
  const b = budget ?? Array(n).fill(1 / n);
  let w = inverseVolatility(cov.map((row, i) => Math.sqrt(row[i])));
  for (let iter = 0; iter < maxIter; iter++) {
    const old = [...w];
    for (let i = 0; i < n; i++) {
      // w_i²·Σ_ii + w_i·c_i − b_i·σ² = 0 꼴 (σ²는 현재값)
      const c = sum(cov[i].map((v, j) => (j === i ? 0 : v * w[j])));
      const s2 = quadForm(cov, w);
      const a = cov[i][i];
      w[i] = (-c + Math.sqrt(c * c + 4 * a * b[i] * s2)) / (2 * a);
    }
    const s = sum(w);
    w = w.map((v) => v / s);
    if (Math.max(...w.map((v, i) => Math.abs(v - old[i]))) < tol) break;
  }
  return w;
}

/** 확률단체(합 1, 모두 0 이상)로의 사영 */
export function projectToSimplex(v) {
  const u = [...v].sort((a, b) => b - a);
  let css = 0;
  let theta = 0;
  for (let i = 0; i < u.length; i++) {
    css += u[i];
    const t = (css - 1) / (i + 1);
    if (u[i] - t > 0) theta = t;
  }
  return v.map((x) => Math.max(0, x - theta));
}

/** 공매도 없는 최소분산 (사영 경사하강) */
export function minVarianceLongOnly(cov, { maxIter = 20000, tol = 1e-14 } = {}) {
  const n = cov.length;
  const maxEig = Math.max(...cov.map((row) => sum(row.map(Math.abs)))); // 게르슈고린 상한
  const step = 1 / (2 * maxEig);
  let w = Array(n).fill(1 / n);
  for (let iter = 0; iter < maxIter; iter++) {
    const g = matVec(cov, w).map((v) => 2 * v);
    const next = projectToSimplex(w.map((v, i) => v - step * g[i]));
    const diff = Math.max(...next.map((v, i) => Math.abs(v - w[i])));
    w = next;
    if (diff < tol) break;
  }
  return w;
}

/**
 * 블랙–리터만.
 * 균형 기대초과수익 π = δ·Σ·w_mkt 에 투자자 견해 P·μ = Q (불확실성 Ω)를 더한 사후 기대수익률.
 * @param {{cov: number[][], marketWeights: number[], delta?: number, tau?: number, P: number[][], Q: number[], omega?: number[][]}} p
 *        omega를 주지 않으면 Ω = diag(τ·P Σ Pᵀ) (흔히 쓰는 기본값)
 */
export function blackLitterman({ cov, marketWeights, delta = 2.5, tau = 0.05, P, Q, omega = null }) {
  const n = cov.length;
  const k = P.length;
  const pi = matVec(cov, marketWeights).map((v) => v * delta);
  const tS = cov.map((row) => row.map((v) => v * tau));
  const PtSPt = P.map((pr) => P.map((pc) => sum(pr.map((a, i) => a * sum(pc.map((b, j) => tS[i][j] * b))))));
  const Om = omega ?? PtSPt.map((row, i) => row.map((v, j) => (i === j ? v : 0)));
  const tSinv = inverse(tS);
  const Oinv = inverse(Om);
  // 사후 정밀도 M = (τΣ)⁻¹ + Pᵀ Ω⁻¹ P
  const M = Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (_, j) => tSinv[i][j] + sum(Array.from({ length: k }, (_, a) => sum(Array.from({ length: k }, (_, b) => P[a][i] * Oinv[a][b] * P[b][j])))))
  );
  const rhs = Array.from({ length: n }, (_, i) => sum(tSinv[i].map((v, j) => v * pi[j])) + sum(Array.from({ length: k }, (_, a) => sum(Array.from({ length: k }, (_, b) => P[a][i] * Oinv[a][b] * Q[b])))));
  const Minv = inverse(M);
  const posterior = matVec(Minv, rhs);
  const postCov = cov.map((row, i) => row.map((v, j) => v + Minv[i][j]));
  // 비중은 Idzorek(2004)처럼 원래 공분산으로 역최적화합니다: 견해가 균형과 같으면 시장 비중이 그대로 나옵니다.
  const weights = matVec(inverse(cov), posterior).map((v) => v / delta);
  return { equilibrium: pi, posterior, posteriorCov: postCov, weights };
}

/** 켈리 비중 (연속시간 근사): f* = (μ − r)/σ² */
export function kellyFraction(mu, sigma, rf = 0) {
  return (mu - rf) / (sigma * sigma);
}
