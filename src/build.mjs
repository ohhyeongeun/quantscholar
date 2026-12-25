#!/usr/bin/env node
// 데이터를 모아 site/data/*.json을 만듭니다.
//   node src/build.mjs            인증키가 있는 부분은 실제 데이터, 없는 부분은 예시 데이터
//   node src/build.mjs --demo     모두 예시 데이터 (네트워크를 쓰지 않음)
//   node src/build.mjs --only companies,papers,bonds,taiwan,derivatives,fx,uslisted   키가 필요 없는 자료만 골라 다시 받기(다른 파일은 그대로)
// 환경변수: DATA_GO_KR_KEY (공공데이터포털 일반 인증키, Decoding), FRED_API_KEY, TWELVE_DATA_KEY(선택),
//           SEC_USER_AGENT(선택. SEC가 권하는 "이름 연락처" 꼴)
// 세계은행 지표는 키 없이 받습니다(예시 모드에서는 받지 않음).
// 개인용 출처(야후·구글 시트 등)는 여기서 절대 읽지 않습니다. src/personal.mjs만 씁니다.

import { existsSync } from 'node:fs';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as A from './lib/analytics.mjs';
import { addSnapshot, closesByCode } from './lib/history.mjs';
import { writeReports } from './lib/report.mjs';
import { mergeNews, parseFeed, tagNews } from './lib/rss.mjs';
import { clusterStories } from '../site/js/intel/corroboration.js';
import { fetchIndexHistory, fetchLatestStocks, fetchStockCloses } from './providers/datagokr.mjs';
import { alignCloses } from './lib/riskdata.mjs';
import { demoData } from './providers/demo.mjs';
import { fetchSeriesList } from './providers/twelvedata.mjs';
import { fetchEtfCloses, fetchLatestEtfs, pickEtfs } from './providers/kretf.mjs';
import { FRED_NOTICE, FRED_TERMS_URL, fetchFredIndicators } from './providers/fred.mjs';
import { fetchFredCatalog } from './providers/fred-catalog.mjs';
import { fetchKrxAll } from './providers/krx-all.mjs';
import { WB_TERMS_URL, fetchWorld } from './providers/worldbank.mjs';
import { pickAbroad } from './providers/abroad.mjs';
import { publicRegistry } from './providers/registry.mjs';
import { SEC_URL, companySummary, fetchCompanies } from './providers/sec.mjs';
import { FISCAL_URL, fetchCurves, fetchTreasuries } from './providers/sovereign.mjs';
import { ECB_FX_URL, fetchEcbFx } from './providers/ecbfx.mjs';
import { FTD_URL, fetchUsListed } from './providers/uslisted.mjs';
import { OGDL_NOTICE, OGDL_URL, fetchTaifex, fetchTaiwanStocks } from './providers/taiwan.mjs';
import { fetchKrBonds } from './providers/krbonds.mjs';
import { ARXIV_NOTICE, ARXIV_TERMS_URL, fetchPapers } from './providers/arxiv.mjs';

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
  const args = { demo: false, only: null, out: join(ROOT, 'site', 'data'), today: null };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--demo') args.demo = true;
    else if (argv[i] === '--only') args.only = String(argv[++i] ?? '').split(',').filter(Boolean);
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

