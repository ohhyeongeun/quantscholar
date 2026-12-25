// 검증실: 정보 분석에서 쓰는 사실 검증 절차를 투자 판단에 쓰도록 만든 화면.
// 입력은 이 브라우저(localStorage)에만 저장됩니다.
import { escapeHtml as h } from './format.js';
import { t } from './i18n-dom.js';
import { LANG } from './lang.js';
import {
  ACH_LABELS,
  BIAS_CHECKLIST,
  ESTIMATIVE_TERMS,
  INFO_CREDIBILITY,
  SOURCE_RELIABILITY,
  STANCES,
  analyzeACH,
  assessClaim
} from './intel/index.js';

const KEY = 'quantscholar-verify';
const today = () => new Date().toISOString().slice(0, 10);

const EXAMPLE = () => ({
  // 손대지 않은 예시는 화면 언어를 바꾸면 그 언어로 다시 만듭니다.
  example: LANG,
  claim: {
    text: t('(예시) A사가 내년 1분기에 대규모 자사주 매입을 발표한다'),
    prior: 20,
    reports: [
      { source: t('경제지 B'), origin: t('익명 관계자'), reliability: 'C', credibility: 3, stance: 'support', date: today() },
      { source: t('포털 기사 C'), origin: t('익명 관계자'), reliability: 'D', credibility: 3, stance: 'support', date: today() },
      { source: t('A사 공시'), origin: t('A사 공시'), reliability: 'A', credibility: 2, stance: 'neutral', date: today() }
    ]
  },
  ach: {
    hypotheses: [t('실적 악화 우려'), t('외국인 대량 매도(수급)'), t('근거 없는 소문')],
    evidence: [
      { text: t('(예시) 증권사 두 곳이 실적 전망을 낮춤'), credibility: 'H', relevance: 'H', ratings: ['CC', 'N', 'I'] },
      { text: t('(예시) 외국인 순매도가 평소의 3배'), credibility: 'H', relevance: 'M', ratings: ['C', 'CC', 'N'] },
      { text: t('(예시) 회사가 소문을 공시로 부인'), credibility: 'H', relevance: 'H', ratings: ['N', 'N', 'II'] },
      { text: t('(예시) 업종 전체가 함께 하락'), credibility: 'M', relevance: 'M', ratings: ['C', 'C', 'I'] }
    ]
  },
  checks: {}
});

let S;
function load() {
  try {
    S = JSON.parse(localStorage.getItem(KEY)) ?? EXAMPLE();
    if (S.example && S.example !== LANG) S = EXAMPLE();
  } catch {
    S = EXAMPLE();
  }
}
function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(S));
  } catch {
    /* 저장 못 해도 계산은 됩니다 */
  }
}

const opts = (obj, sel, fmt = (k, v) => `${k} ${v.label}`) =>
  Object.entries(obj)
    .map(([k, v]) => `<option value="${h(k)}"${String(k) === String(sel) ? ' selected' : ''}>${h(fmt(k, v))}</option>`)
    .join('');

// ── 주장 검증 ──
function claimTable() {
  const rows = S.claim.reports
    .map(
      (r, i) => `<tr>
      <td><input data-c="source" data-i="${i}" value="${h(r.source)}" aria-label="출처" /></td>
      <td><input data-c="origin" data-i="${i}" value="${h(r.origin ?? '')}" placeholder="1차 원천" aria-label="1차 원천" /></td>
      <td><select data-c="reliability" data-i="${i}" aria-label="출처 신뢰도">${opts(SOURCE_RELIABILITY, r.reliability)}</select></td>
      <td><select data-c="credibility" data-i="${i}" aria-label="정보 신빙성">${opts(INFO_CREDIBILITY, r.credibility)}</select></td>
      <td><select data-c="stance" data-i="${i}" aria-label="입장">${opts(STANCES, r.stance, (_, v) => v)}</select></td>
      <td><input type="date" data-c="date" data-i="${i}" value="${h(r.date ?? '')}" aria-label="날짜" /></td>
      <td><button class="mini" data-act="del-report" data-i="${i}" aria-label="이 보고 지우기">✕</button></td></tr>`
    )
    .join('');
  return `<div class="table-wrap"><table class="edit"><thead><tr><th>출처</th><th>1차 원천</th><th>출처 신뢰도</th><th>정보 신빙성</th><th>주장에 대해</th><th>날짜</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>
    <button class="mini" data-act="add-report">+ 보고 추가</button>`;
}
function claimResult() {
  const r = assessClaim({
    prior: Math.min(0.99, Math.max(0.01, Number(S.claim.prior) / 100)),
    asOf: today(),
    reports: S.claim.reports.map((x) => ({ ...x, credibility: Number(x.credibility) }))
  });
  return `<div class="verdict"><div class="big">${(r.posterior * 100).toFixed(0)}%</div>
      <div><b>${h(r.term.term)}</b> <small>(${r.term.lo}~${r.term.hi}%)</small><br/>
      판단 근거의 단단함: <b>${h(r.confidence.level)}</b> <small>${h(r.confidence.note)}</small><br/>
      제안 신빙성 등급: <b>${r.suggestedCredibility.grade} ${h(r.suggestedCredibility.label)}</b> · 독립 원천 ${r.independentSources}곳</div></div>
    ${r.flags.length ? `<ul class="flags">${r.flags.map((f) => `<li>${h(f.text)}</li>`).join('')}</ul>` : '<p class="fine">눈에 띄는 경고는 없습니다.</p>'}
    <p class="fine">사전확률 ${h(S.claim.prior)}%에서 시작해 원천마다 증거력을 곱했습니다. 같은 1차 원천을 전한 보고는 한 번만 셉니다. 출처 신뢰도가 낮을수록 증거력을 줄입니다.</p>`;
}

