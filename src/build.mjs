#!/usr/bin/env node
// 데이터를 모아 site/data/*.json을 만듭니다.
//   node src/build.mjs            인증키가 있는 부분은 실제 데이터, 없는 부분은 예시 데이터
//   node src/build.mjs --demo     모두 예시 데이터 (네트워크를 쓰지 않음)
// 환경변수: DATA_GO_KR_KEY (공공데이터포털 일반 인증키, Decoding), FRED_API_KEY, TWELVE_DATA_KEY(선택)
// 개인용 출처(야후·구글 시트 등)는 여기서 절대 읽지 않습니다. src/personal.mjs만 씁니다.

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as A from './lib/analytics.mjs';
import { addSnapshot, closesByCode } from './lib/history.mjs';
import { mergeNews, parseFeed, tagNews } from './lib/rss.mjs';
import { clusterStories } from '../site/js/intel/corroboration.js';
import { fetchIndexHistory, fetchLatestStocks } from './providers/datagokr.mjs';
import { demoData } from './providers/demo.mjs';
import { fetchSeriesList } from './providers/twelvedata.mjs';
import { fetchEtfCloses, fetchLatestEtfs, pickEtfs } from './providers/kretf.mjs';
import { FRED_NOTICE, FRED_TERMS_URL, fetchFredIndicators } from './providers/fred.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

async function readJson(path, fallback) {
  try {
    return JSON.parse(await readFile(path, 'utf8'));
  } catch (err) {
    if (fallback !== undefined) return fallback;
    throw err;
  }
}

function parseArgs(argv) {
  const args = { demo: false, out: join(ROOT, 'site', 'data'), today: null };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--demo') args.demo = true;
    else if (argv[i] === '--out') args.out = resolve(argv[++i]);
    else if (argv[i] === '--today') args.today = argv[++i];
  }
  return args;
}

export function indexSummary(history) {
  if (!history || history.length === 0) return null;
  const last = history[history.length - 1];
  const prev = history.length > 1 ? history[history.length - 2] : null;
  const change = last.change ?? (prev ? last.close - prev.close : null);
  const changePct = last.changePct ?? (prev ? (last.close / prev.close - 1) * 100 : null);
  return {
    name: last.name,
    date: last.date,
    close: last.close,
    change: change == null ? null : A.round(change, 2),
    changePct: changePct == null ? null : A.round(changePct, 2),
    spark: history.slice(-30).map((r) => r.close)
  };
}

