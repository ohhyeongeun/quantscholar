// 종목 고르기 탭: 한국거래소 전 종목을 등락률·거래대금·시가총액·회전율 조건으로 거릅니다. 규칙은 screen.js.
import { LOCALE } from './lang.js';
import { bigKr, dir, escapeHtml as h, pct } from './format.js';
import { fmtNum } from './chart.js';
import { FIELDS, MARKETS, PRESETS, screen, toCsv } from './screen.js';

const KEY = 'qs.screener';
const PAGE = 50;
const EOK = 1e8;
// [이름, 표시, 아래/위 칸의 단위 배수]
const RANGES = [
  ['r', '등락률(%)', 1],
  ['p', '종가(원)', 1],
  ['t', '거래대금(억 원)', EOK],
  ['k', '시가총액(억 원)', EOK],
  ['turn', '회전율(%)', 1]
];

export function mountScreener(el, getStocks, star) {
  let rules = { sort: 'k', desc: true };
  let shown = PAGE;
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    if (saved && typeof saved === 'object') rules = { ...rules, ...saved };
  } catch {
    /* 저장된 조건이 없으면 처음 상태 */
  }
  el.innerHTML = `<div class="view-head"><h1>종목 고르기</h1><p class="hint">한국거래소 전 종목에서 조건에 맞는 종목만 봅니다. 하루 한 번 바뀌는 종가 기준이고, 투자 추천이 아닙니다.</p></div>
    <div class="chips" role="group" aria-label="바로 쓰는 조건">${PRESETS.map((p) => `<button type="button" class="chip" data-preset="${p.id}">${p.label}</button>`).join('')}<button type="button" class="chip" data-preset="">조건 지우기</button></div>
    <form class="card filters">
      <label class="fld"><span>이름·코드</span><input name="q" type="search" autocomplete="off" /></label>
      <label class="fld"><span>시장</span><select name="market"><option value="">모든 시장</option>${MARKETS.map((m) => `<option>${m}</option>`).join('')}</select></label>
      ${RANGES.map(([k, label]) => `<fieldset class="fld range"><legend>${label}</legend><input name="${k}-min" type="number" step="any" placeholder="최소" aria-label="${label} 최소" /><input name="${k}-max" type="number" step="any" placeholder="최대" aria-label="${label} 최대" /></fieldset>`).join('')}
    </form>
    <div class="toolbar"><strong id="sc-count" aria-live="polite"></strong><button type="button" class="mini" id="sc-csv">CSV로 받기</button></div>
    <div class="table-wrap"><table class="data" id="sc-table"></table></div>
    <button type="button" class="more" id="sc-more" hidden>더 보기</button>
    <p class="cite">회전율 = 거래대금 ÷ 시가총액. 자료: 공공데이터포털 금융위원회 주식시세정보.</p>`;
  const form = el.querySelector('form');
  const $ = (s) => el.querySelector(s);

  function fill() {
    form.q.value = rules.q ?? '';
    form.market.value = rules.market ?? '';
    for (const [k, , unit] of RANGES) {
      const [a, b] = rules[k] ?? [];
      form[`${k}-min`].value = a == null ? '' : a / unit;
      form[`${k}-max`].value = b == null ? '' : b / unit;
    }
  }
  function read() {
    const val = (name, unit) => (form[name].value === '' || !Number.isFinite(form[name].valueAsNumber) ? null : form[name].valueAsNumber * unit);
    const next = { sort: rules.sort, desc: rules.desc, q: form.q.value, market: form.market.value };
    for (const [k, , unit] of RANGES) {
      const r = [val(`${k}-min`, unit), val(`${k}-max`, unit)];
      if (r.some((x) => x != null)) next[k] = r;
    }
    rules = next;
  }
  const COLS = [
    ['p', (s) => fmtNum(s.p, 0)],
    ['r', (s) => `<span class="${dir(s.r)}">${pct(s.r)}</span>`],
    ['t', (s) => bigKr(s.t)],
    ['k', (s) => bigKr(s.k)],
    ['turn', (s) => (s.turn == null ? '–' : `${s.turn.toFixed(2)}%`)]
  ];
  function render() {
    try {
      localStorage.setItem(KEY, JSON.stringify(rules));
    } catch {
      /* 기억하지 못해도 결과는 보여 줍니다 */
    }
    const rows = screen(getStocks(), rules);
    $('#sc-count').textContent = `${rows.length.toLocaleString(LOCALE)}개 종목`;
    $('#sc-csv').disabled = !rows.length;
    const sc = (k) => (k === 'turn' ? ' hide-sm' : '');
    $('#sc-table').innerHTML = `<thead><tr><th></th><th>종목</th>${COLS.map(([k]) => {
      const on = rules.sort === k;
      return `<th class="num sortable${sc(k)}" aria-sort="${on ? (rules.desc === false ? 'ascending' : 'descending') : 'none'}"><button type="button" class="th-sort" data-sort="${k}">${FIELDS[k]}${on ? (rules.desc === false ? ' ▴' : ' ▾') : ''}</button></th>`;
    }).join('')}</tr></thead><tbody>${rows
      .slice(0, shown)
      .map((s) => `<tr><td>${star(s.c)}</td><td class="wrap"><b>${h(s.n)}</b> <small>${h(s.c)} · ${h(s.m)}</small></td>${COLS.map(([k, f]) => `<td class="num${sc(k)}">${f(s)}</td>`).join('')}</tr>`)
      .join('') || '<tr><td colspan="7" class="hint">조건에 맞는 종목이 없습니다. 범위를 넓혀 보세요.</td></tr>'}</tbody>`;
    $('#sc-more').hidden = rows.length <= shown;
    $('#sc-more').textContent = `더 보기 (${(rows.length - shown).toLocaleString(LOCALE)}개 남음)`;
    return rows;
  }
  form.addEventListener('submit', (e) => e.preventDefault());
  form.addEventListener('input', () => {
    read();
    shown = PAGE;
    render();
  });
  el.addEventListener('click', (e) => {
    const t = e.target.closest('[data-preset],[data-sort],#sc-more,#sc-csv');
    if (!t) return;
    if (t.id === 'sc-more') shown += PAGE;
    else if (t.id === 'sc-csv') {
      const rows = screen(getStocks(), rules);
      const csv = toCsv(['code', 'name', 'market', 'close', 'change_pct', 'volume', 'turnover_krw', 'market_cap_krw', 'turnover_rate_pct'], rows.map((s) => [s.c, s.n, s.m, s.p, s.r, s.v, s.t, s.k, s.turn]));
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob(['\ufeff', csv], { type: 'text/csv;charset=utf-8' }));
      a.download = 'quantscholar-screener.csv';
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      return;
    } else if (t.dataset.sort) rules = { ...rules, sort: t.dataset.sort, desc: rules.sort === t.dataset.sort ? rules.desc === false : true };
    else {
      rules = { sort: 'k', desc: true, ...PRESETS.find((p) => p.id === t.dataset.preset)?.rules };
      shown = PAGE;
      fill();
    }
    render();
  });
  fill();
  return render;
}
