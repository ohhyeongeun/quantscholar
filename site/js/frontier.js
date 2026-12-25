// 최신 논문(arXiv)의 모형 목록과, 논문에 실린 숫자와의 대조표.
// 화면(frontier-view.js), API(/research/models), 시험(tests/frontier.test.mjs)이 같은 목록을 씁니다.
// paper = 논문에 실린 값, tol = 논문이 반올림한 자릿수를 헤아린 허용 폭. differs: true는 우리 계산이 논문과 다르다고 알고 있는 항목입니다.
import * as Q from './quant/index.js';

const pct = (atm, zv, skew, curvature, T) => Q.volSwapStrike({ atm: atm / 100, zeroVanna: zv / 100, skew, curvature, T }).corrected * 100;
const sabr = (T, atm, x) => Q.bssviVol(Q.sabrToBssvi({ alpha: 100, rho: -0.3, nu: 0.4, T, atm }), x, T);
const uniform = (b) => (k) => (k <= -b ? -k : k >= b ? 0 : (b - k) ** 2 / (4 * b));
const nested = (strikes) => {
  const grid = Array.from({ length: 481 }, (_, i) => -3 + i / 80);
  return Q.bermudanPutBound({ grid, calls: [1, 2, 3].map((b) => grid.map(uniform(b))), strikes, mean: 0 }).value;
};
const blackScholesBermudan = () => {
  const strikes = [0.5, 1].map((t) => 100 * Math.exp(-0.05 * t));
  const grid = [...Array.from({ length: 401 }, (_, i) => i), strikes[1]].sort((a, b) => a - b);
  const put = (T, k, f) => (k <= 0 ? 0 : Q.bsmPrice({ S: f, K: k, T, r: 0, sigma: 0.2, type: 'put' }));
  const calls = [0.5, 1].map((T) => grid.map((k) => put(T, k, 100) - put(T, k, 1600) / 4 + 100 - k));
  return Q.bermudanPutBound({ grid, calls, strikes, mean: 100 }).value;
};
const diag = (vols) => vols.map((a, i) => vols.map((_, j) => (i === j ? a * a : 0)));
const BONDS = { mu: [0.02, 0.03, 0.045], cov: diag([0.02, 0.04, 0.03]) };
export const THREE_ASSETS = { mu: [0.03, 0.12, 0.15], cov: diag([0.05, 0.1, 0.45]), tails: Q.independentTails([0, -0.5, 1], [3, 6, 10]) };
const weight = (o, i) => Q.freeEnergyPortfolio(o).weights[i];
const preferred = (cover, more = {}) => Q.perpetualPreferred({ cover, dividend: 10, r: 0.044, sigma: 0.5, ...more }).price;
/** 정규분포에서 뽑은 서로 다른 세 자산 */
const normalSeries = () => {
  const z = Q.gaussianSampler(Q.seededRandom(7));
  return [0.01, 0.015, 0.02].map((s) => Array.from({ length: 3000 }, () => s * z()));
};

