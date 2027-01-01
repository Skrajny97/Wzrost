// Screenshots of Podbój for the author (1415–1436; CONQUEST, on in npm run
// dev; src/client/guild-conquest.js, src/server/conquest.js): the real
// screens, the Namiot Wojenny's third part (1434 A) with a scene laid in the
// local database: the Ziemie Niczyje's board with the guild's part (a), its
// two territories with their clocks and what the members have gathered, a
// free place, and two chests to open with two that wait for more (4032-A);
// and a territory open over it: the Ołtarz Pradawnych with the guild's bar of
// its guardian, a podcięcie waiting on it and the race with two other guilds
// (1435 B) (b), the Kuźnia Runiczna of Wilcza Wataha with its defenders'
// echoes, one broken by the guild (c), and the guild's own Kopalnia with its
// clock, its bonus and its defenders (d); then a Cios on the Ołtarz's guardian
// with its fight played back (e).
// On a phone (390 × 844 at twice the pixels) a territory in a sheet, on
// computers (1366 × 768 and 1920 × 1080) in the panel beside the board, at
// the screen's size and as the whole page. A phone's sheet is taken with
// the window as tall as the sheet, its board's page with the window as tall
// as the page. The page's clock stands at noon in Poland, so the board has
// the day's light (dayPart). On each screen it also looks, at the three
// sizes and at 320 and 430 px, in Polish and in English, for a page wider
// than the screen, text out of its frame and the map's plates over each
// other or out of the map (as tools/layout-check.cjs does), and lists them.
//
// A character of level 146, a cleric with the gear, skills and evolution a
// player of that level has (tools/difficulty-sim.mjs, realistic), at full
// HP (a guardian or an echo is fought at full HP anyway, as the Bestia and
// the Arena are), leads a guild of twelve: eleven others of an
// account of their own are its members, with names of the old Slavic kind,
// no player's, as are the rival guilds' (tools/siege-scene.cjs). Their names
// and the guilds' are freed first where an earlier run left them, and the
// map's holds, bars and echoes of earlier runs cleared. On a machine short
// of memory the browser's page may crash: the step is then tried again, up
// to three times.
// Against a dev server (npm run dev) from the repo folder whose local D1 it
// uses, as tools/first-steps.cjs:
//   NODE_PATH=$(npm root -g) node tools/conquest-shots.cjs [base URL] [folder] [--lang pl|en|pl,en]
// --lang: the shots with the Polish checks (pl), the English checks (en), or
// both one after the other (the default). Exit code 1 when a screen has a
// problem or a step fails.

const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const { RIVALS, rivalsSql } = require('./siege-scene.cjs');

const args = process.argv.slice(2);
const langAt = args.indexOf('--lang');
const LANGS = langAt >= 0 ? args.splice(langAt, 2)[1].split(',') : ['pl', 'en'];
const BASE = args[0] ?? 'http://localhost:8787';
const OUT = args[1] ?? path.join(process.cwd(), 'conquest-shots');
const sql = (command) => execFileSync('npx', ['wrangler', 'd1', 'execute', 'DB', '--local', '--command', command], { stdio: 'ignore' });
const HOUR = 3600000;

const SIZES = [
  { id: '390', width: 390, height: 844, scale: 2, mobile: true },
  { id: '1366', width: 1366, height: 768, scale: 1, mobile: false },
  { id: '1920', width: 1920, height: 1080, scale: 1, mobile: false },
];
// Only looked at, not kept.
const CHECKED = [
  { id: '320', width: 320, height: 568, scale: 1, mobile: true },
  { id: '430', width: 430, height: 932, scale: 1, mobile: true },
];
const NAME = 'Wojmira';
const MEMBERS = ['Radogost', 'Dobrosława', 'Mścisław', 'Wszebora', 'Sulisław', 'Ziemowit', 'Jarogniew', 'Świętosław', 'Dobromira', 'Gniewomir', 'Bogna'];
const GUILD = { name: 'Strażnicy Grodu', tag: 'SG' };
const CLASSES = ['warrior', 'archer', 'mage', 'cleric', 'shadow'];
const PAGE = '#/gildia/conquest';
// The territories opened over the board: [letter, kind, what].
const TERRITORIES = [
  ['b', 'altar', 'guardian'],
  ['c', 'forge', 'echoes'],
  ['d', 'mine', 'own'],
];
// Noon in Poland today.
const NOON = new Date(`${new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Warsaw' }).format(new Date())}T11:00:00Z`);
const CRASH = /Target crashed|Page crashed|has been closed/;
const quote = (text) => `'${String(text).replace(/'/g, "''")}'`;
// The Polish day of a moment, as the day's takings are counted by.
const polishDay = (at) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Warsaw' }).format(new Date(at));
const id = (name) => `(SELECT id FROM characters WHERE name = ${quote(name)})`;

