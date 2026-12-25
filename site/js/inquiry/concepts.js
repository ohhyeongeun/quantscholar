// 질문 다듬기에 쓰는 개념 사전.
// 아이디어 출처: Lauren Tan(poteto)의 pstack "reframe"·"sharpen" 스킬(cursor/plugins, MIT)과 이를 금융·연구용으로
// 옮긴 NinjaAssist·NinjaStudy(devninjadev). 이 파일의 문구·분류·예시는 QuantScholar가 새로 쓴 것이며 원본을 복사하지 않았습니다.
//
// 각 개념의 refs는 그 용어를 실제로 쓰는 대표 문헌의 서지 정보입니다. 이 프로젝트는 서지만 적었고 원문과 문장 단위로 대조하지
// 않았으므로, 화면에는 "확인할 문헌"으로 표시합니다. tool은 QuantScholar 안에서 지금 바로 계산할 수 있는 곳입니다.

/** 문제 묶음: 두루뭉술한 질문이 가리킬 수 있는 문제의 종류 */
export const FAMILIES = {
  crash_comovement: {
    name: '하락장 동조화',
    sign: '평소엔 따로 움직이다가 폭락할 때만 같이 떨어진다',
    signals: ['같이 (떨어|빠지|폭락|꼴아)', '동시에 (떨어|하락)', '폭락장.*(같이|다 같이|죄다)', '분산.*(안|소용)', '상관']
  },
  downside_risk: {
    name: '하방 위험과 회복력',
    sign: '얼마나 덜 떨어지고 얼마나 빨리 회복하는가',
    signals: ['폭락장', '하락장', '버티', '방어', '손실', '회복', '낙폭', '물렸', '최악']
  },
  diversification: {
    name: '분산투자 점검',
    sign: '종목은 여러 개인데 실제로 위험이 나뉘어 있는가',
    signals: ['분산', '쏠림', '골고루', '집중', '포트폴리오.*(제대로|괜찮)', '비중']
  },
  policy_event: {
    name: '정책·사건의 영향',
    sign: '어떤 발표나 사건 전후로 가격이 어떻게 반응하는가',
    signals: ['금리', '인하', '인상', '연준', 'fomc', '한은', '발표', '정책', '영향', '선거', '관세', '실적 발표']
  },
  strategy_validity: {
    name: '전략의 유효성',
    sign: '과거 자료에서 본 수익이 우연이나 과최적화가 아닌가',
    signals: ['백테스트', '전략', '매매법', '먹히', '통하', '유효', '이평', '이동평균', '모멘텀', '수익률.*(나오|좋)']
  },
  volatility_regime: {
    name: '변동성 국면',
    sign: '조용한 시기와 요동치는 시기가 번갈아 온다',
    signals: ['변동성', '요동', '출렁', '불안', '잠잠', '공포', 'vix']
  },
  cycle_turning: {
    name: '업황·경기 전환점',
    sign: '언제 바닥을 찍고 돌아서는가',
    signals: ['업황', '바닥', '반등', '돌아설', '사이클', '경기', '턴어라운드', '언제쯤']
  },
  valuation: {
    name: '가치평가',
    sign: '지금 가격이 싸거나 비싼 근거가 무엇인가',
    signals: ['싸', '비싸', '고평가', '저평가', '적정 ?주가', '가치', 'per', 'pbr', '목표가']
  },
  rumor_check: {
    name: '정보·소문 검증',
    sign: '들은 이야기가 사실인지, 누가 처음 말했는지',
    signals: ['소문', '루머', '찌라시', '진짜', '사실이', '카더라', '기사', '썰', '단독']
  },
  mobility_research: {
    name: '이동·활동공간 연구',
    sign: '사람들이 어디서 와서 얼마나 넓게 돌아다니는가',
    signals: ['활동 ?범위', '이동 ?(거리|범위|패턴|경로|량)', '방문', '유입', '어디서 (오|와)', '돌아다니', '상권', '핫플', '통행', 'od']
  },
  spatial_unit: {
    name: '공간 단위와 집계',
    sign: '어떤 경계로 묶느냐에 따라 결과가 바뀌는가',
    signals: ['행정동', '격자', '구역', '경계', '필지', '집계', '지역별', '동네']
  }
};

