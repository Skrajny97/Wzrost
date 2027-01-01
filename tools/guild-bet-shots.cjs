// Pictures of the guild's bet with the Czart (GUILD_BET; src/client/guild-bet.js) to judge it by:
// on a phone (384 × 832 at 2.8125), the first view and the whole page, on the narrowest one
// (320 px) and on computers (1366 × 768 and 1920 × 1080); and looked at on phones of 360 and
// 430 px, where only what does not fit is listed.
//
// The guild is made in the local database: thirteen invented people with old Slavic names, no
// player's, one of them with the longest name the game lets anybody have, and a second guild of
// forty with numbers as large as they come. Each picture has a week and an hour of its own in
// January 2027 (the server takes the hour from the request, TEST_CLOCK) and the bet's rows as the
// server would have written them by then; the page itself is the game's.
//
// Against a dev server with the switch and the tests' clock, from the repo folder:
//   npm run dev -- --port 8833 --var GUILD_BET:on --var TEST_CLOCK:on
//   SQLITE=<the server's database file> node tools/guild-bet-shots.cjs [base URL] [folder] [--only stawki,zaklad] [--sizes tel,320] [--keep]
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
const BASE = args[0] ?? 'http://127.0.0.1:8833';
const OUT = args[1] ?? path.join(process.cwd(), 'guild-bet-shots');

const [HOUR, DAY] = [3600000, 86400000];
// An hour of the Polish clock on a day of January 2027, in winter.
const january = (date, hour = 0, minute = 0) => Date.UTC(2027, 0, date, hour - 1, minute);
const MONDAY = 11;
const weekOf = (date) => `2027-01-${String(date).padStart(2, '0')}`;

// --- The people ----------------------------------------------------------------

const person = (name, classId, appearance, skin, evolution, done = 0) => ({ name, look: [classId, appearance, skin, evolution], done });
// The player, and those who signed with it: what each has done of the bet's deed by Saturday.
const OWN = person('Stanimir', 'warrior', 'male', 'tan', 'world-shield', 271);
const PEOPLE = [
  person('Radogost', 'warrior', 'male', 'brown', 'ravager', 384),
  person('Witosława', 'archer', 'female', 'light', 'star-lord', 342),
  person('Lubomira', 'mage', 'female', 'light', 'elder-druid', 311),
  person('Zbysława', 'cleric', 'female', 'golden', 'archangel', 240),
  person('Gniewomir', 'shadow', 'male', 'pale', 'navia-king', 214),
  person('Wszechświętosławomir', 'cleric', 'male', 'light', 'heaven-avenger', 175),
  person('Ziemowit', 'archer', 'male', 'tan', 'thunderer', 153),
  person('Niegosława', 'shadow', 'female', 'pale', 'dark-prince', 115),
  person('Dobrosława', 'mage', 'female', 'dark', 'frost-monarch', 93),
  person('Bogna', 'warrior', 'female', 'golden', 'arena-legend', 58),
  person('Sulisław', 'mage', 'male', 'light', 'elemental-avatar', 33),
  person('Mścisław', 'archer', 'male', 'tan', 'master-hunter', 0),
];
const OUTSIDE = person('Sławosz', 'archer', 'male', 'light', 'master-hunter');
const CHIEF = person('Wojmiła', 'archer', 'female', 'light', 'star-lord');
const MANY = ['Jarogniew', 'Dobiesław', 'Bożydar', 'Wiesława', 'Czcibor', 'Mirosława', 'Przybysława', 'Sobiesław', 'Radomiła', 'Witomir', 'Gniewosz', 'Jaromira', 'Lechosław', 'Domosława', 'Krzesimir', 'Bronisława', 'Świętopełk', 'Ludmiła', 'Dalibor', 'Wszebora', 'Jaropełk', 'Sędzimira', 'Bolemir', 'Żywisława', 'Miłorad', 'Strzeżymira', 'Chwalibóg', 'Niedamir', 'Tolisława', 'Nieprzemysława', 'Krzesisława', 'Mszczuj', 'Gościsława', 'Sieciech', 'Wielisława', 'Zawisza', 'Stronisław', 'Cieszymira', 'Przedpełk'];

// --- The database ----------------------------------------------------------------

