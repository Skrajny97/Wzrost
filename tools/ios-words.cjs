// The words on every screen of the iPhone app (ios/; src/server/platform.js):
// Apple refuses an app that speaks of other phones, shops or ways of paying.
// The page runs in Chromium as it does in the app, its requests going
// through a stand-in of the app's own way to the server (native-app.js),
// marked as the app's. A character in the middle of the game goes to every
// address the screens lead to, taps every tab, opens every fold and every
// „Jak to działa?”, the Ustawienia and the window of the shortcut in the top
// bar, and what it reads there may hold none of those words (ELSEWHERE), in
// Polish and in English.
//
// Needs the game running locally (npm run dev, or wrangler dev) from this
// folder and Playwright with its Chromium, as tools/first-steps.cjs:
//   node tools/ios-words.cjs [base URL] [--parlour-off]
// --parlour-off: with the Salon Gier's games hidden there (src/server/
// parlour.js), whose words may not show either.

const { execFileSync } = require('node:child_process');
const { chromium } = require('playwright');

const OFF = process.argv.includes('--parlour-off');
const BASE = process.argv.slice(2).find((one) => !one.startsWith('--')) ?? 'http://localhost:8787';
// Where it begins; the rest it finds by the links on the screens.
const FIRST = ['walki', 'walka', 'postac', 'profesje', 'osada', 'oboz', 'spolecznosc', 'czat', 'sklep', 'encyklopedia', 'faq', 'dziennik', 'samouczki', 'gildia', 'wymiana', 'sklep/punkty', 'co-nowego', 'co-nowego/wszystkie'].map((path) => `#/${path}`);
const MOST_SCREENS = 160;
// Of many alike (reports, companions, questions of the FAQ) the first two.
const kindOf = (hash) => hash.replace(/\d{1,}|(?<=^#\/(?:towarzysz|kandydat)\/).+/g, '*');

const sql = async (...statements) => execFileSync('npx', ['wrangler', 'd1', 'execute', 'DB', '--local', '--command', statements.join('; ')], { stdio: 'ignore' });

// The app's side of the page, before its first script.
function app() {
  Object.defineProperty(window, 'insightNative', { value: Object.freeze({ platform: 'ios', build: 1, version: '1.0', site: 'https://insightrpg.com', push: true }) });
  const answer = async ({ type, method, path, headers, body }) => {
    if (type !== 'api') return type === 'push-state' ? 'off' : false;
    const response = await fetch(path, { method, headers: { ...headers, 'X-Insight-App': 'ios/1' }, body });
    return { status: response.status, contentType: response.headers.get('Content-Type'), body: await response.text() };
  };
  window.webkit = { messageHandlers: { insight: { postMessage: answer } } };
}

// Everything the page says: its text, folds opened, and the words read aloud.
function said() {
  for (const fold of document.querySelectorAll('details:not([open])')) fold.open = true;
  const spoken = [...document.querySelectorAll('[aria-label], [placeholder], [title], [alt]')].flatMap((element) => ['aria-label', 'placeholder', 'title', 'alt'].map((name) => element.getAttribute(name)));
  return [document.body.innerText, ...spoken].filter(Boolean).join('\n');
}

(async () => {
  const { ELSEWHERE, GAMES } = await import('../src/server/platform.js');
  // The Stół rozbiórki's „Stawka” is a rate of exchange, no stake.
  const unsaid = (line) => ELSEWHERE.test(line) || (OFF && line.trim() !== 'Stawka' && GAMES.test(line));
  await sql(`INSERT OR REPLACE INTO server_settings (key, value) VALUES ('ios_parlour', '${OFF ? 'off' : 'on'}')`);
  const { seed } = await import('../ios/ci/seed.mjs');
  const account = await seed({ base: BASE, sql, login: `slowa${Date.now().toString(36)}`, password: `s${Math.random().toString(36).slice(2)}1` });
  const browser = await chromium.launch();
  const found = new Map();
  let screens = 0;
  for (const lang of ['pl', 'en']) {
    const context = await browser.newContext({ viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true, locale: lang === 'pl' ? 'pl-PL' : 'en-US', serviceWorkers: 'block' });
    await context.addInitScript(app);
    const page = await context.newPage();
    const look = async (where) => {
      for (const line of (await page.evaluate(said)).split('\n')) if (unsaid(line)) found.set(`${lang} ${line.trim().slice(0, 200)}`, where);
    };
    // A screen with the rules its „Jak to działa?” opens in a window (how.js).
    const lookWhole = async (where) => {
      await look(where);
      for (const button of await page.locator('#screen .how-button:visible').all()) {
        if (!(await button.click({ timeout: 1500 }).then(() => true, () => false))) continue;
        await look(`${where}, „Jak to działa?”`);
        await page.keyboard.press('Escape');
        await page.waitForTimeout(200);
      }
    };
    await page.goto(BASE);
    await page.waitForSelector('#view-auth:not([hidden])');
    await look('logowanie');
    await page.click('[data-auth-mode="register"]');
    await look('nowe konto');
    await page.evaluate(
      async ({ account, lang }) => {
        const send = (path, body) => fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
        await send('/api/auth/login', { identifier: account.login, password: account.password });
        await send('/api/me/language', { language: lang });
      },
      { account, lang },
    );
    await page.reload();
    await page.waitForSelector('#view-game:not([hidden])');
    // The windows of an entry, each read and closed.
    for (let quiet = 0; quiet < 4; quiet += 1) {
      await page.waitForTimeout(700);
      if (await page.locator('dialog[open]').count()) {
        await look('okno na wejściu');
        await page.keyboard.press('Escape');
        quiet = 0;
      }
    }
    for (const [buttons, name] of [[['.settings-button'], 'Ustawienia'], [['.shortcut-button', '.shortcut-circle'], 'Skróty na górnym pasku']]) {
      for (const button of buttons) await page.click(button);
      await page.waitForTimeout(900);
      await look(name);
      await page.keyboard.press('Escape');
      await page.waitForTimeout(300);
    }
    // „Masz skończone 18 lat?” at the first entry to the Salon (adult.js),
    // answered so that the walk sees all of it.
    if (!OFF) {
      // Asked in each language: the account answers only once.
      await sql('UPDATE users SET adult_answered_at = NULL, adult_confirmed_at = NULL');
      await page.evaluate(() => (location.hash = '#/osada/casino'));
      await page.waitForSelector('dialog[open] .sheet-title');
      await look('pytanie o wiek');
      await page.click('dialog[open] .sheet-actions .button--system');
      await page.waitForSelector('dialog[open]', { state: 'detached' });
    }
    const queue = [...FIRST];
    const seen = new Set();
    const kinds = new Map();
    while (queue.length > 0 && seen.size < MOST_SCREENS) {
      const hash = queue.shift();
      const kind = kindOf(hash);
      if (seen.has(hash) || (kind !== hash && (kinds.get(kind) ?? 0) >= 2)) continue;
      seen.add(hash);
      kinds.set(kind, (kinds.get(kind) ?? 0) + 1);
      await page.evaluate((next) => (location.hash = next), hash);
      await page.waitForTimeout(700);
      await lookWhole(hash);
      const tabs = await page.locator('#screen .segmented-option:not([disabled]):visible, #screen [role="tab"]:visible').count();
      for (let index = 0; index < Math.min(tabs, 14); index += 1) {
        const tab = page.locator('#screen .segmented-option:not([disabled]):visible, #screen [role="tab"]:visible').nth(index);
        if (await tab.click({ timeout: 1500 }).then(() => true, () => false)) {
          await page.waitForTimeout(250);
          await lookWhole(`${hash}, zakładka ${index + 1}`);
        }
      }
      queue.push(...(await page.evaluate(() => [...document.querySelectorAll('a[href^="#/"]')].map((link) => link.getAttribute('href')))));
    }
    screens += seen.size;
    console.log(`${lang}: ${seen.size} ekranów.`);
    await context.close();
  }
  await browser.close();
  if (screens < 60) throw new Error(`Obejrzano tylko ${screens} ekranów.`);
  for (const [line, where] of found) console.error(`✖ ${where}: ${line}`);
  if (found.size > 0) process.exit(1);
  console.log(`✔ W aplikacji na iPhone’a nie ma słów o innych telefonach, sklepach i płatnościach${OFF ? ' ani o grach Salonu' : ''}.`);
})().catch((error) => {
  console.error(`✖ ${error.message.split('\n')[0]}`);
  process.exit(1);
});
