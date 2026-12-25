// 2026년 12월 arXiv 논문의 위험 감시·자산배분 모형. 식은 논문 본문에서 읽어 새로 짰고, 괄호 안 번호는 논문의 식 번호입니다.
//   [DD]  A. Karasan & G.-W. Weber, arXiv:2612.39067 — 경계까지의 거리
//   [TH]  R. Nayar & R. Koneru, arXiv:2612.41262 — 자산배분의 열역학
//   [RB]  C. Pastorino & P. Uberti, arXiv:2612.08778 — 위험 척도를 바꾼 위험 예산
// 모두 동료 심사를 거치기 전의 논문입니다.
import { mean, normCdf, normInv, normPdf, simpleReturns, stdev } from './math.js';
import { matVec, quadForm } from './linalg.js';
import { ewmaVolatility } from './stats.js';
import { covMatrix } from './riskdesk.js';

const need = (ok, msg) => {
  if (!ok) throw new RangeError(msg);
};
const sum = (xs) => xs.reduce((a, b) => a + b, 0);

// ── [DD] 경계까지의 거리 ──
/** 하루 한 번만 관찰하는 데 따른 보정 (식 7) */
export const DISCRETE_SHIFT = 0.5826;

/** 가까운 경계까지 거리 (식 3) */
export const distanceToDrift = ({ y, L, sigma, h }) => (L - Math.abs(y)) / (sigma * Math.sqrt(h));
/** h일 뒤 그날 경계 밖에 있을 확률 (식 4) */
export function outsideProbability({ y, L, sigma, h }) {
  const s = sigma * Math.sqrt(h);
  return normCdf(-(L - y) / s) + normCdf(-(L + y) / s);
}
/** h일 안에 한 번이라도 경계를 넘을 확률 (식 8) */
export function crossingProbability({ y, L, sigma, h }) {
  const s = sigma * Math.sqrt(h);
  const l = L + DISCRETE_SHIFT * sigma;
  return Math.min(1, 2 * normCdf(-(l - y) / s) + 2 * normCdf(-(l + y) / s));
}
/** 끊임없이 관찰할 때의 정확한 확률 (식 22) */
export function exitProbability({ y, L, sigma, h }) {
  let inside = 0;
  for (let k = 0; k < 400; k++) {
    const m = 2 * k + 1;
    const decay = Math.exp((-(m * m) * Math.PI ** 2 * sigma ** 2 * h) / (8 * L * L));
    inside += ((k % 2 ? -1 : 1) / m) * Math.cos((m * Math.PI * y) / (2 * L)) * decay;
    if (decay < 1e-14) break;
  }
  return Math.min(1, Math.max(0, 1 - (4 / Math.PI) * inside));
}
/** 확률 p로 경계를 넘게 되는 날수 (식 10) */
export const crossingHorizon = ({ y, L, sigma, p = 0.5 }) => ((L + DISCRETE_SHIFT * sigma - Math.abs(y)) / (sigma * normInv(1 - p / 2))) ** 2;
/** T일 안에 넘을 확률이 alpha가 되는 경계의 배수, 정규분포 기준 (식 14) */
export const gaussianMultiplier = (alpha, T) => normInv(1 - alpha / 4) * Math.sqrt(T) - DISCRETE_SHIFT;

/**
 * 여러 종목을 한꺼번에 감시합니다. 경계는 지난 기록에서 가장 크게 벗어난 폭의 분위수로 정합니다 (식 15–17).
 * 논문은 5년 창을 쓰지만 여기서는 가진 기록 전부(약 1년)를 씁니다.
 * @param {{c, n, p:number[]}[]} stocks 날짜 순 종가
 */
