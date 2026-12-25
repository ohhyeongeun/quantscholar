// 질문 다듬기 엔진: 두루뭉술한 질문을 (1) 전문 개념으로 바꾸고(Reframe) (2) 전문가가 더 확인할 것을 더해
// 깊게 만들고(Sharpen) (3) 연구 질문이면 자료로 잴 수 있는지와 분석 단위를 점검합니다(연구 점검).
//
// 아이디어 출처 (자세한 목록은 docs/inquiry.md):
// - Lauren Tan(poteto), pstack의 reframe·sharpen 스킬 (github.com/cursor/plugins, MIT)
// - devninjadev, NinjaAssist 0.19.0·NinjaStudy 2.7.0 (자동 판단, 금융·연구용 확장 아이디어)
// - 소개 글: arca.live/b/stock/193267042 (조선닌자핫토리, 2026-12-24)
// 위 저장소의 프롬프트나 코드는 복사하지 않았습니다. 이 엔진은 언어 모델 없이 규칙과 개념 사전으로 동작하므로
// 원본처럼 웹에서 용어를 찾아 확인하지 못합니다. 그래서 모든 결과를 "확인됨"과 "확인할 것"으로 나눠 보여 줍니다.

import { CONCEPTS, FAMILIES, NEIGHBORS } from './concepts.js';
import { withCues } from './cues.js';

const norm = (s) => String(s ?? '').toLowerCase().replace(/\s+/g, ' ').trim();
// 'od'나 'per'처럼 영문자로만 된 단서는 낱말 하나로 떨어질 때만 셉니다(good, properly 속의 글자는 아님).
const has = (q, re) => new RegExp(/^[a-z]+$/.test(re) ? `\\b${re}\\b` : re, 'i').test(q);

// ── 질문의 종류 ──
const LOOKUP = ['(주가|시세|종가|환율|금리)\\s*(얼마|알려|조회)', '얼마(야|임|예요|인가|지)?\\??$', '현재\\s*(가|가격)', '몇\\s*(시|일|원)'];
const DEFINITION = ['(이|가|란|은|는)?\\s*(뭐|무엇|뭔)(야|임|예요|인가|지|죠)?\\??$', '뜻', '정의', '란\\??$', '설명해'];
const CALC = ['계산', '구해', '산출', '돌려', '얼마나 (떨어|올)'];
const VAGUE = ['제대로', '괜찮', '이유', '맞(나|아|는지)', '언제', '왜', '어떻게 될', '영향', '좋(아|을까|은가)', '돌아설', '될까', '할까', '인지', '버틸', '안전', '위험할까'];
const ANALYSIS = ['백테스트', '검증', '분석', '비교', '효과', '먹히', '통하', '유효', '전략', '연구', '논문', '가설'];
const RESEARCH = ['연구', '논문', '가설', '자료', '데이터', '표본', '변수', '측정', '분석 단위', '통계'];

// 질문 안에 이미 정해 둔 것: 다시 검토하지 않습니다.
const SPEC = {
  period: '(\\d+\\s*(년|개월|달|주|일)|20\\d\\d|19\\d\\d|최근\\s*\\d+)',
  metric: '(mdd|최대\\s*낙폭|샤프|소르티노|\\bc?var\\b|베타|변동성|상관|수익률|\\b(per|pbr|roe)\\b)',
  method: '(이동평균|이평|모멘텀|사건 연구|회귀|garch|워크포워드|몬테카를로|dcf)',
  benchmark: '(코스피|코스닥|s&p|나스닥|kospi|kosdaq|nasdaq|벤치마크)',
  cost: '(수수료|거래비용|세금|슬리피지)'
};

/** 질문에서 이미 정해진 부분 */
export function specifiedParts(question) {
  const q = withCues(norm(question));
  return Object.fromEntries(Object.entries(SPEC).map(([k, re]) => [k, has(q, re)]));
}

/** 질문이 가리킬 수 있는 문제 묶음과 점수 */
export function matchFamilies(question) {
  const q = withCues(norm(question));
  return Object.entries(FAMILIES)
    .map(([id, f]) => ({ id, name: f.name, sign: f.sign, score: f.signals.filter((s) => has(q, s)).length }))
    .filter((f) => f.score > 0)
    .sort((a, b) => b.score - a.score);
}

