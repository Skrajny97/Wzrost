// What the player waits for and what the phone has to draw, measured on the
// game in `npm run dev` with the rich character of tools/layout-check.cjs
// (its storage in SETUP): the start, every change of screen, a screen at
// rest, scrolling, windows and the fights, in the size and the density of a
// Galaxy S23 Ultra with the processor slowed RATE times. Prints numbers only.
//
//   SETUP=/tmp/smoothness-storage.json node tools/layout-check.cjs
//   node tools/smoothness.cjs start|screens|rest|scroll|profile|css [address]
const fs = require('node:fs');
const { chromium } = require('playwright');

const PART = process.argv[2] ?? 'screens';
const BASE = process.argv[3] ?? 'http://localhost:8787';
const STORAGE = process.env.SETUP ?? '/tmp/smoothness-storage.json';
const RATE = Number(process.env.RATE ?? 4);
const PHONE = { viewport: { width: 384, height: 780 }, deviceScaleFactor: 2.8125, isMobile: true, hasTouch: true, locale: 'pl-PL' };
const SCREENS = (process.env.SCREENS ?? '#/postac,#/postac/statystyki,#/postac/umiejetnosci,#/postac/ewolucja,#/postac/rdzen,#/walki,#/walka,#/walka/windfalls,#/walka/windfalls/windfalls-edge,#/postrach,#/portale,#/wieze,#/profesje,#/profesje/rzemioslo,#/profesje/jubilerstwo,#/oboz,#/oboz/scrap-bench,#/oboz/skrzynia-konta,#/osada,#/osada/tavern/companions,#/osada/arena,#/osada/arena/fights,#/osada/casino/cards/deck,#/osada/market,#/osada/market/items,#/spolecznosc/ranking,#/czat,#/gildia,#/gildia/members,#/gildia/expedition,#/gildia/chest,#/sklep,#/encyklopedia,#/co-nowego,#/dziennik').split(',');

const shut = (page) =>
  page.evaluate(() => {
    for (const one of document.querySelectorAll('dialog[open]')) if (one.dataset.locked !== 'true') one.close();
  });
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const CATEGORIES = ['devtools.timeline', 'disabled-by-default-devtools.timeline', 'disabled-by-default-devtools.timeline.frame', 'blink.user_timing', 'loading', 'v8.execute', 'latencyInfo'];

async function traced(cdp, work, categories = CATEGORIES) {
  const events = [];
  const collect = ({ value }) => events.push(...value);
  cdp.on('Tracing.dataCollected', collect);
  await cdp.send('Tracing.start', { transferMode: 'ReportEvents', traceConfig: { includedCategories: categories } });
  const result = await work();
  const done = new Promise((resolve) => cdp.once('Tracing.tracingComplete', resolve));
  await cdp.send('Tracing.end');
  await done;
  cdp.off('Tracing.dataCollected', collect);
  return { events, result };
}

// The main thread's work by kind, each event's own time without what it holds.
const KINDS = {
  EvaluateScript: 'skrypt', 'v8.compile': 'skrypt', 'v8.compileModule': 'skrypt', 'v8.evaluateModule': 'skrypt', FunctionCall: 'skrypt', TimerFire: 'skrypt', EventDispatch: 'skrypt', FireAnimationFrame: 'skrypt', RunMicrotasks: 'skrypt', XHRReadyStateChange: 'skrypt', MinorGC: 'pamięć', MajorGC: 'pamięć', 'V8.GC_MC_BACKGROUND': null,
  UpdateLayoutTree: 'style', RecalculateStyles: 'style', ParseAuthorStyleSheet: 'style', Layout: 'układ', PrePaint: 'rysowanie', UpdateLayerTree: 'rysowanie', Paint: 'rysowanie', Layerize: 'rysowanie', Commit: 'rysowanie', CompositeLayers: 'rysowanie', ParseHTML: 'skrypt', HitTest: 'układ', IntersectionObserverController: 'skrypt', 'ResizeObserver': 'układ',
};
function ownTimes(events) {
  const main = new Map();
  for (const event of events) if (event.ph === 'X' && KINDS[event.name]) (main.get(event.tid) ?? main.set(event.tid, []).get(event.tid)).push(event);
  let best = { total: 0 };
  for (const list of main.values()) {
    list.sort((a, b) => a.ts - b.ts || (b.dur ?? 0) - (a.dur ?? 0));
    const sums = {};
    const counts = {};
    const stack = [];
    for (const event of list) {
      const end = event.ts + (event.dur ?? 0);
      while (stack.length > 0 && stack.at(-1).end <= event.ts) stack.pop();
      const kind = KINDS[event.name];
      sums[kind] = (sums[kind] ?? 0) + (event.dur ?? 0);
      counts[event.name] = (counts[event.name] ?? 0) + 1;
      if (stack.length > 0) sums[stack.at(-1).kind] -= event.dur ?? 0;
      stack.push({ end, kind });
    }
    const total = Object.values(sums).reduce((a, b) => a + b, 0);
    if (total > best.total) best = { total, sums, counts };
  }
  return { total: Math.round(best.total / 1000), sums: Object.fromEntries(Object.entries(best.sums ?? {}).map(([kind, us]) => [kind, Math.round(us / 1000)])), counts: best.counts ?? {} };
}
const said = ({ total, sums }) => `razem ${total} ms (skrypt ${sums['skrypt'] ?? 0}, style ${sums.style ?? 0}, układ ${sums['układ'] ?? 0}, rysowanie ${sums.rysowanie ?? 0}, pamięć ${sums['pamięć'] ?? 0})`;
const median = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];

