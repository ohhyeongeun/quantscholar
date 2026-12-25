import { renderLab } from './lab.js';
import { renderVerify } from './verify.js';
import { renderInquiry } from './inquiry-view.js';
import { mountFred } from './fred-view.js';
import { mountKrx } from './krx-view.js';
import { koName, mountWorld } from './world-view.js';
import { LANG, LANGS, LOCALE, setLang } from './lang.js';
import { startI18n, t } from './i18n-dom.js';
import { mountSources } from './sources-view.js';
import { mountRisk } from './risk-view.js';
import { mountReport } from './report-view.js';
import { mountBonds } from './bonds-view.js';
import { mountTaiwan } from './taiwan-view.js';
import { mountDeriv } from './deriv-view.js';
import { mountScreener } from './screener-view.js';
import { mountCompany } from './company-view.js';
import { mountPapers } from './papers-view.js';
import { mountSim } from './sim-view.js';
import { mountDev } from './dev-view.js';
import { mountHomeLayout } from './home-layout.js';
import { setupPrefs } from './prefs.js';
import { NAMES } from './i18n/names.js';
import { mountPalette } from './palette.js';
import { corroborationLabel } from './intel/corroboration.js';
import { ago, bigKr, bigUs, dir, escapeHtml as h, gaugePoint, intensity, pct, price, searchStocks, sparkPath, ymdLabel } from './format.js';

const state = { market: null, news: null, stocks: [], calendar: [], rankMarket: 'kr', rankKind: 'volume' };
const WATCH_KEY = 'quantscholar-watchlist';
const $ = (sel) => document.querySelector(sel);

const onShow = {};
const KIND_LABELS = { volume: '거래량', turnover: '거래대금', gainers: '상승률', losers: '하락률', marketCap: '시가총액' };

function watchlist() {
  try {
    return JSON.parse(localStorage.getItem(WATCH_KEY)) ?? [];
  } catch {
    return [];
  }
}
function toggleWatch(code) {
  const list = watchlist();
  const i = list.indexOf(code);
  if (i >= 0) list.splice(i, 1);
  else list.push(code);
  localStorage.setItem(WATCH_KEY, JSON.stringify(list));
  renderWatch();
  renderRank();
}
const star = (code) =>
  `<button class="star" data-watch="${h(code)}" aria-label="관심 종목 ${watchlist().includes(code) ? '빼기' : '담기'}">${watchlist().includes(code) ? '★' : '☆'}</button>`;

