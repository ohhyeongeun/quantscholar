// 날짜별 보고서의 계산과 문장. 브라우저와 Node(시험)에서 같이 씁니다.
import { pct } from './format.js';

const LIMIT = 30.5; // 하루 가격 제한폭(±30%)을 넘는 변화는 액면분할 같은 것이라 뺍니다.

/** 보고서가 없는 날: 1년치 종가(risk.json)로 지수와 큰 종목 등락만 계산합니다. */
export function pastReport(risk, date) {
  const i = risk?.dates?.indexOf(date) ?? -1;
  if (i < 1) return null;
  const move = (xs) => (xs[i] > 0 && xs[i - 1] > 0 ? (xs[i] / xs[i - 1] - 1) * 100 : null);
  const r = move(risk.index);
  if (r == null) return null;
  const rows = risk.stocks
    .map((s) => ({ c: s.c, n: s.n, p: s.p[i], r: move(s.p) }))
    .filter((s) => s.r != null && Math.abs(s.r) <= LIMIT)
    .sort((a, b) => b.r - a.r);
  const up = rows.filter((s) => s.r > 0);
  const down = rows.filter((s) => s.r < 0).reverse();
  return {
    date,
    past: true,
    headline: r === 0 ? '코스피는 전날과 같았습니다' : r > 0 ? `코스피는 ${r.toFixed(2)}% 올랐습니다` : `코스피는 ${(-r).toFixed(2)}% 내렸습니다`,
    indices: [{ n: '코스피', p: risk.index[i], d: risk.index[i] - risk.index[i - 1], r }],
    breadth: { up: up.length, down: down.length, flat: rows.length - up.length - down.length, total: rows.length },
    up: up.slice(0, 5),
    down: down.slice(0, 5)
  };
}

/** 그날까지의 흐름: 5·20거래일 전과 그때까지 가진 기록의 최고 종가에 견준 값(%) */
export function trend(risk, date) {
  const i = risk?.dates?.indexOf(date) ?? -1;
  if (i < 20) return null;
  const now = risk.index[i];
  const vs = (x) => (now / x - 1) * 100;
  return { d5: vs(risk.index[i - 5]), d20: vs(risk.index[i - 20]), high: vs(Math.max(...risk.index.slice(0, i + 1))), days: i + 1 };
}

/** 숫자로 만드는 요약 문장. 오르내린 까닭은 적지 않습니다. */
export function reportLines(rep, tr) {
  const out = [];
  const b = rep.breadth;
  if (b?.total) {
    out.push(rep.past
      ? `지금의 큰 종목 ${b.total}개 중 ${b.up}개 오름, ${b.down}개 내림, ${b.flat}개 그대로.`
      : `시가총액 상위 ${b.total}개 중 ${b.up}개 오름, ${b.down}개 내림, ${b.flat}개 그대로.`);
  }
  const s = rep.sectors ?? [];
  if (s.length) {
    out.push(`업종 지수 ${s.length}개 중 ${s.filter((x) => x.r > 0).length}개 오름, ${s.filter((x) => x.r < 0).length}개 내림.`);
    const [a, z] = [s[0], s[s.length - 1]];
    if (a.r > 0) out.push(`가장 많이 오른 업종은 ${a.n} ${pct(a.r)}입니다.`);
    if (z.r < 0) out.push(`가장 많이 내린 업종은 ${z.n} ${pct(z.r)}입니다.`);
  }
  if (tr) {
    out.push(`코스피는 5거래일 전보다 ${pct(tr.d5)}, 20거래일 전보다 ${pct(tr.d20)}입니다.`);
    // 기록이 1년에 가까울 때만 최고 종가와 견줍니다.
    if (tr.days >= 240) out.push(tr.high === 0 ? '지난 1년 가운데 가장 높은 종가입니다.' : `지난 1년 최고 종가보다 ${pct(tr.high)}입니다.`);
  }
  return out;
}
