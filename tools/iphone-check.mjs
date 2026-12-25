// Plays the game as a new player on an iPhone: Safari's engine (Playwright
// WebKit) at an iPhone 13's size, against the game running locally over
// https (Safari keeps the login cookie, which is Secure, only from an https
// page: `wrangler dev --local-protocol https`). A new account through the
// form (its e-mail is marked confirmed straight in the local database), a
// character, the whole of the narrator's introduction by what he shows, then
// the main screens, the Walka on one screen before and during a trip, a
// report, the Ustawienia and how to put the game on the phone. Each step
// leaves a screenshot, and is wrong when something it waits for does not
// come, when the page can be moved sideways, when the narrator shows
// something off the screen, when a screen meant to stand whole scrolls, or
// when one read further down is elsewhere after the player was away.
// report.md lists the steps with what the page complained about. Two or
// three minutes; run by the "iPhone (WebKit)" workflow before a release that
// touches the look, or at a computer from the repo folder whose local D1 the
// game uses (local-game.mjs):
//
//   BROWSER=chromium PLAYWRIGHT=/path/to/playwright/index.mjs BASE=https://127.0.0.1:8787 node tools/iphone-check.mjs
//
// Where the server has the Bractwa module on (--var BROTHERHOODS:on) the
// Teren Bractw comes after the rest (iphone-glade.mjs), some four minutes
// more; ONLY=teren leaves the rest out.

import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { gladeWalk } from './iphone-glade.mjs';
import { ENGINE, IPHONE, openBrowser, sql } from './local-game.mjs';

const BASE = process.env.BASE ?? 'https://127.0.0.1:8787';
const OUT = process.env.OUT ?? 'checks/iphone';
const ONLY_GLADE = /teren/i.test(process.env.ONLY ?? '');
// The narrator's cards and pointers of the introduction, with room.
const MOST = 90;
mkdirSync(OUT, { recursive: true });

const browser = await openBrowser();
const context = await browser.newContext(IPHONE);
const page = await context.newPage();
// The local server lets everyone skip time; its boxes stand on no player's
// screen.
await page.addInitScript(() => localStorage.setItem('wzrost.test-mode', 'off'));
page.setDefaultTimeout(15000);

const steps = [];
const complaints = new Set();
// Each complaint names the step it came in. While a screenshot is taken,
// Playwright prepares the page with a style of its own, which the game's
// policy refuses in WebKit: those refusals are the tool's, only counted.
let current = 'start';
let shooting = false;
let toolRefusals = 0;
const complain = (line) => {
  if (shooting && /Refused to apply a stylesheet/.test(line)) toolRefusals += 1;
  else complaints.add(`${line} (krok: ${current})`);
};
// WebKit tells of a request the page leaves behind as it is loaded anew.
let leaving = false;
page.on('pageerror', (error) => !(leaving && /due to access control checks/.test(error.message)) && complain(`błąd strony: ${error.message}`));
let fell = false;
page.on('crash', () => {
  fell = true;
  complain('strona padła');
});
// A failed request shows once, as its response; the console only repeats it.
// The service worker cannot start on the local server's own certificate.
page.on('console', (message) => {
  const text = message.text();
  if (message.type() === 'error' && !text.startsWith('Failed to load resource') && !/SSL certificate error occurred when fetching the script/.test(text)) complain(`konsola: ${text}`);
});
page.on('response', (response) => {
  // Expected: no session before signing in, no character before creating one,
  // no payments on a server of one's own, no reward outside its days.
  if (response.status() >= 400 && !/\/api\/(me|character|payments|streak|winter)$/.test(new URL(response.url()).pathname)) complain(`odpowiedź ${response.status()}: ${new URL(response.url()).pathname}`);
});

// A picture of the page, or of a part of it.
async function photo(options) {
  shooting = true;
  try {
    return await page.screenshot({ caret: 'initial', ...options });
  } finally {
    await page.waitForTimeout(60).catch(() => {});
    shooting = false;
  }
}
// How far the page can be moved sideways and down.
const reach = () => page.evaluate(() => ({ across: document.documentElement.scrollWidth - document.documentElement.clientWidth, down: document.documentElement.scrollHeight - window.innerHeight }));
// A step: its action, a look at the page (`whole`: it must not scroll down
// either), then a screenshot of the screen it leaves.
let passing = false;
async function step(name, action, { whole = false } = {}) {
  // Nothing answers on a page that fell: the walk ends there.
  if (fell || passing) return false;
  current = name;
  const started = Date.now();
  const file = `${String(steps.length + 1).padStart(2, '0')}.jpg`;
  let error = null;
  try {
    await action();
    const { across, down } = await reach();
    if (across > 1) throw new Error(`strona przesuwa się na boki o ${across} px`);
    if (whole && down > 1) throw new Error(`ekran przewija się o ${down} px`);
  } catch (failure) {
    error = failure.message.split('\n')[0];
  }
  await photo({ path: join(OUT, file), type: 'jpeg', quality: 70, scale: 'css' }).catch(() => {});
  steps.push({ name, ok: !error, seconds: (Date.now() - started) / 1000, file, error });
  console.log(`${error ? '✖' : '✔'} ${name}${error ? ` — ${error}` : ''}`);
  return !error;
}

