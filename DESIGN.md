# QuantScholar 디자인 규범

이 문서는 화면을 만들 때 지킬 규칙과, 그 규칙을 어디서 배웠는지를 적어 둡니다.
값은 `design-tokens.json` 한 곳에만 두고, `npm run tokens`가 `site/tokens.css`를 만듭니다.
CSS에서는 색·간격·글자 크기를 직접 쓰지 말고 토큰(`var(--space-200)` 등)을 씁니다. 시험(`npm test`)이 두 파일이 같은지 확인합니다.

## 한 줄 요약

숫자를 오래 보는 화면이므로 **조용하고 촘촘하되, 무엇이 중요한지는 간격과 크기로 바로 보이게** 합니다.
장식보다 정렬, 색보다 간격, 새 모양보다 익숙한 모양을 씁니다.

## 원칙

1. **가까우면 한 묶음.** 관련된 것은 좁게(2–8px), 다른 묶음 사이는 넓게(24px 이상) 둡니다. 선을 긋기 전에 간격으로 먼저 나눕니다. (Atlassian, Fluent 2, Carbon)
2. **4·8 리듬.** 간격은 2, 4, 6, 8, 12, 16, 20, 24, 32, 40, 48, 64px 계단만 씁니다. 그 사이 값은 쓰지 않습니다. (Fluent 2의 4px 단위, Ant Design의 8px 단위, Carbon 간격 계단)
3. **중요한 것이 먼저, 위·왼쪽에.** 화면마다 제목과 한 줄 설명을 먼저 두고, 표·차트는 그 아래에 둡니다. 숫자는 오른쪽 정렬, 글은 왼쪽 정렬. (Apple HIG Layout, Fluent 2)
4. **조금씩 펼치기.** 목록은 40–60줄만 보이고 "더 보기"로 늘립니다. 상세는 줄을 고르면 옆(넓은 화면)이나 위(좁은 화면)에 열립니다. (Apple HIG의 progressive disclosure)
5. **화면 크기가 바뀌어도 기능은 같게.** 좁은 화면에서는 덜 중요한 열만 숨기고, 기능은 빼지 않습니다. 기준 너비는 600 / 900 / 1200px입니다. (Material 3 window size class, Fluent 2 breakpoints)
6. **누를 곳은 44px.** 탭·버튼·칩의 높이는 최소 44px(입력칸 40px)입니다. 키보드로 모든 것을 고를 수 있고, 초점 테두리를 지우지 않습니다. (Apple HIG, Fluent 2, KRDS 디지털 포용)
7. **색은 뜻이 있을 때만.** 한국 관례대로 오름은 빨강, 내림은 파랑입니다. 색만으로 뜻을 전하지 않고 ▲▼ 기호나 부호를 함께 씁니다. 강조색은 하나(청록)만 쓰고, 지금 있는 메뉴에만 황동색 표시를 붙입니다. 미국식 색(오름 초록, 내림 빨강)은 화면 설정에서 고릅니다. (Carbon, KRDS 접근성)
8. **둥글기는 절제.** 작은 요소 4px, 버튼 6px, 카드 8px, 칩·알약 버튼만 완전히 둥글게 합니다. (KRDS의 "과한 둥글기 지양")
9. **글자는 숫자가 우선.** 글꼴은 Pretendard(SIL OFL 1.1)를 `site/fonts/`에 두고 씁니다. 글자 묶음을 92개로 나눠 화면에 나온 글자만 받습니다. 중국어는 기기의 글꼴(PingFang SC, Microsoft YaHei, Noto Sans SC)을 씁니다. 숫자에는 고정폭 숫자(`tabular-nums`)를 씁니다. 한국어 줄바꿈은 낱말 단위(`word-break: keep-all`). 본문 1rem, 표 0.875rem, 제목은 1.375–1.75rem. 굵기는 400·500·700 세 가지만.
10. **출처는 화면 안에.** 모든 표·차트 아래에 자료 출처와 이용 조건을 작게 적습니다. 출처 표시는 디자인의 일부입니다.
11. **움직임은 최소.** 화면 전환 애니메이션을 두지 않고, `prefers-reduced-motion`을 존중합니다.
12. **다크 모드.** 같은 토큰 이름에 밝은·어두운 값을 둬서 시스템 설정을 따르고, 화면 설정에서 고정할 수도 있습니다(`data-theme`).

## 토큰

