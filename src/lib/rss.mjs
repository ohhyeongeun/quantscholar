// 의존성 없는 RSS 2.0 / Atom 파서. 제목·링크·시간만 꺼냅니다.

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

export function decodeEntities(text) {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, code) => {
    if (code[0] === '#') {
      const n = code[1].toLowerCase() === 'x' ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return Number.isFinite(n) ? String.fromCodePoint(n) : m;
    }
    return ENTITIES[code.toLowerCase()] ?? m;
  });
}

function unwrap(raw) {
  if (raw == null) return '';
  let s = raw.trim();
  const cdata = s.match(/^<!\[CDATA\[([\s\S]*?)\]\]>$/);
  // CDATA 안에도 &amp; 같은 엔티티를 한 번 더 넣는 피드가 많아 함께 풉니다.
  if (cdata) s = cdata[1];
  s = decodeEntities(s);
  // 제목 안의 태그는 지웁니다.
  return s.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
}

function tag(block, name) {
  const re = new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, 'i');
  const m = block.match(re);
  return m ? m[1] : null;
}

function atomLink(block) {
  const links = [...block.matchAll(/<link\b([^>]*)\/?>/gi)].map((m) => m[1]);
  let fallback = null;
  for (const attrs of links) {
    const href = attrs.match(/href\s*=\s*"([^"]*)"|href\s*=\s*'([^']*)'/i);
    if (!href) continue;
    const url = decodeEntities(href[1] ?? href[2]);
    const rel = attrs.match(/rel\s*=\s*["']([^"']*)["']/i);
    if (!rel || rel[1] === 'alternate') return url;
    fallback ??= url;
  }
  return fallback;
}

export function toIsoDate(value) {
  if (!value) return null;
  const t = Date.parse(value.trim());
  return Number.isNaN(t) ? null : new Date(t).toISOString();
}

// 안전한 링크만 남깁니다 (http/https).
export function safeUrl(url) {
  if (!url) return null;
  try {
    const u = new URL(url.trim());
    return u.protocol === 'http:' || u.protocol === 'https:' ? u.toString() : null;
  } catch {
    return null;
  }
}

export function parseFeed(xml) {
  const items = [];
  const blocks = [...xml.matchAll(/<(item|entry)\b[\s\S]*?<\/\1>/gi)].map((m) => m[0]);
  for (const block of blocks) {
    const title = unwrap(tag(block, 'title'));
    let link = unwrap(tag(block, 'link'));
    if (!link) link = atomLink(block);
    const date =
      toIsoDate(unwrap(tag(block, 'pubDate'))) ??
      toIsoDate(unwrap(tag(block, 'published'))) ??
      toIsoDate(unwrap(tag(block, 'updated'))) ??
      toIsoDate(unwrap(tag(block, 'dc:date')));
    const url = safeUrl(link);
    if (title && url) items.push({ title, url, publishedAt: date });
  }
  return items;
}

export function normalizeTitle(title) {
  return title.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
}

// 여러 피드의 기사를 합치고, 같은 제목은 하나만 남기고, 최신순으로 자릅니다.
export function mergeNews(perFeed, { max = 120 } = {}) {
  const seen = new Set();
  const all = [];
  for (const { feed, items } of perFeed) {
    for (const item of items) {
      const key = normalizeTitle(item.title);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      all.push({ ...item, source: feed.name, sourceId: feed.id, outlet: feed.outlet ?? feed.name, region: feed.region ?? null, lang: feed.lang ?? 'ko' });
    }
  }
  all.sort((a, b) => (b.publishedAt ?? '').localeCompare(a.publishedAt ?? ''));
  return all.slice(0, max);
}

// 테마 키워드와 종목 이름으로 꼬리표를 붙입니다.
export function tagNews(items, { themes = [], stocks = [] } = {}) {
  const names = stocks.filter((s) => s.name && s.name.length >= 2);
  return items.map((item) => {
    const lower = item.title.toLowerCase();
    const themeIds = themes
      .filter((t) => (t.keywords ?? []).some((k) => lower.includes(k.toLowerCase())))
      .map((t) => t.id);
    const codes = names.filter((s) => item.title.includes(s.name)).slice(0, 5).map((s) => s.code);
    return { ...item, themes: themeIds, codes };
  });
}
