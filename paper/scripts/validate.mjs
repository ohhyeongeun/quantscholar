#!/usr/bin/env node
// 논문 표 3의 수치를 다시 만듭니다: node paper/scripts/validate.mjs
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

const width = Math.max(...rows.map((r) => r.check.length));
for (const r of rows) {
  console.log(`${r.check.padEnd(width)}  ${String(r.value).padStart(16)}  ref ${r.reference ?? '—'}  err ${r.absError == null ? '—' : r.absError.toExponential(2)}`);
}
if (process.argv.includes('--json')) console.log(JSON.stringify(rows, null, 2));