export function driftMonitor(stocks, { T = 20, alpha = 0.1, h = 5 } = {}) {
  const START = 20;
  const xs = stocks.map((s) => s.p.map(Math.log));
  const N = Math.min(...xs.map((x) => x.length));
  need(N > START + 2 * T + h, '기록이 너무 짧습니다');
  const sig = xs.map((x) => [NaN, ...ewmaVolatility(x.slice(1).map((v, i) => v - x[i]))]);
  // M[i][s]: s일에서 T일 동안 가장 크게 벗어난 폭 ÷ 변동성
  const M = xs.map((x, i) => Array.from({ length: N - T }, (_, s) => {
    if (s < START) return NaN;
    let m = 0;
    for (let j = 1; j <= T; j++) m = Math.max(m, Math.abs(x[s + j] - x[s]));
    return m / sig[i][s];
  }));
  const normal = gaussianMultiplier(alpha, T);
  const memo = new Map();
  const multiplier = (c) => {
    if (!memo.has(c)) {
      const past = Float64Array.from(M.flatMap((m) => m.slice(START, Math.max(START, c - T + 1)))).sort();
      memo.set(c, past.length < 100 ? normal : past[Math.ceil(past.length * (1 - alpha)) - 1]);
    }
    return memo.get(c);
  };
  const first = START + T + 2;
  const seen = [];
  const rows = xs.map((x, i) => {
    let c = first;
    let crossings = 0;
    let open = [];
    const L = () => sig[i][c] * multiplier(c);
    let limit = L();
    for (let t = first; t < N; t++) {
      if (Math.abs(x[t] - x[c]) > limit) {
        for (const o of open) seen.push([o.p, t - o.t <= h ? 1 : 0]);
        open = [];
        crossings++;
        c = t;
        limit = L();
      }
      open.push({ t, p: crossingProbability({ y: x[t] - x[c], L: limit, sigma: sig[i][t], h }) });
    }
    for (const o of open) if (o.t + h < N) seen.push([o.p, 0]);
    const now = { y: x[N - 1] - x[c], L: limit, sigma: sig[i][N - 1] };
    return {
      code: stocks[i].c, name: stocks[i].n, start: c, move: Math.exp(now.y) - 1, up: Math.exp(limit) - 1, down: Math.exp(-limit) - 1,
      used: Math.abs(now.y) / limit, distance: distanceToDrift({ ...now, h }), probability: crossingProbability({ ...now, h }), median: crossingHorizon(now), sigma: now.sigma, crossings
    };
  });
  // 경계가 목표한 만큼만 넘어졌는지: 모든 종목·모든 날짜를 출발점으로 다시 셉니다.
  let [n, hit, hitNormal] = [0, 0, 0];
  for (const m of M) {
    for (let s = first; s < m.length; s++) {
      n++;
      if (m[s] > multiplier(s)) hit++;
      if (m[s] > normal) hitNormal++;
    }
  }
  const base = mean(seen.map((o) => o[1]));
  const brier = (f) => mean(seen.map(([p, z]) => (f(p) - z) ** 2));
  return {
    rows: rows.sort((a, b) => a.distance - b.distance),
    check: { target: alpha, crossed: hit / n, crossedNormal: hitNormal / n, starts: n, forecast: mean(seen.map((o) => o[0])), realised: base, skill: base > 0 ? 1 - brier((p) => p) / brier(() => base) : NaN, forecasts: seen.length }
  };
}

// ── [TH] 자산배분의 열역학 ──
/** 자산별로 표준화한 수익률에서 3·4차 공동 누적률을 비중에 곱해 더한 값 (식 2.12의 괄호 안) */
export function tailCumulants(series) {
  const z = series.map((r) => {
    const [m, s] = [mean(r), stdev(r)];
    return r.map((v) => (v - m) / s);
  });
  const n = z[0].length;
  const ys = new Float64Array(n);
  return (w, withGrad = false) => {
    let [m2, m3, m4] = [0, 0, 0];
    for (let t = 0; t < n; t++) {
      let y = 0;
      for (let i = 0; i < w.length; i++) y += w[i] * z[i][t];
      ys[t] = y;
      m2 += y * y;
      m3 += y ** 3;
      m4 += y ** 4;
    }
    const out = { skew: m3 / n, kurt: m4 / n - 3 * (m2 / n) ** 2 };
    if (!withGrad) return out;
    // 비중을 조금 바꿀 때 두 값이 바뀌는 정도
    const [d2, d3, d4] = [0, 0, 0].map(() => Array(w.length).fill(0));
    for (let t = 0; t < n; t++) {
      for (let i = 0; i < w.length; i++) {
        d2[i] += ys[t] * z[i][t];
        d3[i] += ys[t] ** 2 * z[i][t];
        d4[i] += ys[t] ** 3 * z[i][t];
      }
    }
    return { ...out, dSkew: d3.map((v) => (3 * v) / n), dKurt: d4.map((v, i) => (4 * v) / n - (12 * (m2 / n) * d2[i]) / n) };
  };
}

