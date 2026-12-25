# 개인용 모드 (내 컴퓨터에서만 보는 시세)

공개 사이트(GitHub Pages)는 공개 표시가 허용된 자료만 씁니다. 공공데이터포털, FRED®의 저작권 없는 지표, 언론사 RSS 제목이 그렇습니다.

개인용 모드는 그 밖의 출처를 **내 컴퓨터 화면에서만** 보는 기능입니다.

- 받은 값은 `personal/data/personal.json`에만 저장됩니다. `personal/` 폴더는 `.gitignore`에 들어 있어 저장소에 올라가지 않습니다.
- 공개 빌드(`npm run build`)는 개인용 코드를 읽지 않고, `site/` 폴더에는 개인용 데이터가 들어가지 않습니다.
- `CI` 또는 `GITHUB_ACTIONS` 환경변수가 있으면 실행을 거부합니다. GitHub Actions에서는 돌지 않습니다.
- 화면은 `127.0.0.1`에서만 열립니다.

> **개인 용도 전용입니다.** 각 서비스의 이용 약관은 쓰는 사람이 직접 확인하고 지켜야 합니다. 이 프로젝트는 어떤 서비스의 약관 준수도 대신 보장하지 않습니다. 받은 값을 남에게 보여 주거나 다시 배포하지 마세요.

## 쓰는 법

```bash
mkdir -p personal
cp docs/personal.example.json personal/config.json   # 키와 종목을 채웁니다
npm run personal                                      # 모으고 http://localhost:8080 에서 보기
```

첫 화면 맨 위에 점선 테두리의 "개인용 시세" 칸이 생깁니다. 공개 사이트에는 이 칸이 나오지 않습니다.

## FRED 전체 찾아보기

`personal/config.json`의 `fred.key`에 내 FRED API 키를 넣고 `npm run personal`을 실행하면, "경제 지표" 탭에 "내 FRED 키로 전체 찾기" 칸이 생깁니다.

- 낱말로 찾으면(예: `korea exports`, `mortgage rate`) FRED의 모든 시리즈에서 결과가 나오고, 고르면 차트가 그려집니다.
- 키는 내 컴퓨터의 서버 안에만 있고 브라우저로 보내지 않습니다. 서버는 `localhost`로 들어온 요청만 받습니다.
- 호출 사이에 간격을 둬 FRED 한도(분당 120회)를 넘지 않습니다.
- 저작권 표시가 있는 시리즈에는 "개인 열람만" 꼬리표가 붙습니다. 그런 값은 남에게 보여 주거나 게시하지 마세요.
- 키 대신 환경변수 `FRED_API_KEY`를 써도 됩니다.

## 기본으로 들어 있는 어댑터

| adapter | 무엇 | 필요한 것 | 약관 메모 |
|---|---|---|---|
| `finnhub` | 미국 종목·ETF 현재가 | Finnhub 무료 API 키 | 무료 요금제는 개인 용도만 허용하고, 공유·재배포는 서면 승인 없이 금지합니다. |
| `gsheet` | 내 구글 시트의 `GOOGLEFINANCE` 현재값 | 시트 ID, Sheets API를 켠 구글 API 키, 시트를 "링크가 있는 모든 사용자: 뷰어"로 공유 | 구글 안내상 과거 시세는 Sheets API로 꺼낼 수 없어 현재값만 읽습니다. 링크 공유는 주소를 아는 사람이 볼 수 있다는 뜻이니 주소를 남에게 주지 마세요. |
| `jquants` | 일본 도쿄증권거래소 종목 하루 시세 (J-Quants, 일본거래소그룹) | J-Quants 계정과 API 키 | 데이터 자체를 남이 볼 수 있게 공개·배포·공유하면 안 됩니다. 자기 키로 자기 컴퓨터에서만 보세요. 무료 요금제는 12주 늦은 자료이고 분당 5회까지라 종목 사이에 13초씩 쉽니다. |
| `csv` | 내 컴퓨터의 CSV 파일 | 파일 경로 | 시트를 공유하기 싫으면 시트에서 파일 → 다운로드 → CSV로 받아 이 어댑터로 읽으세요. 네트워크를 쓰지 않습니다. |
| `openbb` | 내 컴퓨터에서 켠 OpenBB Open Data Platform(`openbb-api`) | `url`(기본 `http://127.0.0.1:6900`), `provider`, `symbols` | 내 컴퓨터 주소만 받습니다. OpenBB에서 고른 공급자의 약관을 지켜야 합니다. |

야후 파이낸스 어댑터는 넣지 않았습니다. 야후 이용 약관(2(d)(ix))은 목적과 상관없이 사전 허락 없이 자동 수단으로 데이터를 모으는 것을 금지합니다.

### 구글 시트 모양

첫 줄은 머리글입니다. `심볼`과 `가격` 칸은 꼭 있어야 하고, 나머지는 없어도 됩니다.

| 심볼 | 이름 | 가격 | 변동률 | 통화 |
|---|---|---|---|---|
| NASDAQ:QQQ | 나스닥 100 ETF | `=GOOGLEFINANCE(A2,"price")` | `=GOOGLEFINANCE(A2,"changepct")` | `=GOOGLEFINANCE(A2,"currency")` |

머리글 이름은 `종목·티커·symbol`, `현재가·price`, `등락률·changepct`, `변동·change`, `시각·tradetime`도 알아듣습니다.

## 내 출처 어댑터 만들기

`personal/adapters/` 폴더에 `.mjs` 파일을 넣으면 자동으로 읽습니다. 이 폴더도 git에 올라가지 않습니다.

```js
// personal/adapters/my-source.mjs
export default {
  id: 'my-source',                    // config.json의 "adapter" 값
  name: '내 출처',                     // 화면에 보이는 이름
  terms: 'https://example.com/terms', // 그 서비스 약관 주소 (직접 확인)
  async fetchQuotes({ options, fetchImpl, log, root }) {
    // options: config.json에 적은 이 출처의 설정 전체
    // fetchImpl: fetch와 같습니다 (시험에서 바꿔 끼울 수 있게)
    // root: 저장소 맨 위 폴더 경로
    return [{ symbol: 'ABC', name: '예시', price: 12.3, change: 0.1, changePct: 0.82, currency: 'USD', time: '2026-12-24T21:00:00Z' }];
  }
};
```

```json
{ "sources": [ { "adapter": "my-source", "아무_설정": "값" } ] }
```

- `symbol`과 숫자 `price`가 없는 줄은 버립니다. 글자는 길이를 잘라 화면에 안전하게 넣습니다.
- 오류가 나면 그 출처만 건너뛰고, 메시지에서 `key`·`apiKey`·`token` 값은 `***`로 가립니다.
- 같은 `id`를 쓰면 기본 어댑터 대신 내 어댑터가 쓰입니다.
- 내 어댑터는 내 컴퓨터에서 그대로 실행되는 코드입니다. 남이 준 어댑터 파일은 읽어 보고 넣으세요.
