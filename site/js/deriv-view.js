// 선물·옵션 탭: 실제 결제가로 내재변동성을 구하고, 그 값을 모형 계산기·전략 손익·선물 이론가에 바로 넣습니다.
// 시세는 data/derivatives.json(대만선물거래소), 무위험 금리는 data/bonds.json(국채 곡선). 계산은 모두 브라우저 안에서 합니다.
import { LOCALE } from './lang.js';
import { dir, escapeHtml as h } from './format.js';
import { fmtNum, mountChart, niceTicks } from './chart.js';
import { chainSmile, impliedCarry, strategyPayoff, strategyProfile, zeroCurve } from './quant/derivatives.js';
import { betaHedgeContracts, forwardPrice } from './quant/futures.js';
import { EXTRA_DEFAULTS, PRICERS, priceOption } from './quant/pricers.js';

const f = (v, d = 4) => (Number.isFinite(v) ? v.toLocaleString(LOCALE, { maximumFractionDigits: d, minimumFractionDigits: Math.min(d, 2) }) : '–');
const p1 = (x, d = 1) => (Number.isFinite(x) ? `${(x * 100).toFixed(d)}%` : '–');

// [이름, 언제 쓰는지]
export const MODEL_INFO = {
  bsm: ['블랙–숄즈–머튼', '만기에만 행사하는 주식·지수 옵션의 기본 모형입니다. 변동성과 금리가 만기까지 그대로라고 봅니다.'],
  american: ['미국형 (이항모형)', '만기 전 아무 때나 행사할 수 있는 옵션입니다. 300단계 이항모형으로 계산합니다.'],
  black76: ['Black-76 (선물옵션)', '선물이나 선도가격이 기초자산인 옵션입니다. S 칸에 선물가격을 넣습니다.'],
  fx: ['Garman–Kohlhagen (환율)', '환율 옵션입니다. r에 자기 나라 금리, q에 외국 금리를 넣습니다.'],
  bachelier: ['Bachelier (정규 모형)', '금리나 스프레드처럼 0에 가깝거나 음수가 될 수 있는 값에 씁니다. 변동성은 가격 단위의 연 변동폭입니다.'],
  digital: ['디지털', '만기에 조건이 맞으면 정해진 금액을 받는 옵션입니다.'],
  barrier: ['배리어', '기초자산이 정해진 가격에 닿으면 사라지거나(out) 생기는(in) 옵션입니다. 쉬지 않고 관찰한다고 봅니다.'],
  asian: ['아시아 (평균 가격)', '만기 가격 대신 여러 날의 평균 가격으로 정산합니다. 몬테카를로로 계산해 작은 오차가 있습니다.'],
  merton: ['Merton 점프', '가격이 가끔 크게 뛴다고 봅니다. 짧은 만기의 변동성 미소를 설명할 때 씁니다.'],
  heston: ['Heston 확률변동성', '변동성 자체가 움직인다고 봅니다. σ는 지금의 변동성입니다.']
};
// [이름, 화면 배수, 단위]
const EXTRA = {
  H: ['배리어 가격 H', 1], barrier: ['배리어 종류', 0], payout: ['받는 금액', 1], n: ['관찰 횟수', 1], lambda: ['1년에 뛰는 횟수 λ', 1], jumpMean: ['평균 점프 폭', 100, '%'], jumpVol: ['점프 폭의 표준편차', 100, '%'],
  kappa: ['되돌아오는 빠르기 κ', 1], theta: ['장기 변동성', 0, '%'], xi: ['변동성의 변동성 ξ', 1], rho: ['가격과 변동성의 상관 ρ', 1], sigmaN: ['연 변동폭 (가격 단위)', 1]
};
const BARRIER_LABEL = { 'down-out': '아래로 닿으면 사라짐', 'down-in': '아래로 닿으면 생김', 'up-out': '위로 닿으면 사라짐', 'up-in': '위로 닿으면 생김' };
const LEG = { call: '콜', put: '풋', underlying: '기초자산' };
// 행사가는 기초자산 가격의 배수
export const STRATEGIES = {
  straddle: ['스트래들 사기', [['call', 1, 1], ['put', 1, 1]]],
  bull: ['콜 상승 스프레드', [['call', 1, 1], ['call', 1.05, -1]]],
  condor: ['아이언 콘도르', [['put', 0.9, 1], ['put', 0.95, -1], ['call', 1.05, -1], ['call', 1.1, 1]]],
  butterfly: ['콜 나비', [['call', 0.95, 1], ['call', 1, -2], ['call', 1.05, 1]]],
  covered: ['커버드 콜', [['underlying', 0, 1], ['call', 1.05, -1]]],
  protect: ['보호 풋', [['underlying', 0, 1], ['put', 0.95, 1]]]
};

