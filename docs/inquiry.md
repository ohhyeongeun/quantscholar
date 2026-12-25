# 질문 다듬기 (Reframe · Sharpen · 연구 점검)

막연한 질문을 그 분야의 전문 개념으로 바꾸고(Reframe), 전문가라면 더 확인할 것을 더해 깊게 만들고(Sharpen), 연구 질문이면 가진 자료로 그 개념을 실제로 잴 수 있는지 점검합니다. 화면은 웹의 **질문 다듬기** 탭, 엔진은 `site/js/inquiry/`입니다.

## 출처

이 기능은 아래 작업을 벤치마킹했습니다. 아이디어와 흐름을 빌렸고, 프롬프트 문구·코드·예시 표는 복사하지 않고 새로 썼습니다.

| 출처 | 무엇을 빌렸나 | 라이선스 (2026-12-25 확인) |
|---|---|---|
| Lauren Tan (poteto), **pstack**의 [`reframe`](https://github.com/cursor/plugins/blob/main/pstack/skills/reframe/SKILL.md) · [`sharpen`](https://github.com/cursor/plugins/blob/main/pstack/skills/sharpen/SKILL.md) 스킬 ([pstack](https://github.com/cursor/plugins/tree/main/pstack), [cursor/plugins](https://github.com/cursor/plugins)) | Reframe의 단계(문제 이름 붙이기 → 용어 가르치기 → 옆 학문 → 놓치기 쉬운 것 → 새 말로 다시 쓰기), Sharpen의 질문(최고 전문가라면 무엇을 더 확인할까, 원자료에 더 가까운 출처, 쓸 방법, 나와 AI 밖의 확인), "더 큰 일이 아니라 더 깊은 일" | cursor/plugins README의 License 절이 MIT라고 밝힘 (LICENSE 파일은 저장소에서 찾지 못함) |
| devninjadev, [**NinjaAssist**](https://github.com/devninjadev/NinjaAssist) 0.19.0 ([PR #13](https://github.com/devninjadev/NinjaAssist/pull/13)) | 두 단계를 투자 질문에 맞게 옮긴 것, 질문에 따라 쓸지 말지 자동으로 정하는 규칙(단순 조회는 건너뜀, 이미 정한 것은 다시 묻지 않음, 직접 부르기), "확인됨"과 "확인할 것"을 나누는 원칙 | 라이선스 표시를 찾지 못함 → 아이디어만 참고 |
| devninjadev, [**NinjaStudy**](https://github.com/devninjadev/NinjaStudy) 2.7.0 ([PR #10](https://github.com/devninjadev/NinjaStudy/pull/10)) | 연구 질문 점검 항목: 현상을 설명하는 학술 개념, 가진 자료로 잴 수 있는 변수, 질문과 분석 단위의 일치, 다른 설명, 결과가 바뀔 조건, 증거가 뒷받침하는 주장의 세기 | 라이선스 표시를 찾지 못함 → 아이디어만 참고 |
| 조선닌자핫토리, ["NinjaAssit, NinjaStudy 업데이트: 이제 모르는 걸 몰라도 됨"](https://arca.live/b/stock/193267042), 아카라이브 주식 채널, 2026-12-24 | 위 두 업데이트의 소개와 사용 예(폭락장 동조화, 금리 인하와 나스닥, OD 집계로는 개인 활동공간을 잴 수 없다는 예) | 게시글 |

라이선스 표시가 없는 저장소는 저작권자가 모든 권리를 가진 것으로 보고, 그 안의 글이나 코드를 옮기지 않았습니다. 개념 사전, 판단 규칙, 확인 항목, 화면은 QuantScholar가 직접 작성했으며 Apache-2.0(코드)·CC BY 4.0(이 문서)을 따릅니다.

## 원본과 다른 점

- 원본은 언어 모델이 매번 생각해 답하는 스킬입니다. 여기서는 언어 모델 없이 **규칙과 개념 사전**(`site/js/inquiry/concepts.js`)으로 동작합니다. 그래서 사전에 없는 분야는 잘 못 다룹니다.
- 원본 Reframe은 인용한 링크를 열어 그 용어가 정말 쓰이는지 확인하고, 확인 못 한 인용은 뺍니다. 이 앱은 브라우저에서 바깥 사이트를 읽지 않으므로 그 확인을 대신할 수 없습니다. 그래서 문헌은 **서지 정보만** 적고 모두 "원문 확인 필요"로 표시합니다. 대신 QuantScholar 안에서 바로 계산할 수 있는 개념은 "확인됨"에 계산할 곳을 적습니다.
- pstack의 두 스킬은 직접 부를 때만 동작합니다(`disable-model-invocation`). 자동 판단은 NinjaAssist가 더한 부분이고, 여기서도 자동 판단을 기본으로 두되 방식 선택으로 직접 부를 수 있습니다.

## 자동 판단 규칙 (`route`)

| 질문 | 예 | 개념 바꾸기 | 깊이 더하기 |
|---|---|---|---|
| 값 조회, 뜻 묻기 | 애플 주가 얼마야, PER이 뭐임 | 안 씀 | 안 씀 |
| 기간·지표가 정해진 계산 | 코스피 1년 MDD 계산 | 안 씀 | 안 씀 |
| 할 일이 정해진 분석 | 20일 이동평균 전략 백테스트 | 용어가 흐릴 때만 | 씀 |
| 판단이 필요한 두루뭉술한 질문 | 분산투자 제대로 된 건지, 금리 인하가 성장주에 좋을까, 반도체 업황 언제 돌아설지 | 씀 | 씀 |

질문 안에 이미 적은 기간·지표·방법·비교 대상·비용은 다시 묻지 않습니다(`specifiedParts`).

## 결과의 구성

1. **개념으로 바꾸기**: 질문이 가리킬 수 있는 문제 2~3개와 구별하는 표시, 용어 8~10개(쉬운 뜻, 재는 방법, 이 앱에서 계산되는지, 확인할 문헌), 옆 학문에서 빌릴 개념과 비유가 깨지는 곳, 놓치기 쉬운 것, 새 말로 다시 쓴 질문
2. **깊이 더하기**: 먼저 정할 것, 전문가라면 더 확인할 것, 원자료에 더 가까운 출처, 쓸 방법, 결론이 버티는지, 나와 AI 말고 다른 것으로 확인하는 방법
3. **연구 점검**(켜면): 가진 자료와 주장 단위를 고르면, 잴 수 있는 개념과 없는 개념, 생태학적 오류·MAUP 경고, 다른 설명, 결과가 바뀔 조건, 주장의 세기(기술 → 연관 → 예측 → 인과)
4. **확인된 것과 확인할 것**

## 함께 더한 계산 (`site/js/quant/downside.js`)

개념 사전이 "이 앱에서 계산"이라고 가리킬 수 있도록 다음 함수를 엔진에 더했습니다.

| 함수 | 개념 | 참고 |
|---|---|---|
| `downsideBeta(r, m, threshold)` | 하방 베타 | Bawa & Lindenberg (1977) |
| `captureRatios(r, m)` | 상승·하락 포착률 | Bacon (2008) |
| `timeUnderWater(values)` | 회복 기간 | Bacon (2008) |
| `conditionalCorrelation(a, b, m, q)` | 하락일 상관과 나머지 날 상관 | Ang & Chen (2002), Longin & Solnik (2001) |
| `lowerTailDependence(a, b, q)` | 하방 꼬리 의존성의 경험적 추정 P(A 하위 q \| B 하위 q) | Joe (1997) |
| `effectiveNumber(w)` | 유효 종목 수(비중 제곱합의 역수) | Meucci (2009)의 단순판 |
| `diversificationRatio(w, Σ)` | 분산 비율 Σwᵢσᵢ/σₚ | Choueifaty & Coignard (2008) |
| `riskShares(w, Σ)` | 위험 기여 비중 | Maillard, Roncalli & Teïletche (2010) |
| `eventStudy(r, m, events, opts)` | 시장모형 사건 연구, 평균 CAR과 t값 | MacKinlay (1997) |

가정: 조건부 상관은 변동성 차이를 보정하지 않습니다(Forbes–Rigobon 보정은 하지 않음). 사건 연구의 t값은 사건끼리 독립이라는 가정의 단순 t값이고, 사건 창이 겹치면 과대평가됩니다.
