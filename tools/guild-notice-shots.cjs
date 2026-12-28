// Pictures of the guild's Tablica, the Próby and the Prośby Gildii (src/client/
// guild-notice-board.js where NOTICE_TILES is on, else the two tabs of before;
// DECISIONS.md, „Tablica gildii w kafelkach”), for the author's review page: the
// Tablica with its two squares, each of them opened, and every window a tap opens
// there, on a phone and on computers. And of the Sala Narad (src/client/guild-hall.js;
// „Sala Narad w kafelkach”): its first page and each of its parts (--only sala).
//
// A guild of twenty-four made anew in the local database, its people with old Slavic
// names, no player's. The bars, thresholds, chests, requests and the words are the
// server's own; only what the members did in the days gone by is laid in by SQL. It is
// always the same Thursday evening of the server's clock (TEST_CLOCK, the X-Test-Now
// header) and of the page's.
//
// Against a dev server started with --var TEST_CLOCK:on --var NOTICE_TILES:on, from the
// repo folder:
//   NODE_PATH=$(npm root -g) SQLITE=<the server's database file> node tools/guild-notice-shots.cjs [base URL] [folder] [--only hub,trials] [--day monday] [--long] [--simple] [--lang en]
// --only: the pictures whose names have it. --day monday: the week's first hour, with
// nothing done and nobody asking. --long: the longest names and big numbers. --simple:
// in the simplified mode. Each picture is looked at in the other widths too, kept only
// with KEEP=1; what does not fit is listed, and then it ends with code 1.

const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { chromium } = require('playwright');

const args = process.argv.slice(2);
const flag = (name) => args.includes(name) && Boolean(args.splice(args.indexOf(name), 1));
const value = (name) => (args.includes(name) ? args.splice(args.indexOf(name), 2)[1] : null);
const [LONG, SIMPLE] = [flag('--long'), flag('--simple')];
const ONLY = value('--only')?.split(',') ?? null;
const MONDAY_MORNING = value('--day') === 'monday';
const ENGLISH = value('--lang') === 'en';
const BASE = args[0] ?? 'http://localhost:8787';
const OUT = args[1] ?? path.join(process.cwd(), 'guild-notice-shots');

// `tel`: the author's phone; 277: the narrowest a player wrote from.
const PHONE = { width: 384, height: 832, scale: 2 };
const phone = (width, height = 832) => ({ ...PHONE, width, height });
const SIZES = { tel: PHONE, 277: phone(277, 600), 320: phone(320, 640), 360: phone(360), 430: phone(430), 768: { width: 768, height: 1024, scale: 2 }, 1366: { width: 1366, height: 768, scale: 1, desktop: true }, 1920: { width: 1920, height: 1080, scale: 1, desktop: true } };

// --- The guild and what it did -----------------------------------------------

const [MINUTE, HOUR, DAY] = [60000, 3600000, 86400000];
// Monday 11 January 2027, midnight in Poland, and the Thursday evening of that week.
const MONDAY = Date.UTC(2027, 0, 10, 23);
const at = (day, hour, minute = 0) => MONDAY + day * DAY + hour * HOUR + minute * MINUTE;
const NOW = MONDAY_MORNING ? at(0, 8, 5) : at(3, 18, 40);
const keyOf = (day) => new Date(MONDAY + day * DAY + 12 * HOUR).toISOString().slice(0, 10);
const [WEEK, LAST] = [keyOf(0), keyOf(-7)];

