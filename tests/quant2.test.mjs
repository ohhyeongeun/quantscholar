// 0.2.0에서 더한 엔진(통계·시계열, 백테스트, 팩터, 자산배분, 선물, 위험)의 시험.
// 기대값은 알려진 표값·해석해·모의 자료의 참값과 비교합니다.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as Q from '../site/js/quant/index.js';

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg ?? ''} ${a} vs ${b}`);
const normals = (n, seed = 1) => {
  const z = Q.gaussianSampler(Q.seededRandom(seed));
  return Array.from({ length: n }, z);
};

test('카이제곱 분포: 표값 (자유도 1의 3.841, 자유도 10의 18.307이 95%)', () => {
  near(Q.chiSquareCdf(3.841, 1), 0.95, 5e-4);
  near(Q.chiSquareCdf(18.307, 10), 0.95, 5e-4);
  near(Q.gammaP(1, 2), 1 - Math.exp(-2), 1e-8);
});

test('정규 표본: 왜도·초과첨도 0 근처, 자크–베라가 기각하지 않음', () => {
  const x = normals(5000, 3);
  near(Q.skewness(x), 0, 0.08);
  near(Q.excessKurtosis(x), 0, 0.15);
  assert.ok(Q.jarqueBera(x).pValue > 0.05);
  const t = x.map((v) => v ** 3); // 꼬리가 두꺼운 자료는 기각
  assert.ok(Q.jarqueBera(t).pValue < 1e-6);
});

test('OLS: 알려진 계수를 되찾고, 뉴이–웨스트 표준오차도 계산', () => {
  const e = normals(800, 5);
  const x1 = normals(800, 6);
  const x2 = normals(800, 7);
  const y = x1.map((v, i) => 0.5 + 2 * v - 1 * x2[i] + 0.3 * e[i]);
  const X = x1.map((v, i) => [v, x2[i]]);
  const r = Q.ols(y, X);
  near(r.beta[0], 0.5, 0.03);
  near(r.beta[1], 2, 0.03);
  near(r.beta[2], -1, 0.03);
  assert.ok(r.r2 > 0.97);
  const nw = Q.ols(y, X, { neweyWestLags: 5 });
  assert.ok(nw.se.every((s) => s > 0 && Number.isFinite(s)));
});

test('스피어만 순위상관: 단조 관계면 1', () => {
  near(Q.spearman([1, 2, 3, 4, 5], [1, 4, 9, 16, 25]), 1, 1e-12);
  near(Q.spearman([1, 2, 3], [3, 2, 1]), -1, 1e-12);
});

test('ADF: AR(0.5)는 단위근을 기각, 랜덤워크는 기각 못 함 (대체로)', () => {
  const e = normals(1000, 11);
  const ar = [0];
  for (let i = 1; i < e.length; i++) ar.push(0.5 * ar[i - 1] + e[i]);
  const rw = [0];
  for (let i = 1; i < e.length; i++) rw.push(rw[i - 1] + e[i]);
  const a = Q.adfTest(ar, 1);
  assert.ok(a.rejectAt5, `AR stat ${a.stat}`);
  near(a.halfLife, Math.log(0.5) / Math.log(0.5), 0.5); // 반감기 1기간
  assert.ok(!Q.adfTest(rw, 1).rejectAt5);
});

test('륭–박스: 백색잡음은 통과, AR(1) 수익률은 자기상관을 잡음', () => {
  const e = normals(1000, 13);
  assert.ok(Q.ljungBox(e, 10).pValue > 0.05);
  const ar = [0];
  for (let i = 1; i < e.length; i++) ar.push(0.4 * ar[i - 1] + e[i]);
  assert.ok(Q.ljungBox(ar, 10).pValue < 1e-6);
});

test('GARCH(1,1): 모의 자료의 모수를 대략 되찾음', () => {
  const z = normals(4000, 17);
  const [w, a, b] = [0.00001, 0.08, 0.9];
  let s2 = w / (1 - a - b);
  const r = [];
  for (const zi of z) {
    const x = Math.sqrt(s2) * zi;
    r.push(x);
    s2 = w + a * x * x + b * s2;
  }
  const g = Q.garch11(r);
  near(g.alpha, a, 0.04);
  near(g.beta, b, 0.05);
  assert.ok(g.persistence < 1);
  near(g.longRunVol, Math.sqrt(w / (1 - a - b)), 0.003);
  assert.ok(g.forecast(500) - g.longRunVol < 1e-3); // 멀리 보면 장기 변동성으로
});

test('EWMA 변동성: 일정한 크기 수익률이면 그 크기', () => {
  near(Q.ewmaVolatility(Array.from({ length: 300 }, (_, i) => (i % 2 ? 0.01 : -0.01))).at(-1), 0.01, 1e-6);
});

test('백테스트: 계속 보유 = 가격 비율, 비중 0 = 현금 금리, 미래 정보 없음', () => {
  const p = [100, 110, 99, 120, 132];
  const bh = Q.backtest(p, Q.strategies.buyAndHold(p), { periodsPerYear: 4 });
  near(bh.equity.at(-1), 1.32, 1e-12);
  const cash = Q.backtest(p, p.map(() => 0), { periodsPerYear: 4, rfPerYear: 0.04 });
  near(cash.equity.at(-1), 1.01 ** 4, 1e-12);
  // 마지막 날에만 사는 신호는 아무 수익도 못 냄 (다음 날 수익률이 없으므로)
  const late = Q.backtest(p, [0, 0, 0, 0, 1], { periodsPerYear: 4 });
  near(late.equity.at(-1), 1, 1e-12);
  // 비용은 비중 변화량에 비례해 그 기간 수익률에서 뺌 (처음 0→1 매수 한 번)
  const c = Q.backtest(p, [1, 1, 1, 1, 1], { cost: 0.01, periodsPerYear: 4 });
  near(c.equity.at(-1), (1.09 / 1.1) * 1.32, 1e-12);
  assert.equal(c.trades, 1);
});

test('이동평균과 전략 신호의 길이·값', () => {
  assert.deepEqual(Q.sma([1, 2, 3, 4], 2), [null, 1.5, 2.5, 3.5]);
  const p = Array.from({ length: 200 }, (_, i) => 100 + i); // 꾸준한 상승
  const w = Q.strategies.smaCrossover(p, { fast: 5, slow: 20 });
  assert.equal(w.length, p.length);
  assert.equal(w.at(-1), 1);
  assert.equal(Q.strategies.momentum(p, { lookback: 10 }).at(-1), 1);
});

test('성과 요약: 최대낙폭과 샤프', () => {
  const s = Q.performanceSummary([0.1, -0.5, 0.2], { periodsPerYear: 3 });
  near(s.maxDrawdown, -0.5, 1e-12);
  near(s.totalReturn, 1.1 * 0.5 * 1.2 - 1, 1e-12);
});

test('워크포워드: 표본 밖 구간만 이어 붙여 결과를 냄', () => {
  const p = Q.gbmPaths({ s0: 100, mu: 0.05, sigma: 0.2, t: 3, steps: 750, paths: 1, seed: 2 })[0];
  const wf = Q.walkForward(p, Q.strategies.smaCrossover, [{ fast: 10, slow: 50 }, { fast: 20, slow: 100 }], { train: 250, test: 100 });
  assert.ok(wf.returns.length > 0 && wf.returns.length <= p.length - 250);
  assert.ok(wf.chosen.length >= 4 && wf.chosen.every((w) => w.params));
});

test('팩터: 점수가 미래수익률 순서와 같으면 IC=1, 롱숏은 양수', () => {
  const periods = 12;
  const scores = [];
  const fwd = [];
  for (let t = 0; t < periods; t++) {
    const s = Array.from({ length: 50 }, (_, i) => i + t * 0.1);
    scores.push(s);
    fwd.push(s.map((v) => v / 1000));
  }
  const r = Q.factorReport(scores, fwd, { q: 5 });
  near(r.icMean, 1, 1e-12);
  assert.ok(r.longShortMean > 0);
  assert.equal(r.quantileMeans.length, 5);
  assert.ok(Q.winsorize([1, 2, 3, 4, 5, 6, 7, 8, 9, 100], 0.2).at(-1) < 100);
});

test('팩터 회귀: 시장 베타와 알파를 되찾음', () => {
  const m = normals(500, 21).map((v) => v * 0.01);
  const e = normals(500, 22).map((v) => v * 0.002);
  const y = m.map((v, i) => 0.0005 + 1.2 * v + e[i]);
  const r = Q.factorRegression(y, { MKT: m });
  near(r.betas.MKT ?? r.beta[1], 1.2, 0.03);
});

test('자산배분: 위험균형은 위험 기여도가 같고, 변동성 역가중·공매도 없는 최소분산', () => {
  const vols = [0.1, 0.2, 0.3];
  const corr = [
    [1, 0.3, 0.1],
    [0.3, 1, 0.4],
    [0.1, 0.4, 1]
  ];
  const cov = Q.covFromCorr(vols, corr);
  const rp = Q.riskParity(cov);
  const rc = Q.riskContributions(rp, cov);
  const share = rc.map((c) => c / rc.reduce((a, b) => a + b, 0));
  share.forEach((s) => near(s, 1 / 3, 1e-6));
  near(rp.reduce((a, b) => a + b, 0), 1, 1e-12);

  const iv = Q.inverseVolatility(vols);
  near(iv[0] / iv[1], 2, 1e-12);

  const lo = Q.minVarianceLongOnly(cov);
  assert.ok(lo.every((w) => w >= -1e-12));
  near(lo.reduce((a, b) => a + b, 0), 1, 1e-9);
  const un = Q.minVariance(cov);
  if (un.every((w) => w >= 0)) un.forEach((w, i) => near(lo[i], w, 1e-5));
  // 무조건 공매도가 나오는 경우: 상관이 높고 변동성 차이가 크면 비싼 자산 비중이 0
  const cov2 = Q.covFromCorr([0.1, 0.3], [
    [1, 0.9],
    [0.9, 1]
  ]);
  assert.ok(Q.minVariance(cov2)[1] < 0);
  near(Q.minVarianceLongOnly(cov2)[1], 0, 1e-9);
});

test('블랙–리터만: 견해가 없거나 균형과 같으면 시장 비중으로 돌아옴', () => {
  const cov = Q.covFromCorr([0.15, 0.2], [
    [1, 0.5],
    [0.5, 1]
  ]);
  const mw = [0.6, 0.4];
  const pi = Q.matVec(cov, mw).map((v) => 2.5 * v);
  const r = Q.blackLitterman({ cov, marketWeights: mw, P: [[1, 0]], Q: [pi[0]] });
  r.posterior.forEach((v, i) => near(v, pi[i], 1e-9));
  r.weights.forEach((w, i) => near(w, mw[i], 1e-9));
  // 자산1을 더 좋게 보면 자산1 비중이 늘어남
  const up = Q.blackLitterman({ cov, marketWeights: mw, P: [[1, 0]], Q: [pi[0] + 0.05] });
  assert.ok(up.weights[0] > mw[0]);
});

test('켈리 비율 = (μ − r) / σ²', () => {
  near(Q.kellyFraction(0.08, 0.2, 0.02), 1.5, 1e-12);
});

test('위험: 코니시–피셔·몬테카를로가 정규 VaR와 맞고, 구성요소 VaR 합 = 전체', () => {
  const r = normals(20000, 31).map((v) => 0.0005 + 0.01 * v);
  near(Q.cornishFisherVaR(r, 0.99), Q.parametricVaR(r, 0.99), 6e-4);
  const mc = Q.monteCarloVaR({ mu: 0.0005, sigma: 0.01, confidence: 0.99 });
  near(mc.var, -(0.0005 + 0.01 * Q.normInv(0.01)), 3e-4);
  assert.ok(mc.cvar > mc.var);
  const cov = Q.covFromCorr([0.1, 0.2], [
    [1, 0.3],
    [0.3, 1]
  ]);
  const cv = Q.componentVaR([0.5, 0.5], cov, 0.95);
  near(cv.component.reduce((a, b) => a + b, 0), cv.total, 1e-12);
  const st = Q.stressTest([0.6, 0.4], { '주가 −20%': [-0.2, 0.02] });
  near(st['주가 −20%'], -0.112, 1e-12);
});

test('선물: 보유비용 선도가격, 블랙76 = BSM, 최소분산 헤지비율', () => {
  near(Q.forwardPrice({ S: 100, r: 0.05, T: 1 }), 100 * Math.exp(0.05), 1e-9);
  const F = 105;
  const b = Q.black76({ F, K: 100, r: 0.03, sigma: 0.2, T: 1, type: 'call' });
  const s = Q.bsmPrice({ S: F * Math.exp(-0.03), K: 100, r: 0.03, sigma: 0.2, T: 1, type: 'call' });
  near(b.price ?? b, s.price ?? s, 1e-9);
  const fut = normals(300, 41);
  const spot = fut.map((v) => 0.8 * v);
  const h = Q.minVarianceHedgeRatio(spot, fut);
  near(h.ratio, 0.8, 1e-9);
  near(h.effectiveness, 1, 1e-9);
});
