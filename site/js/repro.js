// 고전 논문 재현표. 논문의 핵심 성질을 이 저장소의 엔진으로 바로 계산해 확인합니다.
// 논문의 실증 결과(그 시절 자료로 낸 숫자)를 재현한 것이 아니라, 모형의 수학적 성질과 알려진 값을 확인하는 것입니다.
// 화면(papers-view.js)과 시험(tests/repro.test.mjs)이 같은 목록을 씁니다.
import * as Q from './quant/index.js';

const opt = { S: 100, K: 100, T: 1, r: 0.05, sigma: 0.2 };
const COV = [
  [0.04, 0.006, 0.01],
  [0.006, 0.09, 0.012],
  [0.01, 0.012, 0.0225]
];
const sample = (n, seed, sd = 0.01) => {
  const z = Q.gaussianSampler(Q.seededRandom(seed));
  return Array.from({ length: n }, () => sd * z());
};
const spread = (xs) => Math.max(...xs) - Math.min(...xs);

// expect ± tol 안에 들어오면 확인됨
export const REPRO = [
  {
    id: 'bs73', authors: 'Black, F. & Scholes, M.', year: 1973, title: 'The Pricing of Options and Corporate Liabilities', doi: '10.1086/260062',
    claim: 'S=K=100, 1년, 금리 5%, 변동성 20%인 콜옵션 값', file: 'options.js', fn: 'bsmPrice',
    run: () => Q.bsmPrice({ ...opt, type: 'call' }), expect: 10.450584, tol: 1e-5
  },
  {
    id: 'merton73', authors: 'Merton, R. C.', year: 1973, title: 'Theory of Rational Option Pricing', doi: '10.2307/3003143',
    claim: '배당이 있을 때 풋–콜 패리티의 어긋남이 0', file: 'options.js', fn: 'parityGap',
    run: () => {
      const o = { ...opt, q: 0.03 };
      return Q.parityGap({ ...o, call: Q.bsmPrice({ ...o, type: 'call' }), put: Q.bsmPrice({ ...o, type: 'put' }) });
    }, expect: 0, tol: 1e-9
  },
  {
    id: 'crr79', authors: 'Cox, J., Ross, S. & Rubinstein, M.', year: 1979, title: 'Option Pricing: A Simplified Approach', doi: '10.1016/0304-405X(79)90015-1',
    claim: '이항모형을 1,000단계로 늘리면 블랙–숄즈 값에 가까워짐(차이)', file: 'options.js', fn: 'binomialPrice',
    run: () => Q.binomialPrice({ ...opt, type: 'call', steps: 1000 }) - Q.bsmPrice({ ...opt, type: 'call' }), expect: 0, tol: 0.005
  },
  {
    id: 'mk52', authors: 'Markowitz, H.', year: 1952, title: 'Portfolio Selection', doi: '10.1111/j.1540-6261.1952.tb01525.x',
    claim: '최소분산 포트폴리오에서는 모든 자산의 한계 위험이 같음(최대−최소)', file: 'portfolio.js', fn: 'minVariance',
    run: () => {
      const w = weightsOf(Q.minVariance(COV));
      return spread(COV.map((row) => row.reduce((a, c, j) => a + c * w[j], 0)));
    }, expect: 0, tol: 1e-10
  },
  {
    id: 'sharpe64', authors: 'Sharpe, W. F.', year: 1964, title: 'Capital Asset Prices: A Theory of Market Equilibrium under Conditions of Risk', doi: '10.1111/j.1540-6261.1964.tb02865.x',
    claim: '베타 1.3으로 만든 수익률에서 회귀로 되찾은 베타', file: 'portfolio.js', fn: 'regressCapm',
    run: () => {
      const m = sample(3000, 11);
      const e = sample(3000, 12, 0.005);
      return Q.regressCapm(m.map((x, i) => 1.3 * x + e[i]), m).beta;
    }, expect: 1.3, tol: 0.03
  },
  {
    id: 'ru00', authors: 'Rockafellar, R. T. & Uryasev, S.', year: 2000, title: 'Optimization of Conditional Value-at-Risk', doi: '10.21314/JOR.2000.038',
    claim: '정규분포에서 95% CVaR ÷ 표준편차', file: 'risk.js', fn: 'historicalCVaR',
    run: () => Q.historicalCVaR(sample(100000, 5, 1), 0.95), expect: 2.0627, tol: 0.03
  },
  {
    id: 'mrt10', authors: 'Maillard, S., Roncalli, T. & Teïletche, J.', year: 2010, title: 'The Properties of Equally Weighted Risk Contribution Portfolios', doi: '10.3905/jpm.2010.36.4.060',
    claim: '위험균형 포트폴리오에서는 자산별 위험 기여도가 같음(최대−최소)', file: 'allocation.js', fn: 'riskParity',
    run: () => {
      const w = weightsOf(Q.riskParity(COV));
      const rc = w.map((x, i) => x * COV[i].reduce((a, c, j) => a + c * w[j], 0));
      const total = rc.reduce((a, b) => a + b, 0);
      return spread(rc.map((x) => x / total));
    }, expect: 0, tol: 1e-6
  },
  {
    id: 'jb87', authors: 'Jarque, C. M. & Bera, A. K.', year: 1987, title: 'A Test for Normality of Observations and Regression Residuals', doi: '10.2307/1403192',
    claim: '정규분포에서 뽑은 자료의 초과첨도는 0에 가까움', file: 'stats.js', fn: 'excessKurtosis',
    run: () => Q.excessKurtosis(sample(50000, 9)), expect: 0, tol: 0.1
  }
];

const weightsOf = (x) => (Array.isArray(x) ? x : x.weights);

export function runRepro(item) {
  const t0 = performance.now();
  const value = item.run();
  return { value, ok: Number.isFinite(value) && Math.abs(value - item.expect) <= item.tol, ms: performance.now() - t0 };
}
