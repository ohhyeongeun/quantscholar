// 파생상품 모형 묶음: 외환·선물·음수 가격용 옵션, 이색옵션, 확률변동성·점프, 풋–콜 패리티로 선도가격 찾기, 수익률 곡선에서 금리 읽기.
// 모두 논문과 교과서의 공식을 보고 새로 썼습니다. 다른 저장소의 코드는 가져오지 않았습니다.
// 기호는 options.js와 같습니다: S 기초자산, K 행사가, T 만기(년), r·q 연속복리 금리·배당률, sigma 연 변동성, F 선물·선도가격.
import { normCdf, normPdf, gaussianSampler, seededRandom } from './math.js';
import { bsmPrice } from './options.js';
import { black76 } from './futures.js';

const need = (ok, msg) => {
  if (!ok) throw new RangeError(msg);
};
const positive = (o, keys) => {
  for (const k of keys) need(o[k] > 0 && Number.isFinite(o[k]), `${k}는 0보다 커야 합니다`);
};

/** Garman–Kohlhagen(1983) 외환 옵션: 외국 금리를 배당률처럼 다룹니다. */
export function garmanKohlhagen({ spot, K, T, rDomestic, rForeign, sigma, type = 'call' }) {
  return bsmPrice({ S: spot, K, T, r: rDomestic, q: rForeign, sigma, type });
}

/**
 * 미국형 옵션: 만기 한 단계 앞을 BSM 값으로 채운 이항모형(BBS, Broadie–Detemple 1996).
 * 보통 이항모형은 행사가 근처에서 값이 톱니처럼 꺾여 감마가 틀어지는데, 이 방법은 매끄럽습니다.
 */
export function americanPrice({ S, K, T, r, q = 0, sigma, type = 'call', steps = 300 }) {
  positive({ S, K, T, sigma }, ['S', 'K', 'T', 'sigma']);
  const dt = T / steps;
  const u = Math.exp(sigma * Math.sqrt(dt));
  const p = (Math.exp((r - q) * dt) - 1 / u) / (u - 1 / u);
  need(p >= 0 && p <= 1, '위험중립 확률이 0~1을 벗어났습니다. 단계 수를 늘리세요');
  const df = Math.exp(-r * dt);
  const s = type === 'call' ? 1 : -1;
  const at = (i, j) => S * u ** (2 * j - i);
  const v = Array.from({ length: steps }, (_, j) => {
    const x = at(steps - 1, j);
    return Math.max(bsmPrice({ S: x, K, T: dt, r, q, sigma, type }), s * (x - K));
  });
  for (let i = steps - 2; i >= 0; i--) for (let j = 0; j <= i; j++) v[j] = Math.max(df * (p * v[j + 1] + (1 - p) * v[j]), s * (at(i, j) - K));
  return v[0];
}

/** Black-76 그릭스. delta·gamma는 선물가격 기준, theta는 1년당, vega는 변동성 1.00당 */
export function black76Greeks({ F, K, T, r, sigma, type = 'call' }) {
  positive({ F, K, T, sigma }, ['F', 'K', 'T', 'sigma']);
  const s = type === 'call' ? 1 : -1;
  const sd = sigma * Math.sqrt(T);
  const d1 = Math.log(F / K) / sd + sd / 2;
  const df = Math.exp(-r * T);
  const price = black76({ F, K, T, r, sigma, type });
  return {
    price, delta: s * df * normCdf(s * d1), gamma: (df * normPdf(d1)) / (F * sd), vega: df * F * normPdf(d1) * Math.sqrt(T),
    theta: r * price - (df * F * normPdf(d1) * sigma) / (2 * Math.sqrt(T)), rho: -T * price
  };
}

