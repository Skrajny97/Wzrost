// Pictures of a guild's ranks (GUILD_PEOPLE; src/client/guild-ranks.js) with a real guild
// in the local database: the board, a rank opened, a new one, another rank for a member, the
// questions before one is taken away and before the lead is handed over, what a member sees,
// and the ranks beside the names in the guild's chat and on its Forum. On the author's phone
// (384 × 832 at 2.8125) and on computers (1366 × 768 and 1920 × 1080), and looked at on phones
// of 320, 360 and 430 px, where only what does not fit is listed.
//
// Two guilds, their people invented: the one of the mock-up the author accepted
// (tools/guild-people-shots.cjs), and a full one of thirty, whose ranks have the longest names
// there may be ("x-dlugie…"), kept from the phones and the smaller computer.
//
// Against a dev server with the switch, from the repo folder:
//   npm run dev -- --var GUILD_PEOPLE:on --var GUILD_FORUM:on
//   SQLITE=<the server's database file> node tools/guild-ranks-shots.cjs [base URL] [folder] [--only rangi,czat]
// Ends with code 1 when something does not fit or a step fails.

const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { chromium } = require('playwright');

const args = process.argv.slice(2);
const onlyAt = args.indexOf('--only');
const ONLY = onlyAt >= 0 ? args.splice(onlyAt, 2)[1].split(',') : null;
const BASE = args[0] ?? 'http://127.0.0.1:8787';
const OUT = args[1] ?? path.join(process.cwd(), 'guild-ranks-shots');

const phone = (width, height, scale = 2) => ({ width, height, scale, mobile: true });
const SIZES = { tel: phone(384, 832, 2.8125), 1366: { width: 1366, height: 768, scale: 1 }, 1920: { width: 1920, height: 1080, scale: 1 }, 320: phone(320, 640), 360: phone(360, 740), 430: phone(430, 932) };
const KEPT = ['tel', '1366', '1920'];
// Of the full guild with the longest names.
const LONG_KEPT = ['tel', '320', '1366'];

const RANKS = '#/gildia/ranks';
const note = (name) => (page) => page.locator('.people-note', { hasText: name }).first().locator('.order-open').click();
const steps = (...all) => async (page) => {
  for (const step of all) await step(page);
};
const press = (name) => (page) => page.getByRole('button', { name, exact: true }).click();
const tick = (right) => (page) => page.locator('.people-right', { hasText: right }).first().click();
const choose = (name) => (page) => page.locator('.people-give', { hasText: name }).first().click();
// The window another rank is given in, as the member's card opens it.
const giving = (name) => (page) =>
  page.evaluate(async (name) => {
    const { guild } = await (await fetch('/api/guild')).json();
    const { ranks } = await (await fetch('/api/guild/ranks')).json();
    const rank = ranks.find(({ people }) => people.some((one) => one.name === name));
    const member = guild.members.find((one) => one.name === name);
    await (await import('/guild-ranks.js')).openGiving({ ...member, ...rank.people.find((one) => one.name === name), rankId: rank.id });
  }, name);
const guildChat = (page) => page.locator('.chat-tab[data-channel="guild"]:visible').first().click();
const topic = async (page) => {
  await page.locator('.thread-topic').first().click();
  await page.waitForSelector('.thread-who .party-leader');
};

// `of`: the guild it is in, and `as`: who looks, its leader unless said. `whole`: also the
// page as long as it is, on the phone. `sizes`: kept only at these.
const PICTURES = [
  { name: '1-rangi', at: RANKS, whole: true },
  { name: '2-ranga-otwarta', at: RANKS, act: note('Taktyk') },
  { name: '3-nowa-ranga', at: RANKS, act: steps((page) => page.locator('.people-new .order-open').click(), tick('Ogłoszenia'), tick('Porządek'), tick('Dowództwo')) },
  { name: '4-nadaj-range', at: RANKS, act: steps(giving('Radogost'), choose('Skarbnik')) },
  { name: '5-usun-range', at: RANKS, act: steps(note('Taktyk'), press('Usuń rangę')) },
  { name: '6-przekaz-przywodztwo', at: RANKS, act: steps(giving('Witosława'), choose('Lider')) },
  { name: '7-przekaz-pytanie', at: RANKS, act: steps(giving('Witosława'), choose('Lider'), press('Przekaż przywództwo')) },
  { name: '8-rangi-widzi-czlonek', at: RANKS, as: 'member' },
  { name: '9-ranga-widzi-czlonek', at: RANKS, as: 'member', act: note('Taktyk') },
  { name: '10-czat-gildii', at: '#/czat', act: guildChat, ready: '.chat-tab[data-channel="guild"]' },
  { name: '11-forum', at: '#/gildia/forum', act: topic, ready: '.thread-topic' },
  { name: 'x-dlugie-rangi', of: 'long', at: RANKS, whole: true, sizes: LONG_KEPT },
  { name: 'x-dluga-ranga', of: 'long', at: RANKS, act: note('Wszechwiedząca'), sizes: LONG_KEPT },
  { name: 'x-dlugie-nadaj', of: 'long', at: RANKS, act: steps(giving('Wszechświętosławab'), choose('Najstarsi')), sizes: LONG_KEPT },
  { name: 'x-dlugie-czlonek', of: 'long', at: RANKS, act: note('Członek'), sizes: LONG_KEPT },
  { name: 'x-dlugi-czat', of: 'long', at: '#/czat', act: guildChat, ready: '.chat-tab[data-channel="guild"]', sizes: LONG_KEPT },
  { name: 'x-dlugie-forum', of: 'long', at: '#/gildia/forum', act: topic, ready: '.thread-topic', sizes: LONG_KEPT },
];