/**
 * 자동 판단: Reframe과 Sharpen을 쓸지 정합니다.
 * - 단순 조회·정의·이미 정해진 계산 → 둘 다 쓰지 않음
 * - 두루뭉술한 판단 질문 → 둘 다
 * - 분석·백테스트처럼 할 일이 정해진 질문 → Sharpen, 용어가 흐리면 Reframe도
 * force = { reframe: true/false, sharpen: true/false }로 직접 부를 수 있습니다.
 */
export function route(question, force = {}) {
  const q = withCues(norm(question));
  const families = matchFamilies(q);
  const spec = specifiedParts(q);
  const specCount = Object.values(spec).filter(Boolean).length;
  const isLookup = LOOKUP.some((p) => has(q, p));
  const isDefinition = DEFINITION.some((p) => has(q, p)) && norm(question).length < 30;
  const isCalc = CALC.some((p) => has(q, p)) && specCount >= 2;
  const vague = VAGUE.some((p) => has(q, p));
  const analysis = ANALYSIS.some((p) => has(q, p));
  const research = RESEARCH.filter((p) => has(q, p)).length >= 1 && families.some((f) => ['mobility_research', 'spatial_unit'].includes(f.id) || analysis);

  let kind;
  let reframe;
  let sharpen;
  let reason;
  if (!q) {
    [kind, reframe, sharpen, reason] = ['empty', false, false, '질문이 비어 있습니다'];
  } else if (isLookup || isDefinition) {
    [kind, reframe, sharpen, reason] = ['lookup', false, false, '값을 찾거나 뜻을 묻는 질문이라 바로 답하면 됩니다'];
  } else if (isCalc && !vague) {
    [kind, reframe, sharpen, reason] = ['calculation', false, false, '기간·지표가 이미 정해진 계산이라 바로 계산하면 됩니다'];
  } else if (analysis && !vague) {
    kind = 'analysis';
    sharpen = true;
    reframe = families.length === 0 || specCount === 0 ? 'conditional' : false;
    reason = '할 일이 정해진 분석이라 깊이를 더하고, 용어가 흐릴 때만 개념을 붙입니다';
  } else if (vague) {
    [kind, reframe, sharpen, reason] = ['judgment', true, true, '판단이 필요한 두루뭉술한 질문이라 개념과 깊이를 모두 더합니다'];
  } else {
    kind = 'open';
    reframe = families.length ? 'conditional' : false;
    sharpen = families.length > 0;
    reason = families.length ? '주제는 보이지만 무엇을 알고 싶은지 흐려 깊이를 더합니다' : '알아볼 개념을 찾지 못했습니다. 더 구체적으로 적어 보세요';
  }
  if (force.reframe != null) reframe = force.reframe;
  if (force.sharpen != null) sharpen = force.sharpen;
  return { kind, reframe, sharpen, research, reason, families, specified: spec };
}

const toolNote = (c) =>
  c.status === 'computable' ? { verified: `QuantScholar에서 바로 계산: ${c.tool}` } : c.status === 'conceptual' ? { verified: '자료 없이 적용하는 개념' } : { toVerify: '이 앱에 없는 자료가 필요' };

/** Reframe: 문제 이름 붙이기, 용어 가르치기, 옆 학문, 놓치기 쉬운 것, 새 말로 다시 쓰기 */
export function reframe(question, { maxTerms = 10 } = {}) {
  const fams = matchFamilies(question);
  const top = fams.slice(0, 3);
  const famIds = new Set(top.map((f) => f.id));
  const q = withCues(norm(question));
  const terms = CONCEPTS.filter((c) => famIds.has(c.family))
    .map((c) => {
      const named = [c.ko, c.en].some((t) => q.includes(norm(t)));
      const famRank = top.findIndex((f) => f.id === c.family);
      return { ...c, named, rank: famRank * 10 + (c.status === 'computable' ? 0 : 1) - (named ? 5 : 0) };
    })
    .sort((a, b) => a.rank - b.rank)
    .slice(0, maxTerms)
    .map((c) => ({
      id: c.id,
      term: `${c.ko} (${c.en})`,
      plain: c.plain,
      names: FAMILIES[c.family].sign,
      measure: c.measure,
      asksFor: c.status === 'computable' ? `${c.measure}로 직접 재 볼 수 있음` : `${c.measure}에 필요한 자료를 요청할 수 있음`,
      refs: c.refs.map((r) => ({ ...r, state: '서지만 적음, 원문 확인 필요' })),
      ...toolNote(c)
    }));
  const neighbors = top.flatMap((f) => (NEIGHBORS[f.id] ?? []).map((n) => ({ ...n, family: f.name }))).slice(0, 3);
  const blindSpots = blindSpotsFor(top.map((f) => f.id));
  const lead = terms.slice(0, 3).map((t) => t.term.split(' (')[0]);
  const rewritten = top.length
    ? `"${question.trim()}"를 ${top[0].name} 문제로 보면, ${lead.join('·')}을(를) 재서 답할 수 있는 질문이 됩니다.`
    : '알맞은 개념을 찾지 못했습니다. 무엇이 어떻게 될까 걱정되는지, 무엇과 비교하고 싶은지 한 줄 더 적어 주세요.';
  return {
    candidates: top.map((f) => ({ name: f.name, sign: f.sign })),
    ambiguous: top.length > 1 && top[0].score === top[1].score,
    terms,
    neighbors,
    blindSpots,
    rewritten
  };
}

