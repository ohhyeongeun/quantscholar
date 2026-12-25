// 경제 지표 탭: Actions가 미리 받아 둔 FRED 분야별 목록(공개 저작권 지표만)과 차트.
// 개인용 모드(npm run personal)에서 본인 FRED 키가 있으면 FRED 전체 검색 상자가 더 나옵니다.
import { escapeHtml as h, ymdLabel } from './format.js';
import { fmtNum, mountChart } from './chart.js';

const PAGE = 40;
const FREQ = { D: '매일', W: '매주', BW: '격주', M: '매월', Q: '분기', SA: '반기', A: '매년' };
const freqLabel = (f) => FREQ[String(f ?? '').split(',')[0].trim()] ?? (f || '');
const fredLink = (id) => `https://fred.stlouisfed.org/series/${encodeURIComponent(id)}`;

async function getJson(url) {
  const res = await fetch(url, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`${res.status}`);
  return res.json();
}

export function filterFred(items, { topic = '', q = '' } = {}) {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  return items.filter((it) => {
    if (topic && it.topic !== topic) return false;
    const hay = `${it.id} ${it.title} ${it.units}`.toLowerCase();
    return words.every((w) => hay.includes(w));
  });
}

export function mountFred(el) {
  const st = { index: null, topic: '', q: '', shown: PAGE, selected: null, loaded: false };

  el.innerHTML = `
    <div class="view-head">
      <h1>경제 지표</h1>
      <p class="hint">미국 세인트루이스 연방준비은행 FRED®의 공개 지표를 분야별로 모았습니다. 저작권이 있는 지표는 공개 사이트에서 뺐습니다.</p>
    </div>
    <article class="card detail" id="fred-detail" hidden></article>
    <div class="toolbar">
      <input id="fred-q" type="search" placeholder="지표 이름이나 기호 (예: CPI, DGS10)" aria-label="경제 지표 검색" />
      <div class="chips" id="fred-topics" role="group" aria-label="분야"></div>
    </div>
    <div class="table-wrap"><table id="fred-table" class="data"></table></div>
    <button class="more" id="fred-more" hidden>더 보기</button>
    <article class="card personal" id="fred-personal" hidden></article>`;

  const $ = (s) => el.querySelector(s);

  function renderTopics() {
    const topics = [{ id: '', label: '전체', count: st.index.items.length }, ...st.index.topics];
    $('#fred-topics').innerHTML = topics
      .filter((t) => t.count)
      .map((t) => `<button class="chip${st.topic === t.id ? ' on' : ''}" data-topic="${h(t.id)}" aria-pressed="${st.topic === t.id}">${h(t.label)} <small>${t.count}</small></button>`)
      .join('');
  }

  function renderTable() {
    const rows = filterFred(st.index.items, st);
    const page = rows.slice(0, st.shown);
    $('#fred-table').innerHTML = `<thead><tr><th>지표</th><th class="num">최근 값</th><th class="num">직전 대비</th><th>기준일</th><th class="hide-sm">주기</th></tr></thead>
      <tbody>${
        page
          .map(
            (it) => `<tr class="pick${st.selected === it.id ? ' sel' : ''}" data-fred="${h(it.id)}" tabindex="0">
        <td class="wrap"><b>${h(it.title)}</b><br><small>${h(it.id)} · ${h(it.units)}${it.sa && it.sa !== 'NSA' ? ` · ${h(it.sa)}` : ''}</small></td>
        <td class="num">${fmtNum(it.value)}</td>
        <td class="num ${it.change > 0 ? 'up' : it.change < 0 ? 'down' : 'flat'}">${it.change == null ? '–' : (it.change > 0 ? '+' : '') + fmtNum(it.change)}</td>
        <td>${h(it.date ?? '')}</td>
        <td class="hide-sm">${h(freqLabel(it.freq))}</td>
      </tr>`
          )
          .join('') || '<tr><td colspan="5" class="hint">맞는 지표가 없습니다. 개인용 모드에서는 FRED 전체를 검색할 수 있습니다.</td></tr>'
      }</tbody>`;
    $('#fred-more').hidden = rows.length <= st.shown;
    $('#fred-more').textContent = `더 보기 (${rows.length - page.length}개 남음)`;
  }

  async function select(id) {
    const it = st.index.items.find((x) => x.id === id);
    if (!it) return;
    st.selected = id;
    renderTable();
    const box = $('#fred-detail');
    box.hidden = false;
    box.innerHTML = `<h2>${h(it.title)} <small>${h(it.id)}</small></h2><div class="chart-slot"><p class="hint">불러오는 중…</p></div>`;
    box.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    try {
      const points = await getJson(`data/fred/s/${encodeURIComponent(id)}.json`);
      mountChart(box.querySelector('.chart-slot'), [{ name: it.title, points }], { unit: it.units });
      box.insertAdjacentHTML('beforeend', citation(it.source, id, it.units, freqLabel(it.freq)));
    } catch {
      box.querySelector('.chart-slot').innerHTML = '<p class="hint">이 지표의 추이 파일이 아직 없습니다.</p>';
    }
  }

  function citation(source, id, units, freq) {
    return `<p class="cite">출처: ${h(source || 'FRED®')}, retrieved from FRED®, Federal Reserve Bank of St. Louis · ${h(units ?? '')}${freq ? ` · ${h(freq)}` : ''}
      · <a href="${fredLink(id)}" target="_blank" rel="noopener">FRED에서 보기</a></p>`;
  }

  async function setupPersonal() {
    // 개인용 서버(localhost)에서만 응답합니다. GitHub Pages에서는 404라 상자가 숨어 있습니다.
    let ok = false;
    try {
      ok = (await getJson('api/status')).fred === true;
    } catch {}
    if (!ok) return;
    const box = $('#fred-personal');
    box.hidden = false;
    box.innerHTML = `<h2>FRED 전체 검색 <small>개인용 모드 · 내 키</small></h2>
      <p class="hint">내 컴퓨터에서만 돌아갑니다. 저작권 표시가 있는 지표도 볼 수는 있지만 "개인 열람만"으로 표시되며, 캡처해서 퍼뜨리면 안 됩니다.</p>
      <form class="toolbar" id="fp-form"><input id="fp-q" type="search" placeholder="예: Korea exports, house price index" aria-label="FRED 전체 검색" /><button class="btn">찾기</button></form>
      <div id="fp-out"></div><div id="fp-chart"></div>`;
    box.querySelector('#fp-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const q = box.querySelector('#fp-q').value.trim();
      if (!q) return;
      const out = box.querySelector('#fp-out');
      out.innerHTML = '<p class="hint">찾는 중…</p>';
      try {
        const r = await getJson(`api/fred/search?q=${encodeURIComponent(q)}`);
        out.innerHTML = `<p class="hint">${r.count.toLocaleString('ko-KR')}개 중 인기순 ${r.items.length}개</p><ul class="list">${r.items
          .map((s) => `<li><button class="link" data-fp="${h(s.id)}">${h(s.title)}</button> <small>${h(s.id)} · ${h(s.units ?? '')} · ${h(freqLabel(s.freq))} · ~${h(s.end ?? '')}</small>${s.copyrighted ? ' <em class="tag warn">개인 열람만</em>' : ''}</li>`)
          .join('')}</ul>`;
      } catch {
        out.innerHTML = '<p class="error">검색하지 못했습니다. 키와 인터넷 연결을 확인하세요.</p>';
      }
    });
    box.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-fp]');
      if (!b) return;
      const slot = box.querySelector('#fp-chart');
      slot.innerHTML = '<p class="hint">불러오는 중…</p>';
      try {
        const s = await getJson(`api/fred/series?id=${encodeURIComponent(b.dataset.fp)}`);
        slot.innerHTML = `<h3>${h(s.title)} ${s.personalOnly ? '<em class="tag warn">개인 열람만</em>' : ''}</h3><div class="chart-slot"></div>`;
        mountChart(slot.querySelector('.chart-slot'), [{ name: s.title, points: s.points }], { unit: s.units });
        slot.insertAdjacentHTML('beforeend', citation(s.source, s.id, s.units, freqLabel(s.freq)));
      } catch {
        slot.innerHTML = '<p class="error">불러오지 못했습니다.</p>';
      }
    });
  }

  el.addEventListener('click', (e) => {
    const t = e.target.closest('[data-topic],[data-fred],#fred-more');
    if (!t) return;
    if (t.id === 'fred-more') {
      st.shown += PAGE;
      renderTable();
    } else if (t.dataset.fred) select(t.dataset.fred);
    else {
      st.topic = t.dataset.topic;
      st.shown = PAGE;
      renderTopics();
      renderTable();
    }
  });
  el.addEventListener('keydown', (e) => {
    const t = e.target.closest('[data-fred]');
    if (t && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      select(t.dataset.fred);
    }
  });

  async function load() {
    setupPersonal();
    try {
      st.index = await getJson('data/fred/index.json');
    } catch {
      $('#fred-table').innerHTML = '<tbody><tr><td class="hint">경제 지표 목록이 아직 만들어지지 않았습니다. 저장소에 FRED_API_KEY를 넣고 데이터 갱신을 돌리면 생깁니다.</td></tr></tbody>';
      return;
    }
    el.querySelector('.view-head .hint').insertAdjacentHTML('beforeend', ` ${h(ymdLabel(st.index.generatedAt?.slice(0, 10)))} 갱신.`);
    $('#fred-q').addEventListener('input', (e) => {
      st.q = e.target.value;
      st.shown = PAGE;
      renderTable();
    });
    renderTopics();
    renderTable();
  }

  let ready = null;
  return async function onShow(target) {
    if (!st.loaded) {
      st.loaded = true;
      ready = load();
    }
    await ready;
    if (target && st.index) {
      st.q = '';
      st.topic = '';
      await select(target);
      $('#fred-detail')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  };
}
