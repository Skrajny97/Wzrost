// The choice of the server walked in a browser (3645 A; DECISIONS.md, „Wybór
// serwera i strona dwóch serwerów”): with both servers on this machine, a new
// player signs up, chooses Serwer 1, makes the first character there, goes to
// Serwer 0 for the first time and back, signs out and in again. On a phone and
// on two computers, in both languages. It stops with an error where something
// is not as it should be, or when the page throws. It starts the game itself
// and needs only Playwright with its Chromium:
//   node tools/server-choice.cjs
//   node tools/server-choice.cjs --stay    walks nowhere and keeps both servers
//                                          running, with a new account to sign
//                                          in to and look around

const { chromium } = require('playwright');
const english = require('../data/en/strings.json');

const SIZES = [
  { name: 'telefon', width: 390, height: 844 },
  { name: 'komputer', width: 1366, height: 768 },
  { name: 'duży monitor', width: 1920, height: 1080 },
];
const WORDS = {
  pl: { locale: 'pl-PL', one: 'Serwer 1', zero: 'Serwer 0', settings: 'Ustawienia', out: 'Wyloguj się' },
  en: { locale: 'en-GB', one: 'Server 1', zero: 'Server 0', settings: english['Ustawienia'], out: english['Wyloguj się'] },
};
const NAMES = ['Radomira', 'Dobrawa', 'Wichna', 'Bogna', 'Mira', 'Ludmila'];
const PASSWORD = 'dwaserwery1';

function expect(what, found, wanted) {
  if (found !== wanted) throw new Error(`${what}: „${found}” zamiast „${wanted}”`);
}

// The way of one player. `base`: the game's address, `confirm(login)`: the link
// from his mail opened, `charactersOf(login)`: how many he has on each server,
// `knows(login)`: his character has heard the narrator's introduction out
// (first-steps.cjs walks through that).
async function walk(page, words, { login, name, base, confirm, charactersOf, knows }) {
  const line = () => page.textContent('main:not([hidden]) .server-line-name');
  const at = () => page.evaluate(() => sessionStorage.getItem('insight-server') ?? '0');
  const playing = () => page.waitForSelector('#view-game:not([hidden])');
  // What opens by itself over the game, as the day's reward, is put away.
  const quiet = async () => {
    await page.waitForTimeout(1200);
    await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach((dialog) => dialog.close()));
  };
  const settings = async () => {
    await quiet();
    await page.click(`button[aria-label^="${words.settings}"]`);
    await page.waitForSelector('dialog[open] .server-line');
  };
  const servers = async () => {
    await settings();
    await page.click('dialog[open] .server-line-change');
    await page.waitForSelector('dialog[open] .server-card');
  };

  await page.goto(base);
  await page.waitForSelector('#view-auth:not([hidden])');
  await page.click('[data-auth-mode="register"]');
  await page.fill('#register-login', login);
  await page.fill('#register-email', `${login}@example.com`);
  await page.fill('#register-password', PASSWORD);
  await page.check('#register-adult');
  await page.click('#register-form button[type="submit"]');
  await page.waitForSelector('#view-confirm:not([hidden])');
  await confirm(login);
  await page.reload();

  await page.waitForSelector('#servers-screen .server-card');
  expect('Serwery w wyborze', (await page.$$eval('#servers-screen .server-card', (cards) => cards.map((card) => card.dataset.server))).join(), '1,0');
  await page.click('#servers-screen [data-server="1"]');
  await page.waitForSelector('#view-create:not([hidden]) .server-line');
  expect('Linia nad „Nową postacią”', await line(), words.one);
  await page.click('#create-screen [data-look="female"]');
  await page.click('#create-screen .class-card[data-class-id="mage"]');
  await page.fill('#character-name', name);
  await page.click('#create-screen button[type="submit"]');
  await playing();
  expect('Postacie po pierwszej', (await charactersOf(login)).join(), '0,1');
  await knows(login);
  await page.reload();
  await playing();
  expect('Serwer po odświeżeniu', await at(), '1');

  // The first crossing asks, and leads to a new character.
  await servers();
  await page.click('dialog[open] button.server-card');
  await page.waitForSelector('dialog[open] .server-picture');
  await page.click('dialog[open] .button--system');
  await page.waitForSelector('#view-create:not([hidden]) .server-line');
  expect('Linia po przejściu', await line(), words.zero);
  // Back to one's own character, without a question.
  await page.click('#create-screen .server-line-change');
  await page.waitForSelector('dialog[open] .server-card');
  await page.click('dialog[open] button.server-card');
  await playing();
  expect('Serwer po powrocie', await at(), '1');

  await settings();
  await page.click(`dialog[open] button:has-text("${words.out}")`);
  await page.waitForSelector('#view-auth:not([hidden])');
  await page.fill('#login-identifier', login);
  await page.fill('#login-password', PASSWORD);
  await page.click('#login-form button[type="submit"]');
  await playing();
  expect('Serwer po ponownym zalogowaniu', await at(), '1');
}

(async () => {
  const { createTestHarness } = await import('wrangler');
  const { twoServers } = await import('./two-servers.mjs');
  const workers = twoServers({ ENGLISH: 'on' });
  const server = createTestHarness({ workers });
  const { url } = await server.listen();
  const base = `http://localhost:${url.port}`;
  const databases = [];
  for (const { config } of workers) {
    const worker = server.getWorker(config.name);
    await worker.applyD1Migrations('DB');
    databases.push((await worker.getEnv()).DB);
  }
  const confirm = (login) => databases[0].prepare('UPDATE users SET email_confirmed_at = created_at WHERE login = ?').bind(login).run();
  const knows = (login) => databases[1].prepare('UPDATE characters SET tutorial = NULL WHERE user_id = (SELECT id FROM users WHERE login = ?)').bind(login).run();
  const charactersOf = (login) => Promise.all(databases.map((database) => database.prepare('SELECT COUNT(*) AS count FROM characters WHERE user_id = (SELECT id FROM users WHERE login = ?)').bind(login).first('count')));

  if (process.argv.includes('--stay')) {
    await fetch(`${base}/api/auth/register`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ login: 'obejrzyj', email: 'obejrzyj@example.com', password: PASSWORD, adult: true }) });
    await confirm('obejrzyj');
    console.log(`Oba serwery działają pod ${base}. Konto: obejrzyj, hasło: ${PASSWORD}. Koniec: Ctrl+C.`);
    return;
  }

  const browser = await chromium.launch();
  let failed = false;
  let turn = 0;
  for (const [language, words] of Object.entries(WORDS)) {
    for (const size of SIZES) {
      turn += 1;
      const page = await browser.newPage({ viewport: { width: size.width, height: size.height }, locale: words.locale });
      const errors = [];
      page.on('pageerror', (error) => errors.push(error.message));
      const place = `${size.name} (${size.width}×${size.height}), ${language.toUpperCase()}`;
      try {
        await walk(page, words, { login: `wybor${turn}`, name: NAMES[turn - 1], base, confirm, charactersOf, knows });
        if (errors.length > 0) throw new Error(`błędy strony: ${errors.join(' | ')}`);
        console.log(`✔ ${place}: wybór, pierwsza postać, przejście i powrót.`);
      } catch (error) {
        failed = true;
        console.error(`✖ ${place}: ${error.message.split('\n').slice(0, 3).join(' ')}`);
      }
      await page.close();
    }
  }
  await browser.close();
  await server.close();
  process.exit(failed ? 1 : 0);
})();