const safeHref = (url) => (/^https?:\/\//.test(url ?? '') ? h(url) : '#');

async function load(name) {
  const res = await fetch(`data/${name}.json`, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`${name}.json을 읽지 못했습니다`);
  return res.json();
}

function spark(values, d) {
  const path = sparkPath(values, 100, 30);
  return path ? `<svg class="spark ${d}" viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden="true"><path d="${path}" /></svg>` : '';
}

function renderStrip() {
  const { kr, us } = state.market;
  const items = [
    ...kr.indices.map((i) => ({ ...i, market: 'KR', label: i.name, sub: '' })),
    ...us.strip.map((s) => ({
      ...s,
      market: s.currency === 'KRW' ? 'KR' : 'US',
      label: s.slot || s.code,
      sub: s.name
    }))
  ];
  $('#strip').innerHTML = items
    .map((i) => {
      const d = dir(i.changePct);
      return `<div class="tick">
        <div class="tick-name" title="${h(i.sub ? `${i.label} · ${i.sub}` : i.label)}">${h(i.label)}</div>
        ${i.sub ? `<div class="tick-sub">${h(i.sub)}</div>` : ''}
        <div class="tick-price">${price(i.close, i.market)}</div>
        <div class="chg ${d}">${pct(i.changePct)}</div>
        ${spark(i.spark, d)}
      </div>`;
    })
    .join('');
}

function renderBrief() {
  const b = state.market.kr.briefing;
  $('#brief').innerHTML = `<h2>오늘의 요약 <small>${ymdLabel(state.market.asOf.kr)} 종가 기준</small></h2>
    <p class="headline">${h(b.headline)}</p>
    <ul class="bullets">${b.bullets.map((x) => `<li>${h(x)}</li>`).join('')}</ul>
    <p class="fine">${h(b.disclaimer)}</p>
    <button class="more" data-goto="report">날짜별 보고서 보기 ›</button>`;
}

function renderSentiment() {
  const s = state.market.kr.sentiment;
  const el = $('#sentiment');
  if (!s) {
    el.innerHTML = '<h2>시장 심리</h2><p class="hint">계산할 데이터가 아직 없습니다.</p>';
    return;
  }
  const p = gaugePoint(s.score);
  el.innerHTML = `<h2>시장 심리</h2>
    <svg class="gauge" viewBox="0 0 200 115" role="img" aria-label="시장 심리 ${s.score}점, ${h(s.label)}">
      <path class="g-bg" d="M20,100 A80,80 0 0 1 180,100" />
      <path class="g-fg" d="M20,100 A80,80 0 0 1 ${p.x},${p.y}" />
      <circle class="g-dot" cx="${p.x}" cy="${p.y}" r="7" />
      <text x="100" y="88" class="g-num">${s.score}</text>
      <text x="100" y="108" class="g-label">${h(s.label)}</text>
    </svg>
    <div class="gauge-ends"><span>0 겁먹음</span><span>들뜸 100</span></div>
    <ul class="parts">${s.parts.map((x) => `<li><span>${h(x.label)}</span><b>${x.score}</b></li>`).join('')}</ul>
    <p class="fine">공식은 저장소 README에 공개돼 있습니다.</p>`;
}

function renderBreadth() {
  const b = state.market.kr.breadth;
  const cells = b.cells
    .map((c) => {
      const a = intensity(c.changePct).toFixed(2);
      return `<span class="cell ${c.dir}" style="--a:${a}" title="${h(c.name)} ${pct(c.changePct)}"></span>`;
    })
    .join('');
  $('#breadth').innerHTML = `<h2>큰 종목 ${b.total}개의 오늘</h2>
    <p class="counts"><span class="up">오름 ${b.up}</span> · <span class="down">내림 ${b.down}</span> · <span class="flat">그대로 ${b.flat}</span></p>
    <div class="waffle" role="img" aria-label="시가총액 상위 ${b.total}개 중 ${b.up}개 오름, ${b.down}개 내림">${cells}</div>
    <p class="fine">칸 하나가 종목 하나, 색이 진할수록 많이 움직였습니다. 칸에 마우스를 올리면 이름이 보입니다.</p>`;
}

function themeRow(t) {
  const d = dir(t.avgChangePct);
  return `<li class="theme ${d}" style="--a:${intensity(t.avgChangePct, 3).toFixed(2)}">
    <span>${h(t.name)}</span><b>${pct(t.avgChangePct)}</b>
    <small>${h(t.leader.name)} ${pct(t.leader.changePct)}</small></li>`;
}

function renderThemes() {
  const t = state.market.kr.themes;
  $('#themes').innerHTML = `<h2>테마</h2>
    <div class="two"><div><h3>많이 오른</h3><ul class="themes">${t.up.map(themeRow).join('') || '<li class="hint">없음</li>'}</ul></div>
    <div><h3>많이 내린</h3><ul class="themes">${t.down.map(themeRow).join('') || '<li class="hint">없음</li>'}</ul></div></div>
    <p class="fine">바구니에 든 종목의 평균 등락률. 바구니는 config/themes.json에서 고칩니다.</p>`;
}

function renderHeatmap() {
  const cells = state.market.kr.heatmap
    .map(
      (s) => `<div class="hm ${dir(s.changePct)}" style="--a:${intensity(s.changePct).toFixed(2)}">
        <span>${h(s.name)}</span><b>${pct(s.changePct)}</b></div>`
    )
    .join('');
  $('#heatmap').innerHTML = `<h2>시가총액 상위</h2><div class="heat">${cells}</div>`;
}

// 예전 자료에는 기사 언어가 없어 국내·해외로 짐작합니다.
const newsLang = (n) => n.lang ?? (n.region === '해외' ? 'en' : 'ko');

function newsItem(n) {
  const c = n.outlets ? corroborationLabel(n.outlets) : null;
  const badge = c ? ` · <span class="cor ${c.level}" title="같은 소식을 전한 독립 매체 수. 여러 곳이 같은 통신사 기사를 받아 썼을 수도 있습니다.">${h(c.text)}</span>` : '';
  return `<li><a href="${safeHref(n.url)}" target="_blank" rel="noopener noreferrer">${h(n.title)}</a>
    <span class="meta">${h(n.source)} · ${ago(n.publishedAt)}${badge}</span></li>`;
}
function renderStories() {
  const stories = state.market.stories ?? [];
  $('#stories').innerHTML = stories.length
    ? `<h2>여러 매체가 함께 전한 소식 <small>교차 보도 확인</small></h2><ul class="news compact">${stories
        .slice(0, 6)
        .map((s) => `<li>${h(s.headline)}<span class="meta">${s.outlets.map(h).join(' · ')}</span></li>`)
        .join('')}</ul><p class="fine">여러 곳 보도가 곧 사실 확인은 아닙니다. 같은 통신사 기사를 받아 쓴 경우도 있습니다. 검증실에서 출처별로 따져 볼 수 있습니다.</p>`
    : '';
  $('#stories').hidden = !stories.length;
}

function renderLatest() {
  // 고른 언어, 영어, 나머지 순서로 채웁니다.
  const rank = (n) => (newsLang(n) === LANG ? 0 : newsLang(n) === 'en' ? 1 : 2);
  const items = [...state.news.items].sort((a, b) => rank(a) - rank(b));
  $('#latest').innerHTML = `<h2>최신 뉴스</h2><ul class="news compact">${items.slice(0, 6).map(newsItem).join('')}</ul>
    <button class="more" data-goto="news">뉴스 전체 보기 ›</button>`;
}

function upcomingEvents(limit) {
  const today = new Date().toISOString().slice(0, 10);
  return state.calendar.filter((e) => e.date >= today).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time)).slice(0, limit);
}

