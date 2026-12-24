# QuantScholar

공개 데이터로 만든 **한국·미국 증시 대시보드와 뉴스 모음**, 그리고 금융 교과서의 기본 모형을 직접 구현한 **퀀트 연구 엔진**입니다. 설치할 것이 없는 정적 웹 페이지와, 데이터를 모으는 작은 Node 스크립트로 되어 있습니다.

> 숫자로 자동 계산한 정보입니다. 투자 권유가 아니며 투자 판단과 책임은 본인에게 있습니다.
> 이 프로젝트는 어떤 유료 증시 정보 서비스와도 관계가 없고, 그 이름·로고·문구·데이터를 쓰지 않습니다.

## 무엇이 들어 있나

**시장 한눈에**
- 코스피·코스닥·코스피200과 미국 대표 ETF(SPY, QQQ, DIA, IWM, SOXX, TLT, GLD, USO, EWY) 시세 띠와 작은 추세선
- 규칙으로 쓰는 시장 브리핑: 지수 등락, 오른 종목 비율, 강한 업종, 심리 한 줄
- 심리지수(0~100) 게이지와 네 요소 점수 ([계산식](docs/models.md#7-시장-화면의-심리지수-srclibanalyticsmjs))
- 시가총액 상위 200종목 등락 바둑판, 테마별 등락판(반도체·2차전지·자동차·바이오·인터넷·금융·방산·전력), 대형주 히트맵

**순위·뉴스·일정·관심 종목**
- 한국·미국 거래량, 거래대금, 상승률, 하락률, 시가총액 순위
- 언론사 RSS 모음: 제목 검색, 출처·테마 필터, 종목 이름 자동 꼬리표
- 경제 일정 (`config/calendar.json`에 직접 적는 방식)
- 관심 종목 (브라우저에만 저장)

**연구실 (퀀트 엔진)**
- 옵션: Black–Scholes–Merton, 그릭스, 내재변동성, 이항모형(유럽형·미국형), 몬테카를로
- 채권: 가격, 만기수익률, 맥컬리·수정 듀레이션, 볼록성, DV01, 수익률곡선 부트스트랩
- 기업가치: DCF, 2단계 배당할인, 고든 성장, 잔여이익, WACC
- 포트폴리오: 최소분산·접점 포트폴리오, 효율적 투자선 그림, CAPM 회귀, 샤프·소르티노·MDD
- 위험: 역사적·정규 VaR와 CVaR

수식과 가정, 참고한 교과서 주제는 [docs/models.md](docs/models.md)에 있습니다. 엔진은 `site/js/quant/`의 의존성 없는 ES 모듈이라 브라우저와 Node 양쪽에서 씁니다.

```js
import { bsmPrice, bondRisk, efficientFrontier } from './site/js/quant/index.js';
bsmPrice({ S: 100, K: 100, T: 1, r: 0.03, sigma: 0.2, type: 'call' }); // 9.4134…
```

## 바로 써 보기

Node 22 이상이 필요합니다. 설치할 패키지는 없습니다.

```bash
npm run build:demo   # 예시 데이터로 site/data/*.json 만들기 (네트워크 안 씀)
npm run serve        # http://127.0.0.1:8080
npm test             # 시험 28개
```

예시 데이터는 이름 뒤에 "(예시)"가 붙은 가짜 종목이고, 화면 위에 예시라는 띠가 뜹니다.

## 실제 데이터 쓰기

| 부분 | 출처 | 필요한 것 |
|---|---|---|
| 한국 종목·지수 (전 영업일 확정 종가) | [공공데이터포털 금융위원회 주식시세정보](https://www.data.go.kr/data/15094808/openapi.do), [지수시세정보](https://www.data.go.kr/data/15094807/openapi.do) | 무료 활용신청 후 받는 **일반 인증키(Decoding)** |
| 미국 ETF·종목 (일봉) | [Twelve Data](https://twelvedata.com) | 무료 API 키 (분당 8회, 하루 800회) |
| 뉴스 | `config/feeds.json`의 각 언론사 RSS | 없음. 제목·링크·시간만 저장하고 본문은 저장하지 않습니다 |

```bash
DATA_GO_KR_KEY=… TWELVE_DATA_KEY=… npm run build
```

키가 없거나 요청이 실패한 부분만 예시 데이터로 채우고, 나머지는 실제 데이터를 씁니다. 공공데이터포털 API는 서비스 버전이 바뀌면 주소가 달라질 수 있으니, 활용신청 화면의 요청 주소와 `config/sources.json`의 `stockEndpoint`·`indexEndpoint`가 같은지 확인하세요.

### GitHub Actions로 자동 갱신

`.github/workflows/update.yml`이 평일 한국 장 마감 뒤(16:30 KST)와 미국 장 마감 뒤(06:30 KST)에 데이터를 다시 만들어 `site/data/`에 커밋합니다. 저장소 **Settings → Secrets and variables → Actions**에 `DATA_GO_KR_KEY`, `TWELVE_DATA_KEY`를 넣으면 됩니다. 키가 없으면 예시 데이터로 돌아갑니다.

`site/` 폴더를 GitHub Pages나 아무 정적 호스팅에 올리면 웹으로 볼 수 있습니다 (`.github/workflows/pages.yml`).

## 폴더

```
config/          지수·테마·피드·일정 설정
src/build.mjs    데이터 모으기 → site/data/*.json
src/providers/   공공데이터포털, Twelve Data, 예시 데이터
src/lib/         RSS 파서, 순위·시장 폭·심리지수·브리핑 계산
site/            정적 웹 (index.html, js/app.js, js/lab.js)
site/js/quant/   퀀트 엔진
docs/models.md   모형 설명서
tests/           node:test 시험
```

## 라이선스

- 코드: [Apache License 2.0](LICENSE)
- 문서(`docs/`): [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)
- 시세와 뉴스는 각 제공처의 이용 조건을 따릅니다. 자세한 내용은 [NOTICE](NOTICE).

## 기여

이슈와 풀 리퀘스트를 환영합니다. 새 모형을 더할 때는 `tests/`에 알려진 값이나 서로 맞물리는 성질(예: 패리티, 수렴)로 시험을 함께 넣어 주세요.

---

## English summary

QuantScholar is a zero-dependency static dashboard for Korean and US markets built only on free/public data (data.go.kr, Twelve Data, publisher RSS headlines), plus a small quantitative finance engine in plain ES modules: Black–Scholes–Merton with Greeks and implied volatility, CRR binomial trees, Monte Carlo, bond pricing/duration/convexity and bootstrapping, Markowitz frontier and tangency portfolio, CAPM regression, DCF/DDM/residual income, and VaR/CVaR. Run `npm run build:demo && npm run serve`, and `npm test`. Code is Apache-2.0, docs are CC BY 4.0. Not investment advice.
