// 일본거래소그룹(JPX) J-Quants API v2: 도쿄증권거래소 종목의 하루 시세. 내 컴퓨터 화면에서만 씁니다.
// J-Quants 약관상 데이터 자체를 남이 볼 수 있게 공개·배포·공유할 수 없고, 키는 본인만 써야 합니다.
// 각자 자기 키를 넣어 자기 컴퓨터에서만 보는 방식(BYOK)은 허용됩니다. 무료 요금제는 12주 늦은 자료이고 분당 5회까지입니다.
// 옵션: { "adapter": "jquants", "key": "…", "codes": ["7203", { "code": "6758", "name": "소니" }] }
const BASE = 'https://api.jquants.com/v2';
const CODE_RE = /^[0-9A-Z]{4,5}$/;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ymd = (d) => d.toISOString().slice(0, 10);

/** 하루 시세 목록에서 마지막 날 값과 그 전날 대비 변동을 계산합니다 */
export function latestQuote(code, name, rows) {
  const list = (rows ?? []).filter((r) => r && typeof r.C === 'number').sort((a, b) => String(a.Date).localeCompare(String(b.Date)));
  const last = list[list.length - 1];
  if (!last) return null;
  const prev = list[list.length - 2];
  const adj = (r) => (typeof r?.AdjC === 'number' ? r.AdjC : r?.C);
  const change = prev ? Math.round((adj(last) - adj(prev)) * 100) / 100 : null;
  const changePct = prev && adj(prev) ? Math.round(((adj(last) - adj(prev)) / adj(prev)) * 10000) / 100 : null;
  return { symbol: code, name: name ?? code, price: last.C, change, changePct, currency: 'JPY', time: String(last.Date) };
}

export default {
  id: 'jquants',
  name: 'J-Quants (일본거래소, 개인 용도)',
  terms: 'https://jpx-jquants.com/ja/help/usage',
  async fetchQuotes({ options, fetchImpl = fetch, log = () => {}, wait = sleep, today = new Date() }) {
    if (!options.key) throw new Error('key가 없습니다');
    const from = ymd(new Date(today.getTime() - (options.days ?? 140) * 86400000));
    const out = [];
    const list = (options.codes ?? []).map((c) => (typeof c === 'string' ? { code: c } : c)).filter((c) => CODE_RE.test(String(c?.code ?? '')));
    for (const [i, { code, name }] of list.entries()) {
      if (i > 0) await wait(options.gapMs ?? 13000);
      const url = `${BASE}/equities/bars/daily?${new URLSearchParams({ code, from, to: ymd(today) })}`;
      const res = await fetchImpl(url, { headers: { 'x-api-key': options.key }, signal: AbortSignal.timeout(20000) });
      if (!res.ok) {
        log(`  ! J-Quants ${code}: HTTP ${res.status}`);
        continue;
      }
      const q = latestQuote(code, name, (await res.json())?.data);
      if (q) out.push(q);
      else log(`  ! J-Quants ${code}: 값이 없습니다`);
    }
    return out;
  }
};
