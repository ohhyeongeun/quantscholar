// 옵션 가격결정: 블랙–숄즈–머튼, 그릭스, 내재변동성, CRR 이항모형, 몬테카를로.
// 참고: Hull, Options, Futures, and Other Derivatives (BSM·이항트리·그릭스 장);
//       Hull, Fundamentals of Futures and Options Markets. 공식은 표준 형태로 독립 구현했습니다.
// 기호: S 기초자산 가격, K 행사가격, T 만기(년), r 무위험 연속복리 금리, q 연속 배당수익률, sigma 연 변동성

import { gaussianSampler, normCdf, normPdf, seededRandom } from './math.js';

function check({ S, K, T, sigma }) {
  if (!(S > 0 && K > 0)) throw new RangeError('S와 K는 0보다 커야 합니다');
  if (!(T >= 0)) throw new RangeError('만기 T는 0 이상이어야 합니다');
  if (!(sigma >= 0)) throw new RangeError('변동성은 0 이상이어야 합니다');
}

export function d1d2({ S, K, T, r, q = 0, sigma }) {
  const sd = sigma * Math.sqrt(T);
  const d1 = (Math.log(S / K) + (r - q + 0.5 * sigma * sigma) * T) / sd;
  return { d1, d2: d1 - sd };
}

/** 유럽형 옵션의 BSM 가격. type: 'call' | 'put' */
export function bsmPrice({ S, K, T, r, q = 0, sigma, type = 'call' }) {
  check({ S, K, T, sigma });
  const dfR = Math.exp(-r * T);
  const dfQ = Math.exp(-q * T);
  if (T === 0 || sigma === 0) {
    // 변동성 0이면 선도가격 기준 내재가치의 현재가치
    const fwd = S * dfQ;
    const k = K * dfR;
    return type === 'call' ? Math.max(fwd - k, 0) : Math.max(k - fwd, 0);
  }
  const { d1, d2 } = d1d2({ S, K, T, r, q, sigma });
  if (type === 'call') return S * dfQ * normCdf(d1) - K * dfR * normCdf(d2);
  return K * dfR * normCdf(-d2) - S * dfQ * normCdf(-d1);
}

/**
 * 그릭스. theta는 연 단위(1년당), vega와 rho는 변동성·금리 1.00(=100%p) 변화당.
 * 화면에서는 theta/365, vega/100, rho/100으로 보여 줍니다.
 */
export function bsmGreeks({ S, K, T, r, q = 0, sigma, type = 'call' }) {
  check({ S, K, T, sigma });
  if (!(T > 0 && sigma > 0)) throw new RangeError('그릭스는 T > 0, 변동성 > 0에서만 계산합니다');
  const { d1, d2 } = d1d2({ S, K, T, r, q, sigma });
  const dfR = Math.exp(-r * T);
  const dfQ = Math.exp(-q * T);
  const sqrtT = Math.sqrt(T);
  const gamma = (dfQ * normPdf(d1)) / (S * sigma * sqrtT);
  const vega = S * dfQ * normPdf(d1) * sqrtT;
  const common = -(S * dfQ * normPdf(d1) * sigma) / (2 * sqrtT);
  if (type === 'call') {
    return {
      delta: dfQ * normCdf(d1),
      gamma,
      vega,
      theta: common - r * K * dfR * normCdf(d2) + q * S * dfQ * normCdf(d1),
      rho: K * T * dfR * normCdf(d2)
    };
  }
  return {
    delta: -dfQ * normCdf(-d1),
    gamma,
    vega,
    theta: common + r * K * dfR * normCdf(-d2) - q * S * dfQ * normCdf(-d1),
    rho: -K * T * dfR * normCdf(-d2)
  };
}

/** 풋–콜 패리티 잔차: C − P − (S·e^(−qT) − K·e^(−rT)). 0이면 패리티 성립 */
export function parityGap({ call, put, S, K, T, r, q = 0 }) {
  return call - put - (S * Math.exp(-q * T) - K * Math.exp(-r * T));
}

