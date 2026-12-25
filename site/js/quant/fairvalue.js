// 적정가치 범위: 매출에서 시작하는 FCFF DCF, 역산 DCF, 민감도 표, 몬테카를로 범위.
// 참고: Damodaran, Investment Valuation (성장률·이익률이 서서히 장기 수준으로 가는 FCFF 모형); Koller 외, Valuation.
// 답 하나가 아니라 "가정을 바꾸면 얼마나 달라지는지"를 함께 보여 주려고 만든 모듈입니다.
import { dcf } from './valuation.js';
import { gaussianSampler, seededRandom } from './math.js';

/**
 * 매출 → 잉여현금흐름 → 주당 가치.
 * growth는 첫해 성장률이고, years 동안 직선으로 terminalGrowth까지 내려갑니다.
 * fcfMargin도 같은 방식으로 targetMargin까지 움직입니다(생략하면 그대로).
 */
export function fcffValuation({ revenue, fcfMargin, targetMargin = fcfMargin, growth, terminalGrowth, discountRate, years = 10, netDebt = 0, shares }) {
  if (!(revenue > 0)) throw new RangeError('매출은 0보다 커야 합니다');
  if (!(shares > 0)) throw new RangeError('주식 수는 0보다 커야 합니다');
  if (!Number.isInteger(years) || years < 2 || years > 30) throw new RangeError('예측 기간은 2~30년이어야 합니다');
  if (![fcfMargin, targetMargin, growth, terminalGrowth, discountRate, netDebt].every(Number.isFinite)) throw new RangeError('모든 가정에 숫자를 넣어야 합니다');
  const rows = [];
  let rev = revenue;
  for (let t = 1; t <= years; t++) {
    const w = (t - 1) / (years - 1);
    const g = growth + (terminalGrowth - growth) * w;
    const m = fcfMargin + (targetMargin - fcfMargin) * w;
    rev *= 1 + g;
    rows.push({ year: t, growth: g, revenue: rev, margin: m, fcf: rev * m, pv: (rev * m) / (1 + discountRate) ** t });
  }
  const v = dcf({ cashflows: rows.map((r) => r.fcf), discountRate, terminalGrowth });
  const equity = v.value - netDebt;
  return { enterpriseValue: v.value, equityValue: equity, perShare: equity / shares, pvForecast: v.pvForecast, pvTerminal: v.pvTerminal, terminalShare: v.terminalShare, rows };
}

/** 할인율 × 영구 성장률 민감도 표. 계산할 수 없는 칸은 null */
export function sensitivityGrid(input, { rates, growths }) {
  return rates.map((discountRate) =>
    growths.map((terminalGrowth) => {
      if (discountRate - terminalGrowth < 0.005) return null;
      return fcffValuation({ ...input, discountRate, terminalGrowth }).perShare;
    })
  );
}

/** 역산 DCF: 지금 주가가 맞으려면 첫해 성장률이 얼마여야 하는가. 범위(-50%~150%) 밖이면 null */
export function impliedGrowth(input, price, { lo = -0.5, hi = 1.5, tol = 1e-7 } = {}) {
  const f = (growth) => fcffValuation({ ...input, growth }).perShare - price;
  let a = lo;
  let b = hi;
  const fa = f(a);
  if (!(price > 0) || fa * f(b) > 0) return null;
  while (b - a > tol) {
    const m = (a + b) / 2;
    if (f(m) * fa > 0) a = m;
    else b = m;
  }
  return (a + b) / 2;
}

/**
 * 몬테카를로 적정가치 범위. 성장률·장기 이익률·할인율을 정규분포로 흔듭니다(서로 독립).
 * sd는 각 가정의 표준편차. 같은 seed면 늘 같은 결과입니다.
 */
export function fairValueRange(input, { sd = { growth: 0.03, margin: 0.03, discountRate: 0.01 }, paths = 4000, seed = 42 } = {}) {
  const z = gaussianSampler(seededRandom(seed));
  const out = [];
  let skipped = 0;
  for (let i = 0; i < paths; i++) {
    const growth = input.growth + sd.growth * z();
    const targetMargin = (input.targetMargin ?? input.fcfMargin) + sd.margin * z();
    const discountRate = input.discountRate + sd.discountRate * z();
    if (discountRate - input.terminalGrowth < 0.01) skipped++;
    else out.push(fcffValuation({ ...input, growth, targetMargin, discountRate }).perShare);
  }
  out.sort((a, b) => a - b);
  const q = (p) => {
    const k = (out.length - 1) * p;
    const i = Math.floor(k);
    return out[i] + (out[Math.min(i + 1, out.length - 1)] - out[i]) * (k - i);
  };
  return { p5: q(0.05), p25: q(0.25), median: q(0.5), p75: q(0.75), p95: q(0.95), samples: out, skipped };
}