const db = new DatabaseSync(process.env.SQLITE);
db.exec('PRAGMA busy_timeout = 15000; PRAGMA foreign_keys = ON');
const run = (command, ...binds) => db.prepare(command).run(...binds);
const one = (command, ...binds) => db.prepare(command).get(...binds);
const stamp = Date.now().toString(36);
const idOf = (name) => one('SELECT id FROM characters WHERE name = ?', name).id;
const game = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/guilds.json'), 'utf8')).bet;

// The names and the guilds of earlier runs, freed.
function freed(names, tags) {
  for (const name of names) run("UPDATE characters SET name = 'Dawna ' || id, name_key = 'dawna ' || id WHERE name_key = ?", name.toLowerCase());
  for (const tag of tags) run("UPDATE guilds SET name = 'Dawny gród ' || id, name_key = 'dawny gród ' || id, tag = 'D' || (id % 1000) WHERE tag = ?", tag);
}

// An account with a character, signed in at `now`, and what it asks the server.
async function player({ name, look: [classId, appearance, skin, evolution] }, now) {
  let cookie = null;
  const ask = async (method, url, body, at = now) => {
    const response = await fetch(`${BASE}${url}`, { method, headers: { Origin: BASE, 'X-Test-Now': String(at), ...(cookie && { Cookie: cookie }), ...(body && { 'Content-Type': 'application/json' }) }, body: body && JSON.stringify(body) });
    if (!response.ok) throw new Error(`${method} ${url}: ${response.status} ${await response.text()}`);
    cookie = response.headers.get('Set-Cookie')?.split(';')[0] ?? cookie;
    return response.json();
  };
  const login = `zaklad${stamp}${idOfLogin()}`;
  const password = 'pierwszekroki1';
  await ask('POST', '/api/auth/register', { login, email: `${login}@insight.test`, password, adult: true });
  run('UPDATE users SET email_confirmed_at = 1, chat_rules_at = 1 WHERE login = ?', login);
  await ask('POST', '/api/auth/login', { identifier: login, password });
  await ask('POST', '/api/character', { name, classId, appearance });
  run('UPDATE characters SET level = 150, class_level = 106, evolution = ?, skin = ?, gold = 128465073, system_points = 1340, tutorial = NULL, hp = 999999, created_at = 1 WHERE name = ?', evolution, skin, name);
  return { name, ask, cookie: () => cookie };
}
let logins = 0;
const idOfLogin = () => (logins += 1);

// Another player's character, copied from `from`.
function character({ name, look: [classId, appearance, skin, evolution] }, from) {
  const login = `inny${stamp}${name.toLowerCase()}`;
  run("INSERT INTO users (login, password_hash, created_at, seen_at) VALUES (?, 'x', 1, 1)", login);
  run(
    `INSERT INTO characters (user_id, role, name, name_key, class_id, appearance, skin, evolution, level, class_level, position, hp, hp_at, created_at, seen_at)
     SELECT (SELECT id FROM users WHERE login = ?), 'player', ?, ?, ?, ?, ?, ?, 120, 76, position, hp, hp_at, 1, 1 FROM characters WHERE id = ?`,
    login, name, name.toLowerCase(), classId, appearance, skin, evolution, from,
  );
  return idOf(name);
}

async function guildOf(leader, people, { name, tag }) {
  const chief = await player(leader, january(MONDAY, 8));
  await chief.ask('POST', '/api/guild/found', { name, tag });
  await chief.ask('POST', '/api/streak');
  const guild = one('SELECT id FROM guilds WHERE tag = ?', tag).id;
  const own = idOf(leader.name);
  for (const other of people) run("INSERT INTO guild_members (character_id, guild_id, role, joined_at) VALUES (?, ?, 'member', 1)", character(other, own), guild);
  return { ...chief, guild, own };
}

const [LAST, WEEK] = [weekOf(MONDAY - 7), weekOf(MONDAY)];
const startOf = (week) => january(Number(week.slice(-2)) + 4);

