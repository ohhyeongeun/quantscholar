// arXiv 계량금융(q-fin) 새 논문. 키가 필요 없고, 메타데이터(제목·저자·초록)는 CC0입니다.
// 이용 조건: https://info.arxiv.org/help/api/tou.html — 요청 사이 3초 쉬기, 본문은 저자 저작권이라 링크만.
import { decodeEntities, safeUrl, toIsoDate } from '../lib/rss.mjs';

const BASE = 'https://export.arxiv.org/api/query';
export const ARXIV_NOTICE = 'Thank you to arXiv for use of its open access interoperability.';
export const ARXIV_TERMS_URL = 'https://info.arxiv.org/help/api/tou.html';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const text = (block, name) => {
  const m = block.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`));
  return m ? decodeEntities(m[1].replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim() : '';
};

export function parseArxiv(xml, { summaryMax = 700 } = {}) {
  return [...xml.matchAll(/<entry>[\s\S]*?<\/entry>/g)]
    .map(([b]) => {
      const id = text(b, 'id').match(/abs\/([\w.\-/]+?)(v\d+)?$/)?.[1];
      if (!id) return null;
      const summary = text(b, 'summary');
      return {
        id,
        title: text(b, 'title'),
        authors: [...b.matchAll(/<author>([\s\S]*?)<\/author>/g)].map((m) => text(m[1], 'name')).filter(Boolean),
        cats: [...new Set([...b.matchAll(/<category\b[^>]*term="([^"]+)"/g)].map((m) => m[1]))],
        published: toIsoDate(text(b, 'published')),
        url: safeUrl(`https://arxiv.org/abs/${id}`),
        doi: text(b, 'arxiv:doi') || null,
        summary: summary.length > summaryMax ? `${summary.slice(0, summaryMax).replace(/\s+\S*$/, '')}…` : summary
      };
    })
    .filter((p) => p?.title);
}

export async function fetchPapers({ config, fetchImpl = fetch, log = () => {}, wait = sleep }) {
  const byId = new Map();
  for (const [i, c] of config.categories.entries()) {
    if (i) await wait(3000);
    try {
      const q = new URLSearchParams({ search_query: `cat:${c.id}`, sortBy: 'submittedDate', sortOrder: 'descending', max_results: String(config.perCategory ?? 25) });
      const res = await fetchImpl(`${BASE}?${q}`, { headers: { 'User-Agent': 'QuantScholar data builder' }, signal: AbortSignal.timeout(30000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      for (const p of parseArxiv(await res.text())) byId.set(p.id, p);
    } catch (err) {
      log(`  ! arXiv ${c.id}: ${err.message}`);
    }
  }
  return [...byId.values()].sort((a, b) => (b.published ?? '').localeCompare(a.published ?? ''));
}
