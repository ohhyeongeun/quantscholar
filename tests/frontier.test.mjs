// 최신 논문의 모형: 논문에 실린 숫자와 대조하고, 실제 자료에서 지켜야 할 성질을 확인합니다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FRONTIER, runChecks } from '../site/js/frontier.js';
import * as Q from '../site/js/quant/index.js';

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg ?? ''} ${a} ≠ ${b}`);
const load = (n) => JSON.parse(readFileSync(new URL(`../site/data/${n}.json`, import.meta.url)));
const sum = (xs) => xs.reduce((a, b) => a + b, 0);

for (const m of FRONTIER) {
  test(`논문 대조: ${m.title}`, () => {
    for (const c of runChecks(m)) {
      // 다르다고 밝힌 항목은 정말 다르고, 그래도 크게 벗어나지는 않아야 합니다.
      if (c.differs) {
        assert.equal(c.ok, false, `${c.label}: 이제 맞으므로 differs를 지워야 합니다`);
        near(c.value, c.paper, 0.05, c.label);
      } else assert.ok(c.ok, `${c.label}: ${c.value} ≠ ${c.paper}`);
    }
    assert.equal(typeof Q[m.fn], 'function');
  });
}

test('버뮤다 상한: 이산 분포 예제는 분수와 같고, 유럽형보다 낮지 않다', () => {
  const call = (xs, ps) => (k) => sum(xs.map((x, i) => ps[i] * Math.max(x - k, 0)));
  const grid = [0, 1, 2, 2.5, 3, 3.5, 4, 4.5, 5, 6];
  const calls = [call([2, 4], [0.5, 0.5]), call([1, 2.5, 3.5, 5], [0.25, 0.25, 0.25, 0.25]), call([0, 3, 6], [0.25, 0.5, 0.25])].map((f) => grid.map(f));
  const r = Q.bermudanPutBound({ grid, calls, strikes: [4.5, 4, 3.5], mean: 3 });
  near(r.value, 401 / 240, 1e-5);
  assert.ok(r.value >= r.bestEuropean);
  assert.throws(() => Q.bermudanPutBound({ grid, calls, strikes: [1], mean: 3 }), RangeError);
});

test('바실리에 SSVI: 자기가 만든 스마일을 되찾고, 밀도의 합은 1', () => {
  const p = { theta: 4e6, rho: -0.3, phi: 5e-4 };
  const T = 0.5;
  const pts = Array.from({ length: 21 }, (_, i) => (i - 10) * 400).map((x) => ({ x, vol: Q.bssviVol(p, x, T) }));
  const f = Q.fitBssvi(pts, T);
  near(f.rho, p.rho, 0.01);
  near(f.theta / p.theta, 1, 0.005);
  let mass = 0;
  for (let x = -40000; x <= 40000; x += 50) mass += Q.bssviDensity(p, x) * 50;
  near(mass, 1, 1e-3);
});

test('실제 지수옵션: 모든 만기에서 차익거래 조건을 지키고 버뮤다 상한이 유럽형보다 높다', () => {
  const all = load('derivatives').options.chains.map(Q.chainModels);
  assert.ok(all.length >= 2);
  for (const m of all) {
    assert.ok(m.smile.bound <= 8 + 1e-9);
    for (let i = -200; i <= 200; i++) assert.ok(Q.bssviButterfly(m.smile, (i / 50) * Math.sqrt(m.smile.theta)) >= -1e-9, m.month);
    assert.ok(m.swap.corrected > 0 && m.swap.corrected < 3);
  }
  const r = Q.bermudanFromSmiles({ expiries: all.slice(-2), K: all.at(-2).F });
  assert.ok(r.value >= r.bestEuropean - 1e-6);
});

test('경계 감시: 끊임없이 볼 때의 정확한 확률은 0~1이고 기간이 길수록 커진다', () => {
  const at = (h) => Q.exitProbability({ y: 0.2, L: 1, sigma: 0.1, h });
  assert.ok(at(1) >= 0 && at(1) < at(20) && at(20) < at(200) && at(200) <= 1);
  const { stocks } = load('risk');
  const r = Q.driftMonitor(stocks);
  assert.equal(r.rows.length, stocks.length);
  assert.ok(r.rows.every((x, i) => i === 0 || x.distance >= r.rows[i - 1].distance));
  assert.ok(r.rows.every((x) => x.probability >= 0 && x.probability <= 1 && x.used <= 1));
  assert.throws(() => Q.driftMonitor(stocks.map((s) => ({ ...s, p: s.p.slice(0, 30) }))), RangeError);
});

test('위험 예산·자유에너지: 비중의 합은 1이고 위험 기여가 같으며 할당 온도가 높으면 고르게 나뉜다', () => {
  const { series, cov } = Q.returnsOf(load('risk').stocks.slice(0, 6));
  for (const x of Q.compareRiskBudgets(series)) {
    near(sum(x.weights), 1, 1e-9, x.metric);
    assert.ok(x.gap < 1e-4, `${x.metric} ${x.gap}`);
  }
  const f = (o) => Q.freeEnergyPortfolio({ mu: Array(6).fill(0), cov, tails: Q.tailCumulants(series), ...o });
  assert.ok(f({ tAlloc: 100 }).effective > 5.9);
  assert.ok(f({}).volatility <= f({ tAlloc: 1 }).volatility);
  near(sum(f({ tReturn: 1 }).weights), 1, 1e-9);
  assert.throws(() => f({ tAlloc: -1 }), RangeError);
});

test('꼬리 누적률의 기울기는 수치 미분과 같다', () => {
  const { series } = Q.returnsOf(load('risk').stocks.slice(0, 4));
  const g = Q.tailCumulants(series);
  const w = [0.4, 0.3, 0.2, 0.1];
  const at = g(w, true);
  w.forEach((_, i) => {
    const [a, b] = [1e-5, -1e-5].map((e) => g(w.map((x, j) => (j === i ? x + e : x))));
    near(at.dSkew[i], (a.skew - b.skew) / 2e-5, 1e-5);
    near(at.dKurt[i], (a.kurt - b.kurt) / 2e-5, 1e-4);
  });
});

test('영구 우선주: 준비금이 많을수록 비싸고 도달 확률은 낮다', () => {
  const at = (cover) => Q.perpetualPreferred({ cover, dividend: 10, r: 0.044, sigma: 0.5 });
  assert.ok(at(2).price < at(10).price && at(10).price < at(10).ceiling);
  assert.ok(at(2).breachProbability > at(10).breachProbability);
  assert.equal(at(1).breachProbability, 1);
  const s = Q.preferredStack({ reserve: 60, dividends: [5, 5, 10], r: 0.044, sigma: 0.5 });
  assert.ok(s.seniorityValue > 0);
  assert.throws(() => at(0.5), RangeError);
});
