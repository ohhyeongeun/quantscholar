// 옵션·선물·채권 모형: 알려진 값과 꼭 지켜야 하는 성질로 확인합니다.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as Q from '../site/js/quant/index.js';
import { BARRIERS, EXTRA_DEFAULTS, PRICERS, priceOption } from '../site/js/quant/pricers.js';

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg ?? ''} ${a} ≠ ${b} (±${tol})`);
const o = { S: 100, K: 105, T: 0.75, r: 0.04, q: 0.01, sigma: 0.25 };

test('Heston: 알려진 기준값과 같고, 변동성이 거의 안 움직이면 블랙–숄즈가 된다', () => {
  near(Q.hestonPrice({ S: 100, K: 100, T: 1, r: 0.0319, q: 0, v0: 0.010201, kappa: 6.21, theta: 0.019, xi: 0.61, rho: -0.7 }), 6.8061, 1e-3);
  near(Q.hestonPrice({ ...o, v0: 0.0625, kappa: 1, theta: 0.0625, xi: 0.001, rho: 0, type: 'call' }), Q.bsmPrice({ ...o, type: 'call' }), 1e-3);
});

test('특별한 경우에는 모두 블랙–숄즈로 돌아간다', () => {
  for (const type of ['call', 'put']) {
    const bsm = Q.bsmPrice({ ...o, type });
    near(Q.mertonJump({ ...o, lambda: 0, jumpMean: -0.1, jumpVol: 0.2, type }), bsm, 1e-9, 'Merton');
    near(Q.geometricAsian({ ...o, n: 1, type }), bsm, 1e-9, '평균 1회');
    near(Q.garmanKohlhagen({ spot: 100, K: 105, T: 0.75, rDomestic: 0.04, rForeign: 0.01, sigma: 0.25, type }), bsm, 1e-12, '환율');
  }
});

test('풋–콜 패리티가 유럽형 모형에서 지켜진다', () => {
  for (const m of ['bsm', 'fx', 'merton', 'heston']) {
    const [c, p] = ['call', 'put'].map((type) => PRICERS[m].price({ ...EXTRA_DEFAULTS, ...o, type }));
    near(c - p, o.S * Math.exp(-o.q * o.T) - o.K * Math.exp(-o.r * o.T), 1e-6, m);
  }
  const [c, p] = ['call', 'put'].map((type) => Q.bachelier({ F: 1, K: 1.5, T: 2, r: 0.03, sigmaN: 0.8, type }));
  near(c - p, -0.5 * Math.exp(-0.06), 1e-12, 'bachelier');
  const [dc, dp] = ['call', 'put'].map((type) => Q.digitalPrice({ ...o, payout: 7, type }));
  near(dc + dp, 7 * Math.exp(-o.r * o.T), 1e-12, 'digital');
});

test('배리어: 사라지는 것 + 생기는 것 = 보통 옵션', () => {
  for (const type of ['call', 'put']) {
    for (const [dir, H] of [['down', 85], ['down', 98], ['up', 103], ['up', 130]]) {
      const v = (kind) => Q.barrierPrice({ ...o, H, type, barrier: `${dir}-${kind}` });
      near(v('in') + v('out'), Q.bsmPrice({ ...o, type }), 1e-9, `${type} ${dir} ${H}`);
      assert.ok(v('in') >= -1e-9 && v('out') >= -1e-9);
    }
  }
});

test('미국형: 유럽형보다 싸지 않고, 배당 없는 콜은 같으며, 감마가 매끄럽다', () => {
  assert.ok(Q.americanPrice({ ...o, type: 'put' }) > Q.bsmPrice({ ...o, type: 'put' }));
  near(Q.americanPrice({ ...o, q: 0, type: 'call' }), Q.bsmPrice({ ...o, q: 0, type: 'call' }), 5e-3);
  const g = priceOption('american', { ...o, type: 'put' }).gamma;
  near(g, priceOption('bsm', { ...o, type: 'put' }).gamma, 0.004);
});

test('산술평균 아시아 옵션은 기하평균보다 비싸고 보통 옵션보다 싸다', () => {
  const a = PRICERS.asian.price({ ...EXTRA_DEFAULTS, ...o, type: 'call' });
  assert.ok(a > Q.geometricAsian({ ...o, n: 12, type: 'call' }) && a < Q.bsmPrice({ ...o, type: 'call' }));
});

test('모든 모형이 유한한 값과 그릭스를 내고, 잘못된 입력은 거절한다', () => {
  for (const m of Object.keys(PRICERS)) {
    for (const type of ['call', 'put']) for (const v of Object.values(priceOption(m, { ...o, type }))) assert.ok(Number.isFinite(v), m);
    assert.throws(() => priceOption(m, { ...o, S: 0, type: 'call' }), RangeError);
    assert.throws(() => priceOption(m, { ...o, r: NaN, type: 'call' }), RangeError);
  }
  assert.throws(() => priceOption('없음', o), RangeError);
  assert.equal(BARRIERS.length, 4);
  const g = Q.bsmGreeks({ ...o, type: 'call' });
  const b = priceOption('bsm', { ...o, type: 'call' });
  near(b.delta, g.delta, 1e-5);
  near(b.gamma, g.gamma, 1e-5);
});

test('옵션 가격만으로 선도가격·금리·변동성을 되찾는다', () => {
  const [F, r, T, sigma] = [38000, 0.018, 30 / 365, 0.3];
  const px = (K, type) => Q.bsmPrice({ S: F, K, T, r, q: r, sigma, type });
  const Ks = [36000, 37000, 38000, 39000, 40000];
  const f = Q.impliedForward(Ks.map((K) => ({ K, call: px(K, 'call'), put: px(K, 'put') })), T);
  near(f.forward, F, 1e-4);
  near(f.rate, r, 1e-6);
  const s = Q.chainSmile({ days: 30, forward: F, rate: r, rows: [...Ks.map((K) => [K, [px(K, 'call'), 5, 1, null], [px(K, 'put'), 5, 1, null]]), [60000, [0.1, 0, 0, 0], null]] });
  for (const x of s.slice(0, 5)) near(x.iv, sigma, 1e-6);
  assert.equal(s[5].iv, null, '너무 싼 옵션은 변동성을 내지 않습니다');
  assert.equal(s[5].put, null);
});

test('전략: 최대 이익·손실과 손익분기점', () => {
  const straddle = Q.strategyProfile([{ type: 'call', K: 100, qty: 1, premium: 6 }, { type: 'put', K: 100, qty: 1, premium: 4 }]);
  assert.deepEqual([straddle.max, straddle.min], [Infinity, -10]);
  straddle.breakEven.forEach((x, i) => near(x, [90, 110][i], 1e-9));
  const spread = Q.strategyProfile([{ type: 'call', K: 100, qty: 1, premium: 6 }, { type: 'call', K: 110, qty: -1, premium: 2 }]);
  near(spread.max, 6, 1e-9);
  near(spread.min, -4, 1e-9);
  near(spread.breakEven[0], 104, 1e-9);
  assert.equal(Q.strategyProfile([{ type: 'call', K: 100, qty: -1, premium: 6 }]).min, -Infinity);
});

test('선물에 담긴 금리는 이론가의 반대 계산이다', () => {
  const F = Q.forwardPrice({ S: 100, T: 0.5, r: 0.035, q: 0.01, storage: 0 });
  near(Q.impliedCarry({ S: 100, F, T: 0.5, q: 0.01 }), 0.035, 1e-12);
});

test('국채 곡선: par 금리로 만든 곡선이 그 채권을 액면가로 되돌린다', () => {
  const curve = Q.zeroCurve({ tenors: [1, 2, 5, 10, 30], now: [4, 4.2, 4.5, 5, 5.4], kind: 'par', freq: 2 });
  for (const [t, y] of [[2, 4.2], [10, 5], [30, 5.4]]) {
    const v = Q.priceOnCurve({ curve, settle: '2026-02-15', maturity: `${2026 + t}-02-15`, couponRate: y / 100 });
    near(v.clean, 100, 0.05, `${t}년`);
    near(v.accrued, 0, 1e-9);
    near(v.ytm * 100, y, 0.01);
  }
  const zero = Q.zeroCurve({ tenors: [1, 10], now: [3, 3], kind: 'zero', freq: 1 });
  near(zero.discount(5), 1.03 ** -5, 1e-9);
});
