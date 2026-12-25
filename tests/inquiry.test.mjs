// 질문 다듬기와 하방 위험 지표 시험.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as Q from '../site/js/inquiry/index.js';
import * as M from '../site/js/quant/index.js';

test('자동 판단: 단순 조회·정의·정해진 계산은 둘 다 쓰지 않음', () => {
  for (const q of ['애플 주가 얼마야', 'PER이 뭐임', '코스피 1년 MDD 계산']) {
    const r = Q.route(q);
    assert.equal(r.reframe, false, q);
    assert.equal(r.sharpen, false, q);
  }
});

test('자동 판단: 두루뭉술한 판단 질문은 둘 다, 백테스트는 깊이만', () => {
  for (const q of ['분산투자 제대로 하고 있는 건지', '금리 인하가 성장주에 좋을까', '반도체 업황 언제 돌아설지']) {
    const r = Q.route(q);
    assert.equal(r.reframe, true, q);
    assert.equal(r.sharpen, true, q);
  }
  const b = Q.route('20일 이동평균 전략 백테스트');
  assert.equal(b.kind, 'analysis');
  assert.equal(b.sharpen, true);
  assert.equal(b.reframe, false); // 기간·방법을 이미 정함
  assert.deepEqual(b.families.map((f) => f.id), ['strategy_validity']); // '이동평균'을 이동 연구로 읽지 않음
});

test('직접 부르기: force가 자동 판단보다 앞섬', () => {
  const r = Q.route('애플 주가 얼마야', { sharpen: true });
  assert.equal(r.sharpen, true);
});

test('Reframe: 폭락장 동조화 질문에 조건부 상관·꼬리 의존성 같은 용어와 문헌', () => {
  const a = Q.reframe('폭락장에서는 왜 주식들이 다 같이 떨어질까');
  assert.equal(a.candidates[0].name, '하락장 동조화');
  const names = a.terms.map((t) => t.term);
  assert.ok(names.some((t) => /Conditional Correlation/.test(t)));
  assert.ok(names.some((t) => /Lower Tail Dependence/.test(t)));
  assert.ok(names.some((t) => /Liquidity Spiral/.test(t)));
  assert.ok(a.terms.length <= 10 && a.terms.length >= 8);
  assert.ok(a.terms.every((t) => t.refs.length > 0 && t.refs.every((r) => /확인 필요/.test(r.state))));
  assert.ok(a.neighbors.length >= 1 && a.neighbors.every((n) => n.breaks));
  assert.match(a.blindSpots.join(' '), /변동성/);
});

test('Sharpen: 금리 인하 질문은 침체·예방적 인하 구분, 선반영, 사건 연구, 표본 수 확인', () => {
  const s = Q.sharpen('금리 인하가 나스닥에 좋을까');
  const all = [...s.expertChecks, ...s.methods, ...s.robustness].join(' ');
  for (const w of ['침체', '예방적', '반영', '사건 연구', '사건 수']) assert.match(all, new RegExp(w), w);
  assert.ok(s.keep.includes('비교 대상')); // 나스닥은 이미 정함
  assert.ok(s.outsideCheck.length >= 3);
  assert.ok(s.fillIn.some((x) => /기간/.test(x)));
});

test('연구 점검: OD 집계로 개인 활동공간은 못 잼, 생태학적 오류 경고, 관찰 자료는 연관까지', () => {
  const r = Q.researchAudit('핫플 방문객 활동 범위 연구', { dataType: 'aggregate', claimUnit: 'individual' });
  const no = r.notMeasurable.map((m) => m.term).join(' ');
  assert.match(no, /Activity Space/);
  assert.match(no, /Radius of Gyration/);
  assert.match(r.measurable.map((m) => m.term).join(' '), /Origin Diversity/);
  assert.match(r.unitWarnings.join(' '), /생태학적 오류/);
  assert.equal(r.claimStrength.find((c) => c.label === '인과').supported, false);
  const ind = Q.researchAudit('핫플 방문객 활동 범위 연구', { dataType: 'individual', claimUnit: 'individual' });
  assert.match(ind.measurable.map((m) => m.term).join(' '), /Radius of Gyration/);
});

