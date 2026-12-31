// Pictures of the MAKIETA of the guild's members, a member's card and the guild's own
// ranks (?makieta=ludzie, src/client/guild-people.js) for the author's review page: on
// his phone (384 × 832 at 2.8125) and on computers (1366 × 768 and 1920 × 1080), and looked
// at on phones of 320, 360 and 430 px, where only what does not fit is listed.
//
// The guild in the pictures is made up in the page itself (guild-people-fixture.js); the
// local database gets only the character that looks at it, the leader of a guild.
//
// Against a dev server (npm run dev), from the repo folder:
//   SQLITE=<the server's database file> node tools/guild-people-shots.cjs [base URL] [folder] [--only karta,rangi]
// Ends with code 1 when something does not fit or a step fails.

const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { chromium } = require('playwright');

const args = process.argv.slice(2);
const onlyAt = args.indexOf('--only');
const ONLY = onlyAt >= 0 ? args.splice(onlyAt, 2)[1].split(',') : null;
const BASE = args[0] ?? 'http://127.0.0.1:8787';
const OUT = args[1] ?? path.join(process.cwd(), 'guild-people-shots');

const phone = (width, height, scale = 2) => ({ width, height, scale, mobile: true });
const SIZES = { tel: phone(384, 832, 2.8125), 1366: { width: 1366, height: 768, scale: 1 }, 1920: { width: 1920, height: 1080, scale: 1 }, 320: phone(320, 640), 360: phone(360, 740), 430: phone(430, 932) };
const KEPT = ['tel', '1366', '1920'];

const [MEMBERS, RANKS] = ['?makieta=ludzie#/gildia/members', '?makieta=ludzie#/gildia/ranks'];
const card = (name) => (page) => page.locator('.people-tile', { hasText: name }).click();
const note = (id) => (page) => page.locator(`[data-order="${id}"] .order-open`).click();
const steps = (...all) => async (page) => {
  for (const step of all) await step(page);
};
const fromTheStart = (page) => page.locator('.people-fame .segmented-option').nth(1).click();
const tick = (right) => (page) => page.locator('.people-right', { hasText: right }).first().click();
const square = (id) => (page) => page.locator(`[data-tile="${id}"]`).click();
// `whole`: also the page as long as it is, on the phone. `sizes`: kept only at these.
const PICTURES = [
  { name: '1-czlonkowie', at: MEMBERS, whole: true },
  { name: '2-karta-ten-tydzien', at: MEMBERS, act: card('Radogost') },
  { name: '3-karta-od-poczatku-skrzynia', at: MEMBERS, act: steps(card('Radogost'), fromTheStart, square('chest')) },
  { name: '4-rangi', at: RANKS, whole: true },
  { name: '5-ranga-uprawnienia', at: RANKS, act: note('tactician') },
  { name: '6-nowa-ranga', at: RANKS, act: steps((page) => page.locator('.people-new .order-open').click(), tick('Ogłoszenia'), tick('Porządek'), tick('Dowództwo')), sizes: ['tel'] },
  { name: '7-nadaj-range', at: MEMBERS, act: steps(card('Radogost'), (page) => page.locator('.people-does .button').first().click(), (page) => page.locator('.people-give', { hasText: 'Skarbnik' }).click()) },
  // Only looked at: the longest name and the other squares and orders.
  { name: 'x-najdluzsze-imie', at: MEMBERS, act: steps(card('Wszechświętosławomir'), fromTheStart), sizes: [] },
  { name: 'x-wplaty', at: MEMBERS, act: steps(card('Radogost'), fromTheStart, square('gifts')), sizes: [] },
  { name: 'x-wedlug-slawy', at: MEMBERS, act: (page) => page.locator('.people-head .segmented-option').nth(2).click(), sizes: [] },
  { name: 'x-ranga-lidera', at: RANKS, act: note('leader'), sizes: [] },
];

// The leader who looks, of a guild of its own; its cookie.
async function leader() {
  const db = new DatabaseSync(process.env.SQLITE);
  db.exec('PRAGMA busy_timeout = 15000');
  const run = (command, ...binds) => db.prepare(command).run(...binds);
  const stamp = Date.now().toString(36);
  let cookie = null;
  const ask = async (method, url, body) => {
    const response = await fetch(`${BASE}${url}`, { method, headers: { Origin: BASE, ...(cookie && { Cookie: cookie }), ...(body && { 'Content-Type': 'application/json' }) }, body: body && JSON.stringify(body) });
    if (!response.ok) throw new Error(`${method} ${url}: ${response.status} ${await response.text()}`);
    cookie = response.headers.get('Set-Cookie')?.split(';')[0] ?? cookie;
  };
  // The name and the guild of an earlier run, freed.
  run("UPDATE characters SET name = 'Dawna ' || id, name_key = 'dawna ' || id WHERE name_key = 'stanimir'");
  run("UPDATE guilds SET name = 'Dawny gród ' || id, name_key = 'dawny gród ' || id, tag = 'D' || (id % 1000) WHERE tag = 'SG'");
  const [login, password] = [`ludzie${stamp}`, 'pierwszekroki1'];
  await ask('POST', '/api/auth/register', { login, email: `${login}@insight.test`, password, adult: true });
  run('UPDATE users SET email_confirmed_at = 1, chat_rules_at = 1 WHERE login = ?', login);
  await ask('POST', '/api/auth/login', { identifier: login, password });
  await ask('POST', '/api/character', { name: 'Stanimir', classId: 'warrior', appearance: 'male' });
  run("UPDATE characters SET level = 212, class_level = 168, evolution = 'world-shield', gold = 128465073, system_points = 1340, tutorial = NULL, hp = 999999 WHERE name = 'Stanimir'");
  await ask('POST', '/api/guild/found', { name: 'Strażnicy Grodu', tag: 'SG' });
  await ask('POST', '/api/streak');
  db.close();
  return cookie;
}

