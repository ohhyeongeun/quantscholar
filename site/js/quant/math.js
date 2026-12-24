// 금융수학 기초: 화폐의 시간가치, 수익률, 기초 통계, 정규분포, 난수, 몬테카를로.
// 참고: Capiński & Zastawniak, Mathematics for Finance (시간가치·수익률 장);
//       Bodie·Kane·Marcus, Investments (수익률과 위험 장). 공식은 표준 형태로 독립 구현했습니다.

/** 현재가치: FV / (1+r)^n (기간당 이자율 r, 기간 수 n) */
export function presentValue(fv, r, n) {
  return fv / (1 + r) ** n;
}

/** 미래가치: PV · (1+r)^n */
export function futureValue(pv, r, n) {
  return pv * (1 + r) ** n;
}

/** 연속복리 현재가치: FV · e^(−rt) */
export function presentValueContinuous(fv, r, t) {
  return fv * Math.exp(-r * t);
}

/** 기말 지급 연금의 현재가치: C · (1 − (1+r)^−n) / r */
export function annuityPV(c, r, n) {
  if (r === 0) return c * n;
  return (c * (1 - (1 + r) ** -n)) / r;
}

/** 영구연금(성장 g) 현재가치: C / (r − g), r > g 필요 */
export function perpetuityPV(c, r, g = 0) {
  if (r <= g) throw new RangeError('할인율 r은 성장률 g보다 커야 합니다');
  return c / (r - g);
}

/** 현금흐름 [CF0, CF1, …]의 순현재가치 */
export function npv(rate, cashflows) {
  return cashflows.reduce((acc, cf, t) => acc + cf / (1 + rate) ** t, 0);
}

/** 내부수익률: 이분법으로 NPV = 0인 r을 찾습니다. 부호가 바뀌는 구간이 없으면 NaN */
export function irr(cashflows, lo = -0.99, hi = 10, tol = 1e-10) {
  let fLo = npv(lo, cashflows);
  const fHi = npv(hi, cashflows);
  if (fLo * fHi > 0) return NaN;
  for (let i = 0; i < 300; i++) {
    const mid = (lo + hi) / 2;
    const f = npv(mid, cashflows);
    if (Math.abs(f) < tol || hi - lo < tol) return mid;
    if (f * fLo < 0) hi = mid;
    else {
      lo = mid;
      fLo = f;
    }
  }
  return (lo + hi) / 2;
}

/** 연 m회 복리 명목이율 → 실효 연이율 */
export function effectiveAnnualRate(nominal, m) {
  return m === Infinity ? Math.exp(nominal) - 1 : (1 + nominal / m) ** m - 1;
}

/** 연속복리 이율 ↔ 연 1회 복리 이율 */
export const continuousToAnnual = (rc) => Math.exp(rc) - 1;
export const annualToContinuous = (ra) => Math.log(1 + ra);

/** 가격 → 단순수익률 */
export function simpleReturns(prices) {
  const out = [];
  for (let i = 1; i < prices.length; i++) out.push(prices[i] / prices[i - 1] - 1);
  return out;
}

/** 가격 → 로그수익률 */
export function logReturns(prices) {
  const out = [];
  for (let i = 1; i < prices.length; i++) out.push(Math.log(prices[i] / prices[i - 1]));
  return out;
}

export function mean(xs) {
  if (!xs.length) return NaN;
  return xs.reduce((a, b) => a + b, 0) / xs.length;
}

/** 표본분산 (n−1로 나눔) */
export function variance(xs) {
  if (xs.length < 2) return NaN;
  const m = mean(xs);
  return xs.reduce((a, x) => a + (x - m) ** 2, 0) / (xs.length - 1);
}

export const stdev = (xs) => Math.sqrt(variance(xs));

export function covariance(xs, ys) {
  if (xs.length !== ys.length || xs.length < 2) return NaN;
  const mx = mean(xs);
  const my = mean(ys);
  let s = 0;
  for (let i = 0; i < xs.length; i++) s += (xs[i] - mx) * (ys[i] - my);
  return s / (xs.length - 1);
}

export function correlation(xs, ys) {
  return covariance(xs, ys) / (stdev(xs) * stdev(ys));
}

/** 기하평균 수익률 (기간당) */
export function geometricMean(returns) {
  const g = returns.reduce((acc, r) => acc * (1 + r), 1);
  return g ** (1 / returns.length) - 1;
}

/** 기간 수익률들을 연율로: (1+누적)^(periodsPerYear/n) − 1 */
export function annualizeReturn(returns, periodsPerYear) {
  const growth = returns.reduce((acc, r) => acc * (1 + r), 1);
  return growth ** (periodsPerYear / returns.length) - 1;
}

