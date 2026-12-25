# QuantScholar

공개 데이터로 만든 **한국·미국 증시 대시보드와 뉴스 모음**, 금융 교과서와 실무에서 쓰는 기법을 직접 구현한 **퀀트 연구 엔진**, 정보 분석의 사실 검증 절차를 옮긴 **검증실**, 막연한 질문을 전문 개념과 확인 항목으로 바꾸는 **질문 다듬기**입니다. 설치할 것이 없는 정적 웹 페이지와, 데이터를 모으는 작은 Node 스크립트로 되어 있습니다.

> 숫자로 자동 계산한 정보입니다. 투자 권유가 아니며 투자 판단과 책임은 본인에게 있습니다.
> 이 프로젝트는 어떤 유료 증시 정보 서비스와도 관계가 없고, 그 이름·로고·문구·데이터를 쓰지 않습니다.

## 무엇이 들어 있나

**시장 한눈에**
- 코스피·코스닥·코스피200과 미국 대표 ETF(SPY, QQQ, DIA, IWM, SOXX, TLT, GLD, USO, EWY) 시세 띠와 작은 추세선
- 규칙으로 쓰는 시장 브리핑: 지수 등락, 오른 종목 비율, 강한 업종, 심리 한 줄
- 심리지수(0 공포 ~ 100 탐욕) 게이지와 네 요소 점수 ([계산식](docs/models.md#7-시장-화면의-심리지수-srclibanalyticsmjs))
- 시가총액 상위 200종목 등락 바둑판, 테마별 등락판(반도체·2차전지·자동차·바이오·인터넷·금융·방산·전력), 대형주 히트맵

**시장 보고서**
- 날짜를 고르면 그날의 지수, 업종, 많이 움직인 큰 종목, 거래대금, 테마, 국고채 금리, 환율, 뉴스 제목을 한 장으로 봅니다. 자동 갱신 때마다 쌓이고, 시세가 다음 영업일에 나오므로 보고서도 하루 늦게 생깁니다.
- 저장된 보고서가 없는 지난 1년은 시가총액 상위 60종목과 코스피 종가로 간단히 계산합니다. 시장이 움직인 까닭은 자동으로 적지 않습니다.

**한국거래소**
- 공공데이터포털 금융위원회 자료로 코스피·코스닥 전 종목, 주가·채권·파생 지수, ETF·ETN·ELW 전 종목 시세를 표로 봅니다. 머리줄을 눌러 정렬하고 이름·코드로 찾습니다.
- 한국거래소 정보데이터시스템과 KRX Open API는 약관상 제3자 제공·재배포가 막혀 있어 쓰지 않습니다.

**경제 지표 (FRED®)**
- 금리·국채·물가·고용·성장·통화·환율·주택·산업·심리 등 16개 분야에서 많이 보는 지표를 Actions가 미리 받아 둡니다. 분야를 고르거나 찾고, 줄을 누르면 긴 기간 차트와 출처가 나옵니다.
- 저작권 표시가 있는 시리즈는 공개 사이트에 싣지 않습니다(FRED 약관). FRED의 80만 개가 넘는 시리즈 전체는 개인용 모드에서 내 키로 찾아봅니다.

**세계**
- 세계은행 세계개발지표(CC BY 4.0)로 200여 나라의 성장률·물가·실업·무역·부채·인구 등 지표를 순위표, 나라 비교 차트, 나라별 요약으로 봅니다. 지표마다 라이선스를 확인해 CC BY 4.0인 것만 씁니다.

**세계 채권**
- 미국·일본·독일·노르웨이 국채 수익률 곡선을 재무부와 중앙은행에서 바로 받아 한 그림과 표로 비교합니다. 하루·한 달 변화, 장단기 금리 차이, 1년 흐름을 봅니다.
- 미국 국채 354종목(발행 잔액 기준) 가운데 하나를 골라 이론 가격, 수정 듀레이션, DV01, 곡선이 움직일 때 가격 변화를 계산합니다.
- 한국 채권은 공공데이터포털에서 채권시세정보를 활용 신청하면 표가 생깁니다.

**대만 주식**
- 대만증권거래소와 타이베이거래소의 보통주 전 종목(약 1,950개) 하루 시세, PER, PBR, 배당수익률. 이름·업종으로 찾고 정렬합니다.

**선물·옵션**
- 대만선물거래소가 공개한 지수옵션 결제가에서 선도가격, 금리, 행사가별 내재변동성과 델타를 구합니다. 결제가를 누르면 계산기에 그대로 들어갑니다.
- 옵션 모형 열 가지: 블랙–숄즈–머튼, 미국형(이항), Black-76, Garman–Kohlhagen, Bachelier, 디지털, 배리어, 아시아, Merton 점프, Heston. 금리는 위 국채 곡선에서 만기에 맞춰 가져올 수 있습니다.
- 스트래들·스프레드·콘도르 같은 전략의 만기 손익, 손익분기점, 최대 이익과 손실. 선물 이론가와 베타 헤지 계약 수.

**종목 고르기**
- 한국거래소 전 종목을 등락률·종가·거래대금·시가총액·회전율 조건으로 거르고 CSV로 받습니다. 조건은 브라우저에 기억합니다.

**기업 가치 (SEC EDGAR)**
- 미국 26개 기업(`config/companies.json`)의 최근 8년 재무제표를 공시에서 바로 받습니다. 숫자를 누르면 원문 공시가 열립니다.
- 현금흐름할인(FCFF DCF)으로 주당 가치를 구합니다. 모든 가정을 바꿀 수 있고, 민감도 표와 몬테카를로 90%·50% 범위, 주가를 넣으면 필요한 성장률을 거꾸로 푸는 계산이 함께 나옵니다. 미국 주가는 무료로 다시 보여 줄 수 있는 출처가 없어 직접 넣습니다.

**논문 (arXiv q-fin)**
- 계량금융 8개 분야의 새 논문을 모아 검색합니다.
- 최신 논문 모형: 2026년 12월 arXiv 논문 일곱 편(변동성 스왑, 바실리에 SSVI, 버뮤다 풋 상한, 경계까지의 거리, 자산배분의 열역학, 위험 척도별 위험 예산, 비트코인 준비금 우선주)의 식을 직접 구현해 사이트 자료로 계산합니다. 논문에 실린 숫자와의 대조표를 함께 보여 줍니다.
- 고전 재현: 블랙–숄즈(1973)부터 위험균형(2010)까지 8편의 핵심 결과를 브라우저에서 바로 다시 계산해 맞는지 보여 줍니다.

**모의투자**
- 가상 현금 1,000만 원으로 공개 종가에 사고파는 연습입니다. 수수료와 거래세를 빼고, 장부는 브라우저에만 저장합니다. 실제 주문 기능은 없습니다.

**언어와 화면**
- 한국어·영어·중국어 간체. 주요 회사와 ETF 이름도 옮깁니다. 사전에 없는 종목은 한국어 이름과 코드로 나오고, 뉴스 제목은 번역하지 않고 그 언어로 쓰인 기사를 먼저 보여 줍니다. 질문 다듬기는 영어·중국어 질문도 알아듣습니다.
- 밝게·어둡게, 등락 색(한국식·미국식), 첫 화면 칸 순서와 표시 여부를 고를 수 있습니다.

**순위·뉴스·일정·관심 종목**
- 한국·미국 거래량, 거래대금, 상승률, 하락률, 시가총액 순위
- 언론사 RSS 모음: 제목 검색, 출처·테마 필터, 종목 이름 자동 꼬리표
- 교차 보도 표시: 같은 소식을 독립된 매체 몇 곳이 전했는지 (`한 곳만 보도`, `2개 매체`, `3개 이상`), 여러 매체가 함께 전한 소식 모음
- 경제 일정 (`config/calendar.json`에 직접 적는 방식)
- 관심 종목 (브라우저에만 저장)

**연구실 (퀀트 엔진)**
- 옵션: Black–Scholes–Merton, 그릭스, 내재변동성, 이항모형(유럽형·미국형), 몬테카를로
- 채권: 가격, 만기수익률, 맥컬리·수정 듀레이션, 볼록성, DV01, 수익률곡선 부트스트랩
- 기업가치: DCF, 2단계 배당할인, 고든 성장, 잔여이익, WACC
- 포트폴리오: 최소분산·접점 포트폴리오, 효율적 투자선 그림, CAPM 회귀, 샤프·소르티노·MDD
- 자산배분: 위험균형(위험 기여도 같게), 변동성 역가중, 공매도 없는 최소분산, 블랙–리터만, 켈리 비율
- 통계·시계열: 왜도·첨도, 자크–베라, OLS(뉴이–웨스트 표준오차), 스피어만, 륭–박스, ADF 단위근 검정과 평균회귀 반감기, EWMA, GARCH(1,1) 최우추정과 변동성 예측
- 백테스트: 이동평균 교차, 시계열 모멘텀, 볼린저 평균회귀, 변동성 목표 전략; 거래비용, 미래 정보 차단, 회전율, 워크포워드(표본 밖) 검증
- 팩터: 윈저화·표준화, 분위 포트폴리오, IC·IC IR, 롱숏 수익과 t값, 다요인 회귀
- 선물·헤지: 보유비용 선도가격, 환율 선도, 블랙76, 최소분산 헤지비율, 베타 헤지 계약 수
- 위험: 역사적·정규·코니시–피셔·몬테카를로 VaR, CVaR, 구성요소 VaR, 스트레스 시험
- 하방 위험·동조화: 하방 베타, 상승·하락 포착률, 회복 기간, 하락일 조건부 상관, 하방 꼬리 의존성, 유효 종목 수, 분산 비율, 사건 연구
- 연구실 화면의 "자료 분석·백테스트" 카드에 종가를 붙여 넣으면 위 검정·VaR·전략 성과를 한꺼번에 봅니다

**검증실 (정보 사실 검증)**

투자 판단을 흔드는 소문·보도·공시를 정보 분석에서 쓰는 절차로 따져 봅니다. 입력은 브라우저에만 저장됩니다.
- 출처·정보 따로 평가: NATO 정보 교리의 Admiralty 체계(출처 신뢰도 A~F, 정보 신빙성 1~6)
- 주장 검증: 보고마다 출처 등급·1차 원천·입장을 적으면 베이즈 방식으로 확률을 고칩니다. 같은 1차 원천을 되풀이한 보도(순환 보고)는 한 번만 세고, 단일 출처·오래된 정보·뒷받침과 반박의 충돌·약한 출처만의 뒷받침을 경고합니다
- 경쟁가설 분석(ACH): Heuer의 방법대로 "가장 많이 뒷받침된" 가설이 아니라 "가장 덜 반박된" 가설을 고르고, 진단력 없는 증거와 결론을 뒤집을 수 있는 핵심 증거를 표시합니다
- 확률 표현: 미국 ODNI 분석 기준(ICD 203)의 7단계 표현과 판단 근거의 단단함을 따로 보여 줍니다
- 판단 점검표: 확증 편향, 기준점 효과, 거울 이미지, 집단사고, 기만 가능성, 기저율 무시, 핵심 가정

**질문 다듬기 (Reframe · Sharpen)**

"폭락장엔 왜 다 같이 떨어지지?" 같은 질문을 조건부 상관, 하방 꼬리 의존성, 유동성 악순환 같은 전문 용어로 바꾸고(Reframe), 전문가라면 더 확인할 것(원자료에 가까운 출처, 쓸 방법, 결론이 버티는지, 바깥 확인)을 더합니다(Sharpen). 단순 조회는 건너뛰고 판단이 필요한 질문에만 쓰도록 자동으로 정합니다. 연구 점검을 켜면 가진 자료로 그 개념을 잴 수 있는지, 분석 단위가 주장과 맞는지(생태학적 오류, MAUP), 다른 설명과 주장의 세기를 봅니다. 결과는 "확인됨"과 "확인할 것"으로 나눠 보여 줍니다. 설명은 [docs/inquiry.md](docs/inquiry.md).

> 출처: 이 기능은 Lauren Tan(poteto)의 [pstack](https://github.com/cursor/plugins/tree/main/pstack) [`reframe`](https://github.com/cursor/plugins/blob/main/pstack/skills/reframe/SKILL.md)·[`sharpen`](https://github.com/cursor/plugins/blob/main/pstack/skills/sharpen/SKILL.md) 스킬(MIT)과, 이를 투자·연구용으로 옮긴 devninjadev의 [NinjaAssist](https://github.com/devninjadev/NinjaAssist)·[NinjaStudy](https://github.com/devninjadev/NinjaStudy), 그리고 이를 소개한 [아카라이브 글](https://arca.live/b/stock/193267042)(조선닌자핫토리, 2026-12-24)을 벤치마킹했습니다. 아이디어만 빌렸고 프롬프트나 코드는 복사하지 않았습니다.

수식과 가정, 참고한 교과서 주제는 [docs/models.md](docs/models.md)에 있습니다. 엔진은 `site/js/quant/`의 의존성 없는 ES 모듈이라 브라우저와 Node 양쪽에서 씁니다.

```js
import { bsmPrice, bondRisk, efficientFrontier } from './site/js/quant/index.js';
bsmPrice({ S: 100, K: 100, T: 1, r: 0.03, sigma: 0.2, type: 'call' }); // 9.4134…
```

## 다른 프로그램과 잇기

```bash
npm run api          # http://127.0.0.1:6901 에서 화면, REST API, OpenBB 위젯을 함께 엽니다
```

| 잇는 곳 | 방법 |
|---|---|
| REST API | `/api/v1/…`. 목록은 `/openapi.json` 또는 사이트의 "개발자" 탭 |
| [OpenBB Workspace](https://pro.openbb.co) | Apps → Connect backend에 `http://127.0.0.1:6901`. 위젯 11개와 앱 하나가 생깁니다 |
| OpenBB Open Data Platform | 반대로 내 컴퓨터의 `openbb-api` 시세를 읽으려면 개인용 모드의 `openbb` 어댑터 ([docs/personal-mode.md](docs/personal-mode.md)) |
| MCP를 쓰는 AI 도구 | `node src/mcp.mjs`를 표준 입출력 서버로 등록 |
| Docker | `docker build -t quantscholar . && docker run --rm -p 127.0.0.1:6901:6901 quantscholar` |

API는 저장소에 든 공개 자료만 내보내고 키나 개인용 시세는 읽지 않습니다. 기본으로 내 컴퓨터에서만 열립니다.

## 바로 써 보기

Node 22 이상이 필요합니다. 설치할 패키지는 없습니다.

```bash
npm run build:demo   # 예시 데이터로 site/data/*.json 만들기 (네트워크 안 씀)
npm run serve        # http://127.0.0.1:8080
npm test             # 시험 197개
```

예시 데이터는 이름 뒤에 "(예시)"가 붙은 가짜 종목이고, 화면 위에 예시라는 띠가 뜹니다.

## 실제 데이터 쓰기

| 부분 | 출처 | 필요한 것 |
|---|---|---|
| 한국 종목·지수 (전 영업일 확정 종가) | [공공데이터포털 금융위원회 주식시세정보](https://www.data.go.kr/data/15094808/openapi.do), [지수시세정보](https://www.data.go.kr/data/15094807/openapi.do) | 무료 활용신청 후 받는 **일반 인증키(Decoding)** |
| 미국 시장 (국내 상장 미국 지수 ETF, 원화) | [공공데이터포털 금융위원회 증권상품시세정보](https://www.data.go.kr/data/15094806/openapi.do) | 위와 같은 인증키, 활용신청 따로. 공공누리 제1유형(출처표시) |
| 미국 경제 지표 (기준금리, 국채 금리, 원/달러, 물가, 실업률 등) | [FRED®](https://fred.stlouisfed.org/) (세인트루이스 연준) | 무료 [FRED API 키](https://fred.stlouisfed.org/docs/api/api_key.html). 저작권 표시가 있는 시리즈(S&P 500 등)는 빌드가 자동으로 뺍니다 |
| 미국 ETF·종목 (선택) | [Twelve Data](https://twelvedata.com) | 무료 요금제는 내부·비표시 용도만 허용해 공개 사이트에는 쓸 수 없습니다. 표시 라이선스가 있을 때만 `TWELVE_DATA_KEY`를 넣으세요. |
| 미국 기업 재무 | [SEC EDGAR](https://www.sec.gov/edgar/search/) XBRL | 없음. `SEC_USER_AGENT`로 연락처를 밝힐 수 있습니다 |
| 논문 | [arXiv API](https://info.arxiv.org/help/api/index.html) | 없음. 제목·저자·초록만 저장하고 본문은 링크합니다 |
| 나라별 국채 금리, 미국 국채 목록 | [미국 재무부](https://home.treasury.gov/resource-center/data-chart-center/interest-rates/TextView?type=daily_treasury_yield_curve), [Fiscal Data](https://fiscaldata.treasury.gov/datasets/monthly-statement-public-debt/), [일본 재무성](https://www.mof.go.jp/english/policy/jgbs/reference/interest_rate/index.htm), [분데스방크](https://www.bundesbank.de/en/statistics/money-and-capital-markets/interest-rates-and-yields), [노르웨이 중앙은행](https://www.norges-bank.no/en/topics/Statistics/Interest-rates/) | 없음 |
| 대만 주식, 지수 선물·옵션 | 대만 정부 데이터 포털 [11549](https://data.gov.tw/dataset/11549), [11370](https://data.gov.tw/dataset/11370), [11319](https://data.gov.tw/dataset/11319), [11320](https://data.gov.tw/dataset/11320), [11321](https://data.gov.tw/dataset/11321) | 없음. 출처 표시 |
| 환율 29개 통화 | [유럽중앙은행](https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html) 기준환율 | 없음 |
| 미국 상장 세계 기업 종가 (선택, 2주~한 달 늦음) | [SEC 결제 불이행 자료](https://www.sec.gov/data-research/sec-markets-data/fails-deliver-data) | `SEC_USER_AGENT`("이름 연락처"). SEC가 연락처 없는 자동 접속을 막습니다 |
| 한국 채권 (선택) | [공공데이터포털 금융위원회 채권시세정보](https://www.data.go.kr/data/15094784/openapi.do) | 한국 종목과 같은 인증키, 활용신청 따로 |
| 뉴스 | `config/feeds.json`의 각 언론사 RSS | 없음. 제목·링크·시간만 저장하고 본문은 저장하지 않습니다 |

```bash
DATA_GO_KR_KEY=… FRED_API_KEY=… npm run build
```

키가 없거나 요청이 실패한 부분만 예시 데이터로 채우고, 나머지는 실제 데이터를 씁니다. 공공데이터포털 API는 서비스 버전이 바뀌면 주소가 달라질 수 있으니, 활용신청 화면의 요청 주소와 `config/sources.json`의 `stockEndpoints`·`indexEndpoints` 후보 목록에 들어 있는지 확인하세요. 목록의 주소를 앞에서부터 시험해 "서비스 없음"이 아닌 첫 주소를 씁니다.

### GitHub Actions로 자동 갱신

`.github/workflows/update.yml`이 평일 한국 장 마감 뒤(16:30 KST)와 미국 장 마감 뒤(06:30 KST)에 데이터를 다시 만들어 `site/data/`에 커밋합니다. 저장소 **Settings → Secrets and variables → Actions**에 `DATA_GO_KR_KEY`와 `FRED_API_KEY`를 넣으면 됩니다. 공공데이터포털 키 하나로 한국 시세와 미국 칸(국내 상장 미국 지수 ETF)을 함께 받습니다. 미국 칸은 원화 가격이라 환율이 섞여 미국 지수와 똑같이 움직이지 않습니다. 키가 없으면 예시 데이터로 돌아갑니다.

`site/` 폴더를 GitHub Pages나 아무 정적 호스팅에 올리면 웹으로 볼 수 있습니다. GitHub Pages는 저장소에서 한 번만 켜면 됩니다.

1. 저장소를 공개로 둡니다 (무료 요금제의 비공개 저장소는 Pages를 쓸 수 없습니다).
2. Settings → Pages → Build and deployment → Source를 **GitHub Actions**로 고릅니다.
3. Actions 탭에서 **pages** 작업을 한 번 돌립니다(Run workflow). 이후에는 화면이 바뀌거나 데이터가 갱신될 때마다 자동으로 다시 올라갑니다.

사이트 주소는 `https://<계정>.github.io/quantscholar/`입니다. Pages를 켜기 전에는 pages 작업이 실패하지 않고 안내만 남깁니다.

### 개인용 모드 (내 컴퓨터에서만)

Ctrl+K(또는 `/`)를 누르면 명령창이 열려 탭·종목·경제 지표·나라를 한 칸에서 찾습니다. 출처마다 약관과 공개 여부는 "데이터 출처" 탭에 있습니다. "위험" 탭에서는 보유 종목과 비중으로 변동성·VaR·최대 낙폭·코스피 베타·종목별 위험 기여도를 보고, 경제 지표 상세에서는 "앞으로 예측해 보기"로 참고용 예측을 봅니다. OpenBB·Fincept Terminal·BIS·BlackRock·Bloomberg를 참고한 계획과 라이선스는 [docs/roadmap.md](docs/roadmap.md).

해외 거래소 시세는 출처별로 [docs/global-markets.md](docs/global-markets.md)에 정리했습니다. 세계 탭의 나라별 증시는 일본·중국·홍콩 등 대표 지수를 따르는 국내 상장 ETF 값입니다.

공개 사이트에 띄울 수 없는 출처(Finnhub 무료 요금제, J-Quants 일본 시세, 내 구글 시트의 `GOOGLEFINANCE` 값, 내가 만든 어댑터)는 `npm run personal`로 **내 컴퓨터 화면에서만** 볼 수 있습니다. 설정과 받은 값은 git에 올라가지 않는 `personal/` 폴더에만 두고, 공개 빌드와 GitHub Actions에서는 돌지 않습니다. **개인 용도 전용이며, 각 서비스의 이용 약관은 쓰는 사람이 직접 확인하고 지켜야 합니다.** 쓰는 법과 어댑터 만드는 형식은 [docs/personal-mode.md](docs/personal-mode.md)에 있습니다.

FRED 지표를 쓰면 화면 아래에 FRED 안내 문구와 약관 링크가 나옵니다. FRED API 약관이 요구하는 내용입니다.

개인용 설정에 FRED 키(`fred.key`)를 넣으면 "경제 지표" 탭에서 FRED 전체를 검색해 차트로 볼 수 있습니다. 키는 내 컴퓨터의 서버 안에만 있고 브라우저로 가지 않습니다.

### 디자인

화면 규칙과 참고한 디자인 시스템은 [DESIGN.md](DESIGN.md)에 있습니다. 색·간격·글자 크기 값은 `design-tokens.json` 한 곳에만 두고 `npm run tokens`로 `site/tokens.css`를 만듭니다.

## 폴더

```
config/          지수·테마·피드·일정 설정
src/build.mjs    데이터 모으기 → site/data/*.json
src/providers/   공공데이터포털(주식·지수·증권상품), FRED(대표 지표·분야별 목록), 세계은행, 각국 국채(sovereign), 대만(taiwan), 한국 채권(krbonds), Twelve Data(선택), 예시 데이터
src/personal/    개인용 모드 어댑터(Finnhub, 구글 시트, CSV)와 FRED 검색 중계기. 공개 빌드는 쓰지 않음
src/api/         REST API, OpenAPI, OpenBB 위젯 (npm run api)
src/mcp.mjs      MCP 서버
src/tokens.mjs   design-tokens.json → site/tokens.css
src/lib/         RSS 파서, 순위·시장 폭·심리지수·브리핑 계산
site/            정적 웹 (index.html, js/app.js, js/lab.js, js/verify.js, js/inquiry-view.js)
site/js/quant/   퀀트 엔진
site/js/intel/   정보 사실 검증 (등급, 주장 검증, 경쟁가설 분석, 교차 보도)
site/js/inquiry/ 질문 다듬기 (개념 사전, 자동 판단, Reframe·Sharpen, 연구 점검)
docs/models.md   모형 설명서
docs/inquiry.md  질문 다듬기 설명과 출처
docs/global-markets.md  해외 거래소 시세 출처별 정리
docs/roadmap.md  OpenBB·Fincept·BIS·BlackRock·Bloomberg를 참고한 발전 계획과 라이선스
AGENTS.md        AI 에이전트(agy, Claude, Codex, Copilot) 공통 규칙과 맡길 일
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

New in 0.4: official government yield curves (US, Japan, Germany, Norway), Treasury bond pricing, all Taiwan-listed common stocks, a TAIEX futures and options desk with ten pricing models (Black–Scholes–Merton, American, Black-76, Garman–Kohlhagen, Bachelier, digital, barrier, Asian, Merton, Heston), a stock screener, discounted-cash-flow valuation from SEC EDGAR filings, an arXiv q-fin tracker with live replications of eight classic results, paper trading, a local REST API with OpenAPI, OpenBB Workspace widgets, an MCP server, and a UI that works in Korean, English and Simplified Chinese.

QuantScholar is a zero-dependency static dashboard for Korean and US markets built only on free/public data (data.go.kr stock, index, ETF/ETN/ELW prices for the whole Korea Exchange; a categorized FRED® catalog of public-domain series; World Bank WDI indicators for 200+ countries under CC BY 4.0; with US markets shown through Korea-listed US index ETFs; publisher RSS headlines), plus a small quantitative finance engine in plain ES modules: Black–Scholes–Merton with Greeks and implied volatility, CRR binomial trees, Monte Carlo, bond pricing/duration/convexity and bootstrapping, Markowitz frontier and tangency portfolio, risk parity, long-only minimum variance, Black–Litterman, CAPM and multi-factor regression, DCF/DDM/residual income, time-series tests (Jarque–Bera, Ljung–Box, ADF), GARCH(1,1), cost-aware backtests with walk-forward validation, factor IC analysis, futures hedging, and historical/parametric/Cornish–Fisher/Monte Carlo VaR. A "verification room" applies intelligence-analysis tradecraft to market claims: Admiralty source/information grading, Bayesian updating with circular-reporting control, Heuer's Analysis of Competing Hypotheses, ICD 203 estimative language, and a bias checklist; news headlines are clustered to show how many independent outlets carried a story. A "question refiner" turns vague questions into expert concepts and deeper checks; it is an independent, rule-based reimplementation of ideas from Lauren Tan's pstack `reframe`/`sharpen` skills (MIT) and devninjadev's NinjaAssist/NinjaStudy (no license found, so no text or code was copied). See docs/inquiry.md for sources. Run `npm run build:demo && npm run serve`, and `npm test`. Code is Apache-2.0, docs are CC BY 4.0. Not investment advice.
