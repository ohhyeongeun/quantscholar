// 정보 사실 검증 도구 시험: 등급 풀이, 주장 검증(베이즈·순환 보고), 경쟁가설 분석, 교차 보도 묶기.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as I from '../site/js/intel/index.js';

test('등급 풀이: "b2"는 출처 B, 정보 2. 틀린 꼴은 오류', () => {
  const g = I.parseGrade('b2');
  assert.equal(g.code, 'B2');
  assert.equal(g.source.label, '대체로 믿을 수 있음');
  assert.equal(g.info.label, '아마 사실');
  assert.throws(() => I.parseGrade('G7'), RangeError);
});

test('확률 표현: ICD 203 구간', () => {
  assert.equal(I.estimativeTerm(0.03).term, '거의 가능성 없음');
  assert.equal(I.estimativeTerm(0.5).term, '반반');
  assert.equal(I.estimativeTerm(0.7).term, '높음');
  assert.equal(I.estimativeTerm(0.97).term, '거의 확실');
});

test('주장 검증: 보고가 없으면 사전확률 그대로, 단일 출처 경고', () => {
  const r = I.assessClaim({ prior: 0.3, reports: [] });
  assert.ok(Math.abs(r.posterior - 0.3) < 1e-12);
  assert.ok(r.flags.some((f) => f.id === 'single'));
});

test('주장 검증: 같은 원천을 되풀이한 기사 열 건은 한 건으로 셈', () => {
  const one = I.assessClaim({ prior: 0.3, reports: [{ source: '통신사', reliability: 'B', credibility: 2, stance: 'support' }] });
  const echoes = Array.from({ length: 10 }, (_, i) => ({ source: `매체${i}`, origin: '통신사', reliability: 'B', credibility: 2, stance: 'support' }));
  const many = I.assessClaim({ prior: 0.3, reports: echoes });
  assert.ok(Math.abs(many.posterior - one.posterior) < 1e-12);
  assert.equal(many.independentSources, 1);
  assert.ok(many.flags.some((f) => f.id === 'circular'));
});

test('주장 검증: 독립된 믿을 만한 출처 둘이 뒷받침하면 확률이 오르고 신빙성 1 제안', () => {
  const r = I.assessClaim({
    prior: 0.3,
    reports: [
      { source: '공시', reliability: 'A', credibility: 1, stance: 'strong_support' },
      { source: '감사보고서', reliability: 'B', credibility: 2, stance: 'support' }
    ]
  });
  assert.ok(r.posterior > 0.7);
  assert.equal(r.suggestedCredibility.grade, 1);
  assert.ok(!r.flags.some((f) => f.id === 'single'));
});

test('주장 검증: 믿을 수 없는 출처는 거의 움직이지 못하고, 반박과 뒷받침이 섞이면 경고', () => {
  const weak = I.assessClaim({ prior: 0.5, reports: [{ source: '익명 게시판', reliability: 'E', credibility: 5, stance: 'strong_support' }] });
  assert.ok(weak.posterior < 0.55);
  assert.ok(weak.flags.some((f) => f.id === 'weak'));
  const mixed = I.assessClaim({
    prior: 0.5,
    reports: [
      { source: '가', reliability: 'B', credibility: 2, stance: 'support' },
      { source: '나', reliability: 'B', credibility: 2, stance: 'contradict' }
    ]
  });
  assert.ok(mixed.flags.some((f) => f.id === 'conflict'));
});

test('주장 검증: 오래된 보고 표시', () => {
  const r = I.assessClaim({
    prior: 0.5,
    asOf: '2026-12-24',
    reports: [{ source: '가', reliability: 'B', credibility: 2, stance: 'support', date: '2026-10-01' }]
  });
  assert.ok(r.flags.some((f) => f.id === 'stale'));
});

test('경쟁가설 분석: 가장 덜 반박된 가설이 1위, 핵심 증거와 쓸모없는 증거를 찾음', () => {
  const r = I.analyzeACH({
    hypotheses: ['가', '나'],
    evidence: [
      { text: 'e1', ratings: ['C', 'C'] }, // 모두 일치: 진단력 없음
      { text: 'e2', credibility: 'H', relevance: 'H', ratings: ['N', 'II'] }, // 이것 하나가 '나'를 밀어냄
      { text: 'e3', ratings: ['N', 'CC'] }
    ]
  });
  assert.equal(r.leading, '가');
  assert.deepEqual(r.nonDiagnostic, [0]);
  assert.deepEqual(r.pivotal, [1]); // e2가 틀렸다면 '나'가 1위
});

test('경쟁가설 분석: 뒷받침이 많아도 강한 반박 하나가 있으면 뒤로 감', () => {
  const r = I.analyzeACH({
    hypotheses: ['인기 가설', '대안'],
    evidence: [
      { text: 'a', ratings: ['CC', 'N'] },
      { text: 'b', ratings: ['CC', 'N'] },
      { text: 'c', ratings: ['CC', 'N'] },
      { text: 'd', credibility: 'H', relevance: 'H', ratings: ['II', 'C'] }
    ]
  });
  assert.equal(r.leading, '대안');
});

test('교차 보도: 비슷한 제목을 묶고, 같은 언론사는 한 곳으로 셈', () => {
  const { items, stories } = I.clusterStories([
    { title: '[속보] 한국은행 기준금리 연 2.50%로 동결', outlet: '연합뉴스', publishedAt: '2026-12-24T01:00:00Z' },
    { title: '한국은행, 기준금리 연 2.50% 동결…3연속', outlet: '한국경제', publishedAt: '2026-12-24T01:30:00Z' },
    { title: '한은 기준금리 연 2.50%로 동결 (종합)', outlet: '연합뉴스', publishedAt: '2026-12-24T02:00:00Z' },
    { title: '뉴욕증시 혼조 마감', outlet: 'CNBC', publishedAt: '2026-12-24T01:00:00Z' }
  ]);
  assert.equal(items[0].storyId, items[1].storyId);
  assert.equal(items[0].outlets, 2);
  assert.equal(items[3].outlets, 1);
  assert.equal(stories.length, 1);
  assert.equal(I.corroborationLabel(1).level, 'single');
  assert.equal(I.corroborationLabel(4).text, '4개 매체 보도');
});

test('교차 보도: 시간 차이가 크면 묶지 않음', () => {
  const { items } = I.clusterStories([
    { title: '코스피 2,700선 회복', outlet: 'A', publishedAt: '2026-11-01T00:00:00Z' },
    { title: '코스피 2,700선 회복', outlet: 'B', publishedAt: '2026-12-01T00:00:00Z' }
  ]);
  assert.notEqual(items[0].storyId, items[1].storyId);
});