// A week's bet of a guild: `contract` with its `state`, and who has signed it, each with its
// stake and what it has done.
function bet(guild, week, { contract, state, signers, terms = {}, done = null, fame = 0 }) {
  const [deed, level] = contract.split('-');
  const { contracts, unit = 1 } = game.deeds.find(({ id }) => id === deed);
  const part = contracts[level].part * unit;
  const row = { catch: null, goal: state === 'open' || state === 'void' ? null : part * signers.length, toll: 0, cap: null, ...terms };
  const starts = startOf(week);
  const { lastInsertRowid } = run(
    'INSERT INTO guild_bets (guild_id, week, contract, part, bonus, state, starts_at, ends_at, catch, goal, toll, cap, done, fame, fame_week, began_at, ended_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    guild, week, contract, part, game.levels.find(({ id }) => id === level).bonus, state, starts, starts + 3 * DAY, row.catch, row.goal, row.toll, row.cap, done, fame, null, state === 'open' ? null : starts, ['won', 'lost', 'void'].includes(state) ? starts + 3 * DAY : null,
  );
  for (const [index, { id, stake, total = 0, seen = null, settled = null }] of signers.entries())
    run('INSERT INTO guild_bet_signers (bet_id, character_id, week, deed, stake, total, sunday, evening, hard, hell, signed_at, seen_at, settled_at) VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?)', lastInsertRowid, id, week, deed, stake, total, total, total, total, starts - 3 * DAY + index, seen, settled);
}

// --- The weeks of the pictures --------------------------------------------------------

const STAKES = [173000, 150000, 173000, 90000, 120000, 173000, 60000, 145000, 100000, 173000, 40000, 63000];
const signersOf = (people, own = null) => [...people.map(({ name, done }, index) => ({ id: idOf(name), stake: STAKES[index % STAKES.length], done })), ...(own ? [{ id: idOf(OWN.name), stake: 173000, done: OWN.done, seen: 1, ...own }] : [])];
const doing = (signers, times) => signers.map((one_) => ({ ...one_, total: one_.total ?? Math.round(one_.done * times) }));
const open = (guild, contract, signers = []) => bet(guild, WEEK, { contract, state: 'open', signers: signers.map(({ id, stake }) => ({ id, stake })) });
const votes = (guild, offers, counts, own) => {
  const ids = [own, ...PEOPLE.map(({ name }) => idOf(name))];
  let at = 0;
  for (const [index, count] of counts.entries()) for (let n = 0; n < count; n += 1) run('INSERT OR REPLACE INTO guild_bet_votes (guild_id, week, character_id, contract, voted_at) VALUES (?, ?, ?, ?, 1)', guild, weekOf(MONDAY + 7), ids[(at += 1) - 1], offers[index]);
};
const click = (selector, options) => async (page) => page.locator(selector, options).first().click();
const [TUESDAY, FRIDAY, SATURDAY, SUNDAY] = [january(12, 18, 40), january(15, 8, 5), january(16, 18), january(17, 18)];
const HELL = { catch: 'hell-trips' };
const PAGE = '#/gildia/bet';