/** 기업 재무(SEC EDGAR)와 논문(arXiv)을 받아 씁니다. 받지 못하면 지난번 파일을 그대로 둡니다. */
export async function buildResearch({ out, parts = ['companies', 'papers'], env = process.env, fetchImpl = fetch, log = console.log, configDir = join(ROOT, 'config'), wait } = {}) {
  const generatedAt = new Date().toISOString();
  const done = { companies: false, papers: false };
  await mkdir(out, { recursive: true });
  if (parts.includes('companies')) {
    const cfg = await readJson(join(configDir, 'companies.json'), null);
    if (cfg) {
      log('SEC EDGAR에서 미국 기업 재무제표를 가져옵니다…');
      const list = await fetchCompanies({ config: cfg, fetchImpl, log, wait, ...(env.SEC_USER_AGENT ? { userAgent: env.SEC_USER_AGENT } : {}) });
      log(`  기업 ${list.length}곳`);
      if (list.length) {
        const dir = join(out, 'company');
        await mkdir(dir, { recursive: true });
        // 일부만 받았을 때는 지난번에 받은 회사를 목록에서 빼지 않습니다.
        const prev = await readJson(join(dir, 'index.json'), { items: [] });
        const known = new Set(cfg.companies.map((c) => c.ticker));
        const items = new Map(prev.items.filter((x) => known.has(x.t)).map((x) => [x.t, x]));
        for (const c of list) {
          if (!/^[A-Z.]{1,8}$/.test(c.ticker)) continue;
          items.set(c.ticker, companySummary(c));
          await writeFile(join(dir, `${c.ticker}.json`), JSON.stringify({ generatedAt, ...c }));
        }
        await writeFile(join(dir, 'index.json'), JSON.stringify({ generatedAt, items: cfg.companies.map((c) => items.get(c.ticker)).filter(Boolean) }));
        done.companies = true;
      }
    }
  }
  if (parts.includes('papers')) {
    const cfg = await readJson(join(configDir, 'papers.json'), null);
    if (cfg) {
      log('arXiv에서 계량금융 새 논문을 가져옵니다…');
      const items = await fetchPapers({ config: cfg, fetchImpl, log, wait });
      log(`  논문 ${items.length}편`);
      if (items.length) {
        await writeFile(join(out, 'papers.json'), JSON.stringify({ generatedAt, notice: ARXIV_NOTICE, terms: ARXIV_TERMS_URL, categories: cfg.categories, items }));
        done.papers = true;
      }
    }
  }
  return done;
}

export const MARKET_PARTS = ['bonds', 'taiwan', 'derivatives', 'fx', 'uslisted'];

// wait를 바꿔 넣으면(시험) 포털 재시도도 쉬지 않습니다.
async function readSources(configDir, wait) {
  const cfg = await readJson(join(configDir, 'sources.json'));
  if (wait && cfg.datagokr?.retryDelaysMs) cfg.datagokr.retryDelaysMs = cfg.datagokr.retryDelaysMs.map(() => 0);
  return cfg;
}

