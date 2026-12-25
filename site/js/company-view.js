// 기업 가치 탭: SEC 공시 재무제표를 보고, 가정을 직접 바꿔 주당 적정가치의 범위를 계산합니다. 계산은 quant/fairvalue.js.
// 미국 주가는 다시 보여 줄 수 있는 무료 출처가 없어 싣지 않습니다. 비교할 주가는 사용자가 직접 넣습니다.
import { escapeHtml as h } from './format.js';
import { fmtNum, mountChart } from './chart.js';
import { fairValueRange, fcffValuation, impliedGrowth, sensitivityGrid } from './quant/fairvalue.js';

const p1 = (x) => (Number.isFinite(x) ? `${(x * 100).toFixed(1)}%` : '–');
const usd = (x) => (Number.isFinite(x) ? `${x < 0 ? '−' : ''}$${Math.abs(x).toFixed(2)}` : '–');
const bn = (x) => (Number.isFinite(x) ? fmtNum(x / 1e9, 1) : '–');
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

export const secFilingUrl = (cik, accn) => (/^\d{10}-\d{2}-\d{6}$/.test(accn ?? '') ? `https://www.sec.gov/Archives/edgar/data/${Number(cik)}/${accn.replace(/-/g, '')}/` : null);

/** 최근 실적에서 뽑은 출발 가정. 예측이 아니라 고쳐 쓰라고 두는 값입니다. */
export function defaultAssumptions(c) {
  const last = c.years[c.years.length - 1].values;
  const recent = c.years.slice(-3).map((y) => (y.values.revenue > 0 && y.values.fcf != null ? y.values.fcf / y.values.revenue : null)).filter((x) => x != null);
  const base = c.years[Math.max(0, c.years.length - 4)].values.revenue;
  const n = Math.min(3, c.years.length - 1);
  const cagr = n > 0 && base > 0 && last.revenue > 0 ? (last.revenue / base) ** (1 / n) - 1 : 0.05;
  const margin = recent.length ? recent.reduce((a, b) => a + b, 0) / recent.length : 0.1;
  return {
    revenue: last.revenue, fcfMargin: margin, targetMargin: margin, growth: clamp(cagr, -0.05, 0.25),
    terminalGrowth: 0.025, discountRate: 0.09, years: 10, netDebt: (last.debt ?? 0) - (last.cash ?? 0), shares: last.shares
  };
}

// [이름, 표시, 화면 배수, 칸 단위]
const INPUTS = [
  ['growth', '첫해 매출 성장률(%)', 100, 0.5],
  ['fcfMargin', '지금 잉여현금흐름 이익률(%)', 100, 0.5],
  ['targetMargin', '마지막 해 이익률(%)', 100, 0.5],
  ['discountRate', '할인율(%)', 100, 0.25],
  ['terminalGrowth', '영구 성장률(%)', 100, 0.25],
  ['years', '예측 기간(년)', 1, 1],
  ['revenue', '최근 매출(백만 달러)', 1e-6, 'any'],
  ['netDebt', '순부채(백만 달러)', 1e-6, 'any'],
  ['shares', '희석 주식 수(백만 주)', 1e-6, 'any']
];

export function rangeBar(r, price) {
  const vals = [r.p5, r.p95, ...(price > 0 ? [price] : [])];
  const lo = Math.min(...vals);
  const span = Math.max(...vals) - lo || 1;
  const x = (v) => (4 + ((v - lo) / span) * 92).toFixed(2);
  return `<div class="fv-bar" role="img" aria-label="적정가치 범위 ${usd(r.p5)}~${usd(r.p95)}, 가운데 값 ${usd(r.median)}">
    <i class="fv-wide" style="left:${x(r.p5)}%;right:${(100 - x(r.p95)).toFixed(2)}%"></i><i class="fv-mid" style="left:${x(r.p25)}%;right:${(100 - x(r.p75)).toFixed(2)}%"></i>
    <b class="fv-med" style="left:${x(r.median)}%"></b>${price > 0 ? `<b class="fv-price" style="left:${x(price)}%"></b>` : ''}</div>
    <ul class="legend"><li><i class="fv-k1"></i>90% 범위 ${usd(r.p5)}~${usd(r.p95)}</li><li><i class="fv-k2"></i>50% 범위 ${usd(r.p25)}~${usd(r.p75)}</li>${price > 0 ? `<li><i class="fv-k3"></i>넣은 주가 ${usd(price)}</li>` : ''}</ul>`;
}

