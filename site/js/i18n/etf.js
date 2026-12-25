// ETF 이름 옮기기. 국내 ETF 이름은 "운용사 상표 + 낱말들"이라 낱말 단위로 옮깁니다.
// 공식 영문 이름이 아니라 뜻을 알리는 이름입니다. 모르는 낱말이 하나라도 남으면 원래 이름을 그대로 둡니다.
const WORDS = `
미국채|US Treasuries|美国国债
미국|US|美国
한국|Korea|韩国
일본|Japan|日本
차이나|China|中国
인도네시아|Indonesia|印度尼西亚
인도|India|印度
베트남|Vietnam|越南
대만|Taiwan|台湾
독일|Germany|德国
유로스탁스|Euro Stoxx|欧洲斯托克
멕시코|Mexico|墨西哥
라틴|Latin America|拉丁美洲
선진국|Developed Markets|发达市场
신흥국|Emerging Markets|新兴市场
항셍테크|Hang Seng TECH|恒生科技
항셍|Hang Seng|恒生
니케이|Nikkei|日经
과창판|STAR Market|科创板
심천|Shenzhen|深圳
강소기업|Small & Mid Caps|中小企业
나스닥넥스트|Nasdaq Next Gen|纳斯达克新生代
나스닥|Nasdaq|纳斯达克
다우존스|Dow Jones|道琼斯
다우|Dow|道琼斯
러셀|Russell|罗素
필라델피아|Philadelphia|费城
미드캡|Midcap|中盘
반도체|Semiconductor|半导体
칩메이커|Chipmakers|芯片制造商
팹리스|Fabless|无晶圆厂
메모리|Memory|存储
부동산|Real Estate|房地产
리츠|REITs|REITs
골드|Gold|黄金
원유생산기업|Oil Producers|石油生产商
원유|Crude Oil|原油
천연가스|Natural Gas|天然气
에너지|Energy|能源
클린|Clean|清洁
원자력|Nuclear|核能
유틸리티|Utilities|公用事业
전력|Power|电力
핵심인프라|Core Infrastructure|核心基础设施
핵심산업|Core Industries|核心产业
인프라|Infrastructure|基础设施
달러단기채권|Dollar Short-Term Bonds|美元短期债券
달러|Dollar|美元
엔화노출|Yen-Exposed|日元敞口
금리|Rate|利率
단기회사채|Short-Term Corporate Bonds|短期公司债
단기투자등급회사채|Short-Term Investment-Grade Corporate Bonds|短期投资级公司债
투자등급회사채|Investment-Grade Corporate Bonds|投资级公司债
우량회사채|High-Quality Corporate Bonds|优质公司债
초단기(3개월이하)국채|Ultra-Short Treasuries (up to 3M)|超短期国债（3个月以内）
종합채권|Aggregate Bonds|综合债券
채권혼합|Bond Mix|债券混合
채혼합|Bond Mix|债混合
혼합|Mix|混合
채권|Bonds|债券
장기국채|Long Treasuries|长期国债
국채|Treasuries|国债
인플레이션|Inflation-Protected|通胀保值
하이일드|High Yield|高收益
머니마켓|Money Market|货币市场
스트립|STRIPS|本息分离
울트라|Ultra|超长期
선물|Futures|期货
인버스|Inverse|反向
레버리지|Leveraged|杠杆
타겟데일리커버드콜|Target Daily Covered Call|目标每日备兑
데일리타겟커버드콜|Daily Target Covered Call|每日目标备兑
데일리고정커버드콜|Daily Fixed Covered Call|每日固定备兑
타겟커버드콜|Target Covered Call|目标备兑
데일리커버드콜|Daily Covered Call|每日备兑
커버드콜|Covered Call|备兑
버퍼|Buffer|缓冲
월간목표헤지|Monthly Target Hedge|月度目标对冲
액티브|Active|主动
합성|Synthetic|合成
하이베타|High Beta|高贝塔
넥스트|Next|下一代
고정|Fixed|固定
고배당주|High Dividend|高股息
고배당|High Dividend|高股息
배당주|Dividend Stocks|股息股
배당귀족|Dividend Aristocrats|股息贵族
배당킹|Dividend Kings|股息之王
배당증가|Dividend Growth|股息增长
배당퀄리티|Dividend Quality|股息质量
배당성장|Dividend Growth|股息增长
배당|Dividend|股息
빅테크|Big Tech|大型科技
금융테크|Fintech|金融科技
테크놀로지|Technology|科技
테크|Tech|科技
광통신네트워크|Optical Networks|光通信网络
광통신|Optical Communications|光通信
우주항공방산|Aerospace & Defense|航空航天与国防
우주항공|Aerospace|航空航天
우주위성통신|Satellite Communications|卫星通信
우주데이터센터|Space Data Centers|太空数据中心
우주|Space|太空
방산|Defense|国防
데이터센터|Data Centers|数据中心
클라우드|Cloud|云计算
소프트웨어|Software|软件
에이전틱|Agentic|智能体
에이전트|Agents|智能体
휴머노이드로봇|Humanoid Robots|人形机器人
로봇|Robots|机器人
피지컬|Physical|物理
로보택시|Robotaxi|无人出租车
드론|Drones|无人机
스마트모빌리티|Smart Mobility|智能出行
양자컴퓨팅|Quantum Computing|量子计算
밸류체인|Value Chain|价值链
바이오헬스케어|Bio & Healthcare|生物医疗
바이오테크의약품|Biotech Drugs|生物科技药品
바이오|Biotech|生物科技
헬스케어|Health Care|医疗保健
메디컬|Medical|医疗
블록버스터|Blockbuster|重磅
커뮤니케이션|Communication Services|通信服务
경기소비재|Consumer Discretionary|可选消费
필수소비재|Consumer Staples|必需消费
산업재|Industrials|工业
금융|Financials|金融
은행|Banks|银行
성장기업|Growth Companies|成长企业
성장주|Growth Stocks|成长股
성장|Growth|成长
가치주|Value Stocks|价值股
대형주|Large Caps|大盘股
초대형주|Mega Caps|超大盘股
대형|Large-Cap|大盘
캐시카우|Cash Cows|现金牛
모멘텀|Momentum|动量
동일가중|Equal Weight|等权重
플랫폼|Platforms|平台
플러스|Plus|Plus
산업|Industry|产业
기업|Companies|企业
지수|Indices|指数
친환경그린테마|Green Theme|绿色主题
전기차|EV|电动车
이차전지|Batteries|电池
2차전지|Batteries|电池
코스피|KOSPI|KOSPI
코스닥|KOSDAQ|KOSDAQ
코리아|Korea|韩国
삼성전자|Samsung Electronics|三星电子
SK하이닉스|SK hynix|SK海力士
엔비디아|NVIDIA|英伟达
테슬라|Tesla|特斯拉
팔란티어|Palantir|Palantir
알파벳|Alphabet|Alphabet
년|Y |年
개월|M |个月
월|M |月
호| |号
개| |只`
  .trim()
  .split('\n')
  .map((l) => l.split('|'))
  .sort((a, b) => b[0].length - a[0].length);

const BRAND = /^(TIGER|KODEX|ACE|SOL|RISE|PLUS|HANARO|KIWOOM|TIME|1Q|KoAct|WON) ?(.+)$/;

export function etfName(name, lang) {
  if (lang === 'ko') return null;
  const m = BRAND.exec(name.trim());
  if (!m || !/[\uac00-\ud7a3]/.test(m[2])) return null;
  let rest = m[2];
  const out = [];
  while (rest) {
    const w = WORDS.find(([ko]) => rest.startsWith(ko));
    if (w) {
      out.push(lang === 'zh' ? w[2] : ` ${w[1]} `);
      rest = rest.slice(w[0].length);
    } else if (/^[\uac00-\ud7a3]/.test(rest)) return null;
    else {
      out.push(rest[0]);
      rest = rest.slice(1);
    }
  }
  const text = out
    .join('')
    .replace(/\s+/g, ' ')
    .replace(/(\d) (Y|M)\b/g, '$1$2')
    .replace(/\( /g, '(')
    .replace(/ ([),])/g, '$1')
    .replace(/(\S)\(/g, '$1 (')
    .trim();
  return `${m[1]} ${text}`;
}
