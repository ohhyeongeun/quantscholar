import test from 'node:test';
import assert from 'node:assert/strict';
import { fitAr, forecastSeries, futureDates, psiWeights } from '../site/js/quant/forecast.js';
import { covMatrix, portfolioRisk } from '../site/js/quant/riskdesk.js';
import { alignCloses } from '../src/lib/riskdata.mjs';
import { riskHtml } from '../site/js/risk-view.js';
import { forecastView } from '../site/js/fred-view.js';
import { seededRandom } from '../site/js/quant/math.js';

function ar1(n, phi, c, seed = 3) {
  const rnd = seededRandom(seed);
  const xs = [c / (1 - phi)];
  for (let t = 1; t < n; t++) xs.push(c + phi * xs[t - 1] + (rnd() - 0.5) * 0.2);
  return xs;
}

test('AR(1) 계수를 대체로 되찾는다', () => {
  const xs = ar1(600, 0.7, 1);
  const f = fitAr(xs, 1);
  assert.ok(Math.abs(f.phi[0] - 0.7) < 0.08, `phi ${f.phi[0]}`);
});

test('ψ 가중치: AR(1)이면 φ^j', () => {
  const psi = psiWeights([0.5], 4);
  assert.deepEqual(psi.map((v) => +v.toFixed(4)), [1, 0.5, 0.25, 0.125]);
});

test('정상 계열 예측은 평균으로 돌아가고 구간은 점점 넓어진다', () => {
  const xs = ar1(400, 0.6, 2);
  const f = forecastSeries(xs, { h: 12 });
  assert.equal(f.d, 0);
  assert.ok(Math.abs(f.mean[11] - 5) < 0.3, `mean ${f.mean[11]}`);
  for (let j = 1; j < 12; j++) assert.ok(f.hi95[j] - f.lo95[j] >= f.hi95[j - 1] - f.lo95[j - 1] - 1e-12);
  assert.ok(f.hi80[0] < f.hi95[0]);
  assert.ok(f.skill.ratio < 1, '랜덤워크보다 낫다');
});

test('추세가 있는 계열은 차분해서 추세를 이어 간다', () => {
  const rnd = seededRandom(9);
  const xs = Array.from({ length: 300 }, (_, t) => 100 + t * 0.5 + (rnd() - 0.5));
  const f = forecastSeries(xs, { h: 6 });
  assert.equal(f.d, 1);
  assert.ok(f.mean[5] > xs[xs.length - 1] + 2);
});

test('짧은 계열은 예측하지 않는다', () => {
  assert.equal(forecastSeries([1, 2, 3, 4, 5]), null);
});

test('미래 날짜: 월별은 달력으로', () => {
  assert.deepEqual(futureDates(['2026-08-01', '2026-09-01', '2026-10-01', '2026-11-01'], 2), ['2026-12-01', '2027-01-01']);
  assert.deepEqual(futureDates(['2024-01-01', '2025-01-01', '2026-01-01'], 1), ['2027-01-01']);
});

test('FRED 예측 화면: 마지막 실제 값에서 선이 이어지고 BISTRO 출처를 밝힌다', () => {
  const pts = ar1(120, 0.8, 1).map((v, i) => [`2016-${String((i % 12) + 1).padStart(2, '0')}-01`, v]);
  const v = forecastView(pts, 'M');
  assert.equal(v.series[1].points[0], pts[pts.length - 1]);
  assert.equal(v.series[1].points.length, 13);
  assert.match(v.note, /BISTRO/);
  assert.match(v.note, /Apache-2\.0/);
});

function riskData() {
  const rnd = seededRandom(5);
  const n = 250;
  const m = [100];
  const a = [50];
  const b = [20];
  for (let t = 1; t < n; t++) {
    const mk = (rnd() - 0.5) * 0.02;
    m.push(m[t - 1] * (1 + mk));
    a.push(a[t - 1] * (1 + 1.5 * mk + (rnd() - 0.5) * 0.01));
    b.push(b[t - 1] * (1 + 0.3 * mk + (rnd() - 0.5) * 0.004));
  }
  const dates = Array.from({ length: n }, (_, t) => `2026${String(1 + Math.floor(t / 22)).padStart(2, '0')}${String(1 + (t % 22)).padStart(2, '0')}`);
  return { dates, index: m, indexName: '코스피', stocks: [{ c: 'AAA111', n: '가<b>', p: a }, { c: 'BBB222', n: '나', p: b }] };
}

test('포트폴리오 위험: 베타·기여도·시나리오', () => {
  const r = portfolioRisk(riskData(), [{ code: 'AAA111', weight: 1 }, { code: 'BBB222', weight: 1 }, { code: 'ZZZ', weight: 5 }]);
  assert.equal(r.positions.length, 2, '없는 종목은 뺀다');
  assert.ok(Math.abs(r.positions[0].weight - 0.5) < 1e-12);
  assert.ok(Math.abs(r.positions[0].beta - 1.5) < 0.15, `beta ${r.positions[0].beta}`);
  assert.ok(Math.abs(r.positions[0].riskShare + r.positions[1].riskShare - 1) < 1e-9);
  assert.ok(r.positions[0].riskShare > 0.7, '변동성이 큰 종목이 위험을 더 많이 낸다');
  assert.ok(Math.abs(r.scenarios[0].portfolio - r.beta * -0.1) < 1e-12);
  assert.ok(r.var1d > 0 && r.cvar1d >= r.var1d);
  assert.ok(r.maxDrawdown <= 0);
  assert.equal(portfolioRisk(riskData(), [{ code: 'ZZZ', weight: 1 }]), null);
});

test('공분산 행렬은 대칭', () => {
  const c = covMatrix([[1, 2, 3, 5], [2, 1, 4, 3], [0, 1, 0, 2]]);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) assert.equal(c[i][j], c[j][i]);
});

test('위험 화면 HTML은 종목 이름을 이스케이프한다', () => {
  const html = riskHtml(portfolioRisk(riskData(), [{ code: 'AAA111', weight: 1 }]));
  assert.ok(!html.includes('가<b>'));
  assert.match(html, /가&lt;b&gt;/);
  assert.match(riskHtml(null), /하나 이상/);
});

test('종가 줄 세우기: 빈 날은 앞날 값, 짧은 종목은 뺀다', () => {
  const index = ['d1', 'd2', 'd3', 'd4'].map((date, i) => ({ date, close: 100 + i }));
  const r = alignCloses(index, [
    { code: 'A', name: 'a', rows: [{ date: 'd1', close: 1 }, { date: 'd2', close: 2 }, { date: 'd4', close: 4 }] },
    { code: 'B', name: 'b', rows: [{ date: 'd4', close: 9 }] }
  ], { minCoverage: 0.7 });
  assert.deepEqual(r.stocks, [{ c: 'A', n: 'a', p: [1, 2, 2, 4] }]);
  assert.deepEqual(r.index, [100, 101, 102, 103]);
});

test('위험 시나리오: 최악의 날을 2026.03.04처럼 점으로 나눠 보여 준다', () => {
  const r = portfolioRisk(riskData(), [{ code: 'AAA111', weight: 1 }]);
  const replay = r.scenarios.find((s) => s.kind === 'replay');
  assert.match(replay.label, /\(\d{4}\.\d{2}\.\d{2}\)/);
});
