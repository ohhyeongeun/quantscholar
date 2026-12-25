// 모의투자 장부. 실제 주문이 아니라 공개된 하루 종가로 사고파는 연습용입니다. 화면은 sim-view.js.
// 장부: { cash, start, fee, tax, positions: { code: { qty, cost } }, trades: [] }  cost는 수수료를 포함한 매입 금액 합계
export const DEFAULTS = { start: 10_000_000, fee: 0.00015, tax: 0.002 };

export const newLedger = (opt = {}) => {
  const o = { ...DEFAULTS, ...opt };
  return { cash: o.start, start: o.start, fee: o.fee, tax: o.tax, positions: {}, trades: [] };
};

/** 저장된 장부가 온전한지 확인합니다. 아니면 null */
export function checkLedger(x) {
  const num = (v) => typeof v === 'number' && Number.isFinite(v);
  if (!x || !num(x.cash) || x.cash < 0 || !num(x.start) || x.start <= 0 || !num(x.fee) || !num(x.tax) || !Array.isArray(x.trades) || !x.positions || typeof x.positions !== 'object') return null;
  if (!Object.values(x.positions).every((p) => Number.isInteger(p?.qty) && p.qty > 0 && num(p.cost))) return null;
  return x;
}

/** 새 장부를 돌려줍니다(원래 장부는 그대로). 조건이 맞지 않으면 RangeError */
export function trade(led, { side, code, name, qty, price, date }) {
  if (!Number.isInteger(qty) || qty <= 0) throw new RangeError('수량은 1 이상의 정수여야 합니다');
  if (!(price > 0)) throw new RangeError('종가가 없는 종목입니다');
  const amount = qty * price;
  const fee = Math.floor(amount * led.fee);
  const pos = led.positions[code] ?? { qty: 0, cost: 0 };
  const positions = { ...led.positions };
  let cash;
  let tax = 0;
  let realized = null;
  if (side === 'buy') {
    if (amount + fee > led.cash) throw new RangeError('현금이 모자랍니다');
    cash = led.cash - amount - fee;
    positions[code] = { qty: pos.qty + qty, cost: pos.cost + amount + fee };
  } else if (side === 'sell') {
    if (qty > pos.qty) throw new RangeError('가진 수량보다 많이 팔 수 없습니다');
    tax = Math.floor(amount * led.tax);
    const cost = (pos.cost * qty) / pos.qty;
    cash = led.cash + amount - fee - tax;
    realized = amount - fee - tax - cost;
    if (qty === pos.qty) delete positions[code];
    else positions[code] = { qty: pos.qty - qty, cost: pos.cost - cost };
  } else throw new RangeError('side는 buy 또는 sell이어야 합니다');
  return { ...led, cash, positions, trades: [...led.trades, { side, code, name, qty, price, fee, tax, realized, date }] };
}

/** 지금 종가로 평가. priceOf(code) → 종가 또는 null. 종가가 없으면 매입가로 봅니다. */
export function valuate(led, priceOf) {
  const rows = Object.entries(led.positions).map(([code, p]) => {
    const price = priceOf(code);
    const value = price > 0 ? price * p.qty : p.cost;
    return { code, qty: p.qty, avg: p.cost / p.qty, price: price > 0 ? price : null, value, pnl: value - p.cost, pnlPct: (value / p.cost - 1) * 100 };
  });
  const stock = rows.reduce((a, r) => a + r.value, 0);
  const total = led.cash + stock;
  return { rows: rows.map((r) => ({ ...r, weight: r.value / total })), stock, cash: led.cash, total, returnPct: (total / led.start - 1) * 100 };
}