const person = (name, rank, classId, appearance, skin, evolution, level) => ({ name, rank, classId, appearance, skin, evolution, level });
const LIKE_THE_MOCK_UP = {
  leader: 'Stanimir',
  member: 'Lubomira',
  guild: { name: 'Strażnicy Grodu', tag: 'SG' },
  ranks: [
    { name: 'Skarbnik', seal: 'merchants', rights: ['chest', 'forum', 'laboratory', 'notices'] },
    { name: 'Taktyk', seal: 'hunters', rights: ['chest', 'forum', 'rally', 'siege', 'council'] },
    { name: 'Weteran', seal: 'herbalists', rights: ['chest', 'forum', 'recruit'] },
  ],
  people: [
    person('Witosława', 'deputy', 'archer', 'female', 'light', 'star-lord', 206),
    person('Gniewomir', 'deputy', 'shadow', 'male', 'pale', 'navia-king', 188),
    person('Zbysława', 'Skarbnik', 'cleric', 'female', 'golden', 'archangel', 171),
    person('Radogost', 'Taktyk', 'warrior', 'male', 'brown', 'ravager', 174),
    person('Niegosława', 'Weteran', 'shadow', 'female', 'pale', 'dark-prince', 160),
    person('Ziemowit', 'Weteran', 'archer', 'male', 'tan', 'thunderer', 155),
    person('Lubomira', 'member', 'mage', 'female', 'light', 'elder-druid', 179),
    person('Wszechświętosławomir', 'member', 'cleric', 'male', 'light', 'heaven-avenger', 168),
    person('Dobrosława', 'member', 'mage', 'female', 'dark', 'frost-monarch', 149),
    person('Sulisław', 'member', 'mage', 'male', 'light', 'elemental-avatar', 141),
    person('Bogna', 'member', 'warrior', 'female', 'golden', 'arena-legend', 133),
    person('Mścisław', 'member', 'archer', 'male', 'tan', 'master-hunter', 118),
    person('Unisława', 'novice', 'cleric', 'female', 'light', 'priest', 64),
  ],
};
// Six ranks of twenty letters, one of them a single word, and thirty people, among them
// some of the longest names.
const LONG_NAMES = ['Wszechwiedząca Rada', 'Najstarsi Wojownicy', 'Wielkoleśnogrodzanie', 'Strażniczki Ogniska', 'Mistrzowie Oblężenia', 'Opiekunowie Skrzynki'];
const SEALS = ['merchants', 'hunters', 'weles', 'herbalists', 'perun', 'swarog'];
const LONG = {
  leader: 'Wszechwładnosławomir',
  guild: { name: 'Najdłużej Istniejąca', tag: 'NAJD' },
  ranks: LONG_NAMES.map((name, index) => ({ name, seal: SEALS[index], rights: [['notices', 'laboratory'], ['chest', 'forum', 'recruit', 'remove', 'notices', 'order', 'crest', 'rally', 'siege', 'council'], ['chest', 'forum', 'recruit', 'remove', 'notices', 'order'], [], ['crest', 'rally'], ['chest', 'forum', 'council']][index] })),
  people: Array.from({ length: 29 }, (_, index) => {
    const look = [['warrior', 'male', 'tan', 'world-shield'], ['archer', 'female', 'light', 'star-lord'], ['shadow', 'male', 'pale', 'navia-king'], ['cleric', 'female', 'golden', 'archangel'], ['mage', 'female', 'dark', 'frost-monarch']][index % 5];
    const rank = index < 2 ? 'deputy' : index < 14 ? LONG_NAMES[index % 6] : index < 27 ? 'member' : 'novice';
    return person(index % 3 === 0 ? `Wszechświętosława${'abcdefghij'[index / 3]}` : `Mścisławomira ${'abcdefghijklmnopqrstuvwxyzłśż'[index]}`, rank, ...look, 100 + index * 5);
  }),
};