/** Black-76 내재변동성(이분법). 차익거래 범위를 벗어난 가격이면 NaN */
export function black76ImpliedVol({ price, F, K, T, r, type = 'call' }) {
  positive({ F, K, T }, ['F', 'K', 'T']);
  const df = Math.exp(-r * T);
  const floor = df * Math.max(type === 'call' ? F - K : K - F, 0);
  if (!(price > floor + 1e-9 && price < df * (type === 'call' ? F : K))) return NaN;
  let [lo, hi] = [1e-6, 10];
  if (black76({ F, K, T, r, sigma: hi, type }) < price) return NaN;
  for (let i = 0; i < 80; i++) {
    const mid = (lo + hi) / 2;
    if (black76({ F, K, T, r, sigma: mid, type }) < price) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

/** Bachelier(1900) 정규 모형: 가격이나 금리가 음수일 수 있을 때. sigmaN은 연 변동폭(가격과 같은 단위) */
export function bachelier({ F, K, T, r, sigmaN, type = 'call' }) {
  need(T >= 0 && sigmaN >= 0, '만기와 변동폭은 0 이상이어야 합니다');
  const df = Math.exp(-r * T);
  const s = type === 'call' ? 1 : -1;
  const sd = sigmaN * Math.sqrt(T);
  if (sd === 0) return df * Math.max(s * (F - K), 0);
  const d = (s * (F - K)) / sd;
  return df * (s * (F - K) * normCdf(d) + sd * normPdf(d));
}

/** 디지털(현금 지급) 옵션: 만기에 조건이 맞으면 payout을 받습니다. */
export function digitalPrice({ S, K, T, r, q = 0, sigma, payout = 1, type = 'call' }) {
  positive({ S, K, T, sigma }, ['S', 'K', 'T', 'sigma']);
  const sd = sigma * Math.sqrt(T);
  const d2 = (Math.log(S / K) + (r - q) * T) / sd - sd / 2;
  return payout * Math.exp(-r * T) * normCdf(type === 'call' ? d2 : -d2);
}

/**
 * 연속 관찰 배리어 옵션 (Merton 1973, Reiner–Rubinstein 1991). 리베이트 없음.
 * barrier: 'down-out' | 'down-in' | 'up-out' | 'up-in', H: 경계 가격
 */
export function barrierPrice({ S, K, H, T, r, q = 0, sigma, type = 'call', barrier = 'down-out' }) {
  positive({ S, K, H, T, sigma }, ['S', 'K', 'H', 'T', 'sigma']);
  need(['down-out', 'down-in', 'up-out', 'up-in'].includes(barrier), '모르는 배리어 종류입니다');
  const down = barrier.startsWith('down');
  const out = barrier.endsWith('out');
  const vanilla = bsmPrice({ S, K, T, r, q, sigma, type });
  if (down ? S <= H : S >= H) return out ? 0 : vanilla; // 이미 경계에 닿음
  const phi = type === 'call' ? 1 : -1;
  const eta = down ? 1 : -1;
  const sd = sigma * Math.sqrt(T);
  const mu = (r - q - (sigma * sigma) / 2) / (sigma * sigma);
  const sh = (1 + mu) * sd;
  const [dfR, dfQ] = [Math.exp(-r * T), Math.exp(-q * T)];
  const [pw1, pw2] = [(H / S) ** (2 * (mu + 1)), (H / S) ** (2 * mu)];
  const plain = (x) => phi * (S * dfQ * normCdf(phi * x) - K * dfR * normCdf(phi * (x - sd)));
  const image = (y) => phi * (S * dfQ * pw1 * normCdf(eta * y) - K * dfR * pw2 * normCdf(eta * (y - sd)));
  const A = plain(Math.log(S / K) / sd + sh);
  const B = plain(Math.log(S / H) / sd + sh);
  const C = image(Math.log((H * H) / (S * K)) / sd + sh);
  const D = image(Math.log(H / S) / sd + sh);
  const above = K > H;
  let knockIn;
  if (type === 'call') knockIn = down ? (above ? C : A - B + D) : above ? A : B - C + D;
  else knockIn = down ? (above ? B - C + D : A) : above ? A - B + D : C;
  knockIn = Math.min(Math.max(knockIn, 0), vanilla);
  return out ? vanilla - knockIn : knockIn;
}

/** 기하평균 아시아 옵션: n번 같은 간격으로 관찰(마지막이 만기). 닫힌 해 */
export function geometricAsian({ S, K, T, r, q = 0, sigma, n = 12, type = 'call' }) {
  positive({ S, K, T, sigma, n }, ['S', 'K', 'T', 'sigma', 'n']);
  const mean = Math.log(S) + ((r - q - (sigma * sigma) / 2) * T * (n + 1)) / (2 * n);
  const variance = (sigma * sigma * T * (n + 1) * (2 * n + 1)) / (6 * n * n);
  return black76({ F: Math.exp(mean + variance / 2), K, T, r, sigma: Math.sqrt(variance / T), type });
}

/** 산술평균 아시아 옵션: 기하평균 해를 통제변량으로 쓴 몬테카를로 (Kemna–Vorst 1990) */
export function arithmeticAsian({ S, K, T, r, q = 0, sigma, n = 12, type = 'call', paths = 20000, seed = 42 }) {
  positive({ S, K, T, sigma, n }, ['S', 'K', 'T', 'sigma', 'n']);
  need(Number.isInteger(n) && n <= 400, '관찰 횟수는 400 이하의 정수여야 합니다');
  const z = gaussianSampler(seededRandom(seed));
  const s = type === 'call' ? 1 : -1;
  const dt = T / n;
  const drift = (r - q - (sigma * sigma) / 2) * dt;
  const vol = sigma * Math.sqrt(dt);
  const df = Math.exp(-r * T);
  const exact = geometricAsian({ S, K, T, r, q, sigma, n, type });
  let [sa, sg, saa, sgg, sag] = [0, 0, 0, 0, 0];
  for (let i = 0; i < paths; i++) {
    let x = Math.log(S);
    let sum = 0;
    let logSum = 0;
    for (let j = 0; j < n; j++) {
      x += drift + vol * z();
      sum += Math.exp(x);
      logSum += x;
    }
    const a = df * Math.max(s * (sum / n - K), 0);
    const g = df * Math.max(s * (Math.exp(logSum / n) - K), 0);
    sa += a; sg += g; saa += a * a; sgg += g * g; sag += a * g;
  }
  const [ma, mg] = [sa / paths, sg / paths];
  const [va, vg, cov] = [saa / paths - ma * ma, sgg / paths - mg * mg, sag / paths - ma * mg];
  const b = vg > 0 ? cov / vg : 0;
  return { price: ma + b * (exact - mg), stdError: Math.sqrt(Math.max(va - b * cov, 0) / paths), geometric: exact };
}

/** Merton(1976) 점프확산. lambda: 1년에 몇 번 뛰는지, jumpMean·jumpVol: 로그 점프 폭의 평균과 표준편차 */
export function mertonJump({ S, K, T, r, q = 0, sigma, lambda, jumpMean, jumpVol, type = 'call' }) {
  positive({ S, K, T, sigma }, ['S', 'K', 'T', 'sigma']);
  need(lambda >= 0 && jumpVol >= 0 && lambda * T <= 100, '점프 가정의 범위가 맞지 않습니다');
  const k = Math.exp(jumpMean + (jumpVol * jumpVol) / 2) - 1;
  const lt = lambda * T;
  let weight = Math.exp(-lt);
  let sum = 0;
  let mass = 0;
  for (let n = 0; n < 400 && mass < 1 - 1e-13; n++) {
    // n번 뛰었을 때의 선도가격과 분산으로 BSM을 섞습니다.
    const v = Math.sqrt(sigma * sigma + (n * jumpVol * jumpVol) / T);
    const carry = r - q - lambda * k + (n * Math.log(1 + k)) / T;
    sum += weight * black76({ F: S * Math.exp(carry * T), K, T, r, sigma: v, type });
    mass += weight;
    weight *= lt / (n + 1);
  }
  return sum;
}

/**
 * Heston(1993) 확률변동성. v0 지금 분산, kappa 되돌아오는 빠르기, theta 장기 분산, xi 분산의 변동성, rho 상관.
 * 분기 문제가 없는 꼴(Albrecher 외 2007)의 특성함수를 Lewis(2001) 적분 하나로 풉니다.
 */
export function hestonPrice({ S, K, T, r, q = 0, v0, kappa, theta, xi, rho, type = 'call' }) {
  positive({ S, K, T, v0, kappa, theta, xi }, ['S', 'K', 'T', 'v0', 'kappa', 'theta', 'xi']);
  need(rho > -1 && rho < 1, '상관계수는 −1과 1 사이여야 합니다');
  const mul = (a, b) => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
  const div = (a, b) => {
    const m = b[0] * b[0] + b[1] * b[1];
    return [(a[0] * b[0] + a[1] * b[1]) / m, (a[1] * b[0] - a[0] * b[1]) / m];
  };
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
  const scale = (a, c) => [a[0] * c, a[1] * c];
  const exp = (a) => [Math.exp(a[0]) * Math.cos(a[1]), Math.exp(a[0]) * Math.sin(a[1])];
  const log = (a) => [Math.log(Math.hypot(a[0], a[1])), Math.atan2(a[1], a[0])];
  const sqrt = (a) => {
    const m = Math.hypot(a[0], a[1]);
    return [Math.sqrt((m + a[0]) / 2), Math.sign(a[1] || 1) * Math.sqrt(Math.max(m - a[0], 0) / 2)];
  };
  const F = S * Math.exp((r - q) * T);
  const x = Math.log(F / K);
  const x2 = xi * xi;
  // phi(u − i/2): ln(S_T/F)의 특성함수
  const integrand = (u) => {
    const iw = [0.5, u]; // i(u − i/2)
    const beta = [kappa - rho * xi * iw[0], -rho * xi * iw[1]];
    const d = sqrt([beta[0] * beta[0] - beta[1] * beta[1] + x2 * (u * u + 0.25), 2 * beta[0] * beta[1]]);
    const minus = sub(beta, d);
    const g = div(minus, [beta[0] + d[0], beta[1] + d[1]]);
    const e = exp(scale(d, -T));
    const ge = mul(g, e);
    const L = log(div([1 - ge[0], -ge[1]], [1 - g[0], -g[1]]));
    const Cc = scale(sub(scale(minus, T), scale(L, 2)), (kappa * theta) / x2);
    const Dd = scale(mul(minus, div([1 - e[0], -e[1]], [1 - ge[0], -ge[1]])), v0 / x2);
    const f = exp([Cc[0] + Dd[0], Cc[1] + Dd[1] + u * x]);
    return f[0] / (u * u + 0.25);
  };
  // 심프슨 적분. 끝값이 충분히 작아질 때까지 구간을 넓힙니다.
  const h = 0.05;
  let sum = integrand(1e-9);
  for (let i = 1; i <= 40000; i++) {
    const v = integrand(i * h);
    sum += v * (i % 2 ? 4 : 2);
    if (i % 2 === 0 && i * h > 30 && 1 / ((i * h) ** 2) * Math.exp(-(Math.sqrt(1 - rho * rho) * (v0 + kappa * theta * T) * i * h) / xi) < 1e-12) break;
  }
  const df = Math.exp(-r * T);
  const call = df * (F - (Math.sqrt(F * K) / Math.PI) * ((sum * h) / 3));
  return type === 'call' ? call : call - df * (F - K);
}

/**
 * 풋–콜 패리티 C − P = D(F − K)를 최소제곱으로 맞춰 시장이 쓰는 선도가격과 금리를 찾습니다.
 * rows: [{ K, call, put }]. 최소 5개 행사가가 필요합니다.
 */
export function impliedForward(rows, T) {
  if (!(T > 0) || rows.length < 5) return null;
  const n = rows.length;
  const mk = rows.reduce((a, r) => a + r.K, 0) / n;
  const my = rows.reduce((a, r) => a + r.call - r.put, 0) / n;
  let [sxy, sxx] = [0, 0];
  for (const r of rows) {
    sxy += (r.K - mk) * (r.call - r.put - my);
    sxx += (r.K - mk) ** 2;
  }
  const discount = -sxy / sxx;
  if (!(discount > 0.3 && discount < 1.1)) return null;
  return { forward: mk + my / discount, discount, rate: -Math.log(discount) / T };
}

/** 선물의 내재 자금조달 금리: F = S·e^{(r−q)T}에서 r */
export function impliedCarry({ S, F, T, q = 0 }) {
  positive({ S, F, T }, ['S', 'F', 'T']);
  return Math.log(F / S) / T + q;
}

/** 여러 옵션·기초자산을 묶은 포지션의 만기 손익. legs: [{ type: 'call'|'put'|'underlying', K, qty, premium }] */
export function strategyPayoff(legs, S, multiplier = 1) {
  return legs.reduce((sum, l) => {
    const v = l.type === 'underlying' ? S : Math.max(l.type === 'call' ? S - l.K : l.K - S, 0);
    return sum + l.qty * (v - l.premium) * multiplier;
  }, 0);
}
/** 만기 손익의 손익분기점과 최대·최소. 무한이면 Infinity */
export function strategyProfile(legs, multiplier = 1) {
  const ks = [...new Set([0, ...legs.filter((l) => l.type !== 'underlying').map((l) => l.K)])].sort((a, b) => a - b);
  const f = (s) => strategyPayoff(legs, s, multiplier);
  const top = ks[ks.length - 1];
  const slope = f(top + 1) - f(top);
  const values = ks.map(f);
  const breakEven = [];
  for (let i = 0; i + 1 < ks.length; i++) {
    const [a, b] = [values[i], values[i + 1]];
    if (a === 0 && ks[i] > 0) breakEven.push(ks[i]);
    else if (a * b < 0) breakEven.push(ks[i] + ((ks[i + 1] - ks[i]) * a) / (a - b));
  }
  const last = values[values.length - 1];
  if (last === 0 && top > 0) breakEven.push(top);
  else if (last * slope < 0) breakEven.push(top - last / slope);
  return { max: slope > 1e-9 ? Infinity : Math.max(...values), min: slope < -1e-9 ? -Infinity : Math.min(...values), breakEven };
}

// ── 수익률 곡선 ──
function interpolate(xs, ys, x) {
  if (x <= xs[0]) return ys[0];
  const n = xs.length - 1;
  if (x >= xs[n]) return ys[n];
  let i = 1;
  while (xs[i] < x) i++;
  return ys[i - 1] + ((ys[i] - ys[i - 1]) * (x - xs[i - 1])) / (xs[i] - xs[i - 1]);
}

/**
 * 공시 수익률(%) → 연속복리 무이표 금리 곡선.
 * par: 1/freq년 간격으로 직선 보간해 부트스트랩. 첫 이자일보다 짧은 만기는 단리로 봅니다. zero: 복리만 바꿉니다.
 * 만기 사이는 직선으로 잇고, 가장 짧은·긴 만기 바깥은 끝값을 그대로 씁니다.
 */
export function zeroCurve({ tenors, now, kind = 'par', freq = 2 }) {
  const pts = tenors.map((t, i) => [t, now[i]]).filter(([, y]) => y != null && Number.isFinite(y));
  need(pts.length >= 2, '곡선에 값이 두 개 이상 필요합니다');
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1] / 100);
  const t = [];
  const z = [];
  if (kind === 'zero') {
    xs.forEach((x, i) => { t.push(x); z.push(freq * Math.log(1 + ys[i] / freq)); });
  } else {
    const step = 1 / freq;
    xs.forEach((x, i) => { if (x < step - 1e-9) { t.push(x); z.push(Math.log(1 + ys[i] * x) / x); } });
    let sum = 0;
    for (let k = 1; k * step <= xs[xs.length - 1] + 1e-9; k++) {
      const c = interpolate(xs, ys, k * step) * step;
      const df = (1 - c * sum) / (1 + c);
      need(df > 0, '할인계수가 양수가 아닙니다. 입력 수익률을 확인하세요');
      sum += df;
      t.push(k * step);
      z.push(-Math.log(df) / (k * step));
    }
  }
  return { rate: (x) => interpolate(t, z, x), discount: (x) => (x <= 0 ? 1 : Math.exp(-interpolate(t, z, x) * x)), points: t.map((x, i) => [x, z[i]]) };
}

