# AGENTS.md — QuantScholar에서 일하는 AI 에이전트 공통 규칙

Antigravity(agy), Claude Code, Codex, GitHub Copilot 등 어떤 에이전트든 이 파일을 먼저 읽고 일합니다.
사람이 읽는 소개는 README.md, 화면 규범은 DESIGN.md, 발전 계획과 라이선스는 docs/roadmap.md에 있습니다.

## 프로젝트 한 줄

공개 데이터로 만든 한국·미국·세계 증시 대시보드와 퀀트 엔진. 의존성 없는 Node 22 ESM 정적 사이트(`site/`)이고,
GitHub Actions(update-data)가 평일마다 데이터를 받아 `site/data/`에 커밋하면 Pages가 배포합니다.

## 꼭 지킬 것

1. **의존성 추가 금지.** npm 패키지를 넣지 않습니다. 필요한 계산은 `site/js/quant/`에 직접 씁니다.
2. **약관이 허락한 데이터만 공개 사이트에.** 새 출처는 `src/providers/registry.mjs`에 `use`(public/personal/off)와 약관을 먼저 적습니다.
   재배포가 안 되는 시세(일본·중국·홍콩 거래소, Yahoo, Google 등)는 공개 사이트에 넣지 않고, 넣더라도 개인용 모드(`src/personal/adapters/`, 기본 꺼짐)에만 둡니다.
   약관을 어기는 스크래핑은 하지 않습니다. 정리는 docs/global-markets.md.
3. **남의 코드를 가져올 때 라이선스 확인.** Apache-2.0·MIT는 저작권 표시를 남기고 NOTICE에 출처를 적습니다.
   GPL·AGPL 코드(예: Fincept Terminal, Bloomberg causal-ts)는 가져오지 않고 아이디어만 참고합니다.
4. **키와 개인정보는 저장소에 넣지 않습니다.** API 키는 GitHub Secrets나 로컬 `personal.json`(무시 목록)에만 둡니다.
5. **화면 글은 쉬운 한국어.** 숫자 출처와 기준일을 화면에 함께 적습니다. 투자 권유처럼 보이는 문장은 쓰지 않습니다.
6. **보안:** 외부 값은 `escapeHtml`로 이스케이프하고, 링크는 https만 허용합니다. CSP는 `connect-src 'self'`라 브라우저에서 외부 API를 부르지 않습니다.
7. **시험:** 바꾼 기능마다 `tests/`에 시험을 더하고 `npm test`가 모두 통과해야 커밋합니다.

## 자주 쓰는 명령

```
npm test              # 시험 (node:test)
npm run build:demo    # 예시 데이터로 site/data 만들기 (키 없이)
npm run serve         # http://127.0.0.1:8080 에서 보기
npm run personal      # 개인용 모드 (docs/personal-mode.md)
npm run api           # 화면 + REST API + OpenBB 위젯 (127.0.0.1:6901)
npm run mcp           # MCP 서버 (표준 입출력)
npm run openapi       # src/api를 고친 뒤 site/openapi.json 다시 만들기
npm run build:research  # 기업 재무(SEC)와 논문(arXiv)만 다시 받기
npm run build:markets   # 세계 국채·대만 주식·선물옵션만 다시 받기 (키 없이)
node scripts/i18n-extract.mjs --missing   # 영어·중국어 사전에 아직 없는 화면 문구
```

## 구조

- `src/build.mjs` 데이터 빌더, `src/providers/` 출처별 받아오기, `src/lib/` 가공
- `site/js/app.js` 탭 연결, `site/js/*-view.js` 탭별 화면, `site/js/quant/` 계산 엔진(브라우저·Node 공용)
- 화면 언어: `site/js/lang.js`(한국어·영어·중국어 간체, 고른 언어는 `qs-lang`에 기억), `site/js/i18n-dom.js`가 그린 뒤 글자를 옮깁니다. 사전은 `site/js/i18n/en.js`, `zh.js`이고 키는 한국어 원문입니다. 화면 문구를 새로 쓰면 두 사전에 같은 키로 넣습니다(`tests/i18n.test.mjs`가 맞는지 봅니다).
- `src/api/service.mjs`의 `ROUTES` 하나에서 REST·OpenAPI·MCP 도구가 모두 나옵니다. OpenBB 위젯은 `src/api/openbb.mjs`.
- 회사 이름 옮기기는 `site/js/i18n/names.js`, ETF 이름은 낱말 사전 `etf.js`, 질문 다듬기의 영어·중국어 단서는 `site/js/inquiry/cues.js`.
- `site/js/palette.js` 명령창 탭 코드(MKT, DAY, KRX, ECO, WLD, BND, TWN, RSK, OPT …). 새 탭을 만들면 여기와 `site/index.html`에 함께 넣습니다.

## 여러 에이전트가 함께 일할 때

- main에 바로 커밋하지 말고 `agent/<도구>-<주제>` 가지에서 일한 뒤 PR을 엽니다(예: `agent/agy-screener`).
- 시작 전에 `git pull`로 최신을 받고, 아래 "맡길 일"에서 하나를 골라 PR 제목에 번호를 적습니다.
- 같은 파일을 여러 에이전트가 동시에 고치지 않도록, 고를 때 이 파일의 해당 줄 끝에 `(진행: 도구 이름)`을 적어 커밋합니다.
- update-data 작업이 `site/data/`를 자주 커밋하므로 그 폴더는 손으로 고치지 않습니다.

## 맡길 일 (누구든 골라서)

1. **위험 한도 표시**: 위험 탭(`site/js/risk-view.js`)에 내가 정한 VaR·최대 낙폭 한도를 넣으면 넘었을 때 표시. 한도는 localStorage에만.
2. **조건부 예측(VAR)**: `site/js/quant/forecast.js` 옆에 두 지표를 함께 쓰는 VAR(1) 모형과 "이 지표의 앞날을 내가 정하면" 조건부 예측. BIS BISTRO의 조건부 예측 개념 참고(코드는 가져오지 않음).
3. **한국 기업 재무**: OpenDART(무료 키)로 `기업 가치`에 한국 기업 더하기. 재배포 조건을 먼저 확인하고 `registry.mjs`에 적기.
4. **화면 점검**: 휴대폰 너비(390px)에서 모든 탭을 열어 보고 넘치는 표·글자를 고치기. DESIGN.md 규칙대로.
5. **코스피200 선물·옵션**: 공공데이터포털 파생상품시세정보(15094802, 공공누리 제1유형)로 `선물·옵션`에 한국 만기 더하기. 활용 신청한 키로 실제 응답의 종목 이름 형식을 먼저 확인하기.
