// 시계열 예측: 자기회귀(AR) 모형. BIS가 공개한 BISTRO(Apache-2.0)처럼 "모형을 따로 맞추지 않고 어느 지표에나 쓰는 기본 예측"을 목표로 하지만,
// BISTRO의 트랜스포머 모형이나 코드를 쓰지 않고 교과서의 Box–Jenkins 방식으로 새로 만들었습니다.
//   1) ADF 검정으로 단위근이 있어 보이면 한 번 차분합니다.
//   2) AR(1)~AR(p) 중 AIC가 가장 작은 것을 고릅니다.
//   3) 반복 예측하고, ψ 가중치로 80%·95% 예측 구간을 만듭니다.
//   4) 최근 구간에서 "마지막 값 그대로" 예측(랜덤워크)과 오차를 비교해 쓸모를 보여 줍니다.
import { adfTest, ols } from './stats.js';

const Z80 = 1.2815515655446004;
const Z95 = 1.959963984540054;
const diff = (xs) => xs.slice(1).map((v, i) => v - xs[i]);

function design(z, p, start) {
  const y = [];
  const X = [];
  for (let t = start; t < z.length; t++) {
    y.push(z[t]);
    X.push(Array.from({ length: p }, (_, i) => z[t - 1 - i]));
  }
  return { y, X };
}

/** AR(p)를 맞춥니다. 같은 표본(start = maxP)에서 비교할 수 있게 시작점을 받습니다. */
export function fitAr(z, p, start = p) {
  const { y, X } = design(z, p, start);
  const fit = ols(y, X);
  const n = y.length;
  const ssr = fit.residuals.reduce((a, e) => a + e * e, 0);
  return { p, c: fit.beta[0], phi: fit.beta.slice(1), sigma: Math.sqrt(ssr / Math.max(1, n - p - 1)), aic: n * Math.log(ssr / n || 1e-300) + 2 * (p + 1), n };
}

export function selectAr(z, maxP = 4) {
  const top = Math.max(1, Math.min(maxP, Math.floor((z.length - 2) / 4)));
  let best = null;
  for (let p = 1; p <= top; p++) {
    const f = fitAr(z, p, top);
    if (!best || f.aic < best.aic) best = f;
  }
  return fitAr(z, best.p);
}

/** ψ 가중치 (ψ0 = 1) */
export function psiWeights(phi, h) {
  const psi = [1];
  for (let j = 1; j < h; j++) {
    let s = 0;
    for (let i = 0; i < phi.length; i++) if (j - 1 - i >= 0) s += phi[i] * psi[j - 1 - i];
    psi.push(s);
  }
  return psi;
}

function pathMean(z, model, h) {
  const hist = z.slice(-model.p);
  const out = [];
  for (let j = 0; j < h; j++) {
    let v = model.c;
    for (let i = 0; i < model.p; i++) v += model.phi[i] * hist[hist.length - 1 - i];
    hist.push(v);
    out.push(v);
  }
  return out;
}

function core(xs, { h, maxP, d }) {
  const z = d ? diff(xs) : xs;
  const model = selectAr(z, maxP);
  const mz = pathMean(z, model, h);
  let psi = psiWeights(model.phi, h);
  let mean = mz;
  if (d) {
    let level = xs[xs.length - 1];
    mean = mz.map((v) => (level += v));
    let acc = 0;
    psi = psi.map((v) => (acc += v));
  }
  let cum = 0;
  const se = psi.map((v) => model.sigma * Math.sqrt((cum += v * v)));
  return { model, mean, se };
}

/**
 * values: 숫자 배열(오래된 것 → 최근). 돌려주는 값: 예측과 구간, 고른 모형, 랜덤워크 대비 오차 비율.
 * 표본이 짧으면(24개 미만) null.
 */
export function forecastSeries(values, { h = 12, maxP = 4, window = 300, backtest = 24 } = {}) {
  const xs = values.filter((v) => Number.isFinite(v)).slice(-window);
  if (xs.length < 24) return null;
  let d = 1;
  try {
    d = adfTest(xs, 1).rejectAt5 ? 0 : 1;
  } catch {}
  const { model, mean, se } = core(xs, { h, maxP, d });
  // 최근 구간 되짚어 보기: 각 시점에서 h걸음 앞까지 예측해 실제와 비교합니다.
  let errAr = 0;
  let errRw = 0;
  let count = 0;
  const origins = Math.min(backtest, Math.floor(xs.length / 4));
  for (let k = origins; k >= 1; k--) {
    const end = xs.length - k;
    if (end < 20) continue;
    const train = xs.slice(0, end);
    const steps = Math.min(h, xs.length - end);
    try {
      const f = core(train, { h: steps, maxP, d });
      for (let j = 0; j < steps; j++) {
        errAr += Math.abs(f.mean[j] - xs[end + j]);
        errRw += Math.abs(train[train.length - 1] - xs[end + j]);
        count++;
      }
    } catch {}
  }
  return {
    d,
    p: model.p,
    sigma: model.sigma,
    mean,
    lo80: mean.map((m, j) => m - Z80 * se[j]),
    hi80: mean.map((m, j) => m + Z80 * se[j]),
    lo95: mean.map((m, j) => m - Z95 * se[j]),
    hi95: mean.map((m, j) => m + Z95 * se[j]),
    skill: count ? { maeAr: errAr / count, maeNaive: errRw / count, ratio: errRw ? errAr / errRw : null, n: count } : null
  };
}

/** 날짜 문자열 목록에서 다음 h개 날짜를 짐작합니다(월·분기·연은 달력으로, 그 밖에는 평균 간격으로). */
export function futureDates(dates, h) {
  const t = dates.slice(-13).map((d) => Date.parse(d));
  const gaps = t.slice(1).map((v, i) => (v - t[i]) / 86400000).sort((a, b) => a - b);
  const g = gaps[Math.floor(gaps.length / 2)] ?? 30;
  const months = g >= 27 && g <= 32 ? 1 : g >= 88 && g <= 93 ? 3 : g >= 360 && g <= 370 ? 12 : 0;
  const last = new Date(t[t.length - 1]);
  return Array.from({ length: h }, (_, j) => {
    const d = new Date(last);
    if (months) d.setUTCMonth(d.getUTCMonth() + months * (j + 1));
    else d.setUTCDate(d.getUTCDate() + Math.round(g * (j + 1)));
    return d.toISOString().slice(0, 10);
  });
}