// What is out of place on the screen, or in the sheet `frame` (as in
// tools/layout-check.cjs, audit): a page or a sheet wider than the
// screen, text wider than its box, elements past the right edge, and the
// map's plates over each other or out of the map's inside.
function audit(frame) {
  const found = [];
  const label = (el) => `${el.tagName.toLowerCase()}${typeof el.className === 'string' && el.className.trim() ? `.${el.className.trim().split(/\s+/).slice(0, 2).join('.')}` : ''}`;
  const sheet = frame ? document.querySelector(frame) : null;
  let vw = document.documentElement.clientWidth;
  if (sheet) {
    const wider = sheet.scrollWidth - sheet.clientWidth;
    if (wider > 1) found.push(`okienko przewija się na boki o ${wider} px`);
    const box = sheet.getBoundingClientRect();
    vw = box.left + sheet.clientLeft + sheet.clientWidth;
  } else {
    const wider = document.documentElement.scrollWidth - vw;
    if (wider > 1) found.push(`strona szersza od ekranu o ${wider} px`);
  }
  const top = sheet ?? document.body;
  const clipped = (el) => {
    for (let up = el.parentElement; up && up !== top; up = up.parentElement) {
      const x = getComputedStyle(up).overflowX;
      if (x !== 'visible') return true;
    }
    return false;
  };
  for (const el of top.querySelectorAll('*')) {
    if (el.closest('[hidden], [aria-hidden="true"]')) continue;
    const style = getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden') continue;
    const box = el.getBoundingClientRect();
    if (box.width === 0 || box.height === 0) continue;
    const text = [...el.childNodes].filter((node) => node.nodeType === 3).map((node) => node.textContent).join('').trim();
    if (text && style.display !== 'inline' && el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 1 && style.overflowX === 'visible' && !clipped(el)) {
      found.push(`${label(el)}: „${text.slice(0, 40)}” wychodzi z ramki (${el.scrollWidth} px w ${el.clientWidth} px)`);
    }
    if (box.right > vw + 1 && box.left < vw && !clipped(el) && style.position !== 'fixed') found.push(`${label(el)}: ${Math.round(box.right - vw)} px za prawą krawędzią`);
  }
  // The plates: each whole inside the map, none over another (1436 A: the
  // Obelisk Systemu's was cut at the right edge on a 390 px phone).
  const ground = document.querySelector('.conquest-map');
  const outer = ground?.getBoundingClientRect();
  const map = outer && { left: outer.left + ground.clientLeft, right: outer.left + ground.clientLeft + ground.clientWidth, bottom: outer.top + ground.clientTop + ground.clientHeight };
  const plates = [...document.querySelectorAll('.conquest-plate')].map((plate) => ({ name: plate.textContent, box: plate.getBoundingClientRect(), name_: plate.querySelector('.conquest-plate-name') }));
  for (const [index, one] of plates.entries()) {
    if (map && (one.box.left < map.left - 0.5 || one.box.right > map.right + 0.5 || one.box.bottom > map.bottom + 0.5)) found.push(`tabliczka „${one.name}” wychodzi poza mapę`);
    const name = one.name_?.getBoundingClientRect();
    if (name && (name.left < one.box.left - 0.5 || name.right > one.box.right + 0.5)) found.push(`nazwa „${one.name}” wychodzi z tabliczki`);
    for (const other of plates.slice(index + 1)) {
      const overlap = one.box.left < other.box.right && other.box.left < one.box.right && one.box.top < other.box.bottom && other.box.top < one.box.bottom;
      if (overlap) found.push(`tabliczki „${one.name}” i „${other.name}” nachodzą na siebie`);
    }
  }
  return [...new Set(found)];
}