// ---- The account and the character ----

const stamp = Date.now();
const letters = String(stamp).slice(-6).replace(/\d/g, (digit) => 'abcdefghij'[digit]);
const login = `iphone${stamp.toString(36)}`;
const name = `Justyna${letters}`.slice(0, 20);

await step('Ekran startowy', async () => {
  await page.goto(BASE);
  await page.waitForSelector('[data-auth-mode="register"]');
});
await step('Formularz nowego konta', async () => {
  await page.tap('[data-auth-mode="register"]');
  await page.fill('#register-login', login);
  await page.fill('#register-email', `${login}@pomiar.invalid`);
  await page.fill('#register-password', 'tajnehaslo1');
  await page.check('#register-adult');
});
await step('Czekanie na potwierdzenie adresu', async () => {
  await page.tap('#register-form button[type="submit"]');
  await page.waitForSelector('#view-confirm:not([hidden]) #confirm-panel .button--system');
});
await step('Adres potwierdzony, tworzenie postaci', async () => {
  await sql(`UPDATE users SET email_confirmed_at = 1 WHERE login = '${login}'`);
  await page.tap('#confirm-panel .button--system');
  await page.waitForSelector('.class-card');
});
await step('Łuczniczka z imieniem', async () => {
  await page.tap('[data-look="female"]');
  await page.tap('.class-card[data-class-id="archer"]');
  await page.fill('#character-name', name);
});

// ---- The introduction ----

const character = () => page.evaluate(async () => (await (await fetch('/api/character')).json()).character);
// What the narrator shows now, to be tapped: his answer, his "Dalej", or
// the place he lights.
const shown = () =>
  page.evaluate(() => {
    const box = (element) => {
      const { x, y, width, height } = element?.getBoundingClientRect() ?? {};
      return width > 0 && height > 0 ? { x: x + width / 2, y: y + height / 2 } : null;
    };
    const text = (element) => element?.textContent.replace(/\s+/g, ' ').trim() ?? '';
    const card = document.querySelector('.narrator[open]');
    const note = document.querySelector('.guide-note:not(.guide-note--hidden)');
    const words = text(card?.querySelector('.narrator-text') ?? card ?? note).slice(0, 60);
    const answer = card?.querySelector('.narrator-choice button') ?? [...(card?.querySelectorAll('.narrator-actions button:not(.narrator-skip)') ?? [])].at(-1);
    if (answer) return { kind: 'karta', words, at: box(answer) };
    const next = note?.querySelector('.guide-next');
    // The parchment by the lit place is still on its way, or rolling out.
    if (document.querySelector('.guide-note--waiting')) return null;
    if (next && box(next)) return { kind: 'dalej', words, at: box(next) };
    // A question the tap on his place opened ("Przewinąć czas?"): yes to it;
    // and the gifts of the glade's first visit (huts-arrival.js).
    const yes = [...document.querySelectorAll('#sheet[open] .sheet-actions .button--system, #sheet[open] .button--system, #sheet[open] [data-start]')].at(-1);
    if (yes && !document.querySelector('.guide-ring')) return { kind: 'okienko', words: text(document.querySelector('#sheet .sheet-title')), at: box(yes) };
    const ring = box(document.querySelector('.guide-ring'));
    return ring ? { kind: 'miejsce', words, at: ring } : null;
  });
// Whether the narrator has told the introduction to its end.
const told = async () => {
  const { tutorial } = await character();
  return tutorial === null || tutorial.includes('ending');
};

