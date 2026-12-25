// 의존성 없는 SVG 선 그래프. 날짜(YYYY-MM-DD) 또는 연도(숫자) 축을 모두 받습니다.
import { LOCALE } from './lang.js';
import { escapeHtml as h } from './format.js';

export const PALETTE = ['var(--c1)', 'var(--c2)', 'var(--c3)', 'var(--c4)', 'var(--c5)', 'var(--c6)'];

export function toX(v) {
  if (typeof v === 'number') return v;
  const t = Date.parse(`${v}T00:00:00Z`);
  return Number.isNaN(t) ? NaN : t;
}

function fmtX(x, yearly) {
  if (yearly) return String(x);
  const d = new Date(x);
  return `${d.getUTCFullYear()}.${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

const COMPACT = new Intl.NumberFormat(LOCALE, { notation: 'compact', maximumFractionDigits: 2 });
export function fmtNum(v, digits) {
  if (v == null || !Number.isFinite(v)) return '–';
  const a = Math.abs(v);
  if (a >= 1e5 && digits == null) return COMPACT.format(v);
  const d = digits ?? (a >= 1000 ? 0 : a >= 10 ? 1 : 2);
  return v.toLocaleString(LOCALE, { minimumFractionDigits: d, maximumFractionDigits: d });
}

// 보기 좋은 눈금 값을 고릅니다 (1, 2, 5 × 10^n).
export function niceTicks(min, max, count = 4) {
  if (!Number.isFinite(min) || !Number.isFinite(max)) return [];
  if (min === max) return [min];
  const raw = (max - min) / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? 10 * mag;
  const out = [];
  for (let v = Math.ceil(min / step) * step; v <= max + step * 1e-9; v += step) out.push(Number(v.toPrecision(12)));
  return out;
}

export function prepare(series) {
  return series
    .map((s, i) => ({
      ...s,
      color: s.color ?? PALETTE[i % PALETTE.length],
      pts: (s.points ?? []).map(([x, y]) => [toX(x), y]).filter(([x, y]) => Number.isFinite(x) && Number.isFinite(y))
    }))
    .filter((s) => s.pts.length);
}

/** el 안에 그래프를 그리고 마우스·손가락을 올리면 값을 보여 줍니다. */
export function mountChart(el, series, { yearly = false, unit = '', height = 260, xLabel = null, xTicks = null } = {}) {
  const data = prepare(series);
  // xLabel을 주면 가로축이 날짜·연도가 아닌 값(만기, 행사가 등)입니다.
  const showX = (x) => (xLabel ? xLabel(x) : fmtX(yearly ? Math.round(x) : x, yearly));
  if (!data.length) {
    el.innerHTML = '<p class="hint">그릴 값이 없습니다.</p>';
    return;
  }
  // 상자 실제 너비로 그려 글자가 화면 크기에 따라 커지거나 작아지지 않게 합니다.
  const W = Math.max(300, Math.round(el.clientWidth || 640));
  const H = height;
  const pad = { l: 56, r: 12, t: 12, b: 28 };
  const xs = data.flatMap((s) => s.pts.map((p) => p[0]));
  const ys = data.flatMap((s) => s.pts.map((p) => p[1]));
  let [x0, x1] = [Math.min(...xs), Math.max(...xs)];
  let [y0, y1] = [Math.min(...ys), Math.max(...ys)];
  if (x0 === x1) x1 = x0 + 1;
  if (y0 === y1) [y0, y1] = [y0 - 1, y1 + 1];
  const yt = niceTicks(y0, y1, 4);
  y0 = Math.min(y0, yt[0] ?? y0);
  y1 = Math.max(y1, yt[yt.length - 1] ?? y1);
  const sx = (x) => pad.l + ((x - x0) / (x1 - x0)) * (W - pad.l - pad.r);
  const sy = (y) => pad.t + (1 - (y - y0) / (y1 - y0)) * (H - pad.t - pad.b);
  const xt = xTicks?.filter((v) => v >= x0 && v <= x1) ?? [x0, x0 + (x1 - x0) / 3, x0 + (2 * (x1 - x0)) / 3, x1];
  const paths = data
    .map((s) => `<path d="${s.pts.map(([x, y], i) => `${i ? 'L' : 'M'}${sx(x).toFixed(1)} ${sy(y).toFixed(1)}`).join('')}" stroke="${s.color}"${s.dash ? ' stroke-dasharray="4 3"' : ''} />`)
    .join('');
  const zero = y0 < 0 && y1 > 0 ? `<line class="zero" x1="${pad.l}" x2="${W - pad.r}" y1="${sy(0)}" y2="${sy(0)}" />` : '';
  el.innerHTML = `<div class="chart">
    ${data.length > 1 ? `<ul class="legend">${data.map((s) => `<li><i style="background:${s.color}"></i>${h(s.name)}</li>`).join('')}</ul>` : ''}
    <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="선 그래프: ${h(data.map((s) => s.name).join(', '))}">
      ${yt.map((v) => `<line class="grid-line" x1="${pad.l}" x2="${W - pad.r}" y1="${sy(v)}" y2="${sy(v)}" /><text class="ax" x="${pad.l - 6}" y="${sy(v) + 4}" text-anchor="end">${fmtNum(v)}</text>`).join('')}
      ${zero}
      ${xt.map((v, i) => `<text class="ax" x="${sx(v)}" y="${H - 8}" text-anchor="${v === x0 ? 'start' : v === x1 ? 'end' : 'middle'}">${h(showX(v))}</text>`).join('')}
      <g class="lines">${paths}</g>
      <line class="cursor" y1="${pad.t}" y2="${H - pad.b}" visibility="hidden" />
    </svg>
    <p class="readout" aria-live="polite">${h(unit)}</p>
  </div>`;
  const svg = el.querySelector('svg');
  const cursor = el.querySelector('.cursor');
  const readout = el.querySelector('.readout');
  const move = (ev) => {
    const r = svg.getBoundingClientRect();
    const px = ((ev.clientX - r.left) / r.width) * W;
    const x = x0 + ((px - pad.l) / (W - pad.l - pad.r)) * (x1 - x0);
    const near = data.map((s) => s.pts.reduce((b, p) => (Math.abs(p[0] - x) < Math.abs(b[0] - x) ? p : b)));
    const at = near[0][0];
    cursor.setAttribute('x1', sx(at));
    cursor.setAttribute('x2', sx(at));
    cursor.setAttribute('visibility', 'visible');
    readout.innerHTML = `<b>${h(showX(at))}${yearly && !xLabel ? '년' : ''}</b> ` + data.map((s, i) => `<span><i style="background:${s.color}"></i>${data.length > 1 ? h(s.name) + ' ' : ''}${fmtNum(near[i][1])}</span>`).join(' ') + (unit ? ` <small>${h(unit)}</small>` : '');
  };
  svg.addEventListener('pointermove', move);
  svg.addEventListener('pointerdown', move);
}
