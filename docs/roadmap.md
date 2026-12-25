# OpenBB·Fincept Terminal을 참고한 발전 계획

2026-12-25 기준으로 두 프로젝트의 공개 저장소와 문서를 보고 정리했습니다.

## 라이선스

| 프로젝트 | 라이선스 | QuantScholar(Apache-2.0)에서 할 수 있는 것 |
|---|---|---|
| [OpenBB Open Data Platform](https://github.com/OpenBB-finance/OpenBB) v5 | Apache-2.0 ([안내](https://docs.openbb.co/odp/python/faqs/license)). v4 이전은 AGPL-3.0 | 같은 라이선스라 코드도 가져올 수 있습니다. 가져오면 원래 저작권 표시와 라이선스 문구를 남기고, 바꾼 곳을 적고, NOTICE에 출처를 씁니다. v4 이전(AGPL) 코드는 가져오지 않습니다. |
| [Fincept Terminal](https://github.com/Fincept-Corporation/FinceptTerminal) | AGPL-3.0-or-later | 기능과 화면 구성 아이디어만 참고합니다. 코드를 넣으면 QuantScholar 전체를 AGPL-3.0으로 바꿔야 합니다(Apache-2.0 코드는 AGPL 프로젝트에 넣을 수 있지만 반대는 안 됩니다). |

지금까지는 두 프로젝트 모두 **코드를 가져오지 않았고** 구조와 기능만 참고했습니다. OpenBB는 Python, Fincept는 C++/Qt라 이 저장소(의존성 없는 JavaScript)에 코드를 그대로 옮길 수도 없습니다.

## 이번에 넣은 것

- **표준 모델 + 공급자 목록** (OpenBB ODP 설계 참고): `src/providers/registry.mjs`. 공급자마다 채우는 자료(종목 시세, 지수, ETF, 경제 지표, 나라별 지표, 뉴스), 키 필요 여부, 공개 사이트 사용 여부, 약관을 한곳에 적고 "데이터 출처" 탭에 보여 줍니다.
- **명령창** (Fincept의 기능 코드 아이디어 참고): Ctrl+K 또는 `/`. 탭(MKT, KRX, ECO, WLD …), 종목, FRED 지표, 나라를 한 칸에서 찾아 엽니다.
- **나라별 증시**: 일본·중국·홍콩 등 12곳 (docs/global-markets.md).

## 다음 후보

1. **내 컴퓨터용 REST API** (OpenBB `openbb-api` 참고): `npm run personal` 서버에 `/api/v1/equity/quote` 같은 길을 만들어, 엑셀이나 다른 프로그램이 표준 모델 그대로 읽게 합니다. 127.0.0.1에서만 엽니다.
2. **AI 에이전트용 MCP 서버** (두 프로젝트 모두 제공): 같은 표준 모델을 도구로 내보냅니다. 키는 내 컴퓨터 밖으로 보내지 않습니다.
3. **포트폴리오·위험 화면** (Fincept PORT 참고): 관심 종목으로 수익률, 최대 낙폭, VaR를 보여 주고 내가 정한 한도를 넘으면 표시합니다. 계산은 이미 연구실 엔진에 있습니다.
4. **종목 고르기(스크리너)**: 한국거래소 전 종목에서 등락률·거래대금·시가총액 조건으로 거릅니다.
5. **위젯 배치 저장** (OpenBB Workspace 참고): 첫 화면의 칸 순서와 표시 여부를 내 브라우저에 저장합니다.

넣지 않을 것: 실거래 주문, 예측 시장, 시세 사이트 긁어 오기.