/** 서로 독립인 자산의 왜도·첨도만 알 때 쓰는 꼬리 함수 */
export const independentTails = (skews, kurts) => (w) => ({
  skew: sum(w.map((x, i) => x ** 3 * skews[i])), kurt: sum(w.map((x, i) => x ** 4 * (kurts[i] - 3))),
  dSkew: w.map((x, i) => 3 * x * x * skews[i]), dKurt: w.map((x, i) => 4 * x ** 3 * (kurts[i] - 3))
});

/**
 * 자유에너지 F = −w·μ + B√(wΣw) − T할당·S할당 − T수익률·S수익률 을 가장 작게 하는 비중 (공매도 없음).
 * 두 온도에는 자산 변동성의 평균을 곱합니다. 논문의 할당 온도 예제(식 3.12·3.13·3.21)가 이 기준으로 맞습니다.
 * @param {(w, withGrad)=>{skew, kurt, dSkew, dKurt}} tails 비중을 받아 꼬리 모양과 그 기울기를 돌려주는 함수
 */
export function freeEnergyPortfolio({ mu, cov, B = 1, tAlloc = 0, tReturn = 0, tails = () => ({ skew: 0, kurt: 0 }) }) {
  const n = cov.length;
  need(B >= 0 && tAlloc >= 0 && tReturn >= 0, '온도와 위험 회피는 0 이상이어야 합니다');
  const scale = mean(cov.map((r, i) => Math.sqrt(r[i])));
  const F = (w) => {
    const entropy = -sum(w.map((x) => (x > 0 ? x * Math.log(x) : 0)));
    const { skew, kurt } = tReturn > 0 ? tails(w) : { skew: 0, kurt: 0 };
    return -sum(w.map((x, i) => x * mu[i])) + B * Math.sqrt(quadForm(cov, w)) - scale * (tAlloc * entropy - tReturn * (0.8 * skew ** 2 + 1.06 * kurt ** 2));
  };
  const slope = (w) => {
    const sw = matVec(cov, w);
    const vol = Math.sqrt(sum(w.map((x, i) => x * sw[i]))) || 1;
    const t = tReturn > 0 ? tails(w, true) : null;
    return w.map((x, i) => -mu[i] + (B * sw[i]) / vol + scale * (tAlloc * (Math.log(x) + 1) + (t ? tReturn * (1.6 * t.skew * t.dSkew[i] + 2.12 * t.kurt * t.dKurt[i]) : 0)));
  };
  const norm = (w) => {
    const s = sum(w);
    return w.map((x) => x / s);
  };
  const descend = (start) => {
    let w = start;
    let f = F(w);
    let step = 1 / scale;
    for (let it = 0; it < 1500 && step > 1e-9 / scale; it++) {
      const g = slope(w);
      const avg = sum(g.map((v, i) => v * w[i]));
      const next = norm(w.map((x, i) => Math.max(1e-12, x * Math.exp(Math.max(-2, Math.min(2, -step * (g[i] - avg)))))));
      const fn = F(next);
      if (fn < f) {
        const gain = f - fn;
        [w, f] = [next, fn];
        step *= 1.3;
        if (gain < 1e-13 * scale) break;
      } else step /= 2;
    }
    return { w, f };
  };
  // 수익률 온도가 있으면 골짜기가 여러 개일 수 있어 여러 곳에서 출발합니다.
  const starts = [Array(n).fill(1 / n)];
  if (tReturn > 0) for (let k = 0; k < n; k++) starts.push(norm(Array.from({ length: n }, (_, i) => (i === k ? 2 * n : 1))));
  const best = starts.map(descend).reduce((a, b) => (b.f < a.f ? b : a));
  const w = best.w.map((x) => (x < 1e-6 ? 0 : x));
  return { weights: w, freeEnergy: best.f, expected: sum(w.map((x, i) => x * mu[i])), volatility: Math.sqrt(quadForm(cov, w)), effective: Math.exp(-sum(w.map((x) => (x > 0 ? x * Math.log(x) : 0)))), ...tails(w) };
}

