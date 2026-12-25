// 2026년 12월 arXiv 논문의 옵션·신용 모형. 식은 논문 본문에서 읽어 새로 짰고, 괄호 안 번호는 논문의 식 번호입니다.
//   [VS]  F. Rolloos, arXiv:2612.21867 — 스마일로 구하는 변동성 스왑
//   [BS]  F. Le Floc'h, arXiv:2612.34912 — 바실리에 SSVI
//   [BP]  S. Karbach, arXiv:2612.26498 — 버뮤다 풋의 가장 높은 값
//   [PP]  J. Fairbanks, arXiv:2612.07739 — 비트코인을 쌓아 둔 영구 우선주
// 모두 동료 심사를 거치기 전의 논문입니다.
import { normCdf } from './math.js';
import { inverse, matVec } from './linalg.js';
import { nelderMead } from './stats.js';
import { bachelier, chainSmile } from './derivatives.js';

const need = (ok, msg) => {
  if (!ok) throw new RangeError(msg);
};

// ── [VS] 변동성 스왑 ──
/** 내재변동성 스마일(로그 행사가 k, 변동성 iv)에 2차식을 맞춰 등가격 수준·기울기·휨을 구합니다. */
export function atmSmile(points, T) {
  need(T > 0, '만기는 0보다 커야 합니다');
  const near = [...points].sort((a, b) => Math.abs(a.k) - Math.abs(b.k));
  need(near.length >= 5, '스마일을 맞출 행사가가 모자랍니다');
  // 논문 6.3절의 폭: min(σ√T, 0.1)
  const w = Math.min(near[0].iv * Math.sqrt(T), 0.1);
  const inside = near.filter((p) => Math.abs(p.k) <= w);
  const use = inside.length >= 5 ? inside : near.slice(0, 5);
  const M = [0, 1, 2].map((i) => [0, 1, 2].map((j) => use.reduce((a, p) => a + (p.k / w) ** (i + j), 0)));
  const y = [0, 1, 2].map((i) => use.reduce((a, p) => a + p.iv * (p.k / w) ** i, 0));
  const c = matVec(inverse(M), y);
  return { atm: c[0], skew: c[1] / w, curvature: (2 * c[2]) / w ** 2, width: w, used: use.length };
}

/** 변동성 스왑의 공정 행사가. zeroVanna를 주면 식 (51), 등가격 값만으로는 식 (52) */
export function volSwapStrike({ atm, skew, curvature, T, zeroVanna = null }) {
  need(atm > 0 && T > 0, '변동성과 만기는 0보다 커야 합니다');
  const fix = 0.5 * atm ** 2 * curvature + (5 / 6) * atm * skew ** 2;
  // k = −½I²T 를 만족하는 점의 변동성 (식 4)
  let zv = zeroVanna;
  if (zv == null) {
    zv = atm;
    for (let i = 0; i < 50; i++) {
      const k = -0.5 * zv ** 2 * T;
      zv = atm + skew * k + 0.5 * curvature * k * k;
    }
  }
  return { zeroVanna: zv, corrected: zv + fix * T, atmOnly: atm + (fix - 0.5 * atm ** 2 * skew) * T };
}

// ── [BS] 바실리에 SSVI ──
/** 정규 총분산 v(x) = σ_N²·T (식 17). x = 행사가 − 선도가격 */
export const bssviVariance = ({ theta, rho, phi }, x) => (theta / 2) * (1 + rho * phi * x + Math.sqrt((phi * x + rho) ** 2 + 1 - rho * rho));
export const bssviVol = (p, x, T) => Math.sqrt(bssviVariance(p, x) / T);

/** 나비 차익거래 함수 g(x) (식 6). 0보다 작으면 확률밀도가 음수라는 뜻입니다. */
export function bssviButterfly({ theta, rho, phi }, x) {
  const R = Math.sqrt((phi * x + rho) ** 2 + 1 - rho * rho);
  const v = (theta / 2) * (1 + rho * phi * x + R);
  const v1 = (theta * phi * (rho + (phi * x + rho) / R)) / 2;
  const v2 = (theta * phi * phi * (1 - rho * rho)) / (2 * R ** 3);
  return (1 - (x * v1) / (2 * v)) ** 2 - v1 ** 2 / (4 * v) + v2 / 2;
}
/** 만기의 확률밀도 (식 4) */
export function bssviDensity(p, x) {
  const v = bssviVariance(p, x);
  return (bssviButterfly(p, x) * Math.exp((-x * x) / (2 * v))) / Math.sqrt(2 * Math.PI * v);
}
/** 충분조건 θφ²(1+|ρ|) ≤ 8 (식 21)의 왼쪽 값 */
export const bssviBound = ({ theta, rho, phi }) => theta * phi * phi * (1 + Math.abs(rho));

