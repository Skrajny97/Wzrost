// Pictures of the mock-up „Zakład z Czartem” (?makieta=czart; src/client/guild-bet.js) to judge
// it by: on a phone (384 × 832 at 2.8125), the first view and the whole page, and on computers
// (1366 × 768 and 1920 × 1080); and looked at on phones of 320, 360 and 430 px, where only what
// does not fit is listed. What the page shows is made up in its fixture; the character over it
// is made in the local database, with big numbers for the top bar.
//
// Against a dev server, from the repo folder:
//   npm run dev -- --port 8831
//   SQLITE=<the server's database file> node tools/guild-bet-shots.cjs [base URL] [folder] [--only stawki,zasady] [--sizes tel,320] [--keep]
// `--keep`: the pictures of every size kept. Ends with code 1 when something does not fit.

const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { chromium } = require('playwright');

const args = process.argv.slice(2);
const listed = (name) => {
  const at = args.indexOf(name);
  return at >= 0 ? args.splice(at, 2)[1].split(',') : null;
};
const ONLY = listed('--only');
const ASKED = listed('--sizes');
const KEEP = args.includes('--keep') && args.splice(args.indexOf('--keep'), 1).length > 0;
const BASE = args[0] ?? 'http://127.0.0.1:8831';
const OUT = args[1] ?? path.join(process.cwd(), 'guild-bet-shots');

const phone = (width, height, scale = 2) => ({ width, height, scale, mobile: true });
const SIZES = { tel: phone(384, 832, 2.8125), 1366: { width: 1366, height: 768, scale: 1 }, 1920: { width: 1920, height: 1080, scale: 1 }, 320: phone(320, 640), 360: phone(360, 740), 430: phone(430, 932) };
// Kept of each: the first view at a size, and „-cala” the whole page on the phone.
const ALL = ['tel', 'tel-cala', '1366', '1920'];
// `window`: what a tap on „Podpisz” opens over the page.
const PICTURES = [
  { name: 'stawki' },
  { name: 'stawki-scena-b', state: 'stawki', query: '&scena=b', kept: ['tel'] },
  { name: 'podpis', window: '.bet-signing' },
  { name: 'zaklad' },
  { name: 'wygrana' },
  { name: 'przegrana' },
  { name: 'zasady', kept: ['tel-cala', '1366'] },
];

// The player of the mock-up, signed in; on the 150th level, of which its rules speak.
async function player() {
  const db = new DatabaseSync(process.env.SQLITE);
  db.exec('PRAGMA busy_timeout = 15000');
  const name = 'Stanimir';
  db.prepare("UPDATE characters SET name = 'Dawna ' || id, name_key = 'dawna ' || id WHERE name = ?").run(name);
  let cookie = null;
  const ask = async (url, body = {}) => {
    const response = await fetch(`${BASE}${url}`, { method: 'POST', headers: { Origin: BASE, ...(cookie && { Cookie: cookie }), 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    if (!response.ok) throw new Error(`${url}: ${response.status} ${await response.text()}`);
    cookie = response.headers.get('Set-Cookie')?.split(';')[0] ?? cookie;
  };
  const login = `zaklad${Date.now().toString(36)}`;
  const password = 'pierwszekroki1';
  await ask('/api/auth/register', { login, email: `${login}@insight.test`, password, adult: true });
  db.prepare('UPDATE users SET email_confirmed_at = 1, chat_rules_at = 1 WHERE login = ?').run(login);
  await ask('/api/auth/login', { identifier: login, password });
  await ask('/api/character', { name, classId: 'warrior', appearance: 'male' });
  db.prepare("UPDATE characters SET level = 150, class_level = 106, evolution = 'world-shield', skin = 'tan', gold = 128465073, system_points = 1340, tutorial = NULL, hp = 999999 WHERE name = ?").run(name);
  await ask('/api/streak');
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
  const within = sheet ?? document.getElementById('screen');
  const right = (sheet ?? root).getBoundingClientRect().right;
  const range = document.createRange();
  for (const el of within.querySelectorAll('*')) {
    const texts = [...el.childNodes].filter((node) => node.nodeType === 3 && node.data.trim());
    if (texts.length === 0 || !el.checkVisibility()) continue;
    const said = `„${texts.map((node) => node.data).join('').trim().slice(0, 40)}”`;
    const box = el.getBoundingClientRect();
    if (getComputedStyle(el).display !== 'inline' && el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 1) found.push(`${said} wychodzi z ramki (${el.scrollWidth} px w ${el.clientWidth} px)`);
    if (box.right > right + 1 || box.left < -1) found.push(`${said} wychodzi za krawędź`);
    // Past the edges of the note it is written on.
    const note = el.closest('.order-note')?.getBoundingClientRect();
    if (note && (box.right > note.right + 1 || box.left < note.left - 1 || box.bottom > note.bottom + 1)) found.push(`${said} wychodzi z kartki`);
    // A word broken where no word ends, for want of room.
    for (const node of texts) {
      for (const word of node.data.matchAll(/[\p{L}\d]+/gu)) {
        range.setStart(node, word.index);
        range.setEnd(node, word.index + word[0].length);
        if (new Set([...range.getClientRects()].map(({ top }) => Math.round(top))).size > 1) found.push(`„${word[0]}” przełamane w środku`);
      }
    }
  }
  return found;
}

async function picture(browser, cookie, { name, state = name, query = '', kept = ALL, window = null }, id) {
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
  await page.goto(`${BASE}/?makieta=czart&stan=${state}${query}#/gildia/bet`);
  await page.waitForSelector('.orders-board', { timeout: 60000 });
  // Not in the pictures: hints, snow, and the events' tabs on the edges.
  const hide = (what) =>
    page.evaluate((selectors) => {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(`${selectors} { display: none !important; }`);
      document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
    }, what);
  await hide('#toast, .chat-account-hint, .snowfall, .test-tools, .edge-tabs');
  await page.waitForLoadState('networkidle').catch(() => {});
  // The windows that open by themselves closed, until none comes for a while; the mock-up's own
  // opens again at a tap, as a player opens it.
  const closeOne = () =>
    page.evaluate(() => {
      const open = document.querySelector('dialog[open]');
      open?.close();
      return Boolean(open);
    });
  for (let quiet = 0; quiet < 4; quiet += 1) {
    if (await closeOne()) quiet = -1;
    await page.waitForTimeout(300);
  }
  if (window) {
    await page.locator('.bet-deed .order-button').first().click();
    await page.waitForSelector(window);
  }
  await page.waitForTimeout(600);
  wrong.push(...(await page.evaluate(audit)));
  const shot = async (size) => (KEEP || kept.includes(size)) && page.screenshot({ path: path.join(OUT, `${name}-${size}.png`) });
  await shot(id);
  if (mobile && (KEEP || kept.includes(`${id}-cala`))) {
    await hide('.chat-bubble');
    await page.setViewportSize({ width, height: Math.max(height, await page.evaluate(() => document.documentElement.scrollHeight)) });
    await page.waitForTimeout(500);
    await shot(`${id}-cala`);
  }
  console.log(`${name}-${id}: ${wrong.length === 0 ? 'w porządku' : [...new Set(wrong)].join('; ')}`);
  await context.close();
  return wrong.length;
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const cookie = await player();
  const browser = await chromium.launch();
  let wrong = 0;
  for (const one of PICTURES.filter(({ name }) => !ONLY || ONLY.includes(name))) for (const id of Object.keys(SIZES).filter((size) => !ASKED || ASKED.includes(size))) wrong += await picture(browser, cookie, one, id);
  await browser.close();
  process.exitCode = wrong > 0 ? 1 : 0;
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