// The guild with its leader, who looks at it, and its people; the cookies of both who look.
async function founded({ leader, member = null, guild, ranks, people }, db) {
  const run = (command, ...binds) => db.prepare(command).run(...binds);
  const stamp = Date.now().toString(36);
  const password = 'pierwszekroki1';
  // The names and the guild of an earlier run, freed.
  for (const name of [leader, ...people.map((one) => one.name)]) run("UPDATE characters SET name = 'Dawna ' || id, name_key = 'dawna ' || id WHERE name = ?", name);
  run("UPDATE guilds SET name = 'Dawny gród ' || id, name_key = 'dawny gród ' || id, tag = 'D' || (id % 1000) WHERE tag = ?", guild.tag);
  const asked = (cookie) => async (method, url, body) => {
    const response = await fetch(`${BASE}${url}`, { method, headers: { Origin: BASE, ...(cookie.value && { Cookie: cookie.value }), ...(body && { 'Content-Type': 'application/json' }) }, body: body && JSON.stringify(body) });
    if (!response.ok) throw new Error(`${method} ${url}: ${response.status} ${await response.text()}`);
    cookie.value = response.headers.get('Set-Cookie')?.split(';')[0] ?? cookie.value;
    return response.json();
  };
  const signedUp = async (login, name) => {
    const cookie = { value: null };
    const ask = asked(cookie);
    await ask('POST', '/api/auth/register', { login, email: `${login}@insight.test`, password, adult: true });
    run('UPDATE users SET email_confirmed_at = 1, chat_rules_at = 1 WHERE login = ?', login);
    await ask('POST', '/api/auth/login', { identifier: login, password });
    await ask('POST', '/api/character', { name, classId: 'warrior', appearance: 'male' });
    run("UPDATE characters SET level = 212, class_level = 168, evolution = 'world-shield', gold = 128465073, system_points = 1340, tutorial = NULL, hp = 999999 WHERE name = ?", name);
    await ask('POST', '/api/streak');
    return { ask, cookie };
  };
  const first = await signedUp(`rangi${guild.tag.toLowerCase()}${stamp}`, leader);
  await first.ask('POST', '/api/guild/found', guild);
  const guildId = (await first.ask('GET', '/api/guild')).guild.id;
  // The others of an account of their own, made in the database, but the one who looks too.
  const second = member && (await signedUp(`rangi2${guild.tag.toLowerCase()}${stamp}`, member));
  const aside = `rangi3${guild.tag.toLowerCase()}${stamp}`;
  run("INSERT INTO users (login, password_hash, created_at) VALUES (?, 'x', 1)", aside);
  const now = Date.now();
  for (const [index, one] of people.entries()) {
    if (one.name !== member) {
      run(
        `INSERT INTO characters (user_id, role, name, name_key, class_id, appearance, skin, evolution, level, class_level, position, hp, hp_at, created_at)
         SELECT u.id, 'aside', ?, ?, ?, ?, ?, ?, ?, 80, c.position, c.hp, c.hp_at, 1 FROM users u, characters c WHERE u.login = ? AND c.name = ?`,
        one.name, one.name.toLowerCase(), one.classId, one.appearance, one.skin, one.evolution, one.level, aside, leader,
      );
    } else {
      run('UPDATE characters SET class_id = ?, appearance = ?, skin = ?, evolution = ?, level = ? WHERE name = ?', one.classId, one.appearance, one.skin, one.evolution, one.level, one.name);
    }
    run(
      'INSERT INTO guild_members (character_id, guild_id, role, joined_at, probation_until) SELECT id, ?, ?, ?, ? FROM characters WHERE name = ?',
      guildId, one.rank === 'deputy' ? 'deputy' : 'member', now - 90 * 86400000 + index * 1000, one.rank === 'novice' ? now + 2 * 86400000 : null, one.name,
    );
  }
  for (const rank of ranks) await first.ask('POST', '/api/guild/ranks', rank);
  const made = (await first.ask('GET', '/api/guild/ranks')).ranks;
  for (const one of people) {
    const rank = made.find(({ name, standing }) => !standing && name === one.rank);
    if (!rank) continue;
    const { id } = db.prepare('SELECT id FROM characters WHERE name = ?').get(one.name);
    await first.ask('POST', '/api/guild/ranks/give', { characterId: id, rank: rank.id });
  }
  // What they said to the guild, and a talk on its Forum.
  await first.ask('POST', '/api/guild/forum/topics', { kind: 'talk', title: 'Kto bierze udział w oblężeniu?', text: 'Zaczynamy w sobotę o dziewiętnastej. Napiszcie, kto da radę być od początku.' });
  const topic = db.prepare('SELECT MAX(id) AS id FROM guild_topics').get().id;
  const said = ['Będę od samego początku.', 'Dołączę po dwudziestej, bo wcześniej pracuję.', 'Mogę wystawić dwóch czempionów.', 'Wpłaciłam na Laboratorium, brakuje już tylko kamienia.', 'Kto ma wolne ataki na Bestię?'];
  const speakers = [people[0], people.find((one) => !['deputy', 'member', 'novice'].includes(one.rank)), people.find((one) => one.name.length > 16 && one.rank !== 'deputy'), people.find((one) => one.rank === 'member'), people.at(-1)];
  for (const [index, one] of speakers.entries()) {
    for (const channel of [`guild:${guildId}`, `forum:${topic}`]) {
      run(
        'INSERT INTO chat_messages (channel, user_id, character_id, name, level, class_id, text, created_at) SELECT ?, user_id, id, name, level, class_id, ?, ? FROM characters WHERE name = ?',
        channel, said[index], now - (speakers.length - index) * 60000, one.name,
      );
    }
  }
  run('UPDATE guild_topics SET answers = (SELECT COUNT(*) - 1 FROM chat_messages WHERE channel = ?), last_id = (SELECT MAX(id) FROM chat_messages WHERE channel = ?) WHERE id = ?', `forum:${topic}`, `forum:${topic}`, topic);
  return { leader: first.cookie.value, member: second?.cookie.value };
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
  // In a strip that scrolls sideways by itself, as the chat's tabs do.
  const scrolls = (el) => {
    for (let up = el.parentElement; up && up !== within; up = up.parentElement) if (getComputedStyle(up).overflowX !== 'visible') return true;
    return false;
  };
  for (const el of within.querySelectorAll('*')) {
    const text = [...el.childNodes].filter((node) => node.nodeType === 3).map((node) => node.textContent).join('').trim();
    if (el.matches('input') && el.scrollWidth > el.clientWidth + 1) found.push(`pole „${el.value}” nie mieści swojej treści (${el.scrollWidth} px w ${el.clientWidth} px)`);
    if (!text || !el.checkVisibility()) continue;
    const style = getComputedStyle(el);
    if (style.display !== 'inline' && el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 1 && style.textOverflow !== 'ellipsis') found.push(`„${text.slice(0, 40)}” wychodzi z ramki (${el.scrollWidth} px w ${el.clientWidth} px)`);
    if (el.getBoundingClientRect().right > right + 1 && !scrolls(el)) found.push(`„${text.slice(0, 40)}” wychodzi za krawędź`);
    // Under what stands beside it, as a long rank under a post's button.
    const row = el.parentElement;
    if (/flex|grid/.test(getComputedStyle(row).display) && getComputedStyle(row).overflowX === 'visible' && el.getBoundingClientRect().right > row.getBoundingClientRect().right + 1) found.push(`„${text.slice(0, 40)}” wychodzi ze swojego wiersza`);
  }
  return found;
}

