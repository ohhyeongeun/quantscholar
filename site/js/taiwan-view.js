// 대만 주식 탭: 두 거래소 보통주 전 종목의 하루 시세와 PER·PBR·배당수익률. 자료는 data/taiwan.json(대만 정부 데이터 개방 라이선스).
import { LANG, LOCALE } from './lang.js';
import { dir, escapeHtml as h, pct } from './format.js';
import { fmtNum } from './chart.js';

const PAGE = 50;
const COLS = [
  ['p', '종가(TWD)', (r) => fmtNum(r.p, r.p < 100 ? 2 : 1)],
  ['r', '등락률', (r) => `<span class="${dir(r.r)}">${pct(r.r)}</span>`],
  ['t', '거래대금', (r) => fmtNum(r.t)],
  ['k', '시가총액', (r) => fmtNum(r.k)],
  ['pe', 'PER', (r) => (r.pe == null ? '–' : fmtNum(r.pe, 1))],
  ['pb', 'PBR', (r) => (r.pb == null ? '–' : fmtNum(r.pb, 2))],
  ['dy', '배당수익률', (r) => (r.dy == null ? '–' : `${r.dy.toFixed(2)}%`)]
];

/** 이름·업종·시장으로 거르고 정렬. 값이 없는 줄은 늘 맨 뒤 */
export function filterTaiwan(items, { q = '', market = '', industry = '', sort = 'k', desc = true } = {}) {
  const word = q.trim().toLowerCase();
  const key = COLS.some(([k]) => k === sort) ? sort : 'k';
  return items
    .filter((r) => (!market || r.m === market) && (!industry || r.i === industry) && (!word || `${r.c} ${r.n} ${r.e ?? ''}`.toLowerCase().includes(word)))
    .sort((a, b) => {
      if (a[key] == null || b[key] == null) return (a[key] == null) - (b[key] == null);
      return desc ? b[key] - a[key] : a[key] - b[key];
    });
}

export function mountTaiwan(el) {
  let data = null;
  let tried = false;
  let shown = PAGE;
  const rules = { q: '', market: '', industry: '', sort: 'k', desc: true };
  el.innerHTML = `<div class="view-head"><h1>대만 주식</h1><p class="hint">대만 두 거래소의 보통주 전 종목입니다. 하루 한 번 바뀌는 종가이고, 금액은 대만 달러(TWD)입니다. 투자 추천이 아닙니다.</p></div><div id="tw-body"></div>`;
  const body = el.querySelector('#tw-body');

  function table() {
    const rows = filterTaiwan(data.items, rules);
    const name = (r) => (LANG === 'zh' || !r.e ? `<b>${h(r.n)}</b> <small>${h(r.c)}` : `<b>${h(r.e)}</b> <small>${h(r.n)} ${h(r.c)}`);
    body.querySelector('#tw-count').textContent = `${rows.length.toLocaleString(LOCALE)}개 종목`;
    body.querySelector('#tw-table').innerHTML = `<thead><tr><th>종목</th><th class="left">업종</th>${COLS.map(([k, label]) => `<th class="num sortable" aria-sort="${rules.sort === k ? (rules.desc ? 'descending' : 'ascending') : 'none'}"><button type="button" class="th-sort" data-sort="${k}">${label}${rules.sort === k ? (rules.desc ? ' ▾' : ' ▴') : ''}</button></th>`).join('')}</tr></thead><tbody>${rows
      .slice(0, shown)
      .map((r) => `<tr><td class="wrap">${name(r)} · ${h(r.m)}</small></td><td><small>${h(r.i)}</small></td>${COLS.map(([, , f]) => `<td class="num">${f(r)}</td>`).join('')}</tr>`)
      .join('') || '<tr><td colspan="9" class="hint">조건에 맞는 종목이 없습니다.</td></tr>'}</tbody>`;
    const more = body.querySelector('#tw-more');
    more.hidden = rows.length <= shown;
    more.textContent = `더 보기 (${(rows.length - shown).toLocaleString(LOCALE)}개 남음)`;
  }

  function draw() {
    const industries = [...new Set(data.items.map((r) => r.i))].sort((a, b) => a.localeCompare(b, 'ko'));
    body.innerHTML = `<div class="strip">${data.indices.map((i) => `<div class="tick"><div class="tick-name">${h(i.name)}</div><div class="tick-price">${fmtNum(i.close, 2)}</div><div class="chg ${dir(i.changePct)}">${pct(i.changePct)}</div></div>`).join('')}</div>
      <div class="toolbar"><input id="tw-q" type="search" placeholder="이름이나 코드 (예: TSMC, 2330)" aria-label="대만 종목 찾기" autocomplete="off" />
        <select id="tw-m" aria-label="시장"><option value="">모든 시장</option><option>TWSE</option><option>TPEx</option></select>
        <select id="tw-i" aria-label="업종"><option value="">모든 업종</option>${industries.map((i) => `<option value="${h(i)}">${h(i)}</option>`).join('')}</select><strong id="tw-count" aria-live="polite"></strong></div>
      <div class="table-wrap"><table class="data" id="tw-table"></table></div><button type="button" class="more" id="tw-more" hidden>더 보기</button>
      <p class="cite">기준일 ${h(data.date)}. TWSE는 대만증권거래소, TPEx는 타이베이거래소입니다. 시가총액은 종가에 발행 주식 수를 곱한 값입니다. 자료: <a href="https://data.gov.tw/dataset/11549" target="_blank" rel="noopener noreferrer">臺灣證券交易所, 證券櫃檯買賣中心</a> (<a href="https://data.gov.tw/license" target="_blank" rel="noopener noreferrer">대만 정부 데이터 개방 라이선스</a>)</p>`;
    body.addEventListener('input', (e) => {
      const key = { 'tw-q': 'q', 'tw-m': 'market', 'tw-i': 'industry' }[e.target.id];
      if (!key) return;
      rules[key] = e.target.value;
      shown = PAGE;
      table();
    });
    body.addEventListener('click', (e) => {
      const b = e.target.closest('[data-sort],#tw-more');
      if (!b) return;
      if (b.id === 'tw-more') shown += PAGE;
      else {
        rules.desc = rules.sort === b.dataset.sort ? !rules.desc : true;
        rules.sort = b.dataset.sort;
      }
      table();
    });
    table();
  }
  return async function onShow() {
    if (tried) return;
    tried = true;
    const r = await fetch('data/taiwan.json', { cache: 'no-cache' }).catch(() => null);
    data = r?.ok ? await r.json() : null;
    if (data?.items?.length) draw();
    else body.innerHTML = '<p class="hint">대만 주식 자료가 아직 없습니다. 다음 갱신 때 채워집니다.</p>';
  };
}