const stars = (n) => '★'.repeat(n) + '☆'.repeat(3 - n);

function eventRow(e) {
  return `<li class="${e.date < new Date().toISOString().slice(0, 10) ? 'past' : ''}">
    <span class="when">${h(e.date.slice(5).replace('-', '/'))} ${h(e.time ?? '')}</span>
    <span class="what">${h(e.title)} ${e.example ? '<em class="tag">예시</em>' : ''}</span>
    <span class="imp" aria-label="중요도 ${e.importance}">${stars(e.importance ?? 1)}</span></li>`;
}

function renderUpcoming() {
  const list = upcomingEvents(5);
  $('#upcoming').innerHTML = `<h2>다가오는 일정</h2><ul class="events">${list.map(eventRow).join('') || '<li class="hint">등록된 일정이 없습니다.</li>'}</ul>
    <button class="more" data-goto="calendar">일정 전체 보기 ›</button>`;
}

function rankColumns(market) {
  return market === 'kr'
    ? ['종목', '현재가', '등락률', '거래량', '거래대금', '시가총액']
    : ['종목', '현재가', '등락률', '거래량', '거래대금'];
}

function stockRow(s, market, i) {
  const krw = market === 'kr' || s.currency === 'KRW';
  const big = krw ? bigKr : bigUs;
  return `<tr><td>${star(s.code)}</td><td class="num">${i + 1}</td>
    <td><b>${h(s.name)}</b> <small>${h(s.code)}</small></td>
    <td class="num">${price(s.close, krw ? 'KR' : 'US')}</td>
    <td class="num chg ${dir(s.changePct)}">${pct(s.changePct)}</td>
    <td class="num">${big(s.volume)}</td><td class="num">${big(s.turnover)}</td>
    ${market === 'kr' ? `<td class="num">${bigKr(s.marketCap)}</td>` : ''}</tr>`;
}

function renderRank() {
  if (!state.market) return;
  const m = state.rankMarket;
  const rankings = state.market[m].rankings;
  if (!rankings[state.rankKind]) state.rankKind = 'volume';
  $('#rank-kind').innerHTML = Object.keys(rankings)
    .map((k) => `<button data-kind="${k}" class="${k === state.rankKind ? 'on' : ''}">${KIND_LABELS[k]}</button>`)
    .join('');
  document.querySelectorAll('#rank-market button').forEach((b) => b.classList.toggle('on', b.dataset.market === m));
  const rows = rankings[state.rankKind];
  const note = m === 'us' && state.market.us.currency === 'KRW'
    ? '<caption class="hint">미국 칸은 미국 지수를 따르는 국내 상장 ETF의 원화 가격입니다. 환율이 섞여 미국 지수와 똑같이 움직이지는 않습니다.</caption>'
    : '';
  $('#rank-table').innerHTML = `${note}<thead><tr><th></th><th>#</th>${rankColumns(m).map((c) => `<th>${c}</th>`).join('')}</tr></thead>
    <tbody>${rows.map((s, i) => stockRow(s, m, i)).join('') || `<tr><td colspan="8" class="hint">데이터가 없습니다.</td></tr>`}</tbody>`;
}

