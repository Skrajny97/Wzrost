// What the game's moving things cost in Safari's engine (22.12.2026, the
// players: „gra się zacina, szczególnie na iOS”): the screens that stand
// still under the glows and the snow, and the Walka scene alone and with a
// Drużyna, each as it is and with one thing at a time taken away or done
// another way. For each it measures the processor time the page's own thread
// and the browser's other threads use in a second of the game (from /proc;
// this WebKit draws on the processor too), then how many frames a second the page
// gets. The variants take turns, several rounds, and cost.md has the medians.
//
// Playwright's WebKit on Linux has Safari's way of working out styles,
// layout and what must be drawn anew, so it shows which things keep the page
// busy and in what proportion. It is not an iPhone: it draws with another
// library and without a phone's graphics chip, so it does not tell the frame
// rate, the heat or the memory of a real one.
//
// Run by the "iPhone (WebKit)" workflow with `what: measure`, or on a Linux
// computer against the game running locally (wrangler dev), from the repo
// folder whose local D1 it uses:
//   BROWSER=chromium BASE=http://localhost:8787 node tools/webkit-cost.mjs

import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const { chromium, devices, webkit } = await import(process.env.PLAYWRIGHT ?? 'playwright');
const BASE = process.env.BASE ?? 'https://127.0.0.1:8787';
const OUT = process.env.OUT ?? 'checks/iphone-cost';
const ROUNDS = Number(process.env.ROUNDS ?? 3);
const SECONDS = Number(process.env.SECONDS ?? 5);
// No new page after this many minutes.
const MINUTES = Number(process.env.MINUTES ?? 30);
const ONLY = process.env.ONLY?.split(',') ?? null;
const PERSIST = process.env.PERSIST ? ['--persist-to', process.env.PERSIST] : [];
mkdirSync(OUT, { recursive: true });
const sql = (command) => execFileSync('npx', ['wrangler', 'd1', 'execute', 'DB', '--local', ...PERSIST, '--command', command], { stdio: 'ignore' });

// ---- The processor time of the browser's threads ----

const TICKS = Number(execFileSync('getconf', ['CLK_TCK']));
const stat = (path) => {
  const text = readFileSync(path, 'utf8');
  const rest = text.slice(text.lastIndexOf(')') + 2).split(' ');
  return { parent: Number(rest[1]), name: text.slice(text.indexOf('(') + 1, text.lastIndexOf(')')), ms: ((Number(rest[11]) + Number(rest[12])) * 1000) / TICKS };
};
const numbers = (path) => readdirSync(path).filter((name) => /^\d+$/.test(name));
// The time (ms) every thread of the browser's processes has used, by its
// number, with its name; the first thread of a web process, where the page's
// scripts, styles, layout and the lists of what to draw are worked out, is
// "page".
function threads() {
  const all = new Map();
  for (const pid of numbers('/proc')) {
    try {
      all.set(Number(pid), stat(`/proc/${pid}/stat`));
    } catch {
      // Gone meanwhile.
    }
  }
  const under = (pid) => {
    for (let at = all.get(pid); at; at = all.get(at.parent)) if (at.parent === process.pid) return true;
    return false;
  };
  const found = new Map();
  for (const [pid, { name: own }] of all) {
    if (!under(pid) && !/webkit|minibrowser|wpe/i.test(own)) continue;
    try {
      for (const thread of numbers(`/proc/${pid}/task`)) {
        const { name, ms } = stat(`/proc/${pid}/task/${thread}/stat`);
        const first = Number(thread) === pid;
        found.set(Number(thread), { ms, name: first && /WebProc|WebKitWeb|renderer/i.test(own) ? 'page' : first ? `(${own})` : name.replace(/[-:]?\d+$/, '') });
      }
    } catch {
      // Gone meanwhile.
    }
  }
  return found;
}
// The time a second of the game takes: { page, other, by: each thread's name }.
async function cpu(page, seconds) {
  const before = threads();
  const started = performance.now();
  await page.waitForTimeout(seconds * 1000);
  const took = (performance.now() - started) / 1000;
  const by = {};
  for (const [thread, now] of threads()) {
    const used = (now.ms - (before.get(thread)?.ms ?? 0)) / took;
    if (used >= 1) by[now.name] = (by[now.name] ?? 0) + used;
  }
  const all = Object.values(by).reduce((sum, ms) => sum + ms, 0);
  return { page: by.page ?? 0, other: all - (by.page ?? 0), by };
}

// ---- The character ----