async function opened(browser, hash = '#/osada') {
  const context = await browser.newContext({ ...PHONE, storageState: STORAGE });
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  await page.goto(`${BASE}/${hash}`);
  await page.waitForSelector('main.screen--game', { timeout: 60000 });
  await wait(4000);
  for (let round = 0; round < 3; round += 1) {
    await shut(page);
    await wait(900);
  }
  return { context, page, cdp };
}

// From the change of the address to the last work it brings.
async function change(page, cdp, hash) {
  const { events, result } = await traced(cdp, () =>
    page.evaluate(
      (to) =>
        new Promise((resolve) => {
          const from = performance.now();
          const long = [];
          const watch = new PerformanceObserver((list) => {
            for (const entry of list.getEntries()) long.push([entry.startTime - from, entry.duration]);
          });
          watch.observe({ entryTypes: ['longtask'] });
          let first = 0;
          let quiet = 0;
          const changed = new MutationObserver(() => {
            quiet = performance.now() - from;
          });
          changed.observe(document.body, { childList: true, subtree: true });
          location.hash = to;
          requestAnimationFrame(() => requestAnimationFrame(() => (first = performance.now() - from)));
          setTimeout(() => {
            watch.disconnect();
            changed.disconnect();
            resolve({ first, quiet, long, nodes: document.querySelectorAll('*').length, fetched: performance.getEntriesByType('resource').filter((one) => one.startTime >= from).length });
          }, 1800);
        }),
      hash,
    ),
  );
  return { ...result, work: ownTimes(events) };
}