const launch = () => chromium.launch({ args: ['--disable-gpu', '--disable-dev-shm-usage'] });

// The scene of Podbój in the local database, around `now`: the map's holds,
// bars, echoes and podcięcia of earlier runs cleared; the three guilds
// active; the guild holding the Kopalnia (7 h 21 min) and the Łany
// (13 h 6 min), Wilcza Wataha the Kuźnia (2 h, its shield over), one of its
// echoes broken by the guild; the guild's bar of the Ołtarz's guardian at
// 62 %, a podcięcie of Radogost waiting on it, Wilcza Wataha's at 37 % and
// Krucza Straż's at 80 %; and the character's loot (4032-A): of a Skarbiec
// taken, held 24 hours and struck twice, and of the Kopalnia taken today, both
// chests to open, and an attack's of the Ołtarz and the Puszcza's of 5,4 hours,
// both too little yet. `ownBar`: the guild's bar of the Ołtarz in full, as the
// page gave it.
function sceneSql(now, ownBar) {
  const own = `(SELECT guild_id FROM guild_members WHERE character_id = ${id(NAME)})`;
  const ww = "(SELECT id FROM guilds WHERE tag = 'WW')";
  const ks = "(SELECT id FROM guilds WHERE tag = 'KS')";
  const territory = (kind) => `(SELECT id FROM conquest_territories WHERE kind = '${kind}' AND copy = 1)`;
  const tenure = (kind) => `(SELECT tenure FROM conquest_territories WHERE kind = '${kind}' AND copy = 1)`;
  const hold = (guild, kind, minutes) =>
    `UPDATE conquest_territories SET guild_id = ${guild}, tenure = tenure + 1, since = ${now - minutes * 60000}, ends_at = ${now - minutes * 60000 + 24 * HOUR}, shield_until = ${now - minutes * 60000 + HOUR} WHERE kind = '${kind}' AND copy = 1`;
  const defend = (kind, names) => names.map((name, place) => `INSERT INTO conquest_defenders (territory_id, tenure, character_id, place) VALUES (${territory(kind)}, ${tenure(kind)}, ${id(name)}, ${place})`);
  const bar = (guild, level, members, max, share) =>
    `INSERT INTO conquest_bars (territory_id, tenure, guild_id, level, members, max_hp, hp, created_at) VALUES (${territory('altar')}, ${tenure('altar')}, ${guild}, ${level}, ${members}, ${max}, ${Math.round(max * share)}, ${now - 3 * HOUR})`;
  const [wwFirst, ...wwRest] = RIVALS.WW.members.map(([name]) => name);
  return [
    'DELETE FROM conquest_bars',
    'DELETE FROM conquest_defenders',
    'DELETE FROM conquest_breaks',
    "DELETE FROM guild_undercuts WHERE target LIKE 'conquest:%'",
    'UPDATE conquest_territories SET guild_id = NULL, ends_at = NULL, shield_until = NULL',
    `UPDATE users SET seen_at = ${now} WHERE id IN (SELECT c.user_id FROM characters c JOIN guild_members m ON m.character_id = c.id WHERE m.guild_id IN (${own}, ${ww}, ${ks}))`,
    hold(own, 'mine', 7 * 60 + 21),
    hold(own, 'fields', 13 * 60 + 6),
    hold(ww, 'forge', 2 * 60),
    ...defend('mine', ['Radogost', 'Dobrosława', 'Mścisław']),
    ...defend('fields', ['Wszebora', NAME, 'Sulisław']),
    ...defend('forge', [wwFirst, ...wwRest.slice(0, 2)]),
    `INSERT INTO conquest_breaks (territory_id, tenure, guild_id, defender_id, breaker_id, at) VALUES (${territory('forge')}, ${tenure('forge')}, ${own}, ${id(wwFirst)}, ${id('Radogost')}, ${now - 40 * 60000})`,
    bar(own, ownBar.level, 12, ownBar.maxHp, 0.62),
    bar(ww, 141, 5, Math.round(ownBar.maxHp * 0.45), 0.37),
    bar(ks, 143, 6, Math.round(ownBar.maxHp * 0.52), 0.8),
    `INSERT INTO guild_undercuts (guild_id, target, week, character_id, user_id, uses_left, created_at)
      SELECT ${own}, 'conquest:' || t.id || ':' || t.tenure || ':' || ${own}, '9999-12-31', c.id, c.user_id, 2, ${now - HOUR} FROM conquest_territories t, characters c WHERE t.kind = 'altar' AND t.copy = 1 AND c.name = 'Radogost'`,
    `DELETE FROM conquest_chests WHERE character_id = ${id(NAME)}`,
    ...[
      ['treasury', 'taking', 0, 0, 6, now - 30 * HOUR],
      ['treasury', 'attack', 0, 0, 2, now - 30 * HOUR],
      ['treasury', 'attack', 0, 0, 2, now - 29.9 * HOUR],
      ['treasury', 'hold', 24, 1, 18, now - 6 * HOUR],
      ['mine', 'taking', 0, 0, 6, now - 1],
      ['altar', 'attack', 0, 0, 2, now - HOUR],
      ['forest', 'hold', 5.4, 0, 4.05, now - 3 * HOUR],
    ].map(
      ([kind, source, hours, bonus, loot, at]) =>
        `INSERT INTO conquest_chests (character_id, guild_id, kind, copy, hours, bonus, held_from, held_to, created_at, source, loot, day) VALUES (${id(NAME)}, ${own}, '${kind}', 1, ${hours}, ${bonus}, ${at - hours * HOUR}, ${at}, ${now}, '${source}', ${loot}, ${source === 'taking' ? quote(polishDay(at)) : 'NULL'})`,
    ),
  ].join('; ');
}

