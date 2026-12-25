// 세계 탭 '나라별 증시': 해외 대표 지수를 따르는 국내 상장 ETF를 나라별로 고릅니다.
// 일본·중국·홍콩 거래소 시세는 무료로 공개 사이트에 다시 보여 줄 수 있는 길이 없어서(거래소·업체 라이선스 필요),
// 이미 쓰고 있는 공공데이터포털 증권상품시세정보(공공누리 제1유형) 자료만 씁니다.

/** etfs: normalizeEtf 모양({ code, name, index, close, changePct, netAssets, marketCap, date }) */
export function pickAbroad(etfs, config) {
  const bad = config?.exclude ? new RegExp(config.exclude) : null;
  const used = new Set();
  const regions = [];
  for (const region of config?.regions ?? []) {
    const items = [];
    for (const slot of region.slots ?? []) {
      const re = new RegExp(slot.base, 'i');
      const best = etfs
        .filter((e) => e.index && re.test(e.index) && !(bad && bad.test(e.name)) && !used.has(e.code))
        .sort((a, b) => (b.netAssets ?? b.marketCap ?? 0) - (a.netAssets ?? a.marketCap ?? 0))[0];
      if (!best) continue;
      used.add(best.code);
      items.push({
        slot: slot.label,
        code: best.code,
        name: best.name,
        base: best.index,
        date: best.date,
        close: best.close,
        changePct: best.changePct,
        netAssets: best.netAssets ?? null
      });
    }
    if (items.length) regions.push({ id: region.id, label: region.label, items });
  }
  return regions;
}
