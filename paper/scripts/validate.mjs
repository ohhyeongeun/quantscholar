#!/usr/bin/env node
// 논문 표 3·표 4의 수치를 다시 만듭니다: node paper/scripts/validate.mjs
// 엔진(site/js/quant)의 결과를 교과서 값·닫힌 해·서로 맞물리는 성질과 비교합니다.
import * as Q from '../../site/js/quant/index.js';

const rows = [];
const add = (check, value, reference, note) =>
  rows.push({ check, value: Number(value.toPrecision(10)), reference, absError: reference == null ? null : Math.abs(value - reference), note });

// 1) Black–Scholes–Merton, Hull의 교과서 예제 (S=42, K=40, r=10%, σ=20%, T=0.5)
const hull = { S: 42, K: 40, T: 0.5, r: 0.1, sigma: 0.2 };
const call = Q.bsmPrice({ ...hull, type: 'call' });
const put = Q.bsmPrice({ ...hull, type: 'put' });
add('BSM call (Hull example)', call, 4.76, 'textbook value rounded to 2 d.p.');
add('BSM put (Hull example)', put, 0.81, 'textbook value rounded to 2 d.p.');
add('Put–call parity residual', call - put - (hull.S - hull.K * Math.exp(-hull.r * hull.T)), 0, 'C − P − (S − K e^{−rT})');

// 2) 이항모형(CRR)의 BSM 수렴
for (const steps of [50, 500, 2000]) {
  add(`CRR European call, N=${steps}`, Q.binomialPrice({ ...hull, type: 'call', steps }), call, 'converges to BSM');
}
add('CRR American put ≥ European put', Q.binomialPrice({ ...hull, type: 'put', steps: 2000, american: true }) - put, null, 'early-exercise premium (must be ≥ 0)');

// 3) 몬테카를로 (고정 씨앗)
const mc = Q.monteCarloPrice({ ...hull, type: 'call' });
add('Monte Carlo call, 100k paths, seed 42', mc.price, call, `standard error ${mc.stdError.toFixed(4)}`);

// 4) 내재변동성 왕복
add('Implied volatility round trip', Q.impliedVolatility({ price: call, ...hull, type: 'call' }), hull.sigma, 'σ recovered from BSM price');

// 5) 채권: 가격 → 만기수익률 왕복, 액면가 채권
const bond = { face: 100, couponRate: 0.05, years: 10, freq: 2 };
const p = Q.bondPrice({ ...bond, ytm: 0.06 });
add('Bond YTM round trip (5% coupon, 10y, y=6%)', Q.yieldToMaturity({ price: p, ...bond }), 0.06, 'price → YTM');
add('Par bond price (coupon = yield)', Q.bondPrice({ ...bond, ytm: 0.05 }), 100, 'closed form');

// 6) Lean 정리와 짝을 이루는 성질 검사 (lean/QuantScholarProofs.lean)
//    정리는 수학을 증명하고, 아래 검사는 엔진 코드가 같은 성질을 부동소수점에서 지키는지 봅니다.
//    씨앗을 고정한 무작위 입력 1,000개씩. 값은 최대 절대 오차 또는 위반 건수입니다.
const rand = Q.seededRandom(2026);
const uni = (a, b) => a + (b - a) * rand();
const CASES = 1000;
const props = [];
const prop = (check, theorem, value, kind) => props.push({ check, theorem, value, kind });

