// 세계 탭의 환율(유럽중앙은행)과 미국에 상장된 세계 기업 종가(SEC, 늦게 나오는 자료)
import { dir, escapeHtml as h, pct, sparkPath, ymdLabel } from './format.js';
import { fmtNum } from './chart.js';

const spark = (xs, d) => {
  const path = sparkPath(xs, 100, 24);
  return path ? `<svg class="spark ${d}" viewBox="0 0 100 24" preserveAspectRatio="none" aria-hidden="true"><path d="${path}" /></svg>` : '';
};
const move = (v) => (v == null ? '–' : `<span class="${dir(v * 100)}">${pct(v * 100)}</span>`);

export function fxHtml(fx) {
  if (!fx?.items?.length) return '';
  return `<article class="card gap"><h2>환율 <small>${h(ymdLabel(fx.date))} 기준</small></h2>
    <p class="hint">유럽중앙은행이 하루 한 번 내는 유로 환율 둘을 나눠, 외화가 몇 원인지 계산한 값입니다. 은행에서 바꿀 때의 환율과는 다릅니다.</p>
    <div class="table-wrap tall"><table class="data"><thead><tr><th>통화</th><th class="num">원</th><th class="num">전날보다</th><th class="num hide-sm">20일 전보다</th><th class="hide-sm">최근 60일</th></tr></thead><tbody>${fx.items
      .map((x) => `<tr><td><b>${h(x.name)}</b> <small>${x.unit === 1 ? '' : `${x.unit} `}${h(x.code)}</small></td><td class="num">${fmtNum(x.krw, 2)}</td><td class="num">${move(x.change)}</td><td class="num hide-sm">${move(x.change20)}</td><td class="hide-sm">${spark(x.spark, dir((x.change20 ?? 0) * 100))}</td></tr>`)
      .join('')}</tbody></table></div>
    <p class="cite">출처: <a href="https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html" target="_blank" rel="noopener noreferrer">European Central Bank</a>. 원화 값은 이 사이트가 계산했습니다.</p></article>`;
}

/** nameOf: 나라 코드 → 화면 이름 */
export function usListedHtml(d, nameOf = (c) => c) {
  if (!d?.items?.length) return '';
  return `<article class="card gap"><h2>미국에 상장된 세계 기업 <small>${h(ymdLabel(d.date))} 종가까지</small></h2>
    <p class="hint">2주에서 한 달쯤 늦은 종가입니다. 미국 증권거래위원회(SEC)의 결제 불이행 자료에 적힌 값이라 날이 비거나 다른 곳의 종가와 다를 수 있습니다.</p>
    <div class="table-wrap tall"><table class="data"><thead><tr><th>회사</th><th class="hide-sm">나라</th><th class="num">종가 (달러)</th><th class="num">기간 동안</th><th class="num">날짜</th><th class="hide-sm">흐름</th></tr></thead><tbody>${d.items
      .map((x) => `<tr><td class="wrap"><b data-noi18n>${h(x.name)}</b> <small>${h(x.ticker)}</small></td><td class="hide-sm">${h(nameOf(x.country))}</td><td class="num">${fmtNum(x.close, 2)}</td><td class="num">${move(x.change)}</td><td class="num"><small>${h(ymdLabel(x.date))}</small></td><td class="hide-sm">${spark(x.spark, dir((x.change ?? 0) * 100))}</td></tr>`)
      .join('')}</tbody></table></div>
    <p class="cite">출처: <a href="https://www.sec.gov/data-research/sec-markets-data/fails-deliver-data" target="_blank" rel="noopener noreferrer">U.S. Securities and Exchange Commission, Fails-to-Deliver Data</a></p></article>`;
}