/** 정규 SABR(α, ρ, ν)의 하간 근사 (식 37) */
export function haganNormalVol({ alpha, rho, nu, T }, x) {
  const atm = alpha * (1 + ((2 - 3 * rho * rho) / 24) * nu * nu * T);
  const z = (nu / alpha) * x;
  if (Math.abs(z) < 1e-9) return atm;
  return (atm * z) / Math.log((Math.sqrt(1 + 2 * rho * z + z * z) + z + rho) / (1 + rho));
}
/** 정규 SABR → 바실리에 SSVI (식 47·48, q = ½). 등가격 변동성 atm을 따로 주면 그 값을 씁니다. */
export function sabrToBssvi({ alpha, rho, nu, T, atm = null }) {
  need(alpha > 0 && nu > 0 && T > 0 && Math.abs(rho) < 1, 'SABR 값의 범위가 맞지 않습니다');
  const tau = nu * nu * T;
  const s20 = (2 - 3 * rho * rho) / 6;
  const k1 = (1 - rho * rho) / 8;
  const k2 = 13 / 360 - (7 / 48) * rho ** 2 + (7 / 64) * rho ** 4;
  const s1 = 0.5 * rho * Math.exp(-k1 * tau);
  const s2 = s20 > 0 ? s20 * Math.exp((-k2 * tau) / s20) : s20 - k2 * tau;
  const m = nu / alpha;
  const phi = Math.sqrt(4 * s2 + 8 * s1 * s1) * m;
  return { theta: (atm ?? haganNormalVol({ alpha, rho, nu, T }, 0)) ** 2 * T, rho: (2 * s1 * m) / phi, phi };
}

