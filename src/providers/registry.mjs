// 데이터 공급자 목록. OpenBB Open Data Platform(Apache-2.0)의 "표준 모델 + 공급자" 설계를 참고해,
// 공급자마다 어떤 표준 모델을 채우는지, 키가 필요한지, 공개 사이트에 써도 되는지를 한곳에 적습니다.
// (OpenBB 코드는 가져오지 않았습니다. 구조만 참고했습니다.)
//
// 표준 모델(어느 공급자에서 왔든 같은 모양으로 화면에 넘기는 형식)
export const MODELS = {
  'equity.quote': '종목 시세(하루)',
  'equity.history': '종목·지수 일별 기록(위험 화면)',
  'index.quote': '지수 시세(하루)',
  'etf.quote': 'ETF·ETN·ELW 시세(하루)',
  'abroad.quote': '나라별 증시(국내 상장 해외 지수 ETF)',
  'economy.series': '경제 지표 시계열',
  'world.indicator': '나라별 연간 지표',
  'news.headline': '뉴스 제목·링크',
  'company.financials': '기업 연간 재무제표',
  'research.paper': '논문 제목·초록',
  'fixedincome.curve': '나라별 국채 수익률 곡선',
  'fixedincome.bond': '채권 한 종목(표면이율·만기·시세)',
  'derivatives.quote': '선물·옵션 결제가',
  'currency.rate': '환율(하루)'
};

