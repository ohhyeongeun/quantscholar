// Bailey & López de Prado (2014), Eq. (2), independently implemented.
// https://doi.org/10.3905/jpm.2014.40.5.094
import { normCdf, normInv } from './math.js';

const EULER = 0.5772156649015329;
export const DSR_EXAMPLE = Object.freeze({
  annualSharpe: 2.5, annualTrialVariance: 0.5, observationsPerYear: 250,
  observations: 1250, independentTrials: 100, skewness: -3, kurtosis: 10
});

/** Sharpe ratios and variance in annualized units; moments are per-observation return moments.
 *  N counts independent trials, or a separately justified effective independent count.
 *  N=1 has zero selection hurdle (no multiple trials). Pearson kurtosis, not excess.
 */
export function deflatedSharpeRatio({
  annualSharpe, annualTrialVariance, observationsPerYear, observations,
  independentTrials, skewness, kurtosis
}) {
  if (![annualSharpe, annualTrialVariance, observationsPerYear, observations,
    independentTrials, skewness, kurtosis].every(Number.isFinite) ||
    annualTrialVariance < 0 || !Number.isInteger(observationsPerYear) || observationsPerYear < 1 ||
    !Number.isInteger(observations) || observations < 2 ||
    !Number.isInteger(independentTrials) || independentTrials < 1 || independentTrials > 1e6 ||
    kurtosis < 1 + skewness ** 2 - 1e-10) {
    throw new RangeError('시행 수, 관측 수, 분산과 수익률 모멘트를 확인하세요.');
  }
  const scale = Math.sqrt(observationsPerYear);
  const sharpe = annualSharpe / scale;
  const trialVariance = annualTrialVariance / observationsPerYear;
  const n = independentTrials;
  const hurdle = n === 1 || trialVariance === 0 ? 0 :
    Math.sqrt(trialVariance) * ((1 - EULER) * normInv(1 - 1 / n) + EULER * normInv(1 - 1 / (n * Math.E)));
  const denominator = 1 - skewness * sharpe + (kurtosis - 1) * sharpe ** 2 / 4;
  if (!(denominator > 0) || !Number.isFinite(denominator) || !Number.isFinite(hurdle)) {
    throw new RangeError('샤프 비율의 표준오차를 계산할 수 없습니다.');
  }
  const standardError = Math.sqrt(denominator / (observations - 1));
  if (!(standardError > 0)) throw new RangeError('샤프 비율의 표준오차를 계산할 수 없습니다.');
  const z = (sharpe - hurdle) / standardError;
  return { dsr: normCdf(z), psr: normCdf(sharpe / standardError), hurdle,
    annualHurdle: hurdle * scale, perPeriodSharpe: sharpe, standardError };
}

/** Keep a dense curve for small N and bounded chart work for large N. */
export function dsrSensitivity(input) {
  const max = Math.max(100, input.independentTrials);
  const ns = new Set([1, input.independentTrials, max]);
  for (let i = 0; i <= 120; i++) ns.add(1 + Math.round((max - 1) * i / 120));
  return [...ns].sort((a,b)=>a-b).map(n => ({ n,
    ...deflatedSharpeRatio({ ...input, independentTrials:n }) }));
}