export function valuationHtml(a, price) {
  const v = fcffValuation(a);
  const r = fairValueRange(a);
  const rates = [-0.01, -0.005, 0, 0.005, 0.01].map((d) => a.discountRate + d);
  const growths = [-0.01, -0.005, 0, 0.005, 0.01].map((d) => a.terminalGrowth + d);
  const grid = sensitivityGrid(a, { rates, growths });
  const g = price > 0 ? impliedGrowth(a, price) : null;
  const implied = !(price > 0)
    ? '비교할 주가를 넣으면, 그 주가가 맞으려면 매출이 얼마나 자라야 하는지 거꾸로 계산합니다.'
    : g == null
      ? '이 가정으로는 첫해 성장률을 −50~150% 사이에서 바꿔도 넣은 주가가 나오지 않습니다.'
      : `넣은 주가가 맞으려면 첫해 매출 성장률이 ${p1(g)}여야 합니다. 지금 가정은 ${p1(a.growth)}입니다.`;
  return `<p class="fv-main"><span>주당 가치</span> <strong>${usd(v.perShare)}</strong></p>${rangeBar(r, price)}
    <p>${implied}</p>
    ${v.terminalShare > 0.75 ? `<p class="fv-note">가치의 ${p1(v.terminalShare)}가 예측 기간 뒤에서 나옵니다. 영구 성장률과 할인율에 특히 민감합니다.</p>` : ''}
    <h3>할인율과 영구 성장률을 바꾸면</h3>
    <div class="table-wrap"><table class="data sens"><thead><tr><th>할인율 \\ 영구 성장률</th>${growths.map((x) => `<th class="num">${p1(x)}</th>`).join('')}</tr></thead>
    <tbody>${grid.map((row, i) => `<tr><th>${p1(rates[i])}</th>${row.map((x, j) => `<td class="num${i === 2 && j === 2 ? ' here' : ''}">${usd(x ?? NaN)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
    <details><summary>계산식과 해마다의 값</summary>
      <p class="formula">V = Σ FCFₜ / (1 + r)ᵗ + FCFₙ(1 + g) / (r − g) / (1 + r)ⁿ</p>
      <p class="hint">FCF는 매출 × 잉여현금흐름 이익률입니다. 매출 성장률과 이익률은 마지막 해까지 직선으로 장기 값에 다가갑니다. 주당 가치 = (V − 순부채) ÷ 희석 주식 수. 범위는 성장률·이익률(표준편차 3%p)과 할인율(1%p)을 4,000번 흔들어 구했습니다.</p>
      <div class="table-wrap"><table class="data"><thead><tr><th>해</th><th class="num">성장률</th><th class="num">매출(10억 달러)</th><th class="num">잉여현금흐름(10억 달러)</th><th class="num">현재가치(10억 달러)</th></tr></thead>
      <tbody>${v.rows.map((x) => `<tr><td>${x.year}</td><td class="num">${p1(x.growth)}</td><td class="num">${bn(x.revenue)}</td><td class="num">${bn(x.fcf)}</td><td class="num">${bn(x.pv)}</td></tr>`).join('')}</tbody></table></div></details>`;
}

const LINES = [
  ['revenue', '매출', bn], ['operatingIncome', '영업이익', bn], ['netIncome', '순이익', bn], ['cfo', '영업활동 현금흐름', bn], ['capex', '설비투자', bn],
  ['fcf', '잉여현금흐름', bn], ['equity', '자기자본', bn], ['debt', '차입금', bn], ['cash', '현금', bn], ['eps', '희석 주당순이익(달러)', (x) => (Number.isFinite(x) ? x.toFixed(2) : '–')]
];

export function financialsHtml(c) {
  const ys = c.years.slice(-6);
  return `<div class="table-wrap"><table class="data"><thead><tr><th>10억 달러</th>${ys.map((y) => `<th class="num">${h(y.end.slice(0, 7).replace('-', '.'))}</th>`).join('')}</tr></thead><tbody>${LINES.map(
    ([k, label, f]) => `<tr><th>${label}</th>${ys
      .map((y) => {
        const s = y.src[k];
        const url = s && secFilingUrl(c.cik, s[1]);
        const v = f(y.values[k]);
        return `<td class="num">${url ? `<a href="${url}" target="_blank" rel="noopener noreferrer" title="${h(s[0])}">${v}</a>` : v}</td>`;
      })
      .join('')}</tr>`
  ).join('')}</tbody></table></div>`;
}

export function mountCompany(el) {
  let list = [];
  let cur = null;
  let base = null;
  let ticket = 0;
  el.innerHTML = `<div class="view-head"><h1>기업 가치</h1><p class="hint">미국 기업의 공시 재무제표로 주당 가치를 계산합니다. 숫자를 누르면 원문 공시가 열리고, 가정은 모두 바꿀 수 있습니다. 결과는 가정에 따라 크게 달라지며 투자 권유가 아닙니다.</p></div>
    <div class="toolbar"><label class="fld narrow"><span>기업</span><select id="co-pick"></select></label></div>
    <div id="co-body"></div>
    <article class="card" id="co-compare" hidden></article>`;
  const pick = el.querySelector('#co-pick');
  const body = el.querySelector('#co-body');

  function compute() {
    const form = body.querySelector('form');
    const out = body.querySelector('#co-value');
    const a = {};
    for (const [k, , mul] of INPUTS) a[k] = form[k].valueAsNumber / mul;
    a.years = Math.round(a.years);
    try {
      out.innerHTML = valuationHtml(a, form.price.valueAsNumber);
    } catch (err) {
      out.innerHTML = `<p class="error">${h(err.message)}</p>`;
    }
  }
  function fill() {
    const form = body.querySelector('form');
    for (const [k, , mul] of INPUTS) form[k].value = Number.isFinite(base[k]) ? Number((base[k] * mul).toFixed(k === 'years' ? 0 : 2)) : '';
  }
  async function open(t) {
    const my = ++ticket;
    pick.value = t;
    const res = await fetch(`data/company/${encodeURIComponent(t)}.json`, { cache: 'no-cache' }).catch(() => null);
    const c = res?.ok ? await res.json() : null;
    if (my !== ticket) return; // 그사이 다른 기업을 골랐음
    if (!c) {
      body.innerHTML = '<p class="hint">이 기업의 자료를 읽지 못했습니다. 잠시 뒤 다시 골라 보세요.</p>';
      return;
    }
    cur = c;
    base = defaultAssumptions(c);
    const last = c.years[c.years.length - 1];
    body.innerHTML = `<div class="split even"><article class="card"><h2>가정 <small>최근 실적에서 가져온 출발값</small></h2>
        <form class="lab"><div class="fields">${INPUTS.map(([k, label, , step]) => `<label class="fld"><span>${label}</span><input name="${k}" type="number" step="${step}" inputmode="decimal" /></label>`).join('')}
        <label class="fld"><span>비교할 주가(달러, 선택)</span><input name="price" type="number" step="any" min="0" inputmode="decimal" /></label></div>
        <button type="button" class="mini" id="co-reset">출발값으로</button></form></article>
      <article class="card" id="co-value" aria-live="polite"></article></div>
      <article class="card detail"><h2><span data-noi18n>${h(c.name)}</span> <small>${h(last.end.replaceAll('-', '.'))} 결산</small></h2><div id="co-chart"></div>${financialsHtml(c)}
      <p class="cite">자료: SEC EDGAR XBRL 연간 보고서(10-K). 숫자에 마우스를 올리면 공시 항목 이름이 보입니다. 잉여현금흐름은 영업활동 현금흐름에서 설비투자를 뺀 값입니다.</p></article>`;
    fill();
    compute();
    const line = (k, name) => ({ name, points: c.years.filter((y) => y.values[k] != null).map((y) => [y.end, y.values[k] / 1e9]) });
    mountChart(body.querySelector('#co-chart'), [line('revenue', '매출'), line('netIncome', '순이익'), line('fcf', '잉여현금흐름')], { unit: '10억 달러', height: 220 });
  }
  body.addEventListener('input', compute);
  body.addEventListener('submit', (e) => e.preventDefault());
  body.addEventListener('click', (e) => {
    if (e.target.id !== 'co-reset') return;
    fill();
    compute();
  });
  pick.addEventListener('change', () => open(pick.value));
  el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-ticker]');
    if (!b) return;
    open(b.dataset.ticker);
    el.scrollIntoView({ block: 'start' });
  });

  return async function onShow(target) {
    if (!list.length) {
      const res = await fetch('data/company/index.json', { cache: 'no-cache' }).catch(() => null);
      list = res?.ok ? (await res.json()).items : [];
      if (!list.length) {
        body.innerHTML = '<p class="hint">기업 자료가 아직 없습니다. 다음 자동 갱신 뒤에 생깁니다.</p>';
        return;
      }
      pick.innerHTML = list.map((x) => `<option value="${h(x.t)}">${h(x.t)} ${h(x.n)}</option>`).join('');
      const cmp = el.querySelector('#co-compare');
      cmp.hidden = false;
      cmp.innerHTML = `<h2>기업 비교 <small>최근 결산 기준</small></h2><div class="table-wrap"><table class="data"><thead><tr><th>기업</th><th class="num">매출(10억 달러)</th><th class="num">성장률</th><th class="num hide-sm">영업이익률</th><th class="num">잉여현금흐름 이익률</th><th class="num hide-sm">ROE</th><th class="num hide-sm">차입금 ÷ 자기자본</th></tr></thead><tbody>${list
        .map((x) => `<tr><td class="wrap"><button type="button" class="link" data-ticker="${h(x.t)}">${h(x.t)}</button> <small data-noi18n>${h(x.n)}</small></td><td class="num">${bn(x.revenue)}</td><td class="num">${p1(x.growth)}</td><td class="num hide-sm">${p1(x.opMargin)}</td><td class="num">${p1(x.fcfMargin)}</td><td class="num hide-sm">${p1(x.roe)}</td><td class="num hide-sm">${p1(x.debtToEquity)}</td></tr>`)
        .join('')}</tbody></table></div><p class="cite">자사주를 많이 사들인 기업은 자기자본이 작아 ROE와 부채 비율이 아주 크게 나옵니다.</p>`;
    }
    const t = list.some((x) => x.t === target) ? target : (cur?.ticker ?? list[0].t);
    if (cur?.ticker !== t) await open(t);
  };
}