const PARTS = {
  // The first visit of a phone and the next one, which has the files kept.
  async start(browser) {
    const visit = async (context, network, rate) => {
      const page = await context.newPage();
      const cdp = await context.newCDPSession(page);
      await cdp.send('Network.enable');
      if (network) await cdp.send('Network.emulateNetworkConditions', network);
      await cdp.send('Emulation.setCPUThrottlingRate', { rate });
      let bytes = 0;
      const kinds = {};
      const of = new Map();
      cdp.on('Network.responseReceived', ({ requestId, type, response }) => of.set(requestId, response.fromDiskCache ? null : type));
      cdp.on('Network.loadingFinished', ({ requestId, encodedDataLength }) => {
        const type = of.get(requestId);
        if (!type) return;
        bytes += encodedDataLength;
        kinds[type] = [(kinds[type]?.[0] ?? 0) + 1, (kinds[type]?.[1] ?? 0) + encodedDataLength];
      });
      const { events, result: seen } = await traced(cdp, async () => {
        const from = Date.now();
        await page.goto(`${BASE}/#/osada`);
        await page.waitForFunction(() => (document.querySelector('main.screen--game')?.innerText ?? '').length > 60, null, { timeout: 90000, polling: 50 });
        const at = Date.now() - from;
        await wait(2500);
        return at;
      });
      const api = await page.evaluate(() => performance.getEntriesByType('resource').filter((one) => one.name.includes('/api/')).slice(0, 8).map((one) => `${one.name.split('/api/')[1].split('?')[0]} ${Math.round(one.startTime)}–${Math.round(one.responseEnd)}`));
      await page.close();
      return { seen, bytes, kinds, api, work: ownTimes(events) };
    };
    for (const [name, network, rate] of [['bez spowolnienia', null, 1], ['4G i procesor ×4', { offline: false, latency: 60, downloadThroughput: 2_000_000, uploadThroughput: 1_000_000 }, 4]]) {
      const runs = { 'pierwszy raz': [], 'kolejny raz': [] };
      for (let run = 0; run < 3; run += 1) {
        const context = await browser.newContext({ ...PHONE, storageState: STORAGE });
        for (const list of Object.values(runs)) list.push(await visit(context, network, rate));
        await context.close();
      }
      for (const [which, list] of Object.entries(runs)) {
        const one = list.find((run) => run.seen === median(list.map((each) => each.seen)));
        const count = Object.values(one.kinds).reduce((sum, [each]) => sum + each, 0);
        console.log(`start, ${name}, ${which}: gra na ekranie po ${(one.seen / 1000).toFixed(1)} s; pobranych plików ${count}, ${Math.round(one.bytes / 1024)} KB; ${said(one.work)}`);
        console.log(`  rodzaje: ${Object.entries(one.kinds).map(([kind, [many, size]]) => `${kind} ${many} (${Math.round(size / 1024)} KB)`).join(', ')}`);
        console.log(`  pytania do serwera (ms od startu): ${one.api.join(', ')}`);
      }
    }
  },
  async screens(browser) {
    const { page, cdp } = await opened(browser);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: RATE });
    console.log(`zmiana ekranu, procesor ×${RATE}: pierwsza klatka / koniec zmian na stronie / najdłuższa przerwa (ms), praca, elementów`);
    const rows = [];
    for (const hash of SCREENS) {
      const runs = [];
      for (let run = 0; run < 3; run += 1) {
        await page.evaluate(() => (location.hash = '#/faq'));
        await wait(700);
        await shut(page);
        runs.push(await change(page, cdp, hash));
        await shut(page);
      }
      const one = runs.slice(1).sort((a, b) => a.work.total - b.work.total)[0];
      const longest = Math.max(0, ...one.long.map(([, length]) => length));
      rows.push({ hash, one, longest });
      console.log(`${hash}: ${Math.round(one.first)} / ${Math.round(one.quiet)} / ${Math.round(longest)}; ${said(one.work)}; ${one.nodes} el., ${one.fetched} plików`);
    }
    rows.sort((a, b) => b.longest - a.longest);
    console.log(`najgorsze: ${rows.slice(0, 10).map((row) => `${row.hash} ${Math.round(row.longest)}`).join(', ')}`);
  },
  async rest(browser) {
    const { page, cdp } = await opened(browser);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: RATE });
    console.log(`ekran w spoczynku, procesor ×${RATE}, na sekundę gry: praca głównego wątku, klatki, ile razy co`);
    for (const hash of SCREENS) {
      await page.evaluate((to) => (location.hash = to), hash);
      await wait(2500);
      await shut(page);
      await wait(1500);
      const { events } = await traced(cdp, () => wait(4000));
      const work = ownTimes(events);
      const per = (name) => ((work.counts[name] ?? 0) / 4).toFixed(1);
      const frames = events.filter((event) => event.name === 'DrawFrame').length / 4;
      const raster = events.filter((event) => event.name === 'RasterTask' && event.ph === 'X').reduce((sum, event) => sum + (event.dur ?? 0), 0) / 4000;
      console.log(`${hash}: ${(work.total / 4).toFixed(0)} ms/s, klatek ${frames.toFixed(0)}, skrypt ${((work.sums['skrypt'] ?? 0) / 4).toFixed(0)}, style ${((work.sums.style ?? 0) / 4).toFixed(0)}, rysowanie ${((work.sums.rysowanie ?? 0) / 4).toFixed(0)}, kafelki ${raster.toFixed(0)}; liczniki ${per('TimerFire')}, rAF ${per('FireAnimationFrame')}, style ${per('UpdateLayoutTree')}, malowań ${per('Paint')}`);
    }
  },
  async scroll(browser) {
    const { page, cdp } = await opened(browser);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: RATE });
    console.log(`przewijanie palcem, procesor ×${RATE}: klatek na sekundę, praca`);
    for (const hash of SCREENS) {
      await page.evaluate((to) => (location.hash = to), hash);
      await wait(2500);
      await shut(page);
      await wait(800);
      const tall = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
      if (tall < 500) continue;
      const { events, result } = await traced(cdp, async () => {
        const from = Date.now();
        await cdp.send('Input.synthesizeScrollGesture', { x: 190, y: 500, yDistance: -Math.min(3000, tall), speed: 1600, gestureSourceType: 'touch' });
        return Date.now() - from;
      });
      const work = ownTimes(events);
      const frames = events.filter((event) => event.name === 'DrawFrame').length;
      const dropped = events.filter((event) => event.name === 'DroppedFrame').length;
      const raster = events.filter((event) => event.name === 'RasterTask' && event.ph === 'X').reduce((sum, event) => sum + (event.dur ?? 0), 0) / 1000;
      console.log(`${hash}: ${((frames * 1000) / result).toFixed(0)} kl./s, zgubionych ${dropped}, wysokość ${tall}; ${said(work)}, kafelki ${raster.toFixed(0)} ms`);
    }
  },
  // The functions the changes of screens spend the most time in.
  async profile(browser) {
    const { page, cdp } = await opened(browser);
    await cdp.send('Profiler.enable');
    await cdp.send('Profiler.setSamplingInterval', { interval: 200 });
    const sums = new Map();
    let all = 0;
    for (const hash of SCREENS) {
      await page.evaluate(() => (location.hash = '#/faq'));
      await wait(600);
      await shut(page);
      await cdp.send('Profiler.start');
      await page.evaluate((to) => (location.hash = to), hash);
      await wait(1600);
      const { profile } = await cdp.send('Profiler.stop');
      const byId = new Map(profile.nodes.map((node) => [node.id, node]));
      profile.samples.forEach((id, index) => {
        const { functionName, url, lineNumber } = byId.get(id).callFrame;
        if (functionName === '(idle)' || functionName === '(program)') return;
        const key = `${functionName || '(bez nazwy)'} ${url.replace(BASE, '')}:${lineNumber + 1}`;
        const spent = profile.timeDeltas[index] / 1000;
        all += spent;
        const known = sums.get(key) ?? { spent: 0, on: {} };
        known.spent += spent;
        known.on[hash] = (known.on[hash] ?? 0) + spent;
        sums.set(key, known);
      });
      await shut(page);
    }
    console.log(`funkcje według własnego czasu na ${SCREENS.length} zmianach ekranu (razem ${Math.round(all)} ms)`);
    for (const [key, { spent, on }] of [...sums].sort((a, b) => b[1].spent - a[1].spent).slice(0, 45)) {
      const most = Object.entries(on).sort((a, b) => b[1] - a[1])[0];
      console.log(`${spent.toFixed(0)} ms  ${key}  (najwięcej ${most[0]}: ${most[1].toFixed(0)})`);
    }
  },
  // The selectors of styles.css that cost the most when styles are counted.
  async css(browser) {
    const { page, cdp } = await opened(browser);
    const sums = new Map();
    let passes = 0;
    for (const hash of SCREENS) {
      await page.evaluate(() => (location.hash = '#/faq'));
      await wait(600);
      await shut(page);
      const { events } = await traced(
        cdp,
        async () => {
          await page.evaluate((to) => (location.hash = to), hash);
          await wait(1600);
        },
        ['devtools.timeline', 'disabled-by-default-blink.debug'],
      );
      for (const event of events) {
        const timings = event.args?.selector_stats?.selector_timings;
        if (!timings) continue;
        passes += 1;
        for (const one of timings) {
          const known = sums.get(one.selector) ?? { us: 0, tried: 0, hit: 0 };
          known.us += one['elapsed (us)'] ?? 0;
          known.tried += one.match_attempts ?? 0;
          known.hit += one.match_count ?? 0;
          sums.set(one.selector, known);
        }
      }
      await shut(page);
    }
    const all = [...sums.values()].reduce((sum, one) => sum + one.us, 0);
    console.log(`selektory: ${sums.size} różnych, ${passes} przeliczeń, razem ${Math.round(all / 1000)} ms`);
    for (const [selector, one] of [...sums].sort((a, b) => b[1].us - a[1].us).slice(0, 45)) console.log(`${(one.us / 1000).toFixed(1)} ms  prób ${one.tried}, trafień ${one.hit}  ${selector.slice(0, 150)}`);
    const has = [...sums].filter(([selector]) => selector.includes(':has('));
    console.log(`z :has(): ${has.length} selektorów, ${(has.reduce((sum, [, one]) => sum + one.us, 0) / 1000).toFixed(1)} ms`);
  },
};

(async () => {
  const browser = await chromium.launch({ args: ['--enable-gpu-rasterization', '--force-color-profile=srgb'] });
  try {
    await PARTS[PART](browser);
  } finally {
    await browser.close();
  }
})().catch((error) => {
  console.error('nie udało się:', String(error.message).split('\n')[0].slice(0, 200));
  process.exit(1);
});