function renderNews() {
  const q = $('#news-q').value.trim().toLowerCase();
  const src = $('#news-source').value;
  const theme = $('#news-theme').value;
  const lang = $('#news-lang').value;
  const multi = $('#news-multi').checked;
  const items = state.news.items.filter(
    (n) =>
      (!q || n.title.toLowerCase().includes(q)) &&
      (!src || n.sourceId === src) &&
      (!lang || newsLang(n) === lang) &&
      (!theme || (n.themes ?? []).includes(theme)) &&
      (!multi || (n.outlets ?? 1) > 1)
  );
  $('#news-list').innerHTML = items.map(newsItem).join('') || '<li class="hint">맞는 뉴스가 없습니다.</li>';
}

function setupNewsFilters() {
  const sources = [...new Map(state.news.items.map((n) => [n.sourceId, n.source])).entries()];
  $('#news-source').innerHTML = `<option value="">모든 출처</option>${sources.map(([id, name]) => `<option value="${h(id)}">${h(name)}</option>`).join('')}`;
  // 화면 언어로 된 기사부터 보여 주고, 하나도 없으면 영어 기사를 보여 줍니다.
  if (LANG !== 'ko') $('#news-lang').value = [LANG, 'en'].find((l) => state.news.items.some((n) => newsLang(n) === l)) ?? '';
  $('#news-theme').innerHTML = `<option value="">모든 테마</option>${state.market.kr.themes.all
    .map((t) => `<option value="${h(t.id)}">${h(t.name)}</option>`)
    .join('')}`;
}

function renderCalendar() {
  const groups = new Map();
  for (const e of [...state.calendar].sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))) {
    if (!groups.has(e.date)) groups.set(e.date, []);
    groups.get(e.date).push(e);
  }
  $('#calendar').innerHTML =
    [...groups.entries()].map(([d, list]) => `<h3>${h(ymdLabel(d))}</h3><ul class="events">${list.map(eventRow).join('')}</ul>`).join('') ||
    '<p class="hint">config/calendar.json에 일정을 넣으세요.</p>';
}

function renderWatch() {
  const codes = watchlist();
  const byCode = new Map(state.stocks.map((s) => [s.c, s]));
  const rows = codes
    .map((c) => byCode.get(c))
    .filter(Boolean)
    .map((s, i) => {
      const market = s.m === 'US' ? 'us' : 'kr';
      return stockRow({ code: s.c, name: s.n, close: s.p, changePct: s.r, volume: s.v, turnover: s.t, marketCap: s.k, currency: s.cur }, market, i);
    });
  $('#watch-table').innerHTML = `<thead><tr><th></th><th>#</th>${rankColumns('kr').map((c) => `<th>${c}</th>`).join('')}</tr></thead>
    <tbody>${rows.join('') || '<tr><td colspan="8" class="hint">아직 담은 종목이 없습니다.</td></tr>'}</tbody>`;
}

function unitValue(v, unit) {
  if (v == null || !Number.isFinite(v)) return '—';
  if (unit === '$') return `$${v.toFixed(2)}`;
  if (unit === '원') return `${v.toLocaleString(LOCALE, { maximumFractionDigits: 2 })}원`;
  return `${v.toFixed(2)}${unit}`;
}

function renderMacro() {
  const rows = state.market.us.macro;
  const el = $('#macro');
  if (!rows?.length) return;
  el.hidden = false;
  el.innerHTML = `<h2>미국 경제 지표</h2>
    <table class="mini"><tbody>${rows
      .map((r) => {
        const d = dir(r.change);
        const chg = r.change == null ? '' : `${r.change > 0 ? '+' : ''}${r.change.toFixed(2)}`;
        return `<tr><td><a href="${safeHref(r.url)}" target="_blank" rel="noopener noreferrer">${h(r.label)}</a><br><small class="hint">${h(ymdLabel(r.date))} · ${h(r.source)}</small></td>
          <td class="num">${unitValue(r.value, r.unit)}</td><td class="num chg ${d}">${h(chg)}</td></tr>`;
      })
      .join('')}</tbody></table>
    <p class="hint">출처: 각 기관, FRED® 경유. 변동은 직전 발표와의 차이입니다.</p>`;
}