const browser = await (process.env.BROWSER === 'chromium' ? chromium : webkit).launch();
const phone = { ...devices['iPhone 13'], locale: 'pl-PL', timezoneId: 'Europe/Warsaw', ignoreHTTPSErrors: true };
delete phone.defaultBrowserType;
const context = await browser.newContext(phone);
const stamp = Date.now().toString(36).slice(-6);
const login = `pomiar${stamp}`;
const name = `Pomiarowa${stamp.replace(/\d/g, (digit) => 'abcdefghij'[digit])}`.slice(0, 20);
const first = await context.newPage();
await first.goto(BASE);
const api = (method, url, body) =>
  first.evaluate(
    async ({ method: how, url: where, body: what }) => {
      const response = await fetch(where, { method: how, headers: { 'Content-Type': 'application/json' }, body: what === undefined ? undefined : JSON.stringify(what) });
      return { status: response.status, answer: await response.json().catch(() => null) };
    },
    { method, url, body },
  );
const must = async (...call) => {
  const { status, answer } = await api(...call);
  if (status >= 400) throw new Error(`${call[1]}: ${status} ${JSON.stringify(answer).slice(0, 200)}`);
  return answer;
};
const pass = 'pomiargry1';
await must('POST', '/api/auth/register', { login, email: `${login}@pomiar.invalid`, password: pass, adult: true });
sql(`UPDATE users SET email_confirmed_at = 1 WHERE login = '${login}'`);
await must('POST', '/api/auth/login', { identifier: login, password: pass });
await must('POST', '/api/character', { name, classId: 'warrior', appearance: 'female' });
const worn = { owned: ['aura-wrath', 'trail-fire', 'fox', 'sabertooth'], aura: 'aura-wrath', trail: 'trail-fire', pet: 'fox', mountSkin: 'sabertooth' };
sql(`UPDATE characters SET level = 146, class_level = 99, tutorial = NULL, cosmetics = '${JSON.stringify(worn)}', settlement = json_set(COALESCE(settlement, '{}'), '$.mount', 3) WHERE name = '${name}'`);
await api('POST', '/api/streak');
await api('POST', '/api/winter');
await must('POST', '/api/hunts', { areaId: 'windfalls-edge', minutes: 480 });
await first.close();

// The others of a Drużyna, as the server names those on the way.
const mate = (classId, appearance, mount, mountSkin, aura, trail, pet) => ({ classId, appearance, skin: 'light', evolution: null, mount, mountSkin, aura, trail, pet, pets: [pet] });
const PARTY = [
  mate('archer', 'female', 'steed', 'bison', 'aura-ember', 'trail-light', 'fox'),
  mate('mage', 'male', 'horse', null, 'aura-spell', 'trail-frost', 'mossling'),
  mate('cleric', 'female', 'pony', null, 'aura-radiance', 'trail-forest', 'raven'),
  mate('shadow', 'male', 'steed', 'reindeer', 'aura-system', 'trail-shadow', 'cat'),
];
const PLAIN = { aura: null, trail: null, pet: null, pets: [], mountSkin: null };

// ---- The screens and their variants ----

