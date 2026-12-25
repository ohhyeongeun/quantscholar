// 유럽중앙은행 유로 기준환율(하루 한 번, 중앙유럽 시간 16시쯤). 키가 필요 없습니다.
// 이용 조건: 출처를 밝히면 자유롭게 쓸 수 있고, 값을 바꿔 계산했으면 그 사실을 적어야 합니다.
//   https://www.ecb.europa.eu/services/using-our-site/disclaimer/html/index.en.html
export const ECB_FX_URL = 'https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html';
const FEED = 'https://www.ecb.europa.eu/stats/eurofxref/eurofxref-hist-90d.xml';

// [이름, 단위]. 단위 100은 100엔처럼 묶어 보여 줍니다.
export const CURRENCIES = {
  USD: ['미국 달러', 1], EUR: ['유로', 1], JPY: ['일본 엔', 100], CNY: ['중국 위안', 1], GBP: ['영국 파운드', 1], HKD: ['홍콩 달러', 1], CHF: ['스위스 프랑', 1],
  AUD: ['호주 달러', 1], CAD: ['캐나다 달러', 1], NZD: ['뉴질랜드 달러', 1], SGD: ['싱가포르 달러', 1], INR: ['인도 루피', 1], IDR: ['인도네시아 루피아', 100],
  THB: ['태국 바트', 1], MYR: ['말레이시아 링깃', 1], PHP: ['필리핀 페소', 1], BRL: ['브라질 헤알', 1], MXN: ['멕시코 페소', 1], ZAR: ['남아프리카공화국 랜드', 1],
  TRY: ['튀르키예 리라', 1], ILS: ['이스라엘 셰켈', 1], SEK: ['스웨덴 크로나', 1], NOK: ['노르웨이 크로네', 1], DKK: ['덴마크 크로네', 1], PLN: ['폴란드 즈워티', 1],
  CZK: ['체코 코루나', 1], HUF: ['헝가리 포린트', 100], RON: ['루마니아 레우', 1], ISK: ['아이슬란드 크로나', 100]
};

/** XML → [{date, rates: {USD: 1.07, …}}] 오래된 날부터 */
export function parseEcb(xml) {
  return [...String(xml).matchAll(/<Cube time="(\d{4}-\d{2}-\d{2})">([\s\S]*?)<\/Cube>/g)]
    .map(([, date, body]) => ({ date, rates: Object.fromEntries([...body.matchAll(/currency="([A-Z]{3})" rate="([\d.]+)"/g)].map(([, c, r]) => [c, Number(r)])) }))
    .filter((d) => d.rates.KRW > 0)
    .sort((a, b) => a.date.localeCompare(b.date));
}

/** 유로 환율 둘을 나눠 외화 한 단위가 몇 원인지 구합니다. */
export function toKrw(days) {
  const last = days[days.length - 1];
  const items = Object.entries(CURRENCIES).flatMap(([code, [name, unit]]) => {
    const won = days.map((d) => ({ date: d.date, v: code === 'EUR' ? d.rates.KRW : d.rates[code] > 0 ? (d.rates.KRW / d.rates[code]) * unit : null })).filter((p) => p.v != null);
    if (won.at(-1)?.date !== last.date) return [];
    const v = won.map((p) => p.v);
    const back = (n) => (v.length > n ? v.at(-1) / v.at(-1 - n) - 1 : null);
    return [{ code, name, unit, krw: v.at(-1), change: back(1), change20: back(20), spark: v.slice(-60).map((x) => Number(x.toPrecision(6))) }];
  });
  return { date: last.date, items };
}

export async function fetchEcbFx({ fetchImpl = fetch } = {}) {
  const res = await fetchImpl(FEED, { signal: AbortSignal.timeout(60000) });
  if (!res.ok) throw new Error(`유럽중앙은행 환율 HTTP ${res.status}`);
  const days = parseEcb(await res.text());
  return days.length ? toKrw(days) : null;
}
