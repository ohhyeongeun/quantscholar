// 통계·계량 도구: 분포 모양, 다중회귀(OLS), 순위상관, 자기상관 검정, 단위근 검정, 감마·카이제곱 분포,
// 단순한 수치 최적화(Nelder–Mead).
// 참고: Chincarini & Kim, Quantitative Equity Portfolio Management (회귀·팩터 검정);
//       Bodie·Kane·Marcus, Investments (지수모형 회귀). 수식은 표준 계량경제학 교재의 일반형입니다.

import { inverse, matVec } from './linalg.js';
import { mean, normCdf, stdev, variance } from './math.js';

// ── 분포 모양 ──
export function skewness(xs) {
  const m = mean(xs);
  const n = xs.length;
  const s2 = xs.reduce((a, x) => a + (x - m) ** 2, 0) / n;
  const s3 = xs.reduce((a, x) => a + (x - m) ** 3, 0) / n;
  return s3 / s2 ** 1.5;
}

/** 초과첨도 (정규분포 = 0) */
export function excessKurtosis(xs) {
  const m = mean(xs);
  const n = xs.length;
  const s2 = xs.reduce((a, x) => a + (x - m) ** 2, 0) / n;
  const s4 = xs.reduce((a, x) => a + (x - m) ** 4, 0) / n;
  return s4 / (s2 * s2) - 3;
}

/** Jarque–Bera 정규성 검정. 통계량과 p값(자유도 2 카이제곱). */
export function jarqueBera(xs) {
  const n = xs.length;
  const s = skewness(xs);
  const k = excessKurtosis(xs);
  const stat = (n / 6) * (s * s + (k * k) / 4);
  return { stat, pValue: Math.exp(-stat / 2), skewness: s, excessKurtosis: k };
}

// ── 감마·카이제곱 ──
function lnGamma(x) {
  // Lanczos 근사 (g=7, 9항)
  const c = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61503916999185,
    12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
  if (x < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * x)) - lnGamma(1 - x);
  x -= 1;
  let a = c[0];
  const t = x + 7.5;
  for (let i = 1; i < 9; i++) a += c[i] / (x + i);
  return 0.5 * Math.log(2 * Math.PI) + (x + 0.5) * Math.log(t) - t + Math.log(a);
}

/** 정규화된 하부 불완전감마 P(a, x) */
export function gammaP(a, x) {
  if (x <= 0) return 0;
  if (x < a + 1) {
    let sum = 1 / a;
    let term = sum;
    for (let n = 1; n < 500; n++) {
      term *= x / (a + n);
      sum += term;
      if (Math.abs(term) < Math.abs(sum) * 1e-15) break;
    }
    return sum * Math.exp(-x + a * Math.log(x) - lnGamma(a));
  }
  // 연분수 (Lentz)
  let b = x + 1 - a;
  let c = 1e300;
  let d = 1 / b;
  let h = d;
  for (let i = 1; i < 500; i++) {
    const an = -i * (i - a);
    b += 2;
    d = an * d + b;
    if (Math.abs(d) < 1e-300) d = 1e-300;
    c = b + an / c;
    if (Math.abs(c) < 1e-300) c = 1e-300;
    d = 1 / d;
    const del = d * c;
    h *= del;
    if (Math.abs(del - 1) < 1e-15) break;
  }
  return 1 - Math.exp(-x + a * Math.log(x) - lnGamma(a)) * h;
}

export const chiSquareCdf = (x, k) => gammaP(k / 2, x / 2);

// ── 회귀 ──
/**
 * 다중회귀 y = Xβ + ε.
 * @param {number[]} y
 * @param {number[][]} X 행 = 관측치, 열 = 설명변수 (상수항은 intercept 옵션으로)
 * @param {{intercept?: boolean, neweyWestLags?: number}} opts neweyWestLags > 0이면 HAC 표준오차
 * p값은 정규분포 근사입니다 (표본이 작으면 다소 작게 나옵니다).
 */