async function picture(browser, cookies, { name, of = 'mockUp', as = 'leader', at, act = null, ready = '.people-page > *', whole = false, sizes = KEPT }, id) {
  const { width, height, scale, mobile = false } = SIZES[id];
  const [key, value] = cookies[of][as].split(/=(.*)/s);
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
  await page.waitForSelector(ready, { timeout: 60000 });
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
  if (act) await act(page).catch((error) => wrong.push(error.message.split('\n')[0]));
  await page.waitForTimeout(700);
  wrong.push(...(await page.evaluate(audit)));
  if (sizes.includes(id) || wrong.length > 0) await page.screenshot({ path: path.join(OUT, `${name}-${id}.png`) });
  if (whole && (id === 'tel' || (of === 'long' && id === '320'))) {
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
  const db = new DatabaseSync(process.env.SQLITE);
  db.exec('PRAGMA busy_timeout = 15000');
  const cookies = { mockUp: await founded(LIKE_THE_MOCK_UP, db), long: await founded(LONG, db) };
  db.close();
  const browser = await chromium.launch();
  let wrong = 0;
  for (const one of PICTURES.filter(({ name }) => !ONLY || ONLY.some((part) => name.includes(part)))) for (const id of Object.keys(SIZES)) wrong += await picture(browser, cookies, one, id);
  await browser.close();
  process.exitCode = wrong > 0 ? 1 : 0;
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
