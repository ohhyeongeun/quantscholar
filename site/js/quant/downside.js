// 하방 위험·동조화 지표: 하락장에서만 따로 재는 베타·상관·꼬리 의존성, 상승·하락 포착률, 회복 기간,
// 유효 종목 수, 분산 비율, 사건 연구.
// 참고: Ang & Chen (2002) 비대칭 상관, Longin & Solnik (2001) 극단 상관, Bawa & Lindenberg (1977) 하방 베타,
// Meucci (2009) 유효 종목 수, Choueifaty & Coignard (2008) 분산 비율, MacKinlay (1997) 사건 연구.

import { correlation, covariance, mean, variance } from './math.js';
import { matVec, quadForm } from './linalg.js';
import { ols } from './stats.js';

function pairCheck(a, b) {
  if (a.length !== b.length) throw new RangeError('두 수익률 배열의 길이가 같아야 합니다');
  if (a.length < 3) throw new RangeError('자료가 너무 적습니다');
}

/** 하방 베타: 벤치마크 수익률이 threshold보다 낮은 날만으로 잰 민감도 (Bawa–Lindenberg 꼴) */
export function downsideBeta(returns, benchmark, threshold = 0) {
  pairCheck(returns, benchmark);
  const idx = benchmark.map((b, i) => (b < threshold ? i : -1)).filter((i) => i >= 0);
  if (idx.length < 3) return { beta: NaN, n: idx.length };
  const r = idx.map((i) => returns[i]);
  const m = idx.map((i) => benchmark[i]);
  return { beta: covariance(r, m) / variance(m), n: idx.length };
}

/** 상승·하락 포착률: 벤치마크가 오른(내린) 날 평균 수익 ÷ 벤치마크 평균 수익 */
export function captureRatios(returns, benchmark) {
  pairCheck(returns, benchmark);
  const up = [];
  const down = [];
  benchmark.forEach((b, i) => (b > 0 ? up : b < 0 ? down : null)?.push(i));
  const ratio = (idx) => (idx.length ? mean(idx.map((i) => returns[i])) / mean(idx.map((i) => benchmark[i])) : NaN);
  return { up: ratio(up), down: ratio(down), upDays: up.length, downDays: down.length };
}

/** 회복 기간: 가치 곡선이 직전 고점 아래 머문 가장 긴 구간(기간 수)과 아직 회복 중인지 */
export function timeUnderWater(values) {
  let peak = values[0];
  let start = 0;
  let longest = 0;
  let from = 0;
  for (let i = 1; i < values.length; i++) {
    if (values[i] >= peak) {
      peak = values[i];
      start = i;
    } else if (i - start > longest) {
      longest = i - start;
      from = start;
    }
  }
  return { periods: longest, startIndex: from, recovered: values.at(-1) >= peak };
}

/** 조건부 상관: 벤치마크가 하위 q 분위인 날과 나머지 날의 상관을 따로 계산 (Ang–Chen 꼴의 단순판) */
export function conditionalCorrelation(a, b, benchmark = b, q = 0.2) {
  pairCheck(a, b);
  pairCheck(a, benchmark);
  const cut = [...benchmark].sort((x, y) => x - y)[Math.max(0, Math.floor(q * benchmark.length) - 1)];
  const lo = [];
  const hi = [];
  benchmark.forEach((m, i) => (m <= cut ? lo : hi).push(i));
  const corr = (idx) => (idx.length >= 3 ? correlation(idx.map((i) => a[i]), idx.map((i) => b[i])) : NaN);
  return { all: correlation(a, b), down: corr(lo), rest: corr(hi), downDays: lo.length, cutoff: cut };
}

/**
 * 하방 꼬리 의존성의 경험적 추정: P(A가 자기 하위 q 분위 | B가 자기 하위 q 분위).
 * 두 자산이 독립이면 대략 q, 완전히 같이 움직이면 1에 가깝습니다.
 */
export function lowerTailDependence(a, b, q = 0.05) {
  pairCheck(a, b);
  const k = Math.max(1, Math.floor(q * a.length));
  const qa = [...a].sort((x, y) => x - y)[k - 1];
  const qb = [...b].sort((x, y) => x - y)[k - 1];
  let both = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i++) {
    if (b[i] <= qb) {
      nb++;
      if (a[i] <= qa) both++;
    }
  }
  return { lambda: nb ? both / nb : NaN, independentBaseline: k / a.length, tailDays: nb };
}

/** 유효 종목 수: 비중 제곱합의 역수(허핀달 역수). 균등 n종목이면 n */
export function effectiveNumber(weights) {
  const s = weights.reduce((acc, w) => acc + w, 0);
  if (!(s > 0)) throw new RangeError('비중의 합이 0보다 커야 합니다');
  return 1 / weights.reduce((acc, w) => acc + (w / s) ** 2, 0);
}

/** 분산 비율: Σ wᵢσᵢ ÷ σ_p. 1이면 분산 효과 없음, 클수록 큼 */
export function diversificationRatio(weights, cov) {
  const vols = cov.map((row, i) => Math.sqrt(row[i]));
  const num = weights.reduce((acc, w, i) => acc + w * vols[i], 0);
  return num / Math.sqrt(quadForm(cov, weights));
}

/**
 * 사건 연구(시장모형): 사건 전 추정 구간으로 αβ를 구하고, 사건 창의 비정상 수익(AR)과 누적(CAR)을 계산.
 * events: 사건이 일어난 인덱스 배열. window: [시작, 끝] (사건일 0 기준, 예: [-5, 10]).
 * 반환하는 tStat은 사건 간 CAR 평균의 단순 t값입니다(사건끼리 독립이라는 가정).
 */
export function eventStudy(returns, market, events, { estimation = 120, gap = 10, window = [-5, 10] } = {}) {
  pairCheck(returns, market);
  const [w0, w1] = window;
  const cars = [];
  const paths = [];
  const skipped = [];
  for (const e of events) {
    const estEnd = e + w0 - gap;
    const estStart = estEnd - estimation;
    if (estStart < 0 || e + w1 >= returns.length) {
      skipped.push(e);
      continue;
    }
    const y = returns.slice(estStart, estEnd);
    const x = market.slice(estStart, estEnd).map((v) => [v]);
    const fit = ols(y, x);
    const [alpha, beta] = fit.beta;
    let car = 0;
    const path = [];
    for (let t = w0; t <= w1; t++) {
      car += returns[e + t] - (alpha + beta * market[e + t]);
      path.push(car);
    }
    cars.push(car);
    paths.push(path);
  }
  const n = cars.length;
  const avg = n ? mean(cars) : NaN;
  const sd = n > 1 ? Math.sqrt(variance(cars)) : NaN;
  const meanPath = n ? paths[0].map((_, j) => mean(paths.map((p) => p[j]))) : [];
  return { n, skipped, cars, meanCAR: avg, tStat: n > 1 ? avg / (sd / Math.sqrt(n)) : NaN, meanPath, window };
}

/** 위험 기여 비중 (합이 1). 비중이 아니라 실제 위험을 누가 차지하는지 */
export function riskShares(weights, cov) {
  const m = matVec(cov, weights);
  const total = quadForm(cov, weights);
  return weights.map((w, i) => (w * m[i]) / total);
}