/** 세계 채권·대만 주식·선물옵션·환율·미국 상장 세계 기업을 받아 씁니다. 하나가 실패해도 나머지는 쓰고, 실패한 파일은 지난번 것을 그대로 둡니다. */
export async function buildMarkets({ out, parts = MARKET_PARTS, env = process.env, fetchImpl = fetch, log = console.log, configDir = join(ROOT, 'config'), today = new Date(), wait } = {}) {
  const generatedAt = new Date().toISOString();
  const done = Object.fromEntries(MARKET_PARTS.map((p) => [p, false]));
  await mkdir(out, { recursive: true });
  const attempt = async (name, fn) => {
    if (!parts.includes(name)) return;
    try {
      const data = await fn();
      if (!data) {
        log(`  ! ${name}: 받은 자료가 없어 지난번 파일을 그대로 둡니다`);
        return;
      }
      await writeFile(join(out, `${name}.json`), JSON.stringify({ generatedAt, ...data }));
      done[name] = true;
    } catch (err) {
      log(`  ! ${name}: ${err.message}`);
    }
  };
  log('세계 국채, 대만 주식, 선물·옵션, 환율을 가져옵니다…');
  await attempt('bonds', async () => {
    const prev = await readJson(join(out, 'bonds.json'), {});
    const fresh = await fetchCurves({ fetchImpl, today, log });
    // 이번에 못 받은 나라는 지난번 곡선을 날짜와 함께 둡니다.
    const curves = [...fresh, ...(prev.curves ?? []).filter((c) => !fresh.some((x) => x.id === c.id))];
    let treasuries = prev.treasuries ?? null;
    try {
      treasuries = (await fetchTreasuries({ fetchImpl })) ?? treasuries;
    } catch (err) {
      log(`  ! 미국 국채 목록: ${err.message}`);
    }
    let kr = prev.kr ?? null;
    if (env.DATA_GO_KR_KEY) {
      try {
        const cfg = await readSources(configDir, wait);
        const items = await fetchKrBonds({ serviceKey: env.DATA_GO_KR_KEY, config: cfg.datagokr, fetchImpl, today });
        if (items.length) kr = { date: items[0].date, items };
      } catch (err) {
        log(`  ! 한국 채권${err.retryable ? '' : '(포털에서 채권시세정보 활용 신청이 필요합니다)'}: ${err.message.split(env.DATA_GO_KR_KEY).join('***')}`);
      }
    }
    log(`  국채 곡선 ${fresh.length}곳, 미국 국채 ${treasuries?.items.length ?? 0}종목, 한국 채권 ${kr?.items.length ?? 0}종목`);
    return fresh.length ? { curves, treasuries, kr } : null;
  });
  await attempt('taiwan', async () => {
    const d = await fetchTaiwanStocks({ fetchImpl, log });
    if (d) log(`  대만 주식 ${d.items.length}종목, 기준일 ${d.date}`);
    return d;
  });
  await attempt('derivatives', async () => {
    const d = await fetchTaifex({ fetchImpl, log });
    if (d) log(`  선물 ${d.futures.length}개, 옵션 만기 ${d.options.chains.length}개, 기준일 ${d.date}`);
    return d;
  });
  await attempt('fx', async () => {
    const d = await fetchEcbFx({ fetchImpl });
    if (d) log(`  환율 ${d.items.length}개 통화, 기준일 ${d.date}`);
    return d;
  });
  if (env.SEC_USER_AGENT) {
    await attempt('uslisted', async () => {
      const cfg = await readJson(join(configDir, 'us-listed.json'));
      const d = await fetchUsListed({ companies: cfg.companies, userAgent: env.SEC_USER_AGENT, fetchImpl, today });
      if (d) log(`  미국 상장 세계 기업 ${d.items.length}곳, ${d.date} 종가까지`);
      return d;
    });
  }
  return done;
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
  const sources = await readSources(configDir, wait);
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
  let allEtfs = null;
  if (krKey && etfConf) {
    try {
      log('공공데이터포털에서 국내 상장 미국 지수 ETF를 가져옵니다…');
      const etfs = await fetchLatestEtfs({ serviceKey: krKey, config: sources.datagokr, fetchImpl, today: now });
      allEtfs = etfs;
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

  // 3-3) FRED 분야별 목록 (공공 자료 태그가 있는 시리즈만)
  let fredCatalog = null;
  if (fredKey) {
    const cfg = await readJson(join(configDir, 'fred-catalog.json'), null);
    if (cfg) {
      log('FRED 분야별 목록을 만듭니다…');
      try {
        fredCatalog = await fetchFredCatalog({ apiKey: fredKey, config: cfg, fetchImpl, today: now, log, wait });
        log(`  시리즈 ${fredCatalog.index.length}개, 저작권·조건 때문에 뺀 것 ${fredCatalog.skipped}개`);
        if (fredCatalog.index.length === 0) fredCatalog = null;
      } catch (err) {
        log(`  ! FRED 목록: ${String(err.message).split(fredKey).join('***')}`);
      }
    }
  }

  // 3-4) 한국거래소 상장 자료 전체 (공공데이터포털, 공공누리 제1유형)
  let krx = null;
  if (krKey) {
    log('공공데이터포털에서 지수 전체·ETF·ETN·ELW를 가져옵니다…');
    try {
      krx = await fetchKrxAll({ serviceKey: krKey, config: sources.datagokr, fetchImpl, today: now, log });
      log(`  지수 ${krx.indices.length}개, ETF ${krx.etf.length}개, ETN ${krx.etn.length}개, ELW ${krx.elw.length}개`);
      if (!krx.indices.length && !krx.etf.length && !krx.etn.length && !krx.elw.length) krx = null;
    } catch (err) {
      log(`  ! 한국거래소 전체: ${err.message}`);
    }
  }

  // 3-5) 세계 각국 지표 (세계은행, CC BY 4.0 지표만)
  let world = null;
  if (!demo) {
    const cfg = await readJson(join(configDir, 'world.json'), null);
    if (cfg) {
      log('세계은행에서 나라별 지표를 가져옵니다…');
      try {
        world = await fetchWorld({ config: cfg, fetchImpl, today: now, log, wait });
        log(`  나라 ${world.countries.length}곳, 지표 ${world.indicators.length}개`);
        if (world.indicators.length === 0) world = null;
      } catch (err) {
        log(`  ! 세계은행: ${err.message}`);
      }
    }
  }

  // 3-6) 나라별 증시 (해외 대표 지수를 따르는 국내 상장 ETF, 공공누리 제1유형)
  let abroad = null;
  if (allEtfs?.length) {
    const cfg = await readJson(join(configDir, 'abroad.json'), null);
    if (cfg) {
      const regions = pickAbroad(allEtfs, cfg);
      for (const r of regions) {
        for (const e of r.items) {
          try {
            e.spark = (await fetchEtfCloses({ serviceKey: krKey, config: sources.datagokr, code: e.code, fetchImpl, today: now })).slice(-30);
          } catch (err) {
            log(`  ! ${e.name} 기록: ${err.message}`);
          }
        }
      }
      const n = regions.reduce((a, r) => a + r.items.length, 0);
      log(`나라별 증시: ${regions.length}곳, ETF ${n}개`);
      if (n) abroad = { date: regions[0].items[0].date, regions };
    }
  }

  // 3-7) 위험 화면: 시가총액 상위 종목과 코스피의 1년 일별 종가 (공공누리 제1유형)
  let risk = null;
  if (krKey && !krDemo && sources.risk?.topN) {
    try {
      log('공공데이터포털에서 위험 화면용 1년 기록을 가져옵니다…');
      const cfg = { ...sources.datagokr, historyDays: sources.risk.days ?? 380 };
      const idx = await fetchIndexHistory({ serviceKey: krKey, config: cfg, name: sources.risk.index ?? '코스피', fetchImpl, today: now });
      const top = [...krStocks].filter((s) => s.marketCap).sort((a, b) => b.marketCap - a.marketCap).slice(0, sources.risk.topN);
      const rows = [];
      for (const s of top) {
        try {
          rows.push({ code: s.code, name: s.name, rows: await fetchStockCloses({ serviceKey: krKey, config: sources.datagokr, code: s.code, days: sources.risk.days ?? 380, fetchImpl, today: now }) });
        } catch (err) {
          log(`  ! ${s.name} 기록: ${err.message}`);
        }
      }
      if (idx.length >= 60) {
        risk = { indexName: sources.risk.index ?? '코스피', ...alignCloses(idx.map((r) => ({ date: r.date, close: r.close })), rows) };
        log(`  위험 화면: ${risk.dates.length}일, 종목 ${risk.stocks.length}개`);
      } else log('  ! 지수 기록이 짧아 위험 화면 자료를 만들지 않습니다');
    } catch (err) {
      log(`  ! 위험 화면: ${err.message}`);
    }
  }

  // 3-8) 기업 재무와 논문 (키 없음)
  const research = demo ? { companies: false, papers: false } : await buildResearch({ out, env, fetchImpl, log, configDir, wait });

  // 3-9) 세계 채권, 대만 주식, 선물·옵션 (키 없음. 한국 채권만 공공데이터포털 키)
  if (!demo) await buildMarkets({ out, env, fetchImpl, log, configDir, today: now, wait });
  const has = (name) => !demo && existsSync(join(out, `${name}.json`));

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
      ...(macro || fredCatalog ? [{ part: '미국 경제 지표', name: 'FRED®, Federal Reserve Bank of St. Louis (원자료: 각 지표의 기관)', url: 'https://fred.stlouisfed.org/', demo: false }] : []),
      ...(krx ? [{ part: '한국거래소 지수·상장상품 전체', name: '공공데이터포털 금융위원회 지수시세정보·증권상품시세정보(공공누리 제1유형)', url: 'https://www.data.go.kr/data/15094807/openapi.do', demo: false }] : []),
      ...(risk ? [{ part: '위험 화면(상위 종목·코스피 1년 종가)', name: '공공데이터포털 금융위원회 주식시세정보·지수시세정보(공공누리, 포털 안내 참고)', url: 'https://www.data.go.kr/data/15094808/openapi.do', demo: false }] : []),
      ...(abroad ? [{ part: '나라별 증시(국내 상장 해외 지수 ETF, 원화)', name: '공공데이터포털 금융위원회 증권상품시세정보(공공누리 제1유형)', url: 'https://www.data.go.kr/data/15094806/openapi.do', demo: false }] : []),
      ...(world ? [{ part: '세계 각국 지표', name: 'The World Bank: World Development Indicators (CC BY 4.0)', url: 'https://data.worldbank.org/', demo: false }] : []),
      ...(research.companies ? [{ part: '미국 기업 재무제표', name: 'SEC EDGAR (U.S. Securities and Exchange Commission)', url: SEC_URL, demo: false }] : []),
      ...(research.papers ? [{ part: '논문', name: 'arXiv (메타데이터 CC0)', url: 'https://arxiv.org/list/q-fin/recent', demo: false }] : []),
      ...(has('bonds') ? [
        { part: '나라별 국채 금리', name: '미국 재무부, 일본 재무성(PDL1.0), Deutsche Bundesbank, Norges Bank', url: 'https://home.treasury.gov/resource-center/data-chart-center/interest-rates/TextView?type=daily_treasury_yield_curve', demo: false },
        { part: '미국 국채 목록', name: 'U.S. Treasury Fiscal Data', url: FISCAL_URL, demo: false }
      ] : []),
      ...(has('taiwan') ? [{ part: '대만 주식', name: '臺灣證券交易所, 證券櫃檯買賣中心 (정부 데이터 개방 라이선스)', url: 'https://data.gov.tw/dataset/11549', demo: false }] : []),
      ...(has('derivatives') ? [{ part: '선물·옵션', name: '臺灣期貨交易所 (정부 데이터 개방 라이선스)', url: 'https://data.gov.tw/dataset/11320', demo: false }] : []),
      ...(has('fx') ? [{ part: '환율', name: 'European Central Bank (원화 값은 계산)', url: ECB_FX_URL, demo: false }] : []),
      ...(has('uslisted') ? [{ part: '미국에 상장된 세계 기업', name: 'U.S. Securities and Exchange Commission, Fails-to-Deliver Data', url: FTD_URL, demo: false }] : []),
      { part: '뉴스', name: '각 언론사 RSS (제목·링크만)', url: null, demo: newsDemo }
    ],
    notices: [
      ...(macro || fredCatalog ? [{ text: FRED_NOTICE, url: FRED_TERMS_URL, terms: 'FRED® API 이용 약관' }] : []),
      ...(world ? [{ text: 'World Bank data are used under the Creative Commons Attribution 4.0 International License (CC BY 4.0).', url: WB_TERMS_URL, terms: '세계은행 데이터 이용 조건' }] : []),
      ...(research.papers ? [{ text: ARXIV_NOTICE, url: ARXIV_TERMS_URL, terms: 'arXiv API 이용 조건' }] : []),
      ...(has('taiwan') || has('derivatives') ? [{ text: OGDL_NOTICE, url: OGDL_URL, terms: '대만 정부 데이터 개방 라이선스' }] : []),
      ...(has('bonds') ? [{ text: 'Source: U.S. Department of the Treasury; 財務省ホームページ（国債金利情報を加工して作成）; Deutsche Bundesbank; Norges Bank.', url: 'https://www.mof.go.jp/about_mof/notice/index.html', terms: '일본 재무성 이용 조건' }] : [])
    ],
    extras: { fred: Boolean(fredCatalog), krx: Boolean(krx), world: Boolean(world), abroad: Boolean(abroad), risk: Boolean(risk), companies: research.companies, papers: research.papers },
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

  // 실시간으로 못 받았을 때: 지난번에 받은 실제 시세가 있으면 예시 데이터로 덮지 않고 그대로 둡니다.
  const prevMarket = demo ? null : await readJson(join(out, 'market.json'), null);
  const prevStocks = demo ? null : await readJson(join(out, 'stocks.json'), null);
  let keepKr = null;
  let keepUs = null;
  if (krKey && krDemo && prevMarket?.demo?.kr === false && Array.isArray(prevStocks)) {
    keepKr = prevStocks.filter((r) => r.m !== 'US');
    market.kr = A.relabelSentiment(prevMarket.kr);
    market.asOf.kr = prevMarket.asOf?.kr ?? null;
    market.demo.kr = false;
    market.sources[0] = { ...market.sources[0], demo: false, stale: true };
    log(`  한국 시세는 지난번 실제 값(${market.asOf.kr})을 그대로 둡니다`);
  }
  if (krKey && usDemo && prevMarket?.demo?.us === false && Array.isArray(prevStocks)) {
    keepUs = prevStocks.filter((r) => r.m === 'US');
    market.us = { ...market.us, currency: prevMarket.us?.currency, strip: prevMarket.us?.strip, rankings: prevMarket.us?.rankings };
    market.asOf.us = prevMarket.asOf?.us ?? null;
    market.demo.us = false;
    const prevSrc = prevMarket.sources?.find((x) => x.part?.startsWith('미국'));
    market.sources[1] = { ...(prevSrc ?? market.sources[1]), demo: false, stale: true };
    log(`  미국 시장은 지난번 실제 값(${market.asOf.us})을 그대로 둡니다`);
  }
  // 이번에 못 받은 추가 화면은 지난번 파일이 남아 있으면 그대로 씁니다.
  if (!demo) {
    market.extras = {
      fred: Boolean(fredCatalog) || existsSync(join(out, 'fred', 'index.json')),
      krx: Boolean(krx) || existsSync(join(out, 'krx.json')),
      world: Boolean(world) || existsSync(join(out, 'world', 'index.json')),
      abroad: Boolean(abroad) || existsSync(join(out, 'abroad.json')),
      risk: Boolean(risk) || existsSync(join(out, 'risk.json')),
      companies: existsSync(join(out, 'company', 'index.json')),
      papers: existsSync(join(out, 'papers.json')),
      ...Object.fromEntries(MARKET_PARTS.map((n) => [n, has(n)]))
    };
  }

  const stockIndex = krStocks
    .map((s) => ({ c: s.code, n: s.name, m: s.market, p: s.close, r: s.changePct, v: s.volume, t: s.turnover, k: s.marketCap }))
    .concat(us.map((s) => ({ c: s.code, n: s.name, m: 'US', cur: s.currency ?? 'USD', p: s.close, r: s.changePct, v: s.volume, t: s.turnover, k: s.currency === 'KRW' ? s.marketCap : null })));
  const stockRows = keepKr || keepUs
    ? [...(keepKr ?? stockIndex.filter((r) => r.m !== 'US')), ...(keepUs ?? stockIndex.filter((r) => r.m === 'US'))]
    : stockIndex;

  await mkdir(out, { recursive: true });
  await writeFile(join(out, 'market.json'), JSON.stringify(market));
  await writeFile(join(out, 'news.json'), JSON.stringify({ generatedAt: market.generatedAt, demo: newsDemo, items: news }));
  await writeFile(join(out, 'stocks.json'), JSON.stringify(stockRows));
  await writeFile(join(out, 'providers.json'), JSON.stringify(publicRegistry()));
  await writeFile(join(out, 'calendar.json'), JSON.stringify(calendar.events ?? []));
  if (!krDemo) await writeFile(historyPath, JSON.stringify(history));
  if (fredCatalog) {
    const dir = join(out, 'fred');
    await rm(dir, { recursive: true, force: true });
    await mkdir(join(dir, 's'), { recursive: true });
    await writeFile(join(dir, 'index.json'), JSON.stringify({ generatedAt: market.generatedAt, topics: fredCatalog.topics, items: fredCatalog.index }));
    for (const [id, points] of Object.entries(fredCatalog.series)) {
      if (/^[A-Za-z0-9_.]{1,40}$/.test(id)) await writeFile(join(dir, 's', `${id}.json`), JSON.stringify(points));
    }
  }
  if (krx) {
    const p = (x) => ({ c: x.code, n: x.name, b: x.base || undefined, p: x.close, r: x.changePct, v: x.volume, t: x.turnover, k: x.marketCap, a: x.netAssets ?? undefined, e: x.expiry ?? undefined, s: x.strike ?? undefined });
    await writeFile(join(out, 'krx.json'), JSON.stringify({
      generatedAt: market.generatedAt,
      date: krx.etf[0]?.date ?? krx.indices[0]?.date ?? null,
      indices: krx.indices.map((x) => ({ k: x.kind, g: x.group, n: x.name, p: x.close, d: x.change, r: x.changePct })),
      etf: krx.etf.map(p),
      etn: krx.etn.map(p),
      elw: krx.elw.map(p)
    }));
  }
  // 날짜별 보고서: 실제 시세가 있을 때만 만들고, 뉴스 제목은 늘 쌓아 둡니다.
  if (!demo) {
    // 이번에 시세를 못 받았어도 지난번 실제 값을 그대로 두었다면 그 날짜의 보고서를 만듭니다.
    const kept = keepKr && [...keepKr].sort((a, b) => (b.k ?? 0) - (a.k ?? 0)).slice(0, topN)
      .map((r) => ({ code: r.c, name: r.n, close: r.p, changePct: r.r, turnover: r.t }));
    const report = await writeReports({ out, date: market.asOf.kr, kr: krDemo && !kept ? null : market.kr, stocks: kept ?? top, news: newsDemo ? [] : news, generatedAt: market.generatedAt });
    if (report) log(`시장 보고서: ${report.date}, 업종 ${report.sectors.length}개, 뉴스 제목 ${report.news.length}개`);
  }
  if (risk) await writeFile(join(out, 'risk.json'), JSON.stringify({ generatedAt: market.generatedAt, ...risk }));
  if (abroad) await writeFile(join(out, 'abroad.json'), JSON.stringify({ generatedAt: market.generatedAt, ...abroad }));
  if (world) {
    const dir = join(out, 'world');
    await rm(dir, { recursive: true, force: true });
    await mkdir(dir, { recursive: true });
    const latest = {};
    for (const [ind, byCountry] of Object.entries(world.data)) {
      for (const [iso, rows] of Object.entries(byCountry)) (latest[iso] ??= {})[ind] = rows[rows.length - 1];
    }
    await writeFile(join(dir, 'index.json'), JSON.stringify({ generatedAt: market.generatedAt, countries: world.countries, indicators: world.indicators, latest }));
    for (const [ind, byCountry] of Object.entries(world.data)) {
      if (/^[A-Za-z0-9_.]{1,40}$/.test(ind)) await writeFile(join(dir, `${ind}.json`), JSON.stringify(byCountry));
    }
  }
  log(`완료: ${out}`);
  return market;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = parseArgs(process.argv.slice(2));
  const only = async () => {
    await buildResearch({ out: args.out, parts: args.only });
    if (args.only.some((x) => MARKET_PARTS.includes(x))) await buildMarkets({ out: args.out, parts: args.only });
    await writeFile(join(args.out, 'providers.json'), JSON.stringify(publicRegistry()));
  };
  const run = args.only ? only() : build(args);
  run.catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