function renderPersonal(p) {
  if (!p?.groups) return;
  const el = $('#personal');
  el.hidden = false;
  el.innerHTML = `<h2>개인용 시세 <small class="hint">내 컴퓨터에서만 보임</small></h2>
    <p class="hint">이 값들은 이 컴퓨터의 personal/ 폴더에만 있고, 저장소와 공개 사이트에는 올라가지 않습니다. 각 서비스의 이용 약관은 직접 확인하세요. ${h(ago(p.generatedAt))} 갱신.</p>
    ${p.groups
      .map(
        (g) => `<h3>${h(g.source)}${g.terms ? ` <a class="hint" href="${safeHref(g.terms)}" target="_blank" rel="noopener noreferrer">약관</a>` : ''}</h3>
      ${g.error ? `<p class="error">${h(g.error)}</p>` : ''}
      <table class="mini"><tbody>${g.quotes
        .map((q) => {
          const d = dir(q.changePct);
          const val = q.currency === 'USD' ? price(q.price, 'US') : price(q.price, 'KR');
          return `<tr><td><b>${h(q.name)}</b> <small>${h(q.symbol)}</small></td><td class="num">${val}</td><td class="num chg ${d}">${pct(q.changePct)}</td></tr>`;
        })
        .join('')}</tbody></table>`
      )
      .join('')}`;
}

function renderBanner() {
  const { demo } = state.market;
  const parts = [demo.kr && '한국 시세', demo.us && '미국 시세', demo.news && '뉴스'].filter(Boolean);
  const el = $('#demo-banner');
  if (parts.length) {
    el.hidden = false;
    el.textContent = `${parts.join(', ')}는 실제 시세가 아닌 예시 데이터입니다. 인증키를 넣고 다시 만들면 실제 데이터로 바뀝니다.`;
  }
}

function renderMeta() {
  const m = state.market;
  $('#asof').textContent = `한국 ${ymdLabel(m.asOf.kr)} · 미국 ${ymdLabel(m.asOf.us)} 기준 · ${ago(m.generatedAt)} 갱신`;
  $('#sources').innerHTML =
    '데이터: ' +
    [...new Map(m.sources.map((x) => [x.url || x.name, x])).values()]
      .map((s) => (s.url ? `<a href="${safeHref(s.url)}" target="_blank" rel="noopener noreferrer">${h(s.name)}</a>` : h(s.name)) + (s.demo ? ' (지금은 예시)' : ''))
      .join(' · ');
  $('#notices').innerHTML = (m.notices ?? [])
    .map((n) => `<span>${h(n.text)}</span> ${t('이 사이트를 쓰면 {0}에 동의하는 것으로 봅니다.', `<a href="${safeHref(n.url)}" target="_blank" rel="noopener noreferrer">${h(n.terms)}</a>`)}`)
    .concat(m.notices?.length ? ['이 사이트는 방문자 개인정보를 모으지 않습니다. 관심 종목은 내 브라우저에만 저장됩니다.'] : [])
    .join(' ');
}

// 고른 메뉴가 보이게 메뉴 상자만 움직입니다. scrollIntoView는 화면 전체까지 밀어서 쓰지 않습니다.
function revealTab(b) {
  const box = b.closest('.tabs');
  const r = b.getBoundingClientRect();
  const o = box.getBoundingClientRect();
  if (r.top < o.top) box.scrollTop -= o.top - r.top;
  else if (r.bottom > o.bottom) box.scrollTop += r.bottom - o.bottom;
  if (r.left < o.left) box.scrollLeft -= o.left - r.left;
  else if (r.right > o.right) box.scrollLeft += r.right - o.right;
}

