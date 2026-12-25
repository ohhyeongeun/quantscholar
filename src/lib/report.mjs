// 날짜별 시장 보고서 자료. 숫자만 모으고, 문장은 화면(site/js/report.js)에서 만듭니다.
//   reports/index.json      { days: [{ date, r, headline }] }  최근 날짜부터
//   reports/YYYYMMDD.json   그날의 보고서
//   reports/news.json       { days: { YYYYMMDD: [뉴스 제목] } }  시세는 다음 영업일에 나오므로 제목을 먼저 모아 둡니다
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const TERMS = [3, 10, 30];
const CURRENCIES = ['USD', 'JPY', 'EUR', 'CNY'];

const readJson = (path, fallback) => readFile(path, 'utf8').then(JSON.parse).catch(() => fallback);
const ymd = (s) => String(s ?? '').replace(/-/g, '');

/** 기사 시각 → 한국 날짜(YYYYMMDD) */
export function kstDay(iso) {
  const t = Date.parse(iso);
  return Number.isNaN(t) ? null : ymd(new Date(t + 9 * 3600e3).toISOString().slice(0, 10));
}

/** 뉴스 제목을 한국 날짜별로 쌓습니다. 여러 매체가 전한 것, 종목·테마가 걸린 것, 최근 것 순으로 하루 max개. */
export function addNews(days, items, { max = 10, keepDays = 14 } = {}) {
  const out = structuredClone(days ?? {});
  for (const n of items ?? []) {
    const day = kstDay(n.publishedAt);
    if (!day || n.region === '해외' || /^\s*\[(인사|부고|포토|게시판)\]/.test(n.title) || !/^https:\/\//.test(n.url ?? '')) continue;
    const row = { t: n.title, u: n.url, s: n.outlet ?? n.source, o: n.outlets ?? 1, k: (n.codes?.length ?? 0) + (n.themes?.length ?? 0), at: n.publishedAt, id: n.storyId };
    const list = (out[day] ??= []);
    const i = list.findIndex((x) => x.u === row.u);
    if (i >= 0) list[i] = row;
    else list.push(row);
  }
  for (const day of Object.keys(out)) {
    const seen = new Set();
    out[day] = out[day]
      .sort((a, b) => b.o - a.o || Math.min(b.k, 1) - Math.min(a.k, 1) || b.at.localeCompare(a.at))
      // 같은 소식은 한 번만. 묶음 번호는 그때그때 새로 매기므로 저장하지 않습니다.
      .filter((x) => x.id == null || (!seen.has(x.id) && seen.add(x.id)))
      .slice(0, max)
      .map(({ id, ...x }) => x);
  }
  for (const day of Object.keys(out).sort().slice(0, -keepDays)) delete out[day];
  return out;
}

const stock = (s) => ({ c: s.code, n: s.name, p: s.close, r: s.changePct, t: s.turnover });

/** 업종 지수만: 'KOSPI시리즈' 가운데 규모·파생 지수(코스피 …)와 여러 업종을 합친 '제조'는 뺍니다. */
export function sectorsOf(krx) {
  return (krx?.indices ?? [])
    .filter((x) => x.g === 'KOSPI시리즈' && !x.n.startsWith('코스피') && x.n !== '제조' && Number.isFinite(x.r))
    .map((x) => ({ n: x.n, r: x.r }))
    .sort((a, b) => b.r - a.r);
}

/** stocks: 시가총액 상위 종목. krx·bonds·fx는 날짜가 보고서와 같을 때만 씁니다. */
export function makeReport({ date, kr, stocks, krx, bonds, fx, news, previous }) {
  const moved = stocks.filter((s) => Number.isFinite(s.changePct));
  const byMove = [...moved].sort((a, b) => b.changePct - a.changePct);
  const { up, down, flat, total } = kr.breadth;
  const krBonds = ymd(bonds?.kr?.date) === date ? bonds.kr.items : [];
  return {
    date,
    headline: kr.briefing.headline,
    indices: kr.indices.filter((i) => ymd(i.date) === date).map((i) => ({ n: i.name, p: i.close, d: i.change, r: i.changePct })),
    breadth: { up, down, flat, total },
    sectors: ymd(krx?.date) === date ? sectorsOf(krx) : [],
    up: byMove.filter((s) => s.changePct > 0).slice(0, 5).map(stock),
    down: byMove.filter((s) => s.changePct < 0).reverse().slice(0, 5).map(stock),
    active: [...stocks].sort((a, b) => (b.turnover ?? 0) - (a.turnover ?? 0)).slice(0, 5).map(stock),
    themes: (kr.themes?.all ?? []).map((t) => ({ n: t.name, r: t.avgChangePct })),
    bonds: TERMS.map((term) => krBonds.find((b) => b.kind === '지표' && b.term === term && b.name.startsWith('국고') && Number.isFinite(b.yield)))
      .filter(Boolean)
      .map((b) => {
        const was = previous?.bonds?.find((x) => x.n === b.name);
        return { m: b.term, n: b.name, y: b.yield, d: was ? +(b.yield - was.y).toFixed(3) : null };
      }),
    fx: ymd(fx?.date) === date ? CURRENCIES.map((c) => fx.items.find((x) => x.code === c)).filter(Boolean).map((x) => ({ c: x.code, n: x.name, u: x.unit, p: x.krw, r: x.change == null ? null : x.change * 100 })) : [],
    news: (news ?? []).map(({ t, u, s, o }) => ({ t, u, s, o }))
  };
}

/** 뉴스 제목을 쌓고, 새 시세가 있으면 그날 보고서를 씁니다. kr이 없으면(시세를 못 받음) 제목만 쌓습니다. */
export async function writeReports({ out, date, kr, stocks, news, generatedAt }) {
  const dir = join(out, 'reports');
  await mkdir(dir, { recursive: true });
  const store = await readJson(join(dir, 'news.json'), { days: {} });
  const newsDays = addNews(store.days, news);
  await writeFile(join(dir, 'news.json'), JSON.stringify({ days: newsDays }));
  if (!kr || !/^\d{8}$/.test(date ?? '')) return null;

  const [krx, bonds, fx] = await Promise.all(['krx', 'bonds', 'fx'].map((n) => readJson(join(out, `${n}.json`), null)));
  const index = await readJson(join(dir, 'index.json'), { days: [] });
  const file = (d) => join(dir, `${d}.json`);
  const before = index.days.find((d) => d.date < date);
  const report = makeReport({ date, kr, stocks, krx, bonds, fx, news: newsDays[date], previous: before ? await readJson(file(before.date), null) : null });
  // 같은 날을 다시 만들 때, 이번에 못 받은 칸은 먼저 받아 둔 것을 지우지 않습니다.
  const old = await readJson(file(date), null);
  for (const k of ['sectors', 'bonds', 'fx', 'news']) if (!report[k].length && old?.[k]?.length) report[k] = old[k];
  await writeFile(file(date), JSON.stringify({ generatedAt, ...report }));
  const main = report.indices.find((i) => i.n === '코스피') ?? report.indices[0];
  const days = [{ date, r: main?.r ?? null, headline: report.headline }, ...index.days.filter((d) => d.date !== date)].sort((a, b) => b.date.localeCompare(a.date));
  await writeFile(join(dir, 'index.json'), JSON.stringify({ generatedAt, days }));
  return report;
}
