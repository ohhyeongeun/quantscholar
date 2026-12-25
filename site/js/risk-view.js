// 위험 탭: 내 보유 종목(비중)을 넣으면 변동성·VaR·최대 낙폭·코스피 베타·종목별 위험 기여도·시나리오 충격을 한 장에 보여 줍니다.
// BlackRock 알라딘이 공개 자료에서 설명하는 "보유 종목 전체의 위험을 한 화면에서" 개념을 참고했고, 계산은 이 저장소의 quant 모듈로 합니다.
// 입력은 이 브라우저(localStorage)에만 저장되고 어디로도 보내지 않습니다.
import { escapeHtml as h, ymdLabel } from './format.js';
import { portfolioRisk } from './quant/riskdesk.js';

const KEY = 'qs.risk.holdings';
const p1 = (x) => (Number.isFinite(x) ? `${(x * 100).toFixed(1)}%` : '–');
const signed = (x) => (Number.isFinite(x) ? `${x > 0 ? '+' : ''}${(x * 100).toFixed(1)}%` : '–');

function loadHoldings() {
  try {
    const v = JSON.parse(localStorage.getItem(KEY));
    return Array.isArray(v) ? v.filter((x) => typeof x?.code === 'string').slice(0, 20) : null;
  } catch {
    return null;
  }
}

/** 결과 화면 HTML (문자열만 만들어 시험하기 쉽게 둡니다) */
export function riskHtml(r) {
  if (!r) return '<p class="hint">종목과 비중을 하나 이상 넣어 주세요.</p>';
  const rows = r.positions
    .map((p) => `<tr><td class="wrap">${h(p.name)} <small>${h(p.code)}</small></td><td class="num">${p1(p.weight)}</td><td class="num hide-sm">${p1(p.vol)}</td><td class="num hide-sm">${Number.isFinite(p.beta) ? p.beta.toFixed(2) : '–'}</td>
      <td class="num"><span class="bar"><i style="width:${Math.max(0, Math.min(100, p.riskShare * 100)).toFixed(0)}%"></i></span>${p1(p.riskShare)}</td></tr>`)
    .join('');
  const sc = r.scenarios.map((s) => `<tr><td class="wrap">${h(s.label)}</td><td class="num">${signed(s.marketMove)}</td><td class="num">${signed(s.portfolio)}</td></tr>`).join('');
  return `<div class="grid two">
    <article class="card"><h2>한 장 요약 <small>${h(ymdLabel(r.from))}~${h(ymdLabel(r.to))}, ${r.days}거래일</small></h2>
      <table class="kv"><tbody>
        <tr><th>연 변동성</th><td class="num">${p1(r.volAnnual)} <small>코스피 ${p1(r.marketVolAnnual)}</small></td></tr>
        <tr><th>하루 손실 한도(VaR 95%)</th><td class="num">${p1(r.var1d)} <small>정규분포 가정 ${p1(r.varNormal1d)}</small></td></tr>
        <tr><th>그보다 나쁜 날의 평균 손실(CVaR)</th><td class="num">${p1(r.cvar1d)}</td></tr>
        <tr><th>최대 낙폭</th><td class="num">${p1(r.maxDrawdown)} <small>${h(ymdLabel(r.drawdownFrom))}~${h(ymdLabel(r.drawdownTo))}</small></td></tr>
        <tr><th>코스피 베타</th><td class="num">${Number.isFinite(r.beta) ? r.beta.toFixed(2) : '–'}</td></tr>
        <tr><th>시장으로 설명 안 되는 위험</th><td class="num">${p1(r.idioShare)}</td></tr>
        <tr><th>1년 수익률</th><td class="num">${signed(r.returnTotal)} <small>코스피 ${signed(r.marketReturnTotal)}</small></td></tr>
      </tbody></table></article>
    <article class="card"><h2>시나리오 충격</h2>
      <table class="kv"><thead><tr><th>상황</th><th class="num">코스피</th><th class="num">내 포트폴리오</th></tr></thead><tbody>${sc}</tbody></table>
      <p class="cite">앞의 두 줄은 베타로 어림한 값이고, 마지막 줄은 그날 실제 수익률을 지금 비중에 그대로 대입한 값입니다.</p></article>
  </div>
  <article class="card"><h2>종목별 위험 기여도</h2><p class="hint">비중보다 위험 기여도가 훨씬 크면 그 종목이 포트폴리오의 흔들림을 혼자 끌고 있다는 뜻입니다.</p>
    <div class="table-wrap"><table class="data"><thead><tr><th>종목</th><th class="num">비중</th><th class="num hide-sm">연 변동성</th><th class="num hide-sm">베타</th><th class="num">위험 기여도</th></tr></thead><tbody>${rows}</tbody></table></div></article>`;
}