// Each: when it is (`at`), what the guild's rows are then (`rows(guild)`), and where the page is
// (the bet's, unless `page`), what is tapped there first (`act`) and what has to be there
// (`wait`). `kept`: only at these sizes. `of`: the guild of forty, or one without a guild.
const ALL = ['tel', 'tel-cala', '320', '320-cala', '1366', '1920'];
const PICTURES = [
  { name: '01-stawki', at: TUESDAY, rows: ({ guild, own, offers }) => (open(guild, 'creatures-medium', signersOf(PEOPLE)), votes(guild, offers, [5, 3, 4], own)) },
  { name: '02-nikt-jeszcze', at: january(11, 9), rows: ({ guild }) => open(guild, 'herbs-easy') },
  { name: '03-podpis', at: TUESDAY, rows: ({ guild }) => open(guild, 'creatures-medium', signersOf(PEOPLE)), act: click('.bet-deed .order-button'), wait: '.bet-signing' },
  { name: '04-podpisane', at: TUESDAY, rows: ({ guild, own, offers }) => (open(guild, 'creatures-medium', signersOf(PEOPLE, {})), votes(guild, offers, [1, 6, 2], own)) },
  { name: '05-za-niski-poziom', at: TUESDAY, level: 12, rows: ({ guild }) => open(guild, 'arena-hard', signersOf(PEOPLE.slice(0, 4))) },
  { name: '06-haczyk', at: FRIDAY, rows: ({ guild }) => bet(guild, WEEK, { contract: 'creatures-hard', state: 'running', terms: HELL, signers: doing(signersOf(PEOPLE, { seen: null }), 0.12) }) },
  { name: '07-zaklad', at: SATURDAY, rows: ({ guild, own, offers }) => (bet(guild, WEEK, { contract: 'creatures-medium', state: 'running', terms: { catch: 'hard-trips' }, signers: doing(signersOf(PEOPLE, {}), 1.15) }), votes(guild, offers, [5, 3, 4], own)) },
  { name: '08-slabo', at: SUNDAY, rows: ({ guild }) => bet(guild, WEEK, { contract: 'hours-hard', state: 'running', terms: { catch: 'toll', toll: 14 * 60 }, signers: doing(signersOf(PEOPLE, {}), 4.2) }) },
  { name: '09-cel', at: SUNDAY, rows: ({ guild }) => bet(guild, WEEK, { contract: 'creatures-easy', state: 'running', signers: doing(signersOf(PEOPLE, {}), 1.7) }) },
  { name: '10-bez-ciebie', at: SATURDAY, rows: ({ guild }) => bet(guild, WEEK, { contract: 'arena-medium', state: 'running', terms: { catch: 'cap', cap: 26 }, signers: doing(signersOf(PEOPLE), 0.052) }) },
  { name: '11-wygrana', at: january(11, 9), rows: ({ guild }) => (bet(guild, LAST, { contract: 'creatures-medium', state: 'won', terms: { catch: 'sunday' }, signers: doing(signersOf(PEOPLE, {}), 1.9), done: 4503, fame: 192 }), open(guild, 'herbs-easy')) },
  { name: '12-wygrana-bez-niczego', at: january(11, 9), rows: ({ guild }) => (bet(guild, LAST, { contract: 'arena-easy', state: 'won', signers: doing(signersOf(PEOPLE, { total: 0 }), 0.09), done: 191, fame: 88 }), open(guild, 'fish-medium', signersOf(PEOPLE.slice(0, 1)))) },
  { name: '13-przegrana', at: january(11, 9), rows: ({ guild }) => (bet(guild, LAST, { contract: 'creatures-medium', state: 'lost', terms: { catch: 'evening' }, signers: doing(signersOf(PEOPLE, {}), 1.7), done: 4076 }), open(guild, 'herbs-easy')) },
  { name: '14-za-malo', at: FRIDAY, rows: ({ guild }) => bet(guild, WEEK, { contract: 'crops-medium', state: 'void', signers: doing(signersOf(PEOPLE.slice(0, 1), { settled: 1 }), 0) }) },
  { name: '15-pierwszy-tydzien', at: SATURDAY, rows: () => {} },
  { name: '16-jak-to-dziala', at: TUESDAY, rows: ({ guild }) => open(guild, 'creatures-medium', signersOf(PEOPLE)), act: click('.notice-way', { hasText: 'Jak to działa?' }), wait: '.how-list' },
  { name: '17-glos', at: TUESDAY, rows: ({ guild, offers, own }) => (open(guild, 'creatures-medium', signersOf(PEOPLE)), votes(guild, offers, [5, 3, 4], own)), act: click('.bet-offer >> nth=1 >> .order-open'), wait: '.bet-offer-open' },
  { name: '17-glos-twoj', at: TUESDAY, rows: ({ guild, offers, own }) => (open(guild, 'creatures-medium', signersOf(PEOPLE)), votes(guild, offers, [5, 3, 4], own)), act: click('.bet-offer >> nth=0 >> .order-open'), wait: '.bet-offer-mine' },
  { name: '18-glosowanie-w-okienku', at: SATURDAY, rows: ({ guild, offers, own }) => (bet(guild, WEEK, { contract: 'creatures-easy', state: 'running', signers: doing(signersOf(PEOPLE, {}), 0.6) }), votes(guild, offers, [5, 3, 4], own)), act: click('.notice-way', { hasText: 'Zakład na przyszły tydzień' }), wait: 'dialog .bet-offers' },
  { name: '19-kacina', at: TUESDAY, rows: ({ guild }) => open(guild, 'creatures-medium', signersOf(PEOPLE)), page: '#/gildia/shrine', wait: '.bet-way' },
  { name: '20-grod', at: TUESDAY, rows: ({ guild }) => open(guild, 'creatures-medium', signersOf(PEOPLE)), page: '#/gildia', wait: '.guild-board-view' },
  { name: '21-bez-gildii', of: 'outside', at: january(11, 9), rows: ({ guild, own }) => bet(guild, LAST, { contract: 'minerals-hard', state: 'won', terms: { catch: 'extra', goal: 24375 }, signers: [...doing(signersOf(PEOPLE), 10), { id: own, stake: 173000, total: 2212 }], done: 25904, fame: 384 }), page: '#/gildia', wait: '.bet-way' },
  { name: '22-bez-gildii-wygrana', of: 'outside', at: january(11, 9), rows: ({ guild, own }) => bet(guild, LAST, { contract: 'minerals-hard', state: 'won', terms: { catch: 'extra', goal: 24375 }, signers: [...doing(signersOf(PEOPLE), 10), { id: own, stake: 173000, total: 2212 }], done: 25904, fame: 384 }) },
  { name: '23-czterdziestu', of: 'many', at: SATURDAY, rows: ({ guild, own }) => bet(guild, WEEK, { contract: 'creatures-hard', state: 'running', terms: { catch: 'extra', goal: 19000 }, signers: [{ id: own, stake: 1353000, total: 1284, seen: 1 }, ...MANY.map((name, index) => ({ id: idOf(name), stake: 1353000, total: 1200 - index * 29 }))] }) },
  { name: '24-czterdziestu-podpisuje', of: 'many', at: TUESDAY, level: 600, rows: ({ guild }) => open(guild, 'minerals-hard', MANY.map((name) => ({ id: idOf(name), stake: 1353000 }))), act: click('.bet-deed .order-button'), wait: '.bet-signing' },
  { name: '25-po-angielsku-stawki', lang: 'en', at: TUESDAY, rows: ({ guild, own, offers }) => (open(guild, 'creatures-medium', signersOf(PEOPLE)), votes(guild, offers, [5, 3, 4], own)) },
  { name: '26-po-angielsku-zaklad', lang: 'en', at: SATURDAY, rows: ({ guild }) => bet(guild, WEEK, { contract: 'creatures-hard', state: 'running', terms: HELL, signers: doing(signersOf(PEOPLE, {}), 1) }) },
  { name: '27-po-angielsku-wygrana', lang: 'en', at: january(11, 9), rows: ({ guild }) => (bet(guild, LAST, { contract: 'hours-medium', state: 'won', terms: { catch: 'toll', toll: 540 }, signers: doing(signersOf(PEOPLE, {}), 16), done: 38040, fame: 192 }), open(guild, 'herbs-easy')) },
  { name: '28-po-angielsku-podpis', lang: 'en', at: TUESDAY, rows: ({ guild }) => open(guild, 'arena-hard', signersOf(PEOPLE)), act: click('.bet-deed .order-button'), wait: '.bet-signing' },
  { name: '29-po-angielsku-jak-to-dziala', lang: 'en', at: TUESDAY, rows: ({ guild }) => open(guild, 'creatures-medium', signersOf(PEOPLE)), act: click('.notice-way', { hasText: 'How does it work?' }), wait: '.how-list' },
];

