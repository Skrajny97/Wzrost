// Screenshots of the Brama Wypraw's week of bosses (GUILD_GATE;
// src/client/guild-gate.js) for the author's review page: the middle of the
// week with an overdue boss (a), a boss just beaten with its chest (b), the
// Nemezis standing (c), the sheet of "Walcz" (d) and the Nemezis's chest
// opened (e), each on a phone (390 × 844 at twice the pixels) and on
// computers (1366 × 768 and 1920 × 1080), the screen as it is, without
// scrolling. On each it also looks, at those sizes and at 320, 360 and
// 430 px, for a page that scrolls (not at 320 px), text out of its box and
// a button under the round chat button or the edge tabs, and lists them,
// also with each sheet open and in English, and makes one attack with the
// page's buttons.
//
// A character of level 146 with a guild of twelve, made in the local
// database, with old Slavic names, no player's; the bosses, their bars,
// chests and prizes are the server's own, only the damage of the days gone
// by is laid in by SQL. The week is one of the server's clock (TEST_CLOCK,
// the X-Test-Now header) and of the page's, so it looks the same whenever it
// runs.
//
// Against a dev server started with --var GUILD_GATE:on --var TEST_CLOCK:on,
// from the repo folder:
//   NODE_PATH=$(npm root -g) node tools/guild-gate-shots.cjs [base URL] [folder] [--persist-to <the server's state folder>] [--sheets <folder for the sheets' screenshots>]
// Exit code 1 when a screen has a problem.

const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const args = process.argv.slice(2);
const persistAt = args.indexOf('--persist-to');
const PERSIST = persistAt >= 0 ? args.splice(persistAt, 2) : [];
const onlyAt = args.indexOf('--only');
const ONLY = onlyAt >= 0 ? new Set(args.splice(onlyAt, 2)[1].split(',')) : null;
const sheetsAt = args.indexOf('--sheets');
const SHEETS = sheetsAt >= 0 ? args.splice(sheetsAt, 2)[1] : null;
const BASE = args[0] ?? 'http://localhost:8787';
const OUT = args[1] ?? path.join(process.cwd(), 'guild-gate-shots');
const sql = (command) => JSON.parse(execFileSync('npx', ['wrangler', 'd1', 'execute', 'DB', '--local', '--json', ...PERSIST, '--command', command], { stdio: ['ignore', 'pipe', 'pipe'] }).toString())[0]?.results ?? [];

const SIZES = [
  { id: '390', width: 390, height: 844, scale: 2, mobile: true, keep: true },
  { id: '1366', width: 1366, height: 768, scale: 1, mobile: false, keep: true },
  { id: '1920', width: 1920, height: 1080, scale: 1, mobile: false, keep: true },
  { id: '320', width: 320, height: 568, scale: 1, mobile: true, scrolls: true },
  { id: '360', width: 360, height: 800, scale: 1, mobile: true },
  { id: '390-short', width: 390, height: 740, scale: 1, mobile: true },
  { id: '430', width: 430, height: 932, scale: 1, mobile: true },
];
const NAME = 'Wojmira';
const MEMBERS = ['Radogost', 'Dobrosława', 'Mścisław', 'Wszebora', 'Sulisław', 'Ziemowit', 'Jarogniew', 'Świętosław', 'Dobrawa', 'Gniewomir', 'Bogna'];
const GUILD = { name: 'Strażnicy Grodu', tag: 'SG' };
const CLASSES = ['warrior', 'archer', 'mage', 'cleric', 'shadow'];
const DAY = 86400000;
// Monday 28 December 2026, midnight in Poland, and that week's hours.
const MONDAY = Date.UTC(2026, 11, 27, 23);
const at = (day, hour, minute = 0) => MONDAY + day * DAY + hour * 3600000 + minute * 60000;
const dayKey = (day) => new Date(MONDAY + day * DAY + 12 * 3600000).toISOString().slice(0, 10);