// Styles of a variant go through the page's own sheet, as its policy lets
// no other in.
const styles = (...rules) => `(() => { const sheet = [...document.styleSheets].find((one) => one.href?.includes('styles.css')); for (const rule of ${JSON.stringify(rules)}) sheet.insertRule(rule, sheet.cssRules.length); })();`;
const STILL_GLOWS = '.guild-help-bubble, .streak-tab--waiting, .activity--done, .guild-help-bubble::before, .guild-help-bubble::after { animation: none !important }';
const BUBBLE = "(() => { const bubble = document.querySelector('.guild-help-bubble'); bubble.hidden = false; bubble.lastElementChild.textContent = '3'; })();";
// The bubble's glow as two layers that fade one into the other.
const FADING = styles(
  '.guild-help-bubble { animation: none !important; box-shadow: none !important; isolation: isolate }',
  ".guild-help-bubble::before, .guild-help-bubble::after { content: ''; position: absolute; z-index: -1; inset: -2px; border-radius: inherit; box-shadow: 0 4px 14px rgba(0,0,0,.55), 0 0 8px rgba(217,180,90,.35); animation: cost-dim 2.4s ease-in-out infinite !important }",
  '.guild-help-bubble::after { box-shadow: 0 4px 14px rgba(0,0,0,.55), 0 0 18px rgba(217,180,90,.8); opacity: 0; animation-name: cost-bright !important }',
  '@keyframes cost-dim { 50% { opacity: 0 } }',
  '@keyframes cost-bright { 50% { opacity: 1 } }',
);
// The land and the path as strips moved by a transform.
const STRIPS = `${styles(
  '.scene-walk { animation: none !important; background: var(--bg-deep) !important }',
  '.cost-land, .cost-path { position: absolute; left: 0; bottom: 0; image-rendering: pixelated }',
  '.cost-land { z-index: 0; width: calc(100% + var(--land-width)); height: 100%; background: var(--land) 0 0 / var(--land-width) var(--land-height) repeat-x; animation: cost-land var(--land-duration) linear infinite }',
  '.cost-path { z-index: 1; width: calc(100% + var(--path-width)); height: var(--path-height); background: var(--path) 0 0 / var(--path-width) var(--path-height) repeat-x; animation: cost-path var(--path-duration) linear infinite }',
  '@keyframes cost-land { to { transform: translateX(calc(-1 * var(--land-width))) } }',
  '@keyframes cost-path { to { transform: translateX(calc(-1 * var(--path-width))) } }',
  '.scene-path { display: none }',
)} (() => { const stage = document.querySelector('.scene-walk'); for (const name of ['cost-path', 'cost-land']) { const strip = document.createElement('div'); strip.className = name; stage.prepend(strip); } })();`;
const NO_AURA_FILTER = styles('.scene-aura, .scene-ride.scene-aura > * { filter: none !important }');
const NO_TRAIL = styles('.scene-step { display: none !important }');
// The frames changed by one timer, eight times a second, not by CSS.
const CLOCK = `${styles('.scene-walk .scene-frames, .scene-walk .scene-ride-mount { animation-name: none !important }')} (() => { let at = 0; const sheets = [...document.querySelectorAll('.scene-walk .scene-frames, .scene-walk .scene-ride-mount')].map((sheet) => { const own = getComputedStyle(sheet); const frames = Number(own.getPropertyValue('--frames')) || 1; return { sheet, frames, width: parseFloat(own.getPropertyValue('--sheet-width')) / frames }; }); setInterval(() => { at += 1; for (const { sheet, frames, width } of sheets) sheet.style.backgroundPosition = -(at % frames) * width + 'px 0px'; }, 125); })();`;
const NO_FRAMES = styles('.scene-walk .scene-frames, .scene-walk .scene-ride-mount, .scene-walk .scene-ride-rider { animation: none !important }');
const NO_MOTES = styles('.scene-aura-motes { display: none !important }');
const NO_SLIDING_BAR = styles('.bar-fill { transition: none !important }');
const REST = styles(STILL_GLOWS);
const NIGHT = "(() => { const stage = document.querySelector('.scene-walk'); stage.classList.remove('scene--dawn', 'scene--day', 'scene--dusk'); stage.classList.add('scene--night'); })();";

const SLIDES = REST + NO_SLIDING_BAR + STRIPS;
const SCREENS = {
  'Dziennik, bez ruchu': {
    hash: '#/dziennik',
    look: { snow: false },
    variants: { 'nic się nie rusza': REST, 'bąbelek pomocy, jak dotąd': BUBBLE, 'bąbelek pomocy, dwie warstwy (opacity)': BUBBLE + FADING },
  },
  'Dziennik, śnieg': { hash: '#/dziennik', look: { snow: true }, variants: { 'śnieg, jak dotąd': REST } },
  'Walka, sam, pieszo': {
    hash: '#/walka',
    look: { snow: false, plain: true },
    variants: {
      'jak dotąd': REST,
      'pasek czasu i kraina przez transform': SLIDES,
      'i klatki jednym zegarem': SLIDES + CLOCK,
      'i bez klatek': SLIDES + NO_FRAMES,
      'noc, jak dotąd': REST + NIGHT,
      'noc, wszystkie poprawki': SLIDES + CLOCK + NIGHT,
    },
  },
  'Walka, drużyna pięciu z ozdobami': {
    hash: '#/walka',
    look: { snow: false, party: true },
    variants: {
      'jak dotąd': REST,
      'pasek, kraina i zegar': SLIDES + CLOCK,
      'i bez filtrów aur': SLIDES + CLOCK + NO_AURA_FILTER,
      'i bez śladów': SLIDES + CLOCK + NO_AURA_FILTER + NO_TRAIL,
      'i bez iskier aur': SLIDES + CLOCK + NO_AURA_FILTER + NO_TRAIL + NO_MOTES,
    },
  },
};