const GUILD = { name: 'Strażnicy Grodu', tag: 'SG' };
const READER = 'Zbysława';
const LEADER = 'Stanimir';
const PEOPLE = {
  [LEADER]: ['leader', 'warrior', 'male', 187],
  Witosława: ['deputy', 'archer', 'female', 171],
  [READER]: ['member', 'cleric', 'female', 146],
  Stojgniew: ['member', 'shadow', 'male', 158],
  Lubomira: ['member', 'mage', 'female', 149],
  Domasław: ['member', 'mage', 'male', 133],
  Niegosława: ['member', 'shadow', 'female', 152],
  Radogost: ['member', 'warrior', 'male', 164],
  Dobrosława: ['member', 'cleric', 'female', 140],
  Mścisław: ['member', 'archer', 'male', 128],
  Wszebora: ['member', 'warrior', 'female', 137],
  Sulisław: ['member', 'mage', 'male', 119],
  Ziemowit: ['member', 'warrior', 'male', 155],
  Świętosław: ['member', 'cleric', 'male', 142],
  Dobrawa: ['member', 'archer', 'female', 125],
  Gniewomir: ['member', 'shadow', 'male', 161],
  Bogna: ['member', 'mage', 'female', 117],
  Wojmira: ['member', 'archer', 'female', 148],
  Racibor: ['member', 'warrior', 'male', 131],
  Przybysława: ['member', 'cleric', 'female', 122],
  Sędzimir: ['member', 'shadow', 'male', 139],
  Bolebor: ['member', 'mage', 'male', 144],
  Godzisława: ['member', 'archer', 'female', 127],
  Unisław: ['member', 'warrior', 'male', 113],
};
const NAMES = Object.keys(PEOPLE);
// Those in the game now beside the reader and the leader; the others share an account.
const PLAYING = ['Witosława', 'Stojgniew', 'Lubomira', 'Radogost', 'Gniewomir'];

// The week's board under Perun: every other trial of his domain, as the engine draws
// them (drawTrialBoard). `mine`: how far the reader is with those open by Thursday.
const BOARD = [
  { kind: 'killAny', size: 0, god: 'perun', mine: 1 },
  { kind: 'gatherAny', size: 0, mine: 1 },
  { kind: 'explore', size: 0, god: 'perun', mine: 1 },
  { kind: 'brewAny', size: 0, mine: 0.64 },
  { kind: 'towers', size: 0, god: 'perun', mine: 0.5 },
  { kind: 'makeAny', size: 0, mine: 0.25 },
  { kind: 'salvage', size: 0, god: 'perun', mine: 0.7 },
  { kind: 'orders', size: 0, mine: 0.6 },
  { kind: 'killAny', size: 1, god: 'perun', mine: 0.38 },
  { kind: 'upgrade', size: 0, mine: 0 },
  { kind: 'explore', size: 1, god: 'perun' },
  { kind: 'fishAny', size: 0 },
  { kind: 'towers', size: 1, god: 'perun' },
  { kind: 'gifts', size: 0 },
  { kind: 'salvage', size: 1, god: 'perun' },
  { kind: 'cookAny', size: 0 },
].map(({ mine, ...trial }, index) => ({ trial: { ...trial, roll: [0.4, 0.55, 0.3, 0.6][index % 4] }, mine }));
const OPEN = MONDAY_MORNING ? 4 : 10;
// How many trials the others finished so far, by their place in PEOPLE.
const DONE = [8, 7, 3, 6, 5, 4, 6, 5, 4, 6, 3, 5, 7, 4, 5, 8, 2, 6, 4, 3, 5, 4, 2, 5];

// What the leader wrote on the guild's Forum, and when: after the reader's last look at it
// a new talk, an answer to the guide and the newest announcement.
const LOOKED = at(2, 22);
const POSTS = [
  ['notice', 'Kto głosował w Kącinie?', at(0, 19, 10), 'Głosy liczymy w niedzielę o północy. Zostało nam jeszcze pięć osób.'],
  ['guide', 'Oblężenie krok po kroku', at(1, 20, 15), 'Tura trwa 4 godziny i w każdej masz jeden rozkaz. Niewydany przepada.'],
  ['talk', 'Która ewolucja dla Maga?', at(2, 18, 4), 'Mam wybór między Druidem a Arcymagiem. Co polecacie, jeśli chodzę głównie sam?'],
  ['talk', 'Kto idzie dziś za Bramę?', at(3, 9, 40), 'Brakuje nam Kleryka i jednej osoby do ataku. Ruszamy, jak tylko będzie komplet.'],
  ['answer', 1, at(3, 10, 5), 'Dopisałem na końcu, co robić, gdy odcinek padnie w nocy.'],
  ['notice', 'Jutro nowe oblężenie', at(3, 12, 5), 'Zaczynamy o północy. Wydajcie rozkaz już w pierwszej turze, wszyscy na Bramę.'],
];
// What the System wrote in the Kronika before the newest line, the Próby's.
const CHRONICLE = [
  [at(0, 0), 'patron', { god: 'perun' }],
  [at(1, 21, 12), 'beastFell', { monster: 'strzyga', name: 'Radogost' }],
  [at(2, 16, 30), 'laboratory', { technology: 'economy', level: 4 }],
  [at(2, 20, 5), 'joined', { name: 'Unisław' }],
  [at(3, 8, 44), 'conquestTaken', { territory: { kind: 'mine', copy: 2 }, name: 'Gniewomir' }],
];
// The reader's Znaki Gildii.
const MARKS = { earned: 1240, spent: 880 };

