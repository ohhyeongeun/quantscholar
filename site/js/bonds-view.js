// 세계 채권 탭: 나라별 국채 수익률 곡선, 장단기 금리 차이, 미국 국채 한 종목 계산. 자료는 data/bonds.json(각국 정부·중앙은행).
import { dir, escapeHtml as h } from './format.js';
import { fmtNum, mountChart } from './chart.js';
import { priceOnCurve, zeroCurve } from './quant/derivatives.js';

const TENORS = [0.25, 1, 2, 3, 5, 10, 20, 30];
export const tenorLabel = (t) => (t < 1 ? `${Math.round(t * 120) / 10}개월` : `${Math.round(t * 10) / 10}년`);
const bp = (a, b) => (a == null || b == null ? null : Math.round((a - b) * 100));
const bpHtml = (x) => (x == null ? '–' : `<span class="${dir(x)}">${x > 0 ? '+' : ''}${x}bp</span>`);
const p2 = (x) => (Number.isFinite(x) ? `${x.toFixed(2)}%` : '–');
const at = (c, t, row = c.now) => {
  const i = c.tenors.indexOf(t);
  return i < 0 ? null : (row?.[i] ?? null);
};
const link = (url, text) => (/^https:\/\//.test(url ?? '') ? `<a href="${h(url)}" target="_blank" rel="noopener noreferrer">${h(text)}</a>` : h(text));

/** 나라 × 만기 표 */
export function curveTable(curves) {
  const short = (c) => (c.tenors.includes(2) ? 2 : 3);
  return `<div class="table-wrap"><table class="data"><thead><tr><th>나라</th>${TENORS.map((t) => `<th class="num">${tenorLabel(t)}</th>`).join('')}<th class="num">10년 하루 변화</th><th class="num">10년 한 달 변화</th><th class="num">장단기 차이</th></tr></thead><tbody>${curves
    .map((c) => `<tr><td><b>${h(c.name)}</b> <small>${h(c.date)}</small></td>${TENORS.map((t) => `<td class="num">${at(c, t) == null ? '–' : fmtNum(at(c, t), 2)}</td>`).join('')}<td class="num">${bpHtml(bp(at(c, 10), at(c, 10, c.prev?.y)))}</td><td class="num">${bpHtml(bp(at(c, 10), at(c, 10, c.month?.y)))}</td><td class="num">${bpHtml(bp(at(c, 10), at(c, short(c))))}</td></tr>`)
    .join('')}</tbody></table></div>`;
}

export function mountBonds(el) {
  let data = null;
  let tried = false;
  let pick = 'US';
  el.innerHTML = `<div class="view-head"><h1>세계 채권</h1><p class="hint">각국 정부와 중앙은행이 공개한 국채 금리입니다. 하루 한 번 바뀌며, 단위는 연 %입니다. 투자 추천이 아닙니다.</p></div><div id="bd-body"></div>`;
  const body = el.querySelector('#bd-body');

  function draw() {
    const { curves, treasuries, kr } = data;
    body.innerHTML = `<article class="card"><h2>국채 수익률 곡선</h2><div id="bd-curve"></div>
        <p class="cite">미국·일본·노르웨이는 이자를 주는 채권의 만기수익률, 독일은 이자 없는 채권으로 바꾼 수익률이라 완전히 같은 기준은 아닙니다.</p>
        <p class="cite">일본 자료는 재무성 홈페이지의 国債金利情報을 가공해 만들었습니다.</p></article>
      <div class="gap">${curveTable(curves)}</div>
      <p class="cite">장단기 차이는 10년 금리에서 2년 금리를 뺀 값입니다. 노르웨이는 2년이 없어 3년을 씁니다. 1bp는 0.01%p입니다.</p>
      <article class="card gap"><div class="toolbar"><h2 class="grow">한 나라 자세히</h2><div class="seg" id="bd-pick">${curves.map((c) => `<button type="button" data-c="${h(c.id)}">${h(c.name)}</button>`).join('')}</div></div>
        <div class="grid two"><div><h3>곡선이 움직인 모습</h3><div id="bd-shift"></div></div><div><h3>최근 1년</h3><div id="bd-hist"></div></div></div><p class="cite" id="bd-src"></p></article>
      ${treasuries ? `<article class="card gap lab"><h2>미국 국채 한 종목 계산 <small>${h(treasuries.date)} 발행 잔액 기준 ${treasuries.items.length}종목</small></h2>
        <div class="fields"><label class="fld"><span>만기 연도</span><select id="bd-year"></select></label><label class="fld wide-2"><span>종목</span><select id="bd-bond"></select></label><label class="fld"><span>곡선이 통째로 움직이면(bp)</span><input id="bd-dy" type="number" step="25" value="100" /></label></div>
        <div id="bd-out" aria-live="polite"></div>
        <p class="cite">값은 거래 가격이 아니라, 오늘의 국채 곡선으로 계산한 이론 가격입니다. 실제 거래 가격은 종목마다 조금 다릅니다. 자료: U.S. Treasury Fiscal Data.</p></article>` : ''}
      ${kr ? `<article class="card gap"><h2>한국 채권 <small>${h(kr.date)} 거래대금 큰 순</small></h2><div class="table-wrap"><table class="data"><thead><tr><th>종목</th><th class="num">종가</th><th class="num">만기수익률</th><th class="num">거래대금</th></tr></thead><tbody>${kr.items.slice(0, 50).map((b) => `<tr><td class="wrap"><b>${h(b.name)}</b> <small>${h(b.market)}</small></td><td class="num">${fmtNum(b.price, 1)}</td><td class="num">${p2(b.yield)}</td><td class="num">${fmtNum(b.turnover)}</td></tr>`).join('')}</tbody></table></div><p class="cite">자료: 공공데이터포털 금융위원회 채권시세정보.</p></article>` : ''}`;
    mountChart(body.querySelector('#bd-curve'), curves.map((c) => ({ name: c.name, points: c.tenors.map((t, i) => [t, c.now[i]]) })), { unit: '%', height: 300, xLabel: tenorLabel, xTicks: [1, 5, 10, 20, 30, 40] });
    drawCountry();
    if (treasuries) setupBonds(treasuries);
  }

  function drawCountry() {
    const c = data.curves.find((x) => x.id === pick) ?? data.curves[0];
    body.querySelectorAll('#bd-pick button').forEach((b) => { b.classList.toggle('on', b.dataset.c === c.id); b.setAttribute('aria-pressed', String(b.dataset.c === c.id)); });
    const line = (name, r, dash) => r && { name, dash, points: c.tenors.map((t, i) => [t, r[i]]).filter(([, y]) => y != null) };
    mountChart(body.querySelector('#bd-shift'), [line('지금', c.now), line('한 달 전', c.month?.y), line('1년 전', c.year?.y, true)].filter(Boolean), { unit: '%', xLabel: tenorLabel, xTicks: [1, 5, 10, 20, 30, 40] });
    mountChart(body.querySelector('#bd-hist'), Object.entries(c.history).map(([t, points]) => ({ name: tenorLabel(Number(t)), points })), { unit: '%' });
    body.querySelector('#bd-src').innerHTML = `자료: ${link(c.url, c.source)}`;
  }

  function setupBonds({ items }) {
    const us = data.curves.find((c) => c.id === 'US');
    const [year, bond, dy, out] = ['#bd-year', '#bd-bond', '#bd-dy', '#bd-out'].map((s) => body.querySelector(s));
    if (!us) {
      out.innerHTML = '<p class="hint">미국 국채 곡선이 없어 계산할 수 없습니다.</p>';
      return;
    }
    const live = items.filter((b) => b.maturity > us.date);
    const years = [...new Set(live.map((b) => b.maturity.slice(0, 4)))];
    const start = String(Number(us.date.slice(0, 4)) + 10);
    year.innerHTML = years.map((y) => `<option ${y === start ? 'selected' : ''}>${y}</option>`).join('');
    const curve = zeroCurve(us);
    const moved = (d) => ({ discount: (t) => curve.discount(t) * Math.exp((-d / 1e4) * Math.max(t, 0)) });
    const calc = () => {
      const b = live.find((x) => x.id === bond.value);
      const shift = dy.valueAsNumber;
      if (!b) return;
      const o = { settle: us.date, maturity: b.maturity, couponRate: b.coupon / 100 };
      const v = priceOnCurve({ curve, ...o });
      const w = Number.isFinite(shift) ? priceOnCurve({ curve: moved(shift), ...o }) : null;
      const change = w ? (w.dirty / v.dirty - 1) * 100 : null;
      out.innerHTML = `<table class="kv"><tbody><tr><th>이론 가격 (액면 100)</th><td class="num"><b>${v.clean.toFixed(3)}</b> <small>쌓인 이자 ${v.accrued.toFixed(3)} 별도</small></td></tr>
        <tr><th>만기수익률</th><td class="num">${p2(v.ytm * 100)}</td></tr><tr><th>수정 듀레이션</th><td class="num">${v.modified.toFixed(2)}</td></tr><tr><th>금리 1bp에 바뀌는 가격(DV01)</th><td class="num">${v.dv01.toFixed(4)}</td></tr>
        ${w ? `<tr><th>곡선이 움직인 뒤 가격 변화</th><td class="num"><span class="${dir(change)}">${change > 0 ? '+' : ''}${p2(change)}</span></td></tr>` : ''}
        <tr><th>발행 잔액</th><td class="num">${b.amount ? `$${fmtNum(b.amount / 1000, 1)}B` : '–'}</td></tr></tbody></table>`;
    };
    const fill = () => {
      bond.innerHTML = live.filter((b) => b.maturity.startsWith(year.value)).map((b) => `<option value="${h(b.id)}">${b.coupon}% · ${h(b.maturity)} · ${h(b.id)}</option>`).join('');
      calc();
    };
    year.addEventListener('change', fill);
    bond.addEventListener('change', calc);
    dy.addEventListener('input', calc);
    fill();
  }

  el.addEventListener('click', (e) => {
    const b = e.target.closest('#bd-pick button');
    if (!b) return;
    pick = b.dataset.c;
    drawCountry();
  });
  return async function onShow() {
    if (tried) return;
    tried = true;
    const r = await fetch('data/bonds.json', { cache: 'no-cache' }).catch(() => null);
    data = r?.ok ? await r.json() : null;
    if (data?.curves?.length) draw();
    else body.innerHTML = '<p class="hint">국채 자료가 아직 없습니다. 다음 갱신 때 채워집니다.</p>';
  };
}
