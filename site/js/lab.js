// 연구실: 퀀트 엔진(js/quant)을 바로 써 보는 계산기들. 입력값은 모두 브라우저 안에서만 계산합니다.
import { LOCALE } from './lang.js';
import * as Q from './quant/index.js';
import { escapeHtml as h } from './format.js';

const f = (v, d = 4) => (Number.isFinite(v) ? v.toLocaleString(LOCALE, { maximumFractionDigits: d, minimumFractionDigits: Math.min(d, 2) }) : '—');
const pc = (v, d = 2) => (Number.isFinite(v) ? `${(v * 100).toFixed(d)}%` : '—');

function field(id, label, value, step = 'any', hint = '') {
  return `<label class="fld"><span>${h(label)}${hint ? ` <small>${h(hint)}</small>` : ''}</span><input id="${id}" type="number" step="${step}" value="${value}" inputmode="decimal" /></label>`;
}
const num = (id) => Number(document.getElementById(id).value);
const card = (id, title, sub, body) => `<article class="card lab" id="${id}"><h2>${h(title)} <small>${h(sub)}</small></h2>${body}</article>`;
const out = (id) => `<div class="lab-out" id="${id}" aria-live="polite"></div>`;
const table = (rows) => `<table class="kv">${rows.map(([k, v]) => `<tr><th>${h(k)}</th><td>${v}</td></tr>`).join('')}</table>`;

function guard(target, fn) {
  try {
    document.getElementById(target).innerHTML = fn();
  } catch (err) {
    document.getElementById(target).innerHTML = `<p class="error">${h(err.message)}</p>`;
  }
}

// ── 옵션 ──
function optionCard() {
  return card(
    'lab-option',
    '옵션 가격',
    'Black–Scholes–Merton · 이항모형 · 몬테카를로',
    `<div class="fields">
      ${field('o-S', '기초자산 가격 S', 100)}${field('o-K', '행사가 K', 100)}
      ${field('o-T', '만기 T', 1, 'any', '년')}${field('o-r', '무위험이자율 r', 3, 'any', '%, 연속복리')}
      ${field('o-q', '배당수익률 q', 0, 'any', '%')}${field('o-s', '변동성 σ', 20, 'any', '%')}
      ${field('o-n', '이항모형 단계', 200, '1')}${field('o-mkt', '시장가격 (내재변동성용)', '', 'any', '선택')}
    </div>${out('o-out')}`
  );
}
function calcOption() {
  const p = { S: num('o-S'), K: num('o-K'), T: num('o-T'), r: num('o-r') / 100, q: num('o-q') / 100, sigma: num('o-s') / 100 };
  const steps = Math.max(1, Math.min(2000, Math.round(num('o-n'))));
  const row = (type) => {
    const g = Q.bsmGreeks({ ...p, type });
    return {
      bsm: Q.bsmPrice({ ...p, type }),
      eu: Q.binomialPrice({ ...p, type, steps }),
      am: Q.binomialPrice({ ...p, type, steps, american: true }),
      mc: Q.monteCarloPrice({ ...p, type, paths: 40000, seed: 1 }),
      g
    };
  };
  const c = row('call');
  const pu = row('put');
  const mkt = document.getElementById('o-mkt').value;
  const iv = mkt === '' ? null : Q.impliedVolatility({ ...p, price: Number(mkt), type: 'call' });
  const line = (k, a, b, d = 4) => `<tr><th>${h(k)}</th><td>${f(a, d)}</td><td>${f(b, d)}</td></tr>`;
  return `<table class="kv three"><tr><th></th><th>콜</th><th>풋</th></tr>
    ${line('BSM 가격', c.bsm, pu.bsm)}
    ${line(`이항모형 유럽형 (${steps}단계)`, c.eu, pu.eu)}
    ${line('이항모형 미국형', c.am, pu.am)}
    <tr><th>몬테카를로 (4만 경로)</th><td>${f(c.mc.price)} <small>±${f(1.96 * c.mc.stdError, 3)}</small></td><td>${f(pu.mc.price)} <small>±${f(1.96 * pu.mc.stdError, 3)}</small></td></tr>
    ${line('델타', c.g.delta, pu.g.delta)}${line('감마', c.g.gamma, pu.g.gamma)}
    ${line('베가 (σ 1%p당)', c.g.vega / 100, pu.g.vega / 100)}${line('세타 (하루당)', c.g.theta / 365, pu.g.theta / 365)}
    ${line('로 (r 1%p당)', c.g.rho / 100, pu.g.rho / 100)}
  </table>
  <p class="fine">풋–콜 패리티 차이: ${f(Q.parityGap({ call: c.bsm, put: pu.bsm, ...p }), 10)}${
    iv == null ? '' : ` · 콜 시장가격 ${h(mkt)}의 내재변동성: <b>${Number.isNaN(iv) ? '차익거래 범위 밖' : pc(iv)}</b>`
  }</p>`;
}