export const FRONTIER = [
  {
    id: 'drift', arxiv: '2612.39067', authors: 'Karasan, A. & Weber, G.-W.', published: '2026-12-23', title: 'Distance to Drift for Financial Boundary Monitoring', file: 'frontier-portfolio.js', fn: 'driftMonitor',
    name: '경계까지의 거리', ask: '어느 종목이 평소 움직임의 경계에 가장 가까이 와 있나요?',
    simple: '논문은 5년 기록으로 경계를 정하지만 여기서는 1년 기록만 씁니다. 확률을 다시 맞추는 마지막 단계(등위 회귀)는 넣지 않았습니다.',
    checks: [
      { label: '130일·5% 경계의 배수', paper: 25.0, tol: 0.05, run: () => Q.gaussianMultiplier(0.05, 130) },
      { label: '130일·10% 경계의 배수', paper: 21.8, tol: 0.05, run: () => Q.gaussianMultiplier(0.1, 130) },
      { label: '경계 가운데 있을 때 벗어날 확률', paper: 0.2713, tol: 5e-5, run: () => Q.outsideProbability({ y: 0, L: 1, sigma: 1 / 1.1, h: 1 }) },
      { label: '경계 가까이 있을 때 벗어날 확률', paper: 0.1587, tol: 5e-5, run: () => Q.outsideProbability({ y: 0.9, L: 1, sigma: 0.1, h: 1 }) }
    ]
  },
  {
    id: 'thermo', arxiv: '2612.41262', authors: 'Nayar, R. & Koneru, R.', published: '2026-12-24', title: 'Thermodynamics of Asset Allocation', file: 'frontier-portfolio.js', fn: 'freeEnergyPortfolio',
    name: '자산배분의 열역학', ask: '예측을 믿기 어렵거나 시장이 불안할 때 비중은 어떻게 바뀌나요?',
    simple: '온도에 곱하는 변동성이 무엇인지 논문에 분명하지 않아, 논문의 할당 온도 예제가 맞는 자산 변동성의 평균을 썼습니다. 수익률 온도 예제는 식을 그대로 넣어도 논문 값과 조금 다릅니다.',
    checks: [
      { label: '세 채권, 할당 온도 0.1의 첫째 비중', paper: 0.22, tol: 0.011, run: () => weight({ ...BONDS, tAlloc: 0.1 }, 0) },
      { label: '세 채권, 할당 온도 1의 셋째 비중', paper: 0.43, tol: 0.011, run: () => weight({ ...BONDS, tAlloc: 1 }, 2) },
      { label: '세 자산, 온도 0의 둘째 비중', paper: 0.77, tol: 0.011, run: () => weight(THREE_ASSETS, 1) },
      { label: '세 자산, 할당 온도 1의 둘째 비중', paper: 0.47, tol: 0.011, run: () => weight({ ...THREE_ASSETS, tAlloc: 1 }, 1) },
      { label: '세 자산, 수익률 온도 1의 첫째 비중', paper: 0.57, tol: 0.011, differs: true, run: () => weight({ ...THREE_ASSETS, tReturn: 1 }, 0) }
    ]
  },
  {
    id: 'budget', arxiv: '2612.08778', authors: 'Pastorino, C. & Uberti, P.', published: '2026-12-05', title: 'Risk Budget Allocation: Does the Risk Metric Matter?', file: 'frontier-portfolio.js', fn: 'riskBudget',
    name: '위험 척도를 바꾼 위험 예산', ask: '위험을 재는 자를 바꾸면 위험균형 비중도 크게 바뀌나요?',
    simple: '논문의 주가 자료가 공개되지 않아 표의 숫자는 다시 만들 수 없습니다. 대신 모형이 지켜야 할 성질을 확인했습니다. 정규분포를 가정한 VaR·ES는 넣지 않았습니다.',
    checks: [
      { label: '표준편차 기준 비중과 기존 위험균형 비중의 차이', paper: 0, tol: 1e-5, own: true, run: () => {
        const s = normalSeries();
        const w = Q.riskParity(Q.covMatrix(s));
        return Math.max(...Q.riskBudget(s).weights.map((v, i) => Math.abs(v - w[i])));
      } },
      { label: '정규분포 자료에서 ES 95%로 바꿀 때 옮길 비중', paper: 0, tol: 0.02, own: true, run: () => {
        const s = normalSeries();
        const w = Q.riskBudget(s).weights;
        return Q.riskBudget(s, { metric: 'ES95' }).weights.reduce((a, v, i) => a + Math.abs(v - w[i]), 0) / 2;
      } }
    ]
  },
  {
    id: 'volswap', arxiv: '2612.21867', authors: 'Rolloos, F.', published: '2026-12-14', title: 'An Analytical Smile-Based Approximation to Volatility Swaps under Local Volatility', file: 'frontier-options.js', fn: 'volSwapStrike',
    name: '스마일로 구하는 변동성 스왑', ask: '옵션 가격만 보고 앞으로의 평균 변동성에 값을 매기면 얼마인가요?',
    simple: '만기가 짧을 때 맞는 근사식입니다. 논문은 한 달과 석 달에서 확인했습니다. 금리와 배당은 선도가격에 담아 넣었습니다.',
    checks: [
      { label: '완만한 스마일, 한 달 (%)', paper: 20.122, tol: 0.0015, run: () => pct(20.010, 20.045, -0.2, 0.132, 1 / 12) },
      { label: '중간 스마일, 석 달 (%)', paper: 20.706, tol: 0.0015, run: () => pct(20.057, 20.212, -0.2997, 0.237, 0.25) },
      { label: '가파른 스마일, 석 달 (%)', paper: 21.076, tol: 0.0015, run: () => pct(20.064, 20.270, -0.3993, 0.277, 0.25) }
    ]
  },
  {
    id: 'ssvi', arxiv: '2612.34912', authors: "Le Floc'h, F.", published: '2026-12-21', title: 'Arbitrage-free Bachelier SSVI surfaces and their connection to Normal SABR', file: 'frontier-options.js', fn: 'fitBssvi',
    name: '바실리에 SSVI', ask: '차익거래가 생기지 않게 옵션 스마일을 매끈한 곡선 하나로 그릴 수 있나요?',
    simple: '만기마다 따로 맞춥니다. 만기 사이의 차익거래까지 없애는 곡면 맞춤과 q를 바꾸는 확장형은 넣지 않았습니다. 논문은 금리 옵션에 썼고 여기서는 지수옵션에 씁니다.',
    checks: [
      { label: '1년, 행사가 −200bp의 변동폭 (bp)', paper: 118.73, tol: 0.015, run: () => sabr(1, 101.14, -200) },
      { label: '1년, 행사가 +100bp의 변동폭 (bp)', paper: 97.78, tol: 0.015, run: () => sabr(1, 101.14, 100) },
      { label: '5년, 행사가 −100bp의 변동폭 (bp)', paper: 113.18, tol: 0.015, run: () => sabr(5, 105.56, -100) },
      { label: '5년, 차익거래 조건의 값 (8 이하)', paper: 1.37, tol: 0.005, run: () => Q.bssviBound(Q.sabrToBssvi({ alpha: 100, rho: -0.3, nu: 0.4, T: 5, atm: 105.56 })) }
    ]
  },
  {
    id: 'bermudan', arxiv: '2612.26498', authors: 'Karbach, S.', published: '2026-12-16', title: 'Sharp upper bounds for Bermudan puts from European option smiles', file: 'frontier-options.js', fn: 'bermudanPutBound',
    name: '버뮤다 풋의 가장 높은 값', ask: '정해진 날마다 행사할 수 있는 풋옵션은, 어떤 모형을 쓰더라도 얼마를 넘을 수 없나요?',
    simple: '논문은 선형계획으로 풀고 여기서는 같은 오목 함수를 황금분할로 풉니다. 행사일은 다섯 개까지입니다. 시장 스마일은 바실리에 SSVI로 매끈하게 만든 뒤 넣습니다.',
    checks: [
      { label: '균등분포 예제 7.1의 상한', paper: 0.87601, tol: 5e-6, run: () => nested([0.4, 0.15, -0.15]) },
      { label: '균등분포 예제 7.2의 상한', paper: 1.0556, tol: 5e-5, run: () => nested([0.8, 0, -0.1]) },
      { label: '블랙–숄즈 스마일, 행사일 두 번', paper: 6.4974, tol: 5e-5, run: blackScholesBermudan }
    ]
  },
  {
    id: 'preferred', arxiv: '2612.07739', authors: 'Fairbanks, J.', published: '2026-12-04', title: 'Perpetual Preferred Equity Against Bitcoin: A Closed-Form Structural Credit Model', file: 'frontier-options.js', fn: 'perpetualPreferred',
    name: '비트코인 준비금 영구 우선주', ask: '준비금이 몇 년 치 배당을 감당하는지에 따라 우선주 값은 얼마나 달라지나요?',
    simple: '값은 직접 넣어야 합니다. 이 사이트에는 비트코인 가격이나 발행사 자료가 없습니다. 준비금이 1년 치 배당 아래로 내려가면 배당이 끝난다고 보는 모형입니다.',
    checks: [
      { label: '준비금 2년 치의 값', paper: 49.205, tol: 5e-4, run: () => preferred(2) },
      { label: '준비금 50년 치의 값', paper: 169.926, tol: 5e-4, run: () => preferred(50) },
      { label: '준비금 2년 치, 변동성 40%의 값', paper: 72.041, tol: 5e-4, run: () => preferred(2, { sigma: 0.4 }) },
      { label: '준비금 5년 치, 하한 금액을 모두 돌려받을 때', paper: 103.971, tol: 5e-4, run: () => preferred(5, { lossRate: 0 }) }
    ]
  }
];

export function runChecks(model) {
  return model.checks.map(({ label, paper, tol, differs = false, own = false, run }) => {
    const value = run();
    return { label, paper, tol, own, value, differs, ok: Math.abs(value - paper) <= tol };
  });
}
