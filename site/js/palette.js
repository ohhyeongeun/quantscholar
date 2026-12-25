// 명령창(Ctrl+K 또는 /): 탭·종목·경제 지표·나라를 한 칸에서 찾아 바로 엽니다.
// 짧은 영문 코드(ECO, WLD …)로도 탭을 엽니다. 터미널형 금융 도구의 "기능 코드" 아이디어를 참고해 새로 만들었습니다.
import { escapeHtml as h, searchStocks } from './format.js';

export const TABS = [
  { code: 'MKT', view: 'home', label: '시장 한눈에', words: '홈 시장 요약 market' },
  { code: 'DAY', view: 'report', label: '시장 보고서', words: '날짜 일자별 하루 요약 업종 daily report' },
  { code: 'KRX', view: 'krx', label: '한국거래소', words: '지수 etf etn elw 한국' },
  { code: 'ECO', view: 'fred', label: '경제 지표', words: 'fred 금리 물가 economy macro' },
  { code: 'WLD', view: 'world', label: '세계', words: '나라 국가 일본 중국 홍콩 world country' },
  { code: 'BND', view: 'bonds', label: '세계 채권', words: '국채 금리 수익률 곡선 미국 일본 독일 bond yield treasury' },
  { code: 'TWN', view: 'taiwan', label: '대만 주식', words: 'tsmc 반도체 taiwan stock' },
  { code: 'OPT', view: 'deriv', label: '선물·옵션', words: '블랙숄즈 그릭스 내재변동성 파생 option futures black scholes heston' },
  { code: 'SCR', view: 'screener', label: '종목 고르기', words: '스크리너 거르기 조건 screener filter' },
  { code: 'VAL', view: 'company', label: '기업 가치', words: '재무제표 적정가치 dcf 미국 기업 company valuation' },
  { code: 'PPR', view: 'papers', label: '논문', words: 'arxiv 연구 재현 paper research' },
  { code: 'SIM', view: 'sim', label: '모의투자', words: '가상 투자 연습 paper trading' },
  { code: 'DEV', view: 'dev', label: '개발자', words: 'api openbb mcp docker developer' },
  { code: 'RNK', view: 'rank', label: '순위', words: '상승 하락 거래 rank' },
  { code: 'NWS', view: 'news', label: '뉴스', words: 'news 기사' },
  { code: 'CAL', view: 'calendar', label: '일정', words: 'calendar 캘린더' },
  { code: 'WCH', view: 'watch', label: '관심 종목', words: 'watch 즐겨찾기' },
  { code: 'RSK', view: 'risk', label: '위험 한 장', words: '포트폴리오 위험 var 베타 낙폭 알라딘 risk portfolio' },
  { code: 'LAB', view: 'lab', label: '연구실', words: '퀀트 옵션 포트폴리오 백테스트 var lab' },
  { code: 'VRF', view: 'verify', label: '검증실', words: '사실 확인 ach verify' },
  { code: 'ASK', view: 'inquiry', label: '질문 다듬기', words: '질문 inquiry' },
  { code: 'SRC', view: 'sources', label: '데이터 출처', words: '출처 라이선스 약관 source license' }
];

const has = (hay, words) => words.every((w) => hay.includes(w));