const R = (cite, url = null) => ({ cite, url });

/** 개념 사전 */
export const CONCEPTS = [
  // ── 하락장 동조화 ──
  { id: 'conditional_corr', family: 'crash_comovement', ko: '조건부 상관', en: 'Conditional Correlation', plain: '시장 상황에 따라 달라지는 상관관계', measure: '시장 하락일·상승일로 나눠 각각 상관계수를 구해 비교', status: 'computable', tool: '엔진 conditionalCorrelation', refs: [R('Longin & Solnik (2001), "Extreme Correlation of International Equity Markets", Journal of Finance 56(2)')] },
  { id: 'downside_corr', family: 'crash_comovement', ko: '하방 상관', en: 'Downside / Asymmetric Correlation', plain: '하락장에서 유독 높아지는 상관관계', measure: '벤치마크가 일정 분위 아래인 날만 골라 상관 계산', status: 'computable', tool: '엔진 conditionalCorrelation', refs: [R('Ang & Chen (2002), "Asymmetric Correlations of Equity Portfolios", Journal of Financial Economics 63(3)')] },
  { id: 'tail_dependence', family: 'crash_comovement', ko: '하방 꼬리 의존성', en: 'Lower Tail Dependence', plain: '극단적 손실이 동시에 나는 경향', measure: '하위 5% 손실일이 겹치는 비율, 코퓰라 추정', status: 'computable', tool: '엔진 lowerTailDependence(경험적 추정)', refs: [R('Joe (1997), Multivariate Models and Dependence Concepts, Chapman & Hall')] },
  { id: 'corr_breakdown', family: 'crash_comovement', ko: '상관 붕괴', en: 'Correlation Breakdown', plain: '평소 상관관계가 위기 때 깨지는 현상. 변동성이 커지면 상관이 커 보이는 착시와 구분해야 함', measure: '구간별 상관 비교 + 변동성 보정(Forbes–Rigobon)', status: 'needs-data', tool: null, refs: [R('Forbes & Rigobon (2002), "No Contagion, Only Interdependence", Journal of Finance 57(5)')] },
  { id: 'common_factor', family: 'crash_comovement', ko: '공통 요인 노출', en: 'Common Factor Exposure', plain: '다른 종목들이 사실상 같은 위험(금리, 달러, 경기)에 걸려 있는 상태', measure: '각 종목을 시장·금리·환율 요인에 회귀해 베타 비교', status: 'computable', tool: '엔진 factorRegression', refs: [R('Fama & French (1993), "Common Risk Factors in the Returns on Stocks and Bonds", Journal of Financial Economics 33(1)')] },
  { id: 'liquidity_spiral', family: 'crash_comovement', ko: '유동성 악순환', en: 'Liquidity Spiral', plain: '유동성이 마르고 강제 매도가 서로를 키우는 현상', measure: '거래대금·호가 스프레드와 신용잔고 변화를 하락 구간에서 관찰', status: 'needs-data', tool: null, refs: [R('Brunnermeier & Pedersen (2009), "Market Liquidity and Funding Liquidity", Review of Financial Studies 22(6)')] },

  // ── 하방 위험 ──
  { id: 'mdd', family: 'downside_risk', ko: '최대낙폭', en: 'Maximum Drawdown', plain: '고점에서 저점까지 가장 크게 떨어진 비율', measure: '누적 자산곡선의 고점 대비 하락 최댓값', status: 'computable', tool: '연구실 → 자료 분석(백테스트 결과)', refs: [R('Bacon (2008), Practical Portfolio Performance Measurement and Attribution, Wiley')] },
  { id: 'underwater', family: 'downside_risk', ko: '회복 기간', en: 'Time Under Water', plain: '이전 고점을 되찾기까지 걸린 시간', measure: '자산곡선이 직전 고점 아래 머문 가장 긴 기간', status: 'computable', tool: '엔진 timeUnderWater', refs: [R('Bacon (2008), Practical Portfolio Performance Measurement and Attribution, Wiley')] },
  { id: 'downside_beta', family: 'downside_risk', ko: '하방 베타', en: 'Downside Beta', plain: '시장이 떨어질 때만 따로 잰 민감도', measure: '시장 수익률이 0(또는 평균) 아래인 날만으로 회귀', status: 'computable', tool: '엔진 downsideBeta', refs: [R('Bawa & Lindenberg (1977), "Capital Market Equilibrium in a Mean-Lower Partial Moment Framework", Journal of Financial Economics 5(2)')] },
  { id: 'capture', family: 'downside_risk', ko: '하락 포착률', en: 'Downside Capture Ratio', plain: '시장이 떨어질 때 내 포트폴리오가 그중 몇 %만큼 떨어졌나', measure: '시장 하락 기간 평균 수익 ÷ 시장 평균 수익', status: 'computable', tool: '엔진 captureRatios', refs: [R('Bacon (2008), Practical Portfolio Performance Measurement and Attribution, Wiley')] },
  { id: 'cvar', family: 'downside_risk', ko: '조건부 VaR', en: 'CVaR / Expected Shortfall', plain: '최악의 몇 % 날들의 평균 손실', measure: '역사적·몬테카를로 CVaR', status: 'computable', tool: '연구실 → 자료 분석', refs: [R('Rockafellar & Uryasev (2000), "Optimization of Conditional Value-at-Risk", Journal of Risk 2(3)')] },
  { id: 'sortino', family: 'downside_risk', ko: '소르티노 비율', en: 'Sortino Ratio', plain: '손실 쪽 변동성만으로 나눈 위험 대비 수익', measure: '초과수익 ÷ 하방편차', status: 'computable', tool: '연구실 → 자료 분석', refs: [R('Sortino & Price (1994), "Performance Measurement in a Downside Risk Framework", Journal of Investing 3(3)')] },

  // ── 분산투자 ──
  { id: 'risk_contribution', family: 'diversification', ko: '위험 기여도', en: 'Risk Contribution', plain: '비중이 아니라 실제 위험을 누가 얼마나 차지하는지', measure: 'w_i(Σw)_i/σ_p', status: 'computable', tool: '연구실 → 포트폴리오(위험균형)', refs: [R('Maillard, Roncalli & Teïletche (2010), "The Properties of Equally Weighted Risk Contribution Portfolios", Journal of Portfolio Management 36(4)')] },
  { id: 'effective_n', family: 'diversification', ko: '유효 종목 수', en: 'Effective Number of Bets', plain: '종목 수가 아니라 사실상 몇 개에 나눠 걸었나', measure: '비중 제곱합의 역수, 또는 주성분 기준 유효 수', status: 'computable', tool: '엔진 effectiveNumber', refs: [R('Meucci (2009), "Managing Diversification", Risk 22(5)')] },
  { id: 'div_ratio', family: 'diversification', ko: '분산 비율', en: 'Diversification Ratio', plain: '개별 변동성 가중합 ÷ 포트폴리오 변동성. 클수록 분산 효과가 큼', measure: 'Σw_iσ_i / σ_p', status: 'computable', tool: '엔진 diversificationRatio', refs: [R('Choueifaty & Coignard (2008), "Toward Maximum Diversification", Journal of Portfolio Management 35(1)')] },

  // ── 정책·사건 ──
  { id: 'event_study', family: 'policy_event', ko: '사건 연구', en: 'Event Study', plain: '발표 전후 정상 수익을 넘는 초과수익(비정상 수익)을 재는 방법', measure: '추정 구간으로 정상 수익 모형을 세우고 사건 창의 누적 초과수익(CAR) 계산', status: 'computable', tool: '엔진 eventStudy', refs: [R('MacKinlay (1997), "Event Studies in Economics and Finance", Journal of Economic Literature 35(1)')] },
  { id: 'policy_surprise', family: 'policy_event', ko: '정책 서프라이즈', en: 'Monetary Policy Surprise', plain: '시장이 예상하지 못한 부분만 떼어 낸 금리 변화', measure: '발표 직전 선물·OIS가 반영한 기대와 실제 결정의 차이', status: 'needs-data', tool: null, refs: [R('Kuttner (2001), "Monetary Policy Surprises and Interest Rates", Journal of Monetary Economics 47(3)'), R('Bernanke & Kuttner (2005), "What Explains the Stock Market\'s Reaction to Federal Reserve Policy?", Journal of Finance 60(3)')] },
  { id: 'priced_in', family: 'policy_event', ko: '선반영', en: 'Anticipation / Priced-in Effect', plain: '발표 전에 이미 가격에 들어간 부분', measure: '사건 창을 발표 전 몇 주로 넓혀 누적 수익 비교', status: 'computable', tool: '엔진 eventStudy(사건 창을 발표 전으로 넓혀서)', refs: [R('MacKinlay (1997), "Event Studies in Economics and Finance", Journal of Economic Literature 35(1)')] },
  { id: 'cycle_type', family: 'policy_event', ko: '인하 국면 구분', en: 'Recession vs. Insurance Cuts', plain: '경기침체 대응 인하와 예방적(보험성) 인하는 시장 반응이 다를 수 있음', measure: '인하 시점을 경기 판정일(NBER 등)과 맞춰 두 묶음으로 나눔', status: 'needs-data', tool: null, refs: [R('NBER Business Cycle Dating (미국 경기 정점·저점 공식 판정)', 'https://www.nber.org/research/business-cycle-dating')] },

  // ── 전략 유효성 ──
  { id: 'oos', family: 'strategy_validity', ko: '표본 밖 검증', en: 'Out-of-Sample / Walk-Forward Test', plain: '고를 때 쓰지 않은 기간에서 다시 확인', measure: '워크포워드로 앞 구간에서 고르고 뒤 구간에만 적용', status: 'computable', tool: '엔진 walkForward', refs: [R('Pardo (2008), The Evaluation and Optimization of Trading Strategies, Wiley')] },
  { id: 'data_snooping', family: 'strategy_validity', ko: '데이터 스누핑·과최적화', en: 'Data Snooping / Backtest Overfitting', plain: '여러 번 시험해 우연히 좋은 결과를 고른 것', measure: '시험한 전략 수를 세고 샤프 비율을 그만큼 깎아 봄(디플레이티드 샤프)', status: 'needs-data', tool: null, refs: [R('Bailey & López de Prado (2014), "The Deflated Sharpe Ratio", Journal of Portfolio Management 40(5)'), R('Harvey, Liu & Zhu (2016), "… and the Cross-Section of Expected Returns", Review of Financial Studies 29(1)')] },
  { id: 'tc', family: 'strategy_validity', ko: '거래비용·회전율', en: 'Transaction Costs & Turnover', plain: '수수료·세금·호가 차이를 빼고도 남는가', measure: '비용률을 바꿔 가며 성과 민감도 확인', status: 'computable', tool: '연구실 → 자료 분석(거래비용)', refs: [R('Grinold & Kahn (2000), Active Portfolio Management, McGraw-Hill')] },
  { id: 'lookahead', family: 'strategy_validity', ko: '미래 정보 편향', en: 'Look-ahead Bias', plain: '그 당시엔 알 수 없던 정보(확정 실적, 나중 종가)를 쓴 것', measure: '신호 시점과 체결 시점을 하루 이상 띄움', status: 'computable', tool: '엔진 backtest(다음 날 적용)', refs: [R('Bodie, Kane & Marcus, Investments (성과 평가 장)')] },
  { id: 'survivorship', family: 'strategy_validity', ko: '생존 편향', en: 'Survivorship Bias', plain: '상장폐지·합병된 종목이 자료에서 빠져 성과가 부풀려짐', measure: '당시 기준 종목 목록(point-in-time)으로 다시 실험', status: 'needs-data', tool: null, refs: [R('Brown, Goetzmann, Ibbotson & Ross (1992), "Survivorship Bias in Performance Studies", Review of Financial Studies 5(4)')] },
  { id: 'ts_momentum', family: 'strategy_validity', ko: '시계열 모멘텀', en: 'Time-Series Momentum', plain: '자기 과거 수익률이 양수면 사는 추세 추종', measure: '룩백 기간을 바꿔 가며 백테스트', status: 'computable', tool: '연구실 → 자료 분석(모멘텀)', refs: [R('Moskowitz, Ooi & Pedersen (2012), "Time Series Momentum", Journal of Financial Economics 104(2)')] },

  // ── 변동성 국면 ──
  { id: 'vol_clustering', family: 'volatility_regime', ko: '변동성 군집', en: 'Volatility Clustering', plain: '큰 변동 뒤에 큰 변동이 몰려 오는 현상', measure: 'GARCH(1,1) 지속성 α+β, 제곱수익률 자기상관', status: 'computable', tool: '연구실 → 자료 분석(GARCH)', refs: [R('Engle (1982), "Autoregressive Conditional Heteroscedasticity…", Econometrica 50(4)'), R('Bollerslev (1986), "Generalized Autoregressive Conditional Heteroskedasticity", Journal of Econometrics 31(3)')] },
  { id: 'regime_switch', family: 'volatility_regime', ko: '국면 전환', en: 'Regime Switching', plain: '시장이 몇 가지 상태(평온/위기)를 오간다고 보는 모형', measure: '마르코프 국면전환 모형', status: 'needs-data', tool: null, refs: [R('Hamilton (1989), "A New Approach to the Economic Analysis of Nonstationary Time Series and the Business Cycle", Econometrica 57(2)')] },
  { id: 'fat_tail', family: 'volatility_regime', ko: '두꺼운 꼬리', en: 'Fat Tails / Excess Kurtosis', plain: '정규분포보다 극단값이 자주 나옴', measure: '초과첨도, 자크–베라, 코니시–피셔 VaR', status: 'computable', tool: '연구실 → 자료 분석', refs: [R('Mandelbrot (1963), "The Variation of Certain Speculative Prices", Journal of Business 36(4)')] },

  // ── 전환점 ──
  { id: 'leading_indicator', family: 'cycle_turning', ko: '선행지표', en: 'Leading Indicators', plain: '경기나 업황보다 먼저 움직이는 지표(수출, 재고, 주문)', measure: '지표와 실적의 시차 상관, 교차상관 함수', status: 'needs-data', tool: null, refs: [R('통계청 경기종합지수(선행·동행)', 'https://kosis.kr')] },
  { id: 'inventory_cycle', family: 'cycle_turning', ko: '재고 순환', en: 'Inventory Cycle', plain: '재고가 쌓였다 줄었다 하며 업황을 돌림', measure: '출하·재고 증가율 차이(출하–재고 순환도)', status: 'needs-data', tool: null, refs: [R('Kitchin (1923), "Cycles and Trends in Economic Factors", Review of Economics and Statistics 5(1)')] },
  { id: 'nowcasting', family: 'cycle_turning', ko: '나우캐스팅', en: 'Nowcasting', plain: '공식 통계가 나오기 전 여러 자료로 현재를 추정', measure: '고빈도 지표를 묶은 동적 요인 모형', status: 'needs-data', tool: null, refs: [R('Giannone, Reichlin & Small (2008), "Nowcasting", Journal of Monetary Economics 55(4)')] },

  // ── 가치평가 ──
  { id: 'dcf', family: 'valuation', ko: '현금흐름할인', en: 'Discounted Cash Flow', plain: '앞으로 벌 현금을 지금 가치로 바꿔 더함', measure: 'FCF 전망 + WACC + 영구성장률, 가정 바꿔 민감도', status: 'computable', tool: '연구실 → 기업가치', refs: [R('Damodaran, Investment Valuation, Wiley')] },
  { id: 'implied_growth', family: 'valuation', ko: '내재 성장률', en: 'Market-Implied Expectations', plain: '지금 가격이 맞으려면 몇 % 성장해야 하나를 거꾸로 계산', measure: '고든 성장식을 성장률에 대해 풂', status: 'computable', tool: '연구실 → 기업가치', refs: [R('Rappaport & Mauboussin (2001), Expectations Investing, Harvard Business School Press')] },
  { id: 'value_trap', family: 'valuation', ko: '가치 함정', en: 'Value Trap', plain: '싸 보이지만 이익이 계속 줄어 싼 이유가 있는 경우', measure: '저PER 종목의 이후 이익 추정치 변화 확인', status: 'needs-data', tool: null, refs: [R('Piotroski (2000), "Value Investing: The Use of Historical Financial Statement Information…", Journal of Accounting Research 38')] },

  // ── 소문 검증 ──
  { id: 'source_grading', family: 'rumor_check', ko: '출처·정보 평가', en: 'Source Reliability / Information Credibility', plain: '누가 말했나와 말한 내용이 맞나를 따로 매김', measure: 'Admiralty 체계 A~F, 1~6', status: 'computable', tool: '검증실 → 주장 검증', refs: [R('NATO AJP-2.1, Allied Joint Doctrine for Intelligence Procedures')] },
  { id: 'circular_reporting', family: 'rumor_check', ko: '순환 보고', en: 'Circular Reporting', plain: '여러 곳이 같은 원천을 되풀이해 여러 번 확인된 것처럼 보임', measure: '1차 원천을 적고 같은 원천은 한 번만 셈', status: 'computable', tool: '검증실 → 주장 검증, 뉴스 교차 보도', refs: [R('Heuer (1999), Psychology of Intelligence Analysis, CIA Center for the Study of Intelligence')] },
  { id: 'ach', family: 'rumor_check', ko: '경쟁가설 분석', en: 'Analysis of Competing Hypotheses', plain: '가장 덜 반박되는 설명을 고름', measure: '증거×가설 행렬', status: 'computable', tool: '검증실 → 경쟁가설 분석', refs: [R('Heuer (1999), Psychology of Intelligence Analysis, ch. 8')] },

  // ── 이동·활동공간 연구 ──
  { id: 'activity_space', family: 'mobility_research', ko: '활동공간', en: 'Activity Space', plain: '한 사람이 일상에서 실제로 오가는 장소들의 범위', measure: '개인 궤적의 방문 지점 집합, 표준편차 타원', status: 'needs-data', needs: 'individual', tool: null, refs: [R('Golledge & Stimson (1997), Spatial Behavior: A Geographic Perspective, Guilford')] },
  { id: 'rog', family: 'mobility_research', ko: '회전반경', en: 'Radius of Gyration', plain: '한 사람의 방문 지점들이 무게중심에서 얼마나 퍼져 있나', measure: '개인별 √(평균 거리²)', status: 'needs-data', needs: 'individual', tool: null, refs: [R('González, Hidalgo & Barabási (2008), "Understanding Individual Human Mobility Patterns", Nature 453')] },
  { id: 'time_geography', family: 'mobility_research', ko: '시간지리학', en: 'Time Geography', plain: '시간·거리 제약 안에서 갈 수 있는 범위(시공간 프리즘)', measure: '출발·도착 시각과 교통 속도로 도달 가능 영역 계산', status: 'needs-data', needs: 'individual', tool: null, refs: [R('Hägerstrand (1970), "What About People in Regional Science?", Papers of the Regional Science Association 24')] },
  { id: 'origin_diversity', family: 'mobility_research', ko: '출발지 다양성', en: 'Origin Diversity / Spatial Entropy', plain: '어떤 곳을 찾은 사람들이 얼마나 여러 지역에서 왔나', measure: '도착지별 출발지 비율의 섀넌 엔트로피', status: 'needs-data', needs: 'aggregate', tool: null, refs: [R('Shannon (1948), "A Mathematical Theory of Communication", Bell System Technical Journal 27')] },
  { id: 'catchment', family: 'mobility_research', ko: '유입권역', en: 'Destination Catchment Area', plain: '방문객 대부분이 나오는 지역 범위', measure: '출발지를 거리순으로 쌓아 누적 80%가 되는 반경', status: 'needs-data', needs: 'aggregate', tool: null, refs: [R('Huff (1964), "Defining and Estimating a Trading Area", Journal of Marketing 28(3)')] },

  // ── 공간 단위 ──
  { id: 'maup', family: 'spatial_unit', ko: '가변 공간단위 문제', en: 'Modifiable Areal Unit Problem (MAUP)', plain: '구역을 어떻게 나누고 묶느냐에 따라 통계 결과가 달라짐', measure: '행정동·격자 등 여러 단위로 다시 집계해 결과 비교', status: 'needs-data', tool: null, refs: [R('Openshaw (1984), The Modifiable Areal Unit Problem, CATMOG 38')] },
  { id: 'ecological_fallacy', family: 'spatial_unit', ko: '생태학적 오류', en: 'Ecological Fallacy', plain: '집단(지역) 수준 관계를 개인에게 그대로 적용하는 잘못', measure: '분석 단위와 주장 단위를 맞추거나, 주장을 집단 수준으로 낮춤', status: 'conceptual', tool: null, refs: [R('Robinson (1950), "Ecological Correlations and the Behavior of Individuals", American Sociological Review 15(3)')] },
  { id: 'spatial_autocorr', family: 'spatial_unit', ko: '공간 자기상관', en: 'Spatial Autocorrelation', plain: '가까운 곳끼리 값이 비슷해 표본이 독립이 아님', measure: '모란 I(Moran’s I)', status: 'needs-data', tool: null, refs: [R('Moran (1950), "Notes on Continuous Stochastic Phenomena", Biometrika 37')] }
];