| 묶음 | 이름 | 값 | 쓰는 곳 |
|---|---|---|---|
| 간격 | `--space-025` … `--space-800` | 2 · 4 · 6 · 8 · 12 · 16 · 20 · 24 · 32 · 40 · 48 · 64px | 025–100 요소 안, 150–300 요소 사이, 400–800 구역 사이 |
| 둥글기 | `--radius-sm/md/lg/pill` | 4 · 6 · 8 · 999px | 입력칸 / 버튼 / 카드 / 칩 |
| 글자 | `--fs-xs` … `--fs-2xl` | 0.75 – 1.75rem | 주석 / 표 / 본문 / 제목 |
| 줄 높이 | `--lh-tight/base` | 1.3 · 1.55 | 제목 / 본문 |
| 굵기 | `--fw-regular/medium/bold` | 400 · 500 · 700 | |
| 크기 | `--size-touch/control/content-max/rail/top` | 44px · 40px · 1320px · 212px · 56px | 누를 곳 / 입력칸 / 본문 최대 너비 / 메뉴 너비 / 머리줄 높이 |
| 기준 너비 | compact / medium / expanded | 600 · 900 · 1200px | 미디어 쿼리 |
| 색 | `--bg --surface --surface-sunken --text --text-subtle --border --accent --focus --up --down --flat --c1…--c6` | 밝은·어두운 두 벌 | 배경 / 카드 / 글 / 선 / 강조 / 오름·내림 / 차트 계열 |

차트 계열색 `--c1`…`--c6`은 서로 구별되고 밝은·어두운 배경 모두에서 읽히도록 골랐습니다. 여러 선을 그릴 때는 범례를 꼭 둡니다.

## 화면 구성

- **틀**: 머리줄과 메뉴는 짙은 청록 한 덩어리, 본문은 밝고 조용하게 둡니다.
- **머리글**: 서비스 이름, 갱신 시각, 검색, 언어, 화면 설정. 장식 그림 없음.
- **메뉴**: 1100px보다 넓으면 왼쪽 세로 메뉴로, 하는 일별로 묶고 명령창과 같은 세 글자 코드(MKT, VAL …)를 붙입니다. 좁으면 위쪽 가로 줄로 바뀌어 밀어 봅니다.
- **시세판**(`.strip`): 카드로 나누지 않고 한 판을 가는 선으로 나눕니다.
- **화면 머리**(`.view-head`): 제목 + 한 줄 설명 + 출처.
- **칩**(`.chip`): 분야·종류 고르기. 고른 칩은 채운 모양.
- **데이터 표**(`table.data`): 줄 높이 40px 이상, 숫자 오른쪽 정렬, 머리줄 눌러 정렬(`aria-sort`).
- **나눠 보기**(`.split`): 900px 이상에서 목록 | 상세, 그보다 좁으면 위아래.
- **차트**: 외부 라이브러리 없이 SVG. 가로 눈금 4개 안팎, 손가락·마우스 위치 값 표시(`.readout`).

## 참고한 곳

원리만 참고했고, 로고·그림·화면 디자인은 가져오지 않았습니다. 글꼴 파일은 Pretendard만 라이선스대로 넣었습니다. 각 디자인 시스템의 이름과 상표는 그 회사의 것입니다.

- IBM Carbon — Spacing: https://carbondesignsystem.com/elements/spacing/overview/
- Microsoft Fluent 2 — Layout: https://fluent2.microsoft.design/layout
- Atlassian Design System — Spacing: https://atlassian.design/foundations/spacing
- Ant Design — Layout: https://ant.design/docs/spec/layout
- Apple Human Interface Guidelines — Layout: https://developer.apple.com/design/human-interface-guidelines/layout
- Google Material 3 — Window size classes: https://m3.material.io/foundations/layout/applying-layout/window-size-classes , https://developer.android.com/develop/adaptive-apps/guides/use-window-size-classes
- 토스: https://toss.im — 큰 굵은 제목, 넉넉한 여백, 큰 둥글기의 카드, 채운 회색 알약 버튼
- 삼성전자: https://www.samsung.com/sec/ — 흑백 위주, 두 층 메뉴, 테두리 알약 버튼 옆 밑줄 글 링크, 자세한 그림 대체 글
- 범정부 디자인 시스템 KRDS: https://www.krds.go.kr/html/eng/utility/utility_01.html , https://github.com/KRDS-uiux/krds-uiux — 토큰 3단계(기본·의미·요소), 디지털 포용, 사용자 중심·간결·신뢰 원칙, 도움말을 placeholder로 대신하지 않기
- 국가정보원: https://www.nis.go.kr — 작업 환경에서 접속되지 않아 직접 보지 못했습니다. 정부 사이트가 따르는 KRDS로 대신했습니다.