export function ols(y, X, { intercept = true, neweyWestLags = 0 } = {}) {
  const n = y.length;
  const Z = X.map((row) => (intercept ? [1, ...row] : [...row]));
  const k = Z[0].length;
  if (n <= k) throw new RangeError('관측치가 설명변수보다 많아야 합니다');
  const ZtZ = Array.from({ length: k }, (_, i) => Array.from({ length: k }, (_, j) => Z.reduce((a, r) => a + r[i] * r[j], 0)));
  const Zty = Array.from({ length: k }, (_, i) => Z.reduce((a, r, t) => a + r[i] * y[t], 0));
  const inv = inverse(ZtZ);
  const beta = matVec(inv, Zty);
  const fitted = Z.map((r) => r.reduce((a, v, i) => a + v * beta[i], 0));
  const resid = y.map((v, t) => v - fitted[t]);
  const sse = resid.reduce((a, e) => a + e * e, 0);
  const ybar = mean(y);
  const sst = y.reduce((a, v) => a + (v - ybar) ** 2, 0);
  const sigma2 = sse / (n - k);
  let cov;
  if (neweyWestLags > 0) {
    // Newey–West: (Z'Z)^-1 S (Z'Z)^-1, Bartlett 가중
    const S = Array.from({ length: k }, () => Array(k).fill(0));
    for (let l = 0; l <= neweyWestLags; l++) {
      const w = l === 0 ? 1 : 1 - l / (neweyWestLags + 1);
      for (let t = l; t < n; t++) {
        for (let i = 0; i < k; i++) {
          for (let j = 0; j < k; j++) {
            const v = resid[t] * resid[t - l] * Z[t][i] * Z[t - l][j];
            S[i][j] += w * (l === 0 ? v : v + resid[t] * resid[t - l] * Z[t - l][i] * Z[t][j]);
          }
        }
      }
    }
    const mid = S.map((row) => inv.map((_, j) => row.reduce((a, v, m) => a + v * inv[m][j], 0)));
    cov = inv.map((row) => inv.map((_, j) => row.reduce((a, v, m) => a + v * mid[m][j], 0)));
  } else {
    cov = inv.map((row) => row.map((v) => v * sigma2));
  }
  const se = cov.map((row, i) => Math.sqrt(row[i]));
  const t = beta.map((b, i) => b / se[i]);
  const pValues = t.map((v) => 2 * (1 - normCdf(Math.abs(v))));
  const r2 = sst > 0 ? 1 - sse / sst : 0;
  return { beta, se, t, pValues, r2, adjR2: 1 - ((1 - r2) * (n - 1)) / (n - k), residuals: resid, fitted, sigma: Math.sqrt(sigma2), n, k };
}

// ── 순위 ──
export function ranks(xs) {
  const idx = xs.map((v, i) => [v, i]).sort((a, b) => a[0] - b[0]);
  const r = Array(xs.length);
  for (let i = 0; i < idx.length; ) {
    let j = i;
    while (j + 1 < idx.length && idx[j + 1][0] === idx[i][0]) j++;
    const avg = (i + j) / 2 + 1;
    for (let m = i; m <= j; m++) r[idx[m][1]] = avg;
    i = j + 1;
  }
  return r;
}

/** 스피어만 순위상관 */
export function spearman(xs, ys) {
  const a = ranks(xs);
  const b = ranks(ys);
  const ma = mean(a);
  const mb = mean(b);
  let num = 0;
  let da = 0;
  let db = 0;
  for (let i = 0; i < a.length; i++) {
    num += (a[i] - ma) * (b[i] - mb);
    da += (a[i] - ma) ** 2;
    db += (b[i] - mb) ** 2;
  }
  return num / Math.sqrt(da * db);
}

// ── 시계열 ──
export function autocorrelation(xs, lag = 1) {
  const m = mean(xs);
  const den = xs.reduce((a, x) => a + (x - m) ** 2, 0);
  let num = 0;
  for (let t = lag; t < xs.length; t++) num += (xs[t] - m) * (xs[t - lag] - m);
  return num / den;
}

/** Ljung–Box 검정: 1~lags 시차 자기상관이 모두 0인지 */
export function ljungBox(xs, lags = 10) {
  const n = xs.length;
  let q = 0;
  for (let k = 1; k <= lags; k++) q += autocorrelation(xs, k) ** 2 / (n - k);
  q *= n * (n + 2);
  return { stat: q, lags, pValue: 1 - chiSquareCdf(q, lags) };
}

// 상수항만 있는 ADF의 점근 임계값 (MacKinnon 표의 널리 쓰이는 값)
export const ADF_CRITICAL = { '1%': -3.43, '5%': -2.86, '10%': -2.57 };

/**
 * 보강 디키–풀러(ADF) 단위근 검정 (상수항 포함, 추세 없음).
 * Δy_t = α + γ·y_{t−1} + Σ φ_i·Δy_{t−i} + ε. γ의 t값이 임계값보다 작으면(더 음수) 단위근 기각 = 평균회귀 가능성.
 */
export function adfTest(series, lags = 1) {
  const dy = series.slice(1).map((v, i) => v - series[i]);
  const y = [];
  const X = [];
  for (let t = lags; t < dy.length; t++) {
    y.push(dy[t]);
    X.push([series[t], ...Array.from({ length: lags }, (_, i) => dy[t - 1 - i])]);
  }
  const fit = ols(y, X);
  const gamma = fit.beta[1];
  const stat = fit.t[1];
  return {
    stat,
    gamma,
    critical: ADF_CRITICAL,
    rejectAt5: stat < ADF_CRITICAL['5%'],
    halfLife: gamma < 0 && gamma > -1 ? -Math.log(2) / Math.log(1 + gamma) : Infinity
  };
}