// ── 경쟁가설 분석 ──
function achTable() {
  const hs = S.ach.hypotheses;
  const head = hs
    .map((x, j) => `<th class="ach-hyp"><div class="ach-hyp-head"><input data-h="${j}" value="${h(x)}" aria-label="가설 ${j + 1}" />${hs.length > 2 ? `<button class="mini" data-act="del-hyp" data-i="${j}" aria-label="가설 지우기">✕</button>` : ''}</div></th>`)
    .join('');
  const lvl = (k, v) => `<option value="${k}"${k === v ? ' selected' : ''}>${{ H: '높음', M: '보통', L: '낮음' }[k]}</option>`;
  const rows = S.ach.evidence
    .map(
      (e, i) => `<tr><td class="ach-ev"><textarea data-e="text" data-i="${i}" rows="3" placeholder="근거·출처·사실 내용을 입력하세요" aria-label="증거 ${i + 1}">${h(e.text)}</textarea></td>
      <td class="ach-lvl"><select data-e="credibility" data-i="${i}" aria-label="신빙성">${['H', 'M', 'L'].map((k) => lvl(k, e.credibility)).join('')}</select></td>
      <td class="ach-lvl"><select data-e="relevance" data-i="${i}" aria-label="관련성">${['H', 'M', 'L'].map((k) => lvl(k, e.relevance)).join('')}</select></td>
      ${hs
        .map(
          (_, j) => `<td class="ach-rate"><select data-r="${j}" data-i="${i}" aria-label="평가">${Object.entries(ACH_LABELS)
            .map(([k, v]) => `<option value="${k}"${e.ratings[j] === k ? ' selected' : ''}>${v}</option>`)
            .join('')}</select></td>`
        )
        .join('')}
      <td class="ach-del"><button class="mini" data-act="del-ev" data-i="${i}" aria-label="증거 지우기">✕</button></td></tr>`
    )
    .join('');
  return `<div class="table-wrap"><table class="edit ach-table"><thead><tr><th class="ach-ev">증거</th><th class="ach-lvl">신빙성</th><th class="ach-lvl">관련성</th>${head}<th class="ach-del"></th></tr></thead><tbody>${rows}</tbody></table></div>
    <div class="ach-actions"><button class="mini" data-act="add-ev">+ 증거 추가</button> <button class="mini" data-act="add-hyp">+ 가설 추가</button></div>`;
}
function achResult() {
  const r = analyzeACH(S.ach);
  const max = Math.max(1e-9, ...r.ranking.map((x) => -x.inconsistency));
  return `<table class="kv">${r.ranking
    .map(
      (x, k) => `<tr><th>${k + 1}. ${h(x.hypothesis)}</th><td><span class="bar"><i style="width:${((-x.inconsistency / max) * 100).toFixed(0)}%"></i></span> 불일치 ${x.inconsistency.toFixed(2)} · 일치 ${x.consistency.toFixed(2)}</td></tr>`
    )
    .join('')}</table>
    <ul class="flags">${r.notes.map((n) => `<li>${h(n)}</li>`).join('')}${
      r.nonDiagnostic.length ? `<li>증거 ${r.nonDiagnostic.map((i) => i + 1).join(', ')}번은 모든 가설에 똑같이 평가돼 판단에 도움이 안 됩니다.</li>` : ''
    }</ul>`;
}

// ── 점검표·참고표 ──
function checklist() {
  const done = BIAS_CHECKLIST.filter((b) => S.checks[b.id]).length;
  return `<p class="counts">${done}/${BIAS_CHECKLIST.length} 점검함</p><ul class="checks">${BIAS_CHECKLIST.map(
    (b) => `<li><label><input type="checkbox" data-chk="${b.id}"${S.checks[b.id] ? ' checked' : ''} /> <b>${h(b.name)}</b> ${h(b.q)}</label></li>`
  ).join('')}</ul><button class="mini" data-act="reset-checks">점검표 비우기</button>`;
}
function reference() {
  return `<div class="ref"><table class="kv"><tr><th colspan="2">출처 신뢰도</th></tr>${Object.entries(SOURCE_RELIABILITY)
    .map(([k, v]) => `<tr><th>${k} ${h(v.label)}</th><td>${h(v.note)}</td></tr>`)
    .join('')}</table>
    <table class="kv"><tr><th colspan="2">정보 신빙성</th></tr>${Object.entries(INFO_CREDIBILITY)
      .map(([k, v]) => `<tr><th>${k} ${h(v.label)}</th><td>${h(v.note)}</td></tr>`)
      .join('')}</table>
    <table class="kv"><tr><th colspan="2">확률 표현</th></tr>${ESTIMATIVE_TERMS.map((t) => `<tr><th>${h(t.term)}</th><td>${t.lo}~${t.hi}%</td></tr>`).join('')}</table></div>
    <p class="fine">출처(누가 말했나)와 정보(말한 내용이 맞나)를 따로 매깁니다. 믿을 만한 출처도 틀린 정보를 전할 수 있고, 그 반대도 있습니다.</p>`;
}

