// 시세 스냅샷으로 시장 폭, 순위, 테마, 히트맵, 시장 심리, 요약 문장을 계산합니다.
// 종목 한 줄의 모양: { code, name, market, close, change, changePct, volume, turnover, marketCap }

const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

export function topByMarketCap(stocks, n) {
  return stocks
    .filter((s) => num(s.marketCap) != null)
    .sort((a, b) => b.marketCap - a.marketCap)
    .slice(0, n);
}

// 시가총액 상위 n개 중 오른·내린·그대로인 종목 수
export function breadth(stocks, n = 200) {
  const top = topByMarketCap(stocks, n);
  const counts = { up: 0, down: 0, flat: 0, total: top.length };
  const cells = top.map((s) => {
    const pct = num(s.changePct) ?? 0;
    const dir = pct > 0 ? 'up' : pct < 0 ? 'down' : 'flat';
    counts[dir] += 1;
    return { code: s.code, name: s.name, changePct: pct, dir };
  });
  // 격자는 오른 종목 → 그대로 → 내린 종목 순, 같은 방향 안에서는 크게 움직인 순서
  const order = { up: 0, flat: 1, down: 2 };
  cells.sort((a, b) => order[a.dir] - order[b.dir] || Math.abs(b.changePct) - Math.abs(a.changePct));
  return { ...counts, cells };
}

export const RANKINGS = {
  volume: { label: '거래량', key: 'volume', desc: true },
  turnover: { label: '거래대금', key: 'turnover', desc: true },
  gainers: { label: '상승률', key: 'changePct', desc: true },
  losers: { label: '하락률', key: 'changePct', desc: false },
  marketCap: { label: '시가총액', key: 'marketCap', desc: true }
};

export function rank(stocks, kind, n = 50, { minTurnover = 0 } = {}) {
  const spec = RANKINGS[kind];
  if (!spec) throw new Error(`알 수 없는 순위 종류: ${kind}`);
  let list = stocks.filter((s) => num(s[spec.key]) != null);
  // 상승률·하락률은 거래가 거의 없는 종목을 빼야 의미가 있습니다.
  if (kind === 'gainers' || kind === 'losers') list = list.filter((s) => (num(s.turnover) ?? 0) >= minTurnover);
  if (kind === 'gainers') list = list.filter((s) => s.changePct > 0);
  if (kind === 'losers') list = list.filter((s) => s.changePct < 0);
  list.sort((a, b) => (spec.desc ? b[spec.key] - a[spec.key] : a[spec.key] - b[spec.key]));
  return list.slice(0, n);
}

export function allRankings(stocks, n = 50, opts = {}) {
  return Object.fromEntries(Object.keys(RANKINGS).map((k) => [k, rank(stocks, k, n, opts)]));
}

// 테마별 평균 등락률 (바구니에 든 종목의 단순 평균)
export function themeBoard(stocks, themes) {
  const byCode = new Map(stocks.map((s) => [s.code, s]));
  const rows = [];
  for (const t of themes) {
    const members = (t.codes ?? []).map((c) => byCode.get(c)).filter((s) => s && num(s.changePct) != null);
    if (members.length === 0) continue;
    const avg = members.reduce((acc, s) => acc + s.changePct, 0) / members.length;
    const best = members.reduce((a, b) => (b.changePct > a.changePct ? b : a));
    rows.push({
      id: t.id,
      name: t.name,
      avgChangePct: round(avg, 2),
      count: members.length,
      leader: { code: best.code, name: best.name, changePct: best.changePct }
    });
  }
  rows.sort((a, b) => b.avgChangePct - a.avgChangePct);
  return {
    all: rows,
    up: rows.filter((r) => r.avgChangePct > 0).slice(0, 3),
    down: rows.filter((r) => r.avgChangePct < 0).slice(-3).reverse()
  };
}

export function heatmap(stocks, n = 12) {
  return topByMarketCap(stocks, n).map((s) => ({
    code: s.code,
    name: s.name,
    changePct: s.changePct,
    marketCap: s.marketCap
  }));
}