// ── 채권 ──
function bondCard() {
  return card(
    'lab-bond',
    '채권',
    '가격 · 만기수익률 · 듀레이션 · 볼록성',
    `<div class="fields">
      ${field('b-c', '표면이율', 4, 'any', '%')}${field('b-y', '만기수익률', 5, 'any', '%')}
      ${field('b-n', '잔존만기', 10, 'any', '년')}${field('b-f', '연 이자 횟수', 2, '1')}
      ${field('b-dy', '금리 변화', 100, 'any', 'bp')}${field('b-p', '시장가격 (수익률 역산용)', '', 'any', '액면 100 기준')}
    </div>${out('b-out')}`
  );
}
function calcBond() {
  const base = { couponRate: num('b-c') / 100, ytm: num('b-y') / 100, years: num('b-n'), freq: Math.max(1, Math.round(num('b-f'))) };
  const risk = Q.bondRisk(base);
  const dy = num('b-dy') / 10000;
  const exact = Q.bondPrice({ ...base, ytm: base.ytm + dy }) / risk.price - 1;
  const approx = Q.priceChangeApprox(risk, dy);
  const px = document.getElementById('b-p').value;
  const ytm = px === '' ? null : Q.yieldToMaturity({ price: Number(px), ...base });
  return table([
    ['가격 (액면 100)', f(risk.price)],
    ['맥컬리 듀레이션', `${f(risk.macaulay)}년`],
    ['수정 듀레이션', f(risk.modified)],
    ['볼록성', f(risk.convexity)],
    ['DV01 (1bp 가격 변화)', f(risk.dv01, 5)],
    [`금리 ${f(dy * 10000, 0)}bp 변할 때 실제 가격 변화`, pc(exact, 3)],
    ['듀레이션+볼록성 근사', pc(approx, 3)],
    ...(ytm == null ? [] : [[`가격 ${px}의 만기수익률`, `<b>${pc(ytm, 3)}</b>`]])
  ]);
}

// ── 가치평가 ──
function valuationCard() {
  return card(
    'lab-value',
    '기업 가치',
    'DCF · 2단계 배당할인',
    `<div class="fields">
      ${field('v-cf', '첫해 현금흐름', 100)}${field('v-g1', '예측기간 성장률', 8, 'any', '%')}
      ${field('v-n', '예측기간', 5, '1', '년')}${field('v-g2', '영구 성장률', 2, 'any', '%')}
      ${field('v-k', '할인율 (WACC·요구수익률)', 9, 'any', '%')}${field('v-nd', '순차입금', 300)}
      ${field('v-sh', '주식 수', 10)}${field('v-d0', '올해 배당 (DDM용)', 2)}
    </div>${out('v-out')}`
  );
}
function calcValuation() {
  const n = Math.max(1, Math.min(30, Math.round(num('v-n'))));
  const g1 = num('v-g1') / 100;
  const k = num('v-k') / 100;
  const g2 = num('v-g2') / 100;
  const cashflows = Array.from({ length: n }, (_, i) => num('v-cf') * (1 + g1) ** i);
  const d = Q.dcf({ cashflows, discountRate: k, terminalGrowth: g2 });
  const perShare = Q.equityPerShare({ enterpriseValue: d.value, netDebt: num('v-nd'), shares: num('v-sh') });
  const ddm = Q.twoStageDdm({ d0: num('v-d0'), k, g1, n, g2 });
  return table([
    ['기업가치 (DCF)', f(d.value, 2)],
    ['예측기간 현재가치', f(d.pvForecast, 2)],
    ['잔존가치 현재가치', `${f(d.pvTerminal, 2)} <small>(전체의 ${pc(d.terminalShare, 1)})</small>`],
    ['주당 가치 (순차입금 차감)', `<b>${f(perShare, 2)}</b>`],
    ['2단계 배당할인 주당 가치', f(ddm.value, 2)]
  ]) + '<p class="fine">잔존가치 비중이 크면 영구 성장률과 할인율 가정에 결과가 크게 흔들립니다.</p>';
}