function card(id, title, sub, body) {
  return `<article class="card wide-all" id="${id}"><h2>${h(title)} <small>${h(sub)}</small></h2>${body}</article>`;
}

function renderAll(root) {
  root.innerHTML = `<div class="view-head"><h1>검증실</h1><p class="hint">정보 분석에서 쓰는 사실 검증 절차를 투자 판단에 맞게 옮겼습니다. 소문·보도·공시를 출처별로 따로 평가하고, 같은 원천을 되풀이한 보도는 한 번만 셉니다. 입력은 이 브라우저에만 저장됩니다. <button class="mini" data-act="reset-all">예시로 되돌리기</button></p></div>
  <div class="grid verify-grid">
    ${card('v-claim', '주장 검증', '출처 등급 · 독립 원천 · 베이즈 갱신', `<label class="fld wide"><span>검증할 주장</span><input id="v-claim-text" value="${h(S.claim.text)}" /></label>
      <label class="fld narrow"><span>처음 생각한 가능성(사전확률) %</span><input id="v-prior" type="number" min="1" max="99" value="${h(S.claim.prior)}" /></label>
      <div id="v-claim-table">${claimTable()}</div><div id="v-claim-out" class="lab-out" aria-live="polite"></div>`)}
    ${card('v-ach', '경쟁가설 분석', 'Heuer의 ACH: 가장 덜 반박되는 가설 찾기', `<div id="v-ach-table">${achTable()}</div><div id="v-ach-out" class="lab-out" aria-live="polite"></div>`)}
    ${card('v-check', '판단 점검표', '인지 편향과 핵심 가정', `<div id="v-check-body">${checklist()}</div>`)}
    ${card('v-ref', '등급표', 'NATO 출처·정보 평가, 확률 표현', reference())}
  </div>`;
  refresh();
}

function guard(id, fn) {
  try {
    document.getElementById(id).innerHTML = fn();
  } catch (err) {
    document.getElementById(id).innerHTML = `<p class="error">${h(err.message)}</p>`;
  }
}
function refresh() {
  guard('v-claim-out', claimResult);
  guard('v-ach-out', achResult);
  save();
}

export function renderVerify(root) {
  load();
  renderAll(root);
  root.addEventListener('input', (e) => {
    const t = e.target;
    const i = Number(t.dataset.i);
    delete S.example;
    if (t.id === 'v-claim-text') S.claim.text = t.value;
    else if (t.id === 'v-prior') S.claim.prior = t.value;
    else if (t.dataset.c) S.claim.reports[i][t.dataset.c] = t.value;
    else if (t.dataset.h != null) S.ach.hypotheses[Number(t.dataset.h)] = t.value;
    else if (t.dataset.e) S.ach.evidence[i][t.dataset.e] = t.value;
    else if (t.dataset.r != null) S.ach.evidence[i].ratings[Number(t.dataset.r)] = t.value;
    else if (t.dataset.chk) {
      S.checks[t.dataset.chk] = t.checked;
      document.getElementById('v-check-body').innerHTML = checklist();
    }
    refresh();
  });
  root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const i = Number(b.dataset.i);
    delete S.example;
    switch (b.dataset.act) {
      case 'add-report':
        S.claim.reports.push({ source: '', origin: '', reliability: 'F', credibility: 6, stance: 'support', date: today() });
        break;
      case 'del-report':
        S.claim.reports.splice(i, 1);
        break;
      case 'add-ev':
        S.ach.evidence.push({ text: '', credibility: 'M', relevance: 'M', ratings: S.ach.hypotheses.map(() => 'N') });
        break;
      case 'del-ev':
        S.ach.evidence.splice(i, 1);
        break;
      case 'add-hyp':
        S.ach.hypotheses.push(t('가설 {0}', S.ach.hypotheses.length + 1));
        S.ach.evidence.forEach((ev) => ev.ratings.push('N'));
        break;
      case 'del-hyp':
        S.ach.hypotheses.splice(i, 1);
        S.ach.evidence.forEach((ev) => ev.ratings.splice(i, 1));
        break;
      case 'reset-checks':
        S.checks = {};
        break;
      case 'reset-all':
        S = EXAMPLE();
        break;
      default:
        return;
    }
    renderAll(root);
  });
}