// What the others ask for: who, what, how many pieces, how many given, when.
const REQUESTS = [
  ['Lubomira', 'material', 'material:rare', 8, 3, at(3, 9, 12)],
  ['Domasław', 'herb', 'st-johns-wort', 10, 0, at(3, 12, 30)],
  ['Niegosława', 'potion', 'healing', 5, 2, at(3, 14, 5)],
  ['Mścisław', 'mineral', 'silver-ore', 6, 0, at(3, 16, 48)],
  ['Wszebora', 'pantry', 'pike', 4, 1, at(3, 17, 20)],
];
// The reader's own request, and who gave to it.
const MINE = { kind: 'mineral', good: 'ruby', count: 5, at: at(3, 7, 55), gifts: [['Stojgniew', 2, true], ['Dobrosława', 1, false]] };
// The week's gifts besides, to the requests filled already: who gave, how many, thanked.
const GIVEN = [
  ['Witosława', 9, true], ['Witosława', 8, true], ['Radogost', 10, true], ['Radogost', 4, true], ['Stojgniew', 7, true], ['Dobrosława', 6, true], [READER, 6, true], [READER, 5, true], ['Ziemowit', 8, true], ['Gniewomir', 5, false], ['Wojmira', 4, true], ['Bolebor', 3, true], ['Racibor', 2, false],
];
const STOCK = { materials: { 'material:common': 214, 'material:rare': 46, 'material:unique': 12 }, herbs: { comfrey: 38, 'st-johns-wort': 27, valerian: 14, cranberry: 9 }, potions: { healing: 0, mana: 6 }, minerals: { quartz: 18, agate: 7, 'silver-ore': 1 }, pantry: { perch: 11, turnip: 30 } };
const CHEST = [['potion', 'healing', 9]];
// What it may ask for: the materials of its Encyklopedia and what its Profesje reach.
const data = (name) => JSON.parse(fs.readFileSync(path.join(__dirname, `../data/${name}.json`), 'utf8'));
const KNOWN = Object.fromEntries(data('rarities').map(({ id }) => [`material:material:${id}`, 1]));
const PROFESSIONS = Object.fromEntries(Object.entries({ herbalism: 62, alchemy: 55, crafting: 71, mining: 58, jewelcrafting: 44, fishing: 41, farming: 35, cooking: 29 }).map(([id, level]) => [id, { level, xp: 0 }]));

const db = new DatabaseSync(process.env.SQLITE);
db.exec('PRAGMA busy_timeout = 8000; PRAGMA foreign_keys = ON');
const sql = (command, ...binds) => (binds.length > 0 ? db.prepare(command).run(...binds) : db.exec(command));
const one = (command, ...binds) => db.prepare(command).get(...binds);

// A request of one of them, signed in by its cookie, on that Thursday.
async function ask(cookie, method, url, body, now = NOW) {
  const response = await fetch(`${BASE}${url}`, { method, headers: { Origin: BASE, 'X-Test-Now': String(now), ...(cookie && { Cookie: cookie }), ...(body && { 'Content-Type': 'application/json' }) }, body: body && JSON.stringify(body) });
  const data = await response.json();
  if (!response.ok) throw new Error(`${method} ${url}: ${response.status} ${JSON.stringify(data)}`);
  return { data, cookie: response.headers.get('Set-Cookie')?.split(';')[0] ?? null };
}

