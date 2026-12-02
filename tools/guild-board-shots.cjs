// Screenshots of the Gildia as a board for the author's review page (1348 A,
// 1349 A, 1376–1414, 1385 A, 1388; GUILD_BOARD, on in npm run dev): the board with
// the Sława tygodnia (a), the Laboratorium (b), the Oblężenie Grodu in the
// Namiot Wojenny from the attacking side (c), its order sheet (d) and from
// the defending side (e) with its order sheet (h), each with the last
// turn's clashes on the sections (1388 A), the duel for the Sala Narad (i),
// with the sheet of the guild's champions (j; 1388 C) and a machine's
// donation sheet (k; 1379 A), the Tablica with the Próby
// of before (f) and the Skrzynia Sławy's sheet (g), each on a phone (390 × 844 at twice the
// pixels) and on computers (1366 × 768 and 1920 × 1080), the whole page
// where it is long. A sheet is taken with the window as tall as the sheet,
// so that it shows whole. By day in Poland, whenever it runs: the board
// takes the light of the hour (guild-board.js), so the page's clock stands
// at noon. On each screen it also looks, at the three sizes and at 320 and
// 430 px, for a page wider than the screen and text out of its frame (as
// tools/layout-check.cjs does), and lists them.
//
// A character of level 146 with a guild of twelve: the character leads it,
// eleven others of an account of their own are its members, with names of
// the old Slavic kind, no player's. Their names and the guild's are freed
// first where an earlier run left them. The sieges are real (tools/siege-scene.cjs): the guild attacks
// Wilcza Wataha [WW] on its fifth turn and Krucza Straż [KS] attacks the
// guild's fort on its eleventh, laid anew for each size around the moment,
// whatever the day, their last turns ended resolved by the server at the
// page's first look (their clashes fought as at the Arena); for the Sala
// Narad (i) the attack is laid anew on its fourteenth turn, the walls and
// the courtyard taken, its turn before resolved with the champions the
// server drew, and the character puts up five for this one.
// first where an earlier run left them. The parts of the board that are
// built (a, b, f, g) show the guild's real data, made in the database as
// the game makes it (seedBoard): the Laboratorium's technologies at the
// levels of the mock-up 1387.2, this week's Sława from its sources and last
// week's as written on Monday, with the character's Skrzynia Sławy waiting.
// On a computer the siege's field stays in sight beside the cards while the
// page scrolls (position: sticky), which a picture of the whole page cannot
// show: the siege (c, e, i) is taken there at the screen's size, at the top of
// the page, scrolled to the players' fights in its middle, the clashes
// (<letter>-<what>-clashes-<size>, c and e) or the champions and their
// duels (i-siege-hall-champions-<size>), and scrolled to its end
// (<letter>-<what>-scrolled-<size>). On a phone the Sala Narad (i) is
// taken with its "Jak to działa?" open, so the rules of both fights show.
// The clashes are folded by default (1402), so c and e show them folded,
// and again with the fold and its first section open
// (<letter>-<what>-open-<size>): on a phone the whole page, on a computer
// at the screen's size scrolled to them. The siege's blocks fold too, open
// by default (1410): c is taken once more with all of them folded by
// "Zwiń wszystko" (c-siege-attack-collapsed-<size>), the whole page; the
// folds the page keeps on this device are forgotten after each siege's
// variants, so the next screens open as by default.
// Against a dev server (npm run dev) from the repo folder whose local D1 it
// uses, as tools/first-steps.cjs:
//   NODE_PATH=$(npm root -g) node tools/guild-board-shots.cjs [base URL] [folder] [--only a,c,d,e,i,j]
// --only: the letters of the screenshots to take anew; the others are only
// looked at. Exit code 1 when a screen has a problem or a step fails.

const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');
const { rivalsSql, siegeSql } = require('./siege-scene.cjs');

const args = process.argv.slice(2);
const onlyAt = args.indexOf('--only');
const ONLY = onlyAt >= 0 ? new Set(args.splice(onlyAt, 2)[1].split(',')) : null;
const BASE = args[0] ?? 'http://localhost:8787';
const OUT = args[1] ?? path.join(process.cwd(), 'guild-board-shots');
const sql = (command) => execFileSync('npx', ['wrangler', 'd1', 'execute', 'DB', '--local', '--command', command], { stdio: ['ignore', 'ignore', 'pipe'] });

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
// Noon in Poland today.
const NOON = new Date(`${new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Warsaw' }).format(new Date())}T11:00:00Z`);

