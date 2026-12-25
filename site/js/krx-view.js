// 한국거래소 탭: 공공데이터포털(금융위원회) 시세로 상장 주식 전 종목, 지수, ETF·ETN·ELW를 봅니다.
// KRX 정보데이터시스템·KRX Open API 자료는 약관상 제3자 제공이 안 되어 쓰지 않습니다.
import { LOCALE } from './lang.js';
import { bigKr, dir, escapeHtml as h, pct, ymdLabel } from './format.js';
import { fmtNum } from './chart.js';

const PAGE = 50;
const KINDS = [
  { id: 'stock', label: '주식 전 종목' },
  { id: 'index', label: '지수' },
  { id: 'etf', label: 'ETF' },
  { id: 'etn', label: 'ETN' },
  { id: 'elw', label: 'ELW' }
];
const INDEX_KIND = { index: '주가', bondIndex: '채권', derivIndex: '파생' };

// 열 정의: [머리글, 값 꺼내기, 정렬 키, 숫자 여부]
const COLS = {
  stock: [
    ['종목', (r) => `<b>${h(r.n)}</b> <small>${h(r.c)} · ${h(r.m)}</small>`, 'n'],
    ['종가', (r) => fmtNum(r.p, 0), 'p', true],
    ['등락률', (r) => `<span class="${dir(r.r)}">${pct(r.r)}</span>`, 'r', true],
    ['거래대금', (r) => bigKr(r.t), 't', true],
    ['시가총액', (r) => bigKr(r.k), 'k', true]
  ],
  index: [
    ['지수', (r) => `<b>${h(r.n)}</b> <small>${h(INDEX_KIND[r.k] ?? r.k)}${r.g ? ` · ${h(r.g)}` : ''}</small>`, 'n'],
    ['종가', (r) => fmtNum(r.p, 2), 'p', true],
    ['대비', (r) => `<span class="${dir(r.d)}">${r.d == null ? '–' : (r.d > 0 ? '+' : '') + fmtNum(r.d, 2)}</span>`, 'd', true],
    ['등락률', (r) => `<span class="${dir(r.r)}">${pct(r.r)}</span>`, 'r', true]
  ],
  etf: [
    ['종목', (r) => `<b>${h(r.n)}</b> <small>${h(r.c)}${r.b ? ` · ${h(r.b)}` : ''}</small>`, 'n'],
    ['종가', (r) => fmtNum(r.p, 0), 'p', true],
    ['등락률', (r) => `<span class="${dir(r.r)}">${pct(r.r)}</span>`, 'r', true],
    ['거래대금', (r) => bigKr(r.t), 't', true],
    ['순자산', (r) => bigKr(r.a), 'a', true]
  ],
  etn: [
    ['종목', (r) => `<b>${h(r.n)}</b> <small>${h(r.c)}${r.b ? ` · ${h(r.b)}` : ''}</small>`, 'n'],
    ['종가', (r) => fmtNum(r.p, 0), 'p', true],
    ['등락률', (r) => `<span class="${dir(r.r)}">${pct(r.r)}</span>`, 'r', true],
    ['거래대금', (r) => bigKr(r.t), 't', true],
    ['시가총액', (r) => bigKr(r.k), 'k', true]
  ],
  elw: [
    ['종목', (r) => `<b>${h(r.n)}</b> <small>${h(r.c)}${r.b ? ` · ${h(r.b)}` : ''}</small>`, 'n'],
    ['종가', (r) => fmtNum(r.p, 0), 'p', true],
    ['등락률', (r) => `<span class="${dir(r.r)}">${pct(r.r)}</span>`, 'r', true],
    ['행사가', (r) => fmtNum(r.s, 0), 's', true],
    ['만기', (r) => h(ymdLabel(r.e)), 'e']
  ]
};

export function sortRows(rows, key, desc) {
  const sign = desc ? -1 : 1;
  return [...rows].sort((a, b) => {
    const x = a[key];
    const y = b[key];
    if (x == null && y == null) return 0;
    if (x == null) return 1;
    if (y == null) return -1;
    return (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'ko')) * sign;
  });
}

export function matchRows(rows, q) {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return rows;
  return rows.filter((r) => {
    const hay = `${r.n ?? ''} ${r.c ?? ''} ${r.b ?? ''} ${r.g ?? ''}`.toLowerCase();
    return words.every((w) => hay.includes(w));
  });
}