/** 할인하지 않은 가격에서 바실리에 내재변동폭 구하기(이분법) */
export function bachelierImpliedVol({ price, F, K, T, type = 'call' }) {
  need(T > 0, '만기는 0보다 커야 합니다');
  const floor = Math.max(type === 'call' ? F - K : K - F, 0);
  if (!(price > floor + 1e-12)) return NaN;
  let [lo, hi] = [0, ((price - floor + Math.abs(F - K)) * 10) / Math.sqrt(T)];
  for (let i = 0; i < 100; i++) {
    const mid = (lo + hi) / 2;
    if (bachelier({ F, K, T, r: 0, sigmaN: mid, type }) < price) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

/** 관찰한 정규 변동폭 [{x, vol}]에 바실리에 SSVI를 맞춥니다. 모든 후보가 식 (21)을 지키므로 결과에 나비 차익거래가 없습니다. */
export function fitBssvi(points, T) {
  need(points.length >= 5 && T > 0, '맞출 행사가가 모자랍니다');
  const atm = points.reduce((b, p) => (Math.abs(p.x) < Math.abs(b.x) ? p : b)).vol;
  const make = ([a, b, c]) => {
    const theta = (atm * Math.exp(a)) ** 2 * T;
    const rho = 0.999 * Math.tanh(b);
    return { theta, rho, phi: Math.sqrt(8 / (theta * (1 + Math.abs(rho)))) / (1 + Math.exp(-c)) };
  };
  const loss = (q) => {
    const p = make(q);
    return points.reduce((s, o) => s + (bssviVol(p, o.x, T) / atm - o.vol / atm) ** 2, 0) / points.length;
  };
  const fits = [-0.5, 0.5].map((b) => nelderMead(loss, [0, b, -1], { step: 0.3, maxIter: 800, tol: 1e-9 }));
  const best = fits[0].value <= fits[1].value ? fits[0] : fits[1];
  const p = make(best.x);
  return { ...p, rmse: Math.sqrt(best.value) * atm, bound: bssviBound(p) };
}

/** 옵션 한 만기의 결제가에서 변동성 스왑 행사가와 바실리에 SSVI를 한 번에 구합니다. */
export function chainModels(chain) {
  const T = chain.days / 365;
  const F = chain.forward;
  const B = Math.exp(-chain.rate * T);
  const rows = chainSmile(chain).filter((r) => r.iv);
  const atm = atmSmile(rows.map((r) => ({ k: Math.log(r.K / F), iv: r.iv })), T);
  // 등가격에서 4표준편차, 많아야 30% 안쪽만 맞춥니다. 더 먼 행사가는 거래가 거의 없습니다.
  const reach = F * Math.min(0.3, 4 * atm.atm * Math.sqrt(T));
  const points = rows.filter((r) => Math.abs(r.K - F) < reach).map((r) => {
    const type = r.K >= F ? 'call' : 'put';
    return { x: r.K - F, vol: bachelierImpliedVol({ price: r[type].price / B, F, K: r.K, T, type }) };
  }).filter((p) => p.vol > 0);
  return { month: chain.month, expiry: chain.expiry, days: chain.days, T, F, r: chain.rate, atm, swap: volSwapStrike({ ...atm, T }), points, smile: fitBssvi(points, T) };
}

// ── [BP] 버뮤다 풋 ──
/** 격자 위 함수의 가장 큰 볼록 하한 */
function convexMinorant(xs, ys) {
  const hull = [];
  for (let i = 0; i < xs.length; i++) {
    while (hull.length > 1) {
      const [a, b] = [hull[hull.length - 2], hull[hull.length - 1]];
      if ((ys[b] - ys[a]) * (xs[i] - xs[b]) < (ys[i] - ys[b]) * (xs[b] - xs[a])) break;
      hull.pop();
    }
    hull.push(i);
  }
  const out = new Float64Array(xs.length);
  for (let h = 0; h + 1 < hull.length; h++) {
    const [a, b] = [hull[h], hull[h + 1]];
    const slope = (ys[b] - ys[a]) / (xs[b] - xs[a]);
    for (let i = a; i <= b; i++) out[i] = ys[a] + slope * (xs[i] - xs[a]);
  }
  return out;
}
/** 격자 값을 선형으로 읽습니다. 밖에서는 콜 곡선의 직선 꼬리를 씁니다. */
function readGrid(xs, ys, x, leftSlope) {
  const n = xs.length - 1;
  if (x <= xs[0]) return ys[0] + leftSlope * (x - xs[0]);
  if (x >= xs[n]) return ys[n];
  let [lo, hi] = [0, n];
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if (xs[m] <= x) lo = m;
    else hi = m;
  }
  return ys[lo] + ((ys[hi] - ys[lo]) * (x - xs[lo])) / (xs[hi] - xs[lo]);
}
/** 오목 함수의 최댓값(황금분할) */
function maximize(f, a, b, tol) {
  const g = (Math.sqrt(5) - 1) / 2;
  let best = f(a);
  const keep = (v) => {
    if (v.value > best.value) best = v;
    return v.value;
  };
  if (b - a < tol) return best;
  keep(f(b));
  let [c, d] = [b - g * (b - a), a + g * (b - a)];
  let [fc, fd] = [keep(f(c)), keep(f(d))];
  while (b - a > tol) {
    if (fc >= fd) {
      [b, d, fd] = [d, c, fc];
      c = b - g * (b - a);
      fc = keep(f(c));
    } else {
      [a, c, fc] = [c, d, fd];
      d = a + g * (b - a);
      fd = keep(f(d));
    }
  }
  return best;
}

/**
 * 유럽형 옵션 가격과 맞는 모든 모형 가운데 버뮤다 풋이 가질 수 있는 가장 큰 값.
 * 생존 경로의 콜 곡선 G를 G₁ = C₁, G_{i+1} = co(C_{i+1} − C_i + Θ_{1−z_i} G_i) 로 옮기고(6절),
 * V(z) = K_n − m + Σ(K_i − K_{i+1})z_i + G_n(K_n) (식 6.1)을 누적 행사확률 z에 대해 최대로 만듭니다.
 * @param {number[]} grid 할인한 가격의 격자. 분포가 모두 이 안에 있어야 합니다.
 * @param {number[][]} calls 만기별 콜 가격(할인 단위). 만기가 길수록 커야 합니다.
 * @param {number[]} strikes 만기별 할인 행사가  @param {number} mean 할인한 가격의 평균
 */
export function bermudanPutBound({ grid, calls, strikes, mean, tol = 1e-5 }) {
  const n = calls.length;
  need(n >= 1 && n <= 5 && strikes.length === n, '행사일은 1~5개여야 합니다');
  need(calls.every((c) => c.length === grid.length), '격자와 콜 가격의 개수가 다릅니다');
  const J = grid.length;
  const Kn = strikes[n - 1];
  const european = calls.map((c, i) => strikes[i] - mean + readGrid(grid, c, strikes[i], -1));
  const theta = (G, a) => {
    const out = new Float64Array(J);
    let low = Infinity;
    for (let j = J - 1; j >= 0; j--) {
      low = Math.min(low, G[j] + a * grid[j]);
      out[j] = low - a * grid[j];
    }
    return out;
  };
  const solve = (i, G, zPrev) => {
    if (i === n - 1) return { value: Kn - mean + readGrid(grid, G, Kn, -(1 - zPrev)), z: [] };
    return maximize((z) => {
      const t = theta(G, 1 - z);
      for (let j = 0; j < J; j++) t[j] += calls[i + 1][j] - calls[i][j];
      const rest = solve(i + 1, convexMinorant(grid, t), z);
      return { value: rest.value + (strikes[i] - strikes[i + 1]) * z, z: [z, ...rest.z] };
    }, zPrev, 1, tol);
  };
  const best = solve(0, Float64Array.from(calls[0]), 0);
  return { value: best.value, exercised: best.z, european, bestEuropean: Math.max(...european) };
}

/**
 * 만기별 바실리에 SSVI 곡선으로 같은 행사가 K의 버뮤다 풋 상한을 구합니다.
 * 배당과 금리는 정해진 현금흐름으로 보고 X = B·(S − F)를 마팅게일로 씁니다(논문 2.2절).
 * 만기가 긴 콜이 더 싼 곳은 앞 만기 값으로 끌어올리고, 가장 크게 올린 폭을 lifted로 돌려줍니다.
 * @param {{T, F, r, smile:{theta,rho,phi}}[]} expiries 만기 순서
 */
export function bermudanFromSmiles({ expiries, K, size = 241 }) {
  need(expiries.length >= 2, '행사일이 두 개 이상 필요합니다');
  const B = expiries.map((e) => Math.exp(-e.r * e.T));
  const strikes = expiries.map((e, i) => B[i] * (K - e.F));
  const span = 9 * Math.max(...expiries.map((e, i) => B[i] * Math.sqrt(e.smile.theta)), Math.max(...strikes.map(Math.abs)) / 6);
  const grid = Float64Array.from({ length: size }, (_, j) => -span + (2 * span * j) / (size - 1));
  let lifted = 0;
  let prev = null;
  const calls = expiries.map((e, i) => {
    const raw = grid.map((k, j) => {
      if (j === 0) return -k;
      if (j === size - 1) return 0;
      const x = k / B[i];
      return B[i] * bachelier({ F: 0, K: x, T: 1, r: 0, sigmaN: Math.sqrt(bssviVariance(e.smile, x)), type: 'call' });
    });
    const c = convexMinorant(grid, raw);
    if (prev) {
      for (let j = 0; j < size; j++) {
        lifted = Math.max(lifted, prev[j] - c[j]);
        c[j] = Math.max(c[j], prev[j]);
      }
    }
    prev = c;
    return c;
  });
  return { ...bermudanPutBound({ grid, calls, strikes, mean: 0, tol: 1e-4 }), lifted };
}

// ── [PP] 영구 우선주 ──
/** 첫 도달 확률: 지금 값이 하한의 cover배일 때 T년 안에 하한에 닿을 확률 (기하 브라운 운동, 연 성장률 mu) */
export function breachProbability({ cover, sigma, T, mu = 0 }) {
  if (cover <= 1) return 1;
  const b = Math.log(cover);
  const v = mu - (sigma * sigma) / 2;
  const s = sigma * Math.sqrt(T);
  return Math.min(1, normCdf((-b - v * T) / s) + Math.exp((-2 * v * b) / (sigma * sigma)) * normCdf((-b + v * T) / s));
}

/**
 * 준비금으로 배당을 감당하는 영구 우선주의 값 (식 3.7)과 하한까지 거리 DCB (식 3.9).
 * @param {number} cover 준비금 ÷ 1년 배당(년)  @param {number} dividend 액면 100당 한 해 배당  @param {number} lossRate 하한에 닿았을 때 잃는 비율(1 = 모두)
 */
export function perpetualPreferred({ cover, dividend, r, sigma, lossRate = 1, T = 5, mu = 0 }) {
  need(cover >= 1, '준비금이 1년 치 배당보다 적습니다');
  need(dividend > 0 && r > 0 && sigma > 0 && T > 0 && lossRate >= 0 && lossRate <= 1, '배당·금리·변동성·기간은 0보다 커야 합니다');
  const beta = (2 * r) / sigma ** 2;
  const q = cover ** -beta;
  const price = (dividend / r) * (1 - q) + (1 - lossRate) * dividend * q;
  return { price, beta, breachFactor: q, ceiling: dividend / r, currentYield: price > 0 ? dividend / price : Infinity, distance: Math.log(cover) / (sigma * Math.sqrt(T)), breachProbability: breachProbability({ cover, sigma, T, mu }) };
}

/** 순위가 있는 우선주 묶음 (5.2절): 앞 순위 배당까지 더한 값으로 각자의 하한을 둡니다. dividends는 앞 순위부터 */
export function preferredStack({ reserve, dividends, r, sigma, T = 5 }) {
  let load = 0;
  const rows = dividends.map((c) => {
    load += c;
    return { dividend: c, cover: reserve / load, ...perpetualPreferred({ cover: reserve / load, dividend: c, r, sigma, T }) };
  });
  const whole = perpetualPreferred({ cover: reserve / load, dividend: load, r, sigma, T }).price;
  return { rows, whole, seniorityValue: rows.reduce((a, x) => a + x.price, 0) - whole };
}

