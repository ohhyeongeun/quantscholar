// 인증키 없이 화면을 볼 수 있게 만드는 예시 데이터. 실제 시세가 아닙니다.
// 같은 씨앗(seed)이면 언제나 같은 숫자가 나옵니다.

export function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    // mulberry32
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const SYLLABLES = ['한', '새', '빛', '누리', '가온', '다온', '별', '솔', '바다', '하늘', '마루', '온', '라온', '미르', '해솔', '든'];
const SUFFIX = ['전자', '화학', '바이오', '중공업', '소프트', '에너지', '금융', '모빌리티', '테크', '물산', '제약', '건설'];

function gaussian(rand) {
  const u = Math.max(rand(), 1e-9);
  const v = rand();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

// date부터 거슬러 올라간 평일 n개 (오래된 것 → 최근 순, YYYYMMDD)
export function weekdaysBefore(date, n) {
  const out = [];
  let t = Date.parse(`${date}T00:00:00Z`);
  while (out.length < n) {
    const d = new Date(t);
    const wd = d.getUTCDay();
    if (wd !== 0 && wd !== 6) out.push(d.toISOString().slice(0, 10).replace(/-/g, ''));
    t -= 86400000;
  }
  return out.reverse();
}

function walk(rand, start, days, drift = 0, vol = 0.012) {
  const out = [start];
  for (let i = 1; i < days; i++) out.push(out[i - 1] * (1 + drift + vol * gaussian(rand)));
  return out.map((v) => Math.round(v * 100) / 100);
}

export function demoData({ seed = 20261224, themes = [], usConfig = { strip: [], stocks: [] }, date = '2026-12-24' } = {}) {
  const rand = rng(seed);
  const themeCodes = themes.flatMap((t) => t.codes ?? []);
  const codes = new Set(themeCodes);
  while (codes.size < 260) codes.add(String(100000 + Math.floor(rand() * 800000)).padStart(6, '0'));

  const usedNames = new Set();
  const marketMood = gaussian(rand) * 0.4;
  const stocks = [...codes].map((code, i) => {
    let name;
    do {
      name = SYLLABLES[Math.floor(rand() * SYLLABLES.length)] + SUFFIX[Math.floor(rand() * SUFFIX.length)];
      if (usedNames.has(name)) name += Math.floor(rand() * 9 + 1);
    } while (usedNames.has(name));
    usedNames.add(name);
    const close = Math.round(1000 + rand() ** 3 * 300000);
    const changePct = Math.round((marketMood + gaussian(rand) * 2.2) * 100) / 100;
    const prev = close / (1 + changePct / 100);
    const volume = Math.round(20000 + rand() ** 2 * 8_000_000);
    const shares = Math.round(5_000_000 + rand() ** 2.5 * 900_000_000);
    return {
      code,
      name: `${name}(예시)`,
      market: i % 3 === 0 ? 'KOSDAQ' : 'KOSPI',
      date: date.replace(/-/g, ''),
      close,
      change: Math.round(close - prev),
      changePct,
      volume,
      turnover: volume * close,
      marketCap: shares * close
    };
  });

  const indexHistory = {};
  for (const [name, start] of [['코스피', 2600], ['코스닥', 820], ['코스피 200', 350]]) {
    const closes = walk(rand, start, 90, 0.0004);
    const dates = weekdaysBefore(date, closes.length);
    indexHistory[name] = closes.map((close, i) => ({ name, date: dates[i], close }));
  }

  const us = [...(usConfig.strip ?? []), ...(usConfig.stocks ?? [])].map((info) => {
    const spark = walk(rand, 50 + rand() * 500, 30, 0.0006, 0.014);
    const last = spark[spark.length - 1];
    const prev = spark[spark.length - 2];
    const volume = Math.round(1_000_000 + rand() * 60_000_000);
    return {
      code: info.symbol,
      name: info.name,
      sector: info.sector ?? null,
      market: 'US',
      date,
      close: last,
      change: Math.round((last - prev) * 100) / 100,
      changePct: Math.round((last / prev - 1) * 10000) / 100,
      volume,
      turnover: Math.round(volume * last),
      marketCap: null,
      spark
    };
  });

  const headlines = [
    '예시 기사: 반도체 수출이 석 달째 늘었다는 집계',
    '예시 기사: 배터리 소재 회사들 실적 발표 앞두고 관망',
    '예시 기사: 조선 3사 수주 잔고가 다시 늘었다',
    '예시 기사: 은행 금리 인하 속도를 두고 엇갈린 전망',
    '예시 기사: 바이오 업종, 신약 임상 결과 발표 일정 몰려',
    '예시 기사: 원전 설비 회사 해외 수주 소식'
  ];
  const news = headlines.map((title, i) => ({
    title,
    url: `https://example.com/news/${i + 1}`,
    publishedAt: new Date(Date.parse(`${date}T09:00:00Z`) - i * 3600_000).toISOString(),
    source: '예시',
    sourceId: 'demo',
    region: '국내'
  }));

  return { stocks, indexHistory, us, news };
}