export function mountRisk(el) {
  let data = null;
  let holdings = [];
  el.innerHTML = `<div class="view-head"><h1>위험 한 장</h1><p class="hint">보유 종목과 비중을 넣으면 지난 1년 종가로 위험을 계산합니다. BlackRock 알라딘이 설명하는 "보유 종목 전체의 위험을 한 화면에서" 개념을 참고해 새로 만든 화면입니다. 입력은 이 브라우저에만 저장됩니다. 투자 권유가 아닙니다.</p></div>
    <article class="card"><h2>보유 종목</h2><div id="rk-rows"></div>
      <div class="toolbar"><button type="button" class="mini" id="rk-add">종목 더하기</button><button type="button" class="btn" id="rk-run">계산하기</button></div>
      <p class="cite" id="rk-cite"></p></article>
    <div id="rk-out"></div>`;
  const rowsEl = el.querySelector('#rk-rows');
  const out = el.querySelector('#rk-out');

  function options(sel) {
    return data.stocks.map((s) => `<option value="${h(s.c)}"${s.c === sel ? ' selected' : ''}>${h(s.n)} (${h(s.c)})</option>`).join('');
  }
  function drawRows() {
    rowsEl.innerHTML = holdings
      .map((x, i) => `<div class="fields" data-i="${i}"><label class="fld"><span>종목</span><select class="rk-code">${options(x.code)}</select></label>
        <label class="fld narrow"><span>비중</span><input class="rk-w" type="number" min="0" step="any" inputmode="decimal" value="${h(String(x.weight))}" /></label>
        <span class="fld narrow"><span>&nbsp;</span><button type="button" class="mini rk-del" aria-label="${i + 1}번째 종목 빼기">빼기</button></span></div>`)
      .join('');
  }
  function readRows() {
    holdings = [...rowsEl.querySelectorAll('[data-i]')].map((row) => ({ code: row.querySelector('.rk-code').value, weight: Number(row.querySelector('.rk-w').value) || 0 }));
    try {
      localStorage.setItem(KEY, JSON.stringify(holdings));
    } catch {}
  }
  function run() {
    readRows();
    try {
      out.innerHTML = riskHtml(portfolioRisk(data, holdings));
    } catch (err) {
      out.innerHTML = `<p class="hint">계산하지 못했습니다: ${h(err.message)}</p>`;
    }
  }
  rowsEl.addEventListener('click', (e) => {
    const del = e.target.closest('.rk-del');
    if (!del) return;
    readRows();
    holdings.splice(Number(del.closest('[data-i]').dataset.i), 1);
    drawRows();
  });
  el.querySelector('#rk-add').addEventListener('click', () => {
    readRows();
    const used = new Set(holdings.map((x) => x.code));
    const next = data.stocks.find((s) => !used.has(s.c));
    if (next && holdings.length < 20) holdings.push({ code: next.c, weight: 10 });
    drawRows();
  });
  el.querySelector('#rk-run').addEventListener('click', run);

  let loaded = false;
  return async function onShow() {
    if (loaded) return;
    loaded = true;
    const res = await fetch('data/risk.json', { cache: 'no-cache' }).catch(() => null);
    if (!res?.ok) {
      el.querySelector('#rk-rows').innerHTML = '<p class="hint">위험 화면 자료가 아직 없습니다. 다음 자동 갱신 뒤에 생깁니다.</p>';
      el.querySelectorAll('#rk-add, #rk-run').forEach((b) => (b.disabled = true));
      return;
    }
    const raw = await res.json();
    data = { dates: raw.dates, stocks: raw.stocks, index: raw.index, indexName: raw.indexName ?? '코스피' };
    const valid = new Set(data.stocks.map((s) => s.c));
    holdings = (loadHoldings() ?? []).filter((x) => valid.has(x.code));
    if (!holdings.length) holdings = data.stocks.slice(0, 4).map((s) => ({ code: s.c, weight: 25 }));
    el.querySelector('#rk-cite').textContent = `자료: 공공데이터포털 금융위원회 주식시세정보·지수시세정보(공공누리, 포털 안내 참고), 시가총액 상위 ${data.stocks.length}개 종목과 ${data.indexName}의 지난 1년 일별 종가. 여기 없는 종목은 아직 넣을 수 없습니다.`;
    drawRows();
    run();
  };
}