// What is out of place on the screen, or in the sheet `frame` (as in
// tools/layout-check.cjs, audit): a page or a sheet wider than the
// screen, text wider than its box, elements past the right edge.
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
  return [...new Set(found)];
}

// The guild's real data for the built parts of the board, through the
// game's own tables: each technology of the Laboratorium (its row of
// guild_seat, by id) at the level of the mock-up 1387.2 with a share of its
// next level collected, the Tropienie marked as preferred; this week's
// Sława from its sources (twenty helps of each member, each member's most
// in a week, and the guild's banners over thirteen lands: 630, between the
// III and the IV tier); and last week's Sława as written on Monday (1200,
// the IV tier) with a help of the character that week, so its Skrzynia
// Sławy of that week waits to be opened. The weeks and the costs come from
// the game's own rules.
async function seedBoard() {
  const engine = await import(pathToFileURL(path.join(process.cwd(), 'src/engine/index.js')).href);
  const { content } = await import(pathToFileURL(path.join(process.cwd(), 'test/helpers/content.js')).href);
  const now = Date.now();
  const week = engine.questPeriod('weekly', now, content);
  const last = engine.questPeriod('weekly', week.startsAt - 1, content);
  const guild = `(SELECT m.guild_id FROM guild_members m JOIN characters c ON c.id = m.character_id WHERE c.name = '${NAME}')`;
  const levels = {
    'guild-banner': [14, 0.62, 0.48],
    'guild-treasury': [12, 0.3, 0.55],
    'guild-forge': [10, 0.84, 0.9],
    'scouts-house': [12, 0.45, 0.2],
    mechanics: [6, 0.7, 0.35],
    economy: [3, 0.15, 0.6],
    training: [0, 0.25, 0.1],
  };
  const technologies = Object.entries(levels).map(([id, [level, gold, resource]]) => {
    const reached = engine.laboratoryCostTo(level, content);
    const next = engine.laboratoryLevelCost(level + 1, content);
    return `INSERT INTO guild_seat (guild_id, building_id, gold, resource, preferred) SELECT ${guild}, '${id}', ${reached.gold + Math.round(next.gold * gold)}, ${reached.resource + Math.round(next.resource * resource)}, ${id === 'scouts-house' ? 1 : 0}`;
  });
  const lands = content.regions.slice(0, 13).map((region) => `INSERT OR IGNORE INTO guild_land_banners (week, land_id, guild_id, minutes, created_at) SELECT '${week.key}', '${region.id}', ${guild}, 600, ${week.startsAt}`);
  sql(
    [
      ...technologies,
      `WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 20)
       INSERT INTO guild_helps (guild_id, week, helper_id, owner_id, target, cut, created_at)
       SELECT m.guild_id, '${week.key}', m.character_id, m.character_id, 'work', 60000, ${week.startsAt + 3600000} FROM guild_members m, n WHERE m.guild_id = ${guild}`,
      ...lands,
      `INSERT OR REPLACE INTO guild_fame (guild_id, week, points) SELECT ${guild}, '${last.key}', 1200`,
      `INSERT INTO guild_helps (guild_id, week, helper_id, owner_id, target, cut, created_at) SELECT ${guild}, '${last.key}', c.id, c.id, 'work', 60000, ${last.startsAt + 3600000} FROM characters c WHERE c.name = '${NAME}'`,
      `UPDATE characters SET created_at = ${last.startsAt} WHERE name = '${NAME}'`,
    ].join('; '),
  );
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  const stamp = Date.now().toString(36).slice(-5);
  const login = `makieta${stamp}`;
  // The names and the guild of an earlier run, freed.
  const keys = [NAME, ...MEMBERS].map((name) => `'${name.toLowerCase()}'`).join(', ');
  sql(`UPDATE characters SET name = substr(name, 1, 10) || id, name_key = name_key || '-' || id WHERE name_key IN (${keys})`);
  sql(`UPDATE guilds SET name = 'Dawny gród ' || id, name_key = 'dawny gród ' || id, tag = 'D' || (id % 1000) WHERE tag = '${GUILD.tag}' OR name_key = '${GUILD.name.toLowerCase()}'`);

  const first = await browser.newContext({ locale: 'pl-PL' });
  const page = await first.newPage();
  await page.goto(BASE);
  const api = (method, url, body) =>
    page.evaluate(async ({ method, url, body }) => (await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) })).status, { method, url, body });
  await api('POST', '/api/auth/register', { login, email: `${login}@example.com`, password: 'pierwszekroki1', adult: true });
  sql(`UPDATE users SET email_confirmed_at = 1 WHERE login = '${login}'`);
  await api('POST', '/api/auth/login', { identifier: login, password: 'pierwszekroki1' });
  if ((await api('POST', '/api/character', { name: NAME, classId: 'cleric', appearance: 'female' })) >= 400) throw new Error('Nie powstała postać.');
  sql(`UPDATE characters SET level = 146, class_level = 99, gold = 987654, tutorial = NULL, resources = '${JSON.stringify({ wood: 123456, stone: 98765, 'iron-ore': 54321 })}' WHERE name = '${NAME}'`);
  if ((await api('POST', '/api/guild/found', GUILD)) >= 400) throw new Error('Nie powstała gildia.');
  // Today's rewards of the days in a row and of the Szczodre Gody calendar
  // taken, so that their windows do not open over the screens.
  await api('POST', '/api/streak');
  await api('POST', '/api/winter');
  // Eleven members of an account of their own, one a deputy, made in the
  // database, so the session stays the character's.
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
    ].join('; '),
  );
  // The rival guilds of the sieges, with their members.
  sql(rivalsSql(stamp).join('; '));
  // The guild's sieges laid anew around the moment: the attack on the walls
  // and the defence on the courtyard, or with `attackAt` 'hall' the attack at
  // the Sala Narad.
  const scene = (options = {}) => sql(siegeSql({ leader: NAME, members: MEMBERS, stamp, now: Date.now(), ...options }).join('; '));
  // The siege as the page reads it.
  const siegeView = () => page.evaluate(async () => (await fetch('/api/guild/siege')).json());
  await seedBoard();
  const storage = await first.storageState();

  let problems = 0;
  const look = async (view, size, screen, frame = null) => {
    const found = await view.evaluate(audit, frame);
    for (const one of found) console.log(`✖ ${size.id} ${screen}: ${one}`);
    problems += found.length;
  };
  // A sheet open over the screen, whole: the window as tall as the sheet.
  const tallFor = async (view, size) => {
    const height = await view.evaluate(() => document.querySelector('#sheet .sheet-body')?.scrollHeight ?? 0);
    const room = size.mobile ? 0.85 : 0.88;
    await view.setViewportSize({ width: size.width, height: Math.max(size.height, Math.ceil(height / room) + 8) });
    await view.waitForTimeout(400);
  };
  // The last turn's clashes opened (1402): their fold, then its first
  // section; tapped as a script would, as a summary may stand under the
  // bar fixed over a phone's page.
  const openClashesOn = async (view) => {
    await view.locator('.siege-clashes > summary').evaluate((summary) => summary.click());
    await view.locator('.siege-clashes > .siege-clash > summary').first().evaluate((summary) => summary.click());
    await view.waitForTimeout(400);
  };
  // Every block of the siege folded with "Zwiń wszystko" (1410).
  const foldAllOn = async (view) => {
    if ((await view.locator('details[data-fold][open]').count()) > 0) await view.locator('.siege-fold-all').evaluate((button) => button.click());
    await view.waitForTimeout(400);
  };
  // The folds the page keeps on this device forgotten, and `side` drawn
  // anew as by default (through the other side and back).
  const freshFoldsOn = async (view, side) => {
    await view.evaluate(() => {
      for (const key of Object.keys(localStorage)) if (key.startsWith('insight-fold-siege-')) localStorage.removeItem(key);
    });
    for (const one of [side === 'attack' ? 'defend' : 'attack', side]) {
      await view.locator(`.siege-sides [data-side="${one}"]`).evaluate((button) => button.click());
      await view.waitForTimeout(300);
    }
  };
  const closeSheets = async (view) => {
    for (let tries = 0; tries < 3 && (await view.locator('#sheet[open]').count()) > 0; tries += 1) {
      await view.keyboard.press('Escape');
      await view.waitForTimeout(300);
    }
  };

  for (const size of [...SIZES, ...CHECKED]) {
    const keep = SIZES.includes(size);
    const context = await browser.newContext({ viewport: { width: size.width, height: size.height }, deviceScaleFactor: size.scale, isMobile: size.mobile, hasTouch: size.mobile, locale: 'pl-PL', timezoneId: 'Europe/Warsaw', storageState: storage });
    const view = await context.newPage();
    await view.clock.setFixedTime(NOON);
    const errors = [];
    view.on('pageerror', (error) => errors.push(error.message));
    // A long page whole: the window made as tall as the page, so that the
    // bars fixed to the screen's bottom stand at the page's end and the
    // computer's side columns reach down to it, as a long screen would
    // show them. The board on a computer fits the screen's height, so it
    // is taken at the screen's size (`fits`).
    // A part of the page scrolled to, its top just under the bar fixed over
    // the page.
    const scrollTo = async (selector) => {
      await view.evaluate((part) => {
        const top = document.querySelector(part).getBoundingClientRect().top;
        const bar = document.querySelector('.topbar')?.getBoundingClientRect().bottom ?? 0;
        window.scrollTo(0, window.scrollY + top - bar - 16);
      }, selector);
      await view.waitForTimeout(600);
    };
    // `middle`: [what, selector], the part the computer's middle shot
    // scrolls to. `at`: the part a computer's shot is taken at, at the
    // screen's size (a phone's is the whole page).
    const shot = async (name, { full = true, fits = false, sticky = false, middle = null, at = null } = {}) => {
      if (!keep || (ONLY && !ONLY.has(name[0]))) return;
      const file = path.join(OUT, `${name}-${size.id}.png`);
      if (at && !size.mobile) {
        await scrollTo(at);
        await view.screenshot({ path: file });
        await view.evaluate(() => window.scrollTo(0, 0));
        await view.waitForTimeout(300);
        return;
      }
      if (sticky && !size.mobile) {
        await view.evaluate(() => window.scrollTo(0, 0));
        await view.waitForTimeout(400);
        await view.screenshot({ path: file });
        if (middle) {
          const [what, selector] = middle;
          await scrollTo(selector);
          await view.screenshot({ path: path.join(OUT, `${name}-${what}-${size.id}.png`) });
        }
        await view.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
        await view.waitForTimeout(600);
        await view.screenshot({ path: path.join(OUT, `${name}-scrolled-${size.id}.png`) });
        await view.evaluate(() => window.scrollTo(0, 0));
        await view.waitForTimeout(300);
        return;
      }
      if (!full || fits) {
        await view.screenshot({ path: file, fullPage: full });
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
    const open = async (hash, ready) => {
      await view.goto(`${BASE}/${hash}`);
      await view.locator(ready).first().waitFor({ timeout: 15000 });
      await view.waitForTimeout(1200);
      await closeSheets(view);
    };
    let step = '';
    try {
      // (a) The board with the Sława tygodnia.
      step = 'a';
      await open('#/gildia', '.fame-strip:not([disabled])');
      await look(view, size, 'plansza');
      await shot('a-board', { fits: !size.mobile });
      // (g) The Skrzynia Sławy's sheet from the strip.
      step = 'g';
      await closeSheets(view);
      await view.locator('.fame-strip').click();
      await view.locator('#sheet[open] .fame-tiers').waitFor({ timeout: 5000 });
      await tallFor(view, size);
      await look(view, size, 'Skrzynia Sławy', '#sheet');
      await shot('g-fame-chest', { full: false });
      await view.setViewportSize({ width: size.width, height: size.height });
      await closeSheets(view);
      // (b) The Laboratorium, the preferred Tropienie open.
      step = 'b';
      await open('#/gildia/seat', '.guild-seat-building');
      await look(view, size, 'Laboratorium');
      await shot('b-laboratory');
      // (c) The siege, attacking.
      step = 'c';
      scene();
      await open('#/gildia/siege', '.siege-field');
      const attack = view.locator('.siege-sides [data-side="attack"]');
      if ((await attack.getAttribute('aria-pressed')) !== 'true') {
        await closeSheets(view);
        await attack.click();
        await view.waitForTimeout(500);
      }
      await look(view, size, 'oblężenie: atak');
      await shot('c-siege-attack', { sticky: true, middle: ['clashes', '.siege-clashes'] });
      await openClashesOn(view);
      await look(view, size, 'oblężenie: atak, starcia otwarte');
      await shot('c-siege-attack-open', { at: '.siege-clashes' });
      await foldAllOn(view);
      await look(view, size, 'oblężenie: atak, wszystko zwinięte');
      await shot('c-siege-attack-collapsed');
      await freshFoldsOn(view, 'attack');
      // (d) Its order sheet, on the character's order (Brama, Szturm).
      step = 'd';
      await closeSheets(view);
      await view.locator('.siege-change').click();
      await view.locator('#sheet[open] .siege-sheet-summary .siege-sheet-order').waitFor({ timeout: 5000 });
      await tallFor(view, size);
      await look(view, size, 'rozkaz', '#sheet');
      await shot('d-order-sheet', { full: false });
      await view.setViewportSize({ width: size.width, height: size.height });
      await closeSheets(view);
      // (e) The siege, defending.
      step = 'e';
      await closeSheets(view);
      await view.locator('.siege-sides [data-side="defend"]').click();
      await view.waitForTimeout(600);
      await look(view, size, 'oblężenie: obrona');
      await shot('e-siege-defend', { sticky: true, middle: ['clashes', '.siege-clashes'] });
      await openClashesOn(view);
      await look(view, size, 'oblężenie: obrona, starcia otwarte');
      await shot('e-siege-defend-open', { at: '.siege-clashes' });
      await freshFoldsOn(view, 'defend');
      // (h) The defender's order sheet, with the defence's ways (Tarcze,
      // Naprawa, Smoła; 1387.4), on the first section open.
      step = 'h';
      await closeSheets(view);
      await view.locator('.siege-give').click();
      await view.locator('#sheet[open]').waitFor({ timeout: 5000 });
      await view.waitForTimeout(400);
      await tallFor(view, size);
      await look(view, size, 'rozkaz obrony', '#sheet');
      await shot('h-order-sheet-defend', { full: false });
      await view.setViewportSize({ width: size.width, height: size.height });
      await closeSheets(view);
      // (k) A machine's donation sheet (1379 A), from the Katapulta's
      // "Wpłać".
      step = 'k';
      await open('#/gildia/siege', '.siege-field');
      await view.locator('.siege-sides [data-side="attack"]').evaluate((button) => button.click());
      await view.waitForTimeout(400);
      await view.locator('.siege-machine-donate').first().evaluate((button) => button.click());
      await view.locator('#sheet[open] .siege-donate-sheet').waitFor({ timeout: 5000 });
      await view.waitForTimeout(400);
      await tallFor(view, size);
      await look(view, size, 'wpłata na machinę', '#sheet');
      await shot('k-donate-sheet', { full: false });
      await view.setViewportSize({ width: size.width, height: size.height });
      await closeSheets(view);
      // (i) The attack at the Sala Narad (1388 C), the walls and the
      // courtyard taken, its duel in place of the order: its turn before
      // resolved at the first look, with the champions the server drew, and
      // five put up by the character for this one.
      step = 'i';
      scene({ attackAt: 'hall' });
      await siegeView();
      const hallMembers = (await siegeView()).sides.attack.hall.members;
      const putUp = [...hallMembers].sort((a, b) => b.level - a.level).slice(0, 5).map((one) => one.id);
      await page.evaluate(async (champions) => {
        await fetch('/api/guild/siege/champions', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ side: 'attack', champions }) });
      }, putUp);
      // Another address than the page's (the attack asked for), so that it
      // loads anew.
      await open('?siege=attack#/gildia/siege', '.siege-field');
      const hallSide = view.locator('.siege-sides [data-side="attack"]');
      if ((await hallSide.getAttribute('aria-pressed')) !== 'true') {
        await hallSide.click();
        await view.waitForTimeout(500);
      }
      await view.locator('.siege-hall').waitFor({ timeout: 5000 });
      if (size.mobile) {
        await view.locator('.siege-foot .how-toggle').evaluate((summary) => summary.click());
        await view.waitForTimeout(300);
      }
      await look(view, size, 'oblężenie: Sala Narad');
      await shot('i-siege-hall', { sticky: true, middle: ['champions', '.siege-hall .guild-subtitle'] });
      // (j) The sheet of the guild's champions, from "Ustaw czempionów".
      step = 'j';
      await closeSheets(view);
      await view.locator('.siege-champions-set').click();
      await view.locator('#sheet[open] .siege-champions-sheet .siege-slot').first().waitFor({ timeout: 5000 });
      await view.waitForTimeout(400);
      await tallFor(view, size);
      await look(view, size, 'czempioni', '#sheet');
      await shot('j-champions-sheet', { full: false });
      await view.setViewportSize({ width: size.width, height: size.height });
      await closeSheets(view);
      // (f) The Tablica, on its Próby.
      step = 'f';
      await open('#/gildia/trials', '.guild-place-tabs');
      await view.waitForTimeout(800);
      await look(view, size, 'Tablica');
      await shot('f-notice-board');
    } catch (error) {
      problems += 1;
      console.log(`✖ ${size.id} (${step}): ${error.message.split('\n').slice(0, 12).join(' | ')}`);
      if (keep) await view.screenshot({ path: path.join(OUT, `error-${size.id}.png`) }).catch(() => {});
    }
    if (errors.length > 0) {
      problems += errors.length;
      console.log(`✖ ${size.id}: błędy strony: ${errors.join(' | ')}`);
    }
    await context.close();
  }
  await browser.close();
  console.log(problems === 0 ? `✔ Zrzuty w ${OUT}, bez problemów.` : `✖ Problemów: ${problems}. Zrzuty w ${OUT}.`);
  process.exit(problems === 0 ? 0 : 1);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
