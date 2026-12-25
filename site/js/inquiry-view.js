// 질문 다듬기 화면: 두루뭉술한 질문을 전문 개념(Reframe)과 더 깊은 확인 항목(Sharpen)으로 바꿉니다.
// 아이디어 출처: pstack의 reframe·sharpen(Lauren Tan, MIT), NinjaAssist·NinjaStudy(devninjadev). 자세한 출처는 docs/inquiry.md.
// 입력은 이 브라우저(localStorage)에만 저장되고 어디로도 보내지 않습니다.
import { escapeHtml as h } from './format.js';
import { CLAIM_UNITS, DATA_TYPES, analyzeQuestion } from './inquiry/index.js';
import { t } from './i18n-dom.js';

const KEY = 'quantscholar-inquiry';
const EXAMPLES = [
  '폭락장에서는 왜 주식들이 다 같이 떨어질까',
  '금리 인하가 나스닥에 좋을까',
  '반도체 업황이 언제 돌아설지',
  '내 ETF 분산투자 제대로 된 건지',
  '20일 이동평균 전략 백테스트',
  '핫플 방문객 활동 범위 연구',
  '애플 주가 얼마야'
];
const MODES = { auto: '자동 판단', reframe: '개념만(Reframe)', sharpen: '깊이만(Sharpen)', both: '둘 다' };
const DESIGNS = { observational: '관찰 자료', natural: '자연실험(정책 시행 시점 차이 등)', experiment: '무작위 실험' };

// ex: 고른 예시의 번호. 예시를 보는 동안에는 화면 언어가 바뀌면 문장도 따라 바뀝니다. 직접 쓰면 null.
let S = { q: EXAMPLES[0], ex: 0, mode: 'auto', research: false, dataType: 'aggregate', claimUnit: 'individual', design: 'observational' };

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY)) ?? {};
    if (saved.q != null && saved.ex === undefined) saved.ex = EXAMPLES.includes(saved.q) ? EXAMPLES.indexOf(saved.q) : null;
    S = { ...S, ...saved };
  } catch {
    /* 저장된 값이 깨졌으면 기본값 */
  }
}
function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(S));
  } catch {
    /* 저장 공간이 없으면 저장하지 않음 */
  }
}