// What is out of place (as in tools/layout-check.cjs).
function audit(scrolls) {
  const found = [];
  const page = document.documentElement;
  const vw = page.clientWidth;
  if (page.scrollWidth - vw > 1) found.push(`strona szersza od ekranu o ${page.scrollWidth - vw} px`);
  const under = page.scrollHeight - window.innerHeight;
  if (under > 1 && !scrolls) found.push(`strona przewija się o ${under} px`);
  for (const el of document.querySelectorAll('.guild-gate *, #sheet[open] *')) {
    const style = getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden' || el.closest('svg')) continue;
    const box = el.getBoundingClientRect();
    if (box.width === 0 || box.height === 0) continue;
    const text = [...el.childNodes].filter((node) => node.nodeType === 3).map((node) => node.textContent).join('').trim();
    const name = `${el.tagName.toLowerCase()}.${String(el.className).split(/\s+/)[0]}`;
    if (text && box.right > vw + 1) found.push(`${name}: „${text.slice(0, 40)}” wychodzi za ekran`);
    if (text && style.display !== 'inline' && el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 1) found.push(`${name}: „${text.slice(0, 40)}” wychodzi z ramki (${el.scrollWidth} w ${el.clientWidth} px)`);
    // A short word broken out of its button.
    const holder = text && el.closest('button');
    if (holder && el !== holder && !el.matches('.slot-level')) {
      const outer = holder.getBoundingClientRect();
      if (box.left < outer.left - 1 || box.right > outer.right + 1) found.push(`${name}: „${text.slice(0, 40)}” szerszy od przycisku`);
    }
  }
  // The round chat button and the tabs at the screen's edges, over the page.
  const over = [...document.querySelectorAll('.chat-bubble, .edge-tabs > *')].map((one) => one.getBoundingClientRect()).filter((box) => box.width > 0);
  for (const bubble of scrolls ? [] : over) {
    for (const button of document.querySelectorAll('.guild-gate button')) {
      const box = button.getBoundingClientRect();
      if (box.right > bubble.left && box.left < bubble.right && box.bottom > bubble.top && box.top < bubble.bottom) found.push(`przycisk „${button.textContent.trim().slice(0, 20)}” pod dymkiem czatu albo zakładką brzegu`);
    }
  }
  return found;
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  let problems = 0;
  try {
    const stamp = Date.now().toString(36).slice(-5);
    const login = `makieta${stamp}`;
    const keys = [NAME, ...MEMBERS].map((name) => `'${name.toLowerCase()}'`).join(', ');
    sql(`UPDATE characters SET name = substr(name, 1, 10) || id, name_key = name_key || '-' || id WHERE name_key IN (${keys})`);
    sql(`UPDATE guilds SET name = 'Dawny gród ' || id, name_key = 'dawny gród ' || id, tag = 'D' || (id % 1000) WHERE tag = '${GUILD.tag}'`);
    const first = await browser.newContext({ locale: 'pl-PL' });
    const page = await first.newPage();
    await page.goto(BASE);
    let now = at(0, 9);
    const api = async (method, url, body) => {
      const answer = await page.evaluate(
        async ({ method, url, body, now }) => {
          const got = await fetch(url, { method, headers: { 'Content-Type': 'application/json', 'X-Test-Now': String(now) }, body: body === undefined ? undefined : JSON.stringify(body) });
          return { status: got.status, data: await got.json() };
        },
        { method, url, body, now },
      );
      return answer;
    };
    const must = async (...call) => {
      const { status, data } = await api(...call);
      if (status >= 400) throw new Error(`${call[0]} ${call[1]}: ${status} ${JSON.stringify(data).slice(0, 200)}`);
      return data;
    };
    await api('POST', '/api/auth/register', { login, email: `${login}@makieta.test`, password: 'pierwszekroki1', adult: true });
    sql(`UPDATE users SET email_confirmed_at = 1 WHERE login = '${login}'`);
    await api('POST', '/api/auth/login', { identifier: login, password: 'pierwszekroki1' });
    await must('POST', '/api/character', { name: NAME, classId: 'mage', appearance: 'female' });
    sql(`UPDATE characters SET level = 146, class_level = 99, gold = 987654, tutorial = NULL, created_at = ${MONDAY - 40 * DAY} WHERE name = '${NAME}'`);
    await must('POST', '/api/guild/found', GUILD);
    await api('POST', '/api/streak');
    await api('POST', '/api/winter');
    const aside = `czlonkowie${stamp}`;
    sql(
      [
        `INSERT INTO users (login, password_hash, created_at) VALUES ('${aside}', 'x', 1)`,
        ...MEMBERS.map(
          (member, index) =>
            `INSERT INTO characters (user_id, role, name, name_key, class_id, appearance, level, class_level, position, hp, hp_at, created_at, seen_at)
             SELECT u.id, 'aside', '${member}', '${member.toLowerCase()}', '${CLASSES[index % 5]}', '${index % 2 ? 'female' : 'male'}', ${118 + ((index * 7) % 40)}, 80, c.position, c.hp, c.hp_at, 1, ${at(9, 0)}
             FROM users u, characters c WHERE u.login = '${aside}' AND c.name = '${NAME}'`,
        ),
        `INSERT INTO guild_members (character_id, guild_id, role, joined_at)
          SELECT c.id, m.guild_id, 'member', 2 + c.id FROM characters c, guild_members m
          WHERE c.user_id = (SELECT id FROM users WHERE login = '${aside}') AND m.character_id = (SELECT id FROM characters WHERE name = '${NAME}')`,
        `UPDATE guild_members SET joined_at = 1 WHERE character_id = (SELECT id FROM characters WHERE name = '${NAME}')`,
      ].join('; '),
    );
    const guild = `(SELECT m.guild_id FROM guild_members m JOIN characters c ON c.id = m.character_id WHERE c.name = '${NAME}')`;
    // The hits of a boss's day: `part` of its bar taken by the members
    // `who` (from 1) in turn, and by the character `own` times.
    const beaten = (stage, day, who, part, { own = 0, by = who[0], hour = 19 } = {}) => {
      const boss = `(SELECT g.id FROM guild_expedition_guardians g JOIN guild_expeditions e ON e.id = g.expedition_id WHERE e.guild_id = ${guild} AND g.stage = ${10 + stage})`;
      const hits = [...who.map((index) => MEMBERS[index]), ...Array.from({ length: own }, () => NAME)];
      const share = part / hits.length;
      sql(
        [
          ...hits.map(
            (name, index) =>
              `INSERT INTO guild_expedition_hits (guardian_id, character_id, day, damage, created_at)
               SELECT g.id, c.id, '${dayKey(day)}', CAST(g.max_hp * ${(share * (0.7 + ((index * 37) % 60) / 100)).toFixed(4)} AS INTEGER), ${at(day, 10, index)} FROM guild_expedition_guardians g, characters c WHERE g.id = ${boss} AND c.name = '${name}'`,
          ),
          part >= 1
            ? `UPDATE guild_expedition_guardians SET hp = 0, fallen_at = ${at(day, hour, 24)}, fallen_by = (SELECT id FROM characters WHERE name = '${by === null ? NAME : MEMBERS[by]}') WHERE id = ${boss}`
            : `UPDATE guild_expedition_guardians SET hp = CAST(max_hp * ${(1 - part).toFixed(3)} AS INTEGER) WHERE id = ${boss}`,
        ].join('; '),
      );
    };
    const look = async () => {
      const view = await must('GET', '/api/guild/expedition');
      if (!view.gate) throw new Error('Brama nie ma tygodnia bossów: uruchom serwer z GUILD_GATE:on i TEST_CLOCK:on.');
      return view;
    };
    // The fight's own attacks and claims, by the page's address.
    const claim = (stage) => must('POST', '/api/guild/expedition/claim', { week: dayKey(0), stage: 10 + stage });
    const seen = () => sql(`UPDATE characters SET seen_at = ${now} WHERE name = '${NAME}'`);
    const storage = await first.storageState();

    const shoot = async (letter, name, before = null) => {
      if (ONLY && !ONLY.has(letter)) return;
      // The day's own reward taken, so its window does not open over the page.
      await api('POST', '/api/streak');
      await api('POST', '/api/winter');
      for (const size of SIZES) {
        const context = await browser.newContext({ viewport: { width: size.width, height: size.height }, deviceScaleFactor: size.scale, isMobile: size.mobile, hasTouch: size.mobile, locale: 'pl-PL', timezoneId: 'Europe/Warsaw', storageState: storage, extraHTTPHeaders: { 'X-Test-Now': String(now) } });
        const view = await context.newPage();
        const errors = [];
        view.on('pageerror', (error) => errors.push(error.message));
        await view.clock.setFixedTime(new Date(now));
        await view.goto(`${BASE}/#/gildia/expedition`);
        await view.waitForSelector('.gate-scene', { timeout: 20000 });
        for (let tries = 0; tries < 4 && (await view.locator('#sheet[open]').count()) > 0; tries += 1) {
          await view.keyboard.press('Escape');
          await view.waitForTimeout(300);
        }
        if (before) await before(view, size);
        // The System's words gone, and no snow over the pictures.
        await view.evaluate(() => {
          for (const part of document.querySelectorAll('#toast, .snowfall')) part.style.display = 'none';
        });
        await view.waitForTimeout(700);
        for (const one of [...(await view.evaluate(audit, Boolean(size.scrolls))), ...errors]) {
          console.log(`✖ ${size.id} ${name}: ${one}`);
          problems += 1;
        }
        if (size.keep) {
          await view.screenshot({ path: path.join(OUT, `${letter}-${name}-${size.id}.png`) });
        }
        await context.close();
      }
      console.log(`${letter} ${name}`);
    };

    // (a) Thursday evening: Monday's and Tuesday's beaten, Wednesday's
    // overdue, today's a third down.
    await look();
    beaten(1, 0, [0, 1, 2, 3, 4, 5, 6, 0, 1, 2], 1, { own: 3 });
    await claim(1);
    now = at(1, 9);
    await look();
    beaten(2, 1, [3, 4, 5, 6, 7, 0, 1, 2, 3], 1, { own: 2, by: 3 });
    await claim(2);
    now = at(2, 9);
    await look();
    beaten(3, 2, [0, 1, 2, 5, 6], 0.72, { own: 2 });
    now = at(3, 18, 48);
    seen();
    await look();
    beaten(4, 3, [0, 1, 4], 0.35);
    await shoot('a', 'week');
    // (d) The sheet of "Walcz", with podcięcia of two members and the
    // character's own waiting on the boss.
    sql(
      [MEMBERS[0], MEMBERS[2], MEMBERS[0], NAME]
        .map(
          (name, index) =>
            `INSERT INTO guild_undercuts (guild_id, target, week, character_id, user_id, uses_left, created_at)
             SELECT e.guild_id, 'guardian:' || g.id, '${dayKey(0)}', c.id, c.user_id, 1, ${at(3, 12, index)} FROM guild_expedition_guardians g JOIN guild_expeditions e ON e.id = g.expedition_id, characters c
             WHERE e.guild_id = ${guild} AND g.stage IN (13, 14) AND c.name = '${name}'`,
        )
        .join('; '),
    );
    const fightOpen = async (view) => {
      await view.locator('.gate-button').evaluate((button) => button.click());
      await view.waitForSelector('#sheet[open] .guild-strike-button', { timeout: 10000 });
    };
    await shoot('d', 'fight', fightOpen);
    // Each sheet, in both languages on a phone, and the page itself in
    // English.
    for (const locale of ['pl-PL', 'en-GB']) {
      const speak = (language) => sql(`UPDATE users SET language = '${language}' WHERE login = '${login}'`);
      speak(locale.slice(0, 2));
      for (const width of [390, 320]) {
        const context = await browser.newContext({ viewport: { width, height: 844 }, isMobile: true, hasTouch: true, locale, timezoneId: 'Europe/Warsaw', storageState: storage, extraHTTPHeaders: { 'X-Test-Now': String(now) } });
        const view = await context.newPage();
        await view.clock.setFixedTime(new Date(now));
        await view.goto(`${BASE}/#/gildia/expedition`);
        // In the account's language the page loads its words first.
        await view.waitForSelector('.gate-scene', { timeout: 20000 });
        await view.reload();
        await view.waitForSelector('.gate-scene', { timeout: 20000 });
        const part = `${locale.slice(0, 2)}-${width}`;
        const looked = async (what) => {
          await view.waitForTimeout(500);
          for (const one of await view.evaluate(audit, false)) {
            console.log(`✖ ${part} ${what}: ${one}`);
            problems += 1;
          }
          if (SHEETS) await view.screenshot({ path: path.join(SHEETS, `${what}-${part}.png`) });
        };
        await looked('page');
        for (const what of ['.gate-button', '[data-tool="rally"]', '[data-tool="attacks"]', '[data-tool="rules"]']) {
          await view.locator(what).evaluate((button) => button.click());
          await view.waitForSelector('#sheet[open]', { timeout: 10000 });
          await looked(what.replace(/[^a-z-]/g, ''));
          await view.keyboard.press('Escape');
          await view.waitForTimeout(300);
        }
        await context.close();
      }
      speak('pl');
    }
    console.log('okienka');
    // One attack with the page's own button: its fight plays, and its words
    // and the attacks left follow.
    {
      const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'pl-PL', timezoneId: 'Europe/Warsaw', storageState: storage, extraHTTPHeaders: { 'X-Test-Now': String(now) } });
      const view = await context.newPage();
      const errors = [];
      view.on('pageerror', (error) => errors.push(error.message));
      await view.goto(`${BASE}/#/gildia/expedition`);
      await view.waitForSelector('.gate-button', { timeout: 20000 });
      await fightOpen(view);
      await view.locator('#sheet .guild-strike-button').first().evaluate((button) => button.click());
      await view.waitForSelector('#sheet[open] .arena-controls', { timeout: 30000 });
      const said = await view.evaluate(() => [document.querySelector('#sheet .sheet-text')?.textContent, document.querySelector('.gate-line')?.textContent]);
      console.log(`atak: ${said.join(' | ')}`);
      if (errors.length > 0 || !/zabrał bossowi/.test(said[0] ?? '') || !/2 ataki/.test(said[1] ?? '')) {
        console.log(`✖ atak: ${errors.join('; ')}`);
        problems += 1;
      }
      await context.close();
    }
    // (b) An hour later both are beaten, the last blow the character's.
    beaten(3, 3, [0, 1, 4, 7], 1, { by: 1 });
    await claim(3);
    beaten(4, 3, [2, 3, 5, 6, 8], 1, { own: 2, by: null });
    now = at(3, 20, 5);
    await shoot('b', 'beaten');
    // (c) Sunday: all six beaten, the Nemezis at two thirds.
    await claim(4);
    for (const [stage, day] of [[5, 4], [6, 5]]) {
      now = at(day, 9);
      seen();
      await look();
      beaten(stage, day, [0, 1, 2, 3, 4, 5, 6, 7], 1, { own: 3, by: stage });
      await claim(stage);
    }
    now = at(6, 17, 20);
    seen();
    await look();
    beaten(7, 6, [0, 1, 2, 3, 4], 0.41, { own: 1 });
    await shoot('c', 'nemesis');
    // (e) It is beaten, and its chest opened on the page itself.
    beaten(7, 6, [5, 6, 7, 8, 9], 1, { by: 4 });
    now = at(6, 21, 10);
    await shoot('e', 'nemesis-chest', async (view, size) => {
      if (size.id !== SIZES[0].id) sql(`DELETE FROM guild_expedition_chests WHERE stage = 17 AND character_id = (SELECT id FROM characters WHERE name = '${NAME}')`);
      await view.reload();
      await view.waitForSelector('.gate-button', { timeout: 20000 });
      await view.locator('.gate-button').evaluate((button) => button.click());
      await view.waitForSelector('#sheet[open] .gate-gold', { timeout: 20000 });
      await view.waitForTimeout(500);
    });
  } finally {
    await browser.close();
  }
  if (problems > 0) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