// The guild made anew; the reader's cookie. The names an earlier run used are freed first.
async function guild() {
  const stamp = Date.now().toString(36);
  const taken = NAMES.map((name) => `'${name.toLowerCase()}'`).join(', ');
  sql(`UPDATE characters SET name = 'Dawna ' || id, name_key = 'dawna ' || id WHERE name_key IN (${taken}) OR name LIKE '%wszechm%'`);
  sql(`UPDATE guilds SET name = 'Dawny gród ' || id, name_key = 'dawny gród ' || id, tag = 'D' || (id % 1000) WHERE tag = '${GUILD.tag}'`);
  const cookies = {};
  for (const name of [LEADER, READER]) {
    const [, classId, appearance, level] = PEOPLE[name];
    const [login, password] = [`tablica${name === LEADER ? 'a' : 'b'}${stamp}`, 'pierwszekroki1'];
    await ask(null, 'POST', '/api/auth/register', { login, email: `${login}@insight.test`, password, adult: true });
    sql('UPDATE users SET email_confirmed_at = 1, chat_rules_at = 1 WHERE login = ?', login);
    ({ cookie: cookies[name] } = await ask(null, 'POST', '/api/auth/login', { identifier: login, password }));
    await ask(cookies[name], 'POST', '/api/character', { name, classId, appearance });
    sql(`UPDATE characters SET level = ${level}, class_level = ${level - 44}, evolution = '${name === LEADER ? 'bastion' : 'high-priest'}', gold = 1384650, system_points = 340, tutorial = NULL, hp = 99999, created_at = ${at(-60, 0)} WHERE name = ?`, name);
  }
  const id = (name) => one('SELECT id FROM characters WHERE name = ?', name).id;
  await ask(cookies[LEADER], 'POST', '/api/guild/found', GUILD);
  const guildId = one('SELECT id FROM guilds WHERE tag = ?', GUILD.tag).id;
  // The others on an account of their own each two, so that none of them is the reader's.
  sql("INSERT INTO users (login, password_hash, created_at, seen_at) VALUES (?, 'x', 1, ?)", `inni${stamp}`, NOW);
  const others = one('SELECT id FROM users WHERE login = ?', `inni${stamp}`).id;
  for (const name of NAMES.filter((other) => ![LEADER, READER].includes(other))) {
    const [, classId, appearance, level] = PEOPLE[name];
    const playing = PLAYING.indexOf(name);
    if (playing >= 0) sql("INSERT INTO users (login, password_hash, created_at, seen_at) VALUES (?, 'x', 1, ?)", `gra${playing}${stamp}`, NOW);
    sql(
      `INSERT INTO characters (user_id, role, name, name_key, class_id, appearance, level, class_level, position, hp, hp_at, created_at, seen_at)
       SELECT ?, ?, ?, ?, ?, ?, ?, ?, position, hp, hp_at, 1, ? FROM characters WHERE name = ?`,
      playing >= 0 ? one('SELECT id FROM users WHERE login = ?', `gra${playing}${stamp}`).id : others, playing >= 0 ? 'player' : 'aside', name, name.toLowerCase(), classId, appearance, level, level - 40, NOW, READER,
    );
  }
  for (const name of NAMES.filter((other) => other !== LEADER)) sql('INSERT INTO guild_members (character_id, guild_id, role, joined_at) VALUES (?, ?, ?, 1)', id(name), guildId, PEOPLE[name][0]);
  sql('UPDATE guild_members SET joined_at = 1 WHERE guild_id = ?', guildId);
  sql('UPDATE users SET seen_at = ? WHERE id IN (SELECT user_id FROM characters WHERE id IN (SELECT character_id FROM guild_members WHERE guild_id = ?))', NOW, guildId);
  const reader = id(READER);
  sql(`UPDATE characters SET ${Object.keys(STOCK).map((column) => `${column} = ?`).join(', ')}, discovered = ?, professions = ? WHERE id = ?`, ...[...Object.values(STOCK), KNOWN, PROFESSIONS].map((held) => JSON.stringify(held)), reader);
  for (const building of ['craft-table', 'anvil', 'quarters', 'loot-shed']) sql('INSERT OR REPLACE INTO buildings (character_id, building_id, level, started_at, ends_at) VALUES (?, ?, 10, 0, 1)', reader, building);
  for (const [kind, good, count] of CHEST) sql('INSERT INTO chest_goods (user_id, character_id, kind, good, count) SELECT user_id, id, ?, ?, ? FROM characters WHERE id = ?', kind, good, count, reader);

  // The two weeks' boards: this one's as BOARD, last week's with four thresholds
  // reached, the reader's three first chests opened.
  if (!MONDAY_MORNING) sql('INSERT INTO guild_patrons (guild_id, week, god_id, settled_at) VALUES (?, ?, ?, ?)', guildId, WEEK, 'perun', MONDAY);
  const trials = JSON.stringify(BOARD.map(({ trial }) => (MONDAY_MORNING ? { ...trial, god: undefined } : trial)));
  for (const [week, opened] of [[LAST, 16], [WEEK, 0]]) sql('INSERT INTO guild_trial_boards (guild_id, week, trials, active, opened, created_at) VALUES (?, ?, ?, ?, ?, ?)', guildId, week, trials, NAMES.length, opened, MONDAY);
  const done = (name, week, index, day) => sql("INSERT INTO guild_trials (guild_id, week, character_id, trial, kind, count, progress, state, taken_at, done_at) VALUES (?, ?, ?, ?, ?, 10, 10, 'done', ?, ?)", guildId, week, id(name), index, BOARD[index].trial.kind, day, day);
  for (const [place, name] of NAMES.entries()) for (let index = 0; index < 6 + (place % 5); index += 1) done(name, LAST, index, at(-6, 12));
  for (const threshold of [0, 1, 2]) sql('INSERT INTO guild_trial_chests (character_id, week, threshold, guild_id, claimed_at) VALUES (?, ?, ?, ?, ?)', reader, LAST, threshold, guildId, at(-2, 20));
  if (!MONDAY_MORNING) {
    for (const [place, name] of NAMES.entries()) if (name !== READER) for (let index = 0; index < DONE[place]; index += 1) done(name, WEEK, index, at(Math.min(3, index >> 1), 12));
    sql('INSERT INTO guild_trial_chests (character_id, week, threshold, guild_id, claimed_at) VALUES (?, ?, 0, ?, ?)', reader, WEEK, guildId, at(1, 20));
  }
  // The server makes the reader's rows itself, with its counts for the reader's level.
  await ask(cookies[READER], 'GET', '/api/guild/trials');
  if (!MONDAY_MORNING) {
    for (const [index, { mine }] of BOARD.entries()) {
      if (index >= OPEN) continue;
      sql(`UPDATE guild_trials SET progress = ${mine === 1 ? 'count' : `CAST(count * ${mine} AS INTEGER)`}, state = '${mine === 1 ? 'done' : 'active'}', done_at = ${mine === 1 ? at(2, 20) : 'NULL'} WHERE character_id = ? AND week = ? AND trial = ?`, reader, WEEK, index);
    }
    const request = (name, kind, good, count, given, when, state = 'open') => {
      sql('INSERT INTO guild_requests (guild_id, character_id, kind, good, count, given, state, created_at, ends_at, closed_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', guildId, id(name), kind, good, count, given, state, when, when + 48 * HOUR, state === 'open' ? null : when + HOUR);
      return one('SELECT MAX(id) AS id FROM guild_requests').id;
    };
    const gift = (to, name, count, thanked, when) => sql('INSERT INTO guild_gifts (request_id, guild_id, giver_id, count, created_at, thanked_at) VALUES (?, ?, ?, ?, ?, ?)', to, guildId, id(name), count, when, thanked ? when + HOUR : null);
    for (const [index, [name, count, thanked]] of GIVEN.entries()) gift(request('Świętosław', 'herb', 'comfrey', count, count, at(0, 9 + index), 'filled'), name, count, thanked, at(1, 9 + index));
    for (const [name, kind, good, count, given, when] of REQUESTS) {
      const asked = request(name, kind, good, count, given, when);
      if (given > 0) gift(asked, 'Radogost', given, false, when + HOUR);
    }
    const own = request(READER, MINE.kind, MINE.good, MINE.count, MINE.gifts.reduce((sum, [, count]) => sum + count, 0), MINE.at);
    for (const [name, count, thanked] of MINE.gifts) gift(own, name, count, thanked, MINE.at + 2 * HOUR);
  }
  // The Forum, as far as the reader has read it, and the Kronika, whose newest line is
  // the Próby's threshold, written at the first look at what waits in the guild.
  if (!MONDAY_MORNING) {
    const topics = [];
    let looked = false;
    for (const [kind, title, when, text] of POSTS) {
      if (when > LOOKED && !looked) looked = Boolean(await ask(cookies[READER], 'GET', '/api/guild/forum', undefined, LOOKED));
      if (kind === 'answer') await ask(cookies[LEADER], 'POST', '/api/guild/forum/posts', { topic: topics[title], text }, when);
      else topics.push((await ask(cookies[LEADER], 'POST', '/api/guild/forum/topics', { kind, title: LONG ? `${title} Czyli co i kiedy robimy razem w najbliższych tygodniach`.slice(0, 80) : title, text }, when)).data.id);
    }
    sql('INSERT INTO guild_marks (character_id, earned, spent, version) VALUES (?, ?, ?, 1)', reader, MARKS.earned * (LONG ? 1000 : 1), MARKS.spent);
    const line = (when, key, params) =>
      sql("INSERT INTO chat_messages (channel, user_id, character_id, name, level, class_id, text, created_at, system, chronicle) SELECT ?, user_id, id, name, level, class_id, '-', ?, 1, ? FROM characters WHERE name = ?", `guild:${guildId}`, when, JSON.stringify({ key, params }), LEADER);
    for (const one of CHRONICLE) line(...one);
    await ask(cookies[READER], 'GET', '/api/guild/todo');
    if (LONG) line(NOW, 'conquestLost', { tag: 'WWWWW', guild: 'Najdłuższastrażnicagrodu', territory: { kind: 'mine', copy: 2 }, hours: 12 });
  }
  if (LONG) sql(`UPDATE characters SET name = substr(name || 'wszechmocnawszechmocna', 1, 20), name_key = lower(substr(name || 'wszechmocnawszechmocna', 1, 20)) WHERE id IN (SELECT character_id FROM guild_members WHERE guild_id = ${guildId})`);
  if (ENGLISH) sql(`UPDATE users SET language = 'en' WHERE login LIKE 'tablica_${stamp}'`);
  if (SIMPLE) await ask(cookies[READER], 'POST', '/api/character/simple', { on: true });
  // The day's own reward taken, so its window does not open over the page.
  await ask(cookies[READER], 'POST', '/api/streak');
  if (process.env.COOKIE) fs.writeFileSync(process.env.COOKIE, cookies[READER]);
  return { cookie: cookies[READER], guildId, reader };
}