/** 분야를 건너 쓰는 개념 (Reframe의 "옆 동네 학문" 단계) */
export const NEIGHBORS = {
  crash_comovement: [
    { field: '구조공학·신뢰성', term: '공통원인 고장(Common-Cause Failure)', carries: '부품이 따로 고장 나는 것 같아도 하나의 원인이 동시에 망가뜨림', breaks: '금융에선 원인(금리·유동성)이 가격을 통해 되먹임됨' },
    { field: '보험수리', term: '집적 위험(Accumulation Risk)', carries: '한 사건이 여러 계약에 동시에 손실을 냄', breaks: '보험 사건은 대개 외부 충격, 주가 하락은 참여자 행동이 키움' }
  ],
  downside_risk: [{ field: '수문학', term: '재현기간(Return Period)', carries: '"몇 년에 한 번" 수준의 극단값을 추정', breaks: '시장은 구조가 바뀌어 과거 빈도가 그대로 이어지지 않음' }],
  diversification: [{ field: '생태학', term: '포트폴리오 효과(Portfolio Effect)', carries: '여러 종의 개체수가 따로 출렁여 군집 전체는 안정', breaks: '생태계 종들도 가뭄 같은 공통 충격엔 함께 줄어듦' }],
  policy_event: [{ field: '역학·의학', term: '중단 시계열(Interrupted Time Series)', carries: '정책 시행 전후 추세 변화를 비교', breaks: '시장은 발표 전에 미리 움직여 "전후"의 경계가 흐림' }],
  strategy_validity: [{ field: '의학 통계', term: '다중 비교 보정(Multiple Comparisons)', carries: '여러 가설을 시험할수록 우연한 유의성이 늘어남', breaks: '금융에선 시험한 전략 수를 스스로 세지 않으면 알 수 없음' }],
  volatility_regime: [{ field: '지진학', term: '여진 군집(Omori 법칙)', carries: '큰 사건 뒤 작은 사건이 몰렸다 줄어듦', breaks: '시장 변동성은 정책 개입으로 갑자기 꺾일 수 있음' }],
  cycle_turning: [{ field: '기상학', term: '앙상블 예보', carries: '하나의 예측 대신 여러 시나리오 분포를 냄', breaks: '경제 지표는 발표 뒤 수정되어 출발점부터 흔들림' }],
  valuation: [{ field: '부동산 감정평가', term: '수익환원법·거래사례비교법', carries: '현금흐름과 비교 사례 두 길로 값을 교차 확인', breaks: '주식은 비교 대상의 사업 구성이 더 다름' }],
  rumor_check: [{ field: '저널리즘', term: '두 출처 원칙(Two-Source Rule)', carries: '서로 독립된 두 출처가 확인해야 보도', breaks: '두 출처가 같은 원천에 기대면 원칙이 무의미' }],
  mobility_research: [{ field: '네트워크 과학', term: '중심성(Centrality)', carries: '어떤 장소가 여러 흐름을 잇는 정도', breaks: '중심성은 장소의 성질이지 방문자 개인의 이동 범위가 아님' }],
  spatial_unit: [{ field: '지적학·측량', term: '필지 경계와 집계구', carries: '같은 땅도 필지·집계구·행정동으로 다르게 묶임', breaks: '경계가 법적으로 정해져도 사람의 활동은 경계를 넘나듦' }]
};
