// 화면과 테스트가 같이 쓰는 표시 도우미. 브라우저와 Node 모두에서 돌아갑니다.
import { LANG, LOCALE } from './lang.js';

export function pct(v) {
  if (v == null || !Number.isFinite(v)) return '—';
  return `${v > 0 ? '+' : ''}${v.toFixed(2)}%`;
}

export function dir(v) {
  if (v == null || !Number.isFinite(v) || v === 0) return 'flat';
  return v > 0 ? 'up' : 'down';
}

export function price(v, market) {
  if (v == null || !Number.isFinite(v)) return '—';
  if (market === 'US') return `$${v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  return v.toLocaleString(LOCALE, { maximumFractionDigits: 2 });
}

// 큰 수를 한국식 단위로: 1.2조, 3,400억, 56만
export function bigKr(v) {
  if (v == null || !Number.isFinite(v)) return '—';
  const a = Math.abs(v);
  const sign = v < 0 ? '-' : '';
  if (LANG !== 'ko') return new Intl.NumberFormat(LOCALE, { notation: 'compact', maximumFractionDigits: 1 }).format(v);
  if (a >= 1e12) return `${sign}${(a / 1e12).toFixed(a >= 1e14 ? 0 : 1)}조`;
  if (a >= 1e8) return `${sign}${Math.round(a / 1e8).toLocaleString('ko-KR')}억`;
  if (a >= 1e4) return `${sign}${Math.round(a / 1e4).toLocaleString('ko-KR')}만`;
  return `${sign}${Math.round(a).toLocaleString('ko-KR')}`;
}

export function bigUs(v) {
  if (v == null || !Number.isFinite(v)) return '—';
  const a = Math.abs(v);
  if (a >= 1e9) return `${(v / 1e9).toFixed(2)}B`;
  if (a >= 1e6) return `${(v / 1e6).toFixed(2)}M`;
  if (a >= 1e3) return `${(v / 1e3).toFixed(1)}K`;
  return String(Math.round(v));
}

export function ymdLabel(s) {
  if (!s) return '';
  const d = String(s).replace(/-/g, '');
  return `${d.slice(0, 4)}.${d.slice(4, 6)}.${d.slice(6, 8)}`;
}

// "3분 전", "2시간 전", 하루가 넘으면 날짜
export function ago(iso, now = Date.now()) {
  if (!iso) return '';
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return '';
  const m = Math.round((now - t) / 60000);
  if (LANG !== 'ko' && m < 1440) {
    const rtf = new Intl.RelativeTimeFormat(LOCALE, { numeric: 'auto' });
    return m < 1 ? rtf.format(0, 'second') : m < 60 ? rtf.format(-m, 'minute') : rtf.format(-Math.round(m / 60), 'hour');
  }
  if (LANG !== 'ko') return new Date(t).toLocaleDateString(LOCALE, { month: 'short', day: 'numeric' });
  if (m < 1) return '방금';
  if (m < 60) return `${m}분 전`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}시간 전`;
  const d = new Date(t);
  return `${d.getMonth() + 1}월 ${d.getDate()}일`;
}

// 스파크라인 SVG path (0..w, 0..h)
export function sparkPath(values, w = 100, h = 30) {
  const vals = (values ?? []).filter((v) => Number.isFinite(v));
  if (vals.length < 2) return '';
  const lo = Math.min(...vals);
  const hi = Math.max(...vals);
  const span = hi - lo || 1;
  return vals
    .map((v, i) => {
      const x = (i / (vals.length - 1)) * w;
      const y = h - ((v - lo) / span) * h;
      return `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
}

// 반원 게이지 위의 점 (점수 0~100 → 왼쪽~오른쪽)
export function gaugePoint(score, cx = 100, cy = 100, r = 80) {
  const s = Math.min(100, Math.max(0, score));
  const angle = Math.PI * (1 - s / 100);
  return { x: +(cx + r * Math.cos(angle)).toFixed(2), y: +(cy - r * Math.sin(angle)).toFixed(2) };
}

// 등락률 → 배경 진하기 (0~1)
export function intensity(v, cap = 4) {
  if (v == null || !Number.isFinite(v)) return 0;
  return Math.min(1, Math.abs(v) / cap);
}

export function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

// 검색: 이름이나 코드에 들어 있으면 맞음. 코드 일치와 이름 앞부분 일치를 먼저.
export function searchStocks(list, query, limit = 10) {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const scored = [];
  for (const s of list) {
    const name = s.n.toLowerCase();
    const code = s.c.toLowerCase();
    const alias = s.e?.toLowerCase() ?? ''; // 영어 이름
    let score = -1;
    if (code === q) score = 0;
    else if (name.startsWith(q) || alias.startsWith(q)) score = 1;
    else if (code.startsWith(q)) score = 2;
    else if (name.includes(q) || alias.includes(q)) score = 3;
    if (score >= 0) scored.push([score, s]);
  }
  scored.sort((a, b) => a[0] - b[0] || (b[1].k ?? 0) - (a[1].k ?? 0));
  return scored.slice(0, limit).map(([, s]) => s);
}