let over = false;
if (await step('Pierwsza karta narratora', async () => {
  await page.tap('#create-screen button[type="submit"]');
  await page.waitForSelector('.narrator[open]');
  await page.waitForTimeout(1200);
  passing = ONLY_GLADE;
})) {
  for (let count = 1; count <= MOST && !over; count += 1) {
    let seen = null;
    const went = await step(`Wprowadzenie ${count}`, async () => {
      // The parchment rolls out and the camera travels: he is waited for
      // until he shows the same at the same place twice.
      let before = '';
      for (let tries = 0; tries < 40; tries += 1) {
        seen = await shown();
        const now = JSON.stringify(seen);
        if (seen?.at && now === before) break;
        before = now;
        await page.waitForTimeout(250);
      }
      if (!seen?.at) throw new Error('narrator czeka, a nie ma czego dotknąć');
      const { width, height } = page.viewportSize();
      const { x, y } = seen.at;
      if (x < 0 || y < 0 || x > width || y > height) throw new Error(`narrator pokazuje coś poza ekranem (${Math.round(x)}, ${Math.round(y)}): „${seen.words}”`);
      await page.touchscreen.tap(x, y);
      await page.waitForTimeout(500);
    });
    if (seen) steps.at(-1).name += `: ${seen.kind}, „${seen.words}”`;
    if (!went) break;
    over = await told().catch(() => false);
  }
}
await step('Wprowadzenie do końca', async () => {
  if (!over) throw new Error('nie doszło do ostatniej karty');
});
// A character further on for the screens, so that none is still locked; its
// narrator quiet, as his later lines would stand over them, and the day's
// rewards taken, as their windows would. Whatever went wrong before, the
// screens are still worth seeing.
const LEVEL = 60;
passing = false;
await step('Ta sama postać na 60. poziomie', async () => {
  await sql(`UPDATE characters SET level = ${LEVEL}, class_level = ${LEVEL}, gold = 25000, hp_at = 0, tutorial = NULL WHERE name = '${name}'`);
  await page.evaluate(async () => {
    for (const reward of ['streak', 'winter']) await fetch(`/api/${reward}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
  });
  // As high as from its icon on the phone's screen, without Safari's bars:
  // the screens of an exploration are made to stand whole there.
  await page.setViewportSize({ width: 390, height: 844 });
  leaving = true;
  await page.reload();
  await page.waitForSelector('#screen .page-title');
  leaving = false;
});
passing = ONLY_GLADE;

// ---- The screens ----

const text = () => page.evaluate(() => document.querySelector('#screen')?.innerText.trim().length ?? 0);
// Read further down, a screen stands there still when the player has been away
// and comes back: it is drawn anew then, and Safari took it to its top (inPlace,
// src/client/dom.js).
async function keepsItsPlace() {
  const [before, after] = await page.evaluate(async () => {
    const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    const away = (hidden) => {
      Object.defineProperty(document, 'hidden', { value: hidden, configurable: true });
      Object.defineProperty(document, 'visibilityState', { value: hidden ? 'hidden' : 'visible', configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
    };
    scrollTo(0, 260);
    await wait(300);
    const stood = scrollY;
    away(true);
    await wait(300);
    away(false);
    await wait(1500);
    const stands = scrollY;
    scrollTo(0, 0);
    await wait(100);
    return [stood, stands];
  });
  if (Math.abs(after - before) > 1) throw new Error(`po powrocie do gry ekran przeskakuje: był ${Math.round(before)} px od góry, jest ${Math.round(after)} px`);
}
// A screen by its address: its own part (`selector`) shown, and words on it.
const screen = (label, hash, selector, how) =>
  step(
    label,
    async () => {
      await page.evaluate((to) => (location.hash = to), hash);
      await page.waitForSelector(`#screen ${selector}`);
      await page.waitForTimeout(700);
      // A window that greets the player over it (the day's reward) is put away.
      for (let more = 0; more < 3 && (await page.locator('#sheet[open] .sheet-close').count()) > 0; more += 1) {
        await page.tap('#sheet .sheet-close');
        await page.waitForTimeout(300);
      }
      if ((await text()) < 10) throw new Error('ekran jest pusty');
      await keepsItsPlace();
    },
    how,
  );

// A place of its level: a harder or an easier one has a line more to say.
await screen('Walka: miejsce na jednym ekranie', '#/walka/backwaters/beaver-dams', '.ex-place', { whole: true });
await step(
  'Walka: wyprawa na jednym ekranie',
  async () => {
    await page.tap('[data-guide="start"]');
    await page.waitForSelector('#screen .scene-walk');
    await page.waitForTimeout(1500);
    // On a lower phone it is longer than the screen.
    await page.setViewportSize({ width: 390, height: 600 });
    await keepsItsPlace().finally(() => page.setViewportSize({ width: 390, height: 844 }));
    await page.waitForTimeout(500);
  },
  { whole: true },
);
await step(
  'Raport z Dziennika, wynik na jednym ekranie',
  async () => {
    await page.evaluate(() => (location.hash = '#/dziennik'));
    await page.locator('#screen a[href^="#/raport/"]').first().tap();
    await page.waitForSelector('#screen .page-title');
    await page.waitForTimeout(1000);
  },
  { whole: true },
);
for (const [label, hash] of [
  ['Postać', '#/postac'],
  ['Statystyki', '#/postac/statystyki'],
  ['Umiejętności', '#/postac/umiejetnosci'],
  ['Profesje', '#/profesje'],
  ['Osada', '#/osada'],
  ['Obóz', '#/oboz'],
  ['Społeczność', '#/spolecznosc'],
  ['Czat', '#/czat'],
  ['Sklep Systemu', '#/sklep'],
  ['Encyklopedia', '#/encyklopedia'],
  ['Co nowego?', '#/co-nowego'],
])
  await screen(label, hash, ':first-child');

// ---- The Ustawienia ----

await step('Ustawienia', async () => {
  await page.tap('.topbar .settings-button');
  await page.waitForSelector('#sheet[open] .status-list');
  await page.waitForTimeout(400);
  const { wider, rows } = await page.evaluate(() => {
    const sheet = document.querySelector('#sheet');
    return { wider: sheet.scrollWidth - sheet.clientWidth, rows: [...sheet.querySelectorAll('.status-list dt')].map((row) => row.textContent.trim()) };
  });
  if (wider > 1) throw new Error(`okienko przesuwa się na boki o ${wider} px`);
  const missing = ['Konto', 'Animacje', 'Widok eksploracji'].filter((row) => !rows.includes(row));
  if (missing.length > 0) throw new Error(`brakuje: ${missing.join(', ')}`);
});
await step('Ustawienia: dół okienka', async () => {
  await page.evaluate(() => document.querySelector('#sheet').scrollTo(0, 1e6));
  await page.waitForTimeout(300);
});
await step('Instalacja na iPhonie', async () => {
  await page.locator('#sheet .install-button').tap();
  await page.waitForSelector('#sheet .install-steps');
  await page.waitForTimeout(300);
});

// ---- The Teren Bractw ----

passing = false;
const glade = !fell && (await page.evaluate(async () => Boolean((await (await fetch('/api/content')).json()).brotherhoodsGlade)))
  ? await gladeWalk({
      page,
      browser,
      name,
      level: LEVEL,
      out: OUT,
      step,
      adds: (more) => (steps.at(-1).name += more),
      photo,
      shown,
      // Another address in between, so that it is loaded and not only turned.
      anew: async (hash) => {
        leaving = true;
        await page.goto(`${BASE}/api/health`);
        await page.goto(`${BASE}/${hash}`);
        await page.waitForSelector('#screen .page-title');
        leaving = false;
      },
    })
  : [];
if (ONLY_GLADE && glade.length === 0) steps.push({ name: 'Teren Bractw', ok: false, seconds: 0, file: '–', error: 'na tym serwerze nie ma modułu Bractw' });

await browser.close();
const ok = steps.filter((entry) => entry.ok).length;
const fatal = [...complaints].filter((line) => /^(błąd strony|strona padła)/.test(line));
const report = [
  `# Przejście gry w silniku Safari (${ENGINE}, iPhone 13)`,
  '',
  `${ok} z ${steps.length} kroków przeszło, błędów strony: ${fatal.length}.`,
  '',
  '| Krok | Wynik | Czas | Zrzut |',
  '| --- | --- | --- | --- |',
  ...steps.map((entry) => `| ${entry.name.replaceAll('|', '/')} | ${entry.ok ? 'ok' : `błąd: ${entry.error}`} | ${entry.seconds.toFixed(1)} s | ${entry.file} |`),
  '',
  ...glade,
  '## Uwagi strony',
  '',
  ...(complaints.size ? [...complaints].map((line) => `- ${line}`) : ['Brak.']),
  '',
  `Odmowy stylu Playwrighta przy robieniu zrzutów (narzędzie, nie gra): ${toolRefusals}.`,
  '',
].join('\n');
writeFileSync(join(OUT, 'report.md'), report);
console.log(`\n${ok} z ${steps.length} kroków przeszło, uwag strony: ${complaints.size}, w tym błędów: ${fatal.length}`);
process.exitCode = ok === steps.length && fatal.length === 0 ? 0 : 1;