// use: public = 공개 사이트에 씀, personal = 내 컴퓨터(개인용 모드)에서만, off = 넣지 않음
export const PROVIDERS = [
  { id: 'datagokr-stock', name: '공공데이터포털 금융위원회 주식시세정보·지수시세정보', models: ['equity.quote', 'index.quote', 'equity.history'], use: 'public', credential: 'DATA_GO_KR_KEY', license: '공공누리(포털 안내 참고)', url: 'https://www.data.go.kr/data/15094808/openapi.do' },
  { id: 'datagokr-etp', name: '공공데이터포털 금융위원회 증권상품시세정보', models: ['etf.quote', 'abroad.quote'], use: 'public', credential: 'DATA_GO_KR_KEY', license: '공공누리 제1유형(출처표시)', url: 'https://www.data.go.kr/data/15094806/openapi.do' },
  { id: 'datagokr-index', name: '공공데이터포털 금융위원회 지수시세정보', models: ['index.quote'], use: 'public', credential: 'DATA_GO_KR_KEY', license: '공공누리 제1유형(출처표시)', url: 'https://www.data.go.kr/data/15094807/openapi.do' },
  { id: 'fred', name: 'FRED®, Federal Reserve Bank of St. Louis', models: ['economy.series'], use: 'public', credential: 'FRED_API_KEY', license: '저작권 표시 없는 시리즈만(원자료 기관 표시)', url: 'https://fred.stlouisfed.org/docs/api/terms_of_use.html' },
  { id: 'worldbank', name: 'The World Bank: World Development Indicators', models: ['world.indicator'], use: 'public', credential: null, license: 'CC BY 4.0', url: 'https://www.worldbank.org/en/about/legal/terms-of-use-for-datasets' },
  { id: 'rss', name: '각 언론사 RSS', models: ['news.headline'], use: 'public', credential: null, license: '제목과 링크만 저장', url: null },
  { id: 'centralbanks', name: '중앙은행·감독기관 보도자료 (Fed, ECB, BIS, SEC, HKMA)', models: ['news.headline'], use: 'public', credential: null, license: '제목과 링크만 저장', url: null },
  { id: 'sec', name: 'SEC EDGAR (U.S. Securities and Exchange Commission)', models: ['company.financials'], use: 'public', credential: null, license: '미국 정부 공개 자료', url: 'https://www.sec.gov/os/accessing-edgar-data' },
  { id: 'arxiv', name: 'arXiv', models: ['research.paper'], use: 'public', credential: null, license: '메타데이터 CC0, 본문은 링크만', url: 'https://info.arxiv.org/help/api/tou.html' },
  { id: 'ustreasury', name: '미국 재무부 국채 수익률 곡선·Fiscal Data', models: ['fixedincome.curve', 'fixedincome.bond'], use: 'public', credential: null, license: '미국 정부 공개 자료', url: 'https://home.treasury.gov/subfooter/site-policies-and-notices' },
  { id: 'mof-jp', name: '일본 재무성 국채 금리', models: ['fixedincome.curve'], use: 'public', credential: null, license: 'PDL1.0(출처 표시)', url: 'https://www.mof.go.jp/about_mof/notice/index.html' },
  { id: 'bundesbank', name: 'Deutsche Bundesbank', models: ['fixedincome.curve'], use: 'public', credential: null, license: 'ESCB 통계 무료 재사용(출처 표시)', url: 'https://www.ecb.europa.eu/stats/ecb_statistics/governance_and_quality_framework/html/usage_policy.en.html' },
  { id: 'norgesbank', name: 'Norges Bank', models: ['fixedincome.curve'], use: 'public', credential: null, license: '출처를 밝히면 복제 가능(내용은 바꾸지 않음)', url: 'https://www.norges-bank.no/en/disclaimer/' },
  { id: 'twse', name: '대만증권거래소·타이베이거래소', models: ['equity.quote', 'index.quote'], use: 'public', credential: null, license: '대만 정부 데이터 개방 라이선스 1.0(출처 표시)', url: 'https://data.gov.tw/dataset/11549' },
  { id: 'taifex', name: '대만선물거래소', models: ['derivatives.quote'], use: 'public', credential: null, license: '대만 정부 데이터 개방 라이선스 1.0(출처 표시)', url: 'https://data.gov.tw/dataset/11320' },
  { id: 'datagokr-bond', name: '공공데이터포털 금융위원회 채권시세정보', models: ['fixedincome.bond'], use: 'public', credential: 'DATA_GO_KR_KEY', license: '공공누리 제1유형(출처표시)', url: 'https://www.data.go.kr/data/15094784/openapi.do' },
  { id: 'ecb-fx', name: '유럽중앙은행 유로 기준환율', models: ['currency.rate'], use: 'public', credential: null, license: '출처를 밝히면 자유 이용(계산한 값은 그 사실을 표시)', url: 'https://www.ecb.europa.eu/services/using-our-site/disclaimer/html/index.en.html' },
  { id: 'sec-ftd', name: 'SEC 결제 불이행 자료의 종가(미국 상장 세계 기업)', models: ['equity.quote'], use: 'public', credential: 'SEC_USER_AGENT', license: '미국 정부 공개 자료. 2주~한 달 늦음', url: 'https://www.sec.gov/data-research/sec-markets-data/fails-deliver-data' },
  { id: 'openbb', name: 'OpenBB Open Data Platform (내 컴퓨터의 openbb-api)', models: ['equity.quote'], use: 'personal', credential: null, license: '연결한 공급자의 약관을 따름', url: 'https://github.com/OpenBB-finance/OpenBB' },
  { id: 'finnhub', name: 'Finnhub', models: ['equity.quote'], use: 'personal', credential: '개인 키', license: '무료 요금제는 개인 용도만, 재배포 금지', url: 'https://finnhub.io/terms-of-service' },
  { id: 'jquants', name: 'J-Quants (일본거래소그룹)', models: ['equity.quote'], use: 'personal', credential: '개인 키', license: '데이터 공개·배포·공유 금지, 자기 키로 자기 컴퓨터에서만', url: 'https://jpx-jquants.com/ja/help/usage' },
  { id: 'gsheet', name: '내 구글 시트(GOOGLEFINANCE)', models: ['equity.quote'], use: 'personal', credential: '구글 API 키', license: '현재값만, 개인 열람', url: null },
  { id: 'twelvedata', name: 'Twelve Data', models: ['equity.quote'], use: 'personal', credential: 'TWELVE_DATA_KEY', license: '무료 요금제는 공개 표시 불가', url: 'https://twelvedata.com' },
  { id: 'krx-open', name: '한국거래소 KRX Open API·정보데이터시스템', models: [], use: 'off', credential: null, license: '제3자 제공·재배포 불가', url: null },
  { id: 'sse-szse', name: '상하이·선전 증권거래소', models: [], use: 'off', credential: null, license: '시세 이용 계약 필요', url: null },
  { id: 'hkex', name: '홍콩거래소(HKEX)', models: [], use: 'off', credential: null, license: '정보 업체 라이선스 필요', url: null },
  { id: 'ecb', name: '유럽중앙은행 유로 지역 국채 곡선', models: [], use: 'off', credential: null, license: '재사용은 되지만 시험할 때 응답이 자주 끊겨 뺌', url: 'https://data.ecb.europa.eu/' },
  { id: 'boc', name: '캐나다은행 국채 금리', models: [], use: 'off', credential: null, license: '원자료가 다른 회사(CanDeal) 것이라 재배포 불가', url: 'https://www.bankofcanada.ca/terms/' },
  { id: 'riksbank', name: '스웨덴 중앙은행 국채 금리', models: [], use: 'off', credential: null, license: '재배포 조건을 확인하지 못함', url: 'https://www.riksbank.se/en-gb/statistics/' },
  { id: 'yahoo', name: '야후 파이낸스', models: [], use: 'off', credential: null, license: '약관상 허락 없는 자동 수집은 목적과 관계없이 금지', url: 'https://legal.yahoo.com/us/en/yahoo/terms/otos/index.html' },
  { id: 'google-finance', name: '구글 파이낸스', models: [], use: 'off', credential: null, license: '공개 API 없음. 저장·복제·재배포 금지', url: 'https://www.google.com/googlefinance/disclaimer/' }
];

export const USE_LABEL = { public: '공개 사이트', personal: '내 컴퓨터만', off: '넣지 않음' };

/** 공개 사이트에 내보낼 목록(키 이름은 뺍니다) */
export function publicRegistry() {
  return {
    models: MODELS,
    providers: PROVIDERS.map(({ credential, ...p }) => ({ ...p, needsKey: Boolean(credential) }))
  };
}
