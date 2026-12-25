// 영어·중국어 질문도 알아듣게 하는 말뭉치. 규칙과 개념 사전은 한국어로 되어 있어,
// 외국어 질문에서 단서를 찾으면 같은 뜻의 한국어 낱말을 뒤에 붙여 같은 규칙으로 판단합니다.
// [영어·중국어 단서, 붙일 한국어 낱말]
const CUES = [
  // 묻는 방식
  [/\bprice of\b|'s (stock |share )?price|(stock|share) price\??$|exchange rate (now|today)|股价(是)?多少|多少钱|现价|汇率多少/, '주가 얼마'],
  [/^(what is|what's|define|meaning of) (an? |the )?[\w/&-]+( [\w/&-]+)?\??$|是什么(意思)?[？?]?$|什么是|定义/, '뜻'],
  [/\bcalculate\b|\bcompute\b|计算|算一下/, '계산'],
  [/\bwhy\b|为什么|为何/, '왜'],
  [/\bwhen (will|would|does|is)\b|何时|什么时候/, '언제'],
  [/\b(is|are|will|would|should|could|can)\b.*\b(good|bad|safe|ok|okay|risky|properly|right|worth|enough)\b|好吗|有利吗|合理吗|安全吗|会不会|该不该|值得/, '좋을까'],
  [/\b(affect|impact|influence)\b|影响/, '영향'],
  [/\bbacktest/, '백테스트'],
  [/回测/, '백테스트'],
  [/\b(test|verify|validate|compare|analy[sz]e|analysis)\b|验证|分析|比较/, '분석'],
  [/\b(study|research|paper|hypothesis)\b|研究|论文|假设/, '연구'],
  [/\b(data|sample|dataset)\b|数据|样本/, '자료'],
  // 이미 정한 것
  [/\d+[- ]?(day|week|month|year)s?\b|\d+ ?(日|天|周|个月|年)/, '최근 1년'],
  [/\bmax(imum)? drawdown\b|最大回撤/, '최대낙폭'],
  [/\bsharpe\b|夏普/, '샤프'],
  [/\bbeta\b|贝塔/, '베타'],
  [/\breturns?\b|收益率/, '수익률'],
  [/\bmoving average|均线/, '이동평균 전략'],
  [/\bmomentum\b|动量/, '모멘텀'],
  [/\bevent stud/, '사건 연구'],
  [/\bregression\b|回归/, '회귀'],
  [/\bmonte carlo\b|蒙特卡[洛罗]/, '몬테카를로'],
  [/\b(fees?|trading costs?|transaction costs?|slippage)\b|手续费|交易成本|滑点/, '거래비용'],
  [/纳斯达克/, '나스닥'],
  [/基准/, '벤치마크'],
  // 문제 묶음
  [/\b(fall|drop|crash|move|sink)\w* (all )?together\b|\ball (fall|drop)\b|一起(下)?跌|同时下跌/, '다 같이 떨어'],
  [/\bcorrelat/, '상관'],
  [/相关性/, '상관'],
  [/\b(crash|bear market|sell-?off|downturn)\b|暴跌|熊市|崩盘/, '폭락장'],
  [/\b(loss|losses|drawdown|recover\w*|worst case)\b|亏损|回撤|恢复|最坏/, '손실 회복'],
  [/\bdiversif|\bconcentrat|\bportfolio\b|\ballocation\b|分散|集中度|投资组合|配置/, '분산'],
  [/\b(rate cuts?|rate hikes?|interest rates?|the fed|fomc|ecb|central bank)\b|降息|加息|利率|美联储|央行/, '금리'],
  [/\b(tariffs?|election|policy|announcement|earnings release)\b|关税|选举|政策|财报/, '정책'],
  [/\b(strategy|trading rule|signal)\b|策略|战法/, '전략'],
  [/\b(volatil\w*|turbulen\w*|panic|fear)\b|波动|恐慌/, '변동성'],
  [/\b(cycle|bottom(ed)?|rebound|turn ?around|turning point|recession)\b|周期|景气|触底|反弹|拐点|反转/, '사이클'],
  [/\b(cheap|expensive|overvalued|undervalued|fair value|valuation|target price|p\/e|p\/b)\b|便宜|太贵|高估|低估|估值|合理价|市盈率|市净率/, '가치'],
  [/\b(rumou?rs?|is it true|leak(ed)?|hearsay|unconfirmed)\b|传闻|谣言|真的吗|小道消息/, '소문'],
  [/\b(visitors?|mobility|foot traffic|activity (range|space)s?|hot-?spots?|trips?)\b|访客|客流|活动范围|出行|网红/, '방문 활동범위'],
  [/\b(districts?|grid cells?|neighbou?rhoods?|zones?|areal|aggregat\w*)\b|行政区|网格|街区|汇总/, '집계 지역별']
];

/** 한글이 없는 질문이면 한국어 단서를 뒤에 붙입니다. 한국어 질문은 그대로 돌려줍니다. */
export function withCues(q) {
  if (!q || /[\uac00-\ud7a3]/.test(q)) return q;
  const found = CUES.filter(([re]) => re.test(q)).map(([, ko]) => ko);
  return found.length ? `${q} ${found.join(' ')}` : q;
}