export function annualizeVolatility(returns, periodsPerYear) {
  return stdev(returns) * Math.sqrt(periodsPerYear);
}

/** 명목수익률과 물가상승률 → 실질수익률 (피셔 관계식, 정확한 형태) */
export function realReturn(nominal, inflation) {
  return (1 + nominal) / (1 + inflation) - 1;
}

// ── 정규분포 ──────────────────────────────────────────────

export function normPdf(x) {
  return Math.exp(-0.5 * x * x) / Math.sqrt(2 * Math.PI);
}

/**
 * 오차함수 보수 erfc(z), z ≥ 0.
 * z ≤ 3: erf 테일러 급수(상대오차 약 1e−13), z > 3: 연분수(렌츠 방법).
 */
export function erfc(z) {
  if (z < 0) return 2 - erfc(-z);
  if (z <= 3) {
    let term = z;
    let sum = z;
    for (let n = 1; n < 200; n++) {
      term *= (-z * z) / n;
      const add = term / (2 * n + 1);
      sum += add;
      if (Math.abs(add) < 1e-17 * Math.abs(sum)) break;
    }
    return 1 - (2 / Math.sqrt(Math.PI)) * sum;
  }
  // erfc(z) = exp(−z²)/√π · 1/(z + (1/2)/(z + 1/(z + (3/2)/(z + …))))
  const tiny = 1e-300;
  let f = z;
  let C = z;
  let D = 0;
  for (let k = 1; k < 300; k++) {
    const a = k / 2;
    D = z + a * D;
    D = Math.abs(D) < tiny ? tiny : D;
    C = z + a / C;
    C = Math.abs(C) < tiny ? tiny : C;
    D = 1 / D;
    const delta = C * D;
    f *= delta;
    if (Math.abs(delta - 1) < 1e-16) break;
  }
  return Math.exp(-z * z) / (Math.sqrt(Math.PI) * f);
}

/** 표준정규 누적분포 Φ(x) = erfc(−x/√2)/2 */
export function normCdf(x) {
  return 0.5 * erfc(-x / Math.SQRT2);
}

/** 표준정규 분위수 (Acklam 근사 + 뉴턴 한 번 보정) */
export function normInv(p) {
  if (!(p > 0 && p < 1)) {
    if (p === 0) return -Infinity;
    if (p === 1) return Infinity;
    return NaN;
  }
  const a = [-3.969683028665376e1, 2.209460984245205e2, -2.759285104469687e2, 1.38357751867269e2, -3.066479806614716e1, 2.506628277459239];
  const b = [-5.447609879822406e1, 1.615858368580409e2, -1.556989798598866e2, 6.680131188771972e1, -1.328068155288572e1];
  const c = [-7.784894002430293e-3, -3.223964580411365e-1, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
  const d = [7.784695709041462e-3, 3.224671290700398e-1, 2.445134137142996, 3.754408661907416];
  const pl = 0.02425;
  let x;
  if (p < pl) {
    const q = Math.sqrt(-2 * Math.log(p));
    x = (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  } else if (p <= 1 - pl) {
    const q = p - 0.5;
    const r = q * q;
    x = ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
  } else {
    const q = Math.sqrt(-2 * Math.log(1 - p));
    x = -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  }
  const e = normCdf(x) - p;
  return x - e * Math.sqrt(2 * Math.PI) * Math.exp((x * x) / 2);
}

// ── 재현 가능한 난수 ─────────────────────────────────────

/** 씨앗을 받는 균등난수 생성기 (mulberry32). 같은 씨앗 → 같은 수열 */
export function seededRandom(seed = 42) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 표준정규 난수 (박스–뮬러) */
export function gaussianSampler(rand) {
  let spare = null;
  return () => {
    if (spare != null) {
      const v = spare;
      spare = null;
      return v;
    }
    let u = 0;
    while (u === 0) u = rand();
    const v = rand();
    const r = Math.sqrt(-2 * Math.log(u));
    spare = r * Math.sin(2 * Math.PI * v);
    return r * Math.cos(2 * Math.PI * v);
  };
}

/**
 * 기하 브라운 운동 경로: dS = μS dt + σS dW 의 정확한 이산화
 * S(t+Δ) = S(t) · exp((μ − σ²/2)Δ + σ√Δ Z)
 */
export function gbmPaths({ s0, mu, sigma, t, steps, paths, seed = 42 }) {
  const z = gaussianSampler(seededRandom(seed));
  const dt = t / steps;
  const drift = (mu - 0.5 * sigma * sigma) * dt;
  const vol = sigma * Math.sqrt(dt);
  const out = [];
  for (let p = 0; p < paths; p++) {
    const path = [s0];
    for (let i = 0; i < steps; i++) path.push(path[i] * Math.exp(drift + vol * z()));
    out.push(path);
  }
  return out;
}