/** 찾기. 결과: { kind, label, sub, view, target } */
export function searchPalette({ stocks = [], fred = [], countries = [] }, query, limit = 12) {
  const q = String(query ?? '').trim().toLowerCase();
  if (!q) return TABS.map((t) => ({ kind: '탭', label: t.label, sub: t.code, view: t.view }));
  const words = q.split(/\s+/).filter(Boolean);
  const out = [];
  const exact = TABS.find((t) => t.code.toLowerCase() === q);
  if (exact) out.push({ kind: '탭', label: exact.label, sub: exact.code, view: exact.view });
  for (const t of TABS) {
    if (t === exact) continue;
    if (has(`${t.code} ${t.label} ${t.words}`.toLowerCase(), words)) out.push({ kind: '탭', label: t.label, sub: t.code, view: t.view });
  }
  for (const s of searchStocks(stocks, q, 5)) out.push({ kind: '종목', label: s.n, sub: s.c, stock: s.c });
  for (const c of countries) {
    if (out.length >= limit * 2) break;
    if (has(`${c.ko ?? ''} ${c.name} ${c.id}`.toLowerCase(), words)) out.push({ kind: '나라', label: c.ko ?? c.name, sub: c.id, view: 'world', target: c.id });
  }
  let n = 0;
  for (const f of fred) {
    if (n >= 5) break;
    if (has(`${f.id} ${f.title}`.toLowerCase(), words)) {
      out.push({ kind: '지표', label: f.title, sub: f.id, view: 'fred', target: f.id });
      n++;
    }
  }
  return out.slice(0, limit);
}

export function mountPalette({ getStocks, show, openStock, koName }) {
  const box = document.createElement('div');
  box.className = 'palette';
  box.hidden = true;
  box.innerHTML = `<div class="palette-panel" role="dialog" aria-modal="true" aria-label="명령창">
    <input type="search" placeholder="탭·종목·지표·나라 찾기 (예: ECO, 삼성전자, CPI, 일본)" autocomplete="off" aria-label="찾을 것" />
    <ul role="listbox"></ul>
    <p class="hint">↑↓로 고르고 Enter로 엽니다. Esc로 닫습니다.</p>
  </div>`;
  document.body.append(box);
  const input = box.querySelector('input');
  const list = box.querySelector('ul');
  const data = { fred: [], countries: [] };
  let loaded = false;
  let items = [];
  let cur = 0;

  async function loadMore() {
    if (loaded) return;
    loaded = true;
    const get = (u) => fetch(u, { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    const [f, w] = await Promise.all([get('data/fred/index.json'), get('data/world/index.json')]);
    data.fred = f?.items ?? [];
    data.countries = (w?.countries ?? []).map((c) => ({ ...c, ko: koName(c) }));
    render();
  }

  function render() {
    items = searchPalette({ stocks: getStocks(), ...data }, input.value);
    cur = Math.min(cur, Math.max(0, items.length - 1));
    list.innerHTML = items.length
      ? items.map((it, i) => `<li role="option" data-i="${i}" aria-selected="${i === cur}"><small class="kind">${h(it.kind)}</small> <span class="lbl">${h(it.label)}</span> <small>${h(it.sub)}</small></li>`).join('')
      : '<li class="hint">찾은 것이 없습니다</li>';
  }

  function open() {
    box.hidden = false;
    input.value = '';
    cur = 0;
    render();
    input.focus();
    loadMore();
  }
  const close = () => (box.hidden = true);

  function pick(i) {
    const it = items[i];
    if (!it) return;
    close();
    if (it.stock) openStock(it.stock);
    else show(it.view, it.target);
  }

  input.addEventListener('input', () => {
    cur = 0;
    render();
  });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') cur = Math.min(items.length - 1, cur + 1);
    else if (e.key === 'ArrowUp') cur = Math.max(0, cur - 1);
    else if (e.key === 'Enter') return pick(cur);
    else if (e.key === 'Escape') return close();
    else return;
    e.preventDefault();
    render();
  });
  list.addEventListener('click', (e) => {
    const li = e.target.closest('[data-i]');
    if (li) pick(Number(li.dataset.i));
  });
  box.addEventListener('click', (e) => {
    if (e.target === box) close();
  });
  document.addEventListener('keydown', (e) => {
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName ?? '') || document.activeElement?.isContentEditable;
    if ((e.key === 'k' && (e.ctrlKey || e.metaKey)) || (e.key === '/' && !typing)) {
      e.preventDefault();
      box.hidden ? open() : close();
    }
  });
  return { open, close };
}