// --- The pictures ------------------------------------------------------------

const [TABLICA, TRIALS, REQUESTED] = ['#/gildia/notice', '#/gildia/trials', '#/gildia/requests'];
const pocketOf = async (page, index) => (await page.click('.notice-ask .order-button'), page.locator('dialog .bag-pocket').nth(index).click());
const tap = (selector, index = 0) => (page) => page.locator(selector).nth(index).click({ position: { x: 12, y: 12 } });
// `sizes`: those kept. `whole`: also the page as long as it is, where one would scroll
// it. `before`: SQL run first, undone by `after`.
const PICTURES = ({ reader }) => [
  { name: '1-tablica', hash: TABLICA, ready: '.notice-strip', sizes: ['tel', '1366', '1920'], whole: true },
  { name: '2-proby', hash: TRIALS, ready: '.notice-note', sizes: ['tel', '1366', '1920'], whole: true },
  { name: '3-proba', hash: TRIALS, ready: '.notice-note', sizes: ['tel'], act: tap('.notice-note:not(.notice-note--done):not(.notice-note--chest) .order-open', 1) },
  { name: '4-skrzynie', hash: TRIALS, ready: '.notice-strip', sizes: ['tel', '1366'], act: tap('.notice-strip') },
  { name: '5-wklad', hash: TRIALS, ready: '.notice-way', sizes: ['tel'], act: tap('.notice-way') },
  { name: '6-prosby', hash: REQUESTED, ready: '.notice-note--ask', sizes: ['tel', '1366', '1920'], whole: true },
  { name: '7-prosba', hash: REQUESTED, ready: '.notice-note--ask', sizes: ['tel'], act: tap('.notice-note--ask .order-open') },
  { name: '8-twoja-prosba', hash: REQUESTED, ready: '.notice-note--own', sizes: ['tel'], act: tap('.notice-note--own .order-open') },
  { name: '9-dobroczyncy', hash: REQUESTED, ready: '.notice-way', sizes: ['tel'], act: tap('.notice-way') },
  // Without a request of its own.
  ...[
    { name: '10-bez-prosby', ready: '.notice-ask', sizes: ['tel'] },
    // Its pockets, a thing's card out of them, and a pocket with nothing yet.
    { name: '11-popros', ready: '.notice-ask', sizes: ['tel', '1366'], act: (page) => pocketOf(page, 1) },
    { name: '14-popros-karta', ready: '.notice-ask', sizes: ['tel'], act: async (page) => (await pocketOf(page, 1), await page.locator('dialog .bag-grid .slot').nth(8).click(), await page.locator('dialog .duration-step').nth(1).click(), page.locator('dialog .duration-step').nth(1).click()) },
    { name: '15-popros-spizarnia', ready: '.notice-ask', sizes: [], act: (page) => pocketOf(page, 5) },
  ].map((one) => ({ ...one, hash: REQUESTED, before: `UPDATE guild_requests SET state = 'cancelled' WHERE state = 'open' AND character_id = ${reader}`, after: `UPDATE guild_requests SET state = 'open' WHERE state = 'cancelled' AND character_id = ${reader}` })),
  // A chest of last week not opened yet.
  { name: '12-zeszly-tydzien', hash: TRIALS, ready: '.notice-strip', sizes: ['tel'], act: tap('.notice-strip'), before: `DELETE FROM guild_trial_chests WHERE character_id = ${reader} AND week = '${LAST}' AND threshold = 2`, after: `INSERT INTO guild_trial_chests (character_id, week, threshold, guild_id, claimed_at) SELECT character_id, '${LAST}', 2, guild_id, 1 FROM guild_members WHERE character_id = ${reader}` },
  { name: '13-jak-to-dziala', hash: TRIALS, ready: '.notice-way', sizes: [], act: tap('.notice-way', 1) },
  // The Sala Narad and each of its parts.
  { name: '21-sala-narad', hash: '#/gildia/hall', ready: '.guild-hall .combat-door-note', sizes: ['tel', '1366', '1920'], whole: true },
  { name: '22-sala-czlonkowie', hash: '#/gildia/members', ready: '.guild-members--open', sizes: ['tel'] },
  { name: '23-sala-gildia', hash: '#/gildia/guild', ready: '.guild-notice', sizes: ['tel'] },
  { name: '24-sala-forum', hash: '#/gildia/forum', ready: '.thread-topic', sizes: ['tel'] },
  { name: '25-sala-kronika', hash: '#/gildia/chronicle', ready: '.chronicle-line', sizes: ['tel'] },
  { name: '26-sala-kram', hash: '#/gildia/stall', ready: '[data-shop="stall"]', sizes: ['tel'] },
];