const results = [];
async function measure(screen, { hash, look, variants }, variant) {
  const page = await context.newPage();
  await page.route(/\/api\/character$/, async (route) => {
    const response = await route.fetch();
    const answer = await response.json().catch(() => null);
    const character = answer?.character;
    if (character) {
      if (!look.snow) character.winterLook = false;
      else character.winterLook = true;
      if (look.plain) {
        Object.assign(character.cosmetics, PLAIN);
        character.mount = null;
      }
      if (character.activity) {
        character.activity.companions = [];
        character.activity.party = look.party ? { walkers: PARTY } : null;
      }
    }
    await route.fulfill({ response, json: answer });
  });
  try {
    await page.goto(`${BASE}/${hash}`);
    await page.waitForSelector(hash === '#/walka' ? '.scene-walk' : '#view-game:not([hidden]) .page-title', { timeout: 60000 });
    await page.waitForTimeout(4000);
    await page.evaluate(() => {
      for (const dialog of document.querySelectorAll('dialog[open]')) dialog.close();
      document.querySelector('.scene')?.scrollIntoView({ block: 'center' });
    });
    await page.evaluate(variants[variant]);
    await page.waitForTimeout(3000);
    const used = await cpu(page, SECONDS);
    const frames = await page.evaluate(
      () =>
        new Promise((resolve) => {
          const times = [];
          const step = (time) => {
            times.push(time);
            if (time - times[0] < 3000) requestAnimationFrame(step);
            else {
              const gaps = times.slice(1).map((at, index) => at - times[index]).sort((a, b) => a - b);
              resolve({ fps: (gaps.length * 1000) / (times.at(-1) - times[0]), slow: gaps[Math.floor(gaps.length * 0.95)] });
            }
          };
          requestAnimationFrame(step);
        }),
    );
    results.push({ screen, variant, ...used, ...frames });
    const most = Object.entries(used.by).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([thread, ms]) => `${thread} ${ms.toFixed(0)}`);
    console.log(`${screen} | ${variant}: strona ${used.page.toFixed(0)} ms/s, reszta ${used.other.toFixed(0)} ms/s, ${frames.fps.toFixed(0)} kl./s (${most.join(', ')})`);
    if (!shots.has(`${screen}${variant}`)) {
      shots.add(`${screen}${variant}`);
      await page.screenshot({ path: join(OUT, `cost-${shots.size}.png`) }).catch(() => {});
    }
  } catch (error) {
    console.log(`✖ ${screen} | ${variant}: ${String(error.message).split('\n')[0]}`);
  } finally {
    await page.close().catch(() => {});
  }
}
const shots = new Set();
// No page answers for this long only once the browser is gone (it ran out of
// memory in the run of 22.12.2026, which then waited for it to the end).
const GONE = 120000;
const inTime = (work) => Promise.race([work, new Promise((_, reject) => setTimeout(() => reject(new Error('przeglądarka nie odpowiada')), GONE).unref())]);

const median = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];
function report(rounds) {
  const lines = [`# Koszt ruchomych rzeczy (${process.env.BROWSER === 'chromium' ? 'Chromium' : 'WebKit'} ${browser.version()}, Linux)`, '', `Czas procesora w ms na sekundę gry, mediana z rund (${rounds}), w nawiasie najmniej i najwięcej: „strona” to główny wątek (skrypty, style, układ, spis tego, co narysować), „rysowanie” to reszta wątków przeglądarki. To nie jest iPhone.`, ''];
  for (const screen of Object.keys(SCREENS)) {
    lines.push(`## ${screen}`, '', '| Wariant | strona | rysowanie | klatki na sekundę | 95% klatek krótszych niż |', '|---|---|---|---|---|');
    for (const variant of Object.keys(SCREENS[screen].variants)) {
      const rows = results.filter((row) => row.screen === screen && row.variant === variant);
      if (rows.length === 0) continue;
      const spread = (key) => {
        const all = rows.map((row) => row[key]);
        return `${median(all).toFixed(0)} (${Math.min(...all).toFixed(0)}–${Math.max(...all).toFixed(0)})`;
      };
      lines.push(`| ${variant} | ${spread('page')} | ${spread('other')} | ${median(rows.map((row) => row.fps)).toFixed(0)} | ${median(rows.map((row) => row.slow)).toFixed(0)} ms |`);
    }
    lines.push('');
  }
  writeFileSync(join(OUT, 'cost.md'), lines.join('\n'));
  return lines.join('\n');
}

// Written after each measurement, so that a run cut short keeps what it has.
const until = Date.now() + MINUTES * 60000;
try {
  for (let round = 0; round < ROUNDS; round += 1) {
    for (const [screen, setting] of Object.entries(SCREENS)) {
      if (ONLY && !ONLY.some((part) => screen.includes(part))) continue;
      for (const variant of Object.keys(setting.variants)) {
        if (Date.now() > until) continue;
        await inTime(measure(screen, setting, variant));
        report(round + 1);
      }
    }
  }
} catch (error) {
  console.log(`✖ ${error.message}`);
}
console.log(report(ROUNDS));
process.exit(results.length === 0 ? 1 : 0);
