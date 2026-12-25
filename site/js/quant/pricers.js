// 옵션 모형을 한 입구로 부르는 목록. 화면(선물·옵션 탭)과 API(/derivatives/price)가 함께 씁니다.
// 입력 이름: S 기초자산(또는 선물가격), K, T(년), r, q(배당률·외국 금리), sigma. 모형마다 더 필요한 값은 inputs에 적습니다.
import { bsmPrice } from './options.js';
import { black76 } from './futures.js';
import { americanPrice, arithmeticAsian, bachelier, barrierPrice, digitalPrice, garmanKohlhagen, hestonPrice, mertonJump } from './derivatives.js';

export const BARRIERS = ['down-out', 'down-in', 'up-out', 'up-in'];
// 더 필요한 입력의 기본값. 화면의 처음 값과 API의 기본값이 같습니다.
export const EXTRA_DEFAULTS = {
  H: 90, barrier: 'down-out', payout: 1, n: 12, lambda: 0.5, jumpMean: -0.1, jumpVol: 0.15, kappa: 2, theta: 0.04, xi: 0.5, rho: -0.6, sigmaN: 20
};
export const PRICERS = {
  bsm: { extra: [], price: (p) => bsmPrice(p) },
  american: { extra: [], price: (p) => americanPrice(p) },
  black76: { extra: [], noCarry: true, price: (p) => black76({ ...p, F: p.S }) },
  fx: { extra: [], price: (p) => garmanKohlhagen({ ...p, spot: p.S, rDomestic: p.r, rForeign: p.q }) },
  bachelier: { extra: ['sigmaN'], noCarry: true, noSigma: true, price: (p) => bachelier({ ...p, F: p.S }) },
  digital: { extra: ['payout'], price: (p) => digitalPrice(p) },
  barrier: { extra: ['H', 'barrier'], price: (p) => barrierPrice(p) },
  asian: { extra: ['n'], price: (p) => arithmeticAsian({ ...p, paths: p.paths ?? 5000 }).price },
  merton: { extra: ['lambda', 'jumpMean', 'jumpVol'], price: (p) => mertonJump(p) },
  heston: { extra: ['kappa', 'theta', 'xi', 'rho'], price: (p) => hestonPrice({ ...p, v0: p.sigma ** 2 }) }
};

/**
 * 가격과 그릭스. 그릭스는 모든 모형에서 같은 방법(입력을 조금 바꿔 다시 계산)으로 구합니다.
 * vega: 변동성 1%p당(bachelier는 변동폭 1당), theta: 하루당, rho: 금리 1%p당.
 */
export function priceOption(model, params) {
  const m = PRICERS[model];
  if (!m) throw new RangeError('모르는 모형입니다');
  const p = { q: 0, type: 'call', ...EXTRA_DEFAULTS, ...params };
  const vol = m.noSigma ? 'sigmaN' : 'sigma';
  if (!(p.S > 0 && p.K > 0 && p.T > 0)) throw new RangeError('S, K, T는 0보다 커야 합니다');
  if (!(p[vol] > 0)) throw new RangeError('변동성은 0보다 커야 합니다');
  if (![p.r, p.q].every(Number.isFinite)) throw new RangeError('금리와 배당률은 숫자여야 합니다');
  const f = (o) => m.price({ ...p, ...o });
  const price = f({});
  if (!Number.isFinite(price)) throw new RangeError('이 값으로는 계산할 수 없습니다. 입력을 확인하세요');
  const h = p.S * 0.005;
  const [up, dn] = [f({ S: p.S + h }), f({ S: p.S - h })];
  const dv = m.noSigma ? p.sigmaN * 0.01 : Math.min(0.001, p.sigma / 2);
  const dT = Math.min(1 / 365, p.T / 2);
  return {
    price,
    delta: (up - dn) / (2 * h),
    gamma: (up - 2 * price + dn) / (h * h),
    vega: ((f({ [vol]: p[vol] + dv }) - f({ [vol]: p[vol] - dv })) / (2 * dv)) * (m.noSigma ? 1 : 0.01),
    theta: ((f({ T: p.T - dT }) - price) / dT) / 365,
    rho: ((f({ r: p.r + 1e-4 }) - f({ r: p.r - 1e-4 })) / 2e-4) * 0.01
  };
}