// ── 포트폴리오 ──
const ASSETS = [
  ['국내 주식', 7, 20],
  ['미국 주식', 8, 17],
  ['국내 채권', 3.5, 5],
  ['금', 4, 15]
];
function portfolioCard() {
  const rows = ASSETS.map(
    ([name, m, s], i) => `<tr><th><input id="p-n${i}" value="${h(name)}" aria-label="자산 ${i + 1} 이름" /></th>
      <td><input id="p-m${i}" type="number" step="any" value="${m}" aria-label="기대수익률" /></td>
      <td><input id="p-s${i}" type="number" step="any" value="${s}" aria-label="변동성" /></td></tr>`
  ).join('');
  return card(
    'lab-port',
    '포트폴리오',
    '마코위츠 · 위험균형 · 공매도 없는 최소분산',
    `<div class="port-in"><table class="kv"><tr><th>자산</th><th>기대수익률 %</th><th>변동성 %</th></tr>${rows}</table>
      <div class="fields">${field('p-rho', '주식끼리 상관계수', 0.6)}${field('p-rb', '주식–채권 상관계수', -0.1)}${field('p-rg', '금과 나머지 상관계수', 0.1)}${field('p-rf', '무위험이자율', 3, 'any', '%')}</div>
    </div>${out('p-out')}`
  );
}
function frontierSvg(points, assets, gmv, tan) {
  const W = 420;
  const H = 240;
  const pad = 36;
  const all = [...points, ...assets];
  const xMax = Math.max(...all.map((p) => p.vol)) * 1.1;
  const yMin = Math.min(0, ...all.map((p) => p.ret));
  const yMax = Math.max(...all.map((p) => p.ret)) * 1.1;
  const x = (v) => pad + (v / xMax) * (W - pad - 10);
  const y = (v) => H - pad - ((v - yMin) / (yMax - yMin)) * (H - pad - 10);
  const path = points.map((p, i) => `${i ? 'L' : 'M'}${x(p.vol).toFixed(1)},${y(p.ret).toFixed(1)}`).join('');
  const dot = (p, cls, label) =>
    `<circle cx="${x(p.vol)}" cy="${y(p.ret)}" r="4" class="${cls}"/><text x="${x(p.vol) + 6}" y="${y(p.ret) - 6}" class="lbl">${h(label)}</text>`;
  return `<svg viewBox="0 0 ${W} ${H}" class="frontier" role="img" aria-label="효율적 투자선 그림">
    <line x1="${pad}" y1="${H - pad}" x2="${W - 10}" y2="${H - pad}" class="axis"/><line x1="${pad}" y1="10" x2="${pad}" y2="${H - pad}" class="axis"/>
    <text x="${W - 10}" y="${H - 10}" class="lbl" text-anchor="end">변동성</text><text x="6" y="16" class="lbl">수익률</text>
    <path d="${path}" class="curve"/>
    ${assets.map((a) => dot(a, 'asset', a.name)).join('')}
    ${dot(gmv, 'gmv', '최소분산')}${tan ? dot(tan, 'tan', '접점') : ''}
  </svg>`;
}
function calcPortfolio() {
  const names = ASSETS.map((_, i) => document.getElementById(`p-n${i}`).value);
  const mu = ASSETS.map((_, i) => num(`p-m${i}`) / 100);
  const vols = ASSETS.map((_, i) => num(`p-s${i}`) / 100);
  const rho = num('p-rho');
  const rb = num('p-rb');
  const rg = num('p-rg');
  const corr = [
    [1, rho, rb, rg],
    [rho, 1, rb, rg],
    [rb, rb, 1, rg],
    [rg, rg, rg, 1]
  ];
  const cov = Q.covFromCorr(vols, corr);
  const rf = num('p-rf') / 100;
  const frontier = Q.efficientFrontier(mu, cov, { points: 40 });
  const wG = Q.minVariance(cov);
  const gmv = Q.portfolioStats(wG, mu, cov);
  let wT = null;
  let tan = null;
  if (gmv.ret > rf) {
    wT = Q.tangency(mu, cov, rf);
    tan = Q.portfolioStats(wT, mu, cov);
  }
  const wRow = (w) => w.map((v, i) => `${h(names[i])} ${pc(v, 1)}`).join(' · ');
  return (
    frontierSvg(frontier, names.map((name, i) => ({ name, ret: mu[i], vol: vols[i] })), gmv, tan) +
    table([
      ['최소분산 비중', wRow(wG)],
      ['최소분산 수익률 / 변동성', `${pc(gmv.ret)} / ${pc(gmv.vol)}`],
      ...(tan
        ? [
            ['접점 비중', wRow(wT)],
            ['접점 수익률 / 변동성 / 샤프', `${pc(tan.ret)} / ${pc(tan.vol)} / ${f((tan.ret - rf) / tan.vol, 3)}`]
          ]
        : [['접점', '무위험이자율이 최소분산 수익률보다 높아 정의되지 않습니다']]),
      ...[
        ['공매도 없는 최소분산', Q.minVarianceLongOnly(cov)],
        ['위험균형(위험 기여도 같게)', Q.riskParity(cov)],
        ['변동성 역가중', Q.inverseVolatility(vols)]
      ].map(([k, w]) => {
        const st = Q.portfolioStats(w, mu, cov);
        return [k, `${wRow(w)}<br/><small>수익률 ${pc(st.ret)} · 변동성 ${pc(st.vol)}</small>`];
      })
    ]) +
    '<p class="fine">마코위츠 두 줄은 공매도(음수 비중)를 허용한 해석해입니다. 위험균형과 변동성 역가중은 기대수익률을 쓰지 않습니다. 입력값은 예시이며 실제 기대수익률이 아닙니다.</p>'
  );
}