async function fetchFeed(feed, fetchImpl) {
  const res = await fetchImpl(feed.url, {
    headers: { 'User-Agent': 'QuantScholar RSS reader' },
    signal: AbortSignal.timeout(20000)
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return parseFeed(await res.text());
}

export async function build({
  demo = false,
  out,
  today = null,
  env = process.env,
  fetchImpl = fetch,
  log = console.log,
  configDir = join(ROOT, 'config'),
  wait
} = {}) {
  const sources = await readJson(join(configDir, 'sources.json'));
  const usConfig = await readJson(join(configDir, 'us.json'));
  const { themes } = await readJson(join(configDir, 'themes.json'));
  const { feeds } = await readJson(join(configDir, 'feeds.json'));
  const calendar = await readJson(join(configDir, 'calendar.json'));
  const now = today ? new Date(`${today}T12:00:00Z`) : new Date();
  const dateStr = now.toISOString().slice(0, 10);

  const demoSet = demoData({ themes, usConfig, date: dateStr });
  const krKey = demo ? null : env.DATA_GO_KR_KEY;
  const usKey = demo ? null : env.TWELVE_DATA_KEY;
  const fredKey = demo ? null : env.FRED_API_KEY;

  // 1) 한국 종목·지수
  let krStocks = demoSet.stocks;
  let indexHistory = demoSet.indexHistory;
  let krDemo = true;
  if (krKey) {
    try {
      log('공공데이터포털에서 종목 시세를 가져옵니다…');
      const fetched = await fetchLatestStocks({ serviceKey: krKey, config: sources.datagokr, fetchImpl, today: now });
      const hist = {};
      for (const name of sources.datagokr.indices) {
        hist[name] = await fetchIndexHistory({ serviceKey: krKey, config: sources.datagokr, name, fetchImpl, today: now });
      }
      if (fetched.length) {
        krStocks = fetched;
        indexHistory = hist;
        krDemo = false;
        log(`  종목 ${fetched.length}개, 기준일 ${fetched[0].date}`);
      } else log('  ! 최근 영업일 시세가 비어 있어 예시 데이터를 씁니다');
    } catch (err) {
      log(`  ! 한국 시세를 못 가져와 예시 데이터를 씁니다: ${err.message}`);
    }
  }

  // 2) 미국 시장: 기본은 국내 상장 미국 지수 ETF(공공데이터포털), 유료 라이선스가 있을 때만 Twelve Data
  let us = demoSet.us;
  let usDemo = true;
  let usStripRows = null;
  let usRankRows = null;
  let usSource = { name: '공공데이터포털 금융위원회 증권상품시세정보(국내 상장 미국 지수 ETF)', url: 'https://www.data.go.kr/data/15094806/openapi.do' };
  const etfConf = usConfig.krEtf;
  if (krKey && etfConf) {
    try {
      log('공공데이터포털에서 국내 상장 미국 지수 ETF를 가져옵니다…');
      const etfs = await fetchLatestEtfs({ serviceKey: krKey, config: sources.datagokr, fetchImpl, today: now });
      const picked = pickEtfs(etfs, etfConf.strip, etfConf.exclude);
      for (const e of picked) {
        try {
          e.spark = (await fetchEtfCloses({ serviceKey: krKey, config: sources.datagokr, code: e.code, fetchImpl, today: now })).slice(-30);
        } catch (err) {
          log(`  ! ${e.name} 기록: ${err.message}`);
        }
      }
      if (picked.length) {
        const rankRe = new RegExp(etfConf.rankPattern ?? '미국');
        usStripRows = picked;
        usRankRows = etfs.filter((e) => rankRe.test(e.name));
        us = [...picked, ...usRankRows.filter((e) => !picked.some((p) => p.code === e.code))];
        usDemo = false;
        log(`  ETF ${etfs.length}개 중 띠 ${picked.length}개, 순위 ${usRankRows.length}개, 기준일 ${picked[0].date}`);
      } else log('  ! 규칙에 맞는 ETF가 없어 예시 데이터를 씁니다');
    } catch (err) {
      log(`  ! 국내 상장 미국 ETF를 못 가져와 예시 데이터를 씁니다: ${err.message}`);
    }
  }
  if (usDemo && usKey) {
    log('Twelve Data에서 미국 시세를 가져옵니다…');
    const symbols = [...usConfig.strip, ...usConfig.stocks];
    const fetched = await fetchSeriesList({ apiKey: usKey, config: sources.twelvedata, symbols, fetchImpl, log, wait });
    if (fetched.length) {
      us = fetched;
      usDemo = false;
      usSource = { name: 'Twelve Data', url: 'https://twelvedata.com' };
      log(`  ${fetched.length}/${symbols.length}개 받음`);
    } else log('  ! 미국 시세를 하나도 못 받아 예시 데이터를 씁니다');
  }

  // 3) 뉴스
  let news = demoSet.news;
  let newsDemo = true;
  const feedStatus = [];
  if (!demo) {
    log('뉴스 RSS를 읽습니다…');
    const perFeed = [];
    for (const feed of feeds) {
      try {
        const items = await fetchFeed(feed, fetchImpl);
        perFeed.push({ feed, items });
        feedStatus.push({ id: feed.id, name: feed.name, ok: true, count: items.length });
      } catch (err) {
        feedStatus.push({ id: feed.id, name: feed.name, ok: false, error: err.message });
        log(`  ! ${feed.name}: ${err.message}`);
      }
    }
    if (perFeed.some((p) => p.items.length)) {
      news = mergeNews(perFeed, { max: sources.newsMax ?? 120 });
      newsDemo = false;
    }
  }
  news = tagNews(news, { themes, stocks: A.topByMarketCap(krStocks, 300) });
  const clustered = clusterStories(news);
  news = clustered.items;
  const stories = clustered.stories.slice(0, 15);

  // 3-2) 미국 경제 지표 (FRED, 저작권 없는 공공 자료만)
  let macro = null;
  if (fredKey && usConfig.fred) {
    log('FRED에서 미국 경제 지표를 가져옵니다…');
    macro = await fetchFredIndicators({ apiKey: fredKey, config: usConfig.fred, fetchImpl, today: now, log, wait });
    log(`  지표 ${macro.length}개`);
    if (macro.length === 0) macro = null;
  }

  // 4) 계산
  const topN = sources.breadthTopN ?? 200;
  const breadthStats = A.breadth(krStocks, topN);
  const themeStats = A.themeBoard(krStocks, themes);
  const krRankings = A.allRankings(krStocks, 50, { minTurnover: 1e9 });
  const krIndices = Object.values(indexHistory).map(indexSummary).filter(Boolean);
  const mainIndex = krIndices.find((i) => i.name === '코스피') ?? krIndices[0] ?? null;

  const historyPath = join(out, 'history.json');
  let history = await readJson(historyPath, { days: {} });
  const top = A.topByMarketCap(krStocks, topN);
  if (!krDemo && top[0]?.date) history = addSnapshot(history, top[0].date, top);
  const topHistory = krDemo ? null : closesByCode(history, top.map((s) => s.code));
  const mainCloses = (indexHistory['코스피'] ?? Object.values(indexHistory)[0] ?? []).map((r) => r.close);
  const sentimentInfo = A.sentiment({ breadthStats, indexCloses: mainCloses, topHistory });
  const brief = A.briefing({
    mainIndex,
    breadthStats,
    themes: themeStats,
    sentimentInfo,
    gainers: krRankings.gainers
  });

  const usStrip = usStripRows ?? usConfig.strip.map((s) => us.find((u) => u.code === s.symbol)).filter(Boolean);
  const usStocks = usRankRows ?? us.filter((u) => usConfig.stocks.some((s) => s.symbol === u.code));
  const usCurrency = usStripRows ? 'KRW' : 'USD';
  const usRankings = Object.fromEntries(
    ['volume', 'turnover', 'gainers', 'losers'].map((k) => [k, A.rank(usStocks, k, 50)])
  );

  const market = {
    generatedAt: new Date().toISOString(),
    asOf: { kr: top[0]?.date ?? null, us: us[0]?.date ?? null },
    demo: { kr: krDemo, us: usDemo, news: newsDemo },
    sources: [
      { part: '한국 종목·지수', name: '공공데이터포털 금융위원회 주식시세정보·지수시세정보', url: 'https://www.data.go.kr/data/15094808/openapi.do', demo: krDemo },
      { part: usStripRows ? '미국 시장(국내 상장 ETF, 원화)' : '미국 ETF·종목', name: usSource.name, url: usSource.url, demo: usDemo },
      ...(macro ? [{ part: '미국 경제 지표', name: 'FRED®, Federal Reserve Bank of St. Louis (원자료: 각 지표의 기관)', url: 'https://fred.stlouisfed.org/', demo: false }] : []),
      { part: '뉴스', name: '각 언론사 RSS (제목·링크만)', url: null, demo: newsDemo }
    ],
    notices: macro ? [{ text: FRED_NOTICE, url: FRED_TERMS_URL, terms: 'FRED® API 이용 약관' }] : [],
    kr: {
      indices: krIndices,
      breadth: breadthStats,
      themes: themeStats,
      heatmap: A.heatmap(krStocks, sources.heatmapTopN ?? 12),
      rankings: krRankings,
      sentiment: sentimentInfo,
      briefing: brief
    },
    us: { currency: usCurrency, strip: usStrip, rankings: usRankings, macro },
    feeds: feedStatus,
    stories
  };

  const stockIndex = krStocks
    .map((s) => ({ c: s.code, n: s.name, m: s.market, p: s.close, r: s.changePct, v: s.volume, t: s.turnover, k: s.marketCap }))
    .concat(us.map((s) => ({ c: s.code, n: s.name, m: 'US', cur: s.currency ?? 'USD', p: s.close, r: s.changePct, v: s.volume, t: s.turnover, k: s.currency === 'KRW' ? s.marketCap : null })));

  await mkdir(out, { recursive: true });
  await writeFile(join(out, 'market.json'), JSON.stringify(market));
  await writeFile(join(out, 'news.json'), JSON.stringify({ generatedAt: market.generatedAt, demo: newsDemo, items: news }));
  await writeFile(join(out, 'stocks.json'), JSON.stringify(stockIndex));
  await writeFile(join(out, 'calendar.json'), JSON.stringify(calendar.events ?? []));
  if (!krDemo) await writeFile(historyPath, JSON.stringify(history));
  log(`완료: ${out}`);
  return market;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = parseArgs(process.argv.slice(2));
  build(args).catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