const DAY = 86400000;
const utc = (s) => Date.parse(`${s}T00:00:00Z`);
/** 만기일에서 6개월(12/freq)씩 거슬러 간 이자일. 말일 만기는 말일로 맞춥니다. */
export function couponDates(settle, maturity, freq = 2) {
  const [y, m, d] = maturity.split('-').map(Number);
  const eom = d === new Date(Date.UTC(y, m, 0)).getUTCDate();
  const out = [];
  for (let k = 0; ; k++) {
    const mm = m - 1 - (k * 12) / freq;
    const lastDay = new Date(Date.UTC(y, mm + 1, 0)).getUTCDate();
    const day = Date.UTC(y, mm, eom ? lastDay : Math.min(d, lastDay));
    out.unshift(day);
    if (day <= utc(settle)) return out; // 첫 값은 지난 이자일
  }
}

/** 곡선으로 매긴 이표채 값(액면 100): 경과이자를 뺀 가격, 경과이자, 만기수익률, 듀레이션, DV01 */
export function priceOnCurve({ curve, settle, maturity, couponRate, freq = 2 }) {
  need(utc(maturity) > utc(settle), '만기일이 기준일보다 뒤여야 합니다');
  const dates = couponDates(settle, maturity, freq);
  const [prev, ...flows] = dates;
  const now = utc(settle);
  const c = (couponRate * 100) / freq;
  const accrued = (c * (now - prev)) / (flows[0] - prev);
  const cash = flows.map((d, i) => ({ t: (d - now) / DAY / 365.25, k: i + (flows[0] - now) / (flows[0] - prev), cf: c + (i === flows.length - 1 ? 100 : 0) }));
  const dirty = cash.reduce((a, x) => a + x.cf * curve.discount(x.t), 0);
  const at = (y) => cash.reduce((a, x) => a + x.cf / (1 + y / freq) ** x.k, 0);
  let [lo, hi] = [-0.5, 1];
  for (let i = 0; i < 80; i++) {
    const mid = (lo + hi) / 2;
    if (at(mid) > dirty) lo = mid;
    else hi = mid;
  }
  const ytm = (lo + hi) / 2;
  const dv01 = (at(ytm - 1e-4) - at(ytm + 1e-4)) / 2;
  return { clean: dirty - accrued, accrued, dirty, ytm, modified: (dv01 / dirty) * 1e4, dv01 };
}

/** 한 만기의 행사가마다 내재변동성·델타. 결제가가 너무 작거나 이론 범위를 벗어나면 비웁니다. */
export function chainSmile(chain) {
  const T = chain.days / 365;
  const one = (o, K, type) => {
    if (!o) return null;
    const p = { F: chain.forward, K, T, r: chain.rate, type };
    const iv = o[0] >= 1 ? black76ImpliedVol({ ...p, price: o[0] }) : NaN;
    const ok = iv > 0.01 && iv < 3;
    return { price: o[0], oi: o[1], volume: o[2], official: o[3], iv: ok ? iv : null, delta: ok ? black76Greeks({ ...p, sigma: iv }).delta : null };
  };
  return chain.rows.map(([K, c, p]) => {
    const [call, put] = [one(c, K, 'call'), one(p, K, 'put')];
    // 거래가 많은 외가격 쪽 변동성을 대표값으로 씁니다.
    return { K, call, put, iv: (K >= chain.forward ? call : put)?.iv ?? null };
  });
}
