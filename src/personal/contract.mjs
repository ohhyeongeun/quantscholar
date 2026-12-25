// 개인용 출처 어댑터의 약속(형식). docs/personal-mode.md에 같은 내용이 있습니다.
//
// 어댑터 파일은 아래 모양의 객체를 default로 내보냅니다.
//   export default {
//     id: 'my-source',                 // 설정 파일의 "adapter" 값
//     name: '내 출처',                  // 화면에 보이는 이름
//     terms: 'https://…',              // 그 서비스의 이용 약관 주소 (사용자가 직접 확인)
//     async fetchQuotes({ options, fetchImpl, log }) { return [시세, …]; }
//   };
// 시세 하나: { symbol, name?, price, change?, changePct?, currency?, time? }

const isNum = (v) => typeof v === 'number' && Number.isFinite(v);

export function checkAdapter(a, where = '어댑터') {
  if (!a || typeof a !== 'object') throw new Error(`${where}: default로 객체를 내보내야 합니다`);
  for (const k of ['id', 'name']) if (typeof a[k] !== 'string' || !a[k]) throw new Error(`${where}: ${k}가 필요합니다`);
  if (typeof a.fetchQuotes !== 'function') throw new Error(`${where}: fetchQuotes 함수가 필요합니다`);
  return a;
}

/** 어댑터가 돌려준 값을 화면에 쓸 모양으로 다듬고, 형식이 틀린 줄은 뺍니다 */
export function cleanQuotes(list, source) {
  if (!Array.isArray(list)) return [];
  return list
    .filter((q) => q && typeof q.symbol === 'string' && q.symbol && isNum(q.price))
    .map((q) => ({
      symbol: q.symbol.slice(0, 40),
      name: typeof q.name === 'string' ? q.name.slice(0, 80) : q.symbol.slice(0, 40),
      price: q.price,
      change: isNum(q.change) ? q.change : null,
      changePct: isNum(q.changePct) ? q.changePct : null,
      currency: typeof q.currency === 'string' ? q.currency.slice(0, 8) : null,
      time: typeof q.time === 'string' ? q.time.slice(0, 40) : null,
      source
    }));
}

/** 숫자처럼 보이는 글자("1,234.5", "-0.8%")를 숫자로 */
export function looseNumber(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v !== 'string') return null;
  const s = v.replace(/[,%\s$₩원]/g, '');
  if (!s || s === '#N/A') return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}