export function round(v, digits = 2) {
  const f = 10 ** digits;
  return Math.round(v * f) / f;
}

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
// 구간 [lo, hi]를 0~100으로 옮깁니다.
const scale = (v, lo, hi) => clamp(((v - lo) / (hi - lo)) * 100, 0, 100);

export function movingAverage(values, n) {
  if (values.length < n) return null;
  const slice = values.slice(-n);
  return slice.reduce((a, b) => a + b, 0) / n;
}

export function dailyReturns(closes) {
  const out = [];
  for (let i = 1; i < closes.length; i++) out.push(closes[i] / closes[i - 1] - 1);
  return out;
}

export function stdev(values) {
  if (values.length < 2) return null;
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const v = values.reduce((acc, x) => acc + (x - mean) ** 2, 0) / (values.length - 1);
  return Math.sqrt(v);
}

export const SENTIMENT_LABELS = [
  { max: 20, label: '극단적 공포' },
  { max: 40, label: '공포' },
  { max: 60, label: '중립' },
  { max: 80, label: '탐욕' },
  { max: 100, label: '극단적 탐욕' }
];

export function sentimentLabel(score) {
  return SENTIMENT_LABELS.find((l) => score <= l.max).label;
}

/** 지난번에 받아 둔 시장 자료의 심리 이름표를 지금 쓰는 말로 맞춥니다. */
export function relabelSentiment(kr) {
  if (!kr?.sentiment) return kr;
  const label = sentimentLabel(kr.sentiment.score);
  const bullets = kr.briefing?.bullets?.map((b) => b.replace(/^(시장 심리 점수는 \d+점, ').*(' 구간입니다\.)$/, `$1${label}$2`));
  return { ...kr, sentiment: { ...kr.sentiment, label }, briefing: bullets ? { ...kr.briefing, bullets } : kr.briefing };
}

/*
 * 시장 심리 점수 (0~100). 이 프로젝트가 정한 공개 공식입니다.
 *  - 폭: 시가총액 상위 종목 중 오른 종목의 비율 (35%~65% → 0~100)
 *  - 추세: 대표 지수가 20일 이동평균보다 얼마나 위에 있는지 (-5%~+5% → 0~100)
 *  - 변동성: 최근 20일 변동성이 지난 60일 변동성보다 낮을수록 높은 점수 (비율 1.5~0.5 → 0~100)
 *  - 신고가 비율: 상위 종목 중 20일 최고가 근처 vs 최저가 근처 (기록이 쌓였을 때만)
 * 구할 수 있는 항목만 같은 무게로 평균 냅니다.
 */
export function sentiment({ breadthStats, indexCloses = [], topHistory = null }) {
  const parts = [];
  if (breadthStats && breadthStats.up + breadthStats.down > 0) {
    const ratio = breadthStats.up / (breadthStats.up + breadthStats.down);
    parts.push({ id: 'breadth', label: '오른 종목 비율', value: round(ratio * 100, 1), score: scale(ratio, 0.35, 0.65) });
  }
  const ma20 = movingAverage(indexCloses, 20);
  if (ma20) {
    const last = indexCloses[indexCloses.length - 1];
    const gap = last / ma20 - 1;
    parts.push({ id: 'trend', label: '20일 평균 대비 지수', value: round(gap * 100, 2), score: scale(gap, -0.05, 0.05) });
  }
  if (indexCloses.length >= 61) {
    const rets = dailyReturns(indexCloses);
    const short = stdev(rets.slice(-20));
    const long = stdev(rets.slice(-60));
    if (short && long) {
      const ratio = short / long;
      parts.push({ id: 'volatility', label: '최근 변동성 비율', value: round(ratio, 2), score: scale(ratio, 1.5, 0.5) });
    }
  }
  if (topHistory && topHistory.length) {
    let highs = 0;
    let lows = 0;
    for (const closes of topHistory) {
      if (closes.length < 20) continue;
      const w = closes.slice(-20);
      const last = w[w.length - 1];
      const hi = Math.max(...w);
      const lo = Math.min(...w);
      if (hi === lo) continue;
      if (last >= hi * 0.99) highs += 1;
      else if (last <= lo * 1.01) lows += 1;
    }
    if (highs + lows > 0) {
      const ratio = highs / (highs + lows);
      parts.push({ id: 'highs', label: '20일 최고가 근처 비율', value: round(ratio * 100, 1), score: ratio * 100 });
    }
  }
  if (parts.length === 0) return null;
  const score = Math.round(parts.reduce((a, p) => a + p.score, 0) / parts.length);
  return { score, label: sentimentLabel(score), parts: parts.map((p) => ({ ...p, score: Math.round(p.score) })) };
}

