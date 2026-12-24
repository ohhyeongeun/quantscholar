// 채권: 가격, 만기수익률, 듀레이션, 컨벡서티, 부트스트랩 영이표 수익률곡선, 선도금리.
// 참고: Bodie·Kane·Marcus, Investments (채권 가격·듀레이션 장); 이필상 외, 채권의 이해;
//       Hull, Options, Futures, and Other Derivatives (금리 장). 공식은 표준 형태로 독립 구현했습니다.
// 쿠폰 지급일 기준(경과이자 없음)으로 계산합니다. ytm과 couponRate는 연율, freq는 연 지급 횟수.

function cashflows({ face = 100, couponRate, years, freq = 2 }) {
  const n = Math.round(years * freq);
  if (!(n >= 1) || Math.abs(n - years * freq) > 1e-9) throw new RangeError('만기 × 지급 횟수는 1 이상의 정수여야 합니다');
  const c = (face * couponRate) / freq;
  return Array.from({ length: n }, (_, i) => ({ t: (i + 1) / freq, cf: c + (i === n - 1 ? face : 0) }));
}

/** 만기수익률(연율, 같은 지급 주기 복리)로 할인한 채권 가격 */
export function bondPrice({ face = 100, couponRate, years, ytm, freq = 2 }) {
  const y = ytm / freq;
  return cashflows({ face, couponRate, years, freq }).reduce((acc, { t, cf }) => acc + cf / (1 + y) ** (t * freq), 0);
}

/** 가격 → 만기수익률 (이분법, 가격은 수익률에 대해 단조 감소) */
export function yieldToMaturity({ price, face = 100, couponRate, years, freq = 2 }, { tol = 1e-12 } = {}) {
  let lo = -0.99 * freq;
  let hi = 10;
  const f = (y) => bondPrice({ face, couponRate, years, ytm: y, freq }) - price;
  if (f(lo) * f(hi) > 0) return NaN;
  for (let i = 0; i < 400; i++) {
    const mid = (lo + hi) / 2;
    const v = f(mid);
    if (Math.abs(v) < tol) return mid;
    if (v > 0) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

/** 매콜리 듀레이션(년), 수정 듀레이션, 컨벡서티(년²), DV01(수익률 1bp당 가격 변화) */
export function bondRisk({ face = 100, couponRate, years, ytm, freq = 2 }) {
  const y = ytm / freq;
  const flows = cashflows({ face, couponRate, years, freq });
  let price = 0;
  let weighted = 0;
  let convex = 0;
  for (const { t, cf } of flows) {
    const k = t * freq;
    const pv = cf / (1 + y) ** k;
    price += pv;
    weighted += t * pv;
    convex += (k * (k + 1) * pv) / (1 + y) ** 2;
  }
  const macaulay = weighted / price;
  const modified = macaulay / (1 + y);
  const convexity = convex / (price * freq * freq);
  return { price, macaulay, modified, convexity, dv01: (modified * price) / 10000 };
}

/** 듀레이션·컨벡서티로 근사한 가격 변화율: −D*·Δy + ½·C·Δy² */
export function priceChangeApprox({ modified, convexity }, dy) {
  return -modified * dy + 0.5 * convexity * dy * dy;
}

/**
 * 부트스트랩: 액면가 채권들(par yield, 연 freq회 지급, 만기가 1/freq씩 이어짐)
 * → 각 만기의 할인계수와 연속복리 영이표 수익률.
 * parYields[i]는 만기 (i+1)/freq 년 액면채의 쿠폰율.
 */
export function bootstrapZeroCurve(parYields, freq = 2) {
  const dfs = [];
  const out = [];
  parYields.forEach((c, i) => {
    const coupon = c / freq;
    const sumDf = dfs.reduce((a, b) => a + b, 0);
    const df = (1 - coupon * sumDf) / (1 + coupon);
    if (!(df > 0)) throw new RangeError('할인계수가 양수가 아닙니다. 입력 수익률을 확인하세요');
    dfs.push(df);
    const t = (i + 1) / freq;
    out.push({ t, discountFactor: df, zeroRate: -Math.log(df) / t });
  });
  return out;
}

/** 두 연속복리 영이표 수익률 사이의 선도금리: (r2·t2 − r1·t1)/(t2 − t1) */
export function forwardRate(r1, t1, r2, t2) {
  if (!(t2 > t1)) throw new RangeError('t2는 t1보다 커야 합니다');
  return (r2 * t2 - r1 * t1) / (t2 - t1);
}