const nearest = (rows, F) => rows.reduce((b, r) => (Math.abs(r.K - F) < Math.abs(b.K - F) ? r : b));

export function mountDeriv(el) {
  let tried = false;
  let mkt = null;
  let curves = [];
  let chain = null;
  let rows = [];
  let legs = [];
  const values = { S: 100, K: 100, days: 365, r: 3, q: 0, sigma: 20, ...EXTRA_DEFAULTS, jumpMean: EXTRA_DEFAULTS.jumpMean * 100, jumpVol: EXTRA_DEFAULTS.jumpVol * 100, theta: Math.sqrt(EXTRA_DEFAULTS.theta) * 100 };
  const input = (id, label, value, unit = '') => `<label class="fld"><span>${label}${unit ? ` <small>${unit}</small>` : ''}</span><input id="${id}" type="number" step="any" value="${value}" inputmode="decimal" /></label>`;
  el.innerHTML = `<div class="view-head"><h1>선물·옵션</h1><p class="hint">거래소가 공개한 실제 결제가로 시장이 보는 변동성을 구하고, 그 값을 열 가지 모형에 바로 넣어 볼 수 있습니다. 교육용이며 투자 권유가 아닙니다.</p></div>
    <article class="card" id="dv-market"><p class="hint">시세를 읽는 중입니다.</p></article>
    <div class="split gap">
      <article class="card lab" id="dv-calc"><h2>옵션 계산기</h2>
        <div class="fields"><label class="fld"><span>모형</span><select id="dv-model">${Object.entries(MODEL_INFO).map(([k, [name]]) => `<option value="${k}">${name}</option>`).join('')}</select></label>
          <label class="fld"><span>금리 가져올 곳</span><select id="dv-cur"><option value="">직접 입력</option></select></label></div>
        <div class="fields">${input('dv-S', '기초자산 가격 S', values.S)}${input('dv-K', '행사가 K', values.K)}${input('dv-days', '만기까지', values.days, '(일)')}${input('dv-r', '무위험 금리 r', values.r, '연속복리 %')}${input('dv-q', '배당률·외국 금리 q', values.q, '%')}${input('dv-sigma', '변동성 σ', values.sigma, '%')}</div>
        <div class="fields" id="dv-extra"></div>
        <p class="hint" id="dv-about"></p><div id="dv-out" aria-live="polite"></div></article>
      <article class="card" id="dv-compare"><h2>모형끼리 비교</h2><p class="hint">같은 입력을 네 모형에 넣은 값입니다. 차이가 곧 가정의 차이입니다.</p><div id="dv-cmp"></div></article>
    </div>
    <article class="card gap lab" id="dv-strat"><h2>전략 손익</h2><p class="hint">옵션 값은 위 계산기의 S, 금리, 변동성으로 블랙–숄즈–머튼 모형이 매깁니다. 수수료와 세금은 뺐습니다.</p>
      <div class="chips" role="group" aria-label="전략 고르기">${Object.entries(STRATEGIES).map(([k, [name]]) => `<button type="button" class="chip" data-strat="${k}">${name}</button>`).join('')}</div>
      <div id="dv-legs"></div><button type="button" class="mini" id="dv-add">줄 더하기</button><div class="split gap"><div id="dv-payoff"></div><div id="dv-prof"></div></div></article>
    <article class="card gap lab" id="dv-fut"><h2>선물 이론가와 헤지</h2><div id="dv-curve"></div>
      <div class="split gap"><div><h3>이론가</h3><div class="fields">${input('fu-S', '현물 가격', 100)}${input('fu-F', '선물 시장가격', 101)}${input('fu-days', '만기까지', 90, '(일)')}${input('fu-r', '금리', 3, '연속복리 %')}${input('fu-q', '배당률', 0, '%')}${input('fu-u', '보관 비용', 0, '%')}</div><div id="fu-out" aria-live="polite"></div></div>
      <div><h3>베타 헤지</h3><div class="fields">${input('fh-V', '포트폴리오 금액', 100000000)}${input('fh-b', '지금 베타', 1.1)}${input('fh-t', '목표 베타', 0)}${input('fh-F', '선물 가격', 101)}${input('fh-m', '1계약 승수', 250000)}</div><div id="fh-out" aria-live="polite"></div></div></div></article>`;
  const $ = (s) => el.querySelector(s);
  const num = (id) => $(`#${id}`).valueAsNumber;
  const guard = (target, fn) => {
    try {
      target.innerHTML = fn();
    } catch (err) {
      target.innerHTML = `<p class="error">${h(err.message)}</p>`;
    }
  };

  // ── 계산기 ──
  function drawExtra() {
    const m = PRICERS[$('#dv-model').value];
    $('#dv-extra').innerHTML = m.extra.map((k) => (k === 'barrier'
      ? `<label class="fld"><span>${EXTRA[k][0]}</span><select id="dv-x-barrier">${Object.entries(BARRIER_LABEL).map(([v, t]) => `<option value="${v}" ${values.barrier === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label>`
      : input(`dv-x-${k}`, EXTRA[k][0], values[k], EXTRA[k][2]))).join('');
    $('#dv-about').textContent = MODEL_INFO[$('#dv-model').value][1];
    $('#dv-q').disabled = Boolean(m.noCarry);
    $('#dv-sigma').disabled = Boolean(m.noSigma);
  }
  function params() {
    const o = { S: num('dv-S'), K: num('dv-K'), T: num('dv-days') / 365, r: num('dv-r') / 100, q: num('dv-q') / 100, sigma: num('dv-sigma') / 100 };
    for (const k of PRICERS[$('#dv-model').value].extra) {
      const node = $(`#dv-x-${k}`);
      values[k] = k === 'barrier' ? node.value : node.valueAsNumber;
      o[k] = k === 'barrier' ? node.value : k === 'theta' ? (values[k] / 100) ** 2 : values[k] / EXTRA[k][1];
    }
    return o;
  }
  function useCurve() {
    const c = curves.find((x) => x.id === $('#dv-cur').value);
    const T = num('dv-days') / 365;
    $('#dv-r').readOnly = Boolean(c);
    if (c && T > 0) $('#dv-r').value = (c.curve.rate(T) * 100).toFixed(3);
  }
  function calc() {
    const model = $('#dv-model').value;
    guard($('#dv-out'), () => {
      const p = params();
      const [c, u] = ['call', 'put'].map((type) => priceOption(model, { ...p, type }));
      const line = (label, k, d = 4) => `<tr><th>${label}</th><td>${f(c[k], d)}</td><td>${f(u[k], d)}</td></tr>`;
      return `<table class="kv three"><tr><th></th><th>콜</th><th>풋</th></tr><tr><th>가격</th><td><b>${f(c.price)}</b></td><td><b>${f(u.price)}</b></td></tr>
        ${line('델타 (기초자산 1 움직일 때)', 'delta')}${line('감마 (델타가 바뀌는 정도)', 'gamma', 6)}${line(model === 'bachelier' ? '베가 (연 변동폭 1당)' : '베가 (변동성 1%p당)', 'vega')}${line('세타 (하루 지날 때)', 'theta')}${line('로 (금리 1%p당)', 'rho')}</table>`;
    });
    guard($('#dv-cmp'), () => {
      const p = params();
      const list = ['bsm', 'american', 'merton', 'heston'];
      return `<table class="kv three"><tr><th>모형</th><th>콜</th><th>풋</th></tr>${list.map((m) => `<tr><th>${MODEL_INFO[m][0]}</th>${['call', 'put'].map((type) => `<td>${f(PRICERS[m].price({ ...EXTRA_DEFAULTS, ...p, theta: p.theta ?? p.sigma ** 2, type }), 3)}</td>`).join('')}</tr>`).join('')}</table>
        <p class="cite">Merton과 Heston의 나머지 값은 예시 가정입니다. 모형을 고르면 바꿀 수 있습니다.</p>`;
    });
    drawPayoff();
  }

  // ── 전략 ──
  function setStrategy(id) {
    const S = num('dv-S') || 100;
    legs = STRATEGIES[id][1].map(([type, k, qty]) => ({ type, K: type === 'underlying' ? 0 : Number((S * k).toPrecision(4)), qty }));
    el.querySelectorAll('[data-strat]').forEach((b) => { b.classList.toggle('on', b.dataset.strat === id); b.setAttribute('aria-pressed', String(b.dataset.strat === id)); });
    drawLegs();
    drawPayoff();
  }
  function drawLegs() {
    $('#dv-legs').innerHTML = legs.map((l, i) => `<div class="leg" data-i="${i}"><select data-k="type" aria-label="종류">${Object.entries(LEG).map(([k, t]) => `<option value="${k}" ${k === l.type ? 'selected' : ''}>${t}</option>`).join('')}</select>
      <label><span>행사가</span><input type="number" step="any" data-k="K" value="${l.K}" ${l.type === 'underlying' ? 'disabled' : ''} /></label><label><span>수량 (팔면 −)</span><input type="number" step="1" data-k="qty" value="${l.qty}" /></label><button type="button" class="mini" data-del aria-label="이 줄 빼기">빼기</button></div>`).join('');
  }
  function drawPayoff() {
    guard($('#dv-prof'), () => {
      const p = { S: num('dv-S'), T: num('dv-days') / 365, r: num('dv-r') / 100, q: num('dv-q') / 100, sigma: num('dv-sigma') / 100 };
      if (!legs.length || legs.some((l) => !Number.isFinite(l.qty) || (l.type !== 'underlying' && !(l.K > 0)))) throw new RangeError('행사가와 수량을 넣어 주세요');
      const priced = legs.map((l) => (l.type === 'underlying' ? { ...l, premium: p.S, delta: 1 } : (({ price, delta }) => ({ ...l, premium: price, delta }))(priceOption('bsm', { ...p, K: l.K, type: l.type }))));
      const r = strategyProfile(priced);
      const ks = priced.filter((l) => l.type !== 'underlying').map((l) => l.K);
      const marks = [p.S, ...ks, ...r.breakEven];
      const pad = Math.max(p.S * 0.05, (Math.max(...marks) - Math.min(...marks)) * 0.25);
      const [lo, hi] = [Math.max(0, Math.min(...marks) - pad), Math.max(...marks) + pad];
      const xs = [...new Set([...Array.from({ length: 81 }, (_, i) => lo + ((hi - lo) * i) / 80), ...ks])].sort((a, b) => a - b);
      mountChart($('#dv-payoff'), [{ name: '만기 손익', points: xs.map((x) => [x, strategyPayoff(priced, x)]) }], { height: 240, xLabel: (x) => fmtNum(x, x < 1000 ? 1 : 0), xTicks: niceTicks(lo, hi, 4) });
      const cost = priced.reduce((a, l) => a + l.qty * l.premium, 0);
      const lim = (v) => (Number.isFinite(v) ? f(v, 2) : '제한 없음');
      return `<table class="kv"><tbody><tr><th>${cost >= 0 ? '처음에 내는 돈' : '처음에 받는 돈'}</th><td class="num">${f(Math.abs(cost), 2)}</td></tr><tr><th>가장 큰 이익</th><td class="num">${lim(r.max)}</td></tr><tr><th>가장 큰 손실</th><td class="num">${lim(r.min)}</td></tr><tr><th>손익분기점</th><td class="num">${r.breakEven.map((x) => f(x, 2)).join(' / ') || '–'}</td></tr><tr><th>지금 델타</th><td class="num">${f(priced.reduce((a, l) => a + l.qty * l.delta, 0), 3)}</td></tr></tbody></table>`;
    });
  }

  // ── 선물 ──
  function calcFutures() {
    guard($('#fu-out'), () => {
      const o = { S: num('fu-S'), T: num('fu-days') / 365, r: num('fu-r') / 100, q: num('fu-q') / 100, storage: num('fu-u') / 100 };
      if (!(o.S > 0 && o.T > 0) || ![o.r, o.q, o.storage].every(Number.isFinite)) throw new RangeError('가격과 만기는 0보다 커야 합니다');
      const F = num('fu-F');
      const fair = forwardPrice(o);
      const gap = F / fair - 1;
      return `<table class="kv"><tbody><tr><th>이론가</th><td class="num"><b>${f(fair, 2)}</b></td></tr>${F > 0 ? `<tr><th>시장가격과 이론가의 차이</th><td class="num"><span class="${dir(gap)}">${gap > 0 ? '+' : ''}${p1(gap, 2)}</span></td></tr><tr><th>베이시스 (선물 − 현물)</th><td class="num">${f(F - o.S, 2)}</td></tr><tr><th>선물가격에 담긴 금리</th><td class="num">${p1(impliedCarry({ S: o.S, F, T: o.T, q: o.q - o.storage }), 2)}</td></tr>` : ''}</tbody></table>`;
    });
    guard($('#fh-out'), () => {
      const o = { portfolioValue: num('fh-V'), beta: num('fh-b'), targetBeta: num('fh-t'), futuresPrice: num('fh-F'), multiplier: num('fh-m') };
      if (!(o.futuresPrice > 0 && o.multiplier > 0) || !Object.values(o).every(Number.isFinite)) throw new RangeError('선물 가격과 승수는 0보다 커야 합니다');
      const n = betaHedgeContracts(o);
      return `<table class="kv"><tbody><tr><th>${n < 0 ? '팔아야 할 계약 수' : '사야 할 계약 수'}</th><td class="num"><b>${f(Math.abs(n), 1)}</b></td></tr></tbody></table>`;
    });
  }
  function drawFutures() {
    const tx = mkt?.futures.filter((x) => x.code === 'TX') ?? [];
    if (!tx.length) return;
    $('#dv-curve').innerHTML = `<div class="table-wrap"><table class="data"><thead><tr><th>가권지수 선물</th><th>만기일</th><th class="num">결제가</th><th class="num">미결제약정</th><th class="num">옵션에서 구한 선도가격</th></tr></thead><tbody>${tx.map((x) => {
      const c = mkt.options.chains.find((y) => y.month === x.month);
      return `<tr><td>${h(x.month.slice(0, 4))}-${h(x.month.slice(4))}</td><td>${h(c?.expiry ?? x.expiry)}</td><td class="num">${f(x.settle, 0)}</td><td class="num">${fmtNum(x.oi, 0)}</td><td class="num">${c ? f(c.forward, 0) : '–'}</td></tr>`;
    }).join('')}</tbody></table></div><p class="cite">옵션의 콜·풋 가격만으로 구한 선도가격이 실제 선물 결제가와 거의 같으면, 두 시장의 가격이 서로 맞는다는 뜻입니다.</p>`;
  }

  // ── 시장 자료 ──
  function drawChain() {
    chain = mkt.options.chains.find((c) => c.month === $('#dv-exp').value);
    rows = chainSmile(chain);
    const atm = nearest(rows.filter((r) => r.iv != null), chain.forward);
    const i = rows.indexOf(atm);
    const near = rows.slice(Math.max(0, i - 8), i + 9);
    const wide = rows.filter((r) => r.iv != null && r.K > chain.forward * 0.75 && r.K < chain.forward * 1.25);
    $('#dv-stats').innerHTML = `<table class="kv"><tbody><tr><th>만기일</th><td class="num">${h(chain.expiry)} <small>${chain.days}일 남음</small></td></tr><tr><th>옵션에서 구한 선도가격</th><td class="num">${f(chain.forward, 2)}</td></tr><tr><th>옵션에서 구한 금리</th><td class="num">${p1(chain.rate, 2)}</td></tr><tr><th>등가격 내재변동성</th><td class="num"><b>${p1(atm.iv)}</b></td></tr><tr><th>만기까지 예상 폭 (1표준편차)</th><td class="num">±${p1(atm.iv * Math.sqrt(chain.days / 365))}</td></tr></tbody></table>`;
    mountChart($('#dv-smile'), [{ name: '내재변동성', points: wide.map((r) => [r.K, r.iv * 100]) }], { unit: '%', height: 220, xLabel: (x) => fmtNum(x, 0), xTicks: niceTicks(wide[0].K, wide[wide.length - 1].K, 4) });
    const cell = (o, K, type) => (o ? `<td class="num">${o.iv ? `<button type="button" class="link" data-load="${type}" data-kk="${K}" title="계산기에 넣기">${f(o.price, 1)}</button>` : f(o.price, 1)}</td><td class="num">${p1(o.iv ?? NaN)}</td><td class="num">${f(o.delta, 2)}</td>` : '<td>–</td><td>–</td><td>–</td>');
    $('#dv-chain').innerHTML = `<thead><tr><th class="num">콜 결제가</th><th class="num">콜 변동성</th><th class="num">콜 델타</th><th class="num">행사가</th><th class="num">풋 결제가</th><th class="num">풋 변동성</th><th class="num">풋 델타</th></tr></thead><tbody>${near.map((r) => `<tr${r === atm ? ' class="atm"' : ''}>${cell(r.call, r.K, 'call')}<td class="num"><b>${fmtNum(r.K, 0)}</b></td>${cell(r.put, r.K, 'put')}</tr>`).join('')}</tbody>`;
  }
  function loadQuote(type, K) {
    const r = rows.find((x) => x.K === K);
    const o = r?.[type];
    if (!o?.iv) return;
    $('#dv-model').value = 'black76';
    drawExtra();
    $('#dv-cur').value = '';
    $('#dv-r').readOnly = false;
    for (const [k, v] of Object.entries({ S: chain.forward, K, days: chain.days, r: (chain.rate * 100).toFixed(3), q: (chain.rate * 100).toFixed(3), sigma: (o.iv * 100).toFixed(2) })) $(`#dv-${k}`).value = v;
    calc();
    setStrategy('straddle');
    $('#dv-calc').scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }
  function drawMarket() {
    const box = $('#dv-market');
    if (!mkt?.options.chains.length) {
      box.innerHTML = '<p class="hint">옵션 시세가 아직 없습니다. 아래 계산기는 그대로 쓸 수 있습니다.</p>';
      return;
    }
    const start = mkt.options.chains.find((c) => c.days >= 20) ?? mkt.options.chains[0];
    box.innerHTML = `<div class="toolbar"><h2 class="grow">대만 가권지수 옵션 <small>${h(mkt.date)} 결제가</small></h2><select id="dv-exp" aria-label="만기 고르기">${mkt.options.chains.map((c) => `<option value="${h(c.month)}" ${c === start ? 'selected' : ''}>${h(c.expiry)} (${c.days}일)</option>`).join('')}</select></div>
      <div class="split"><div><h3>행사가마다 다른 내재변동성</h3><div id="dv-smile"></div></div><div id="dv-stats"></div></div>
      <p class="hint">결제가를 누르면 아래 계산기에 그대로 들어갑니다.</p><div class="table-wrap"><table class="data chain" id="dv-chain"></table></div>
      <p class="cite">금리를 따로 가정하지 않고 콜·풋 가격의 관계(풋–콜 패리티)에서 선도가격과 금리를 구했습니다. 자료: <a href="https://data.gov.tw/dataset/11320" target="_blank" rel="noopener noreferrer">臺灣期貨交易所</a> (<a href="https://data.gov.tw/license" target="_blank" rel="noopener noreferrer">대만 정부 데이터 개방 라이선스</a>)</p>`;
    drawChain();
    drawFutures();
    const tx = mkt.futures.find((x) => x.code === 'TX');
    if (tx) $('#fh-F').value = tx.settle;
    if (tx) $('#fh-m').value = 200;
  }

  el.addEventListener('input', (e) => {
    const t = e.target;
    if (t.id === 'dv-exp') return drawChain();
    const leg = t.closest('.leg');
    if (leg) {
      const l = legs[Number(leg.dataset.i)];
      l[t.dataset.k] = t.dataset.k === 'type' ? t.value : t.valueAsNumber;
      if (t.dataset.k === 'type') {
        if (l.type !== 'underlying' && !(l.K > 0)) l.K = num('dv-S') || 100;
        drawLegs();
      }
      return drawPayoff();
    }
    if (/^f[uh]-/.test(t.id)) return calcFutures();
    if (!t.id.startsWith('dv-')) return undefined;
    if (t.id === 'dv-model') drawExtra();
    if (t.id === 'dv-cur' || t.id === 'dv-days') useCurve();
    return calc();
  });
  el.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.load) loadQuote(b.dataset.load, Number(b.dataset.kk));
    else if (b.dataset.strat) setStrategy(b.dataset.strat);
    else if (b.id === 'dv-add' && legs.length < 8) {
      legs.push({ type: 'call', K: num('dv-S') || 100, qty: 1 });
      drawLegs();
      drawPayoff();
    } else if (b.dataset.del !== undefined) {
      legs.splice(Number(b.closest('.leg').dataset.i), 1);
      drawLegs();
      drawPayoff();
    }
  });
  return async function onShow() {
    if (tried) return;
    tried = true;
    drawExtra();
    calcFutures();
    setStrategy('straddle');
    calc();
    const get = async (n) => {
      const r = await fetch(`data/${n}.json`, { cache: 'no-cache' }).catch(() => null);
      return r?.ok ? r.json() : null;
    };
    const [m, b] = await Promise.all([get('derivatives'), get('bonds')]);
    mkt = m;
    curves = (b?.curves ?? []).map((c) => ({ id: c.id, name: c.name, date: c.date, currency: c.currency, curve: zeroCurve(c) }));
    $('#dv-cur').insertAdjacentHTML('beforeend', curves.map((c) => `<option value="${h(c.id)}">${h(c.name)} 국채 (${h(c.currency)})</option>`).join(''));
    if (curves.some((c) => c.id === 'US')) $('#dv-cur').value = 'US';
    useCurve();
    calc();
    drawMarket();
    calcFutures();
  };
}
