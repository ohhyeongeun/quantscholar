// 뉴스 교차 보도 확인: 여러 매체 제목을 비슷한 것끼리 묶어, 같은 소식을 독립된 매체 몇 곳이 전했는지 셉니다.
// 같은 언론사(예: 한 회사의 여러 RSS)는 한 곳으로 셉니다. 여러 매체가 같은 통신사 기사를 받아 쓴 경우도 있으니
// "여러 곳 보도"가 곧 "사실 확인"은 아닙니다. 판단의 출발점으로만 쓰세요.

const DAY = 86400000;

/** 제목을 글자 2개 묶음(bigram) 집합으로. 한국어·영어 모두 쓸 수 있습니다. */
export function bigrams(title) {
  const s = String(title)
    .toLowerCase()
    .replace(/\[[^\]]*\]|\([^)]*\)/g, ' ') // [속보], (종합) 같은 꼬리표 제거
    .replace(/[^\p{L}\p{N}]+/gu, '');
  const out = new Set();
  for (let i = 0; i < s.length - 1; i++) out.add(s.slice(i, i + 2));
  return out;
}

export function jaccard(a, b) {
  if (!a.size || !b.size) return 0;
  let inter = 0;
  for (const x of a) if (b.has(x)) inter++;
  return inter / (a.size + b.size - inter);
}

/**
 * @param {Array<{title: string, publishedAt?: string, outlet?: string, source?: string}>} items
 * @returns {{items: Array, stories: Array<{id: number, size: number, outlets: string[], headline: string}>}}
 */
export function clusterStories(items, { threshold = 0.38, windowHours = 36 } = {}) {
  const grams = items.map((i) => bigrams(i.title));
  const parent = items.map((_, i) => i);
  const find = (i) => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  const time = items.map((i) => (i.publishedAt ? Date.parse(i.publishedAt) : null));
  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      if (time[i] != null && time[j] != null && Math.abs(time[i] - time[j]) > (windowHours * DAY) / 24) continue;
      if (jaccard(grams[i], grams[j]) >= threshold) parent[find(i)] = find(j);
    }
  }
  const groups = new Map();
  items.forEach((_, i) => {
    const r = find(i);
    if (!groups.has(r)) groups.set(r, []);
    groups.get(r).push(i);
  });
  const stories = [];
  const outItems = items.map((it) => ({ ...it }));
  let id = 0;
  for (const members of groups.values()) {
    const outlets = [...new Set(members.map((i) => items[i].outlet ?? items[i].source ?? '?'))];
    const sid = id++;
    for (const i of members) {
      outItems[i].storyId = sid;
      outItems[i].outlets = outlets.length;
    }
    if (outlets.length > 1) stories.push({ id: sid, size: members.length, outlets, headline: items[members[0]].title });
  }
  stories.sort((a, b) => b.outlets.length - a.outlets.length);
  return { items: outItems, stories };
}

export function corroborationLabel(outlets) {
  if (outlets >= 3) return { level: 'multi', text: `${outlets}개 매체 보도` };
  if (outlets === 2) return { level: 'two', text: '2개 매체 보도' };
  return { level: 'single', text: '한 곳만 보도' };
}
