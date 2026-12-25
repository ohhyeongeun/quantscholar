// 시장 보고서 탭: 날짜를 골라 그날의 지수·업종·종목·금리·환율·뉴스 제목을 한 장으로 봅니다.
import { bigKr, dir, escapeHtml as h, pct, price, ymdLabel } from './format.js';
import { fmtNum } from './chart.js';
import { pastReport, reportLines, trend } from './report.js';

const chg = (r) => `<span class="chg ${dir(r)}">${pct(r)}</span>`;
const card = (title, body) => (body ? `<article class="card"><h2>${title}</h2>${body}</article>` : '');
const table = (rows, head = '') => (rows.length ? `<table class="kv">${head ? `<thead><tr>${head}</tr></thead>` : ''}<tbody>${rows.join('')}</tbody></table>` : '');
const stockRows = (xs, last) => table((xs ?? []).map((s) => `<tr><th>${h(s.n)} <small>${h(s.c)}</small></th><td class="num">${price(s.p)}</td><td class="num">${chg(s.r)}</td>${last ? `<td class="num">${bigKr(s.t)}</td>` : ''}</tr>`));

export function reportHtml(rep, tr) {
  const news = (rep.news ?? []).filter((n) => /^https:\/\//.test(n.u));
  const lines = reportLines(rep, tr);
  return `<article class="card"><h2>${h(ymdLabel(rep.date))} <small>종가 기준</small></h2>
      <p class="headline">${h(rep.headline)}</p>
      <ul class="bullets">${lines.map((x) => `<li>${h(x)}</li>`).join('')}</ul>
      ${rep.past ? '<p class="hint">이날은 저장된 보고서가 없어, 지금 시가총액이 큰 종목들의 지난 종가로 계산했습니다. 그때의 큰 종목과는 다를 수 있습니다.</p>' : ''}
      <p class="fine">숫자로 자동 작성한 요약입니다. 투자 권유가 아니며, 투자 판단은 본인의 몫입니다.</p></article>
    ${rep.sectors?.length ? `<article class="card gap"><h2>업종</h2><ul class="rp-sectors">${rep.sectors.map((x) => `<li><span>${h(x.n)}</span>${chg(x.r)}</li>`).join('')}</ul></article>` : ''}
    <div class="grid two gap">
      ${card('지수', table(rep.indices.map((i) => `<tr><th>${h(i.n)}</th><td class="num">${fmtNum(i.p, 2)}</td><td class="num">${chg(i.r)}</td></tr>`)))}
      ${card('테마', table((rep.themes ?? []).map((t) => `<tr><th>${h(t.n)}</th><td class="num">${chg(t.r)}</td></tr>`)))}
      ${card('많이 오른 큰 종목', stockRows(rep.up))}
      ${card('많이 내린 큰 종목', stockRows(rep.down))}
      ${card('거래대금이 큰 종목', stockRows(rep.active, true))}
      ${card('국고채 금리', table((rep.bonds ?? []).map((b) => `<tr><th>${b.m}년 <small>${h(b.n)}</small></th><td class="num">${fmtNum(b.y, 3)}%</td><td class="num">${b.d == null ? '' : `<span class="chg ${dir(b.d)}">${b.d > 0 ? '+' : ''}${b.d.toFixed(3)}</span>`}</td></tr>`)))}
      ${card('환율 (원)', table((rep.fx ?? []).map((x) => `<tr><th>${h(x.n)} <small>${x.u === 1 ? '' : `${x.u} `}${h(x.c)}</small></th><td class="num">${fmtNum(x.p, 2)}</td><td class="num">${chg(x.r)}</td></tr>`)))}
    </div>
    ${news.length ? `<article class="card gap"><h2>그날 나온 뉴스 제목</h2>
      <p class="hint">그날 나온 기사일 뿐, 시장이 움직인 까닭이라는 뜻은 아닙니다.</p>
      <ul class="news compact">${news.map((n) => `<li><a href="${h(n.u)}" target="_blank" rel="noopener noreferrer">${h(n.t)}</a><span class="meta">${h(n.s)}${n.o > 1 ? ` · ${n.o}개 매체 보도` : ''}</span></li>`).join('')}</ul></article>` : ''}
    <p class="cite">출처: 공공데이터포털 금융위원회 주식·지수·채권 시세정보${rep.fx?.length ? ' · European Central Bank (원화 값은 계산)' : ''}${news.length ? ' · 각 언론사 RSS (제목·링크만)' : ''}</p>`;
}

export function mountReport(el) {
  el.innerHTML = `<div class="view-head"><h1>시장 보고서</h1><p class="hint">날짜를 고르면 그날 시장을 한 장으로 봅니다. 시세는 다음 영업일에 나오므로 보고서도 하루 늦게 생깁니다.</p></div>
    <div class="toolbar rp-bar">
      <button type="button" class="mini" id="rp-prev">‹ 전날</button>
      <label class="fld"><span>날짜</span><select id="rp-date"></select></label>
      <button type="button" class="mini" id="rp-next">다음 날 ›</button>
      <span class="hint">● 저장된 보고서</span>
    </div>
    <div id="rp-out" aria-live="polite"></div>`;
  const sel = el.querySelector('#rp-date');
  const out = el.querySelector('#rp-out');
  const prev = el.querySelector('#rp-prev');
  const next = el.querySelector('#rp-next');
  const get = (name) => fetch(`data/${name}.json`, { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  let risk = null;
  let saved = new Set();
  let turn = 0;

  async function draw() {
    const date = sel.value;
    const mine = ++turn;
    prev.disabled = sel.selectedIndex >= sel.options.length - 1;
    next.disabled = sel.selectedIndex <= 0;
    const rep = (saved.has(date) ? await get(`reports/${date}`) : null) ?? pastReport(risk, date);
    if (mine !== turn) return; // 그사이 다른 날짜를 골랐음
    out.innerHTML = rep ? reportHtml(rep, trend(risk, date)) : '<p class="hint">이날 자료를 읽지 못했습니다.</p>';
  }
  const step = (n) => {
    sel.selectedIndex += n;
    draw();
  };
  sel.addEventListener('change', draw);
  prev.addEventListener('click', () => step(1));
  next.addEventListener('click', () => step(-1));

  let loaded = false;
  return async function onShow() {
    if (loaded) return;
    loaded = true;
    const [index, r] = await Promise.all([get('reports/index'), get('risk')]);
    risk = r;
    const days = new Map();
    for (const d of (risk?.dates ?? []).slice(1)) days.set(d, pastReport(risk, d)?.indices[0].r ?? null);
    for (const d of index?.days ?? []) if (/^\d{8}$/.test(d.date)) days.set(d.date, d.r);
    saved = new Set((index?.days ?? []).map((d) => d.date));
    if (!days.size) {
      el.querySelector('.toolbar').hidden = true;
      out.innerHTML = '<p class="hint">아직 보고서가 없습니다. 다음 자동 갱신 뒤에 생깁니다.</p>';
      return;
    }
    sel.innerHTML = [...days].sort((a, b) => b[0].localeCompare(a[0]))
      .map(([d, r]) => `<option value="${d}">${saved.has(d) ? '● ' : ''}${ymdLabel(d)} (${pct(r)})</option>`).join('');
    await draw();
  };
}