function show(view, target) {
  const before = document.querySelector('.view:not([hidden])')?.id;
  document.querySelectorAll('.view').forEach((v) => (v.hidden = v.id !== `view-${view}`));
  document.querySelectorAll('.tabs button').forEach((b) => {
    const on = b.dataset.view === view;
    b.setAttribute('aria-selected', String(on));
    b.tabIndex = on ? 0 : -1;
    if (on && b.offsetParent) revealTab(b);
  });
  history.replaceState(null, '', `#${view}`);
  // 머리줄이 붙어 있는 넓은 화면은 맨 위로, 좁은 화면은 메뉴 줄이 위에 오게 옮깁니다.
  const top = document.querySelector('.top');
  const y = getComputedStyle(top).position === 'sticky' ? 0 : top.offsetHeight;
  if (before && before !== `view-${view}` && window.scrollY > y) window.scrollTo({ top: y });
  onShow[view]?.(target);
}

// 탭: 좌우 화살표·Home·End로 옮기기, 가로로 넘칠 때 양 끝을 흐리게 해 더 있다는 걸 보여 주기
function setupTabs() {
  const bar = document.querySelector('.tabs');
  const tabs = [...bar.querySelectorAll('button[role="tab"]')];
  for (const b of tabs) {
    b.id = `tab-${b.dataset.view}`;
    b.setAttribute('aria-controls', `view-${b.dataset.view}`);
    b.tabIndex = b.getAttribute('aria-selected') === 'true' ? 0 : -1;
    const panel = document.getElementById(`view-${b.dataset.view}`);
    panel?.setAttribute('role', 'tabpanel');
    panel?.setAttribute('aria-labelledby', b.id);
  }
  bar.addEventListener('keydown', (e) => {
    const i = tabs.indexOf(document.activeElement);
    if (i < 0) return;
    const next = { ArrowRight: i + 1, ArrowDown: i + 1, ArrowLeft: i - 1, ArrowUp: i - 1, Home: 0, End: tabs.length - 1 }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    const t = tabs[(next + tabs.length) % tabs.length];
    t.focus();
    show(t.dataset.view);
  });
  const fade = () => {
    bar.classList.toggle('fade-l', bar.scrollLeft > 4);
    bar.classList.toggle('fade-r', bar.scrollLeft + bar.clientWidth < bar.scrollWidth - 4);
  };
  bar.addEventListener('scroll', fade, { passive: true });
  window.addEventListener('resize', fade);
  fade();
}

function openStock(code) {
  const s = (state.stocks ?? []).find((x) => x.c === code);
  $('#results').hidden = true;
  if (s?.m === 'US') {
    state.rankMarket = 'us';
    renderRank();
    show('rank');
  } else show('krx', code);
}

function setupSearch() {
  const input = $('#q');
  const results = $('#results');
  input.addEventListener('input', () => {
    const found = searchStocks(state.stocks, input.value, 8);
    results.hidden = found.length === 0;
    results.innerHTML = found
      .map(
        (s, i) => `<li role="option" id="res-${i}" aria-selected="false"><button type="button" class="res-open" data-open="${h(s.c)}"><b>${h(s.n)}</b> <small>${h(s.c)}</small></button>
        <span class="chg ${dir(s.r)}">${pct(s.r)}</span>${star(s.c)}</li>`
      )
      .join('');
  });
  let active = -1;
  const mark = () => results.querySelectorAll('li').forEach((li, i) => {
    li.setAttribute('aria-selected', String(i === active));
    li.classList.toggle('active', i === active);
  });
  const markInput = () => (active >= 0 ? input.setAttribute('aria-activedescendant', `res-${active}`) : input.removeAttribute('aria-activedescendant'));
  input.addEventListener('input', () => { active = -1; });
  input.addEventListener('keydown', (e) => {
    const items = results.querySelectorAll('li');
    if (results.hidden || !items.length) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      active = (active + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
      mark();
      markInput();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const code = items[Math.max(active, 0)].querySelector('[data-open]')?.dataset.open;
      if (code) openStock(code);
    } else if (e.key === 'Escape') results.hidden = true;
  });
  results.addEventListener('click', (e) => {
    const o = e.target.closest('[data-open]');
    if (o) openStock(o.dataset.open);
  });
  document.addEventListener('click', (e) => {
    if (!e.target.closest('.search')) results.hidden = true;
  });
}

document.addEventListener('click', (e) => {
  const t = e.target.closest('[data-watch],[data-view],[data-goto],[data-market],[data-kind]');
  if (!t) return;
  if (t.dataset.watch) {
    toggleWatch(t.dataset.watch);
    t.textContent = watchlist().includes(t.dataset.watch) ? '★' : '☆';
  } else if (t.dataset.view) show(t.dataset.view);
  else if (t.dataset.goto) show(t.dataset.goto);
  else if (t.dataset.market) {
    state.rankMarket = t.dataset.market;
    renderRank();
  } else if (t.dataset.kind) {
    state.rankKind = t.dataset.kind;
    renderRank();
  }
});

