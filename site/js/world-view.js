// 세계 탭: 세계은행 세계개발지표(WDI, CC BY 4.0)로 나라별 지표를 비교합니다. 키가 필요 없습니다.
import { LOCALE } from './lang.js';
import { dir, escapeHtml as h, pct, sparkPath, ymdLabel } from './format.js';
import { fmtNum, mountChart } from './chart.js';
import { fxHtml, usListedHtml } from './fx-view.js';

const KO = {
  KOR: '한국', USA: '미국', CHN: '중국', JPN: '일본', DEU: '독일', GBR: '영국', FRA: '프랑스', ITA: '이탈리아', CAN: '캐나다',
  IND: '인도', BRA: '브라질', RUS: '러시아', AUS: '호주', MEX: '멕시코', IDN: '인도네시아', TUR: '튀르키예', SAU: '사우디아라비아',
  ARG: '아르헨티나', ZAF: '남아프리카공화국', ESP: '스페인', NLD: '네덜란드', CHE: '스위스', SWE: '스웨덴', NOR: '노르웨이',
  SGP: '싱가포르', HKG: '홍콩', VNM: '베트남', THA: '태국', MYS: '말레이시아', PHL: '필리핀', PRK: '북한', ISR: '이스라엘',
  POL: '폴란드', BEL: '벨기에', AUT: '오스트리아', IRL: '아일랜드', DNK: '덴마크', FIN: '핀란드', NZL: '뉴질랜드', EGY: '이집트',
  NGA: '나이지리아', CHL: '칠레', COL: '콜롬비아', PER: '페루', ARE: '아랍에미리트', KAZ: '카자흐스탄', MNG: '몽골',
  UKR: '우크라이나', PRT: '포르투갈', GRC: '그리스', CZE: '체코', HUN: '헝가리', PAK: '파키스탄', BGD: '방글라데시',
  LUX: '룩셈부르크', ISL: '아이슬란드', QAT: '카타르', KWT: '쿠웨이트', IRN: '이란', IRQ: '이라크', UZB: '우즈베키스탄',
  TWN: '대만', EMU: '유로존', LCN: '중남미', WLD: '세계 전체',
  KHM: '캄보디아', LAO: '라오스', MMR: '미얀마', NPL: '네팔', LKA: '스리랑카', KEN: '케냐', ETH: '에티오피아', MAR: '모로코'
};
const REGION_KO = [
  ['East Asia', '동아시아·태평양'],
  ['Europe', '유럽·중앙아시아'],
  ['Latin America', '중남미·카리브'],
  ['Middle East', '중동·북아프리카'],
  ['North America', '북미'],
  ['South Asia', '남아시아'],
  ['Sub-Saharan', '사하라 이남 아프리카']
];
const DEFAULT_PICK = ['KOR', 'USA', 'CHN', 'JPN', 'DEU'];
const MAX_PICK = 6;

let ZH;
// 나라 이름: 한국어는 위 표, 영어는 세계은행 이름, 중국어는 브라우저의 지역 이름(없으면 사전이 옮김)
export const koName = (c) => {
  if (LOCALE === 'en-US') return c.name;
  if (LOCALE === 'zh-CN' && c.iso2 && /^[A-Z]{2}$/.test(c.iso2)) {
    try {
      ZH ??= new Intl.DisplayNames(['zh-CN'], { type: 'region' });
      const n = ZH.of(c.iso2);
      if (n && n !== c.iso2) return n;
    } catch {
      /* 지역 이름을 모르는 브라우저 */
    }
  }
  return KO[c.id] ?? c.name;
};
export const regionKo = (r) => REGION_KO.find(([en]) => String(r ?? '').startsWith(en))?.[1] ?? r ?? '';

export function rankCountries(countries, latest, ind, { region = '', q = '' } = {}) {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  return countries
    .filter((c) => !region || regionKo(c.region) === region)
    .filter((c) => words.every((w) => `${koName(c)} ${c.name} ${c.id}`.toLowerCase().includes(w)))
    .map((c) => ({ c, v: latest[c.id]?.[ind] ?? null }))
    .sort((a, b) => (b.v?.[1] ?? -Infinity) - (a.v?.[1] ?? -Infinity));
}

function tick(e) {
  const d = dir(e.changePct);
  const path = sparkPath(e.spark, 100, 30);
  return `<div class="tick" title="${h(e.name)} · 기초지수 ${h(e.base)}">
    <div class="tick-name">${h(e.slot)} · ${h(e.name)}</div>
    <div class="tick-price">${e.close == null ? '—' : e.close.toLocaleString(LOCALE)}<small> 원</small></div>
    <div class="chg ${d}">${pct(e.changePct)}</div>
    ${path ? `<svg class="spark ${d}" viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden="true"><path d="${path}" /></svg>` : ''}
  </div>`;
}