// What is out of place on the screen, or in the sheet over it.
function audit() {
  const found = [];
  const root = document.documentElement;
  if (root.scrollWidth > root.clientWidth) found.push(`strona szersza od ekranu o ${root.scrollWidth - root.clientWidth} px`);
  const sheet = document.querySelector('dialog[open]');
  if (sheet && sheet.scrollWidth > sheet.clientWidth + 1) found.push(`okienko przewija się na boki o ${sheet.scrollWidth - sheet.clientWidth} px`);
  const within = sheet ?? document.querySelector('.screen-body');
  for (const el of within.querySelectorAll('*')) {
    const text = [...el.childNodes].filter((node) => node.nodeType === 3).map((node) => node.textContent).join('').trim();
    if (text && getComputedStyle(el).display !== 'inline' && el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 1) found.push(`„${text.slice(0, 40)}” wychodzi z ramki (${el.scrollWidth} px w ${el.clientWidth} px)`);
  }
  // Words lying on other words.
  const words = [];
  const walker = document.createTreeWalker(within, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const { data: said, parentElement: el } = walker.currentNode;
    if (!said.trim() || !el.checkVisibility()) continue;
    const range = document.createRange();
    range.selectNodeContents(walker.currentNode);
    // Only what shows: the lines a clamped text hides lie under what comes after it.
    const frames = [];
    for (let up = el; up && up !== within; up = up.parentElement) if (getComputedStyle(up).overflowY !== 'visible') frames.push(up.getBoundingClientRect());
    const bottom = Math.min(...frames.map((frame) => frame.bottom));
    for (const box of range.getClientRects()) if (box.width > 1 && box.top + 2 < bottom) words.push({ said: said.trim().slice(0, 30), node: walker.currentNode, box });
  }
  for (const [index, one] of words.entries()) {
    for (const other of words.slice(index + 1)) {
      const wide = Math.min(one.box.right, other.box.right) - Math.max(one.box.left, other.box.left);
      const tall = Math.min(one.box.bottom, other.box.bottom) - Math.max(one.box.top, other.box.top);
      if (one.node !== other.node && wide > 2 && tall > Math.min(one.box.height, other.box.height) / 2) found.push(`„${one.said}” leży na „${other.said}”`);
    }
  }
  return found;
}