// The account, the character and its guild of twelve, the rival guilds and
// the scene; the browser's state with the character's session.
async function setup(browser) {
  const stamp = Date.now().toString(36).slice(-5);
  const login = `makieta${stamp}`;
  // The names and the guild of an earlier run, freed.
  const keys = [NAME, ...MEMBERS].map((name) => `'${name.toLowerCase()}'`).join(', ');
  sql(`UPDATE characters SET name = substr(name, 1, 10) || id, name_key = name_key || '-' || id WHERE name_key IN (${keys})`);
  sql(`UPDATE guilds SET name = 'Dawny gród ' || id, name_key = 'dawny gród ' || id, tag = 'D' || (id % 1000) WHERE tag = '${GUILD.tag}' OR name_key = '${GUILD.name.toLowerCase()}'`);
  const first = await browser.newContext({ locale: 'pl-PL' });
  try {
    const page = await first.newPage();
    await page.goto(BASE);
    const call = (method, url, body) =>
      page.evaluate(
        async ({ method, url, body }) => {
          const response = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
          return { status: response.status, data: await response.json().catch(() => null) };
        },
        { method, url, body },
      );
    const api = async (method, url, body) => (await call(method, url, body)).status;
    await api('POST', '/api/auth/register', { login, email: `${login}@example.com`, password: 'pierwszekroki1', adult: true });
    sql(`UPDATE users SET email_confirmed_at = 1 WHERE login = '${login}'`);
    await api('POST', '/api/auth/login', { identifier: login, password: 'pierwszekroki1' });
    if ((await api('POST', '/api/character', { name: NAME, classId: 'cleric', appearance: 'female' })) >= 400) throw new Error('Nie powstała postać.');
    // The character as a player of its level is (tools/difficulty-sim.mjs,
    // the realistic cleric of level 146): its points (given by hand already,
    // src/server/stat-points.js), skills, evolution and gear, rested to full HP,
    // so its Cios shows real blows on the bar.
    const engine = await import('../src/engine/index.js');
    const { loadData } = await import('./validate-data.mjs');
    const { playerOf } = await import('./difficulty-sim.mjs');
    const realistic = playerOf('realistic', 'cleric', 146, engine.buildContent(loadData()));
    const self = `(SELECT id FROM characters WHERE name = '${NAME}')`;
    sql(
      [
        `UPDATE characters SET level = 146, class_level = ${realistic.character.classLevel}, points = ${quote(JSON.stringify({ anew: { points: realistic.character.points } }))}, skills = ${quote(JSON.stringify(realistic.character.skills))}, evolution = ${realistic.character.evolution ? quote(realistic.character.evolution) : 'NULL'}, hp = 999999, gold = 987654, tutorial = NULL WHERE name = '${NAME}'`,
        ...realistic.equipped.map((item) => `INSERT INTO items (character_id, slot, data, created_at) VALUES (${self}, ${quote(item.slot)}, ${quote(JSON.stringify(item))}, 0)`),
      ].join('; '),
    );
    if ((await api('POST', '/api/guild/found', GUILD)) >= 400) throw new Error('Nie powstała gildia.');
    // Today's rewards of the days in a row and of the Szczodre Gody calendar
    // taken, and the New Year's firework lit (refused on any other day), so that
    // their windows do not open over the screens.
    await api('POST', '/api/streak');
    await api('POST', '/api/winter');
    await api('POST', '/api/newyear', { wish: 'wealth', x: 50, y: 30 });
    // Eleven members of an account of their own, made in the database, so
    // the session stays the character's; and the rival guilds.
    const aside = `czlonkowie${stamp}`;
    sql(
      [
        `INSERT INTO users (login, password_hash, created_at) VALUES ('${aside}', 'x', 1)`,
        ...MEMBERS.map(
          (member, index) =>
            `INSERT INTO characters (user_id, role, name, name_key, class_id, appearance, level, class_level, position, hp, hp_at, created_at)
             SELECT u.id, 'aside', '${member}', '${member.toLowerCase()}', '${CLASSES[index % CLASSES.length]}', '${index % 2 ? 'female' : 'male'}', ${118 + ((index * 7) % 40)}, 80, c.position, c.hp, c.hp_at, 1
             FROM users u, characters c WHERE u.login = '${aside}' AND c.name = '${NAME}'`,
        ),
        `INSERT INTO guild_members (character_id, guild_id, role, joined_at)
          SELECT c.id, m.guild_id, CASE WHEN c.name = '${MEMBERS[0]}' THEN 'deputy' ELSE 'member' END, 2 + c.id FROM characters c, guild_members m
          WHERE c.user_id = (SELECT id FROM users WHERE login = '${aside}') AND m.character_id = (SELECT id FROM characters WHERE name = '${NAME}')`,
        ...rivalsSql(stamp),
      ].join('; '),
    );
    // The map made, the guild active; the bar of the Ołtarz's guardian the
    // guild would have, as the page tells it, and the scene around it.
    const now = Date.now();
    sql(
      [
        `UPDATE users SET seen_at = ${now} WHERE id IN (SELECT user_id FROM characters WHERE name = '${NAME}' OR user_id = (SELECT id FROM users WHERE login = '${aside}'))`,
        // Every territory the System's again, so the Ołtarz's bar reads as new.
        'DELETE FROM conquest_bars',
        'UPDATE conquest_territories SET guild_id = NULL, ends_at = NULL, shield_until = NULL',
      ].join('; '),
    );
    const map = await call('GET', '/api/guild/conquest');
    if (map.status >= 400) throw new Error(`Nie ma mapy Podboju: ${JSON.stringify(map.data)}`);
    const altar = map.data.conquest.territories.find((one) => one.kind === 'altar' && one.copy === 1);
    sql(sceneSql(now, altar.guardian));
    return { storage: await first.storageState(), login };
  } finally {
    await first.close().catch(() => {});
  }
}