// ── 자료 분석·백테스트 ──
function exampleSeries() {
  // 예시 자료: 기하 브라운 운동 4년치(1,000거래일). 실제 종목 가격이 아닙니다.
  return Q.gbmPaths({ s0: 100, mu: 0.08, sigma: 0.25, t: 4, steps: 1000, paths: 1, seed: 11 })[0].map((v) => +v.toFixed(2));
}
function dataCard() {
  return card(
    'lab-data',
    '자료 분석·백테스트',
    '통계 검정 · GARCH · VaR 네 방식 · 전략 백테스트',
    `<label class="fld wide"><span>종가(일별, 오래된 것부터, 쉼표나 줄바꿈으로 구분) <small>처음엔 예시 자료가 들어 있습니다</small></span>
      <textarea id="d-prices" rows="3" spellcheck="false">${exampleSeries().join(', ')}</textarea></label>
     <div class="fields">
      <label class="fld"><span>전략</span><select id="d-strat">
        <option value="smaCrossover">이동평균 교차 (20/60)</option>
        <option value="momentum">시계열 모멘텀 (120일)</option>
        <option value="bollingerReversion">볼린저 평균회귀 (20일, 2σ)</option>
        <option value="volTarget">변동성 목표 (연 15%)</option>
      </select></label>
      ${field('d-cost', '거래비용', 0.1, 'any', '% 편도')}
      ${field('d-rf', '현금 금리', 3, 'any', '연 %')}
      ${field('d-conf', 'VaR 신뢰수준', 99, 'any', '%')}
     </div>${out('d-out')}`
  );
}
function equitySvg(a, b) {
  const W = 420;
  const H = 180;
  const pad = 30;
  const all = [...a, ...b];
  const lo = Math.min(...all);
  const hi = Math.max(...all);
  const x = (i) => pad + (i / (a.length - 1)) * (W - pad - 8);
  const y = (v) => H - 20 - ((v - lo) / (hi - lo || 1)) * (H - 30);
  const path = (s) => s.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join('');
  return `<svg viewBox="0 0 ${W} ${H}" class="frontier" role="img" aria-label="누적 성과 그림">
    <line x1="${pad}" y1="${H - 20}" x2="${W - 8}" y2="${H - 20}" class="axis"/>
    <path d="${path(b)}" class="curve ghost"/><path d="${path(a)}" class="curve"/>
    <text x="${pad}" y="12" class="lbl">실선: 전략, 점선: 계속 보유 (1에서 시작)</text></svg>`;
}
function calcData() {
  const prices = document.getElementById('d-prices').value.split(/[\s,;]+/).filter(Boolean).map(Number);
  if (prices.some((v) => !(v > 0))) throw new RangeError('가격은 0보다 큰 숫자여야 합니다');
  if (prices.length < 80) throw new RangeError('분석하려면 가격이 80개 이상 필요합니다');
  const r = Q.logReturns(prices);
  const conf = num('d-conf') / 100;
  const rf = num('d-rf') / 100;
  const jb = Q.jarqueBera(r);
  const lb = Q.ljungBox(r, 10);
  const adf = Q.adfTest(prices.map(Math.log), 1);
  const g = Q.garch11(r);
  const sqrtA = Math.sqrt(252);
  const mc = Q.monteCarloVaR({ mu: Q.mean(r), sigma: Q.stdev(r), confidence: conf, paths: 20000 });
  const name = document.getElementById('d-strat').value;
  const w = Q.strategies[name](prices);
  const bt = Q.backtest(prices, w, { cost: num('d-cost') / 100, rfPerYear: rf });
  const bh = Q.backtest(prices, Q.strategies.buyAndHold(prices), { rfPerYear: rf });
  const perf = (p) => `연 ${pc(p.cagr)} · 변동성 ${pc(p.vol)} · 샤프 ${f(p.sharpe, 2)} · 최대낙폭 ${pc(-p.maxDrawdown)}`;
  return (
    table([
      ['관측치', `${prices.length}개 가격 → ${r.length}개 로그수익률`],
      ['연 변동성 (표본 / EWMA)', `${pc(Q.stdev(r) * sqrtA)} / ${pc(Q.ewmaVolatility(r).at(-1) * sqrtA)}`],
      ['왜도 / 초과첨도', `${f(Q.skewness(r), 3)} / ${f(Q.excessKurtosis(r), 3)}`],
      ['정규성 (자크–베라)', `통계량 ${f(jb.stat, 2)}, p ${f(jb.pValue, 3)} → ${jb.pValue < 0.05 ? '정규분포가 아님' : '정규분포와 어긋나지 않음'}`],
      ['자기상관 (륭–박스 10시차)', `p ${f(lb.pValue, 3)} → ${lb.pValue < 0.05 ? '수익률에 자기상관 있음' : '뚜렷한 자기상관 없음'}`],
      ['단위근 (ADF, 로그가격)', `통계량 ${f(adf.stat, 2)} (5% 임계 −2.86) → ${adf.rejectAt5 ? `평균회귀 성향, 반감기 ${f(adf.halfLife, 1)}일` : '랜덤워크를 기각 못 함'}`],
      ['GARCH(1,1)', `α ${f(g.alpha, 3)} · β ${f(g.beta, 3)} · 지속성 ${f(g.persistence, 3)} · 장기 연변동성 ${pc(g.longRunVol * sqrtA)}`],
      ['GARCH 내일 / 20일 뒤 일변동성', `${pc(g.forecast(1))} / ${pc(g.forecast(20))}`],
      [`1일 VaR ${pc(conf, 0)} (손실률)`, `역사적 ${pc(Q.historicalVaR(r, conf))} · 정규 ${pc(Q.parametricVaR(r, conf))} · 코니시–피셔 ${pc(Q.cornishFisherVaR(r, conf))} · 몬테카를로 ${pc(mc.var)}`],
      [`1일 CVaR ${pc(conf, 0)}`, `역사적 ${pc(Q.historicalCVaR(r, conf))} · 몬테카를로 ${pc(mc.cvar)}`],
      ['전략 성과 (비용 반영)', perf(bt)],
      ['계속 보유', perf(bh)],
      ['연 회전율 / 평균 노출', `${f(bt.turnoverPerYear, 1)}회 / ${pc(bt.exposure, 0)}`]
    ]) +
    equitySvg(bt.equity, bh.equity) +
    '<p class="fine">신호는 그날 종가로 정하고 다음 날 수익률에만 적용합니다(미래 정보 차단). 과거 성과는 앞날을 보장하지 않으며, 같은 자료로 여러 전략을 고르면 과최적화될 수 있습니다.</p>'
  );
}

const CALCS = [
  ['lab-option', calcOption, 'o-out'],
  ['lab-bond', calcBond, 'b-out'],
  ['lab-value', calcValuation, 'v-out'],
  ['lab-port', calcPortfolio, 'p-out'],
  ['lab-data', calcData, 'd-out']
];

export function renderLab(root) {
  root.innerHTML = `<div class="view-head"><h1>연구실</h1><p class="hint">교과서에 나오는 기본 모형을 직접 구현한 계산기입니다. 수식과 가정은 저장소의 docs/models.md에 있습니다. 교육용이며 투자 권유가 아닙니다.</p></div>
    <div class="grid lab-grid">${optionCard()}${bondCard()}${valuationCard()}${portfolioCard()}${dataCard()}</div>`;
  for (const [id, fn, target] of CALCS) {
    const el = document.getElementById(id);
    el.addEventListener('input', () => guard(target, fn));
    guard(target, fn);
  }
}
