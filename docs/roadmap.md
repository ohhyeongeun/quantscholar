# OpenBB·Fincept Terminal·BIS·BlackRock·Bloomberg를 참고한 발전 계획

2026-12-25 기준으로 두 프로젝트의 공개 저장소와 문서를 보고 정리했습니다.

## 라이선스

| 프로젝트 | 라이선스 | QuantScholar(Apache-2.0)에서 할 수 있는 것 |
|---|---|---|
| [OpenBB Open Data Platform](https://github.com/OpenBB-finance/OpenBB) v5 | Apache-2.0 ([안내](https://docs.openbb.co/odp/python/faqs/license)). v4 이전은 AGPL-3.0 | 같은 라이선스라 코드도 가져올 수 있습니다. 가져오면 원래 저작권 표시와 라이선스 문구를 남기고, 바꾼 곳을 적고, NOTICE에 출처를 씁니다. v4 이전(AGPL) 코드는 가져오지 않습니다. |
| [BIS BISTRO](https://github.com/bis-med-it/bistro) (국제결제은행 거시 예측 모형) | 저장소 Apache-2.0. 2026-05-11 보관(더 이상 고치지 않음)되었고 의존 패키지 보안 경고가 남아 있습니다. 학습된 가중치의 조건은 따로 확인이 필요합니다 | Python 트랜스포머라 이 저장소에서 돌릴 수 없고, 보관된 저장소의 의존성을 들이지 않으려고 코드를 쓰지 않았습니다. "어느 지표에나 쓰는 기본 예측 + 비교 기준" 개념만 참고했습니다. |
| [BlackRock 공개 저장소](https://github.com/blackrock) (aladdinsdk, lcso, HOLA 등) | Apache-2.0 | 알라딘 본체는 비공개 상용 제품입니다. aladdinsdk는 알라딘 고객 계정이 있어야 쓰는 도구라 우리에게 쓸모가 없고, lcso(Rust 최적화)와 HOLA(Python 하이퍼파라미터 탐색)는 언어가 달라 옮기지 않았습니다. 알라딘이 공개 자료에서 설명하는 기능 개념(보유 종목 전체 위험, 위험 기여도, 시나리오)만 참고했습니다. |
| [Bloomberg causal-ts](https://github.com/bloomberg/causal-ts) (시계열 인과 발견) | GPL-3.0 | 코드를 넣으면 QuantScholar도 GPL이 되어야 하므로 아이디어만 참고 대상으로 둡니다(아직 넣은 것 없음). |
| [Fincept Terminal](https://github.com/Fincept-Corporation/FinceptTerminal) | AGPL-3.0-or-later | 기능과 화면 구성 아이디어만 참고합니다. 코드를 넣으면 QuantScholar 전체를 AGPL-3.0으로 바꿔야 합니다(Apache-2.0 코드는 AGPL 프로젝트에 넣을 수 있지만 반대는 안 됩니다). |

지금까지는 위 프로젝트 모두 **코드를 가져오지 않았고** 구조와 기능만 참고했습니다. OpenBB는 Python, Fincept는 C++/Qt라 이 저장소(의존성 없는 JavaScript)에 코드를 그대로 옮길 수도 없습니다.

## 이번에 넣은 것

- **표준 모델 + 공급자 목록** (OpenBB ODP 설계 참고): `src/providers/registry.mjs`. 공급자마다 채우는 자료(종목 시세, 지수, ETF, 경제 지표, 나라별 지표, 뉴스), 키 필요 여부, 공개 사이트 사용 여부, 약관을 한곳에 적고 "데이터 출처" 탭에 보여 줍니다.
- **명령창** (Fincept의 기능 코드 아이디어 참고): Ctrl+K 또는 `/`. 탭(MKT, KRX, ECO, WLD …), 종목, FRED 지표, 나라를 한 칸에서 찾아 엽니다.
- **나라별 증시**: 일본·중국·홍콩 등 12곳 (docs/global-markets.md).
- **경제 지표 예측** (BIS BISTRO 개념 참고): `site/js/quant/forecast.js`. 지표 상세에서 "앞으로 예측해 보기"를 누르면 자기회귀 AR(p)를 AIC로 골라 앞으로 몇 칸과 80·95% 구간을 그립니다. 단위근이 있어 보이면 한 번 차분합니다. 지난 구간을 되짚어 "마지막 값 그대로" 예측과 오차를 비교해 이 지표에 쓸모가 있는지도 함께 보여 줍니다.
- **위험 한 장** (BlackRock 알라딘 개념 참고): `site/js/quant/riskdesk.js`, "위험" 탭. 보유 종목과 비중을 넣으면 지난 1년 종가로 연 변동성, 하루 VaR·CVaR, 최대 낙폭, 코스피 베타, 시장으로 설명 안 되는 위험, 종목별 위험 기여도, 코스피 -10%·-20%와 지난 1년 최악의 날 시나리오를 보여 줍니다. 자료는 시가총액 상위 60개 종목과 코스피의 1년 일별 종가(공공데이터포털)입니다.

- **REST API·OpenAPI·OpenBB 위젯** (OpenBB `openbb-api`와 Workspace 형식 참고): `src/api/`. 표준 모델 그대로 내보내고 OpenBB Workspace에 바로 붙습니다. 127.0.0.1에서만 엽니다.
- **MCP 서버**: `src/mcp.mjs`. REST API와 같은 목록을 AI 도구에 내보냅니다.
- **OpenBB 어댑터**: 내 컴퓨터의 `openbb-api` 시세를 개인용 모드에서 읽습니다.
- **종목 고르기, 첫 화면 배치 저장, 모의투자**: OpenBB Workspace와 Fincept의 기능 구성을 참고해 새로 썼습니다.
- **기업 가치와 논문**: SEC EDGAR 재무제표와 arXiv q-fin. 고전 논문 8편을 엔진으로 다시 계산합니다.
- **세계 채권·대만 주식·선물옵션**: 어떤 기관이 자료를 여는지는 OpenBB와 Fincept의 공급자 목록에서 단서를 얻고, 각 기관의 이용 조건을 읽은 뒤 `src/providers/sovereign.mjs`, `taiwan.mjs`를 새로 썼습니다. 두 프로젝트의 코드는 넣지 않았습니다.
- **최신 논문 모형**: arXiv q-fin 논문 일곱 편을 `site/js/quant/frontier-*.js`에 구현하고 논문 값과 대조합니다.
- **옵션 모형 열 가지와 전략 손익**: `site/js/quant/derivatives.js`, `pricers.js`. 논문과 교과서의 식으로 새로 썼습니다.

## 다음 후보

1. **위험 한도 표시** (Fincept PORT 참고): 위험 한 장에 내가 정한 한도(예: VaR 3%)를 넘으면 표시하고, 상위 60개 밖 종목도 넣을 수 있게 넓힙니다.
2. **조건부 예측** (BISTRO 참고): 금리 같은 다른 지표의 앞날을 내가 가정하면 그에 맞춰 예측이 바뀌는 VAR 모형.
3. **한국 기업 재무**: 금융감독원 OpenDART(무료 키 필요). 공개 사이트에 다시 보여 줄 수 있는지 약관부터 확인합니다.

넣지 않을 것: 실거래 주문, 예측 시장, 시세 사이트 긁어 오기.
