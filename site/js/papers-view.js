// 논문 탭: arXiv 계량금융 새 논문과 그 모형(frontier-view.js), 고전 논문의 성질을 엔진으로 다시 계산해 보는 재현표(repro.js).
import { escapeHtml as h, ymdLabel } from './format.js';
import { REPRO, runRepro } from './repro.js';
import { mountFrontier } from './frontier-view.js';
import { mountMarkovAsset } from './markov-view.js';
import { mountDsr } from './dsr-view.js';

const PAGE = 20;
const SRC = 'https://github.com/ohhyeongeun/quantscholar/blob/main/site/js/quant/';
const safe = (u) => (/^https:\/\//.test(u ?? '') ? h(u) : '#');
const fmt = (v) => (Math.abs(v) < 1e-6 ? '0' : v.toFixed(Math.abs(v) < 0.01 ? 5 : 4));

export function filterPapers(items, { q = '', cat = '' } = {}) {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  return items.filter((p) => (!cat || p.cats.includes(cat)) && words.every((w) => `${p.title} ${p.summary} ${p.authors.join(' ')}`.toLowerCase().includes(w)));
}

export function reproHtml() {
  const rows = REPRO.map((x) => ({ x, r: runRepro(x) }));
  const ok = rows.filter((o) => o.r.ok).length;
  return `<article class="card"><h2>고전 논문 다시 계산하기 <small>${rows.length}편 중 ${ok}편 확인됨</small></h2>
    <p class="hint">방금 이 브라우저에서 계산했습니다. 논문이 그 시절 자료로 낸 실증 결과가 아니라, 모형의 수학적 성질과 알려진 값을 확인한 것입니다.</p>
    <div class="table-wrap"><table class="data"><thead><tr><th>논문</th><th>확인한 것</th><th class="num">계산값</th><th class="num hide-sm">기준값</th><th>결과</th></tr></thead><tbody>${rows
      .map(({ x, r }) => `<tr><td class="wrap"><a href="https://doi.org/${h(x.doi)}" target="_blank" rel="noopener noreferrer" data-noi18n>${h(x.title)}</a><br><small data-noi18n>${h(x.authors)}, ${x.year}</small></td>
        <td class="wrap">${h(x.claim)}<br><small><a href="${SRC}${h(x.file)}" target="_blank" rel="noopener noreferrer" data-noi18n>${h(x.fn)}</a></small></td>
        <td class="num">${fmt(r.value)}</td><td class="num hide-sm">${fmt(x.expect)} <small>±${x.tol}</small></td><td><span class="cor ${r.ok ? 'multi' : 'single'}">${r.ok ? '확인됨' : '어긋남'}</span></td></tr>`)
      .join('')}</tbody></table></div></article>`;
}

export function mountPapers(el) {
  const st = { data: null, tab: 'new', q: '', cat: '', shown: PAGE, loaded: false };
  el.innerHTML = `<div class="view-head"><h1>논문</h1><p class="hint">계량금융 분야의 새 논문을 모으고, 그 안의 모형을 이 사이트의 자료로 직접 계산합니다. 고전 논문의 핵심도 계산 엔진으로 확인합니다.</p></div>
    <div class="toolbar"><div class="seg"><button type="button" data-ptab="new" class="on" aria-pressed="true">새 논문</button><button type="button" data-ptab="models" aria-pressed="false">최신 논문 모형</button><button type="button" data-ptab="repro" aria-pressed="false">고전 재현</button><button type="button" data-ptab="markov" aria-pressed="false">연구 모형 재현</button><button type="button" data-ptab="dsr" aria-pressed="false">과최적화 검증</button></div>
      <input id="pp-q" type="search" placeholder="제목·초록·저자 찾기" aria-label="논문 찾기" /><select id="pp-cat" aria-label="분야"></select><span class="hint" id="pp-count"></span></div>
    <div id="pp-body"></div><div id="pp-models" hidden></div><div id="pp-markov" hidden></div><div id="pp-dsr" hidden></div>`;
  const $ = (s) => el.querySelector(s);
  const showModels = mountFrontier($('#pp-models'));
  let modelsReady = false;
  const showMarkov = mountMarkovAsset($('#pp-markov'));
  const showDsr = mountDsr($('#pp-dsr'));

  function render() {
    el.querySelectorAll('[data-ptab]').forEach((b) => {
      b.classList.toggle('on', b.dataset.ptab === st.tab);
      b.setAttribute('aria-pressed', String(b.dataset.ptab === st.tab));
    });
    const isNew = st.tab === 'new';
    for (const s of ['#pp-q', '#pp-cat', '#pp-count']) $(s).hidden = !isNew;
    $('#pp-body').hidden = st.tab === 'models' || st.tab === 'markov' || st.tab === 'dsr';
    $('#pp-markov').hidden = st.tab !== 'markov';
    $('#pp-models').hidden = st.tab !== 'models';
    $('#pp-dsr').hidden = st.tab !== 'dsr';
    if (st.tab === 'dsr') { showDsr(); return; }
    if (st.tab === 'markov') {
      showMarkov();
      return;
    }
    if (st.tab === 'models') {
      if (!modelsReady) showModels();
      modelsReady = true;
      return;
    }
    if (!isNew) {
      $('#pp-body').innerHTML = reproHtml();
      return;
    }
    if (!st.data) {
      $('#pp-body').innerHTML = '<p class="hint">논문 목록이 아직 없습니다. 다음 자동 갱신 뒤에 생깁니다.</p>';
      return;
    }
    const names = new Map(st.data.categories.map((c) => [c.id, c.label]));
    const rows = filterPapers(st.data.items, st);
    $('#pp-count').textContent = `${rows.length}편`;
    $('#pp-body').innerHTML = `<ul class="papers">${rows
      .slice(0, st.shown)
      .map((p) => `<li><h2><a href="${safe(p.url)}" target="_blank" rel="noopener noreferrer" data-noi18n lang="en">${h(p.title)}</a></h2>
        <p class="meta"><span>${h(ymdLabel(p.published?.slice(0, 10)))}</span> <span data-noi18n>${h(p.authors.slice(0, 4).join(', '))}${p.authors.length > 4 ? ' et al.' : ''}</span></p>
        <p class="tags">${p.cats.filter((c) => names.has(c)).map((c) => `<span class="tag">${h(names.get(c))}</span>`).join(' ')}</p>
        <details><summary>초록 보기</summary><p data-noi18n lang="en">${h(p.summary)}</p></details></li>`)
      .join('') || '<li class="hint">맞는 논문이 없습니다. 다른 낱말로 찾아보세요.</li>'}</ul>
      ${rows.length > st.shown ? `<button type="button" class="more" id="pp-more">더 보기 (${rows.length - st.shown}개 남음)</button>` : ''}
      <p class="cite">자료: arXiv (메타데이터 CC0). 동료 심사를 거치지 않은 논문이 섞여 있습니다. <span data-noi18n lang="en">${h(st.data.notice)}</span></p>`;
  }
  el.addEventListener('click', (e) => {
    const t = e.target.closest('[data-ptab],#pp-more');
    if (!t) return;
    if (t.id === 'pp-more') st.shown += PAGE;
    else st.tab = t.dataset.ptab;
    render();
  });
  const refilter = () => {
    st.q = $('#pp-q').value;
    st.cat = $('#pp-cat').value;
    st.shown = PAGE;
    render();
  };
  $('#pp-q').addEventListener('input', refilter);
  $('#pp-cat').addEventListener('change', refilter);
  return async function onShow() {
    if (st.loaded) return;
    st.loaded = true;
    const res = await fetch('data/papers.json', { cache: 'no-cache' }).catch(() => null);
    st.data = res?.ok ? await res.json() : null;
    $('#pp-cat').innerHTML = `<option value="">모든 분야</option>${(st.data?.categories ?? []).map((c) => `<option value="${h(c.id)}">${h(c.label)}</option>`).join('')}`;
    render();
  };
}