{ // crr_put_call_parity: 트리 위에서 C − P = S e^{−qT} − K e^{−rT}가 정확히 성립
  let worst = 0; let used = 0;
  for (let i = 0; i < CASES; i++) {
    const o = { S: uni(20, 200), K: uni(20, 200), T: uni(0.05, 3), r: uni(-0.01, 0.1), q: uni(0, 0.05), sigma: uni(0.05, 0.8), steps: 1 + Math.floor(uni(0, 400)) };
    let c; let pt;
    try { c = Q.binomialPrice({ ...o, type: 'call' }); pt = Q.binomialPrice({ ...o, type: 'put' }); } catch { continue; }
    used += 1;
    const gap = c - pt - (o.S * Math.exp(-o.q * o.T) - o.K * Math.exp(-o.r * o.T));
    worst = Math.max(worst, Math.abs(gap) / o.S);
  }
  prop(`CRR tree parity, |C−P−(Se^{−qT}−Ke^{−rT})|/S (${used} trees)`, 'crr_put_call_parity', worst, 'max error');
}
{ // american_ge_european, american_ge_intrinsic
  let bad = 0;
  for (let i = 0; i < CASES; i++) {
    const o = { S: uni(20, 200), K: uni(20, 200), T: uni(0.05, 3), r: uni(0, 0.1), q: uni(0, 0.05), sigma: uni(0.05, 0.8), steps: 1 + Math.floor(uni(0, 300)) };
    for (const type of ['call', 'put']) {
      let eu; let am;
      try { eu = Q.binomialPrice({ ...o, type }); am = Q.binomialPrice({ ...o, type, american: true }); } catch { continue; }
      const intrinsic = Math.max(type === 'call' ? o.S - o.K : o.K - o.S, 0);
      if (am < eu - 1e-9 || am < intrinsic - 1e-9) bad += 1;
    }
  }
  prop('CRR American ≥ max(European, intrinsic)', 'american_ge_european, american_ge_intrinsic', bad, 'violations');
}
{ // par_bond: 쿠폰 = 수익률이면 가격 = 액면
  let worst = 0;
  for (let i = 0; i < CASES; i++) {
    const freq = [1, 2, 4, 12][Math.floor(uni(0, 4))];
    const years = (1 + Math.floor(uni(0, 30 * freq))) / freq;
    const face = uni(10, 10000); const rate = uni(0.001, 0.2);
    worst = Math.max(worst, Math.abs(Q.bondPrice({ face, couponRate: rate, years, ytm: rate, freq }) - face) / face);
  }
  prop('Par bond, |price − face|/face', 'par_bond', worst, 'max error');
}
{ // bond_price_strictAnti_yield: 수익률이 오르면 가격은 내려감
  let bad = 0;
  for (let i = 0; i < CASES; i++) {
    const freq = [1, 2, 4][Math.floor(uni(0, 3))];
    const b = { face: 100, couponRate: uni(0, 0.15), years: (1 + Math.floor(uni(0, 20 * freq))) / freq, freq };
    const y1 = uni(-0.5, 0.3); const y2 = y1 + uni(1e-4, 0.3);
    if (!(Q.bondPrice({ ...b, ytm: y2 }) < Q.bondPrice({ ...b, ytm: y1 }))) bad += 1;
  }
  prop('Bond price strictly falls as yield rises', 'bond_price_strictAnti_yield', bad, 'violations');
}
{ // risk_contributions_sum: 위험 기여도의 합 = 포트폴리오 변동성
  let worst = 0;
  for (let i = 0; i < CASES; i++) {
    const n = 2 + Math.floor(uni(0, 9));
    const A = Array.from({ length: n }, () => Array.from({ length: n }, () => uni(-0.3, 0.3)));
    const C = A.map((ri) => A.map((rj) => ri.reduce((acc, v, k) => acc + v * rj[k], 0) + 0));
    for (let k = 0; k < n; k++) C[k][k] += 1e-4;
    const w = Array.from({ length: n }, () => uni(-0.5, 1));
    const vol = Math.sqrt(Q.quadForm(C, w));
    const sum = Q.riskContributions(w, C).reduce((a, b) => a + b, 0);
    worst = Math.max(worst, Math.abs(sum - vol) / vol);
  }
  prop('Risk contributions sum to volatility, relative error', 'risk_contributions_sum', worst, 'max error');
}
{ // kelly_optimal: 켈리 비율보다 성장률이 높은 비율은 없음
  let bad = 0;
  const g = (mu, r, s, f) => r + f * (mu - r) - (f * f * s * s) / 2;
  for (let i = 0; i < CASES; i++) {
    const mu = uni(-0.1, 0.3); const r = uni(0, 0.06); const s = uni(0.05, 0.8);
    const fs = Q.kellyFraction(mu, s, r);
    const f = fs + uni(-3, 3);
    if (g(mu, r, s, f) > g(mu, r, s, fs) + 1e-12) bad += 1;
  }
  prop('No fraction beats the Kelly fraction', 'kelly_optimal', bad, 'violations');
}
{ // drawdown_bounds: 양수 가치 곡선의 최대 낙폭은 (−1, 0]
  let bad = 0;
  for (let i = 0; i < CASES; i++) {
    const rets = Array.from({ length: 50 + Math.floor(uni(0, 500)) }, () => uni(-0.2, 0.2));
    const { maxDrawdown } = Q.maxDrawdown(Q.wealthIndex(rets));
    if (!(maxDrawdown > -1 && maxDrawdown <= 0)) bad += 1;
  }
  prop('Max drawdown in (−1, 0] for positive wealth paths', 'drawdown_bounds', bad, 'violations');
}

const width = Math.max(...rows.map((r) => r.check.length));
for (const r of rows) {
  console.log(`${r.check.padEnd(width)}  ${String(r.value).padStart(16)}  ref ${r.reference ?? '—'}  err ${r.absError == null ? '—' : r.absError.toExponential(2)}`);
}
console.log('');
console.log(`Property checks mirroring Lean theorems (${CASES} seeded random cases each)`);
const pw = Math.max(...props.map((r) => r.check.length));
for (const r of props) {
  const v = r.kind === 'violations' ? `${r.value} violations` : `max ${r.value.toExponential(2)}`;
  console.log(`${r.check.padEnd(pw)}  ${v.padStart(16)}  [${r.theorem}]`);
}
if (process.argv.includes('--json')) console.log(JSON.stringify({ rows, props }, null, 2));