function setupLang() {
  const sel = document.getElementById('lang');
  if (!sel) return;
  sel.innerHTML = LANGS.map(([code, name]) => `<option value="${code}" ${code === LANG ? 'selected' : ''}>${name}</option>`).join('');
  sel.addEventListener('change', () => setLang(sel.value));
}

async function main() {
  setupLang();
  setupPrefs(document.getElementById('prefs'));
  await startI18n().catch(() => {});
  setupTabs();
  renderLab(document.getElementById('view-lab'));
  renderVerify(document.getElementById('view-verify'));
  renderInquiry(document.getElementById('view-inquiry'));
  onShow.fred = mountFred(document.getElementById('view-fred'));
  onShow.krx = mountKrx(document.getElementById('view-krx'), () => state.stocks);
  onShow.world = mountWorld(document.getElementById('view-world'));
  // 주소의 #만 바뀌어도(주소창 고치기, 화면 사이 링크) 그 화면으로 옮깁니다.
  window.addEventListener('hashchange', () => {
    const v = location.hash.slice(1);
    if (/^\w+$/.test(v) && document.getElementById(`view-${v}`)) show(v);
  });
  onShow.bonds = mountBonds(document.getElementById('view-bonds'));
  onShow.taiwan = mountTaiwan(document.getElementById('view-taiwan'));
  onShow.deriv = mountDeriv(document.getElementById('view-deriv'));
  onShow.sources = mountSources(document.getElementById('view-sources'));
  onShow.report = mountReport(document.getElementById('view-report'));
  onShow.risk = mountRisk(document.getElementById('view-risk'));
  onShow.screener = mountScreener(document.getElementById('view-screener'), () => state.stocks, star);
  onShow.company = mountCompany(document.getElementById('view-company'));
  onShow.papers = mountPapers(document.getElementById('view-papers'));
  onShow.sim = mountSim(document.getElementById('view-sim'), () => state.stocks, () => state.market?.asOf.kr ?? '');
  onShow.dev = mountDev(document.getElementById('view-dev'));
  const palette = mountPalette({
    getStocks: () => state.stocks ?? [],
    show,
    koName,
    openStock: (code) => {
      const s = (state.stocks ?? []).find((x) => x.c === code);
      const input = $('#q');
      input.value = s?.n ?? code;
      input.dispatchEvent(new Event('input'));
      input.focus();
    }
  });
  document.getElementById('open-palette')?.addEventListener('click', palette.open);
  try {
    [state.market, state.news, state.stocks, state.calendar] = await Promise.all([load('market'), load('news'), load('stocks'), load('calendar')]);
  } catch (err) {
    document.getElementById('view-home').innerHTML = `<p class="error">${h(err.message)} 먼저 <code>npm run build:demo</code>로 데이터를 만드세요. 연구실 탭은 데이터 없이도 쓸 수 있습니다.</p>`;
    const initial = location.hash.slice(1);
    if (document.getElementById(`view-${initial}`)) show(initial);
    return;
  }
  for (const s of state.stocks) if (NAMES[s.n]) s.e = NAMES[s.n][0];
  renderBanner();
  renderMeta();
  renderStrip();
  renderBrief();
  renderSentiment();
  renderBreadth();
  renderThemes();
  renderHeatmap();
  renderLatest();
  renderStories();
  renderUpcoming();
  renderMacro();
  mountHomeLayout({ grid: $('#home-grid'), button: $('#layout-edit'), panel: $('#layout-panel') });
  fetch('data/personal.json', { cache: 'no-cache' })
    .then((r) => (r.ok ? r.json() : null))
    .then(renderPersonal)
    .catch(() => {});
  renderRank();
  setupNewsFilters();
  renderNews();
  renderCalendar();
  renderWatch();
  setupSearch();
  ['#news-q', '#news-source', '#news-lang', '#news-theme', '#news-multi'].forEach((s) => $(s).addEventListener('input', renderNews));
  const initial = location.hash.slice(1);
  if (document.getElementById(`view-${initial}`)) show(initial);
}

main();