// What is out of place on the screen, or in the window over it.
function audit() {
  const found = [];
  const root = document.documentElement;
  if (root.scrollWidth > root.clientWidth) found.push(`strona szersza od ekranu o ${root.scrollWidth - root.clientWidth} px`);
  const sheet = document.querySelector('dialog[open]');
  if (sheet && sheet.scrollWidth > sheet.clientWidth + 1) found.push(`okienko przewija się na boki o ${sheet.scrollWidth - sheet.clientWidth} px`);
  const within = sheet ?? document.querySelector('.people');
  const right = (sheet ?? root).getBoundingClientRect().right;
  for (const el of within.querySelectorAll('*')) {
    const text = [...el.childNodes].filter((node) => node.nodeType === 3).map((node) => node.textContent).join('').trim();
    if (!text || !el.checkVisibility()) continue;
    if (getComputedStyle(el).display !== 'inline' && el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 1) found.push(`„${text.slice(0, 40)}” wychodzi z ramki (${el.scrollWidth} px w ${el.clientWidth} px)`);
    if (el.getBoundingClientRect().right > right + 1) found.push(`„${text.slice(0, 40)}” wychodzi za krawędź`);
  }
  return found;
}

async function picture(browser, cookie, { name, at, act = null, whole = false, sizes = KEPT }, id) {
  const { width, height, scale, mobile = false } = SIZES[id];
  const [key, value] = cookie.split(/=(.*)/s);
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: scale, isMobile: mobile, hasTouch: mobile, locale: 'pl-PL', timezoneId: 'Europe/Warsaw', serviceWorkers: 'block' });
  await context.addCookies([{ name: key, value, domain: new URL(BASE).hostname, path: '/', secure: true, httpOnly: true, sameSite: 'Lax' }]);
  await context.addInitScript(() => {
    localStorage.setItem('insight.motion', 'off');
    localStorage.setItem('insight.language', 'pl');
  });
  const page = await context.newPage();
  // The sky of New Year's Eve opens by itself at a tap.
  await page.route('**/api/newyear', (route) => route.fulfill({ json: { newyear: null, sky: null } }));
  const wrong = [];
  page.on('pageerror', (error) => wrong.push(error.message));
  await page.goto(`${BASE}/${at}`);
  await page.waitForSelector('.people > *', { timeout: 60000 });
  // Not in the pictures: hints, snow, and the events' tabs on the edges.
  const hide = (what) =>
    page.evaluate((selectors) => {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(`${selectors} { display: none !important; }`);
      document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
    }, what);
  await hide('#toast, .chat-account-hint, .snowfall, .test-tools, .edge-tabs');
  await page.waitForLoadState('networkidle').catch(() => {});
  // The windows that open by themselves closed, until none comes for a while.
  const closeOne = () =>
    page.evaluate(() => {
      const open = document.querySelector('dialog[open]');
      open?.close();
      return Boolean(open);
    });
  for (let quiet = 0; quiet < 4; quiet += 1) {
    if (await closeOne()) quiet = -1;
    await page.waitForTimeout(350);
  }
  if (act) await act(page);
  await page.waitForTimeout(700);
  wrong.push(...(await page.evaluate(audit)));
  if (sizes.includes(id) || wrong.length > 0) await page.screenshot({ path: path.join(OUT, `${name}-${id}.png`) });
  if (whole && id === 'tel') {
    await hide('.chat-bubble');
    await page.setViewportSize({ width, height: await page.evaluate(() => document.documentElement.scrollHeight) });
    await page.waitForTimeout(500);
    await page.screenshot({ path: path.join(OUT, `${name}-${id}-cala.png`) });
  }
  console.log(`${name}-${id}: ${wrong.length === 0 ? 'w porządku' : wrong.join('; ')}`);
  await context.close();
  return wrong.length;
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const cookie = await leader();
  const browser = await chromium.launch();
  let wrong = 0;
  for (const one of PICTURES.filter(({ name }) => !ONLY || ONLY.some((part) => name.includes(part)))) for (const id of Object.keys(SIZES)) wrong += await picture(browser, cookie, one, id);
  await browser.close();
  process.exitCode = wrong > 0 ? 1 : 0;
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