// --- The pictures -------------------------------------------------------------------

const phone = (width, height, scale = 2) => ({ width, height, scale, mobile: true });
const SIZES = { tel: phone(384, 832, 2.8125), 320: phone(320, 640), 1366: { width: 1366, height: 768, scale: 1 }, 1920: { width: 1920, height: 1080, scale: 1 }, 360: phone(360, 740), 430: phone(430, 932) };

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
    // Past the box it is written in.
    const around = el.parentElement.getBoundingClientRect();
    if (getComputedStyle(el).display === 'inline' && (box.right > around.right + 1 || box.left < around.left - 1)) found.push(`${said} wychodzi z pudełka`);
    // A word broken where no word ends, for want of room.
    for (const node of texts) {
      for (const word of node.data.matchAll(/[\p{L}\d]+/gu)) {
        range.setStart(node, word.index);
        range.setEnd(node, word.index + word[0].length);
        if (new Set([...range.getClientRects()].map(({ top }) => Math.round(top))).size > 1) found.push(`„${word[0]}” przełamane w środku`);
      }
    }
  }
  // What the Czart says stays in his room.
  const says = document.querySelector('.bet-says')?.getBoundingClientRect();
  const room = document.querySelector('.bet-room > *')?.getBoundingClientRect();
  if (says && room && (says.top < room.top || says.right > room.right || says.bottom > room.bottom)) found.push('dymek wychodzi z izby');
  return found;
}

