// 출처·정보 평가 등급과 확률 표현.
//  - 출처 신뢰도(A~F)와 정보 신빙성(1~6)을 따로 매기는 방식은 NATO 정보 교리(AJP-2.1, 옛 STANAG 2511)에
//    공개된 "Admiralty 체계"를 따릅니다. 두 축을 섞지 않는 것이 핵심입니다.
//  - 확률 표현 구간은 미국 국가정보장실(ODNI) 분석 기준 ICD 203에 공개된 표를 우리말로 옮긴 것입니다.
//  - 등급을 숫자(가중치)로 바꾸는 값은 이 프로젝트가 정한 가정입니다. 공식 기준에는 숫자가 없습니다.

export const SOURCE_RELIABILITY = {
  A: { label: '완전히 믿을 수 있음', note: '진정성·역량에 의심이 없고 늘 믿을 만했음', weight: 0.95 },
  B: { label: '대체로 믿을 수 있음', note: '조금 의심되지만 대부분 믿을 만했음', weight: 0.8 },
  C: { label: '어느 정도 믿을 수 있음', note: '의심되지만 과거에 믿을 만했던 적이 있음', weight: 0.6 },
  D: { label: '대체로 믿기 어려움', note: '상당히 의심됨', weight: 0.35 },
  E: { label: '믿을 수 없음', note: '과거에 믿을 수 없었음', weight: 0.1 },
  F: { label: '판단할 수 없음', note: '근거가 모자라 판단 못 함', weight: 0.5 }
};

export const INFO_CREDIBILITY = {
  1: { label: '확인됨', note: '독립된 다른 출처가 확인함, 논리적이고 다른 정보와 맞음', weight: 0.95 },
  2: { label: '아마 사실', note: '확인되진 않았지만 논리적이고 다른 정보와 맞음', weight: 0.75 },
  3: { label: '사실일 수도', note: '확인 안 됨, 그럴듯하고 어느 정도 맞음', weight: 0.55 },
  4: { label: '의심스러움', note: '확인 안 됨, 가능은 하지만 논리가 약함', weight: 0.3 },
  5: { label: '사실 같지 않음', note: '확인 안 됨, 비논리적이고 다른 정보와 어긋남', weight: 0.1 },
  6: { label: '판단할 수 없음', note: '근거가 모자람', weight: 0.5 }
};

/** "B2" 같은 등급 문자열을 풀어 설명과 가중치를 돌려줍니다 */
export function parseGrade(code) {
  const m = /^\s*([A-Fa-f])\s*([1-6])\s*$/.exec(String(code ?? ''));
  if (!m) throw new RangeError('등급은 A~F와 1~6을 붙인 꼴이어야 합니다 (예: B2)');
  const s = SOURCE_RELIABILITY[m[1].toUpperCase()];
  const c = INFO_CREDIBILITY[m[2]];
  return { code: `${m[1].toUpperCase()}${m[2]}`, source: s, info: c };
}

// ICD 203 확률 표현 (구간 하한·상한, 백분율)
export const ESTIMATIVE_TERMS = [
  { term: '거의 가능성 없음', en: 'almost no chance', lo: 1, hi: 5 },
  { term: '매우 낮음', en: 'very unlikely', lo: 5, hi: 20 },
  { term: '낮음', en: 'unlikely', lo: 20, hi: 45 },
  { term: '반반', en: 'roughly even chance', lo: 45, hi: 55 },
  { term: '높음', en: 'likely', lo: 55, hi: 80 },
  { term: '매우 높음', en: 'very likely', lo: 80, hi: 95 },
  { term: '거의 확실', en: 'almost certain', lo: 95, hi: 99 }
];

/** 확률(0~1)을 표현 단어로 */
export function estimativeTerm(p) {
  const pct = p * 100;
  return ESTIMATIVE_TERMS.find((t) => pct < t.hi) ?? ESTIMATIVE_TERMS[ESTIMATIVE_TERMS.length - 1];
}

/** 분석 신뢰 수준(판단의 근거가 얼마나 단단한가)은 확률과 따로 표시합니다 */
export function confidenceLevel({ independentSources, contradictions, highReliabilityShare }) {
  if (independentSources >= 3 && contradictions === 0 && highReliabilityShare >= 0.5) return { level: '높음', note: '독립 출처 여럿이 일관되게 뒷받침' };
  if (independentSources >= 2 && contradictions <= 1) return { level: '보통', note: '뒷받침은 있지만 출처나 일관성에 빈틈' };
  return { level: '낮음', note: '출처가 하나뿐이거나 서로 어긋나는 정보가 큼' };
}
