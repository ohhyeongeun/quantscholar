// 개발자 탭: REST API·OpenBB·MCP·Docker 연결 방법과 API 목록(site/openapi.json).
import { escapeHtml as h } from './format.js';

const MCP = `{
  "mcpServers": {
    "quantscholar": {
      "command": "node",
      "args": ["/path/to/quantscholar/src/mcp.mjs"]
    }
  }
}`;
const PY = `import requests
r = requests.get("http://127.0.0.1:6901/api/v1/equity/screener",
                 params={"market": "KOSPI", "change_min": 3, "limit": 20})
print(r.json())`;

export function apiTable(spec) {
  const rows = Object.entries(spec?.paths ?? {}).map(([path, { get }]) => ({ path, ...get }));
  return `<div class="table-wrap"><table class="data"><thead><tr><th>하는 일</th><th>주소</th><th class="hide-sm">입력</th></tr></thead><tbody>${rows
    .map((r) => `<tr><td class="wrap">${h(r.summary)}</td><td><code>${h(r.path)}</code></td><td class="wrap hide-sm">${r.parameters.map((p) => `<code title="${h(p.description)}">${h(p.name)}${p.required ? '*' : ''}</code>`).join(' ') || '–'}</td></tr>`)
    .join('')}</tbody></table></div>`;
}

export function mountDev(el) {
  let loaded = false;
  el.innerHTML = `<div class="view-head"><h1>개발자</h1><p class="hint">같은 자료와 계산을 다른 프로그램에서 쓰는 방법입니다. 서버는 내 컴퓨터에서만 열리고 키가 필요 없습니다. 설치할 패키지도 없습니다(Node 22 이상).</p></div>
    <div class="grid lab-grid">
      <article class="card"><h2>REST API 켜기</h2><pre><code>git clone https://github.com/ohhyeongeun/quantscholar
cd quantscholar
npm run api</code></pre><p>파이썬에서는 이렇게 부릅니다.</p><pre><code>${h(PY)}</code></pre></article>
      <article class="card"><h2>OpenBB Workspace에 연결</h2><p>API를 켠 뒤 OpenBB Workspace의 Apps에서 Connect backend를 누르고 아래 주소를 넣으면 시세·기업·논문 위젯이 생깁니다.</p><pre><code>http://127.0.0.1:6901</code></pre>
        <p>반대로 내 컴퓨터의 OpenBB 시세를 이 화면으로 가져오려면 개인용 모드 설정에서 openbb 어댑터를 켜세요.</p></article>
      <article class="card"><h2>AI 도구에 연결 (MCP)</h2><p>MCP를 지원하는 프로그램의 설정에 넣으면 시세 조회, 종목 고르기, 가치 계산을 도구로 씁니다.</p><pre><code>${h(MCP)}</code></pre></article>
      <article class="card"><h2>Docker로 켜기</h2><pre><code>docker build -t quantscholar .
docker run --rm -p 127.0.0.1:6901:6901 quantscholar</code></pre><p>계산 엔진만 쓰려면 브라우저나 Node에서 바로 불러옵니다.</p><pre><code>import { fcffValuation } from './site/js/quant/index.js'</code></pre></article>
    </div>
    <article class="card detail"><h2>API 목록</h2><div id="dev-api"></div><p class="cite"><a href="openapi.json">OpenAPI 3.1 문서 열기</a></p></article>`;
  return async function onShow() {
    if (loaded) return;
    loaded = true;
    const r = await fetch('openapi.json', { cache: 'no-cache' }).catch(() => null);
    el.querySelector('#dev-api').innerHTML = r?.ok ? apiTable(await r.json()) : '<p class="hint">목록을 읽지 못했습니다.</p>';
  };
}
