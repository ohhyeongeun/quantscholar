// 논문 탭의 "최신 논문 모형": arXiv 논문의 모형을 이 사이트의 자료로 바로 계산합니다.
import { escapeHtml as h, ymdLabel } from './format.js';
import { fmtNum, mountChart, niceTicks } from './chart.js';
import { FRONTIER, THREE_ASSETS, runChecks } from './frontier.js';
import * as Q from './quant/index.js';

const SRC = 'https://github.com/ohhyeongeun/quantscholar/blob/main/site/js/quant/';
const p1 = (v, d = 1) => (Number.isFinite(v) ? `${(v * 100).toFixed(d)}%` : '–');
const f = (v, d = 2) => (Number.isFinite(v) ? fmtNum(v, d) : '–');
const row = (label, value) => `<tr><th>${label}</th><td class="num">${value}</td></tr>`;
const kv = (rows) => `<table class="kv"><tbody>${rows.join('')}</tbody></table>`;
const field = (id, label, value, attrs = 'step="any"') => `<label class="fld"><span>${label}</span><input type="number" id="fr-${id}" value="${value}" ${attrs} /></label>`;
const choose = (id, label, options, at) => `<label class="fld"><span>${label}</span><select id="fr-${id}">${options.map(([v, t]) => `<option value="${h(v)}" ${String(v) === String(at) ? 'selected' : ''}>${t}</option>`).join('')}</select></label>`;
const METRIC = { STD: '표준편차', VaR95: 'VaR 95%', VaR99: 'VaR 99%', ES95: 'ES 95%', ES99: 'ES 99%', EXP95: '기댓값분위 95%' };
const TAIFEX = '<p class="cite">자료: <a href="https://data.gov.tw/dataset/11320" target="_blank" rel="noopener noreferrer">臺灣期貨交易所</a> (<a href="https://data.gov.tw/license" target="_blank" rel="noopener noreferrer">대만 정부 데이터 개방 라이선스</a>)</p>';
const counts = [5, 8, 10, 15].map((n) => [n, `시가총액 상위 ${n}종목`]);