export function mountKrx(el, getStocks) {
  const st = { data: null, kind: 'stock', q: '', sort: { stock: ['t', true], index: ['n', false], etf: ['t', true], etn: ['t', true], elw: ['t', true] }, shown: PAGE, loaded: false };

  el.innerHTML = `
    <div class="view-head">
      <h1>한국거래소</h1>
      <p class="hint" id="krx-asof">금융위원회 공공데이터(공공누리 제1유형) 시세입니다. 하루 한 번, 장 마감 다음 날 갱신됩니다.</p>
    </div>
    <div class="toolbar">
      <div class="seg" id="krx-kinds" role="tablist">${KINDS.map((k) => `<button data-kind2="${k.id}" class="${k.id === st.kind ? 'on' : ''}">${k.label}</button>`).join('')}</div>
      <input id="krx-q" type="search" placeholder="이름·코드·기초지수 찾기" aria-label="한국거래소 종목 찾기" />
      <span class="hint" id="krx-count"></span>
    </div>
    <div class="table-wrap"><table id="krx-table" class="data"></table></div>
    <button class="more" id="krx-more" hidden>더 보기</button>`;
  const $ = (s) => el.querySelector(s);

  function rowsOf(kind) {
    if (kind === 'stock') return (getStocks() ?? []).filter((s) => s.m !== 'US');
    if (kind === 'index') return st.data?.indices ?? [];
    return st.data?.[kind] ?? [];
  }

  function render() {
    el.querySelectorAll('[data-kind2]').forEach((b) => b.classList.toggle('on', b.dataset.kind2 === st.kind));
    const cols = COLS[st.kind];
    const [key, desc] = st.sort[st.kind];
    const all = rowsOf(st.kind);
    const rows = sortRows(matchRows(all, st.q), key, desc);
    $('#krx-count').textContent = all.length ? `${rows.length.toLocaleString(LOCALE)} / ${all.length.toLocaleString(LOCALE)}개` : '';
    if (!all.length) {
      $('#krx-table').innerHTML = `<tbody><tr><td class="hint">${st.kind === 'stock' ? '종목 목록이 없습니다.' : '이 자료는 아직 받지 못했습니다. 다음 데이터 갱신 때 다시 시도합니다.'}</td></tr></tbody>`;
      $('#krx-more').hidden = true;
      return;
    }
    $('#krx-table').innerHTML = `<thead><tr>${cols
      .map(([label, , k, num]) => `<th class="${num ? 'num ' : ''}sortable" aria-sort="${k === key ? (desc ? 'descending' : 'ascending') : 'none'}"><button type="button" class="th-sort" data-sort="${k}">${label}${k === key ? (desc ? ' ▾' : ' ▴') : ''}</button></th>`)
      .join('')}</tr></thead><tbody>${rows
      .slice(0, st.shown)
      .map((r) => `<tr>${cols.map(([, f, , num]) => `<td class="${num ? 'num' : 'wrap'}">${f(r)}</td>`).join('')}</tr>`)
      .join('')}</tbody>`;
    $('#krx-more').hidden = rows.length <= st.shown;
    $('#krx-more').textContent = `더 보기 (${(rows.length - st.shown).toLocaleString(LOCALE)}개 남음)`;
  }

  el.addEventListener('click', (e) => {
    const t = e.target.closest('[data-kind2],[data-sort],#krx-more');
    if (!t) return;
    if (t.id === 'krx-more') st.shown += PAGE;
    else if (t.dataset.kind2) {
      st.kind = t.dataset.kind2;
      st.shown = PAGE;
    } else {
      const [key, desc] = st.sort[st.kind];
      const num = COLS[st.kind].find((c) => c[2] === t.dataset.sort)?.[3];
      st.sort[st.kind] = key === t.dataset.sort ? [key, !desc] : [t.dataset.sort, Boolean(num)];
    }
    render();
  });
  $('#krx-q').addEventListener('input', (e) => {
    st.q = e.target.value;
    st.shown = PAGE;
    render();
  });

  return async function onShow(target) {
    if (typeof target === 'string' && target) {
      st.kind = 'stock';
      st.q = target;
      st.shown = PAGE;
      $('#krx-q').value = target;
    }
    if (st.loaded) return render();
    st.loaded = true;
    try {
      const res = await fetch('data/krx.json', { cache: 'no-cache' });
      if (res.ok) st.data = await res.json();
    } catch {}
    if (st.data?.date) $('#krx-asof').insertAdjacentHTML('beforeend', ` 지금은 ${h(ymdLabel(st.data.date))} 기준.`);
    render();
  };
}