const closeSheets = async (view) => {
  for (let tries = 0; tries < 3 && (await view.locator('#sheet[open]').count()) > 0; tries += 1) {
    await view.keyboard.press('Escape');
    await view.waitForTimeout(300);
  }
};

// One size in one language: its screens looked at and, where kept, taken.
// { problems, crashed }: crashed when the browser's page crashed on the way.
async function oneSize(browser, storage, lang, size) {
  const problems = [];
  const keep = lang === 'pl' && SIZES.includes(size);
  const where = `${size.id}${lang === 'en' ? ' en' : ''}`;
  let context;
  let view;
  try {
    context = await browser.newContext({
      viewport: { width: size.width, height: size.height },
      deviceScaleFactor: size.scale,
      isMobile: size.mobile,
      hasTouch: size.mobile,
      locale: lang === 'pl' ? 'pl-PL' : 'en-US',
      timezoneId: 'Europe/Warsaw',
      storageState: storage,
    });
    view = await context.newPage();
  } catch (error) {
    if (!CRASH.test(error.message)) throw error;
    await context?.close().catch(() => {});
    return { problems, crashed: true };
  }
  await view.clock.setFixedTime(NOON);
  const errors = [];
  view.on('pageerror', (error) => errors.push(error.message));
  const look = async (screen, frame = null) => {
    const found = await view.evaluate(audit, frame);
    problems.push(...found.map((one) => `✖ ${where} ${screen}: ${one}`));
  };
  // A sheet open over the screen, whole: the window as tall as the sheet.
  const tallFor = async () => {
    const height = await view.evaluate(() => document.querySelector('#sheet .sheet-body')?.scrollHeight ?? 0);
    await view.setViewportSize({ width: size.width, height: Math.max(size.height, Math.ceil(height / 0.85) + 8) });
    await view.waitForTimeout(400);
  };
  // The whole page: on a phone the window made as tall as the page, so the
  // bar fixed to the screen's bottom stands at the page's end; on a
  // computer the page as it scrolls, the board at the size it has on the
  // screen (it fits the screen's height).
  const whole = async (file) => {
    if (!size.mobile) {
      await view.screenshot({ path: file, fullPage: true });
      return;
    }
    const height = await view.evaluate(() => document.documentElement.scrollHeight);
    if (height > size.height) {
      await view.setViewportSize({ width: size.width, height });
      await view.waitForTimeout(500);
    }
    await view.screenshot({ path: file });
    await view.setViewportSize({ width: size.width, height: size.height });
    await view.waitForTimeout(300);
  };
  const shot = (name) => path.join(OUT, `${name}-${size.id}.png`);
  // Every picture of the page drawn before a shot (a guardian's or an
  // echo's comes when its territory opens).
  const pictures = () => view.waitForFunction(() => [...document.images].every((image) => image.complete), null, { timeout: 10000 }).catch(() => {});
  // A territory opened: in a sheet on a phone, in the panel on a computer.
  const openTerritory = async (kind) => {
    await closeSheets(view);
    const opened = size.mobile ? '#sheet[open] .conquest-territory' : '.conquest-panel .conquest-territory';
    const place = view.locator(`.conquest-place[data-kind="${kind}"]`);
    // A tap where the place is not covered, and once more if the page was
    // still busy with the first; what covers it is a problem of its own.
    const covering = await place.evaluate((element) => {
      // In the middle of the screen, away from the bars fixed over the page.
      element.scrollIntoView({ block: 'center' });
      const box = element.getBoundingClientRect();
      const at = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
      return at && !element.contains(at) ? `${at.tagName.toLowerCase()}.${String(at.className).split(' ')[0]}` : null;
    });
    if (covering) problems.push(`✖ ${where} terytorium ${kind}: miejsce zasłania ${covering}`);
    await place.click({ timeout: 10000 });
    await view
      .locator(opened)
      .waitFor({ timeout: 8000 })
      .catch(async () => {
        await place.click({ timeout: 10000 });
        await view.locator(opened).waitFor({ timeout: 8000 });
      });
    await view.waitForTimeout(400);
    await pictures();
  };
  let step = '';
  try {
    // (a) The board with the guild's part, under the Namiot Wojenny's tabs.
    step = 'a';
    await view.goto(`${BASE}/${PAGE}`);
    await view.locator('.conquest-map .conquest-place').first().waitFor({ timeout: 20000 });
    await view.waitForTimeout(1500);
    await closeSheets(view);
    await pictures();
    await look('plansza');
    if (keep && size.mobile) await whole(shot('a-board'));
    else if (keep) {
      await view.screenshot({ path: shot('a-board') });
      await whole(shot('a-board-whole'));
    }
    // (b–d) A territory.
    for (const [letter, kind, what] of TERRITORIES) {
      step = letter;
      await openTerritory(kind);
      if (size.mobile) {
        // Only a sheet kept is taken whole; the checks need no taller window.
        if (keep) await tallFor();
        await look(`terytorium ${kind}`, '#sheet');
        if (keep) await view.screenshot({ path: shot(`${letter}-${kind}-${what}`) });
        await view.setViewportSize({ width: size.width, height: size.height });
        await closeSheets(view);
      } else {
        await look(`terytorium ${kind}`);
        if (keep) {
          // At the page's top, as the panel opens there.
          await view.evaluate(() => window.scrollTo(0, 0));
          await view.waitForTimeout(300);
          await view.screenshot({ path: shot(`${letter}-${kind}-${what}`) });
          await whole(shot(`${letter}-${kind}-${what}-whole`));
        }
      }
    }
    // (e) A Cios on the Ołtarz's guardian, its fight played back in a sheet;
    // only where the shots are kept (a character has three attacks a day).
    if (keep) {
      step = 'e';
      await openTerritory('altar');
      const strike = view.locator(`${size.mobile ? '#sheet[open]' : '.conquest-panel'} .guild-strike-option .button--system`).first();
      await strike.evaluate((element) => element.scrollIntoView({ block: 'center' }));
      await strike.click({ timeout: 10000 });
      await view.locator('#sheet[open] .arena').waitFor({ timeout: 15000 });
      await view.waitForTimeout(2500);
      await pictures();
      await look('walka ze strażnikiem', '#sheet');
      if (size.mobile) await tallFor();
      await view.screenshot({ path: shot('e-altar-fight') });
      await view.setViewportSize({ width: size.width, height: size.height });
      await closeSheets(view);
    }
  } catch (error) {
    if (CRASH.test(error.message)) {
      await context.close().catch(() => {});
      return { problems, crashed: true };
    }
    problems.push(`✖ ${where} krok ${step}: ${error.message.split('\n')[0]}`);
  }
  problems.push(...errors.map((error) => `✖ ${where}: błąd strony: ${error}`));
  await context.close();
  return { problems, crashed: false };
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  let browser = await launch();
  const fresh = async () => {
    if (!browser.isConnected()) browser = await launch();
  };
  let made = null;
  for (let attempt = 1; !made; attempt += 1) {
    try {
      made = await setup(browser);
    } catch (error) {
      if (attempt >= 3 || !CRASH.test(error.message)) throw error;
      console.log(`… przygotowanie: strona przeglądarki padła, próba ${attempt + 1}`);
      await browser.close().catch(() => {});
      await new Promise((resolve) => setTimeout(resolve, 10000));
      await fresh();
    }
  }
  let problems = 0;
  const { storage, login } = made;
  for (const lang of LANGS) {
    // The account's language, which the page shows (the browser's only
    // picks it for a new account).
    sql(`UPDATE users SET language = '${lang}' WHERE login = '${login}'`);
    for (const size of [...SIZES, ...CHECKED]) {
      for (let attempt = 1; attempt <= 3; attempt += 1) {
        await fresh();
        const result = await oneSize(browser, storage, lang, size);
        if (result.crashed && attempt < 3) {
          console.log(`… ${size.id} ${lang}: strona przeglądarki padła, próba ${attempt + 1}`);
          // A browser of its own for the next try, after a pause for the
          // memory to come back.
          await browser.close().catch(() => {});
          await new Promise((resolve) => setTimeout(resolve, 10000));
          continue;
        }
        if (result.crashed) result.problems.push(`✖ ${size.id} ${lang}: strona przeglądarki padła trzy razy`);
        for (const line of result.problems) console.log(line);
        problems += result.problems.length;
        break;
      }
    }
  }
  await browser.close();
  console.log(problems ? `Problemów: ${problems}.` : 'Bez problemów.');
  process.exitCode = problems ? 1 : 0;
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