export function mountFrontier(box) {
  let id = FRONTIER[0].id;
  const data = {};
  const memo = new Map();
  const $ = (s) => box.querySelector(s);
  const num = (k) => $(`#fr-${k}`).valueAsNumber;
  const get = async (n) => {
    if (!(n in data)) data[n] = fetch(`data/${n}.json`, { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    return data[n];
  };
  const models = (chain) => {
    if (!memo.has(chain.month)) memo.set(chain.month, Q.chainModels(chain));
    return memo.get(chain.month);
  };
  const expiries = (mkt) => mkt.options.chains.map((c) => [c.month, `${h(c.expiry)} (${c.days}일)`]);
  const start = (mkt) => (mkt.options.chains.find((c) => c.days >= 20) ?? mkt.options.chains[0]).month;

  const MODELS = {
    drift: {
      needs: 'risk',
      form: () => choose('T', '다시 살펴보는 기간', [[10, '10일'], [20, '20일'], [40, '40일']], 20) + choose('a', '그 안에 경계를 넘을 목표 확률', [[0.05, '5%'], [0.1, '10%'], [0.2, '20%']], 0.1) + choose('h', '앞으로 볼 기간', [[1, '1일'], [5, '5일'], [10, '10일']], 5),
      out(d) {
        const r = Q.driftMonitor(d.stocks, { T: Number($('#fr-T').value), alpha: Number($('#fr-a').value), h: Number($('#fr-h').value) });
        const c = r.check;
        return `<p class="hint">출발일은 마지막으로 경계를 넘은 날입니다. 거리가 0에 가까울수록 경계에 가깝습니다. 오르는 쪽과 내리는 쪽을 모두 봅니다.</p>
          <div class="table-wrap"><table class="data"><thead><tr><th>종목</th><th class="hide-sm">출발일</th><th class="num">출발 뒤 움직임</th><th class="num hide-sm">경계</th><th class="num">거리</th><th class="num">넘을 확률</th><th class="num">절반 확률까지</th></tr></thead><tbody>${r.rows.slice(0, 15).map((x) => `<tr><td>${h(x.name)}</td><td class="hide-sm">${h(ymdLabel(d.dates[x.start]))}</td><td class="num"><span class="${x.move > 0 ? 'up' : 'down'}">${x.move > 0 ? '+' : ''}${p1(x.move)}</span></td><td class="num hide-sm">${p1(x.down)} ~ +${p1(x.up)}</td><td class="num"><b>${f(x.distance)}</b></td><td class="num">${p1(x.probability)}</td><td class="num">${f(x.median, 0)}일</td></tr>`).join('')}</tbody></table></div>
          <h3>지난 기록으로 되짚어 보면</h3>${kv([row('목표한 넘을 확률', p1(c.target)), row('이 경계를 실제로 넘은 비율', p1(c.crossed)), row('정규분포로 정한 경계를 넘은 비율', p1(c.crossedNormal)), row('예측한 확률의 평균', p1(c.forecast)), row('실제로 넘은 비율', p1(c.realised)), row('늘 같은 확률을 말할 때보다 나아진 정도', p1(c.skill))])}
          <p class="cite">하루하루를 모두 출발점으로 세어 기간이 서로 겹칩니다. 자료: 공공데이터포털 주식시세, ${h(ymdLabel(d.dates[d.dates.length - 1]))}까지</p>`;
      }
    },
    thermo: {
      needs: 'risk',
      form: () => choose('set', '자산', [['paper', '논문의 세 자산'], ...counts], 'paper') + field('B', '위험 회피', 1, 'min="0" max="10" step="0.1"') + field('ta', '할당 온도 (예측을 못 믿는 정도)', 1, 'min="0" max="100" step="0.1"') + field('tr', '수익률 온도 (꼬리 위험을 꺼리는 정도)', 1, 'min="0" max="10" step="0.1"'),
      out(d) {
        const set = $('#fr-set').value;
        const [B, tAlloc, tReturn] = ['B', 'ta', 'tr'].map(num);
        if (![B, tAlloc, tReturn].every(Number.isFinite)) throw new RangeError('온도와 위험 회피는 0 이상이어야 합니다');
        let input = THREE_ASSETS;
        let names = ['채권 같은 자산', '주식 같은 자산', '벤처 같은 자산'];
        if (set !== 'paper') {
          const top = d.stocks.slice(0, Number(set));
          names = top.map((s) => s.n);
          const { series, cov } = Q.returnsOf(top);
          input = { mu: top.map(() => 0), cov, tails: Q.tailCumulants(series) };
        }
        const cases = [[0, 0], [tAlloc, 0], [0, tReturn], [tAlloc, tReturn]];
        const res = cases.map(([a, r]) => Q.freeEnergyPortfolio({ ...input, B, tAlloc: a, tReturn: r }));
        return `<div class="table-wrap"><table class="data"><thead><tr><th>자산</th><th class="num">온도 0</th><th class="num">할당 온도만</th><th class="num">수익률 온도만</th><th class="num">두 온도 모두</th></tr></thead><tbody>${names.map((n, i) => `<tr><td>${h(n)}</td>${res.map((r, k) => `<td class="num">${k === 3 ? '<b>' : ''}${p1(r.weights[i])}${k === 3 ? '</b>' : ''}</td>`).join('')}</tr>`).join('')}
          <tr><th>나눠 담은 정도 (자산 수로)</th>${res.map((r) => `<td class="num">${f(r.effective, 1)}</td>`).join('')}</tr><tr><th>연 변동성</th>${res.map((r) => `<td class="num">${p1(r.volatility)}</td>`).join('')}</tr></tbody></table></div>
          <p class="cite">${set === 'paper' ? '기대수익률·변동성·왜도·첨도는 논문 3.3절의 값입니다.' : '기대수익률은 예측하지 않고 모두 0으로 두었습니다. 그래서 위험만 보고 나눈 비중입니다.'} 모형이 내는 계산 예시이며 투자 권유가 아닙니다.</p>`;
      }
    },
    budget: {
      needs: 'risk',
      form: () => choose('n', '자산', counts, 8),
      out(d) {
        const top = d.stocks.slice(0, Number($('#fr-n').value));
        const res = Q.compareRiskBudgets(Q.returnsOf(top).series);
        return `<div class="table-wrap"><table class="data"><thead><tr><th>종목</th>${res.map((r) => `<th class="num">${METRIC[r.metric]}</th>`).join('')}</tr></thead><tbody>${top.map((s, i) => `<tr><td>${h(s.n)}</td>${res.map((r) => `<td class="num">${p1(r.weights[i])}</td>`).join('')}</tr>`).join('')}
          <tr><th>표준편차 기준에서 옮길 비중</th>${res.map((r) => `<td class="num"><b>${p1(r.moved)}</b></td>`).join('')}</tr></tbody></table></div>
          <p class="cite">모든 종목의 위험 기여가 같아지도록 나눈 비중입니다. 1년 기록에서 99% 꼬리는 두세 날뿐이라 VaR 99%와 ES 99%는 흔들림이 큽니다. 모형이 내는 계산 예시이며 투자 권유가 아닙니다.</p>`;
      }
    },
    volswap: {
      needs: 'derivatives',
      form: () => '',
      out(d) {
        const list = d.options.chains.map(models);
        return `<div class="table-wrap"><table class="data"><thead><tr><th>만기일</th><th class="num">등가격 변동성</th><th class="num hide-sm">기울기</th><th class="num hide-sm">휨</th><th class="num">변동성 스왑 행사가</th><th class="num">등가격과의 차이</th></tr></thead><tbody>${list.map((m) => `<tr><td>${h(m.expiry)} <small>${m.days}일</small></td><td class="num">${p1(m.atm.atm, 2)}</td><td class="num hide-sm">${f(m.atm.skew)}</td><td class="num hide-sm">${f(m.atm.curvature)}</td><td class="num"><b>${p1(m.swap.corrected, 2)}</b></td><td class="num">${f((m.swap.corrected - m.atm.atm) * 100)}%p</td></tr>`).join('')}</tbody></table></div><div id="fr-chart"></div>
          <p class="cite">대만 가권지수 옵션의 ${h(d.date)} 결제가로 계산했습니다. 석 달이 넘는 만기는 논문이 확인한 범위 밖입니다.</p>${TAIFEX}`;
      },
      draw(d) {
        const list = d.options.chains.map(models);
        mountChart($('#fr-chart'), [{ name: '변동성 스왑 행사가', points: list.map((m) => [m.days, m.swap.corrected * 100]) }, { name: '등가격 변동성', dash: true, points: list.map((m) => [m.days, m.atm.atm * 100]) }], { unit: '%', height: 220, xLabel: (x) => fmtNum(x, 0), xTicks: list.filter((m, i) => i === 0 || m.days > 20).map((m) => m.days) });
      }
    },
    ssvi: {
      needs: 'derivatives',
      form: (d) => choose('exp', '만기', expiries(d), start(d)),
      out(d) {
        const m = models(d.options.chains.find((c) => c.month === $('#fr-exp').value));
        const s = m.smile;
        const low = Math.min(...Array.from({ length: 401 }, (_, i) => Q.bssviButterfly(s, ((i - 200) / 50) * Math.sqrt(s.theta))));
        return `<div class="split"><div><h3>행사가마다 다른 변동폭</h3><div id="fr-chart"></div></div><div>${kv([row('ρ (기울기)', f(s.rho, 3)), row('등가격 연 변동폭 (지수 포인트)', f(Math.sqrt(s.theta / m.T), 0)), row('맞춤 오차', p1(s.rmse / Math.sqrt(s.theta / m.T), 2)), row('차익거래 조건 (8 이하여야 함)', `<b>${f(s.bound, 3)}</b>`), row('밀도가 가장 낮은 곳의 g (0 이상이어야 함)', f(low, 3)), row('맞춘 행사가 수', f(m.points.length, 0))])}</div></div>
          <h3>옵션 가격에 담긴 만기 지수의 분포</h3><div id="fr-chart2"></div><p class="cite">대만 가권지수 옵션의 ${h(d.date)} 결제가로 계산했습니다. 이 분포는 위험을 꺼리는 마음까지 담긴 값이라 실제 확률이나 전망이 아닙니다.</p>${TAIFEX}`;
      },
      draw(d) {
        const m = models(d.options.chains.find((c) => c.month === $('#fr-exp').value));
        const xs = m.points.map((p) => p.x);
        const [lo, hi] = [Math.min(...xs), Math.max(...xs)];
        const curve = Array.from({ length: 81 }, (_, i) => lo + ((hi - lo) * i) / 80);
        const axis = { height: 220, xLabel: (x) => fmtNum(x, 0), xTicks: niceTicks(m.F + lo, m.F + hi, 4) };
        mountChart($('#fr-chart'), [{ name: '바실리에 SSVI', points: curve.map((x) => [m.F + x, Q.bssviVol(m.smile, x, m.T)]) }, { name: '결제가', dash: true, points: m.points.map((p) => [m.F + p.x, p.vol]) }], { ...axis, unit: '연 변동폭 (지수 포인트)' });
        mountChart($('#fr-chart2'), [{ name: '분포', points: curve.map((x) => [m.F + x, Q.bssviDensity(m.smile, x) * 1e5]) }], { ...axis, height: 180, unit: '지수 1,000포인트 구간의 확률 (%)' });
      }
    },
    bermudan: {
      needs: 'derivatives',
      form: (d) => {
        const c = d.options.chains.find((x) => x.month === start(d));
        return field('K', '행사가', Math.round(c.forward / 100) * 100, 'step="100" min="1"') + choose('from', '첫 행사일', expiries(d).slice(0, -1), start(d)) + choose('n', '행사일 수', [[2, '2번'], [3, '3번'], [4, '4번']], 3);
      },
      out(d) {
        const { chains } = d.options;
        const at = chains.findIndex((c) => c.month === $('#fr-from').value);
        const used = chains.slice(at, at + Number($('#fr-n').value)).map(models);
        const K = num('K');
        if (!(K > used[0].F * 0.7 && K < used[0].F * 1.3)) throw new RangeError('행사가는 선도가격의 70~130% 안에서 넣어 주세요');
        const r = Q.bermudanFromSmiles({ expiries: used, K });
        return `<div class="split"><div>${kv([row('만기에만 행사하는 풋 가운데 가장 비싼 값', f(r.bestEuropean, 1)), row('버뮤다 풋의 상한', `<b>${f(r.value, 1)}</b>`), row('일찍 행사할 권리의 값은 많아야', f(r.value - r.bestEuropean, 1)), row('만기 사이를 맞추려고 고친 폭', f(r.lifted, 1))])}</div>
          <div class="table-wrap"><table class="data"><thead><tr><th>행사일</th><th class="num">유럽형 풋</th><th class="num">그때까지 행사할 확률</th></tr></thead><tbody>${used.map((m, i) => `<tr><td>${h(m.expiry)}</td><td class="num">${f(r.european[i], 1)}</td><td class="num">${i < r.exercised.length ? p1(r.exercised[i]) : '–'}</td></tr>`).join('')}</tbody></table></div></div>
          <p class="cite">값은 지수 포인트입니다. 확률은 값이 상한에 이르는 가상의 모형에서 나온 것이며 전망이 아닙니다. 실제 대만 가권지수 옵션은 만기에만 행사합니다. ${h(d.date)} 결제가로 계산했습니다.</p>${TAIFEX}`;
      }
    },
    preferred: {
      form: () => field('cover', '준비금 (몇 년 치 배당)', 10, 'step="0.5" min="1"') + field('div', '액면 100에 대한 한 해 배당', 10, 'step="0.25" min="0.1"') + field('sig', '비트코인 변동성 (%)', 50, 'step="1" min="1"') + field('r', '할인율 (%)', 4.4, 'step="0.1" min="0.1"') + field('loss', '하한에 닿을 때 잃는 비율 (%)', 100, 'step="5" min="0" max="100"') + field('yr', '살펴볼 기간 (년)', 5, 'step="1" min="1" max="50"'),
      params: () => ({ cover: num('cover'), dividend: num('div'), sigma: num('sig') / 100, r: num('r') / 100, lossRate: num('loss') / 100, T: num('yr') }),
      out() {
        const o = this.params();
        const v = Q.perpetualPreferred(o);
        return `<div class="split"><div>${kv([row('모형이 내는 값 (액면 100)', `<b>${f(v.price)}</b>`), row('배당이 끊기지 않을 때의 값', f(v.ceiling)), row('현재 배당수익률', p1(v.currentYield, 2)), row('하한까지의 거리 (DCB)', f(v.distance)), row('그 기간 안에 하한에 닿을 확률', p1(v.breachProbability))])}</div><div><h3>준비금이 바뀔 때의 값</h3><div id="fr-chart"></div></div></div>
          <p class="cite">하한은 준비금이 1년 치 배당과 같아지는 곳입니다. 확률은 비트코인의 기대 성장률을 0으로 두고 구했습니다. 모형이 내는 계산 예시이며 투자 권유가 아닙니다.</p>`;
      },
      draw() {
        const o = this.params();
        const top = Math.max(30, o.cover * 1.5);
        mountChart($('#fr-chart'), [{ name: '값', points: Array.from({ length: 60 }, (_, i) => 1 + ((top - 1) * i) / 59).map((cover) => [cover, Q.perpetualPreferred({ ...o, cover }).price]) }], { height: 220, xLabel: (x) => fmtNum(x, 0), xTicks: niceTicks(1, top, 4), unit: '가로: 준비금 (몇 년 치 배당)' });
      }
    }
  };

  function checksHtml(m) {
    const rows = runChecks(m);
    return `<details><summary>논문의 값과 대조 <small>${rows.length}개 중 ${rows.filter((r) => r.ok).length}개 맞음</small></summary><div class="table-wrap"><table class="data"><thead><tr><th>항목</th><th class="num">계산값</th><th class="num">논문의 값</th><th>결과</th></tr></thead><tbody>${rows
      .map((r) => `<tr><td class="wrap">${r.label}</td><td class="num">${f(r.value, r.tol < 0.01 ? 4 : 3)}</td><td class="num">${r.own ? '0 <small>성질</small>' : r.paper}</td><td><span class="cor ${r.ok ? 'multi' : 'single'}">${r.ok ? '맞음' : '차이 있음'}</span></td></tr>`).join('')}</tbody></table></div></details>`;
  }
  async function compute() {
    const m = MODELS[id];
    const d = m.needs ? await get(m.needs) : null;
    const out = $('#fr-out');
    if (!out || MODELS[id] !== m) return;
    try {
      out.innerHTML = m.out(d);
      m.draw?.(d);
    } catch (err) {
      if (!(err instanceof RangeError)) throw err;
      out.innerHTML = `<p class="hint" role="alert">${h(err.message)}</p>`;
    }
  }
  async function render() {
    const m = FRONTIER.find((x) => x.id === id);
    const v = MODELS[id];
    box.innerHTML = `<div class="chips" role="group" aria-label="모형 고르기">${FRONTIER.map((x) => `<button type="button" class="chip ${x.id === id ? 'on' : ''}" data-model="${x.id}" aria-pressed="${x.id === id}">${x.name}</button>`).join('')}</div>
      <article class="card gap"><h2>${m.name}</h2><p>${m.ask}</p>
        <p class="cite"><a href="https://arxiv.org/abs/${m.arxiv}" target="_blank" rel="noopener noreferrer" data-noi18n lang="en">${h(m.title)}</a><br><span data-noi18n>${h(m.authors)}, arXiv:${m.arxiv}, ${m.published}</span></p>
        <div class="fields" id="fr-form"></div><div id="fr-out" aria-live="polite"><p class="hint">계산하는 중입니다.</p></div>
        <h3>논문과 다른 점</h3><p class="hint">${m.simple}</p><div id="fr-checks"></div>
        <p class="cite">동료 심사를 거치기 전의 논문입니다. 식은 논문에서 읽어 새로 짰습니다. <a href="${SRC}${m.file}" target="_blank" rel="noopener noreferrer">계산 코드 보기</a></p></article>`;
    const d = v.needs ? await get(v.needs) : null;
    if (m.id !== id || !$('#fr-form')) return;
    if (v.needs && !(d?.stocks?.length || d?.options?.chains.length)) {
      $('#fr-out').innerHTML = '<p class="hint">이 모형에 쓸 시세가 아직 없습니다.</p>';
    } else {
      $('#fr-form').innerHTML = v.form(d);
      await compute();
    }
    if (m.id === id && $('#fr-checks')) $('#fr-checks').innerHTML = checksHtml(m);
  }
  box.addEventListener('click', (e) => {
    const b = e.target.closest('[data-model]');
    if (!b) return;
    id = b.dataset.model;
    render().then(() => box.querySelector(`[data-model="${id}"]`)?.focus({ preventScroll: false }));
  });
  box.addEventListener('input', (e) => {
    if (e.target.id?.startsWith('fr-')) compute();
  });
  return render;
}
