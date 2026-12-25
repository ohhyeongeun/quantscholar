// 데이터 출처 탭: 공급자마다 무엇을 채우는지, 키가 필요한지, 공개 사이트에 쓰는지 보여 줍니다.
import { escapeHtml as h } from './format.js';

const USE = [
  ['public', '공개 사이트에 쓰는 출처'],
  ['personal', '내 컴퓨터(개인용 모드)에서만 쓰는 출처'],
  ['off', '약관 때문에 넣지 않은 출처']
];
const safe = (u) => (/^https:\/\//.test(u ?? '') ? u : null);

export function sourcesHtml(reg) {
  if (!reg?.providers?.length) return '<p class="hint">출처 목록이 아직 없습니다.</p>';
  const model = (m) => reg.models?.[m] ?? m;
  return USE.map(([use, title]) => {
    const rows = reg.providers.filter((p) => p.use === use);
    if (!rows.length) return '';
    return `<article class="card"><h2>${h(title)} <small>${rows.length}곳</small></h2><div class="table-wrap"><table class="data"><thead><tr><th>출처</th><th>채우는 자료</th><th class="hide-sm">키</th><th>조건</th></tr></thead><tbody>${rows
      .map(
        (p) => `<tr><td class="wrap">${safe(p.url) ? `<a href="${h(safe(p.url))}" target="_blank" rel="noopener noreferrer">${h(p.name)}</a>` : h(p.name)}</td>
        <td class="wrap"><small>${p.models.length ? p.models.map((m) => h(model(m))).join(', ') : '—'}</small></td>
        <td class="hide-sm"><small>${p.needsKey ? '필요' : '없음'}</small></td>
        <td class="wrap"><small>${h(p.license)}</small></td></tr>`
      )
      .join('')}</tbody></table></div></article>`;
  }).join('');
}

export function mountSources(el) {
  let loaded = false;
  el.innerHTML = `<div class="view-head"><h1>데이터 출처</h1><p class="hint">공급자마다 같은 모양(표준 모델)으로 바꿔 화면에 넘깁니다. 약관상 공개 사이트에 다시 보여 줄 수 있는 것만 공개 사이트에 씁니다. 해외 거래소 정리는 저장소의 docs/global-markets.md에 있습니다.</p></div><div id="src-body"></div>`;
  return async function onShow() {
    if (loaded) return;
    loaded = true;
    const r = await fetch('data/providers.json', { cache: 'no-cache' }).catch(() => null);
    el.querySelector('#src-body').innerHTML = sourcesHtml(r?.ok ? await r.json() : null);
  };
}