// 받침 여부로 조사를 고릅니다. 한글이 아니면 숫자·영문 끝소리를 대략 따릅니다.
export function josa(word, withFinal, withoutFinal) {
  const ch = word.trim().slice(-1);
  const code = ch.charCodeAt(0);
  let hasFinal;
  if (code >= 0xac00 && code <= 0xd7a3) hasFinal = (code - 0xac00) % 28 !== 0;
  else hasFinal = /[013678lmnLMN]/.test(ch);
  return word + (hasFinal ? withFinal : withoutFinal);
}

const fmtPct = (v) => `${v > 0 ? '+' : ''}${v.toFixed(2)}%`;
const josaUp = (v) => (v > 0 ? '올랐' : v < 0 ? '내렸' : '제자리였');

// 숫자로부터 만드는 짧은 시장 요약. AI 없이 규칙으로 씁니다.
export function briefing({ mainIndex, breadthStats, themes, sentimentInfo, gainers = [] }) {
  const bullets = [];
  let headline = '오늘의 시장 요약을 만들 데이터가 부족합니다';
  if (mainIndex && num(mainIndex.changePct) != null) {
    const idx = `${josa(mainIndex.name, '은', '는')} ${Math.abs(mainIndex.changePct).toFixed(2)}% ${josaUp(mainIndex.changePct)}습니다`;
    if (breadthStats && breadthStats.total) {
      const { up, down, total } = breadthStats;
      const majority = up > down ? '오른' : up < down ? '내린' : null;
      const sameDirection =
        (mainIndex.changePct > 0 && up > down) || (mainIndex.changePct < 0 && down > up) || mainIndex.changePct === 0;
      if (!majority) headline = `${idx}. 큰 종목 ${total}개는 오른 쪽과 내린 쪽이 같았습니다`;
      else if (sameDirection) headline = `${idx}. 큰 종목 ${total}개 중에도 ${majority} 종목이 더 많았습니다`;
      else headline = `${idx}만, 큰 종목 ${total}개 중에는 ${majority} 종목이 더 많았습니다`;
      bullets.push(`시가총액 상위 ${total}개 중 ${up}개 오름, ${down}개 내림, ${total - up - down}개 그대로.`);
    } else {
      headline = idx;
    }
  }
  if (themes && themes.up.length) {
    const t = themes.up[0];
    bullets.push(`가장 많이 오른 테마는 ${t.name} ${fmtPct(t.avgChangePct)}, 그 안에서 가장 많이 오른 종목은 ${t.leader.name}입니다.`);
  }
  if (themes && themes.down.length) {
    const t = themes.down[0];
    bullets.push(`가장 많이 내린 테마는 ${t.name} ${fmtPct(t.avgChangePct)}입니다.`);
  }
  if (gainers.length) {
    const g = gainers[0];
    bullets.push(`거래가 충분한 종목 중 상승률 1위는 ${g.name} ${fmtPct(g.changePct)}입니다.`);
  }
  if (sentimentInfo) bullets.push(`시장 심리 점수는 ${sentimentInfo.score}점, '${sentimentInfo.label}' 구간입니다.`);
  return {
    headline,
    bullets: bullets.slice(0, 4),
    disclaimer: '숫자로 자동 작성한 요약입니다. 투자 권유가 아니며, 투자 판단은 본인의 몫입니다.'
  };
}