function blindSpotsFor(ids) {
  const out = [];
  if (ids.includes('crash_comovement')) out.push('변동성이 커지면 상관도 커 보입니다. 위기 때 상관 상승이 착시인지 변동성을 보정해 확인하세요(Forbes–Rigobon).');
  if (ids.includes('policy_event')) out.push('발표 내용보다 시장 예상과의 차이(서프라이즈)가 가격을 움직입니다. 이미 반영된 부분을 빼고 보세요.');
  if (ids.includes('strategy_validity')) out.push('여러 설정을 시험했다면 그 횟수만큼 우연히 좋은 결과가 나올 확률이 커집니다.');
  if (ids.includes('diversification')) out.push('종목 수가 많아도 같은 요인(금리, 달러, 반도체 경기)에 걸려 있으면 분산이 아닙니다.');
  if (ids.includes('cycle_turning')) out.push('경기 지표는 나중에 수정됩니다. 당시에 발표된 값(실시간 자료)으로 판단했는지 확인하세요.');
  if (ids.includes('valuation')) out.push('싸 보이는 이유가 이익 감소일 수 있습니다(가치 함정).');
  if (ids.includes('rumor_check')) out.push('여러 기사가 같은 익명 출처를 되풀이하면 확인 한 번으로 세야 합니다.');
  if (ids.includes('mobility_research') || ids.includes('spatial_unit')) out.push('지역 단위 집계로 개인의 이동을 말하면 생태학적 오류가 됩니다. 구역을 바꿔도 결과가 같은지 보세요(MAUP).');
  if (!out.length) out.push('질문이 기대는 가정 하나를 적고, 그 가정이 틀리면 결론이 어떻게 바뀌는지 확인하세요.');
  return out;
}