async function picture(browser, made, { name, hash, ready, act = null, before = null, after = null }, id, kept, whole) {
  const { width, height, scale, desktop = false } = SIZES[id];
  const [cookie, session] = made.cookie.split(/=(.*)/s);
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: scale, isMobile: !desktop, hasTouch: !desktop, locale: ENGLISH ? 'en-GB' : 'pl-PL', timezoneId: 'Europe/Warsaw', serviceWorkers: 'block', extraHTTPHeaders: { 'X-Test-Now': String(NOW) } });
  await context.addCookies([{ name: cookie, value: session, domain: new URL(BASE).hostname, path: '/', secure: true, httpOnly: true, sameSite: 'Lax' }]);
  await context.addInitScript((lang) => {
    localStorage.setItem('insight.motion', 'off');
    localStorage.setItem('insight.language', lang);
    localStorage.setItem('insight.english', 'on');
  }, ENGLISH ? 'en' : 'pl');
  const page = await context.newPage();
  page.setDefaultTimeout(60000);
  await page.clock.setFixedTime(new Date(NOW));
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  if (before) sql(before);
  await page.goto(`${BASE}/${hash}`);
  await page.waitForSelector(ready);
  // Not in the pictures: the chat's one-time hint on the account's name, the snow, and
  // on a whole page what the phone keeps over it, which would stand in its middle.
  await page.evaluate((hidden) => {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(`#toast, .chat-account-hint, .snowfall, .test-tools${hidden ? ', .edge-tabs, .chat-bubble' : ''} { display: none !important; }`);
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
  }, whole);
  await page.waitForLoadState('networkidle');
  for (let left = 5; left > 0 && (await page.locator('dialog[open]').count()) > 0; left -= 1) await page.evaluate(() => document.querySelector('dialog[open]')?.close());
  if (act) await act(page);
  await page.waitForTimeout(500);
  if (whole) {
    const tall = await page.evaluate(() => document.documentElement.scrollHeight);
    if (tall > height) await page.setViewportSize({ width, height: tall });
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(400);
  }
  const wrong = [...errors, ...(await page.evaluate(audit))];
  const file = `${name}${whole ? '-cala' : ''}-${id}`;
  if (kept || wrong.length > 0) await page.screenshot({ path: path.join(OUT, `${file}.png`) });
  if (after) sql(after);
  console.log(`${file}: ${wrong.length === 0 ? 'w porządku' : wrong.join('; ')}`);
  await context.close();
  return wrong.length;
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const made = await guild();
  const browser = await chromium.launch();
  let wrong = 0;
  for (const one of PICTURES(made).filter(({ name }) => !ONLY || ONLY.some((start) => name.includes(start)))) {
    for (const id of Object.keys(SIZES)) {
      const kept = one.sizes.includes(id) || Boolean(process.env.KEEP);
      if (!kept && process.env.QUICK) continue;
      wrong += await picture(browser, made, one, id, kept, false);
      if (kept && one.whole) wrong += await picture(browser, made, one, id, kept, true);
    }
  }
  await browser.close();
  process.exitCode = wrong > 0 ? 1 : 0;
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