test('analyzeQuestion: 확인된 것과 확인할 것을 나눔', () => {
  const a = Q.analyzeQuestion('내 ETF 분산투자 제대로 된 건지');
  assert.ok(a.ledger.verified.length > 0);
  assert.ok(a.ledger.toVerify.some((x) => /문헌/.test(x)));
  assert.equal(Q.analyzeQuestion('애플 주가 얼마야').reframe, undefined);
});

test('개념 사전: 모든 개념이 문제 묶음과 문헌을 가짐, 계산 가능 표시는 실제 함수가 있음', () => {
  for (const c of Q.CONCEPTS) {
    assert.ok(Q.FAMILIES[c.family], c.id);
    assert.ok(c.refs.length > 0, c.id);
    if (c.status === 'computable') assert.ok(c.tool, c.id);
    const fn = c.tool?.match(/엔진 (\w+)/)?.[1];
    if (fn) assert.equal(typeof M[fn], 'function', `${c.id}: ${fn}`);
    for (const r of c.refs) if (r.url) assert.match(r.url, /^https:\/\//);
  }
});

// ── 하방 위험 지표 ──
const rand = M.seededRandom(3);
const z = M.gaussianSampler(rand);
const mkt = Array.from({ length: 1000 }, () => 0.01 * z());

test('하방 베타·포착률: 시장의 1.5배로 움직이면 베타와 포착률이 1.5', () => {
  const r = mkt.map((m) => 1.5 * m);
  assert.ok(Math.abs(M.downsideBeta(r, mkt).beta - 1.5) < 1e-9);
  const c = M.captureRatios(r, mkt);
  assert.ok(Math.abs(c.up - 1.5) < 1e-9 && Math.abs(c.down - 1.5) < 1e-9);
});

test('조건부 상관·꼬리 의존성: 하락일에만 같이 움직이면 하락 상관이 큼', () => {
  const idio = Array.from({ length: 1000 }, () => 0.01 * z());
  const a = mkt.map((m, i) => (m < -0.008 ? m : idio[i]));
  const cc = M.conditionalCorrelation(a, mkt);
  assert.ok(cc.down > cc.rest + 0.3, JSON.stringify(cc));
  const td = M.lowerTailDependence(a, mkt, 0.05);
  assert.ok(td.lambda > 6 * td.independentBaseline, String(td.lambda)); // 독립이면 대략 0.05
  const indep = M.lowerTailDependence(idio, mkt, 0.05);
  assert.ok(indep.lambda < 0.25);
});

test('회복 기간·유효 종목 수·분산 비율', () => {
  const u = M.timeUnderWater([1, 1.2, 1.0, 0.9, 1.1, 1.25, 1.1]);
  assert.equal(u.periods, 3);
  assert.equal(u.recovered, false);
  assert.ok(Math.abs(M.effectiveNumber([0.25, 0.25, 0.25, 0.25]) - 4) < 1e-12);
  assert.ok(Math.abs(M.effectiveNumber([1, 0, 0]) - 1) < 1e-12);
  const cov = [[0.04, 0], [0, 0.04]];
  assert.ok(Math.abs(M.diversificationRatio([0.5, 0.5], cov) - Math.SQRT2) < 1e-12);
  const shares = M.riskShares([0.5, 0.5], cov);
  assert.ok(Math.abs(shares[0] - 0.5) < 1e-12);
});

test('사건 연구: 사건일마다 +2% 초과수익을 넣으면 평균 CAR이 2% 근처', () => {
  const stock = mkt.map((m) => 0.0002 + 1.2 * m + 0.002 * z());
  const events = [300, 500, 700, 900];
  for (const e of events) stock[e] += 0.02;
  const es = M.eventStudy(stock, mkt, events, { window: [-2, 2] });
  assert.equal(es.n, 4);
  assert.ok(Math.abs(es.meanCAR - 0.02) < 0.01, String(es.meanCAR));
  assert.equal(es.meanPath.length, 5);
  assert.deepEqual(M.eventStudy(stock, mkt, [10]).skipped, [10]); // 추정 구간이 모자라면 건너뜀
});
