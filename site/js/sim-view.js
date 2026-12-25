// 모의투자 탭: 하루 종가로 사고파는 연습. 장부는 이 브라우저에만 저장됩니다. 계산은 sim.js.
import { LOCALE } from './lang.js';
import { dir, escapeHtml as h, pct, searchStocks, ymdLabel } from './format.js';
import { checkLedger, newLedger, trade, valuate } from './sim.js';

const KEY = 'qs.sim.ledger';
const won = (v) => Math.round(v).toLocaleString(LOCALE);

export function mountSim(el, getStocks, getDate) {
  let led;
  try {
    led = checkLedger(JSON.parse(localStorage.getItem(KEY))) ?? newLedger();
  } catch {
    led = newLedger();
  }
  let picked = null;
  let confirmReset = false;
  el.innerHTML = `<div class="view-head"><h1>모의투자</h1><p class="hint">가상 현금 1,000만 원으로 사고파는 연습입니다. 실제 주문이 아니고, 가장 최근에 공개된 종가로 체결한 셈 칩니다. 장부는 이 브라우저에만 저장됩니다.</p></div>
    <div id="sm-total" class="strip"></div>
    <div class="split"><div><article class="card"><h2>가진 종목</h2><div class="table-wrap"><table class="data" id="sm-pos"></table></div></article>
      <article class="card"><h2>거래 기록</h2><div class="table-wrap"><table class="data" id="sm-log"></table></div></article></div>
      <article class="card lab"><h2>사고팔기</h2><form>
        <label class="fld"><span>종목</span><input name="q" type="search" autocomplete="off" placeholder="종목 이름이나 코드 찾기" /></label><ul class="sm-found" hidden></ul>
        <p id="sm-picked" class="hint">종목을 골라 주세요.</p>
        <label class="fld"><span>수량(주)</span><input name="qty" type="number" min="1" step="1" value="1" inputmode="numeric" /></label>
        <p id="sm-cost" class="hint"></p>
        <div class="toolbar"><button type="submit" class="btn" value="buy">사기</button><button type="submit" class="btn alt" value="sell">팔기</button></div>
        <p id="sm-msg" role="status"></p></form>
        <p class="cite">수수료 0.015%와 매도할 때 거래세 0.20%를 뺍니다. 호가 단위, 상·하한가, 체결 여부, 배당은 반영하지 않습니다.</p>
        <button type="button" class="mini" id="sm-reset">처음부터 다시</button></article></div>`;
  const $ = (s) => el.querySelector(s);
  const form = $('form');
  const by = () => new Map(getStocks().filter((s) => s.m !== 'US').map((s) => [s.c, s]));

  function say(text, bad = false) {
    $('#sm-msg').className = bad ? 'error' : '';
    $('#sm-msg').textContent = text;
  }
  function cost() {
    const qty = form.qty.valueAsNumber;
    $('#sm-cost').textContent = picked && qty > 0 ? `약 ${won(picked.p * qty)}원, 남은 현금 ${won(led.cash)}원` : '';
  }
  function render() {
    try {
      localStorage.setItem(KEY, JSON.stringify(led));
    } catch {
      /* 저장하지 못해도 이번 화면에서는 이어집니다 */
    }
    const m = by();
    const v = valuate(led, (c) => m.get(c)?.p ?? null);
    const box = (label, value, cls = '') => `<div class="tick"><div class="tick-name">${label}</div><div class="tick-price ${cls}">${value}</div></div>`;
    $('#sm-total').innerHTML = box('총 자산(원)', won(v.total)) + box('현금(원)', won(v.cash)) + box('주식 평가액(원)', won(v.stock)) + box('수익률', pct(v.returnPct), `chg ${dir(v.returnPct)}`);
    $('#sm-pos').innerHTML = `<thead><tr><th>종목</th><th class="num">수량</th><th class="num hide-sm">평균 단가</th><th class="num">평가액</th><th class="num">손익률</th></tr></thead><tbody>${v.rows
      .map((r) => `<tr><td class="wrap"><button type="button" class="link" data-pick="${h(r.code)}">${h(m.get(r.code)?.n ?? r.code)}</button></td><td class="num">${won(r.qty)}</td><td class="num hide-sm">${won(r.avg)}</td><td class="num">${won(r.value)}</td><td class="num ${dir(r.pnl)}">${pct(r.pnlPct)}</td></tr>`)
      .join('') || '<tr><td colspan="5" class="hint">아직 산 종목이 없습니다.</td></tr>'}</tbody>`;
    $('#sm-log').innerHTML = `<thead><tr><th>기준일</th><th>종목</th><th>구분</th><th class="num">수량</th><th class="num">가격</th><th class="num hide-sm">실현 손익</th></tr></thead><tbody>${led.trades
      .slice(-30)
      .reverse()
      .map((t) => `<tr><td>${h(ymdLabel(t.date))}</td><td class="wrap">${h(t.name)}</td><td>${t.side === 'buy' ? '삼' : '팖'}</td><td class="num">${won(t.qty)}</td><td class="num">${won(t.price)}</td><td class="num hide-sm ${dir(t.realized)}">${t.realized == null ? '–' : won(t.realized)}</td></tr>`)
      .join('') || '<tr><td colspan="6" class="hint">아직 거래가 없습니다.</td></tr>'}</tbody>`;
    cost();
  }
  function choose(code) {
    picked = by().get(code) ?? null;
    $('.sm-found').hidden = true;
    if (!picked) return;
    form.q.value = '';
    $('#sm-picked').innerHTML = `<b>${h(picked.n)}</b> <span>${won(picked.p)}</span> <span class="${dir(picked.r)}">${pct(picked.r)}</span>`;
    cost();
  }
  form.q.addEventListener('input', () => {
    const found = searchStocks([...by().values()], form.q.value, 6);
    const ul = $('.sm-found');
    ul.hidden = !found.length;
    ul.innerHTML = found.map((s) => `<li><button type="button" data-pick="${h(s.c)}">${h(s.n)} <small>${h(s.c)}</small></button></li>`).join('');
  });
  form.qty.addEventListener('input', cost);
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const side = e.submitter?.value === 'sell' ? 'sell' : 'buy';
    if (!picked) return say('종목을 먼저 골라 주세요.', true);
    try {
      led = trade(led, { side, code: picked.c, name: picked.n, qty: form.qty.valueAsNumber, price: picked.p, date: getDate() });
      say(side === 'buy' ? '샀습니다.' : '팔았습니다.');
      render();
    } catch (err) {
      say(err.message, true);
    }
  });
  el.addEventListener('click', (e) => {
    const p = e.target.closest('[data-pick]');
    if (p) return choose(p.dataset.pick);
    if (e.target.id !== 'sm-reset') return;
    // 한 번 더 눌러야 지웁니다
    if (confirmReset) {
      led = newLedger();
      say('장부를 비웠습니다.');
      render();
    }
    confirmReset = !confirmReset;
    e.target.textContent = confirmReset ? '한 번 더 누르면 기록을 모두 지웁니다' : '처음부터 다시';
  });
  return render;
}