// ── Sharpen ──
const SHARPEN = {
  policy_event: {
    expert: ['침체 대응 인하와 예방적 인하를 나눠 봅니다', '첫 인하와 이후 인하를 나눕니다', '예상된 결정과 서프라이즈를 나눕니다', '발표 전 몇 주 동안 이미 반영된 움직임을 봅니다'],
    sources: ['한국은행·연준 결정문과 회의록 원문', '금리선물·OIS 가격(시장 기대)', 'NBER 경기 판정, 통계청 경기종합지수'],
    methods: ['사건 연구: 시장모형으로 정상 수익을 빼고 누적 초과수익(CAR)', '0일, 3·6·12개월 수익 비교', '사건 수와 각 사건의 기여를 함께 표시'],
    robustness: ['사건 고르는 규칙을 바꿔도 결론이 같은가', '이상치 사건 하나를 빼면 어떻게 되나', '표본 사건 수가 몇 개인가(10개 미만이면 결론을 약하게)']
  },
  strategy_validity: {
    expert: ['고를 때 쓰지 않은 기간에서 다시 확인합니다', '거래비용과 회전율을 넣습니다', '시험한 설정의 수를 기록합니다', '그 당시 알 수 있던 정보만 썼는지 봅니다'],
    sources: ['수정주가(배당·분할 반영) 원자료', '당시 기준 종목 목록(상장폐지 포함)'],
    methods: ['워크포워드 검증', '비용률 바꿔 가며 민감도', '계속 보유와 같은 위험에서 비교(샤프·MDD)'],
    robustness: ['기간을 반으로 나눠도 같은가', '변수 값을 조금 바꿔도 같은가', '다른 시장·자산에서도 되는가']
  },
  crash_comovement: {
    expert: ['하락일만 골라 상관을 다시 잽니다', '극단 손실이 겹치는 비율을 봅니다', '공통 요인(금리·환율·시장)에 대한 노출을 봅니다'],
    sources: ['일별 수익률 원자료(같은 시간대 종가)', '요인 자료(금리, 환율, 시장지수)'],
    methods: ['조건부 상관(하위 20%일 vs 나머지)', '하방 꼬리 의존성', '하방 베타'],
    robustness: ['하락일 기준(10%, 20%)을 바꿔도 같은가', '2008, 2020 같은 특정 위기를 빼면 어떤가']
  },
  diversification: {
    expert: ['비중이 아니라 위험 기여를 봅니다', '사실상 몇 개에 나눠 걸었는지(유효 종목 수) 봅니다', '하락장에서의 상관을 따로 봅니다'],
    sources: ['보유 종목의 일별 수익률', '각 ETF의 구성 종목(겹침 확인)'],
    methods: ['위험 기여도', '분산 비율', '스트레스 시나리오(금리 급등, 환율 급등)'],
    robustness: ['추정 기간을 바꿔도 위험 기여 순위가 같은가']
  },
  downside_risk: {
    expert: ['최대낙폭과 함께 회복 기간을 봅니다', '시장이 떨어질 때 몇 %만큼 따라 떨어졌나(하락 포착률)', '최악 5% 날의 평균 손실(CVaR)'],
    sources: ['배당 포함 총수익 자료'],
    methods: ['하방 베타', '상승·하락 포착률', '역사적·코니시–피셔 VaR'],
    robustness: ['위기 구간을 포함한 기간인가', '기간을 늘리면 결론이 바뀌나']
  },
  volatility_regime: {
    expert: ['변동성이 얼마나 오래 이어지는지(지속성) 봅니다', '분포 꼬리가 두꺼운지 봅니다'],
    sources: ['일별 수익률', 'VIX·VKOSPI 같은 내재 변동성'],
    methods: ['GARCH(1,1)', 'EWMA 변동성', '자크–베라·융–박스 검정'],
    robustness: ['추정 기간을 바꿔도 지속성이 비슷한가']
  },
  cycle_turning: {
    expert: ['먼저 움직이는 지표(주문, 재고, 수출)를 봅니다', '발표 당시 값으로 판단했는지 봅니다', '과거 전환점에서 지표가 몇 달 앞섰는지 셉니다'],
    sources: ['관세청 수출입 통계', '통계청 출하·재고', '기업 공시(전자공시 DART)의 수주 잔고'],
    methods: ['시차 교차상관', '출하–재고 순환도', '여러 시나리오로 범위 제시'],
    robustness: ['과거 전환점 몇 번에서 맞았고 몇 번 틀렸나']
  },
  valuation: {
    expert: ['지금 가격이 뜻하는 성장률을 거꾸로 계산합니다', '같은 업종 비교와 현금흐름 두 길로 교차 확인합니다', '이익 추정치가 내려가는 중인지 봅니다'],
    sources: ['사업보고서·분기보고서 원문(전자공시 DART, SEC EDGAR)'],
    methods: ['DCF와 민감도', '내재 성장률', '잔여이익모형'],
    robustness: ['할인율 ±1%p, 성장률 ±1%p에 결론이 버티나']
  },
  rumor_check: {
    expert: ['처음 말한 곳(1차 원천)을 찾습니다', '같은 원천을 되풀이한 기사는 한 번으로 셉니다', '반대 증거를 일부러 찾습니다'],
    sources: ['공시 원문, 회사 발표, 규제기관 자료'],
    methods: ['출처·정보 등급(A1~F6)', '경쟁가설 분석', '사전확률에서 갱신'],
    robustness: ['가장 믿을 만한 보고 하나를 빼도 결론이 같은가']
  },
  mobility_research: {
    expert: ['개인 궤적 자료인지 지역 집계 자료인지 먼저 봅니다', '주장하는 단위(개인/지역)와 자료 단위를 맞춥니다', '방문 목적·시간대를 나눕니다'],
    sources: ['개인 궤적(GPS·통신) 자료', '지역 간 통행(OD) 집계', '교통카드 승하차 자료'],
    methods: ['출발지 다양성(엔트로피)', '유입권역 반경', '개인 자료가 있으면 회전반경'],
    robustness: ['행정동·격자로 단위를 바꿔도 같은가', '평일·주말을 나눠도 같은가']
  },
  spatial_unit: {
    expert: ['구역 단위를 바꿔 다시 집계합니다', '가까운 지역끼리 값이 닮았는지 봅니다'],
    sources: ['행정경계·집계구 경계 파일', '격자 통계'],
    methods: ['여러 단위 재집계 비교', '모란 I'],
    robustness: ['경계를 조금 옮겨도 결론이 같은가']
  }
};

