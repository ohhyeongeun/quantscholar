// 포트폴리오 위험 한 장 요약. BlackRock 알라딘(Aladdin)이 공개 자료에서 설명하는 기능 개념
// (보유 종목 전체를 한 화면에서 보는 위험 측정, 위험 기여도, 시나리오 충격)을 참고해 새로 만들었습니다.
// 알라딘 본체는 비공개 상용 제품이라 코드는 없으며, 계산은 교과서 공식을 이 저장소 모듈로 합니다.
import { covariance, mean, simpleReturns, stdev } from './math.js';
import { historicalCVaR, historicalVaR, parametricVaR } from './risk.js';
import { maxDrawdown } from './portfolio.js';
import { riskShares } from './downside.js';

const DAYS = 252;

/** 표본 공분산 행렬 */
const dotDate = (s) => {
  const d = String(s ?? '').replace(/-/g, '');
  return /^\d{8}$/.test(d) ? `${d.slice(0, 4)}.${d.slice(4, 6)}.${d.slice(6, 8)}` : String(s ?? '');
};

export function covMatrix(series) {
  return series.map((a, i) => series.map((b, j) => (j < i ? null : covariance(a, b)))).map((row, i, all) => row.map((v, j) => (v == null ? all[j][i] : v)));
}

/**
 * data: { dates, index: [지수 종가], stocks: [{c, n, p: [종가]}] }
 * holdings: [{ code, weight }]  (비중은 아무 단위나, 합으로 나눠 씁니다)
 * 돌려주는 값: 연 변동성, 1일 VaR·CVaR, 최대 낙폭, 코스피 베타, 종목별 위험 기여도, 시나리오 충격.
 */
export function portfolioRisk(data, holdings, { confidence = 0.95, shocks = [-0.1, -0.2] } = {}) {
  const byCode = new Map(data.stocks.map((s) => [s.c, s]));
  const picked = holdings.filter((h) => byCode.has(h.code) && h.weight > 0);
  if (!picked.length) return null;
  const total = picked.reduce((a, h) => a + h.weight, 0);
  const w = picked.map((h) => h.weight / total);
  const rets = picked.map((h) => simpleReturns(byCode.get(h.code).p));
  const mkt = simpleReturns(data.index);
  const n = mkt.length;
  const port = Array.from({ length: n }, (_, t) => rets.reduce((a, r, i) => a + w[i] * r[t], 0));
  const cov = covMatrix(rets);
  const shares = picked.length > 1 ? riskShares(w, cov) : [1];
  const varM = covariance(mkt, mkt);
  const betaOf = (r) => covariance(r, mkt) / varM;
  const beta = betaOf(port);
  const value = [1];
  for (const r of port) value.push(value[value.length - 1] * (1 + r));
  const dd = maxDrawdown(value);
  // 지수가 가장 많이 빠진 날을 그대로 다시 겪으면
  let worstDay = 0;
  for (let t = 1; t < n; t++) if (mkt[t] < mkt[worstDay]) worstDay = t;
  const resid = port.map((r, t) => r - beta * mkt[t]);
  return {
    days: n,
    from: data.dates[0],
    to: data.dates[data.dates.length - 1],
    volAnnual: stdev(port) * Math.sqrt(DAYS),
    marketVolAnnual: stdev(mkt) * Math.sqrt(DAYS),
    returnTotal: value[value.length - 1] - 1,
    marketReturnTotal: data.index[data.index.length - 1] / data.index[0] - 1,
    var1d: historicalVaR(port, confidence),
    cvar1d: historicalCVaR(port, confidence),
    varNormal1d: parametricVaR(port, confidence),
    maxDrawdown: dd.maxDrawdown,
    drawdownFrom: data.dates[dd.peakIndex],
    drawdownTo: data.dates[dd.troughIndex],
    beta,
    // 시장으로 설명되지 않는 몫(고유 위험)의 비율
    idioShare: Math.max(0, Math.min(1, (stdev(resid) ** 2) / (stdev(port) ** 2))),
    positions: picked.map((h, i) => ({
      code: h.code,
      name: byCode.get(h.code).n,
      weight: w[i],
      vol: stdev(rets[i]) * Math.sqrt(DAYS),
      beta: betaOf(rets[i]),
      riskShare: shares[i]
    })),
    scenarios: [
      ...shocks.map((s) => ({ label: `${data.indexName ?? '코스피'} ${Math.round(s * 100)}%`, kind: 'beta', marketMove: s, portfolio: beta * s })),
      { label: `지난 1년 최악의 날(${dotDate(data.dates[worstDay + 1])}) 다시 겪기`, kind: 'replay', marketMove: mkt[worstDay], portfolio: port[worstDay] }
    ],
    meanDaily: mean(port)
  };
}
