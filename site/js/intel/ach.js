// 경쟁가설 분석(ACH, Analysis of Competing Hypotheses).
// Richards J. Heuer Jr.의 『Psychology of Intelligence Analysis』(CIA 정보연구센터, 1999, 공개 문서) 8장이 제시한
// 절차를 코드로 옮겼습니다. 핵심은 "가장 많이 뒷받침되는 가설"이 아니라 "가장 덜 반박되는 가설"을 고르는 것입니다.
// 점수 값(CC=+2 … II=−2)과 가중치는 이 프로젝트가 정한 것입니다.

export const ACH_SCORES = { CC: 2, C: 1, N: 0, NA: 0, I: -1, II: -2 };
export const ACH_LABELS = { CC: '매우 일치', C: '일치', N: '중립', NA: '해당 없음', I: '불일치', II: '매우 불일치' };
export const LEVEL_WEIGHT = { H: 1, M: 0.6, L: 0.3 };

/**
 * @param {{hypotheses: string[], evidence: Array<{text: string, credibility?: 'H'|'M'|'L', relevance?: 'H'|'M'|'L',
 *   ratings: Array<keyof ACH_SCORES>}>}} p ratings[i]는 hypotheses[i]에 대한 평가
 */
export function analyzeACH({ hypotheses, evidence }) {
  const w = evidence.map((e) => LEVEL_WEIGHT[e.credibility ?? 'M'] * LEVEL_WEIGHT[e.relevance ?? 'M']);
  const score = (subset) =>
    hypotheses.map((_, h) => {
      let inconsistency = 0;
      let consistency = 0;
      subset.forEach((i) => {
        const s = ACH_SCORES[evidence[i].ratings[h]] ?? 0;
        if (s < 0) inconsistency += w[i] * s;
        else consistency += w[i] * s;
      });
      return { inconsistency, consistency };
    });
  const all = evidence.map((_, i) => i);
  const base = score(all);
  // 불일치가 적은 순, 같으면 일치 점수가 큰 순
  const rankOf = (sc) => sc.map((s, h) => [s.inconsistency, s.consistency, h]).sort((a, b) => b[0] - a[0] || b[1] - a[1]).map((p) => p[2]);
  const order = rankOf(base);

  // 진단력: 가설들 사이 점수 차이가 없으면 판단에 쓸모가 없는 증거입니다.
  const diagnosticity = evidence.map((e) => {
    const s = e.ratings.map((r) => ACH_SCORES[r] ?? 0);
    return Math.max(...s) - Math.min(...s);
  });
  // 민감도: 증거 하나를 빼면 1위가 바뀌는가 → 그 증거가 틀렸을 때 결론이 뒤집힘
  const pivotal = all.filter((i) => rankOf(score(all.filter((j) => j !== i)))[0] !== order[0]);

  const tied = order.filter((h) => base[h].inconsistency === base[order[0]].inconsistency).map((h) => hypotheses[h]);
  return {
    tied: tied.length > 1 ? tied : [],
    ranking: order.map((h) => ({ hypothesis: hypotheses[h], index: h, ...base[h] })),
    leading: hypotheses[order[0]],
    diagnosticity,
    nonDiagnostic: all.filter((i) => diagnosticity[i] === 0),
    pivotal,
    notes: [
      ...(tied.length > 1 ? [`${tied.join(', ')} 가설은 불일치 점수가 같아 아직 가려지지 않았습니다. 이들을 가르는 증거를 찾으세요.`] : []),
      '불일치 점수가 0에 가까울수록 남은 가설입니다. 뒷받침이 많다는 이유만으로 고르지 마세요.',
      pivotal.length
        ? `결론이 증거 ${pivotal.map((i) => i + 1).join(', ')}번에 크게 기대고 있습니다. 이 증거가 거짓·기만일 가능성을 먼저 확인하세요.`
        : '어느 증거 하나를 빼도 1위 가설이 바뀌지 않습니다.',
      '맨 처음 떠올린 가설 밖의 가능성(기만, 우연, 아직 모르는 요인)을 가설에 넣었는지 확인하세요.'
    ]
  };
}

// 판단 점검표 (구조화 분석 기법: 핵심 가정 점검, 인지 편향 점검)
export const BIAS_CHECKLIST = [
  { id: 'confirmation', name: '확증 편향', q: '내 생각과 맞는 정보만 찾지 않았나? 반대 근거를 일부러 찾아봤나?' },
  { id: 'anchoring', name: '기준점 효과', q: '처음 본 숫자나 첫 보도에 판단이 묶여 있지 않나?' },
  { id: 'availability', name: '가용성 편향', q: '최근에 크게 보도된 일이라 실제보다 흔하거나 중요하다고 느끼지 않나?' },
  { id: 'mirror', name: '거울 이미지', q: '상대(기업·정부·시장 참여자)도 나처럼 생각할 거라고 가정하지 않았나?' },
  { id: 'groupthink', name: '집단사고', q: '모두가 같은 말을 해서 따라가고 있지 않나? 독립된 원천인가?' },
  { id: 'deception', name: '기만 가능성', q: '이 정보가 누군가에게 이익이 되도록 꾸며졌을 가능성은? 출처의 동기는?' },
  { id: 'base_rate', name: '기저율 무시', q: '이런 일이 원래 얼마나 자주 일어나는지(사전확률)를 따져 봤나?' },
  { id: 'assumptions', name: '핵심 가정', q: '결론이 서려면 꼭 참이어야 하는 가정은 무엇이고, 그것이 틀리면 결론은 어떻게 되나?' }
];