/** 나라별 증시 칸 (국내 상장 해외 지수 ETF) */
export function marketsHtml(abroad) {
  if (!abroad?.regions?.length) return '';
  return `<article class="card markets">
    <h2>나라별 증시 <small>${h(ymdLabel(abroad.date))} 종가 · 국내 상장 ETF(원화)</small></h2>
    <p class="hint">일본·중국·홍콩 등 해외 거래소 시세는 무료로 다시 보여 줄 수 있는 길이 없어, 그 나라 대표 지수를 따르는 국내 상장 ETF 값으로 보여 줍니다. 환율과 운용 보수가 섞여 지수와 똑같이 움직이지는 않습니다.</p>
    ${abroad.regions
      .map((r) => `<h3>${h(r.label)}</h3><div class="strip">${r.items.map(tick).join('')}</div>`)
      .join('')}
    <p class="cite">출처: 공공데이터포털 금융위원회 증권상품시세정보(공공누리 제1유형). 지수 이름은 각 지수 회사의 상표이며, 이 값은 지수가 아니라 ETF 가격입니다.</p>
  </article>`;
}

export function mountWorld(el) {
  const st = { abroad: null, idx: null, ind: null, region: '', q: '', pick: [...DEFAULT_PICK], cache: {}, profile: null, loaded: false, shown: 60 };
  el.innerHTML = `
    <div class="view-head">
      <h1>세계</h1>
      <p class="hint">세계은행 세계개발지표(World Development Indicators)를 나라별로 비교합니다. 연간 자료라 최신 값은 1~2년 전일 수 있습니다.</p>
    </div>
    <div id="w-markets"></div>
    <div id="w-fx"></div>
    <div id="w-us"></div>
    <div class="toolbar">
      <select id="w-ind" aria-label="지표"></select>
      <select id="w-region" aria-label="지역"><option value="">모든 지역</option>${REGION_KO.map(([, ko]) => `<option>${ko}</option>`).join('')}</select>
      <input id="w-q" type="search" placeholder="나라 찾기 (예: 베트남, VNM)" aria-label="나라 찾기" />
    </div>
    <div class="split">
      <article class="card"><h2 id="w-title">비교</h2><p class="hint">표에서 나라를 골라 최대 ${MAX_PICK}개까지 겹쳐 봅니다.</p><div id="w-chart"></div><p class="cite" id="w-cite"></p></article>
      <article class="card" id="w-profile" hidden></article>
    </div>
    <div class="table-wrap"><table id="w-table" class="data"></table></div>
    <button class="more" id="w-more" hidden>더 보기</button>`;
  const $ = (s) => el.querySelector(s);
  const country = (id) => st.idx.countries.find((c) => c.id === id);
  const indicator = (id) => st.idx.indicators.find((i) => i.id === id);

  async function series(ind) {
    if (!st.cache[ind]) {
      const res = await fetch(`data/world/${encodeURIComponent(ind)}.json`, { cache: 'no-cache' });
      st.cache[ind] = res.ok ? await res.json() : {};
    }
    return st.cache[ind];
  }

  async function renderChart() {
    const ind = indicator(st.ind);
    $('#w-title').textContent = ind.label;
    const data = await series(st.ind);
    mountChart(
      $('#w-chart'),
      st.pick.filter((id) => data[id]?.length && country(id)).map((id) => ({ name: koName(country(id)), points: data[id] })),
      { yearly: true, unit: ind.unit }
    );
    $('#w-cite').innerHTML = `출처: The World Bank: World Development Indicators: ${h(ind.id)} (CC BY 4.0) · <a href="https://data.worldbank.org/indicator/${encodeURIComponent(ind.id)}" target="_blank" rel="noopener noreferrer">세계은행에서 보기</a>`;
  }

  function renderTable() {
    const ind = indicator(st.ind);
    const rows = rankCountries(st.idx.countries, st.idx.latest, st.ind, st);
    $('#w-table').innerHTML = `<thead><tr><th>비교</th><th>나라</th><th class="hide-sm">지역</th><th class="num">${h(ind.label)}</th><th class="num">연도</th></tr></thead><tbody>${rows
      .slice(0, st.shown)
      .map(
        ({ c, v }) => `<tr>
          <td><input type="checkbox" data-pick="${h(c.id)}" ${st.pick.includes(c.id) ? 'checked' : ''} aria-label="${h(koName(c))} 비교에 넣기" /></td>
          <td class="wrap"><button class="link" data-profile="${h(c.id)}">${h(koName(c))}</button> <small>${h(c.id)}</small></td>
          <td class="hide-sm"><small>${h(regionKo(c.region))}</small></td>
          <td class="num">${v ? fmtNum(v[1]) : '–'}</td>
          <td class="num"><small>${v ? h(v[0]) : ''}</small></td></tr>`
      )
      .join('')}</tbody>`;
    $('#w-more').hidden = rows.length <= st.shown;
  }

  function renderProfile() {
    const box = $('#w-profile');
    const c = st.profile && country(st.profile);
    if (!c) {
      box.hidden = true;
      return;
    }
    box.hidden = false;
    const latest = st.idx.latest[c.id] ?? {};
    const groups = [...new Set(st.idx.indicators.map((i) => i.group))];
    const mk = st.abroad?.regions?.find((r) => r.id === c.id);
    box.innerHTML = `<h2>${h(koName(c))} <small>${h(c.name)} · ${h(regionKo(c.region))}</small></h2>${mk ? `<h3>증시 <small>국내 상장 ETF, 원화</small></h3><div class="strip">${mk.items.map(tick).join('')}</div>` : ''}${groups
      .map(
        (g) => `<h3>${h(g)}</h3><table class="kv fixed"><colgroup><col class="c-label"><col class="c-val"><col class="c-unit"></colgroup>${st.idx.indicators
          .filter((i) => i.group === g)
          .map((i) => `<tr><th>${h(i.label)}</th><td class="num">${latest[i.id] ? fmtNum(latest[i.id][1]) : '–'}</td><td><small>${h(i.unit)}${latest[i.id] ? ` · ${h(latest[i.id][0])}` : ''}</small></td></tr>`)
          .join('')}</table>`
      )
      .join('')}`;
  }

  el.addEventListener('click', (e) => {
    const t = e.target.closest('[data-profile],#w-more');
    if (!t) return;
    if (t.id === 'w-more') {
      st.shown += 60;
      renderTable();
    } else {
      st.profile = t.dataset.profile;
      renderProfile();
      $('#w-profile').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  });
  el.addEventListener('change', (e) => {
    const t = e.target;
    if (t.dataset.pick) {
      const id = t.dataset.pick;
      if (t.checked && st.pick.length >= MAX_PICK) {
        t.checked = false;
        return;
      }
      st.pick = t.checked ? [...st.pick, id] : st.pick.filter((x) => x !== id);
      renderChart();
    } else if (t.id === 'w-ind') {
      st.ind = t.value;
      st.shown = 60;
      renderTable();
      renderChart();
    } else if (t.id === 'w-region') {
      st.region = t.value;
      st.shown = 60;
      renderTable();
    }
  });

  async function load() {
    try {
      const r = await fetch('data/abroad.json', { cache: 'no-cache' });
      if (r.ok) {
        st.abroad = await r.json();
        $('#w-markets').innerHTML = marketsHtml(st.abroad);
      }
    } catch {}
    const json = (n) => fetch(`data/${n}.json`, { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    $('#w-fx').innerHTML = fxHtml(await json('fx'));
    // 연락처(SEC_USER_AGENT)를 넣지 않은 빌드에는 이 파일이 없습니다.
    $('#w-us').innerHTML = usListedHtml(await json('uslisted'), (id) => koName({ id, name: id, iso2: null }));
    try {
      const res = await fetch('data/world/index.json', { cache: 'no-cache' });
      if (!res.ok) throw new Error();
      st.idx = await res.json();
    } catch {
      $('#w-table').innerHTML = '<tbody><tr><td class="hint">세계 지표가 아직 만들어지지 않았습니다. 다음 데이터 갱신 때 생깁니다.</td></tr></tbody>';
      return;
    }
    const groups = [...new Set(st.idx.indicators.map((i) => i.group))];
    $('#w-ind').innerHTML = groups
      .map((g) => `<optgroup label="${h(g)}">${st.idx.indicators.filter((i) => i.group === g).map((i) => `<option value="${h(i.id)}">${h(i.label)}</option>`).join('')}</optgroup>`)
      .join('');
    st.ind = st.idx.indicators[0]?.id;
    if (!st.ind) return;
    $('#w-q').addEventListener('input', (e) => {
      st.q = e.target.value;
      renderTable();
    });
    st.profile = 'KOR';
    renderTable();
    renderProfile();
    renderChart();
  }

  let ready = null;
  return async function onShow(target) {
    if (!st.loaded) {
      st.loaded = true;
      ready = load();
    }
    await ready;
    if (target && st.idx && country(target)) {
      st.profile = target;
      renderProfile();
      $('#w-profile').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  };
}