const OUTSIDE = [
  '다른 출처의 자료로 같은 숫자를 다시 계산해 봅니다',
  '분석 전에 판단 기준(기간, 지표, 성공 기준)을 먼저 적어 둡니다',
  '결론에 반대되는 결과가 나오면 무엇을 바꿀지 미리 정합니다',
  '검증실에 주장으로 넣어 출처 등급과 반대 증거를 함께 기록합니다'
];

/** Sharpen: 더 큰 일이 아니라 더 깊은 일로. 이미 정한 것은 건드리지 않습니다 */
export function sharpen(question) {
  const fams = matchFamilies(question).slice(0, 2);
  const spec = specifiedParts(question);
  const ids = fams.map((f) => f.id);
  const pick = (key) => [...new Set(ids.flatMap((id) => SHARPEN[id]?.[key] ?? []))];
  const kept = Object.entries(spec)
    .filter(([, v]) => v)
    .map(([k]) => ({ period: '기간', metric: '지표', method: '방법', benchmark: '비교 대상', cost: '비용' })[k]);
  const methods = pick('methods').filter((m) => !(spec.method && /이동평균|모멘텀|사건 연구|회귀|GARCH|워크포워드|몬테카를로|DCF/i.test(m) && norm(question).includes(norm(m.split(/[:(]/)[0]))));
  const steps = [];
  if (!spec.period) steps.push('기간을 정하세요: 위기 구간이 들어간 기간과 빠진 기간을 둘 다');
  if (!spec.benchmark && ids.some((id) => ['policy_event', 'strategy_validity', 'downside_risk', 'crash_comovement'].includes(id))) steps.push('비교 대상을 정하세요: 시장지수 또는 계속 보유');
  if (!spec.cost && ids.includes('strategy_validity')) steps.push('거래비용을 넣으세요: 한쪽 0.1%부터 바꿔 가며');
  return {
    focus: fams.map((f) => f.name),
    keep: kept,
    expertChecks: pick('expert'),
    closerSources: pick('sources'),
    methods,
    robustness: pick('robustness'),
    outsideCheck: OUTSIDE,
    fillIn: steps,
    deeper: fams.length
      ? `${fams[0].name} 질문으로 다시 쓰면: ${pick('expert').slice(0, 2).join(', ')}. 그다음 ${pick('robustness')[0] ?? '결론이 버티는지'} 확인합니다.`
      : '더 깊게 만들 주제를 찾지 못했습니다.'
  };
}

// ── 연구 점검 (NinjaStudy 아이디어) ──
export const DATA_TYPES = {
  individual: { label: '개인별 궤적·기록(사람마다 따로)', unit: 'individual' },
  aggregate: { label: '지역·집단 집계(OD 통행량, 행정동 통계)', unit: 'area' },
  timeseries: { label: '가격·지표 시계열', unit: 'market' },
  panel: { label: '기업·종목 패널(여러 대상 × 여러 시점)', unit: 'firm' },
  survey: { label: '설문·인터뷰', unit: 'individual' }
};
export const CLAIM_UNITS = { individual: '개인', area: '지역·집단', firm: '기업·종목', market: '시장 전체' };

const CLAIM_STRENGTH = [
  { level: 1, label: '기술', text: '이 자료에서 이런 모습이 보인다' },
  { level: 2, label: '연관', text: 'A와 B가 함께 움직인다' },
  { level: 3, label: '예측', text: 'A로 B를 미리 맞힐 수 있다' },
  { level: 4, label: '인과', text: 'A 때문에 B가 생긴다' }
];

/**
 * 연구 점검: 자료로 개념을 잴 수 있는지, 분석 단위가 맞는지, 다른 설명, 결과가 바뀔 조건, 주장의 세기.
 * @param {string} question
 * @param {{dataType: keyof DATA_TYPES, claimUnit: keyof CLAIM_UNITS, design?: 'observational'|'experiment'|'natural'}} opts
 */
export function researchAudit(question, { dataType = 'aggregate', claimUnit = 'individual', design = 'observational' } = {}) {
  const fams = matchFamilies(question);
  const ids = new Set(fams.slice(0, 3).map((f) => f.id));
  const data = DATA_TYPES[dataType] ?? DATA_TYPES.aggregate;
  const concepts = CONCEPTS.filter((c) => ids.has(c.family));
  const measurable = [];
  const notMeasurable = [];
  for (const c of concepts) {
    const ok = c.needs ? (c.needs === 'individual' ? data.unit === 'individual' : data.unit !== 'market') : true;
    (ok ? measurable : notMeasurable).push({
      term: `${c.ko} (${c.en})`,
      why: ok ? c.measure : c.needs === 'individual' ? '사람마다 따로 기록한 자료가 있어야 잴 수 있습니다' : '지역·집단 자료가 있어야 잴 수 있습니다'
    });
  }
  const warnings = [];
  if (data.unit === 'area' && claimUnit === 'individual')
    warnings.push('지역 집계 자료로 개인에 대해 주장하면 생태학적 오류입니다. 주장을 "이 지역을 찾는 사람들은" 수준으로 낮추거나 개인 자료를 구하세요.');
  if (data.unit === 'individual' && claimUnit === 'area') warnings.push('개인 자료를 지역으로 묶을 때 표본이 그 지역을 대표하는지 확인하세요.');
  if (data.unit === 'market' && claimUnit === 'firm') warnings.push('시장 전체 시계열로 개별 기업을 말하기 어렵습니다. 기업 패널 자료가 필요합니다.');
  if (data.unit === 'area') warnings.push('구역을 어떻게 나누느냐에 따라 결과가 바뀝니다(MAUP). 두 가지 이상 단위로 재집계해 보세요.');

  const alternatives = [
    '거꾸로 된 인과: B가 A를 불렀을 수 있습니다',
    '숨은 공통 원인: 둘 다 제3의 요인(경기, 계절, 인구) 때문일 수 있습니다',
    '표본 선택: 자료에 잡히는 사람·종목만 남았을 수 있습니다',
    '측정 방식의 변화: 기간 중 집계 기준이 바뀌었을 수 있습니다'
  ];
  if (ids.has('mobility_research')) alternatives.push('시설 개장·교통 개통 같은 공급 변화가 수요 변화처럼 보일 수 있습니다');
  if (ids.has('policy_event')) alternatives.push('같은 시기의 다른 발표(실적 시즌, 지정학 사건)가 겹쳤을 수 있습니다');

  const changes = ['기간을 바꿀 때', '공간·대상 단위를 바꿀 때', '이상치를 뺄 때', '다른 자료 출처로 바꿀 때'];
  const maxLevel = design === 'experiment' ? 4 : design === 'natural' ? 4 : 2;
  return {
    data: data.label,
    claimUnit: CLAIM_UNITS[claimUnit] ?? claimUnit,
    measurable,
    notMeasurable,
    unitWarnings: warnings,
    alternatives,
    conditionsThatChangeResult: changes,
    claimStrength: CLAIM_STRENGTH.map((c) => ({ ...c, supported: c.level <= maxLevel })),
    claimNote:
      design === 'observational'
        ? '관찰 자료만으로는 "연관"까지가 안전합니다. 예측은 표본 밖에서 맞혀 봐야, 인과는 실험이나 자연실험이 있어야 말할 수 있습니다.'
        : '설계가 인과를 뒷받침할 수 있지만, 비교 집단이 정말 비슷한지 확인하세요.'
  };
}

/** 한 번에: 자동 판단 후 필요한 단계만 실행 */
export function analyzeQuestion(question, { force = {}, research = null } = {}) {
  const r = route(question, force);
  const out = { route: r };
  if (r.reframe === true || (r.reframe === 'conditional' && r.families.length)) out.reframe = reframe(question);
  if (r.sharpen) out.sharpen = sharpen(question);
  if (research) out.research = researchAudit(question, research);
  out.ledger = ledger(out);
  return out;
}

/** 확인된 것 / 확인할 것 정리 */
export function ledger(result) {
  const verified = [];
  const toVerify = [];
  for (const t of result.reframe?.terms ?? []) {
    if (t.verified) verified.push(`${t.term}: ${t.verified}`);
    else toVerify.push(`${t.term}: ${t.toVerify}`);
    toVerify.push(`${t.term}의 문헌: ${t.refs.map((x) => x.cite).join('; ')}`);
  }
  if (result.research) {
    for (const m of result.research.notMeasurable) toVerify.push(`${m.term}: ${m.why}`);
  }
  if (result.sharpen) toVerify.push(...result.sharpen.closerSources.map((s) => `원자료 확인: ${s}`));
  return { verified, toVerify };
}

export { CONCEPTS, FAMILIES, NEIGHBORS };