/** RiskMetrics식 지수가중 변동성 (기간당). 마지막 값이 다음 기간 예측입니다. */
export function ewmaVolatility(returns, lambda = 0.94) {
  let v = variance(returns.slice(0, Math.min(20, returns.length)));
  const out = [];
  for (const r of returns) {
    v = lambda * v + (1 - lambda) * r * r;
    out.push(Math.sqrt(v));
  }
  return out;
}

// ── 최적화 ──
/** Nelder–Mead 단체법 최소화 */
export function nelderMead(f, x0, { step = 0.1, maxIter = 2000, tol = 1e-10 } = {}) {
  const n = x0.length;
  let simplex = [x0, ...x0.map((_, i) => x0.map((v, j) => (i === j ? v + (v === 0 ? step : step * Math.abs(v) + step) : v)))];
  let values = simplex.map(f);
  for (let iter = 0; iter < maxIter; iter++) {
    const order = values.map((v, i) => [v, i]).sort((a, b) => a[0] - b[0]).map((p) => p[1]);
    simplex = order.map((i) => simplex[i]);
    values = order.map((i) => values[i]);
    if (Math.abs(values[n] - values[0]) < tol * (Math.abs(values[0]) + tol)) break;
    const centroid = Array.from({ length: n }, (_, j) => simplex.slice(0, n).reduce((a, p) => a + p[j], 0) / n);
    const along = (t) => centroid.map((c, j) => c + t * (simplex[n][j] - c));
    const xr = along(-1);
    const fr = f(xr);
    if (fr < values[0]) {
      const xe = along(-2);
      const fe = f(xe);
      [simplex[n], values[n]] = fe < fr ? [xe, fe] : [xr, fr];
    } else if (fr < values[n - 1]) {
      [simplex[n], values[n]] = [xr, fr];
    } else {
      const xc = fr < values[n] ? along(-0.5) : along(0.5);
      const fc = f(xc);
      if (fc < Math.min(fr, values[n])) [simplex[n], values[n]] = [xc, fc];
      else {
        for (let i = 1; i <= n; i++) {
          simplex[i] = simplex[i].map((v, j) => simplex[0][j] + 0.5 * (v - simplex[0][j]));
          values[i] = f(simplex[i]);
        }
      }
    }
  }
  const best = values.indexOf(Math.min(...values));
  return { x: simplex[best], value: values[best] };
}

/**
 * GARCH(1,1): σ²_t = ω + α·ε²_{t−1} + β·σ²_{t−1}. 정규분포 최대우도로 추정합니다.
 * @returns {{omega, alpha, beta, persistence, longRunVol, logLik, condVol: number[], forecast: (h)=>number}}
 */
export function garch11(returns) {
  const m = mean(returns);
  const e = returns.map((r) => r - m);
  const v0 = variance(returns);
  const sig = (z) => 1 / (1 + Math.exp(-z));
  const logit = (p) => Math.log(p / (1 - p));
  // 제약(ω>0, α,β≥0, α+β<1)을 지키도록 바꾼 변수: 지속성 P=α+β, α의 몫 s=α/P
  const unpack = ([a, b, c]) => {
    const P = 0.9999 * sig(b);
    const s = sig(a);
    return { omega: Math.exp(c), alpha: s * P, beta: (1 - s) * P };
  };
  const path = ({ omega, alpha, beta }) => {
    const s2 = [v0];
    for (let t = 1; t < e.length; t++) s2.push(omega + alpha * e[t - 1] ** 2 + beta * s2[t - 1]);
    return s2;
  };
  const negLL = (p) => {
    const s2 = path(unpack(p));
    let ll = 0;
    for (let t = 0; t < e.length; t++) ll += Math.log(s2[t]) + (e[t] * e[t]) / s2[t];
    return Number.isFinite(ll) ? 0.5 * ll : 1e300;
  };
  // 시작값: α=0.08, α+β=0.95, ω = 표본분산·(1−0.95)
  const start = [logit(0.08 / 0.95), logit(0.95 / 0.9999), Math.log(v0 * 0.05)];
  const { x, value } = nelderMead(negLL, start, { step: 0.5, maxIter: 4000 });
  const p = unpack(x);
  const s2 = path(p);
  const persistence = p.alpha + p.beta;
  const longRunVar = p.omega / (1 - persistence);
  const lastNext = p.omega + p.alpha * e[e.length - 1] ** 2 + p.beta * s2[s2.length - 1];
  return {
    ...p,
    persistence,
    longRunVol: Math.sqrt(longRunVar),
    logLik: -value - 0.5 * e.length * Math.log(2 * Math.PI),
    condVol: s2.map(Math.sqrt),
    /** h기간 뒤 기간당 분산 예측의 제곱근 */
    forecast: (h) => Math.sqrt(longRunVar + persistence ** (h - 1) * (lastNext - longRunVar))
  };
}

export const zScores = (xs) => {
  const m = mean(xs);
  const s = stdev(xs);
  return xs.map((x) => (s > 0 ? (x - m) / s : 0));
};
