import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as q from '../site/js/quant/index.js';

const close = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg ?? ''} ${a} ≠ ${b} (허용 ${tol})`);

test('정규분포: 알려진 값과 역함수', () => {
  close(q.normCdf(0), 0.5, 1e-15);
  close(q.normCdf(1), 0.8413447460685429, 1e-13);
  close(q.normCdf(-3), 0.0013498980316301, 1e-14);
  close(q.normCdf(1.959963984540054), 0.975, 1e-12);
  for (const x of [-6, -2.5, -0.3, 0.7, 2.2, 5]) close(q.normInv(q.normCdf(x)), x, 1e-7, `x=${x}`);
});

test('시간가치: NPV·IRR 왕복, 연금, 실효이율', () => {
  const flows = [-1000, 300, 400, 500];
  const r = q.irr(flows);
  close(q.npv(r, flows), 0, 1e-7);
  close(q.annuityPV(100, 0.05, 10), 772.1734929184817, 1e-9);
  close(q.annuityPV(100, 0, 10), 1000, 1e-12);
  close(q.effectiveAnnualRate(0.12, 12), 0.12682503013196977, 1e-12);
  close(q.effectiveAnnualRate(0.1, Infinity), Math.exp(0.1) - 1, 1e-15);
  close(q.realReturn(0.05, 0.02), 1.05 / 1.02 - 1, 1e-15);
  assert.throws(() => q.perpetuityPV(1, 0.03, 0.05), RangeError);
});

test('BSM: Hull의 고전 예제 수치 (S=42, K=40, r=10%, σ=20%, T=0.5)', () => {
  const p = { S: 42, K: 40, r: 0.1, sigma: 0.2, T: 0.5 };
  close(q.bsmPrice({ ...p, type: 'call' }), 4.7594, 5e-4);
  close(q.bsmPrice({ ...p, type: 'put' }), 0.8086, 5e-4);
});

test('BSM: 풋–콜 패리티 (배당 포함)', () => {
  const p = { S: 100, K: 95, T: 0.75, r: 0.04, q: 0.02, sigma: 0.3 };
  const call = q.bsmPrice({ ...p, type: 'call' });
  const put = q.bsmPrice({ ...p, type: 'put' });
  close(q.parityGap({ call, put, ...p }), 0, 1e-12);
});

test('그릭스: 해석해가 유한차분과 맞음', () => {
  const p = { S: 100, K: 105, T: 0.8, r: 0.03, q: 0.01, sigma: 0.25 };
  for (const type of ['call', 'put']) {
    const g = q.bsmGreeks({ ...p, type });
    const f = (over) => q.bsmPrice({ ...p, ...over, type });
    const h = 1e-4;
    close(g.delta, (f({ S: p.S + h }) - f({ S: p.S - h })) / (2 * h), 1e-6, `${type} delta`);
    close(g.gamma, (f({ S: p.S + h }) - 2 * f({}) + f({ S: p.S - h })) / (h * h), 1e-4, `${type} gamma`);
    close(g.vega, (f({ sigma: p.sigma + h }) - f({ sigma: p.sigma - h })) / (2 * h), 1e-5, `${type} vega`);
    close(g.rho, (f({ r: p.r + h }) - f({ r: p.r - h })) / (2 * h), 1e-5, `${type} rho`);
    close(g.theta, -(f({ T: p.T + h }) - f({ T: p.T - h })) / (2 * h), 1e-5, `${type} theta`);
  }
});

test('내재변동성: 가격에서 변동성을 되찾음, 범위 밖이면 NaN', () => {
  const p = { S: 100, K: 110, T: 0.5, r: 0.02, q: 0 };
  for (const sigma of [0.05, 0.2, 0.6, 1.5]) {
    for (const type of ['call', 'put']) {
      const price = q.bsmPrice({ ...p, sigma, type });
      close(q.impliedVolatility({ ...p, price, type }), sigma, 1e-7, `${type} σ=${sigma}`);
    }
  }
  assert.ok(Number.isNaN(q.impliedVolatility({ ...p, price: 150, type: 'call' })));
});

test('이항모형: 유럽형은 BSM으로 수렴, 미국형 풋 ≥ 유럽형, 무배당 미국형 콜 = 유럽형', () => {
  const p = { S: 50, K: 52, T: 2, r: 0.05, sigma: 0.3 };
  const bsmPut = q.bsmPrice({ ...p, type: 'put' });
  close(q.binomialPrice({ ...p, type: 'put', steps: 1000 }), bsmPut, 5e-3);
  const amPut = q.binomialPrice({ ...p, type: 'put', steps: 500, american: true });
  assert.ok(amPut > q.binomialPrice({ ...p, type: 'put', steps: 500 }));
  // Hull의 미국형 풋 예제(S=50,K=52,T=2,r=5%,σ=30%)는 단계 수가 많을수록 약 7.47 근처
  close(amPut, 7.47, 0.05);
  close(
    q.binomialPrice({ ...p, type: 'call', steps: 400, american: true }),
    q.binomialPrice({ ...p, type: 'call', steps: 400 }),
    1e-10
  );
});

test('몬테카를로: 같은 씨앗이면 같은 값, BSM과 표준오차 4배 안에서 일치', () => {
  const p = { S: 100, K: 100, T: 1, r: 0.03, sigma: 0.2, type: 'call', paths: 200000, seed: 7 };
  const a = q.monteCarloPrice(p);
  const b = q.monteCarloPrice(p);
  assert.equal(a.price, b.price);
  close(a.price, q.bsmPrice(p), 4 * a.stdError);
});

test('채권: 액면가 채권, 영이표 듀레이션, YTM 왕복, 볼록성 근사', () => {
  close(q.bondPrice({ couponRate: 0.05, years: 10, ytm: 0.05, freq: 2 }), 100, 1e-10);
  const zero = q.bondRisk({ couponRate: 0, years: 7, ytm: 0.04, freq: 1 });
  close(zero.macaulay, 7, 1e-12);
  const price = q.bondPrice({ couponRate: 0.06, years: 8, ytm: 0.071, freq: 2 });
  close(q.yieldToMaturity({ price, couponRate: 0.06, years: 8, freq: 2 }), 0.071, 1e-10);
  const base = { couponRate: 0.04, years: 15, ytm: 0.05, freq: 2 };
  const risk = q.bondRisk(base);
  const dy = 0.01;
  const actual = q.bondPrice({ ...base, ytm: base.ytm + dy }) / risk.price - 1;
  const approx = q.priceChangeApprox(risk, dy);
  close(approx, actual, 1e-3);
  assert.ok(Math.abs(approx - actual) < Math.abs(-risk.modified * dy - actual), '볼록성을 더하면 근사가 나아져야 함');
});

test('부트스트랩: 평평한 액면 수익률곡선이면 영이표 수익률도 평평', () => {
  const curve = q.bootstrapZeroCurve(Array(10).fill(0.05), 2);
  for (const pt of curve) close(pt.zeroRate, 2 * Math.log(1.025), 1e-12);
  close(q.forwardRate(0.03, 1, 0.04, 2), 0.05, 1e-15);
});

const mu = [0.08, 0.12, 0.15];
const cov = q.covFromCorr([0.15, 0.2, 0.3], [
  [1, 0.3, 0.2],
  [0.3, 1, 0.5],
  [0.2, 0.5, 1]
]);

test('역행렬: A·A⁻¹ = I', () => {
  const inv = q.inverse(cov);
  cov.forEach((row, i) =>
    inv[0].forEach((_, j) => close(row.reduce((acc, a, k) => acc + a * inv[k][j], 0), i === j ? 1 : 0, 1e-12))
  );
  assert.throws(() => q.inverse([[1, 2], [2, 4]]), RangeError);
});

test('마코위츠: 최소분산은 합이 1이고 어떤 단일 자산보다 분산이 작음', () => {
  const w = q.minVariance(cov);
  close(w.reduce((a, b) => a + b, 0), 1, 1e-12);
  const { vol } = q.portfolioStats(w, mu, cov);
  cov.forEach((row, i) => assert.ok(vol < Math.sqrt(row[i])));
  const frontier = q.efficientFrontier(mu, cov, { points: 15 });
  for (const p of frontier) assert.ok(p.vol >= vol - 1e-12);
});

test('마코위츠: 목표수익률 달성, 접점 포트폴리오의 샤프가 가장 큼', () => {
  const w = q.frontierWeights(mu, cov, 0.11);
  close(q.portfolioStats(w, mu, cov).ret, 0.11, 1e-12);
  const rf = 0.03;
  const t = q.portfolioStats(q.tangency(mu, cov, rf), mu, cov);
  const sharpeT = (t.ret - rf) / t.vol;
  for (const p of q.efficientFrontier(mu, cov, { points: 40 })) assert.ok((p.ret - rf) / p.vol <= sharpeT + 1e-12);
});

test('CAPM: 잡음 없는 자료에서 베타와 알파를 정확히 되찾음', () => {
  const rand = q.seededRandom(3);
  const m = Array.from({ length: 120 }, () => (rand() - 0.5) * 0.1);
  const a = m.map((r) => 0.001 + 0.002 + 1.3 * (r - 0.002));
  const res = q.regressCapm(a, m, 0.002);
  close(res.beta, 1.3, 1e-10);
  close(res.alpha, 0.001, 1e-12);
  close(res.rSquared, 1, 1e-10);
  close(q.capmExpectedReturn({ rf: 0.03, beta: 1.2, marketReturn: 0.08 }), 0.09, 1e-15);
});

test('성과지표: 최대 낙폭, 샤프·소르티노 부호', () => {
  const dd = q.maxDrawdown([100, 120, 90, 130, 104]);
  close(dd.maxDrawdown, -0.25, 1e-15);
  assert.deepEqual([dd.peakIndex, dd.troughIndex], [1, 2]);
  const rets = [0.01, -0.005, 0.012, 0.003, -0.002, 0.008];
  assert.ok(q.sharpeRatio(rets) > 0);
  assert.ok(q.sortinoRatio(rets) > q.sharpeRatio(rets));
  close(q.wealthIndex([0.1, -0.1]).at(-1), 0.99, 1e-15);
});

test('가치평가: 고든, 2단계 DDM, DCF, 잔여이익의 서로 맞물리는 성질', () => {
  close(q.gordonGrowth({ d1: 2, k: 0.1, g: 0.05 }), 40, 1e-12);
  // 두 단계 성장률이 같으면 고든과 같아야 함
  close(q.twoStageDdm({ d0: 2, k: 0.1, g1: 0.04, n: 5, g2: 0.04 }).value, q.gordonGrowth({ d1: 2.08, k: 0.1, g: 0.04 }), 1e-10);
  // 현금흐름이 처음부터 g로 자라면 DCF = CF1/(r−g)
  const cfs = Array.from({ length: 6 }, (_, i) => 100 * 1.03 ** i);
  close(q.dcf({ cashflows: cfs, discountRate: 0.09, terminalGrowth: 0.03 }).value, 100 / 0.06, 1e-8);
  // ROE가 요구수익률과 같으면 가치는 장부가치
  close(q.residualIncome({ bookValue: 50, roe: [0.1, 0.1, 0.1], k: 0.1, payout: 0.4, terminalGrowth: 0.02 }).value, 50, 1e-12);
  close(q.wacc({ equity: 60, debt: 40, costOfEquity: 0.1, costOfDebt: 0.05, taxRate: 0.25 }), 0.075, 1e-15);
  close(q.equityPerShare({ enterpriseValue: 1000, netDebt: 200, shares: 40 }), 20, 1e-15);
  assert.throws(() => q.gordonGrowth({ d1: 1, k: 0.05, g: 0.05 }), RangeError);
});

test('위험: 역사적 VaR·CVaR, 정규 VaR', () => {
  const rets = Array.from({ length: 100 }, (_, i) => (i - 50) / 1000); // -0.05 … 0.049
  close(q.historicalVaR(rets, 0.95), 0.045, 1e-15);
  close(q.historicalCVaR(rets, 0.95), 0.048, 1e-12);
  const pv = q.parametricVaR(rets, 0.99);
  const pc = q.parametricCVaR(rets, 0.99);
  assert.ok(pc > pv && pv > 0);
});

test('GBM 경로: 씨앗 재현성과 로그수익률 평균', () => {
  const a = q.gbmPaths({ s0: 100, mu: 0.05, sigma: 0.2, t: 1, steps: 12, paths: 3, seed: 11 });
  const b = q.gbmPaths({ s0: 100, mu: 0.05, sigma: 0.2, t: 1, steps: 12, paths: 3, seed: 11 });
  assert.deepEqual(a, b);
  const many = q.gbmPaths({ s0: 1, mu: 0.05, sigma: 0.2, t: 1, steps: 1, paths: 20000, seed: 5 });
  const lr = many.map((p) => Math.log(p[1]));
  close(q.mean(lr), 0.05 - 0.02, 4 * (0.2 / Math.sqrt(20000)));
});
