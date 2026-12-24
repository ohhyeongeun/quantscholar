// 주장 검증: 출처별 보고를 모아 베이즈 방식으로 확률을 고치고, 같은 원천을 되풀이한 보고(순환 보고)를
// 한 번만 세며, 단일 출처·오래된 정보·모순을 표시합니다.
// 방법: 우도비(likelihood ratio) 갱신. 출처 신뢰도 r은 "이 보고가 실제 정보를 담고 있을 확률"로 보고,
//       유효 우도비 LR_eff = r·LR + (1 − r) 로 1(무정보) 쪽으로 줄입니다. 이 식은 이 프로젝트의 가정입니다.

import { SOURCE_RELIABILITY, INFO_CREDIBILITY, confidenceLevel, estimativeTerm } from './grading.js';

const STANCE_LR = { strong_support: 4, support: 2, neutral: 1, contradict: 0.5, strong_contradict: 0.25 };
export const STANCES = {
  strong_support: '강하게 뒷받침',
  support: '뒷받침',
  neutral: '관련 없음',
  contradict: '반박',
  strong_contradict: '강하게 반박'
};

const DAY = 86400000;

/**
 * @param {{prior?: number, asOf?: string, staleDays?: number, reports: Array<{source: string, origin?: string,
 *   reliability: 'A'|'B'|'C'|'D'|'E'|'F', credibility?: 1|2|3|4|5|6, stance: keyof STANCE_LR, date?: string, lr?: number}>}} p
 *   origin: 이 보고가 기대는 1차 원천 (같은 보도자료·같은 통신사 기사면 같은 값). 비우면 source 자체를 원천으로 봅니다.
 */
export function assessClaim({ prior = 0.5, reports = [], asOf = null, staleDays = 30 }) {
  const now = asOf ? Date.parse(asOf) : Date.now();
  const scored = reports.map((r) => {
    const rel = SOURCE_RELIABILITY[r.reliability]?.weight ?? 0.5;
    const cred = INFO_CREDIBILITY[r.credibility ?? 6]?.weight ?? 0.5;
    const baseLr = r.lr ?? STANCE_LR[r.stance] ?? 1;
    // 신빙성이 낮은 정보는 뒷받침 쪽 증거력을 더 줄입니다 (반박은 그대로 둡니다).
    const r2 = baseLr > 1 ? rel * (0.5 + cred / 2) : rel;
    const lrEff = r2 * baseLr + (1 - r2);
    const age = r.date ? (now - Date.parse(r.date)) / DAY : null;
    return { ...r, origin: (r.origin || r.source || '').trim(), lrEff, weight: r2, ageDays: age };
  });
  // 원천별로 묶어 증거력이 가장 큰 보고 하나만 셉니다.
  const byOrigin = new Map();
  for (const r of scored) {
    const cur = byOrigin.get(r.origin);
    if (!cur || Math.abs(Math.log(r.lrEff)) > Math.abs(Math.log(cur.lrEff))) byOrigin.set(r.origin, r);
  }
  const counted = [...byOrigin.values()];
  const logOdds0 = Math.log(prior / (1 - prior));
  const logOdds = logOdds0 + counted.reduce((a, r) => a + Math.log(r.lrEff), 0);
  const posterior = 1 / (1 + Math.exp(-logOdds));

  const supporting = counted.filter((r) => r.lrEff > 1);
  const contradicting = counted.filter((r) => r.lrEff < 1);
  const strongSupport = supporting.filter((r) => ['A', 'B'].includes(r.reliability));
  const flags = [];
  if (counted.length <= 1) flags.push({ id: 'single', text: '독립된 원천이 하나뿐입니다. 다른 경로로 확인할 때까지 단정하지 마세요.' });
  const circular = scored.length - counted.length;
  if (circular > 0) flags.push({ id: 'circular', text: `같은 원천을 되풀이한 보고 ${circular}건은 한 번만 셌습니다 (순환 보고 주의).` });
  if (contradicting.length && supporting.length) flags.push({ id: 'conflict', text: '뒷받침과 반박이 함께 있습니다. 어느 쪽이 더 직접적인 근거인지 따져 보세요.' });
  const stale = scored.filter((r) => r.ageDays != null && r.ageDays > staleDays);
  if (stale.length) flags.push({ id: 'stale', text: `${staleDays}일보다 오래된 보고가 ${stale.length}건 있습니다. 상황이 바뀌었을 수 있습니다.` });
  if (supporting.length && supporting.every((r) => ['D', 'E', 'F'].includes(r.reliability))) {
    flags.push({ id: 'weak', text: '뒷받침하는 출처가 모두 신뢰도 D 이하이거나 판단할 수 없는 출처입니다.' });
  }
  if (Math.abs(posterior - prior) < 0.05 && counted.length) flags.push({ id: 'nondiagnostic', text: '모은 보고로는 판단이 거의 바뀌지 않습니다. 가설을 가르는 증거를 찾아보세요.' });

  // NATO 1~6 신빙성 제안: 독립 확인 수와 모순으로 정합니다.
  let suggested;
  if (strongSupport.length >= 2 && !contradicting.length) suggested = 1;
  else if (posterior >= 0.75 && supporting.length >= 1) suggested = 2;
  else if (posterior >= 0.5) suggested = 3;
  else if (posterior >= 0.25) suggested = 4;
  else if (counted.length) suggested = 5;
  else suggested = 6;

  return {
    prior,
    posterior,
    term: estimativeTerm(posterior),
    independentSources: counted.length,
    counted,
    suggestedCredibility: { grade: suggested, ...INFO_CREDIBILITY[suggested] },
    confidence: confidenceLevel({
      independentSources: supporting.length,
      contradictions: contradicting.length,
      highReliabilityShare: supporting.length ? strongSupport.length / supporting.length : 0
    }),
    flags
  };
}