async function picture(browser, players, { name, at, page: address = PAGE, act = null, wait = '.bet-board', of = 'own', lang = 'pl', kept = ALL }, id) {
  const { width, height, scale, mobile = false } = SIZES[id];
  const [key, value] = players[of].cookie().split(/=(.*)/s);
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: scale, isMobile: mobile, hasTouch: mobile, locale: 'pl-PL', timezoneId: 'Europe/Warsaw', serviceWorkers: 'block' });
  await context.addCookies([{ name: key, value, domain: new URL(BASE).hostname, path: '/', secure: true, httpOnly: true, sameSite: 'Lax' }]);
  await context.addInitScript((language) => {
    localStorage.setItem('insight.motion', 'off');
    localStorage.setItem('insight.language', language);
    sessionStorage.setItem('insight.language-picked', '1');
  }, lang);
  const page = await context.newPage();
  // Every request at the hour of the picture.
  await page.route('**/api/**', (route) => route.continue({ headers: { ...route.request().headers(), 'x-test-now': String(at) } }));
  // The sky of New Year's Eve opens by itself at a tap.
  await page.route('**/api/newyear', (route) => route.fulfill({ json: { newyear: null, sky: null } }));
  const wrong = [];
  page.on('pageerror', (error) => wrong.push(error.message));
  await page.goto(`${BASE}/${address}`);
  await page.waitForSelector(act ? '.bet-board' : wait, { timeout: 60000 });
  // Not in the pictures: hints, snow, and the events' tabs on the edges.
  const hide = (what) =>
    page.evaluate((selectors) => {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(`${selectors} { display: none !important; }`);
      document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
    }, what);
  await hide('#toast, .chat-account-hint, .snowfall, .test-tools, .edge-tabs');
  await page.waitForLoadState('networkidle', { timeout: 3000 }).catch(() => {});
  // The windows that open by themselves closed, until none comes for a while.
  const closeOne = () =>
    page.evaluate(() => {
      const open_ = document.querySelector('dialog[open]');
      open_?.close();
      return Boolean(open_);
    });
  for (let quiet = 0; quiet < 4; quiet += 1) {
    if (await closeOne()) quiet = -1;
    await page.waitForTimeout(300);
  }
  if (act) {
    await act(page);
    await page.waitForSelector(wait);
  }
  await page.waitForTimeout(600);
  wrong.push(...(await page.evaluate(audit)));
  const shot = async (size) => (KEEP || kept.includes(size)) && page.screenshot({ path: path.join(OUT, `${name}-${size}.png`) });
  await shot(id);
  if (mobile && !act && (KEEP || kept.includes(`${id}-cala`))) {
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
  freed([OWN, OUTSIDE, CHIEF, ...PEOPLE].map(({ name }) => name).concat(MANY), ['SG', 'WW']);
  const own = await guildOf(OWN, PEOPLE, { name: 'Strażnicy Grodu', tag: 'SG' });
  const many = await guildOf(CHIEF, MANY.map((name, index) => ({ name, look: PEOPLE[index % PEOPLE.length].look })), { name: 'Wilcza Wataha', tag: 'WW' });
  const outside = { ...(await player(OUTSIDE, january(MONDAY, 8))), guild: own.guild, own: idOf(OUTSIDE.name) };
  await outside.ask('POST', '/api/streak');
  const players = { own, many, outside };
  const browser = await chromium.launch();
  let wrong = 0;
  for (const shown of PICTURES.filter(({ name }) => !ONLY || ONLY.some((part) => name.includes(part)))) {
    const who = players[shown.of ?? 'own'];
    // The day's reward taken, so that its window does not open by itself.
    await who.ask('POST', '/api/streak', undefined, shown.at).catch(() => {});
    for (const id of Object.keys(SIZES).filter((size) => !ASKED || ASKED.includes(size))) {
      // The guild's rows anew for each picture, as the page marks what it has shown.
      const offers = (await who.ask('GET', '/api/guild/bet', undefined, shown.at)).vote?.offers.map((offer) => offer.id);
      for (const table of ['guild_bets', 'guild_bet_votes']) run(`DELETE FROM ${table} WHERE guild_id IN (?, ?)`, own.guild, many.guild);
      run('DELETE FROM guild_bet_looks');
      run('UPDATE characters SET level = ? WHERE id = ?', shown.level ?? 150, who.own);
      shown.rows({ ...who, offers });
      wrong += await picture(browser, players, shown, id);
    }
  }
  await browser.close();
  process.exitCode = wrong > 0 ? 1 : 0;
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
