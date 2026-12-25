# QuantScholar 워킹 페이퍼

**QuantScholar: 이용 조건을 지키는 공개 데이터 금융 대시보드의 설계와 구현**
(Working Paper v1.0, 2026-12-25, 소프트웨어 0.3.0, 커밋 `bbad2c9` 기준)

- 저자: 오현근 / Hyeon-Geun Oh (吳賢根)
- 소속: Department of Cadastral Science, Cheongju University, Cheongju, Republic of Korea
- ORCID: https://orcid.org/0009-0007-6327-2520

## 파일

| 파일 | 내용 |
| --- | --- |
| `paper.tex` | 원고 (LuaLaTeX, 한국어 본문과 영문 초록) |
| `references.bib` | 참고문헌 |
| `paper.pdf` | 빌드된 PDF |
| `scripts/validate.mjs` | 본문 표 3(엔진 수치 검증)을 다시 만드는 스크립트 |

## 빌드

TeX Live(LuaLaTeX, luatexko)와 Noto CJK 글꼴이 필요합니다.

```sh
cd paper
lualatex paper && bibtex paper && lualatex paper && lualatex paper
```

## 수치 재현

```sh
node paper/scripts/validate.mjs        # 표 3
npm test                               # 시험 98개
```

본문 표 2의 수집 결과는 GitHub Actions `update-data` 실행 51746494294(2026-12-25)의 기록과
그때 커밋된 `site/data/*.json`에서 가져왔습니다.

## 라이선스

원고와 PDF는 CC BY 4.0, `scripts/validate.mjs`는 저장소 코드와 같은 Apache-2.0입니다.
약관 판단은 프로젝트가 기록한 것이며 법률 검토가 아닙니다.