/**
 * 내재변동성: 시장가격과 BSM 가격이 같아지는 sigma.
 * 뉴턴법을 쓰고, 베가가 너무 작거나 범위를 벗어나면 이분법으로 바꿉니다.
 * 무차익 범위를 벗어난 가격이면 NaN.
 */
export function impliedVolatility({ price, S, K, T, r, q = 0, type = 'call' }, { tol = 1e-10, maxIter = 200 } = {}) {
  const lower = bsmPrice({ S, K, T, r, q, sigma: 0, type });
  const upper = type === 'call' ? S * Math.exp(-q * T) : K * Math.exp(-r * T);
  if (!(price > lower - 1e-12 && price < upper)) return NaN;
  let lo = 1e-9;
  let hi = 5;
  let sigma = 0.2;
  for (let i = 0; i < maxIter; i++) {
    const diff = bsmPrice({ S, K, T, r, q, sigma, type }) - price;
    if (Math.abs(diff) < tol) return sigma;
    if (diff > 0) hi = sigma;
    else lo = sigma;
    const vega = bsmGreeks({ S, K, T, r, q, sigma, type }).vega;
    let next = vega > 1e-8 ? sigma - diff / vega : NaN;
    if (!(next > lo && next < hi)) next = (lo + hi) / 2;
    sigma = next;
  }
  return sigma;
}

/**
 * 콕스–로스–루빈스타인 이항트리. american: true면 조기행사 허용.
 * u = e^(σ√Δt), d = 1/u, 위험중립 확률 p = (e^((r−q)Δt) − d)/(u − d)
 */
export function binomialPrice({ S, K, T, r, q = 0, sigma, type = 'call', steps = 200, american = false }) {
  check({ S, K, T, sigma });
  if (!(steps >= 1)) throw new RangeError('단계 수는 1 이상이어야 합니다');
  const dt = T / steps;
  const u = Math.exp(sigma * Math.sqrt(dt));
  const d = 1 / u;
  const growth = Math.exp((r - q) * dt);
  const p = (growth - d) / (u - d);
  if (!(p >= 0 && p <= 1)) throw new RangeError('위험중립 확률이 0~1을 벗어났습니다. 단계 수를 늘리세요');
  const disc = Math.exp(-r * dt);
  const payoff = (s) => (type === 'call' ? Math.max(s - K, 0) : Math.max(K - s, 0));
  const values = [];
  for (let j = 0; j <= steps; j++) values.push(payoff(S * u ** j * d ** (steps - j)));
  for (let i = steps - 1; i >= 0; i--) {
    for (let j = 0; j <= i; j++) {
      const cont = disc * (p * values[j + 1] + (1 - p) * values[j]);
      values[j] = american ? Math.max(cont, payoff(S * u ** j * d ** (i - j))) : cont;
    }
  }
  return values[0];
}

/**
 * 몬테카를로 유럽형 옵션 가격 (대조변량 사용). 표준오차도 돌려줍니다.
 * 같은 seed면 같은 결과가 나와 연구 재현이 됩니다.
 */
export function monteCarloPrice({ S, K, T, r, q = 0, sigma, type = 'call', paths = 100000, seed = 42 }) {
  check({ S, K, T, sigma });
  const z = gaussianSampler(seededRandom(seed));
  const drift = (r - q - 0.5 * sigma * sigma) * T;
  const vol = sigma * Math.sqrt(T);
  const disc = Math.exp(-r * T);
  const payoff = (s) => (type === 'call' ? Math.max(s - K, 0) : Math.max(K - s, 0));
  const n = Math.max(1, Math.floor(paths / 2));
  let sum = 0;
  let sumSq = 0;
  for (let i = 0; i < n; i++) {
    const e = z();
    const v = 0.5 * (payoff(S * Math.exp(drift + vol * e)) + payoff(S * Math.exp(drift - vol * e)));
    sum += v;
    sumSq += v * v;
  }
  const m = sum / n;
  const varSample = (sumSq - n * m * m) / Math.max(1, n - 1);
  return { price: disc * m, stdError: disc * Math.sqrt(varSample / n), paths: 2 * n, seed };
}