const opts = (obj, cur) => Object.entries(obj).map(([v, l]) => `<option value="${h(v)}"${v === cur ? ' selected' : ''}>${h(typeof l === 'string' ? l : l.label)}</option>`).join('');
const list = (xs) => (xs.length ? `<ul>${xs.map((x) => `<li>${h(x)}</li>`).join('')}</ul>` : '<p class="hint">없음</p>');
const safeHref = (url) => (/^https:\/\//.test(url ?? '') ? h(url) : null);
const yes = (v) => (v === true ? '씀' : v === 'conditional' ? '용어가 흐리면 씀' : '쓰지 않음');

function force() {
  if (S.mode === 'reframe') return { reframe: true, sharpen: false };
  if (S.mode === 'sharpen') return { reframe: false, sharpen: true };
  if (S.mode === 'both') return { reframe: true, sharpen: true };
  return {};
}

function renderRoute(r) {
  return `<p class="q-route"><strong>판단:</strong> ${h(r.reason)}. 개념 바꾸기 ${yes(r.reframe)}, 깊이 더하기 ${yes(r.sharpen)}.</p>`;
}

function renderReframe(rf) {
  if (!rf) return '';
  const cands = rf.candidates.map((c) => `<li><strong>${h(c.name)}</strong>: ${h(c.sign)}</li>`).join('');
  const terms = rf.terms
    .map((t) => {
      const refs = t.refs.map((r) => (safeHref(r.url) ? `<a href="${safeHref(r.url)}" rel="noopener noreferrer" target="_blank">${h(r.cite)}</a>` : h(r.cite))).join('<br>');
      const state = t.verified ? `<span class="ok">${h(t.verified)}</span>` : `<span class="todo">${h(t.toVerify)}</span>`;
      return `<tr><td><strong>${h(t.term)}</strong><br><span class="hint">${h(t.plain)}</span></td><td>${h(t.measure)}</td><td>${state}</td><td class="refs">${refs}</td></tr>`;
    })
    .join('');
  const nb = rf.neighbors.map((n) => `<li><strong>${h(n.field)}: ${h(n.term)}</strong>. 옮겨 오는 것: ${h(n.carries)}. 비유가 깨지는 곳: ${h(n.breaks)}.</li>`).join('');
  return `<section class="q-block"><h3>1. 개념으로 바꾸기 (Reframe)</h3>
    ${rf.ambiguous ? '<p class="hint">두 문제로 모두 읽힙니다. 아래 두 설명 중 가까운 쪽을 고르세요.</p>' : ''}
    <ul>${cands}</ul>
    <div class="table-wrap"><table class="q-terms"><thead><tr><th>용어</th><th>재는 방법</th><th>이 앱에서</th><th>확인할 문헌</th></tr></thead><tbody>${terms}</tbody></table></div>
    ${nb ? `<h4>옆 학문에서 빌릴 것</h4><ul>${nb}</ul>` : ''}
    <h4>놓치기 쉬운 것</h4>${list(rf.blindSpots)}
    <p class="q-rewrite"><strong>새 말로 다시 쓰면:</strong> ${h(rf.rewritten)}</p></section>`;
}

function renderSharpen(sp) {
  if (!sp) return '';
  return `<section class="q-block"><h3>2. 깊이 더하기 (Sharpen)</h3>
    ${sp.keep.length ? `<p class="hint">이미 정하신 것(${h(sp.keep.join(', '))})은 그대로 둡니다.</p>` : ''}
    ${sp.fillIn.length ? `<h4>먼저 정할 것</h4>${list(sp.fillIn)}` : ''}
    <h4>전문가라면 더 확인할 것</h4>${list(sp.expertChecks)}
    <h4>원자료에 더 가까운 출처</h4>${list(sp.closerSources)}
    <h4>쓸 방법</h4>${list(sp.methods)}
    <h4>결론이 버티는지</h4>${list(sp.robustness)}
    <h4>나와 AI 말고 다른 것으로 확인하기</h4>${list(sp.outsideCheck)}
    <p class="q-rewrite"><strong>더 깊은 질문:</strong> ${h(sp.deeper)}</p></section>`;
}

function renderResearch(rs) {
  if (!rs) return '';
  const strength = rs.claimStrength.map((c) => `<li class="${c.supported ? 'ok' : 'todo'}"><strong>${h(c.label)}</strong>: ${h(c.text)} ${c.supported ? '(이 설계로 가능)' : '(이 설계로는 어려움)'}</li>`).join('');
  return `<section class="q-block"><h3>3. 연구 점검</h3>
    <p>자료: ${h(rs.data)} · 주장 단위: ${h(rs.claimUnit)}</p>
    ${rs.unitWarnings.length ? `<div class="warn">${list(rs.unitWarnings)}</div>` : ''}
    <h4>이 자료로 잴 수 있는 것</h4>${list(rs.measurable.map((m) => `${m.term}: ${m.why}`))}
    <h4>이 자료로는 잴 수 없는 것</h4>${list(rs.notMeasurable.map((m) => `${m.term}: ${m.why}`))}
    <h4>다른 설명</h4>${list(rs.alternatives)}
    <h4>결과가 바뀔 수 있는 조건</h4>${list(rs.conditionsThatChangeResult)}
    <h4>주장의 세기</h4><ul>${strength}</ul><p class="hint">${h(rs.claimNote)}</p></section>`;
}

function renderLedger(lg) {
  if (!lg.verified.length && !lg.toVerify.length) return '';
  return `<section class="q-block q-ledger"><h3>확인된 것과 확인할 것</h3>
    <div class="grid two"><div><h4>확인됨</h4>${list(lg.verified)}</div><div><h4>아직 확인할 것</h4>${list(lg.toVerify)}</div></div>
    <p class="hint">이 화면은 언어 모델 없이 규칙과 개념 사전으로 동작합니다. 문헌은 서지 정보만 적었으니 원문을 직접 확인하세요.</p></section>`;
}

function result() {
  const research = S.research ? { dataType: S.dataType, claimUnit: S.claimUnit, design: S.design } : null;
  const a = analyzeQuestion(S.q, { force: force(), research });
  return renderRoute(a.route) + renderReframe(a.reframe) + renderSharpen(a.sharpen) + renderResearch(a.research) + renderLedger(a.ledger);
}

function refresh() {
  const out = document.getElementById('q-out');
  try {
    out.innerHTML = result();
  } catch (err) {
    out.innerHTML = `<p class="error">${h(err.message)}</p>`;
  }
  save();
}

export function renderInquiry(root) {
  load();
  if (EXAMPLES[S.ex]) S.q = t(EXAMPLES[S.ex]);
  root.innerHTML = `<div class="view-head"><h1>질문 다듬기</h1><p class="hint">막연한 질문을 전문 용어와 확인 항목으로 바꿔 줍니다. 용어를 알면 찾아볼 문헌과 잴 방법이 생깁니다. 아이디어는 pstack의 Reframe·Sharpen과 NinjaAssist·NinjaStudy에서 빌렸고(출처는 docs/inquiry.md), 이 화면의 규칙과 사전은 새로 썼습니다.</p></div>
  <div class="grid"><article class="card wide-all" id="q-card"><h2>질문 다듬기 <small>Reframe · Sharpen · 연구 점검</small></h2>
    <label class="fld wide"><span>질문</span><textarea id="q-text" rows="2">${h(S.q)}</textarea></label>
    <div class="q-examples">${EXAMPLES.map((e, i) => `<button class="mini" data-q="${i}">${h(e)}</button>`).join('')}</div>
    <label class="fld narrow"><span>방식</span><select id="q-mode">${opts(MODES, S.mode)}</select></label>
    <label class="fld narrow chk"><input id="q-research" type="checkbox"${S.research ? ' checked' : ''} /> <span>연구 점검 켜기</span></label>
    <label class="fld narrow"><span>가진 자료</span><select id="q-data">${opts(DATA_TYPES, S.dataType)}</select></label>
    <label class="fld narrow"><span>주장하려는 단위</span><select id="q-unit">${opts(CLAIM_UNITS, S.claimUnit)}</select></label>
    <label class="fld narrow"><span>연구 설계</span><select id="q-design">${opts(DESIGNS, S.design)}</select></label>
    <div id="q-out" class="lab-out" aria-live="polite"></div></article></div>`;
  refresh();
  root.addEventListener('input', (e) => {
    const t = e.target;
    if (t.id === 'q-text') [S.q, S.ex] = [String(t.value).slice(0, 500), null];
    else if (t.id === 'q-mode' && t.value in MODES) S.mode = t.value;
    else if (t.id === 'q-research') S.research = !!t.checked;
    else if (t.id === 'q-data' && t.value in DATA_TYPES) S.dataType = t.value;
    else if (t.id === 'q-unit' && t.value in CLAIM_UNITS) S.claimUnit = t.value;
    else if (t.id === 'q-design' && t.value in DESIGNS) S.design = t.value;
    else return;
    refresh();
  });
  root.addEventListener('click', (e) => {
    const b = e.target.closest?.('[data-q]');
    if (!b) return;
    S.ex = Number(b.dataset.q);
    S.q = t(EXAMPLES[S.ex] ?? EXAMPLES[0]);
    document.getElementById('q-text').value = S.q;
    refresh();
  });
}