// ── [RB] 위험 척도를 바꾼 위험 예산 ──
export const RISK_METRICS = ['STD', 'VaR95', 'VaR99', 'ES95', 'ES99', 'EXP95'];

/** 비중 w에서 자산별 한계 위험. VaR·ES·기댓값분위는 정규 커널로 부드럽게 구합니다 (식 2–5). */
export function marginalRisk(series, w, metric) {
  const n = series[0].length;
  const loss = Array.from({ length: n }, (_, t) => -sum(w.map((x, i) => x * series[i][t])));
  if (metric === 'STD') {
    const m = mean(loss);
    const s = stdev(loss);
    return series.map((r) => {
      const mr = mean(r);
      return sum(r.map((v, t) => -(v - mr) * (loss[t] - m))) / (n - 1) / s;
    });
  }
  const level = Number(metric.slice(-2)) / 100;
  const h = 1.06 * stdev(loss) * n ** -0.2;
  const root = (f) => {
    let [lo, hi] = [Math.min(...loss) - 5 * h, Math.max(...loss) + 5 * h];
    for (let i = 0; i < 50; i++) {
      const mid = (lo + hi) / 2;
      if (f(mid) < 0) lo = mid;
      else hi = mid;
    }
    return (lo + hi) / 2;
  };
  let k;
  if (metric.startsWith('EXP')) {
    const e = root((x) => sum(loss.map((l) => (l > x ? -level * (l - x) : (1 - level) * (x - l)))));
    k = loss.map((l) => {
      const p = normCdf((l - e) / h);
      return level * p + (1 - level) * (1 - p);
    });
  } else {
    const v = root((x) => mean(loss.map((l) => normCdf((x - l) / h))) - level);
    k = loss.map((l) => (metric.startsWith('VaR') ? normPdf((l - v) / h) : normCdf((l - v) / h)));
  }
  const total = sum(k);
  return series.map((r) => -sum(r.map((x, t) => x * k[t])) / total);
}

/** 자산마다 위험 기여가 budget과 같아지는 비중 (식 1). gap은 남은 가장 큰 어긋남 */
export function riskBudget(series, { metric = 'STD', budget = null, maxIter = 500, tol = 1e-7 } = {}) {
  need(RISK_METRICS.includes(metric), '모르는 위험 척도입니다');
  const n = series.length;
  const b = budget ?? Array(n).fill(1 / n);
  let w = Array(n).fill(1 / n);
  let share = [];
  let gap = Infinity;
  for (let it = 0; it < maxIter; it++) {
    const g = marginalRisk(series, w, metric);
    const total = sum(g.map((v, i) => v * w[i]));
    need(total > 0, '위험이 0보다 커야 합니다');
    share = g.map((v, i) => (v * w[i]) / total);
    gap = Math.max(...share.map((s, i) => Math.abs(s - b[i])));
    if (gap < tol) break;
    const next = w.map((x, i) => x * Math.sqrt(Math.min(4, Math.max(0.25, share[i] > 0 ? b[i] / share[i] : 4))));
    const s = sum(next);
    w = next.map((x) => x / s);
  }
  return { weights: w, share, gap };
}

/** 위험 척도 여섯 가지의 비중과, 표준편차 기준에서 얼마나 옮겨야 하는지 (식 6의 ℓ₁) */
export function compareRiskBudgets(series) {
  const list = RISK_METRICS.map((metric) => ({ metric, ...riskBudget(series, { metric }) }));
  return list.map((x) => ({ ...x, moved: sum(x.weights.map((v, i) => Math.abs(v - list[0].weights[i]))) / 2 }));
}

/** 종가 기록에서 자유에너지 모형에 넣을 값 만들기 (하루 단위 → 1년 단위) */
export function returnsOf(stocks) {
  const series = stocks.map((s) => simpleReturns(s.p));
  return { series, cov: covMatrix(series).map((r) => r.map((v) => v * 252)) };
}
